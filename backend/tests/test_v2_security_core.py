"""Phase 1.2 unit and negative tests: config fail-fast, passwords, proxy token, device secret, HMAC.

unittest style (matches existing suite; pytest collects it). Tests needing passlib/argon2
are skipped with an explicit reason when those packages are missing.
"""
import base64
import importlib.util
import unittest

from app.core import security_v2 as sec
from app.core.config import ConfigError, Settings, decode_key32

KEY_A = bytes(range(1, 33))
KEY_B = bytes(range(101, 133))
B64_A = base64.b64encode(KEY_A).decode()
B64_B = base64.b64encode(KEY_B).decode()
PROXY = "p" * 8 + "Xk29QmZr7TnB4wLs5VdY1cHe3GfJ0aUo"
HAS_PASSLIB = importlib.util.find_spec("passlib") is not None and importlib.util.find_spec("argon2") is not None


def make_settings(**kw):
    base = dict(APP_ENV="test", DATABASE_URL="postgresql://lumo_app:x@db/d",
                MIGRATOR_DATABASE_URL="postgresql://lumo_migrator:x@db/d",
                SECRET_KEY="unit-test-jwt-secret-key-min-32bytes", ALGORITHM="HS256",
                MASTER_VOICE_ENC_KEY=B64_A, MASTER_DEVICE_SECRET_KEY=B64_B, INTERNAL_PROXY_TOKEN=PROXY)
    base.update(kw)
    return Settings(VAPID_PUBLIC_KEY="a", VAPID_PRIVATE_KEY="b", **base)


class ConfigFailFastTests(unittest.TestCase):
    def test_valid_base64_hex_and_urlsafe(self):
        self.assertEqual(decode_key32(B64_A, "K"), KEY_A)
        self.assertEqual(decode_key32(KEY_A.hex(), "K"), KEY_A)
        self.assertEqual(decode_key32(base64.urlsafe_b64encode(KEY_A).decode(), "K"), KEY_A)

    def test_rejects_missing_short_garbage_and_placeholder(self):
        for bad in ("", "   ", "short", base64.b64encode(b"x" * 16).decode(), "!!notbase64!!",
                    base64.b64encode(b"\x00" * 32).decode(), base64.b64encode(b"ab" * 16).decode()):
            with self.subTest(bad=bad[:12]), self.assertRaises(ConfigError):
                decode_key32(bad, "K")

    def test_error_message_never_contains_secret(self):
        secret = base64.b64encode(b"z" * 31).decode()
        with self.assertRaises(ConfigError) as ctx:
            decode_key32(secret, "MASTER_VOICE_ENC_KEY")
        self.assertNotIn(secret, str(ctx.exception))

    def test_validate_ok_and_collects_all_problems(self):
        make_settings().validate_v2_secrets()
        with self.assertRaises(ConfigError) as ctx:
            make_settings(MASTER_VOICE_ENC_KEY="", INTERNAL_PROXY_TOKEN="short").validate_v2_secrets()
        msg = str(ctx.exception)
        self.assertIn("MASTER_VOICE_ENC_KEY", msg)
        self.assertIn("INTERNAL_PROXY_TOKEN", msg)

    def test_keys_must_differ_and_db_roles_must_differ(self):
        with self.assertRaisesRegex(ConfigError, "different"):
            make_settings(MASTER_DEVICE_SECRET_KEY=B64_A).validate_v2_secrets()
        same = "postgresql://lumo_app:x@db/d"
        with self.assertRaisesRegex(ConfigError, "differ"):
            make_settings(MIGRATOR_DATABASE_URL=same).validate_v2_secrets()

    def test_production_is_strict_and_refuses_create_all(self):
        s = make_settings(APP_ENV="production", DEV_CREATE_ALL=True)
        self.assertTrue(s.v2_strict)
        with self.assertRaisesRegex(ConfigError, "DEV_CREATE_ALL"):
            s.validate_v2_secrets()

    def test_production_never_autogenerates_vapid(self):
        s = Settings(APP_ENV="production", VAPID_PUBLIC_KEY="", VAPID_PRIVATE_KEY="")
        self.assertEqual((s.VAPID_PUBLIC_KEY, s.VAPID_PRIVATE_KEY), ("", ""))

    def test_no_default_secrets(self):
        s = Settings(APP_ENV="test", VAPID_PUBLIC_KEY="a", VAPID_PRIVATE_KEY="b")
        self.assertEqual((s.MASTER_VOICE_ENC_KEY, s.MASTER_DEVICE_SECRET_KEY, s.INTERNAL_PROXY_TOKEN), ("", "", ""))


