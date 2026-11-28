#!/usr/bin/env python3
"""
《山海猎魂录》通关宝箱战利品结算美术母版切分、抠底对齐与分包压制脚本
- 输入（raw_loot_downloads/，不入微信包）：
  1. bg_loot_chest_victory_raw.png  -> pkg_loot/images/bg_loot_chest_victory.webp (540x960, <= 55 KB)
  2. atlas_loot_equip_4x4_raw.png   -> 切分对齐 16 张 128x128 透明底图标 -> pkg_loot/images/atlas_loot_equip_4x4.webp (512x512, <= 55 KB)
  3. atlas_loot_materials_3x3_raw.png -> 切分对齐 9 张 128x128 透明底图标 -> pkg_loot/images/atlas_loot_materials_3x3.webp (384x384, <= 35 KB)
- 同时输出单张 128x128 验图至 raw_loot_downloads/sliced_icons/，并清理废弃旧底图 chest_diablo_relic.webp
- 总增量严格 <= 160 KB
"""

from collections import deque
import json
import os
import sys
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "raw_loot_downloads")
SLICED_PREVIEW_DIR = os.path.join(RAW_DIR, "sliced_icons")
OUT_DIR = os.path.join(ROOT, "pkg_loot", "images")
OBSOLETE_CHEST = os.path.join(OUT_DIR, "chest_diablo_relic.webp")

EQUIP_SLOTS_4X4 = [
    # Row 0: 神弓与弩
    "eq_bow_pine", "eq_bow_rosewood", "eq_bow_golden_eagle", "eq_xbow_bronze",
    # Row 1: 箭囊与甲胄
    "eq_quiver_willow", "eq_quiver_wolf", "eq_armor_leather", "eq_armor_mingguang",
    # Row 2: 冠冕与佩饰
    "eq_helm_crown", "eq_helm_iron", "eq_pendant_jade", "eq_ring_talisman",
    # Row 3: 古卷设计图与神弓残片
    "eq_blueprint_bamboo", "eq_blueprint_bronze", "eq_scroll_vermilion", "eq_sunbow_shard",
]

MATERIAL_SLOTS_3X3 = [
    # Row 0: 猎肉与胆
    "mat_meat_boar", "mat_meat_boss", "mat_snake_gall",
    # Row 1: 矿石与甲壳
    "mat_iron_ore", "mat_red_carapace", "mat_venom_core",
    # Row 2: 晶魄与丹药
    "mat_ice_crystal", "mat_beast_bone", "mat_potion_celadon",
]

TILE_SIZE = 128
INNER_BOX = 110


def find_raw_path(stem):
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        cand = os.path.join(RAW_DIR, f"{stem}{ext}")
        if os.path.isfile(cand):
            return cand
    raise FileNotFoundError(f"Missing raw art master: {os.path.join(RAW_DIR, stem)}.png")


def save_webp_under_budget(img, out_path, max_bytes, qualities=(86, 82, 78, 74, 70, 66, 62, 58, 54, 50, 46)):
    for q in qualities:
        img.save(out_path, format="WEBP", quality=q, method=6, alpha_quality=max(70, q))
        sz = os.path.getsize(out_path)
        if sz <= max_bytes:
            return q, sz
    raise RuntimeError(f"{os.path.basename(out_path)} still exceeds {max_bytes} B (got {os.path.getsize(out_path)} B)")


