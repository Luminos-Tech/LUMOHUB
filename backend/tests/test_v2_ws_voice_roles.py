"""Phase 1.2 unit and negative tests: WS ticket/auth and voice crypto."""
import asyncio
import base64
import json
import pathlib
import struct
import unittest

from cryptography.exceptions import InvalidTag

from app.core import security_v2 as sec
from app.services.v2 import voice_crypto as vc

KEY_A = bytes(range(1, 33))
KEY_B = bytes(range(101, 133))


class WsTicketTests(unittest.TestCase):
    def test_single_use_double_spend_rejected(self):
        store = sec.WsTicketStore()
        t = store.issue({"user_id": 7})
        self.assertEqual(store.consume(t)["user_id"], 7)
        with self.assertRaises(sec.WsTicketError):
            store.consume(t)

    def test_concurrent_double_spend_only_one_wins(self):
        import threading
        store, wins, barrier = sec.WsTicketStore(), [], threading.Barrier(16)
        t = store.issue({"user_id": 1})

        def worker():
            barrier.wait()
            try:
                store.consume(t)
                wins.append(1)
            except sec.WsTicketError:
                pass
        ths = [threading.Thread(target=worker) for _ in range(16)]
        [x.start() for x in ths]
        [x.join() for x in ths]
        self.assertEqual(len(wins), 1)

    def test_ttl_30s_boundary_and_expired_ticket_is_burned(self):
        now = [0.0]
        store = sec.WsTicketStore(clock=lambda: now[0])
        ok, late = store.issue({"u": 1}), store.issue({"u": 2})
        now[0] = 29.9
        store.consume(ok)
        now[0] = 30.0
        with self.assertRaises(sec.WsTicketError) as ctx:
            store.consume(late)
        self.assertEqual(ctx.exception.code, "WS_TICKET_EXPIRED")
        with self.assertRaises(sec.WsTicketError) as again:
            store.consume(late)
        self.assertEqual(again.exception.code, "WS_TICKET_INVALID")

    def test_unknown_empty_and_none_rejected_and_ticket_not_stored_plain(self):
        store = sec.WsTicketStore()
        t = store.issue({})
        self.assertNotIn(t, store._items)
        for bad in ("", "nope", None):
            with self.assertRaises(sec.WsTicketError):
                store.consume(bad)

    def test_tickets_unique_high_entropy_and_module_helpers(self):
        self.assertEqual(len({sec.issue_ws_ticket(1) for _ in range(200)}), 200)
        self.assertEqual(sec.consume_ws_ticket_atomic(sec.issue_ws_ticket(5, household_id=9))["household_id"], 9)

    def test_store_cap_fails_closed(self):
        store = sec.WsTicketStore(max_items=2)
        store.issue({}), store.issue({})
        with self.assertRaises(sec.WsTicketError):
            store.issue({})


class FakeWs:
    def __init__(self, frame=None, delay=0.0):
        self.frame, self.delay = frame, delay

    async def receive_text(self):
        await asyncio.sleep(self.delay)
        return self.frame


class WsFirstFrameTests(unittest.TestCase):
    def run_ws(self, ws, timeout=0.05):
        return asyncio.run(sec.receive_ws_auth_ticket(ws, timeout=timeout))

    def test_valid_frame(self):
        t = "t" * 43
        self.assertEqual(self.run_ws(FakeWs(json.dumps({"type": "auth", "ticket": t}))), t)

    def test_timeout_when_no_frame(self):
        with self.assertRaises(sec.WsAuthError) as ctx:
            self.run_ws(FakeWs(frame="{}", delay=1.0), timeout=0.05)
        self.assertEqual(ctx.exception.code, "WS_AUTH_TIMEOUT")

    def test_default_timeout_is_10_seconds(self):
        self.assertEqual(sec.WS_AUTH_TIMEOUT_SECONDS, 10.0)
        self.assertEqual(sec.WS_TICKET_TTL_SECONDS, 30)

    def test_malformed_frames_rejected(self):
        bad = ["not json", "[]", "null", json.dumps({"type": "hello", "ticket": "t" * 43}),
               json.dumps({"type": "auth"}), json.dumps({"type": "auth", "ticket": 123}),
               json.dumps({"type": "auth", "ticket": "short"}), json.dumps({"type": "auth", "ticket": "t" * 5000})]
        for frame in bad:
            with self.subTest(frame=frame[:30]), self.assertRaises(sec.WsAuthError):
                self.run_ws(FakeWs(frame))


def pcm(seconds, rate=24000):
    return struct.pack("<h", 1000) * int(rate * seconds)


