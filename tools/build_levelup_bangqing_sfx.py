#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Offline synthesizer for subpackages/pkg_audio/sfx_levelup_bangqing.wav (<= 8 KB).
Combines 180 Hz wood-clapper resonance (沉木梆) + 2.1 kHz bronze chime transient (青铜磬).
"""
import math
import os
import struct
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "subpackages", "pkg_audio", "sfx_levelup_bangqing.wav")


def build_bangqing_wav():
    sample_rate = 8000
    duration_sec = 0.40
    num_samples = int(sample_rate * duration_sec)
    frames = bytearray()

    for i in range(num_samples):
        t = i / sample_rate
        # 1. 180 Hz 沉木梆共鸣（带瞬态下潜包络与木腔二次泛音）
        bang_env = math.exp(-t * 28.0)
        bang_freq = 180.0 + 42.0 * math.exp(-t * 95.0)
        bang_sig = (
            0.54 * math.sin(2.0 * math.pi * bang_freq * t)
            + 0.22 * math.sin(2.0 * math.pi * 486.0 * t) * math.exp(-t * 42.0)
        ) * bang_env

        # 2. 2.1 kHz 清脆青铜磬瞬态（微延迟 12ms 错落叠入，双非谐泛音清越余韵）
        qt = max(0.0, t - 0.012)
        qing_gate = 1.0 if t >= 0.012 else 0.0
        qing_env = qing_gate * (1.0 - math.exp(-qt * 420.0)) * math.exp(-qt * 8.4)
        qing_sig = (
            0.46 * math.sin(2.0 * math.pi * 2100.0 * qt)
            + 0.19 * math.sin(2.0 * math.pi * 3192.0 * qt) * math.exp(-qt * 13.5)
        ) * qing_env

        # 尾部 25ms 余弦柔化收口消除截断爆音
        tail_fade = 1.0
        if t > duration_sec - 0.025:
            tail_fade = max(0.0, (duration_sec - t) / 0.025)

        mixed = max(-0.96, min(0.96, (bang_sig + qing_sig) * tail_fade))
        sample_i16 = int(round(mixed * 32767.0))
        frames.extend(struct.pack("<h", sample_i16))

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with wave.open(OUT_PATH, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(frames))

    size_bytes = os.path.getsize(OUT_PATH)
    assert size_bytes <= 8192, f"Output WAV exceeded 8 KB budget: {size_bytes} bytes"
    print(f"Synthesized {OUT_PATH} ({size_bytes} bytes <= 8192 bytes)")


if __name__ == "__main__":
    build_bangqing_wav()
