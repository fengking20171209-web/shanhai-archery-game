import math
import os
import random
import struct
import wave

SAMPLE_RATE = 22050


def clamp_int16(val):
    v = int(max(-1.0, min(1.0, val)) * 32767.0)
    return max(-32768, min(32767, v))


def write_mono_wav(filepath, samples):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with wave.open(filepath, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = struct.pack(f"<{len(samples)}h", *[clamp_int16(s) for s in samples])
        wf.writeframes(frames)
    return os.path.getsize(filepath)


def synth_bow_draw():
    """木弓紧弦：0.34s 桑木低频弯曲共振 + 弓弦张力爬升纹理"""
    dur = 0.34
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(101)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        prog = i / n
        env = math.sin(math.pi * prog) ** 0.75
        base_f = 95.0 + 135.0 * (prog ** 1.3)
        creak_mod = 1.0 + 0.35 * math.sin(2.0 * math.pi * (16.0 + 10.0 * prog) * t)
        phase += 2.0 * math.pi * base_f / SAMPLE_RATE
        wood = 0.52 * math.sin(phase) + 0.24 * math.sin(phase * 2.03)
        grain = 0.12 * (rng.random() * 2.0 - 1.0) * (0.4 + 0.6 * math.sin(2.0 * math.pi * 28.0 * t))
        out.append((wood * creak_mod + grain) * env * 0.78)
    return out


def synth_arrow_shot():
    """羽箭破风：0.26s 弓弦清脆回弹瞬态 + 破空呼啸扫频"""
    dur = 0.26
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(202)
    out = []
    lp_state = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        twang_env = math.exp(-t * 26.0)
        twang = (
            0.55 * math.sin(2.0 * math.pi * (310.0 - 110.0 * (t / dur)) * t)
            + 0.25 * math.sin(2.0 * math.pi * 620.0 * t)
        ) * twang_env

        whoosh_env = math.sin(math.pi * min(1.0, t / dur)) ** 1.1 * math.exp(-t * 5.2)
        white = rng.random() * 2.0 - 1.0
        alpha = 0.18 + 0.45 * (1.0 - t / dur)
        lp_state = lp_state + alpha * (white - lp_state)
        band = white - lp_state
        out.append((twang + band * whoosh_env * 0.85) * 0.88)
    return out


def synth_hit_meat():
    """沉稳命中：0.20s 扎实低频俯冲鼓点 + 短促皮革瞬态"""
    dur = 0.20
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(303)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 56.0 + 130.0 * math.exp(-t * 32.0)
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        body = math.sin(phase) * math.exp(-t * 15.0)
        thud_click = (rng.random() * 2.0 - 1.0) * math.exp(-t * 55.0) * 0.42
        out.append((body * 0.82 + thud_click) * 0.9)
    return out


def synth_hit_crit():
    """金石破绽暴击：0.40s 清越金属泛音碰撞 + 破甲低音重击"""
    dur = 0.40
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(404)
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        impact = math.sin(2.0 * math.pi * (180.0 * math.exp(-t * 18.0) + 65.0) * t) * math.exp(-t * 14.0)
        ring = (
            0.42 * math.sin(2.0 * math.pi * 1046.5 * t) * math.exp(-t * 8.5)
            + 0.33 * math.sin(2.0 * math.pi * 1568.0 * t) * math.exp(-t * 10.5)
            + 0.24 * math.sin(2.0 * math.pi * 2489.0 * t) * math.exp(-t * 14.0)
            + 0.16 * math.sin(2.0 * math.pi * 3322.4 * t) * math.exp(-t * 18.0)
        )
        spark = (rng.random() * 2.0 - 1.0) * math.exp(-t * 48.0) * 0.35
        out.append((impact * 0.55 + ring * 0.72 + spark) * 0.88)
    return out


def synth_boss_roar():
    """低频号角震慑预警：0.92s 苍凉古铜号角五度共振 + 战鼓重击起音"""
    dur = 0.92
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(505)
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        prog = t / dur
        if prog < 0.12:
            horn_env = prog / 0.12
        elif prog < 0.72:
            horn_env = 1.0
        else:
            horn_env = max(0.0, (1.0 - prog) / 0.28)

        vib = 1.0 + 0.012 * math.sin(2.0 * math.pi * 5.5 * t)
        f1 = 98.0 * vib
        f2 = 147.0 * vib
        f3 = 196.0 * vib
        brass = (
            0.46 * math.sin(2.0 * math.pi * f1 * t)
            + 0.30 * math.sin(2.0 * math.pi * f2 * t)
            + 0.20 * math.sin(2.0 * math.pi * f3 * t)
            + 0.12 * math.sin(2.0 * math.pi * (f1 * 3.0) * t)
        ) * horn_env

        drum = math.sin(2.0 * math.pi * (62.0 + 70.0 * math.exp(-t * 20.0)) * t) * math.exp(-t * 7.5) * 0.55
        rumble = (rng.random() * 2.0 - 1.0) * math.exp(-t * 12.0) * 0.14
        out.append(math.tanh((brass + drum + rumble) * 1.15) * 0.85)
    return out


def synth_sky_beam():
    """暗黑3式大三和弦圣钟重锣共鸣：1.30s C大三和弦+高八度圣钟+低音铜锣余韵"""
    dur = 1.30
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(606)
    out = []
    chord_freqs = [
        (130.81, 0.34, 2.2),   # C3 低音铜锣基音
        (261.63, 0.28, 2.8),   # C4 温润中音
        (523.25, 0.36, 3.1),   # C5 主音圣钟
        (659.25, 0.30, 3.4),   # E5 大三度辉煌音
        (783.99, 0.30, 3.6),   # G5 纯五度共鸣
        (1046.50, 0.24, 4.2),  # C6 高八度流光泛音
        (1567.98, 0.14, 5.4),  # G6 晶莹星辉泛音
    ]
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = min(1.0, t / 0.008)
        val = 0.0
        for freq, amp, decay in chord_freqs:
            shimmer = 1.0 + 0.06 * math.sin(2.0 * math.pi * 4.2 * t + freq * 0.01)
            val += amp * math.sin(2.0 * math.pi * freq * t) * math.exp(-t * decay) * shimmer
        chime_strike = (rng.random() * 2.0 - 1.0) * math.exp(-t * 42.0) * 0.22
        out.append(math.tanh((val * attack + chime_strike) * 0.95) * 0.88)
    return out


def synth_quiver_pickup():
    """拾取箭袋与破盾灵鸣：0.28s 清脆竹木箭矢入囊 + 双音灵玉叮咚"""
    dur = 0.28
    n = int(SAMPLE_RATE * dur)
    rng = random.Random(707)
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        # 第一拍：清脆竹木入筒声
        clack = (rng.random() * 2.0 - 1.0) * math.exp(-t * 58.0) * 0.26
        tone1 = (
            0.48 * math.sin(2.0 * math.pi * 659.25 * t)
            + 0.24 * math.sin(2.0 * math.pi * 1318.5 * t)
        ) * math.exp(-t * 14.0)
        # 第二拍（0.075s 后）：清亮高音玉鸣
        tone2 = 0.0
        if t >= 0.075:
            dt2 = t - 0.075
            tone2 = (
                0.52 * math.sin(2.0 * math.pi * 987.77 * dt2)
                + 0.26 * math.sin(2.0 * math.pi * 1975.53 * dt2)
            ) * math.exp(-dt2 * 13.0)
        out.append(math.tanh((clack + tone1 + tone2) * 0.95) * 0.86)
    return out


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, "assets_main", "sfx")
    tasks = [
        ("bow_draw.wav", synth_bow_draw),
        ("arrow_shot.wav", synth_arrow_shot),
        ("hit_meat.wav", synth_hit_meat),
        ("hit_crit.wav", synth_hit_crit),
        ("boss_roar.wav", synth_boss_roar),
        ("sky_beam.wav", synth_sky_beam),
        ("quiver_pickup.wav", synth_quiver_pickup),
    ]
    total_bytes = 0
    for filename, fn in tasks:
        samples = fn()
        size = write_mono_wav(os.path.join(out_dir, filename), samples)
        total_bytes += size
        print(f"Generated {filename}: {size} bytes")

    print(f"Total SFX size: {total_bytes} bytes ({total_bytes / 1024:.2f} KB)")
    if total_bytes >= 250 * 1024:
        raise RuntimeError(f"SFX budget exceeded 250 KB: {total_bytes} bytes")


if __name__ == "__main__":
    main()
