"""SQLite WAL job queue and SHA-256 PCM disk cache for ESP32 Hub TTS."""
from __future__ import annotations

from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import secrets
import sqlite3
import sys
import threading
import time
from typing import Any

from fastapi import HTTPException

from app.core.config import settings as app_settings
from app.services.tts.audio import DEVICE_LEASE_SECONDS, MAX_TEXT_LENGTH, RATE
from app.services.tts.providers import _cache_digest, _default_settings, synthesize_pcm


class TTSJobQueue:
    """Hàng đợi SQLite WAL + SHA-256 PCM disk cache cho LUMO Hub (ESP32)."""

    def __init__(self, cache_dir: Path | str | None = None):
        self.root = Path(cache_dir or app_settings.TTS_CACHE_DIR)
        self.cache_dir = self.root
        self.database = self.root / "speaker_jobs.sqlite3"
        self._lock = threading.RLock()
        self._enqueue_lock = threading.Lock()
        self._cache_lock = threading.Lock()
        self._initialized = False

    def _ensure_ready(self) -> None:
        if self._initialized and self.database.exists():
            return
        with self._lock:
            self.root.mkdir(parents=True, exist_ok=True)
            with self._connect() as con:
                con.executescript(
                    """
                    PRAGMA journal_mode=WAL;
                    CREATE TABLE IF NOT EXISTS jobs (
                        seq INTEGER PRIMARY KEY AUTOINCREMENT,
                        id TEXT UNIQUE NOT NULL,
                        device TEXT NOT NULL,
                        request_key TEXT UNIQUE NOT NULL,
                        fingerprint TEXT NOT NULL,
                        audio TEXT NOT NULL,
                        audio_bytes INTEGER NOT NULL,
                        volume INTEGER NOT NULL,
                        priority INTEGER NOT NULL,
                        status TEXT NOT NULL,
                        created REAL NOT NULL,
                        lease TEXT,
                        expires REAL,
                        updated REAL NOT NULL,
                        text TEXT NOT NULL DEFAULT '',
                        audio_kind TEXT NOT NULL DEFAULT 'speech'
                    );
                    CREATE INDEX IF NOT EXISTS idx_tts_queue
                        ON jobs(device, status, priority DESC, seq);
                    CREATE TABLE IF NOT EXISTS app_settings (
                        key TEXT PRIMARY KEY,
                        value TEXT NOT NULL
                    );
                    """
                )
            self._initialized = True

    @contextmanager
    def _connect(self):
        con = sqlite3.connect(self.database, timeout=10)
        con.row_factory = sqlite3.Row
        try:
            with con:
                yield con
        finally:
            con.close()

    def get_tts_settings(self) -> dict[str, Any]:
        self._ensure_ready()
        merged = _default_settings()
        with self._lock, self._connect() as con:
            row = con.execute("SELECT value FROM app_settings WHERE key='tts'").fetchone()
        if row:
            try:
                saved = json.loads(row[0])
                if isinstance(saved, dict):
                    merged.update(saved)
            except ValueError:
                pass
        return merged

    def public_tts_settings(self) -> dict[str, Any]:
        values = self.get_tts_settings()
        return {
            **{k: v for k, v in values.items() if k != "tts_key"},
            "has_api_key": bool(values.get("tts_key")),
        }

    def update_tts_settings(self, updates: dict[str, Any]) -> dict[str, Any]:
        self._ensure_ready()
        with self._lock, self._connect() as con:
            current = self.get_tts_settings()
            clear_key = bool(updates.get("clear_api_key", False))
            new_key = updates.get("api_key")
            cleaned = {k: v for k, v in updates.items() if k not in {"api_key", "clear_api_key"}}
            merged = {**current, **cleaned}
            merged["tts_key"] = "" if clear_key else (new_key or current.get("tts_key", ""))
            merged["revision"] = str(time.time_ns())
            con.execute(
                "INSERT INTO app_settings(key,value) VALUES ('tts',?) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (json.dumps(merged, ensure_ascii=False),),
            )
        return self.public_tts_settings()

    def get_effective_settings(
        self,
        override_settings: dict[str, Any] | None = None,
        voice: str | None = None,
    ) -> dict[str, Any]:
        """Resolve TTS settings from app_settings in prod or SQLite when initialized."""
        if override_settings is not None:
            merged = {**_default_settings(), **override_settings}
        elif app_settings.is_production and not app_settings.ENABLE_LEGACY_V1:
            merged = _default_settings()
        elif app_settings.v2_strict and not app_settings.ENABLE_LEGACY_V1 and not self.database.exists():
            merged = _default_settings()
        else:
            merged = self.get_tts_settings()
        if voice:
            merged["voice"] = voice
        return merged

    def _prune_pcm_cache_locked(self, incoming_bytes: int = 0) -> None:
        max_bytes = 24 * 1024 * 1024
        max_files = 160
        files = []
        total = 0
        for p in self.cache_dir.glob("*.pcm"):
            try:
                st = p.stat()
            except OSError:
                continue
            files.append((st.st_mtime, st.st_size, p))
            total += st.st_size
        files.sort(key=lambda item: item[0])
        while files and (total + incoming_bytes > max_bytes or len(files) >= max_files):
            _, size, victim = files.pop(0)
            try:
                victim.unlink()
                total -= size
            except OSError:
                pass

    def cached_pcm(
        self,
        text: str,
        voice: str | None = None,
        override_settings: dict[str, Any] | None = None,
    ) -> tuple[Path, bytes]:
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        cfg = self.get_effective_settings(override_settings, voice=voice)
        digest = _cache_digest(text, cfg)
        audio_path = self.cache_dir / f"{digest}.pcm"
        with self._cache_lock:
            if audio_path.exists():
                try:
                    os.utime(audio_path, None)
                except OSError:
                    pass
                return audio_path, audio_path.read_bytes()
            facade = sys.modules.get("app.services.tts_service")
            synth_fn = getattr(facade, "synthesize_pcm", None) or synthesize_pcm
            pcm = synth_fn(text, voice=voice, override_settings=cfg)
            self._prune_pcm_cache_locked(len(pcm))
            temp_path = self.cache_dir / f"{digest}.{secrets.token_hex(6)}.tmp"
            temp_path.write_bytes(pcm)
            temp_path.replace(audio_path)
            return audio_path, pcm

    def enqueue(
        self,
        device_id: str,
        text: str,
        *,
        volume: int = 80,
        priority: int = 0,
        voice: str | None = None,
        idempotency_key: str | None = None,
        claim_immediately: bool = False,
    ) -> dict[str, Any]:
        clean_text = text.strip()
        if not clean_text:
            raise HTTPException(422, "Text cannot be empty")
        if len(clean_text) > MAX_TEXT_LENGTH:
            raise HTTPException(422, f"Text exceeds {MAX_TEXT_LENGTH} characters")

        self._ensure_ready()
        idem = idempotency_key or secrets.token_hex(16)
        fingerprint_payload = json.dumps(
            {
                "device_id": device_id,
                "text": clean_text,
                "volume": volume,
                "priority": priority,
                "voice": voice or "",
            },
            sort_keys=True,
            ensure_ascii=False,
        )
        fingerprint = hashlib.sha256(fingerprint_payload.encode("utf-8")).hexdigest()
        req_key = hashlib.sha256(f"{device_id}:{idem}".encode("utf-8")).hexdigest()

        with self._enqueue_lock:
            with self._lock, self._connect() as con:
                existing = con.execute(
                    "SELECT * FROM jobs WHERE request_key=?", (req_key,)
                ).fetchone()
                if existing:
                    if existing["fingerprint"] != fingerprint:
                        raise HTTPException(409, "Idempotency key reused with a different payload")
                    return {
                        "id": existing["id"],
                        "lease": existing["lease"],
                        "volume": existing["volume"],
                        "audio_bytes": existing["audio_bytes"],
                        "sample_rate": RATE,
                        "status": existing["status"],
                        "duplicate": True,
                    }
                now = time.time()
                con.execute(
                    "UPDATE jobs SET status='failed', updated=? WHERE status='playing' AND expires<?",
                    (now, now),
                )
                queued = con.execute(
                    "SELECT COUNT(*) FROM jobs WHERE device=? AND status IN ('queued','playing')",
                    (device_id,),
                ).fetchone()[0]
                if queued >= 20:
                    raise HTTPException(429, "Device queue is full")

            # Tạo / lấy cache ngoài queue lock để không chặn polling hoặc ACK của ESP32
            audio_path, pcm = self.cached_pcm(clean_text, voice=voice)
            cfg = self.get_effective_settings(voice=voice)
            audio_kind = "test_tone" if cfg.get("provider") == "tone" else "speech"
            job_id = secrets.token_hex(16)
            lease = secrets.token_hex(16) if claim_immediately else None
            now = time.time()
            expires = (now + DEVICE_LEASE_SECONDS) if claim_immediately else None
            status = "playing" if claim_immediately else "queued"

            with self._lock, self._connect() as con:
                con.execute(
                    """
                    INSERT INTO jobs(
                        id, device, request_key, fingerprint, audio, audio_bytes,
                        volume, priority, status, created, lease, expires, updated,
                        text, audio_kind
                    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """,
                    (
                        job_id,
                        device_id,
                        req_key,
                        fingerprint,
                        audio_path.name,
                        len(pcm),
                        int(volume),
                        int(priority),
                        status,
                        now,
                        lease,
                        expires,
                        now,
                        clean_text,
                        audio_kind,
                    ),
                )
            return {
                "id": job_id,
                "lease": lease,
                "volume": int(volume),
                "audio_bytes": len(pcm),
                "sample_rate": RATE,
                "status": status,
                "duplicate": False,
                "audio_kind": audio_kind,
            }

    def claim_next(self, device_id: str) -> dict[str, Any] | None:
        self._ensure_ready()
        with self._lock, self._connect() as con:
            now = time.time()
            con.execute(
                "UPDATE jobs SET status='failed', updated=? WHERE device=? AND status='playing' AND expires<?",
                (now, device_id, now),
            )
            if con.execute(
                "SELECT 1 FROM jobs WHERE device=? AND status='playing'",
                (device_id,),
            ).fetchone():
                return None
            job = con.execute(
                "SELECT * FROM jobs WHERE device=? AND status='queued' ORDER BY priority DESC, seq LIMIT 1",
                (device_id,),
            ).fetchone()
            if not job:
                return None
            lease = secrets.token_hex(16)
            con.execute(
                "UPDATE jobs SET status='playing', lease=?, expires=?, updated=? WHERE id=?",
                (lease, now + DEVICE_LEASE_SECONDS, now, job["id"]),
            )
            return {
                "id": job["id"],
                "lease": lease,
                "volume": job["volume"],
                "sample_rate": RATE,
                "audio_bytes": job["audio_bytes"],
                "lease_seconds": DEVICE_LEASE_SECONDS,
            }

    def get_job_for_streaming(self, device_id: str, job_id: str, lease: str) -> tuple[Path, int]:
        self._ensure_ready()
        with self._lock, self._connect() as con:
            job = con.execute(
                "SELECT * FROM jobs WHERE id=? AND device=?",
                (job_id, device_id),
            ).fetchone()
            if not job:
                raise HTTPException(404, "Job not found")
            if job["status"] != "playing" or job["lease"] != lease or (job["expires"] or 0) < time.time():
                raise HTTPException(409, "Lease invalid or expired")
            path = self.cache_dir / job["audio"]
            if not path.exists():
                raise HTTPException(410, "Audio cache missing")
            return path, int(job["audio_bytes"])

    def ack(self, device_id: str, job_id: str, lease: str, status: str) -> dict[str, Any]:
        self._ensure_ready()
        with self._lock, self._connect() as con:
            job = con.execute(
                "SELECT * FROM jobs WHERE id=? AND device=?",
                (job_id, device_id),
            ).fetchone()
            if not job:
                raise HTTPException(404, "Job not found")
            if job["lease"] != lease:
                raise HTTPException(409, "Stale lease")
            if job["status"] == status:
                return {"id": job_id, "status": status}
            if job["status"] != "playing" or (job["expires"] or 0) < time.time():
                raise HTTPException(409, "Job already completed or lease expired")
            con.execute(
                "UPDATE jobs SET status=?, updated=? WHERE id=?",
                (status, time.time(), job_id),
            )
            return {"id": job_id, "status": status}

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        self._ensure_ready()
        with self._lock, self._connect() as con:
            now = time.time()
            con.execute(
                "UPDATE jobs SET status='failed', updated=? WHERE id=? AND status='playing' AND expires<?",
                (now, job_id, now),
            )
            row = con.execute(
                "SELECT id, device, text, status, volume, priority, audio_bytes, audio_kind, created, updated FROM jobs WHERE id=?",
                (job_id,),
            ).fetchone()
            return dict(row) if row else None

    def list_jobs(self, device_id: str | None = None, limit: int = 30) -> list[dict[str, Any]]:
        self._ensure_ready()
        with self._lock, self._connect() as con:
            now = time.time()
            con.execute(
                "UPDATE jobs SET status='failed', updated=? WHERE status='playing' AND expires<?",
                (now, now),
            )
            if device_id:
                rows = con.execute(
                    "SELECT id, device, text, status, volume, priority, audio_bytes, audio_kind, created, updated "
                    "FROM jobs WHERE device=? ORDER BY seq DESC LIMIT ?",
                    (device_id, limit),
                ).fetchall()
            else:
                rows = con.execute(
                    "SELECT id, device, text, status, volume, priority, audio_bytes, audio_kind, created, updated "
                    "FROM jobs ORDER BY seq DESC LIMIT ?",
                    (limit,),
                ).fetchall()
            return [dict(row) for row in rows]


tts_queue = TTSJobQueue()


def get_effective_settings(
    override_settings: dict[str, Any] | None = None,
    voice: str | None = None,
) -> dict[str, Any]:
    """Gộp cấu hình mặc định, cấu hình đã lưu trong SQLite và tham số gọi trực tiếp."""
    return tts_queue.get_effective_settings(override_settings=override_settings, voice=voice)


def cached_pcm(
    text: str,
    voice: str | None = None,
    override_settings: dict[str, Any] | None = None,
) -> tuple[Path, bytes]:
    return tts_queue.cached_pcm(text, voice=voice, override_settings=override_settings)
