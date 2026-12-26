"""Phase 3.3 Signed HTTPS OTA manifest verification (mirrors firmware lumo_ota_policy.c)."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

SEMVER_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$")
SHA256_HEX_RE = re.compile(r"^[0-9a-fA-F]{64}$")
DEFAULT_ALLOWED_HOSTS = "ota.luminostech.pro.vn"


def parse_semver(ver: str) -> tuple[int, int, int, int, tuple[tuple[int, int | str], ...]]:
    m = SEMVER_RE.fullmatch((ver or "").strip())
    if not m:
        raise ValueError(f"Invalid semver: {ver!r}")
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if any(p > 65535 for p in (major, minor, patch)):
        raise ValueError(f"Semver component exceeds uint16: {ver!r}")
    raw_pre = m.group(4)
    if not raw_pre:
        return (major, minor, patch, 1, ())
    pre_parts = tuple(
        (0, int(seg)) if seg.isdigit() else (1, seg)
        for seg in raw_pre.split(".")
    )
    return (major, minor, patch, 0, pre_parts)


def is_newer_semver(current: str, target: str) -> bool:
    return parse_semver(target) > parse_semver(current)


def canonical_ota_message(manifest: dict) -> bytes:
    version = str(manifest.get("version") or "").strip()
    url = str(manifest.get("url") or "").strip()
    sha256 = str(manifest.get("sha256") or "").strip().lower()
    return f"{version}\n{url}\n{sha256}".encode("utf-8")


def sign_manifest(manifest: dict, private_key_pem: bytes) -> str:
    key = serialization.load_pem_private_key(private_key_pem, password=None)
    sig = key.sign(  # type: ignore[union-attr]
        canonical_ota_message(manifest),
        padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=padding.PSS.MAX_LENGTH),
        hashes.SHA256(),
    )
    return base64.b64encode(sig).decode("ascii")


def verify_manifest_signature(manifest: dict, public_key_pem: bytes) -> None:
    sig_b64 = str(manifest.get("signature_b64") or "").strip()
    if not sig_b64:
        raise ValueError("Missing signature_b64 in OTA manifest")
    pub = serialization.load_pem_public_key(public_key_pem)
    try:
        sig = base64.b64decode(sig_b64, validate=True)
        pub.verify(  # type: ignore[union-attr]
            sig,
            canonical_ota_message(manifest),
            padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=padding.PSS.MAX_LENGTH),
            hashes.SHA256(),
        )
    except (ValueError, InvalidSignature) as exc:
        raise ValueError("OTA manifest RSA-PSS signature verification failed") from exc


def validate_manifest(
    manifest: dict,
    *,
    current_version: str | None = None,
    firmware_bin: Path | None = None,
    public_key_pem: bytes | None = None,
    allowed_hosts: str | None = None,
) -> dict:
    raw_hosts = allowed_hosts if allowed_hosts is not None else os.environ.get("OTA_ALLOWED_HOSTS", DEFAULT_ALLOWED_HOSTS)
    hosts_set = {h.strip().lower().rstrip(".") for h in raw_hosts.split(",") if h.strip()}
    url = str(manifest.get("url") or "").strip()
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower().rstrip(".")
    if (
        parsed.scheme != "https"
        or not host
        or parsed.username is not None
        or parsed.password is not None
        or bool(parsed.fragment)
        or parsed.port not in (None, 443)
        or not hosts_set
        or host not in hosts_set
    ):
        raise ValueError(f"OTA URL must use strict HTTPS on valid allowlisted host (got {url!r})")

    version = str(manifest.get("version") or "").strip()
    parse_semver(version)
    if current_version and not is_newer_semver(current_version, version):
        raise ValueError(f"OTA anti-downgrade rejected target={version} <= current={current_version}")

    sha256 = str(manifest.get("sha256") or "").strip().lower()
    if not SHA256_HEX_RE.fullmatch(sha256):
        raise ValueError("OTA sha256 must be 64 hexadecimal characters")

    if firmware_bin is not None:
        actual = hashlib.sha256(firmware_bin.read_bytes()).hexdigest().lower()
        if actual != sha256:
            raise ValueError(f"Firmware binary SHA-256 mismatch: manifest={sha256}, actual={actual}")

    if public_key_pem is not None:
        verify_manifest_signature(manifest, public_key_pem)

    return {"ok": True, "version": version, "url": url, "sha256": sha256, "signature_verified": public_key_pem is not None}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify or sign a LUMO Hub v2 HTTPS OTA manifest.")
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--current-version", default="")
    parser.add_argument("--firmware-bin", default="")
    parser.add_argument("--pubkey-pem", default="")
    parser.add_argument("--allowed-hosts", default="")
    parser.add_argument("--sign-key-pem", default="", help="Optional offline private key path to compute signature_b64")
    args = parser.parse_args(argv)

    manifest_path = Path(args.manifest).resolve()
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    if args.sign_key_pem:
        manifest["signature_b64"] = sign_manifest(manifest, Path(args.sign_key_pem).read_bytes())
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    result = validate_manifest(
        manifest,
        current_version=args.current_version or None,
        firmware_bin=Path(args.firmware_bin).resolve() if args.firmware_bin else None,
        public_key_pem=Path(args.pubkey_pem).read_bytes() if args.pubkey_pem else None,
        allowed_hosts=args.allowed_hosts or None,
    )
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"OTA_VERIFY_FAILED: {exc}", file=sys.stderr)
        raise SystemExit(1)
