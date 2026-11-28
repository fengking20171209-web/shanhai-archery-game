#!/usr/bin/env python3
"""
《山海猎魂录》V1.1 分包 pkg_tavern 音画合成兜底生成器
在 pkg_tavern/audio/ 下生成：
- bgm_tavern_dice.mp3 (118 BPM 竹笛 + 琵琶 + 堂鼓 + 梆子市井酒肆曲，循环无缝，单声道 24kHz MP3)
- roar_bear.wav (<= 35 KB，低频胸腔共鸣巨熊嘶吼)
- claw_tear.wav (<= 35 KB，重爪撕裂空气与砸地碎石瞬态)
- ice_shatter.wav / melee_light.wav / melee_heavy.wav / melee_thrust.wav / melee_slam.wav
- tavern_dice_shake.wav / tavern_cheer.wav / tavern_sigh.wav
所有文件均位于独立分包 pkg_tavern/audio/，主包体积增量严格为 0 KB。
"""

import math
import os
import random
import shutil
import struct
import subprocess
import tempfile
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "pkg_tavern", "audio")
SFX_SR = 22050
BGM_SR = 24000


def clamp_i16(v):
    iv = int(max(-1.0, min(1.0, v)) * 32767.0)
    return max(-32768, min(32767, iv))


def write_wav(path, samples, sr=SFX_SR):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(struct.pack(f"<{len(samples)}h", *[clamp_i16(s) for s in samples]))
    return os.path.getsize(path)


def synth_roar_bear():
    """0.58s 凶悍巨熊胸腔低频共鸣嘶吼（<= 26 KB）"""
    dur = 0.58
    n = int(SFX_SR * dur)
    rng = random.Random(1101)
    out = []
    ph1 = 0.0
    ph2 = 0.0
    lp = 0.0
    for i in range(n):
        t = i / SFX_SR
        p = t / dur
        env = min(1.0, p / 0.10) * ((1.0 - p) ** 0.75 if p > 0.55 else 1.0)
        growl_f = 68.0 + 42.0 * math.sin(math.pi * p) - 22.0 * p
        fm = 1.0 + 0.18 * math.sin(2.0 * math.pi * 24.0 * t)
        ph1 += 2.0 * math.pi * growl_f * fm / SFX_SR
        ph2 += 2.0 * math.pi * (growl_f * 2.15) / SFX_SR
        chest = 0.52 * math.sin(ph1) + 0.30 * math.sin(ph2) + 0.18 * math.sin(ph1 * 3.05)
        w = rng.random() * 2.0 - 1.0
        lp = lp + 0.16 * (w - lp)
        rasp = (w - lp) * (0.45 + 0.35 * math.sin(2.0 * math.pi * 31.0 * t))
        sub = 0.34 * math.sin(2.0 * math.pi * (46.0 - 10.0 * p) * t)
        out.append(math.tanh((chest + sub + rasp * 0.65) * 1.45) * env * 0.90)
    return out


def synth_claw_tear():
    """0.40s 重爪破空撕裂 + 砸地碎石冲击（<= 18 KB）"""
    dur = 0.40
    n = int(SFX_SR * dur)
    rng = random.Random(1102)
    out = []
    lp = 0.0
    for i in range(n):
        t = i / SFX_SR
        # 三道错峰利爪破空
        rip = 0.0
        for offset in (0.0, 0.045, 0.09):
            if t >= offset:
                dt = t - offset
                w = rng.random() * 2.0 - 1.0
                lp = lp + 0.35 * (w - lp)
                hp = w - lp
                rip += hp * math.exp(-dt * 24.0) * 0.55
        # 低频拍地重击 + 碎石脆响
        slam = math.sin(2.0 * math.pi * (54.0 + 135.0 * math.exp(-t * 26.0)) * t) * math.exp(-t * 11.0) * 0.78
        crack = (rng.random() * 2.0 - 1.0) * math.exp(-t * 44.0) * 0.45
        out.append(math.tanh((rip + slam + crack) * 1.25) * 0.90)
    return out