@unittest.skipUnless(HAS_PASSLIB, "passlib/argon2-cffi not installed in this interpreter")
class PasswordTests(unittest.TestCase):
    def test_new_hash_is_argon2_and_verifies_without_rehash(self):
        h = sec.hash_password("S3cret!pw")
        self.assertTrue(h.startswith("$argon2"))
        self.assertEqual(sec.verify_and_lazy_rehash("S3cret!pw", h), (True, None))

    def test_bcrypt_v1_hash_verifies_and_is_rehashed_to_argon2(self):
        from passlib.hash import bcrypt
        old = bcrypt.hash("S3cret!pw")
        ok, new = sec.verify_and_lazy_rehash("S3cret!pw", old)
        self.assertTrue(ok)
        self.assertTrue(new.startswith("$argon2"))
        self.assertEqual(sec.verify_and_lazy_rehash("S3cret!pw", new), (True, None))

    def test_wrong_password_never_rehashes(self):
        from passlib.hash import bcrypt
        self.assertEqual(sec.verify_and_lazy_rehash("nope", bcrypt.hash("S3cret!pw")), (False, None))

    def test_garbage_and_empty_hash_fail_closed(self):
        for bad in ("", "plaintext", "$2b$12$short"):
            self.assertEqual(sec.verify_and_lazy_rehash("x", bad), (False, None))
        self.assertEqual(sec.verify_and_lazy_rehash("", sec.hash_password("a")), (False, None))


class ProxyTokenTests(unittest.TestCase):
    def test_accepts_exact(self):
        sec.verify_internal_proxy_token(PROXY, expected=PROXY)

    def test_rejects_missing_wrong_and_prefix(self):
        for bad in (None, "", "x" * 40, PROXY[:-1], PROXY + "x"):
            with self.subTest(bad=bad), self.assertRaises(sec.ProxyTokenError):
                sec.verify_internal_proxy_token(bad, expected=PROXY)

    def test_unconfigured_server_token_fails_closed(self):
        for bad in ("", "short", "a" * 40):
            with self.subTest(bad=bad), self.assertRaises(ConfigError):
                make_settings(INTERNAL_PROXY_TOKEN=bad).proxy_token_value()


class DeviceSecretTests(unittest.TestCase):
    def test_roundtrip_bound_to_serial(self):
        secret = sec.generate_device_secret()
        enc = sec.encrypt_device_secret(secret, "LH2-8F3K9A2B", key=KEY_B)
        self.assertTrue(enc.startswith("v1."))
        self.assertEqual(sec.decrypt_device_secret(enc, "LH2-8F3K9A2B", key=KEY_B), secret)

    def test_wrong_key_serial_tamper_and_format_rejected(self):
        enc = sec.encrypt_device_secret(b"s" * 32, "LH2-AAAA", key=KEY_B)
        raw = bytearray(base64.urlsafe_b64decode(enc[3:] + "=="))
        raw[-1] ^= 1
        tampered = "v1." + base64.urlsafe_b64encode(bytes(raw)).rstrip(b"=").decode()
        for token, serial, key in ((enc, "LH2-AAAA", KEY_A), (enc, "LH2-BBBB", KEY_B),
                                   (tampered, "LH2-AAAA", KEY_B), ("v9." + enc[3:], "LH2-AAAA", KEY_B), ("junk", "LH2-AAAA", KEY_B)):
            with self.subTest(serial=serial), self.assertRaises(sec.SecretCryptoError):
                sec.decrypt_device_secret(token, serial, key=key)

    def test_nonce_is_random_per_encryption(self):
        a = sec.encrypt_device_secret(b"s" * 32, "LH2-AAAA", key=KEY_B)
        b = sec.encrypt_device_secret(b"s" * 32, "LH2-AAAA", key=KEY_B)
        self.assertNotEqual(a, b)