def build_victory_background():
    src = find_raw_path("bg_loot_chest_victory_raw")
    out_path = os.path.join(OUT_DIR, "bg_loot_chest_victory.webp")
    im = Image.open(src).convert("RGB")
    sw, sh = im.size
    target_w, target_h = 540, 960
    target_ratio = target_w / target_h
    cur_ratio = sw / sh
    if abs(cur_ratio - target_ratio) > 0.005:
        if cur_ratio > target_ratio:
            new_w = int(round(sh * target_ratio))
            x0 = (sw - new_w) // 2
            im = im.crop((x0, 0, x0 + new_w, sh))
        else:
            new_h = int(round(sw / target_ratio))
            y0 = (sh - new_h) // 2
            im = im.crop((0, y0, sw, y0 + new_h))
    resized = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
    resized = ImageEnhance.Contrast(resized).enhance(1.04)
    resized = ImageEnhance.Color(resized).enhance(1.05)
    q, sz = save_webp_under_budget(resized, out_path, 55 * 1024)
    return {
        "file": os.path.relpath(out_path, ROOT).replace("\\", "/"),
        "size": [target_w, target_h],
        "quality": q,
        "bytes": sz,
        "kb": round(sz / 1024, 2),
        "budget_kb": 55.0,
    }


def find_grid_valleys(arr_rgb, rows, cols):
    luma = 0.299 * arr_rgb[:, :, 0] + 0.587 * arr_rgb[:, :, 1] + 0.114 * arr_rgb[:, :, 2]
    h, w = luma.shape
    row_prof = luma.mean(axis=1)
    col_prof = luma.mean(axis=0)
    ys = [0]
    for r in range(1, rows):
        est = int(round(r * h / rows))
        lo, hi = max(0, est - int(h * 0.08)), min(h, est + int(h * 0.08))
        ys.append(lo + int(np.argmin(row_prof[lo:hi])))
    ys.append(h)

    xs = [0]
    for c in range(1, cols):
        est = int(round(c * w / cols))
        lo, hi = max(0, est - int(w * 0.08)), min(w, est + int(w * 0.08))
        xs.append(lo + int(np.argmin(col_prof[lo:hi])))
    xs.append(w)
    return xs, ys