def synth_ice_shatter():
    """0.28s 寒冰凌空粉碎清脆冰晶音"""
    dur = 0.28
    n = int(SFX_SR * dur)
    rng = random.Random(1103)
    out = []
    freqs = (1760.0, 2349.3, 3136.0, 4186.0)
    for i in range(n):
        t = i / SFX_SR
        sparkle = sum(math.sin(2.0 * math.pi * f * t) * math.exp(-t * (14.0 + idx * 4.0)) for idx, f in enumerate(freqs)) * 0.28
        shatter = (rng.random() * 2.0 - 1.0) * math.exp(-t * 36.0) * 0.45
        out.append(math.tanh((sparkle + shatter) * 1.1) * 0.85)
    return out


def synth_melee_light():
    """0.22s 轻斩破风青碧刃鸣"""
    dur = 0.22
    n = int(SFX_SR * dur)
    rng = random.Random(1104)
    out = []
    lp = 0.0
    for i in range(n):
        t = i / SFX_SR
        p = t / dur
        w = rng.random() * 2.0 - 1.0
        lp = lp + (0.15 + 0.55 * (1.0 - p)) * (w - lp)
        whoosh = (w - lp) * math.sin(math.pi * p) * 0.85
        edge = math.sin(2.0 * math.pi * (920.0 - 420.0 * p) * t) * math.exp(-t * 20.0) * 0.32
        out.append(math.tanh((whoosh + edge) * 1.1) * 0.85)
    return out


def synth_melee_heavy():
    """0.32s 重劈金铁入肉 + 烈焰斩波"""
    dur = 0.32
    n = int(SFX_SR * dur)
    rng = random.Random(1105)
    out = []
    for i in range(n):
        t = i / SFX_SR
        thump = math.sin(2.0 * math.pi * (62.0 + 160.0 * math.exp(-t * 28.0)) * t) * math.exp(-t * 13.0) * 0.78
        steel = (0.35 * math.sin(2.0 * math.pi * 680.0 * t) + 0.24 * math.sin(2.0 * math.pi * 1390.0 * t)) * math.exp(-t * 15.0)
        bite = (rng.random() * 2.0 - 1.0) * math.exp(-t * 38.0) * 0.42
        out.append(math.tanh((thump + steel + bite) * 1.2) * 0.88)
    return out


def synth_melee_thrust():
    """0.24s 踏步突刺锐利穿透音"""
    dur = 0.24
    n = int(SFX_SR * dur)
    rng = random.Random(1106)
    out = []
    for i in range(n):
        t = i / SFX_SR
        p = t / dur
        zip_tone = math.sin(2.0 * math.pi * (420.0 + 880.0 * (1.0 - p)) * t) * math.exp(-t * 18.0) * 0.52
        air = (rng.random() * 2.0 - 1.0) * math.exp(-t * 26.0) * 0.45
        out.append(math.tanh((zip_tone + air) * 1.15) * 0.84)
    return out


def synth_melee_slam():
    """0.40s 破军震地砸地轰鸣"""
    dur = 0.40
    n = int(SFX_SR * dur)
    rng = random.Random(1107)
    out = []
    for i in range(n):
        t = i / SFX_SR
        boom = math.sin(2.0 * math.pi * (44.0 + 120.0 * math.exp(-t * 22.0)) * t) * math.exp(-t * 8.5) * 0.88
        gravel = (rng.random() * 2.0 - 1.0) * math.exp(-t * 24.0) * 0.48
        gong = math.sin(2.0 * math.pi * 220.0 * t) * math.exp(-t * 7.5) * 0.28
        out.append(math.tanh((boom + gravel + gong) * 1.25) * 0.90)
    return out


