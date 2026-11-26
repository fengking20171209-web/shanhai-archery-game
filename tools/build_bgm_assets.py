#!/usr/bin/env python3
"""
《山海猎魂录》真实国风母带 BGM 裁切与压制脚本
从本地 H:\\Game_OST_Vault\\ShanHaiJing_V1 真实无损母带取音，经 FFmpeg：
- 截取 35~45 秒精华乐段
- EBU R128 响度归一化 loudnorm=I=-16:TP=-1.5:LRA=11（避免压过射箭与命中音效）
- 首尾 1.5s 淡入淡出无缝循环
- 单声道 24kHz 低码率 MP3 压制，3 首合计体积严控 <= 450 KB（460,800 字节）
"""

import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OST_VAULT = r"H:\Game_OST_Vault\ShanHaiJing_V1"
OUT_DIR = os.path.join(ROOT, "assets_main", "bgm")
MAX_TOTAL_BYTES = 450 * 1024  # 450 KB hard budget

TRACK_SPECS = [
    {
        "id": "camp",
        "filename": "bgm_camp.mp3",
        "source": os.path.join(OST_VAULT, "Sunlight Over Peach Blossom Village.wav"),
        "fallback": os.path.join(OST_VAULT, "wav_masters", "Lantern Light in the Mist.wav"),
        "startSec": 35.0,
        "durationSec": 36.0,
        "desc": "青松村营地 / 名士录 / 清风茶馆国风配乐",
    },
    {
        "id": "hunt",
        "filename": "bgm_hunt.mp3",
        "source": os.path.join(OST_VAULT, "Shadow Hunt in the Bamboo Forest.wav"),
        "fallback": os.path.join(OST_VAULT, "wav_masters", "Ancient Canyon Battle.wav"),
        "startSec": 40.0,
        "durationSec": 36.0,
        "desc": "山海三境常规猎场战斗配乐",
    },
    {
        "id": "boss",
        "filename": "bgm_boss.mp3",
        "source": os.path.join(OST_VAULT, "wav_masters", "Frenzy of the Dragon God.wav"),
        "fallback": os.path.join(OST_VAULT, "wav_masters", "Climax of the Mythic Realm.wav"),
        "startSec": 55.0,
        "durationSec": 36.0,
        "desc": "镇关首领与第四十重吞天饕餮激战配乐",
    },
]


def resolve_ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as exc:
        raise RuntimeError(f"FFmpeg not found in PATH or imageio_ffmpeg: {exc}")


def transcode_track(ffmpeg_exe, spec, bitrate_k=32, use_abr=False):
    src = spec["source"] if os.path.isfile(spec["source"]) else spec["fallback"]
    if not os.path.isfile(src):
        raise FileNotFoundError(f"Missing master WAV for {spec['id']}: {spec['source']}")

    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, spec["filename"])
    dur = float(spec["durationSec"])
    fade_out_start = max(0.0, dur - 1.5)

    # 先按精确时长截断并归一化响度，再对最终乐段施加首尾 1.5s 淡入淡出
    af = (
        f"atrim=start={spec['startSec']}:duration={dur},"
        f"asetpts=PTS-STARTPTS,"
        f"loudnorm=I=-16:TP=-1.5:LRA=11,"
        f"afade=t=in:st=0:d=1.5,"
        f"afade=t=out:st={fade_out_start:.2f}:d=1.5"
    )
    cmd = [
        ffmpeg_exe,
        "-y",
        "-i", src,
        "-vn",
        "-af", af,
        "-ac", "1",
        "-ar", "24000",
        "-c:a", "libmp3lame",
        "-b:a", f"{bitrate_k}k",
    ]
    if use_abr:
        cmd += ["-abr", "1"]
    cmd += [
        "-map_metadata", "-1",
        "-id3v2_version", "0",
        out_path,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed for {spec['filename']}:\n{proc.stderr[-800:]}")

    size_bytes = os.path.getsize(out_path)
    probe = subprocess.run([ffmpeg_exe, "-i", out_path], capture_output=True, text=True, encoding="utf-8", errors="replace")
    probe_lines = [ln.strip() for ln in probe.stderr.splitlines() if "Duration:" in ln or "Audio:" in ln]
    return {
        "id": spec["id"],
        "filename": spec["filename"],
        "relPath": f"assets_main/bgm/{spec['filename']}",
        "sourceName": os.path.basename(src),
        "startSec": spec["startSec"],
        "durationSec": dur,
        "bytes": size_bytes,
        "kb": round(size_bytes / 1024.0, 2),
        "probe": probe_lines,
    }


def main():
    ffmpeg_exe = resolve_ffmpeg()
    # 先尝试 34k ABR（高音质 32k/40k 混合帧）；若总大小超出 450 KB 自动回退至 32k CBR
    results = [transcode_track(ffmpeg_exe, spec, bitrate_k=34, use_abr=True) for spec in TRACK_SPECS]
    total_bytes = sum(r["bytes"] for r in results)
    mode = "34k_abr_mono_24khz"

    if total_bytes > MAX_TOTAL_BYTES:
        results = [transcode_track(ffmpeg_exe, spec, bitrate_k=32, use_abr=False) for spec in TRACK_SPECS]
        total_bytes = sum(r["bytes"] for r in results)
        mode = "32k_cbr_mono_24khz"

    if total_bytes > MAX_TOTAL_BYTES:
        raise SystemExit(f"BGM total {total_bytes} bytes exceeds 450 KB limit ({MAX_TOTAL_BYTES})")

    summary = {
        "ok": True,
        "encoderMode": mode,
        "totalBytes": total_bytes,
        "totalKB": round(total_bytes / 1024.0, 2),
        "limitKB": 450.0,
        "tracks": results,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
