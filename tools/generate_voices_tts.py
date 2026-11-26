import argparse
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import wave


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_PROXY = "http://127.0.0.1:10808"
TTS_MODEL = "gemini-3.8-flash-tts"
TOTAL_BUDGET_BYTES = 200 * 1024

# 10 位角色 2.5~3.5 秒纯中文国风配音脚本（text 仅含台词，语气全部走 speech_metadata）
VOICE_PROFILES = {
    "heroine_archer": {
        "voice": "Aoede",
        "style": "飒爽清亮的中国女侠声线，语速干脆果决，饱含英气",
        "text": "风起林梢，惊鸿之羽，随君破阵！",
    },
    "su_yueniang": {
        "voice": "Sulafat",
        "style": "温润柔和的客栈掌柜女声，语调亲切关切，从容暖心",
        "text": "热汤已温好，侠士安心出猎，月娘等你归来。",
    },
    "shen_qingming": {
        "voice": "Kore",
        "style": "清雅温婉的江南茶艺女声，语速舒缓沉静，余韵悠长",
        "text": "静心凝神，饮罢此盏松风灵茗，百步穿杨。",
    },
    "bai_zhi": {
        "voice": "Sulafat",
        "style": "清丽温柔的山林医女声线，轻柔坚定，关怀备至",
        "text": "山林险恶，这帖百草固元散，定护你周全。",
    },
    "qingqiu_fox": {
        "voice": "Aoede",
        "style": "空灵悦耳带一丝灵动笑意的仙子声线，清脆轻快",
        "text": "瑞气临身，大荒奇珍，皆为有缘人绽放霞光。",
    },
    "hero_hunter": {
        "voice": "Gacrux",
        "style": "沉稳豪迈的关中武侠男声，底气十足，慷慨激昂",
        "text": "弯弓如满月，重矢破玄甲，今日定破荒兽！",
    },
    "lu_qingzhou": {
        "voice": "Sadaltager",
        "style": "潇洒从容的儒雅商侠男声，声音明朗带笑意",
        "text": "风浪再大，陆某四海良弓随行，助君满载而归！",
    },
    "xiao_hanyi": {
        "voice": "Charon",
        "style": "冷峻低沉的孤峰剑客男声，克制锋利，字字有力",
        "text": "气门已现，凝神一矢，莫留余地。",
    },
    "tieshou_laohu": {
        "voice": "Gacrux",
        "style": "粗犷洪亮的铁匠宗师中年男声，爽朗豪气",
        "text": "好钢经百炼，拿上老胡的新弓，射它个痛快！",
    },
    "river_fisher": {
        "voice": "Sadaltager",
        "style": "慈祥沉静的隐士老者男声，悠然自得，仙风道骨",
        "text": "观风听水，不急不躁，静候大鱼落网便是。",
    },
}


def resolve_ffmpeg_bin():
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg

        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and os.path.isfile(exe):
            return exe
    except Exception:
        pass
    raise FileNotFoundError("ffmpeg not found in PATH or imageio_ffmpeg")


def ensure_wav_bytes(raw_bytes, mime_type=""):
    if raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE":
        return raw_bytes
    # Gemini TTS 常返回 audio/L16;rate=24000 原始 16-bit 小端单声道 PCM，自动封装 WAV 头
    sample_rate = 24000
    if "rate=" in (mime_type or ""):
        try:
            sample_rate = int(mime_type.split("rate=")[1].split(";")[0].strip())
        except Exception:
            sample_rate = 24000
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(raw_bytes)
    return buf.getvalue()