class HubHmacTests(unittest.TestCase):
    NOW = 1_795_582_800
    SECRET = b"d" * 32
    NONCE = "n0nceAAAAAAAAAAA"

    def setUp(self):
        self.store = sec.InMemoryNonceStore()

    def headers(self, body=b"{}", ts=None, nonce=None, method="POST", path="/api/v2/lumo/audio", secret=None):
        ts = self.NOW if ts is None else ts
        nonce = nonce or self.NONCE
        sig = sec.sign_hub_request(secret or self.SECRET, method, path, ts, nonce, body)
        return sec.parse_hub_headers({"X-Device-Serial": "LH2-8F3K9A2B", "X-Timestamp": str(ts),
                                      "X-Nonce": nonce, "X-Signature": sig})

    def verify(self, h, body=b"{}", method="POST", path="/api/v2/lumo/audio", now=None):
        sec.verify_hub_signature(secret=self.SECRET, method=method, path=path, headers=h, body=body,
                                 now=self.NOW if now is None else now, store=self.store, boot_floor=0)

    def code(self, fn):
        with self.assertRaises(sec.HubAuthError) as ctx:
            fn()
        return ctx.exception.code

    def test_valid_request_passes_and_canonical_format_matches_spec(self):
        self.verify(self.headers())
        expected = b"POST\n/api/v2/x\n123\nabc\n" + sec.sha256_hex(b"body").encode()
        self.assertEqual(sec.canonical_request("post", "/api/v2/x", 123, "abc", b"body"), expected)

    def test_replay_same_nonce_rejected_even_when_valid(self):
        h = self.headers()
        self.verify(h)
        self.assertEqual(self.code(lambda: self.verify(h)), "HUB_NONCE_REPLAY")

    def test_tampering_body_path_method_timestamp_secret(self):
        h = self.headers(body=b'{"a":1}')
        cases = {"body": lambda: self.verify(h, body=b'{"a":2}'),
                 "path": lambda: self.verify(h, body=b'{"a":1}', path="/api/v2/other"),
                 "method": lambda: self.verify(h, body=b'{"a":1}', method="PUT"),
                 "secret": lambda: self.verify(self.headers(body=b'{"a":1}', secret=b"e" * 32), body=b'{"a":1}')}
        for name, fn in cases.items():
            with self.subTest(name):
                self.assertEqual(self.code(fn), "HUB_SIGNATURE_INVALID")
        forged = sec.HubSignatureHeaders(h.serial, h.timestamp + 1, h.nonce, h.signature)
        self.assertEqual(self.code(lambda: self.verify(forged, body=b'{"a":1}')), "HUB_SIGNATURE_INVALID")

    def test_clock_skew_boundaries(self):
        self.verify(self.headers(nonce="a" * 16), now=self.NOW + 60)
        self.verify(self.headers(nonce="b" * 16), now=self.NOW - 60)
        for i, delta in enumerate((61, -61, 3600)):
            h = self.headers(nonce=f"c{i}" + "x" * 14)
            self.assertEqual(self.code(lambda: self.verify(h, now=self.NOW + delta)), "HUB_TIMESTAMP_SKEW")

    def test_bad_signature_does_not_burn_nonce(self):
        good = self.headers()
        bad = sec.HubSignatureHeaders(good.serial, good.timestamp, good.nonce, "0" * 64)
        self.assertEqual(self.code(lambda: self.verify(bad)), "HUB_SIGNATURE_INVALID")
        self.verify(good)

    def test_same_nonce_different_hub_is_independent(self):
        self.assertTrue(self.store.claim("A:" + self.NONCE, 120))
        self.assertTrue(self.store.claim("B:" + self.NONCE, 120))

    def test_nonce_expires_after_ttl(self):
        t = [0.0]
        store = sec.InMemoryNonceStore(clock=lambda: t[0])
        self.assertTrue(store.claim("k", 120))
        t[0] = 119
        self.assertFalse(store.claim("k", 120))
        t[0] = 121
        self.assertTrue(store.claim("k", 120))

    def test_nonce_claim_is_atomic_across_threads(self):
        import threading
        results, start = [], threading.Barrier(16)

        def worker():
            start.wait()
            results.append(self.store.claim("race", 120))
        threads = [threading.Thread(target=worker) for _ in range(16)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(results.count(True), 1)

    def test_pre_boot_timestamp_refused(self):
        h = self.headers()
        err = self.code(lambda: sec.verify_hub_signature(secret=self.SECRET, method="POST", path="/api/v2/lumo/audio",
                                                          headers=h, body=b"{}", now=self.NOW, store=self.store,
                                                          boot_floor=self.NOW + 1))
        self.assertEqual(err, "HUB_TIMESTAMP_BEFORE_BOOT")

    def test_malformed_headers_rejected(self):
        ok = {"x-device-serial": "LH2-8F3K9A2B", "x-timestamp": "1795582800", "x-nonce": self.NONCE, "x-signature": "a" * 64}
        for key, bad in (("x-timestamp", "-5"), ("x-timestamp", "abc"), ("x-nonce", "short"), ("x-nonce", "a b" * 8),
                         ("x-signature", "zz" * 32), ("x-device-serial", "bad serial!")):
            with self.subTest(key=key, bad=bad):
                self.assertEqual(self.code(lambda: sec.parse_hub_headers({**ok, key: bad})), "HUB_AUTH_HEADERS_INVALID")
        for missing in ok:
            self.assertEqual(self.code(lambda: sec.parse_hub_headers({k: v for k, v in ok.items() if k != missing})),
                             "HUB_AUTH_HEADERS_INVALID")

    def test_store_overflow_fails_closed(self):
        store = sec.InMemoryNonceStore(max_items=4)
        for i in range(4):
            self.assertTrue(store.claim(f"k{i}", 120))
        with self.assertRaises(sec.HubAuthError):
            store.claim("k-new", 120)


if __name__ == "__main__":
    unittest.main()
