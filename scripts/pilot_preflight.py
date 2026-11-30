"""Phase 3.3 Pilot preflight validator: prod env, hardened compose, copy claims, and live BFF."""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import string
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Iterable

REPO_ROOT = Path(__file__).resolve().parents[1]
SCAN_ROOTS = (
    "apps/family-web/src",
    "apps/family-mobile/src",
    "apps/family-mobile/app",
    "packages/family-shared/src",
    "backend/app",
    "firmware/lumo-hub/main",
    "firmware/lumo-hub/doc",
    "firmware/lumo-band",
    "docs/PILOT_OPERATIONS_RUNBOOK.md",
    "deploy",
    "scripts",
)
SCAN_SUFFIXES = {".ts", ".tsx", ".py", ".c", ".h", ".md", ".conf"}
FORBIDDEN_CLAIM_RE = re.compile(
    r"(?:24/7|an toàn tuyệt đối|bảo vệ tuyệt đối|cứu hộ tức thì|chẩn đoán|"
    r"Alzheimer|bệnh nhân|không bao giờ đi qua bên thứ ba)",
    re.IGNORECASE,
)
DISCLAIMER_RE = re.compile(
    r"(?:mục tiêu thiết kế|nghiêm cấm|chưa được kiểm chứng|chưa đo|"
    r"không phải|không dùng|tuyệt đối không|cấm dùng|tránh câu|không nêu|"
    r"không được|không gắn|không hiển thị|không tuyên bố|tuyên bố chưa|"
    r"sàng lọc|hạn chế:|tham khảo tương lai|khảo sát|giả lập|không coi)",
    re.IGNORECASE,
)


def decode_key32(value: str, name: str) -> bytes:
    v = (value or "").strip()
    if not v:
        raise ValueError(f"{name}: thiếu khóa 32 byte")
    if len(v) == 64 and all(c in string.hexdigits for c in v):
        raw = bytes.fromhex(v)
    else:
        try:
            padded = v + "=" * (-len(v) % 4)
            alt = b"-_" if ("-" in padded or "_" in padded) else None
            raw = base64.b64decode(padded, altchars=alt, validate=True)
        except Exception as exc:
            raise ValueError(f"{name}: không đúng định dạng base64/hex") from exc
    if len(raw) != 32:
        raise ValueError(f"{name}: cần đúng 32 byte (nhận {len(raw)})")
    if len(set(raw)) < 4:
        raise ValueError(f"{name}: khóa giống giá trị giữ chỗ")
    return raw