def synth_tavern_dice_shake():
    """0.58s 铜箍竹盅内三枚兽骨骰由密转疏撞壁滚动 + 扣案收尾声"""
    dur = 0.58
    n = int(SFX_SR * dur)
    rng = random.Random(1108)
    hits = [0.015, 0.055, 0.095, 0.14, 0.185, 0.235, 0.295, 0.365, 0.43]
    out = [0.0] * n
    for idx, ht in enumerate(hits):
        start = int(ht * SFX_SR)
        base_f = 1380.0 + (idx % 3) * 320.0 + rng.uniform(-80, 80)
        amp = 0.56 if idx < len(hits) - 2 else 0.72
        for j in range(min(int(0.055 * SFX_SR), n - start)):
            dt = j / SFX_SR
            bone = (
                0.55 * math.sin(2.0 * math.pi * base_f * dt)
                + 0.32 * math.sin(2.0 * math.pi * (base_f * 1.62) * dt)
                + 0.18 * math.sin(2.0 * math.pi * 520.0 * dt)
            ) * math.exp(-dt * 52.0)
            click = (rng.random() * 2.0 - 1.0) * math.exp(-dt * 125.0) * 0.28
            out[start + j] += (bone + click) * amp
    slam_start = int(0.51 * SFX_SR)
    for j in range(max(0, n - slam_start)):
        dt = j / SFX_SR
        thud = math.sin(2.0 * math.pi * (92.0 + 95.0 * math.exp(-dt * 32.0)) * dt) * math.exp(-dt * 26.0) * 0.85
        out[slam_start + j] += thud
    return [math.tanh(s * 1.1) * 0.86 for s in out]


def synth_tavern_dice_hit():
    """0.14s 单拍清脆骨骰撞壁声（供 0.00s / 0.18s / 0.36s 精准节拍同步触发）"""
    dur = 0.14
    n = int(SFX_SR * dur)
    rng = random.Random(1110)
    out = [0.0] * n
    for offset, f0, amp in ((0.0, 1560.0, 0.78), (0.038, 1980.0, 0.58), (0.072, 1340.0, 0.42)):
        start = int(offset * SFX_SR)
        for j in range(min(int(0.052 * SFX_SR), n - start)):
            dt = j / SFX_SR
            tone = (
                0.56 * math.sin(2.0 * math.pi * f0 * dt)
                + 0.30 * math.sin(2.0 * math.pi * (f0 * 1.58) * dt)
                + 0.18 * math.sin(2.0 * math.pi * 480.0 * dt)
            ) * math.exp(-dt * 58.0)
            snap = (rng.random() * 2.0 - 1.0) * math.exp(-dt * 140.0) * 0.32
            out[start + j] += (tone + snap) * amp
    return [math.tanh(s * 1.15) * 0.88 for s in out]


def synth_tavern_cup_slam():
    """0.18s 铜盅重拍落案厚重木响 + 盅内余震微响（0.55s 落案定音）"""
    dur = 0.18
    n = int(SFX_SR * dur)
    rng = random.Random(1111)
    out = []
    for i in range(n):
        t = i / SFX_SR
        wood = math.sin(2.0 * math.pi * (78.0 + 130.0 * math.exp(-t * 36.0)) * t) * math.exp(-t * 20.0) * 0.92
        brass = math.sin(2.0 * math.pi * 410.0 * t) * math.exp(-t * 34.0) * 0.24
        settle = 0.0
        if t >= 0.045:
            dt = t - 0.045
            settle = math.sin(2.0 * math.pi * 1680.0 * dt) * math.exp(-dt * 75.0) * 0.26
        noise = (rng.random() * 2.0 - 1.0) * math.exp(-t * 80.0) * 0.28
        out.append(math.tanh((wood + brass + settle + noise) * 1.18) * 0.90)
    return out


def synth_tavern_cheer():
    """0.44s 酒肆满堂欢呼与喜庆铜钱玉罄"""
    dur = 0.44
    n = int(SFX_SR * dur)
    rng = random.Random(1109)
    out = []
    notes = [(0.0, 523.25), (0.08, 659.25), (0.16, 783.99), (0.24, 1046.5)]
    for i in range(n):
        t = i / SFX_SR
        val = 0.0
        for st, f in notes:
            if t >= st:
                dt = t - st
                val += (0.36 * math.sin(2.0 * math.pi * f * dt) + 0.16 * math.sin(2.0 * math.pi * f * 2.0 * dt)) * math.exp(-dt * 10.5)
        clap = (rng.random() * 2.0 - 1.0) * (0.18 * math.sin(math.pi * min(1.0, t / dur))) * math.exp(-t * 4.5)
        out.append(math.tanh((val + clap) * 1.05) * 0.86)
    return out


