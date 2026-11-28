#!/usr/bin/env python3
"""
《山海猎魂录》暗黑3玄铁秘窟巨箱素材一键裁切与高压缩工具
- 源图：raw_loot_downloads/chest_diablo_relic.jpg
- 输出：pkg_loot/images/chest_diablo_relic.webp（严格 <= 42 KB，无字高清 + 黑曜深底边缘羽化）
"""

import math
import os
from PIL import Image, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_PATH = os.path.join(ROOT, "raw_loot_downloads", "chest_diablo_relic.jpg")
OUT_DIR = os.path.join(ROOT, "pkg_loot", "images")
OUT_WEBP = os.path.join(OUT_DIR, "chest_diablo_relic.webp")
MAX_BYTES = 42 * 1024


def apply_obsidian_edge_feather(img_rgb, bg_color=(8, 10, 14)):
    """对四边做柔和黑曜深底渐隐羽化，避免贴图铺设在深色秘窟祭坛上出现矩形硬切边"""
    w, h = img_rgb.size
    out = img_rgb.copy()
    px = out.load()
    br, bg, bb = bg_color
    for y in range(h):
        ny = (y / max(1, h - 1)) * 2.0 - 1.0  # -1..1
        # 顶部羽化稍柔、底边略收，保留中央宝箱与财宝完整高光
        v_top = min(1.0, y / max(1.0, h * 0.14))
        v_bot = min(1.0, (h - 1 - y) / max(1.0, h * 0.10))
        vy = min(v_top, v_bot)
        for x in range(w):
            nx = (x / max(1, w - 1)) * 2.0 - 1.0
            v_side = min(1.0, min(x, w - 1 - x) / max(1.0, w * 0.12))
            rad = math.hypot(nx * 0.92, ny * 0.95)
            v_rad = 1.0 if rad <= 0.78 else max(0.0, 1.0 - (rad - 0.78) / 0.42)
            alpha = max(0.0, min(1.0, min(vy, v_side) * (0.45 + 0.55 * v_rad)))
            if alpha < 0.999:
                r, g, b = px[x, y]
                px[x, y] = (
                    int(r * alpha + br * (1.0 - alpha)),
                    int(g * alpha + bg * (1.0 - alpha)),
                    int(b * alpha + bb * (1.0 - alpha)),
                )
    return out


def build_chest_asset():
    if not os.path.isfile(SRC_PATH):
        print(f"Source image not found ({SRC_PATH}); pure Canvas 3D fallback will be used.")
        return False

    os.makedirs(OUT_DIR, exist_ok=True)
    im = Image.open(SRC_PATH).convert("RGB")
    sw, sh = im.size

    # 精准裁切中央开盖玄铁巨箱与满溢古币珍宝主体（剔除顶部与右下角任何潜在边沿杂点/角标）
    crop_box = (
        int(sw * 0.01),
        int(sh * 0.365),
        int(sw * 0.99),
        int(sh * 0.895),
    )
    cropped = im.crop(crop_box)
    resized = cropped.resize((512, 480), Image.Resampling.LANCZOS)
    # 轻微强化暗黑对比度与金属锐度
    resized = ImageEnhance.Contrast(resized).enhance(1.06)
    feathered = apply_obsidian_edge_feather(resized)

    chosen_q = None
    chosen_sz = 0
    for q in (84, 80, 76, 72, 68, 64, 58, 52):
        feathered.save(OUT_WEBP, format="WEBP", quality=q, method=6)
        sz = os.path.getsize(OUT_WEBP)
        if sz <= MAX_BYTES:
            chosen_q = q
            chosen_sz = sz
            break

    if chosen_q is None:
        # 极端情况轻微降分辨率保体积严格 <= 42 KB
        smaller = feathered.resize((448, 420), Image.Resampling.LANCZOS)
        smaller.save(OUT_WEBP, format="WEBP", quality=64, method=6)
        chosen_q = 64
        chosen_sz = os.path.getsize(OUT_WEBP)

    if chosen_sz > MAX_BYTES:
        raise RuntimeError(f"Generated WebP exceeds 42 KB budget: {chosen_sz} bytes")

    print(
        f"Built {os.path.relpath(OUT_WEBP, ROOT)}: {chosen_sz} bytes "
        f"({chosen_sz / 1024:.2f} KB <= 42.00 KB, quality={chosen_q})"
    )
    return True


if __name__ == "__main__":
    build_chest_asset()