def extract_clean_transparent_icon(cell_rgb):
    """从纯黑底单元中边缘洪泛抠底，保留主体内部暗铁/阴影不透明，边缘柔化并居中对齐到 128x128"""
    arr = np.asarray(cell_rgb, dtype=np.uint8)
    h, w, _ = arr.shape
    maxc = arr.max(axis=2)
    luma = (0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2])

    # 边缘 4 连通洪泛标记纯黑背景（严格从外缘进入，避免误伤铠甲/玄铁内部的暗色高光区）
    bg = np.zeros((h, w), dtype=bool)
    dark_mask = (maxc <= 22) & (luma <= 18.0)
    q = deque()
    for x in range(w):
        if dark_mask[0, x]:
            bg[0, x] = True
            q.append((0, x))
        if dark_mask[h - 1, x] and not bg[h - 1, x]:
            bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if dark_mask[y, 0] and not bg[y, 0]:
            bg[y, 0] = True
            q.append((y, 0))
        if dark_mask[y, w - 1] and not bg[y, w - 1]:
            bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and dark_mask[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(bg, 0, 255).astype(np.uint8)
    # 紧贴背景的 1~2px 暗边按亮度做平滑抗锯齿过渡，消除生硬黑边
    bg_dilated = np.zeros_like(bg)
    bg_dilated[1:, :] |= bg[:-1, :]
    bg_dilated[:-1, :] |= bg[1:, :]
    bg_dilated[:, 1:] |= bg[:, :-1]
    bg_dilated[:, :-1] |= bg[:, 1:]
    fringe = (~bg) & bg_dilated & (luma < 42.0)
    alpha[fringe] = np.clip((luma[fringe] - 10.0) / 32.0 * 255.0, 0, 255).astype(np.uint8)

    # 轻微羽化 alpha 边缘
    alpha_img = Image.fromarray(alpha, mode="L").filter(ImageFilter.GaussianBlur(radius=0.45))
    alpha_arr = np.array(alpha_img, dtype=np.uint8, copy=True)
    alpha_arr[bg] = 0

    rgba = np.dstack([arr, alpha_arr])
    ys, xs = np.where(alpha_arr > 24)
    if len(xs) == 0:
        return Image.new("RGBA", (TILE_SIZE, TILE_SIZE), (0, 0, 0, 0))

    x0, x1 = max(0, int(xs.min()) - 2), min(w, int(xs.max()) + 3)
    y0, y1 = max(0, int(ys.min()) - 2), min(h, int(ys.max()) + 3)
    cropped = Image.fromarray(rgba[y0:y1, x0:x1], mode="RGBA")
    cw, ch = cropped.size
    scale = min(INNER_BOX / max(1, cw), INNER_BOX / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    tile = Image.new("RGBA", (TILE_SIZE, TILE_SIZE), (0, 0, 0, 0))
    px = (TILE_SIZE - nw) // 2
    py = (TILE_SIZE - nh) // 2
    tile.paste(resized, (px, py), resized)
    return tile


def slice_and_pack_atlas(raw_stem, out_name, rows, cols, slot_names, max_bytes):
    src = find_raw_path(raw_stem)
    out_path = os.path.join(OUT_DIR, out_name)
    im = Image.open(src).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    xs, ys = find_grid_valleys(arr, rows, cols)

    atlas_w = cols * TILE_SIZE
    atlas_h = rows * TILE_SIZE
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    entries = {}

    idx = 0
    for r in range(rows):
        for c in range(cols):
            slot_id = slot_names[idx]
            idx += 1
            cell = im.crop((xs[c], ys[r], xs[c + 1], ys[r + 1]))
            tile = extract_clean_transparent_icon(cell)
            tile.save(os.path.join(SLICED_PREVIEW_DIR, f"{slot_id}.png"), format="PNG")
            atlas.paste(tile, (c * TILE_SIZE, r * TILE_SIZE), tile)
            entries[slot_id] = {
                "atlas": os.path.relpath(out_path, ROOT).replace("\\", "/"),
                "row": r,
                "col": c,
                "x": c * TILE_SIZE,
                "y": r * TILE_SIZE,
                "w": TILE_SIZE,
                "h": TILE_SIZE,
            }

    q, sz = save_webp_under_budget(atlas, out_path, max_bytes)
    return {
        "file": os.path.relpath(out_path, ROOT).replace("\\", "/"),
        "grid": f"{cols}x{rows}",
        "tileSize": TILE_SIZE,
        "size": [atlas_w, atlas_h],
        "valleysX": xs,
        "valleysY": ys,
        "quality": q,
        "bytes": sz,
        "kb": round(sz / 1024, 2),
        "budget_kb": round(max_bytes / 1024, 2),
        "iconCount": len(slot_names),
    }, entries


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(SLICED_PREVIEW_DIR, exist_ok=True)

    # 废除旧的文不对题底图
    removed_obsolete = False
    if os.path.isfile(OBSOLETE_CHEST):
        os.remove(OBSOLETE_CHEST)
        removed_obsolete = True

    bg_meta = build_victory_background()
    equip_meta, equip_entries = slice_and_pack_atlas(
        "atlas_loot_equip_4x4_raw",
        "atlas_loot_equip_4x4.webp",
        4, 4,
        EQUIP_SLOTS_4X4,
        55 * 1024,
    )
    mat_meta, mat_entries = slice_and_pack_atlas(
        "atlas_loot_materials_3x3_raw",
        "atlas_loot_materials_3x3.webp",
        3, 3,
        MATERIAL_SLOTS_3X3,
        35 * 1024,
    )

    total_bytes = bg_meta["bytes"] + equip_meta["bytes"] + mat_meta["bytes"]
    if total_bytes > 160 * 1024:
        raise RuntimeError(f"pkg_loot/images total exceeds 160 KB: {total_bytes} B")

    report = {
        "ok": True,
        "removedObsoleteChest": removed_obsolete,
        "totalBytes": total_bytes,
        "totalKB": round(total_bytes / 1024, 2),
        "budgetKB": 160.0,
        "assets": {
            "bg": bg_meta,
            "equipAtlas": equip_meta,
            "materialAtlas": mat_meta,
        },
        "totalIcons": len(equip_entries) + len(mat_entries),
        "slicedPreviewDir": os.path.relpath(SLICED_PREVIEW_DIR, ROOT).replace("\\", "/"),
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