def synth_tavern_sigh():
    """0.36s 失手温情叹息 + 温酒碗轻磕木桌"""
    dur = 0.36
    n = int(SFX_SR * dur)
    out = []
    for i in range(n):
        t = i / SFX_SR
        p = t / dur
        f = 340.0 * (1.0 - 0.38 * p)
        sigh = (0.45 * math.sin(2.0 * math.pi * f * t) + 0.20 * math.sin(2.0 * math.pi * f * 1.5 * t)) * math.sin(math.pi * p) * math.exp(-t * 3.5)
        cup = 0.0
        if t >= 0.18:
            dt = t - 0.18
            cup = math.sin(2.0 * math.pi * 620.0 * dt) * math.exp(-dt * 28.0) * 0.38
        out.append(math.tanh((sigh + cup) * 1.1) * 0.80)
    return out


def synth_bgm_tavern_dice_wav(wav_path):
    """生成 118 BPM 欢快市井国风酒肆乐（竹笛+琵琶+堂鼓+梆子+微弱暖炉环境底，约 16.27s 8小节无缝循环）"""
    bpm = 118.0
    beat_sec = 60.0 / bpm
    beats_total = 32  # 8 bars in 4/4
    dur = beats_total * beat_sec
    n = int(BGM_SR * dur)
    buf = [0.0] * n
    rng = random.Random(2026)

    # 五声音阶 D宫 (D4, E4, F#4, A4, B4, D5, E5, F#5, A5)
    scale = {
        "D4": 293.66, "E4": 329.63, "F#4": 369.99, "A4": 440.00, "B4": 493.88,
        "D5": 587.33, "E5": 659.25, "F#5": 739.99, "A5": 880.00
    }
    flute_melody = [
        (0.0, 0.5, "D5"), (0.5, 0.5, "E5"), (1.0, 1.0, "F#5"), (2.0, 0.5, "A5"), (2.5, 0.5, "F#5"), (3.0, 1.0, "E5"),
        (4.0, 0.5, "D5"), (4.5, 0.5, "B4"), (5.0, 1.0, "A4"), (6.0, 0.5, "B4"), (6.5, 0.5, "D5"), (7.0, 1.0, "E5"),
        (8.0, 0.5, "F#5"), (8.5, 0.5, "A5"), (9.0, 0.5, "F#5"), (9.5, 0.5, "E5"), (10.0, 1.0, "D5"), (11.0, 1.0, "B4"),
        (12.0, 0.5, "A4"), (12.5, 0.5, "B4"), (13.0, 1.0, "D5"), (14.0, 2.0, "D5"),
        (16.0, 0.5, "A5"), (16.5, 0.5, "F#5"), (17.0, 0.5, "E5"), (17.5, 0.5, "D5"), (18.0, 1.0, "E5"), (19.0, 1.0, "F#5"),
        (20.0, 0.5, "E5"), (20.5, 0.5, "D5"), (21.0, 1.0, "B4"), (22.0, 0.5, "A4"), (22.5, 0.5, "B4"), (23.0, 1.0, "D5"),
        (24.0, 0.5, "E5"), (24.5, 0.5, "F#5"), (25.0, 1.0, "A5"), (26.0, 0.5, "F#5"), (26.5, 0.5, "E5"), (27.0, 1.0, "D5"),
        (28.0, 0.5, "B4"), (28.5, 0.5, "D5"), (29.0, 1.0, "E5"), (30.0, 2.0, "D5"),
    ]
    pipa_pattern = ["D4", "A4", "D5", "A4", "E4", "B4", "E5", "B4"]

    # 1. 欢快竹笛主旋律（清亮气音+微颤音）
    for b_start, b_len, note_name in flute_melody:
        f = scale[note_name]
        s0 = int(b_start * beat_sec * BGM_SR)
        seg_n = int(b_len * beat_sec * BGM_SR)
        for j in range(seg_n):
            idx = (s0 + j) % n
            t = j / BGM_SR
            p = j / max(1, seg_n)
            env = min(1.0, p / 0.12) * (min(1.0, (1.0 - p) / 0.18))
            vib = 1.0 + 0.008 * math.sin(2.0 * math.pi * 5.8 * t)
            tone = 0.58 * math.sin(2.0 * math.pi * f * vib * t) + 0.22 * math.sin(2.0 * math.pi * f * 2.0 * t)
            breath = (rng.random() * 2.0 - 1.0) * 0.04
            buf[idx] += (tone + breath) * env * 0.30

    # 2. 琵琶八分音符滚弹伴奏
    for step in range(beats_total * 2):
        f = scale[pipa_pattern[step % len(pipa_pattern)]]
        s0 = int((step * 0.5) * beat_sec * BGM_SR)
        seg_n = int(0.32 * BGM_SR)
        for j in range(seg_n):
            idx = (s0 + j) % n
            t = j / BGM_SR
            pluck = (0.52 * math.sin(2.0 * math.pi * f * t) + 0.30 * math.sin(2.0 * math.pi * f * 2.0 * t) + 0.14 * math.sin(2.0 * math.pi * f * 3.0 * t)) * math.exp(-t * 11.5)
            buf[idx] += pluck * 0.22

    # 3. 堂鼓（强拍）+ 清脆梆子（反拍）
    for beat in range(beats_total):
        s0 = int(beat * beat_sec * BGM_SR)
        if beat % 2 == 0:
            # 堂鼓暖低音
            for j in range(int(0.18 * BGM_SR)):
                idx = (s0 + j) % n
                t = j / BGM_SR
                drum = math.sin(2.0 * math.pi * (78.0 + 62.0 * math.exp(-t * 28.0)) * t) * math.exp(-t * 14.0)
                buf[idx] += drum * (0.34 if beat % 4 == 0 else 0.22)
        else:
            # 梆子清脆木击
            for j in range(int(0.08 * BGM_SR)):
                idx = (s0 + j) % n
                t = j / BGM_SR
                clack = (math.sin(2.0 * math.pi * 1180.0 * t) + 0.5 * math.sin(2.0 * math.pi * 1840.0 * t)) * math.exp(-t * 58.0)
                buf[idx] += clack * 0.18

    # 4. 极低暖炉炭火与市井人声温润环境底噪
    lp = 0.0
    for i in range(n):
        w = rng.random() * 2.0 - 1.0
        lp = lp + 0.04 * (w - lp)
        buf[i] = math.tanh((buf[i] + lp * 0.05) * 1.05) * 0.86

    write_wav(wav_path, buf, sr=BGM_SR)