class VoiceCryptoTests(unittest.TestCase):
    def enc(self, pcm_data=None, **kw):
        args = dict(household_id=3, slot_key="greeting", audio_codec="pcm_24k", key=KEY_A)
        args.update(kw)
        return vc.encrypt_voice(pcm(1) if pcm_data is None else pcm_data, **args)

    def meta(self, e, **kw):
        m = dict(encryption_iv=e.encryption_iv, sha256_hash=e.sha256_hash, household_id=3,
                 slot_key="greeting", audio_codec="pcm_24k", key=KEY_A)
        m.update(kw)
        return m

    def test_roundtrip_and_metadata(self):
        data = pcm(1)
        e = self.enc(pcm_data=data)
        self.assertEqual(vc.decrypt_voice(e.ciphertext, **self.meta(e)), data)
        self.assertEqual(e.duration_ms, 1000)
        self.assertLessEqual(len(e.encryption_iv), 32)
        self.assertEqual(len(base64.b64decode(e.encryption_iv)), 12)
        self.assertEqual(len(e.sha256_hash), 64)
        self.assertNotIn(data[:64], e.ciphertext)

    def test_tamper_wrong_key_and_aad_binding_detected(self):
        e = self.enc()
        flipped = bytearray(e.ciphertext)
        flipped[10] ^= 1
        for kw in ({"key": KEY_B}, {"household_id": 4}, {"slot_key": "health"}, {"audio_codec": "pcm_16k"}):
            with self.subTest(kw=kw), self.assertRaises((InvalidTag, ValueError)):
                vc.decrypt_voice(e.ciphertext, **self.meta(e, **kw))
        with self.assertRaises(InvalidTag):
            vc.decrypt_voice(bytes(flipped), **self.meta(e))
        with self.assertRaises(InvalidTag):
            vc.decrypt_voice(e.ciphertext[:-1] + bytes([e.ciphertext[-1] ^ 1]), **self.meta(e))

    def test_checksum_mismatch_and_bad_iv(self):
        e = self.enc()
        with self.assertRaises(ValueError):
            vc.decrypt_voice(e.ciphertext, **self.meta(e, sha256_hash="0" * 64))
        for iv in ("not-base64!!", base64.b64encode(b"x" * 8).decode()):
            with self.assertRaises(ValueError):
                vc.decrypt_voice(e.ciphertext, **self.meta(e, encryption_iv=iv))

    def test_profile_limits(self):
        vc.encrypt_voice(pcm(30), household_id=1, slot_key="health", audio_codec="pcm_24k", key=KEY_A)
        vc.encrypt_voice(pcm(15, 16000), household_id=1, slot_key="health", audio_codec="pcm_16k", key=KEY_A)
        for data, codec in ((pcm(30.5), "pcm_24k"), (pcm(15.5, 16000), "pcm_16k"), (pcm(0.2), "pcm_24k"),
                            (b"\x00" * 48001, "pcm_24k"), (b"", "pcm_24k"), (pcm(1), "mp3"), (bytearray(pcm(1)), "pcm_24k")):
            with self.subTest(codec=codec, n=len(data)), self.assertRaises(ValueError):
                vc.encrypt_voice(data, household_id=1, slot_key="health", audio_codec=codec, key=KEY_A)

    def test_invalid_owner_or_slot_rejected(self):
        for kw in ({"household_id": 0}, {"slot_key": "../etc/passwd"}, {"slot_key": "other"}):
            with self.assertRaises(ValueError):
                self.enc(**kw)

    def test_oversized_ciphertext_rejected_before_decrypt(self):
        e = self.enc()
        with self.assertRaises(ValueError):
            vc.decrypt_voice(b"\x00" * (24000 * 2 * 30 + 17), **self.meta(e))

    def test_wav_header_is_exact_44_bytes_and_valid(self):
        n = 48000
        h = vc.wav_header(n, 24000)
        self.assertEqual(len(h), 44)
        riff, size, wave, fmt, fmt_len, tag, ch, rate, byte_rate, align, bits, data, dlen = struct.unpack("<4sI4s4sIHHIIHH4sI", h)
        self.assertEqual((riff, wave, fmt, data), (b"RIFF", b"WAVE", b"fmt ", b"data"))
        self.assertEqual((size, fmt_len, tag, ch, rate, byte_rate, align, bits, dlen),
                         (n + 36, 16, 1, 1, 24000, 48000, 2, 16, n))
        self.assertEqual(vc.wav_header(0, 16000)[24:28], struct.pack("<I", 16000))
        for args in ((3, 24000), (-2, 24000), (10, 44100), (1440002, 24000)):
            with self.assertRaises(ValueError):
                vc.wav_header(*args)

    def test_stream_yields_header_then_exact_pcm_in_chunks(self):
        data = pcm(2)
        e = self.enc(pcm_data=data)
        parts = list(vc.stream_voice_wav(e.ciphertext, chunk_size=10000, **self.meta(e)))
        self.assertEqual(len(parts[0]), 44)
        self.assertTrue(all(len(p) <= 10000 for p in parts[1:]))
        self.assertEqual(b"".join(parts[1:]), data)
        self.assertEqual(parts[0], vc.wav_header(len(data), 24000))

    def test_stream_emits_nothing_when_tampered(self):
        e = self.enc()
        bad = bytearray(e.ciphertext)
        bad[0] ^= 1
        emitted = []
        with self.assertRaises(InvalidTag):
            for chunk in vc.stream_voice_wav(bytes(bad), **self.meta(e)):
                emitted.append(chunk)
        self.assertEqual(emitted, [])

    def test_stream_rejects_bad_chunk_size(self):
        e = self.enc()
        for size in (0, -1, 2_000_000):
            with self.assertRaises(ValueError):
                list(vc.stream_voice_wav(e.ciphertext, chunk_size=size, **self.meta(e)))

    def test_module_never_touches_filesystem_or_tmp(self):
        src = pathlib.Path(vc.__file__).read_text(encoding="utf-8")
        for token in ("tempfile", "open(", "gettempdir", "/tmp", "NamedTemporaryFile"):
            self.assertNotIn(token, src)


if __name__ == "__main__":
    unittest.main()