def parse_env_file(path: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        val = v.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in {"'", '"'}:
            val = val[1:-1]
        env[k.strip()] = val
    return env


def validate_env_dict(env: dict[str, str]) -> list[str]:
    errors: list[str] = []
    voice_raw = device_raw = None
    for name in ("MASTER_VOICE_ENC_KEY", "MASTER_DEVICE_SECRET_KEY"):
        try:
            decoded = decode_key32(env.get(name, ""), name)
            if name == "MASTER_VOICE_ENC_KEY":
                voice_raw = decoded
            else:
                device_raw = decoded
        except ValueError as exc:
            errors.append(str(exc))
    if voice_raw is not None and voice_raw == device_raw:
        errors.append("MASTER_VOICE_ENC_KEY và MASTER_DEVICE_SECRET_KEY phải khác nhau")

    for name, min_len, min_uniq in (
        ("INTERNAL_PROXY_TOKEN", 32, 8),
        ("SECRET_KEY", 32, 8),
        ("REDIS_PASSWORD", 16, 6),
    ):
        val = (env.get(name) or "").strip()
        if len(val) < min_len or len(set(val)) < min_uniq:
            errors.append(f"{name}: cần >= {min_len} ký tự ngẫu nhiên")

    passwords: dict[str, str] = {}
    for pname in ("POSTGRES_ADMIN_PASSWORD", "LUMO_MIGRATOR_PASSWORD", "LUMO_APP_PASSWORD"):
        pval = (env.get(pname) or "").strip()
        if len(pval) < 12:
            errors.append(f"{pname}: mật khẩu DB prod cần >= 12 ký tự")
        passwords[pname] = pval
    if len(set(passwords.values())) < 3:
        errors.append("POSTGRES_ADMIN_PASSWORD, LUMO_MIGRATOR_PASSWORD và LUMO_APP_PASSWORD phải khác nhau")

    if not (env.get("VAPID_PUBLIC_KEY") or "").strip() or not (env.get("VAPID_PRIVATE_KEY") or "").strip():
        errors.append("Thiếu VAPID_PUBLIC_KEY hoặc VAPID_PRIVATE_KEY cố định cho prod")
    if (env.get("APNS_CRITICAL_ALERTS_ENABLED") or "").strip().lower() == "true":
        if not (env.get("APNS_AUTH_TOKEN") or "").strip():
            errors.append("APNS_CRITICAL_ALERTS_ENABLED=true yêu cầu APNS_AUTH_TOKEN")

    for origin_key in ("CORS_ORIGINS", "ALLOWED_ORIGINS"):
        items = [x.strip() for x in (env.get(origin_key) or "").split(",") if x.strip()]
        if not items:
            errors.append(f"{origin_key}: không được để trống")
        for item in items:
            if not item.startswith("https://") or ":5000" in item or "luminostech.tech" in item.lower():
                errors.append(f"{origin_key}: origin không hợp lệ cho prod ({item})")

    ws_url = (env.get("NEXT_PUBLIC_WS_URL") or "").strip()
    if not ws_url.startswith("wss://") or ":5000" in ws_url or "luminostech.tech" in ws_url.lower():
        errors.append(f"NEXT_PUBLIC_WS_URL: phải dùng wss:// trên miền mới (nhận '{ws_url}')")
    vapid_subj = (env.get("VAPID_SUBJECT") or "").lower()
    if "luminostech.tech" in vapid_subj:
        errors.append("VAPID_SUBJECT: còn chứa tên miền cũ luminostech.tech")

    try:
        workers = int((env.get("UVICORN_WORKERS") or "2").strip())
        if workers < 1:
            errors.append("UVICORN_WORKERS phải >= 1")
    except ValueError:
        errors.append("UVICORN_WORKERS phải là số nguyên")
    if (env.get("DEV_CREATE_ALL") or "false").strip().lower() == "true":
        errors.append("DEV_CREATE_ALL=true bị cấm trên môi trường prod")
    return errors


def _split_yaml_sections(text: str) -> tuple[dict[str, str], dict[str, str]]:
    services: dict[str, list[str]] = {}
    networks: dict[str, list[str]] = {}
    top = ""
    current = ""
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        indent = len(line) - len(line.lstrip(" "))
        if indent == 0 and stripped.endswith(":"):
            top = stripped[:-1]
            current = ""
            continue
        if indent == 2 and stripped.endswith(":"):
            current = stripped[:-1]
            if top == "services":
                services.setdefault(current, [])
            elif top == "networks":
                networks.setdefault(current, [])
            continue
        if top == "services" and current:
            services[current].append(line)
        elif top == "networks" and current:
            networks[current].append(line)
    return (
        {k: "\n".join(v) for k, v in services.items()},
        {k: "\n".join(v) for k, v in networks.items()},
    )


def validate_compose_file(path: Path) -> list[str]:
    if not path.is_file():
        return [f"Không tìm thấy {path}"]
    services, networks = _split_yaml_sections(path.read_text(encoding="utf-8"))
    errors: list[str] = []
    if "internal: true" not in networks.get("internal_net", ""):
        errors.append("docker-compose.prod.yml: internal_net phải bật internal: true")
    for svc in ("redis", "backend", "family-web"):
        blk = services.get(svc, "")
        for token in ("read_only: true", "cap_drop:", "- ALL", "no-new-privileges:true"):
            if token not in blk:
                errors.append(f"docker-compose.prod.yml: service '{svc}' thiếu '{token}'")
    for db_svc in ("postgres", "redis"):
        blk = services.get(db_svc, "")
        if re.search(r"^\s+ports:\s*$", blk, re.MULTILINE) or "edge_net" in blk:
            errors.append(f"docker-compose.prod.yml: service '{db_svc}' không được mở ports hoặc nối edge_net")
    backend_blk = services.get("backend", "")
    if "MIGRATOR_DATABASE_URL" in backend_blk:
        errors.append("docker-compose.prod.yml: container backend runtime không được giữ MIGRATOR_DATABASE_URL")
    for req in ('V2_STRICT_SECRETS: "true"', 'DEV_CREATE_ALL: "false"', "lumo_app:"):
        if req not in backend_blk:
            errors.append(f"docker-compose.prod.yml: backend thiếu '{req}'")
    web_blk = services.get("family-web", "")
    if 'COOKIE_SECURE: "true"' not in web_blk:
        errors.append("docker-compose.prod.yml: family-web thiếu COOKIE_SECURE: \"true\"")
    for svc in ("backend", "family-web"):
        blk = services.get(svc, "")
        for port_line in re.findall(r'^\s*-\s*"([^"]+:\d+:\d+)"', blk, re.MULTILINE):
            if not port_line.startswith("127.0.0.1:"):
                errors.append(f"docker-compose.prod.yml: port '{port_line}' của '{svc}' phải khóa loopback 127.0.0.1:")
    return errors


def _iter_scan_files(repo_root: Path, roots: Iterable[str]) -> Iterable[Path]:
    for rel in roots:
        target = repo_root / rel
        if target.is_file():
            yield target
        elif target.is_dir():
            for f in sorted(target.rglob("*")):
                if f.is_file() and (f.suffix in SCAN_SUFFIXES or f.name == "Caddyfile"):
                    yield f


def scan_repo_copy(repo_root: Path, roots: Iterable[str] = SCAN_ROOTS) -> list[str]:
    issues: list[str] = []
    for path in _iter_scan_files(repo_root, roots):
        rel = path.relative_to(repo_root).as_posix()
        if rel == "scripts/pilot_preflight.py":
            continue
        for lineno, line in enumerate(path.read_text(encoding="utf-8", errors="ignore").splitlines(), start=1):
            if "luminostech.tech" in line.lower():
                is_blocklist = (
                    (rel == "apps/family-mobile/src/lib/env.ts" and lineno in {4, 5})
                    or (rel == "scripts/verify_ota_manifest.py" and lineno == 79)
                )
                if not is_blocklist:
                    issues.append(f"{rel}:{lineno}: còn tên miền cũ luminostech.tech")
            if FORBIDDEN_CLAIM_RE.search(line) and not DISCLAIMER_RE.search(line):
                issues.append(f"{rel}:{lineno}: từ ngữ có rủi ro tuyên bố quá mức -> {line.strip()[:90]}")
    return issues


def _http_status(url: str, *, method: str = "GET", headers: dict[str, str] | None = None) -> int:
    req = urllib.request.Request(url, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=5.0) as res:
            return res.status
    except urllib.error.HTTPError as err:
        return err.code


def check_live_endpoints(api_url: str | None, web_url: str | None) -> list[str]:
    errors: list[str] = []
    if api_url:
        st = _http_status(api_url.rstrip("/") + "/health")
        if st != 200:
            errors.append(f"Live API /health trả mã {st} (kỳ vọng 200)")
    if web_url:
        base = web_url.rstrip("/")
        for blocked in ("/api/v2/lumo/telemetry", "/api/v2/device/voice-messages"):
            st = _http_status(base + blocked)
            if st != 403:
                errors.append(f"BFF {blocked} trả mã {st} (kỳ vọng 403)")
        csrf = _http_status(base + "/api/v2/auth/login", method="POST", headers={"Origin": "https://evil.example", "Content-Type": "application/json"})
        if csrf != 403:
            errors.append(f"BFF cross-origin POST trả mã {csrf} (kỳ vọng 403)")
    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="LUMO Hub v2.1 Pilot Preflight & Compliance Check")
    parser.add_argument("--repo-root", default=str(REPO_ROOT))
    parser.add_argument("--compose-file", default="docker-compose.prod.yml")
    parser.add_argument("--env-file", default="")
    parser.add_argument("--check-copy", action="store_true")
    parser.add_argument("--live-api-url", default="")
    parser.add_argument("--live-web-url", default="")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    root = Path(args.repo_root).resolve()
    errors: list[str] = validate_compose_file(root / args.compose_file)
    if args.env_file:
        env_path = Path(args.env_file)
        if not env_path.is_file():
            errors.append(f"Không tìm thấy env file: {env_path}")
        else:
            errors.extend(validate_env_dict(parse_env_file(env_path)))
    if args.check_copy:
        errors.extend(scan_repo_copy(root))
    if args.live_api_url or args.live_web_url:
        errors.extend(check_live_endpoints(args.live_api_url or None, args.live_web_url or None))

    payload = {"ok": len(errors) == 0, "error_count": len(errors), "errors": errors}
    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    elif errors:
        for err in errors:
            print(f"PREFLIGHT_FAIL: {err}", file=sys.stderr)
    else:
        print("PILOT_PREFLIGHT_OK: compose/env/copy checks passed")
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