def resolve_ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    sfx_jobs = [
        ("roar_bear.wav", synth_roar_bear),
        ("claw_tear.wav", synth_claw_tear),
        ("ice_shatter.wav", synth_ice_shatter),
        ("melee_light.wav", synth_melee_light),
        ("melee_heavy.wav", synth_melee_heavy),
        ("melee_thrust.wav", synth_melee_thrust),
        ("melee_slam.wav", synth_melee_slam),
        ("tavern_dice_shake.wav", synth_tavern_dice_shake),
        ("tavern_dice_hit.wav", synth_tavern_dice_hit),
        ("tavern_cup_slam.wav", synth_tavern_cup_slam),
        ("tavern_cheer.wav", synth_tavern_cheer),
        ("tavern_sigh.wav", synth_tavern_sigh),
    ]
    for fn, gen in sfx_jobs:
        p = os.path.join(OUT_DIR, fn)
        sz = write_wav(p, gen(), sr=SFX_SR)
        if sz > 35 * 1024:
            raise RuntimeError(f"{fn} exceeds 35 KB limit: {sz} bytes")
        print(f"SFX {fn}: {sz} bytes ({sz / 1024:.2f} KB)")

    bgm_mp3 = os.path.join(OUT_DIR, "bgm_tavern_dice.mp3")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        synth_bgm_tavern_dice_wav(tmp_wav)
        ffmpeg_exe = resolve_ffmpeg()
        cmd = [
            ffmpeg_exe, "-y", "-i", tmp_wav,
            "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "40k",
            "-map_metadata", "-1", "-id3v2_version", "0",
            bgm_mp3,
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if proc.returncode != 0:
            raise RuntimeError(proc.stderr[-600:])
        print(f"BGM bgm_tavern_dice.mp3: {os.path.getsize(bgm_mp3)} bytes ({os.path.getsize(bgm_mp3) / 1024:.2f} KB)")
    finally:
        if os.path.isfile(tmp_wav):
            os.remove(tmp_wav)


if __name__ == "__main__":
    main()
