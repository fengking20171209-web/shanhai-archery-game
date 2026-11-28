#!/usr/bin/env python3
"""
《山海猎魂录》Canvas 资产与包体红线门禁 (canvas_asset_gate.py)
核验：
1. 主包净体积严格 < 2.50 MB（并输出相对 2400 KB 安全水位余量）
2. 怪物/首领/武器/特效图集/开箱图标图集真透明校验（alpha_min < 255，杜绝假透明棋盘格入包）
3. 合规重绘立绘 heroine_linghu.webp / heroine_yixian.webp 与 pkg_loot/images/portraits/ 6 张独立半身立绘就位
4. 联动执行 wave_pressure_calibrator.py --strict 波次压力门禁
"""

import datetime
import json
import os
import subprocess
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import gate_deploy_ready as gdr  # noqa: E402

RECEIPT_PATH = os.path.join(ROOT, "operations", "receipts", "canvas_asset_gate.receipt.json")


def check_sprite_transparency():
    errors = []
    checked = []

    must_transparent_dirs = [
        (os.path.join(ROOT, "assets", "ui"), ("btn_", "icon_")),
        (os.path.join(ROOT, "assets_main", "art"), ("beast_", "boss_", "bow_", "crossbow_", "icon_")),
        (os.path.join(ROOT, "subpackages", "pkg_art_hd", "art"), ("beast_", "boss_", "bow_", "leg_", "fx_")),
        (os.path.join(ROOT, "pkg_loot", "images"), ("atlas_loot_", "atlas_shanhai_")),
    ]

    additive_black_key_fx = {
        "fx_shanhai_fire_nether_4x4.png",
        "fx_fire_core_4x4_png8_pq.png",
        "fx_lightning_beam_1x4_png8_pq.png",
        "fx_loot_aura_pack_png8_pq.png",
        "fx_slash_arc_4x2_png8_pq.png",
    }

    for folder, prefixes in must_transparent_dirs:
        if not os.path.isdir(folder):
            errors.append(f"Missing asset directory: {folder}")
            continue
        for fn in sorted(os.listdir(folder)):
            if not fn.lower().endswith((".png", ".webp")):
                continue
            if not fn.startswith(prefixes):
                continue
            fp = os.path.join(folder, fn)
            rel = os.path.relpath(fp, ROOT).replace("\\", "/")
            with Image.open(fp) as im:
                rgba = im.convert("RGBA")
                alpha_min, alpha_max = rgba.getchannel("A").getextrema()
                if fn in additive_black_key_fx:
                    r0, g0, b0, _ = rgba.getpixel((0, 0))
                    checked.append({"path": rel, "mode": "lighter_black_key", "cornerRGB": [r0, g0, b0]})
                    if max(r0, g0, b0) > 12:
                        errors.append(f"Additive FX atlas has non-black corner {r0,g0,b0}: {rel}")
                    continue
                checked.append({"path": rel, "mode": "alpha_cutout", "size": list(im.size), "alphaMin": alpha_min, "alphaMax": alpha_max})
                if alpha_min >= 255:
                    errors.append(f"Opaque sprite/atlas detected (alpha_min == 255, fake transparency risk): {rel}")

    required_portraits = [
        "assets_main/art/heroine_linghu.webp",
        "assets_main/art/heroine_yixian.webp",
        "pkg_loot/images/portraits/hero_qin_master.webp",
        "pkg_loot/images/portraits/hero_qin_focus.webp",
        "pkg_loot/images/portraits/hero_qin_grit.webp",
        "pkg_loot/images/portraits/hero_cutin_eyes.webp",
        "pkg_loot/images/portraits/guide_shen_master.webp",
        "pkg_loot/images/portraits/guide_shen_solemn.webp",
    ]
    for rel in required_portraits:
        fp = os.path.join(ROOT, rel.replace("/", os.sep))
        if not os.path.isfile(fp) or os.path.getsize(fp) < 1024:
            errors.append(f"Missing or empty compliant portrait asset: {rel}")

    return len(errors) == 0, {"checkedCount": len(checked), "errors": errors}


def main():
    budget_ok, budget_res = gdr.check_main_package_budget()
    alpha_ok, alpha_res = check_sprite_transparency()

    wave_proc = subprocess.run(
        [sys.executable, os.path.join(ROOT, "tools", "wave_pressure_calibrator.py"), "--strict"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=25,
    )
    wave_ok = wave_proc.returncode == 0
    wave_summary = {}
    if wave_proc.stdout.strip():
        try:
            wave_summary = json.loads(wave_proc.stdout.strip().splitlines()[-1])
        except Exception:
            wave_summary = {"raw": wave_proc.stdout.strip()}

    under_2400 = budget_res["packagedKB"] <= 2400.0
    all_passed = bool(budget_ok and under_2400 and alpha_ok and wave_ok)
    payload = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "allPassed": all_passed,
        "mainPackageKB": budget_res["packagedKB"],
        "mainPackageMB": budget_res["packagedMB"],
        "under2400KBTarget": under_2400,
        "spareUnder2560KB": round(2560.0 - budget_res["packagedKB"], 2),
        "spriteTransparency": alpha_res,
        "wavePressureGate": wave_summary,
        "budgetErrors": budget_res.get("errors", []),
    }
    os.makedirs(os.path.dirname(RECEIPT_PATH), exist_ok=True)
    with open(RECEIPT_PATH, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=2)

    print(json.dumps({
        "allPassed": all_passed,
        "mainPackageKB": budget_res["packagedKB"],
        "under2400KBTarget": payload["under2400KBTarget"],
        "spareUnder2560KB": payload["spareUnder2560KB"],
        "transparentSpritesChecked": alpha_res["checkedCount"],
        "wavePressurePassed": wave_ok,
        "errors": budget_res.get("errors", []) + alpha_res["errors"] + ([] if wave_ok else [wave_proc.stderr.strip() or "wave_pressure_failed"]),
    }, ensure_ascii=False))

    if not all_passed:
        sys.exit(1)


if __name__ == "__main__":
    main()