def transcode_to_mp3(ffmpeg_bin, wav_bytes, out_mp3_path):
    os.makedirs(os.path.dirname(out_mp3_path), exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tf.write(wav_bytes)
        tmp_wav = tf.name
    try:
        cmd = [
            ffmpeg_bin,
            "-y",
            "-i",
            tmp_wav,
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ac",
            "1",
            "-ar",
            "24000",
            "-b:a",
            "40k",
            out_mp3_path,
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if proc.returncode != 0:
            raise RuntimeError(f"ffmpeg failed: {proc.stderr.strip()[:300]}")
        return os.path.getsize(out_mp3_path)
    finally:
        if os.path.isfile(tmp_wav):
            os.remove(tmp_wav)


def load_voice_slots():
    with open(os.path.join(ROOT, "operations", "manifests", "audio_manifest.json"), "r", encoding="utf-8") as f:
        audio_manifest = json.load(f)
    slots = []
    for item in audio_manifest.get("localVoiceHooks", []):
        cid = item["charId"]
        prof = VOICE_PROFILES[cid]
        slots.append({
            "charId": cid,
            "localPath": item["localPath"],
            "voice": prof["voice"],
            "style": prof["style"],
            "text": prof["text"],
        })
    return slots


def synthesize_one(client, types_mod, slot):
    resp = client.models.generate_content(
        model=TTS_MODEL,
        contents=types_mod.Content(
            role="user",
            parts=[
                types_mod.Part(
                    text=slot["text"],
                    speech_metadata=types_mod.SpeechMetadata(style=slot["style"]),
                )
            ],
        ),
        config=types_mod.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types_mod.SpeechConfig(
                voice_config=types_mod.VoiceConfig(
                    prebuilt_voice_config=types_mod.PrebuiltVoiceConfig(voice_name=slot["voice"])
                )
            ),
        ),
    )
    for cand in resp.candidates or []:
        for part in (cand.content.parts if cand.content else []) or []:
            if part.inline_data and part.inline_data.data:
                return ensure_wav_bytes(part.inline_data.data, part.inline_data.mime_type or "")
    raise RuntimeError(f"No audio inline_data returned for {slot['charId']}")


def main():
    parser = argparse.ArgumentParser(description="Generate 10 character voice-overs via gemini-3.8-flash-tts")
    parser.add_argument("--force", action="store_true", help="Overwrite existing MP3 files")
    parser.add_argument("--dry-run", action="store_true", help="Print voice plan without calling API")
    parser.add_argument("--only", default="", help="Comma-separated charIds")
    parser.add_argument("--proxy", default=DEFAULT_PROXY, help="Fallback proxy when direct request times out")
    args = parser.parse_args()

    slots = load_voice_slots()
    if args.only.strip():
        wanted = {s.strip() for s in args.only.split(",") if s.strip()}
        slots = [s for s in slots if s["charId"] in wanted]

    if args.dry_run:
        print(json.dumps({"model": TTS_MODEL, "count": len(slots), "slots": slots}, ensure_ascii=False, indent=2))
        return

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("GEMINI_API_KEY is not set. AudioManager.js will keep silent fallback until voices are generated.")
        sys.exit(1)

    from google import genai
    from google.genai import types

    ffmpeg_bin = resolve_ffmpeg_bin()
    client = genai.Client(api_key=api_key)

    total_bytes = 0
    for idx, slot in enumerate(slots, 1):
        out_abs = os.path.join(ROOT, slot["localPath"])
        if os.path.isfile(out_abs) and os.path.getsize(out_abs) > 512 and not args.force:
            sz = os.path.getsize(out_abs)
            total_bytes += sz
            print(f"[{idx}/{len(slots)}] SKIP {slot['charId']} ({sz} B)")
            continue

        print(f"[{idx}/{len(slots)}] TTS  {slot['charId']} ({slot['voice']}) -> {slot['localPath']} ...")
        try:
            wav_bytes = synthesize_one(client, types, slot)
        except Exception as first_err:
            if args.proxy and not os.environ.get("HTTPS_PROXY"):
                os.environ["HTTPS_PROXY"] = args.proxy
                os.environ["HTTP_PROXY"] = args.proxy
                client = genai.Client(api_key=api_key)
                wav_bytes = synthesize_one(client, types, slot)
            else:
                raise first_err

        sz = transcode_to_mp3(ffmpeg_bin, wav_bytes, out_abs)
        total_bytes += sz
        print(f"  [OK] {slot['charId']} ({sz} B)")

    print(json.dumps({
        "voicesGenerated": len(slots),
        "totalBytes": total_bytes,
        "totalKB": round(total_bytes / 1024, 2),
        "within200KBBudget": total_bytes <= TOTAL_BUDGET_BYTES,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
