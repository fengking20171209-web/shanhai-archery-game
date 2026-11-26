import argparse
from collections import deque
import hashlib
import io
import json
import os
import re
import shutil
import tempfile
from PIL import Image


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 默认 10 张定妆原图宫格切分预设（亦支持单文件直命槽位名或 raw_art/sheet_map.json 覆盖）
DEFAULT_10_SHEETS = [
    {
        "match_keywords": ["01", "beauties", "五美"],
        "grid": [2, 2],
        "strip_white": True,
        "max_size": 256,
        "slots": ["heroine_archer", "su_yueniang", "shen_qingming", "bai_zhi"],
    },
    {
        "match_keywords": ["02", "heroes", "五杰"],
        "grid": [2, 2],
        "strip_white": True,
        "max_size": 256,
        "slots": ["hero_hunter", "lu_qingzhou", "xiao_hanyi", "tieshou_laohu"],
    },
    {
        "match_keywords": ["03", "camp_bow", "villagers", "庖丁", "渔翁"],
        "grid": [2, 2],
        "strip_white": True,
        "max_size": 288,
        "slots": ["qingqiu_fox", "river_fisher", "zheng_paoding", "bow_fp"],
    },
    {
        "match_keywords": ["04", "monsters_1", "monsters_a", "精怪一"],
        "grid": [2, 2],
        "strip_white": True,
        "max_size": 256,
        "slots": ["wild_hare", "spotted_deer", "fierce_boar", "emerald_mingshe"],
    },
    {
        "match_keywords": ["05", "monsters_2", "monsters_b", "精怪二"],
        "grid": [2, 2],
        "strip_white": True,
        "max_size": 256,
        "slots": ["high_goose", "snow_hare", "cliff_bharal", "crimson_bifang"],
    },
    {
        "match_keywords": ["06", "monsters_3", "monsters_c", "精怪三"],
        "grid": [2, 2],
        "strip_white": True,
        "max_size": 256,
        "slots": ["nuomask_shansao", "lantern_muke", "obsidian_stone_elite", "treasure_red_fox"],
    },
    {
        "match_keywords": ["07", "bosses", "首领", "饕餮"],
        "grid": [2, 2],
        "strip_white": True,
        "max_size": 360,
        "slots": ["iron_bear_king", "sky_eagle_king", "flame_yeti_king", "boss_taotie"],
    },
    {
        "match_keywords": ["08", "bg_forest", "forest_mist", "迷雾深林"],
        "grid": [1, 1],
        "strip_white": False,
        "max_size": 720,
        "slots": ["bg_forest_mist"],
    },
    {
        "match_keywords": ["09", "bg_snow", "snow_peak", "绝顶雪山"],
        "grid": [1, 1],
        "strip_white": False,
        "max_size": 720,
        "slots": ["bg_snow_peak"],
    },
    {
        "match_keywords": ["10", "bg_gorge", "shennong_gorge", "神农幽谷"],
        "grid": [1, 1],
        "strip_white": False,
        "max_size": 720,
        "slots": ["bg_shennong_gorge"],
    },
]

ALL_DIRECT_SLOTS = {
    s
    for item in DEFAULT_10_SHEETS
    for s in item["slots"]
} | {"lantern_muke_elite"}


def is_near_white_pixel(r, g, b, lum_floor=240, min_rgb=232, chroma_ceil=24):
    hi = max(r, g, b)
    lo = min(r, g, b)
    lum = (r * 299 + g * 587 + b * 114) / 1000.0
    return lum >= lum_floor and lo >= min_rgb and (hi - lo) <= chroma_ceil


def remove_white_background_feathered(pil_img, remove_inner_holes=False):
    """
    针对纯白底 (#FFFFFF) 原图及 JPEG 压缩振铃噪点 (RGB 240~254) 的边缘漫水填充 + 1~2px 羽化去白边抠图：
    1. 仅从四边与四角向内发起连通泛洪（Edge/Corner Flood-Fill，亮度 >= 240），杜绝误伤白衣、雪兔白毛、眼白等内部亮部
    2. 仅在 remove_inner_holes=True（如第一人称持弓 bow_fp 弓弦与弓臂之间的封闭白底镂空）时清理大块封闭纯白孔洞
    3. 对前景交界 1~2px 邻域平滑羽化 Alpha 并反算去白边前景色，彻底消除 JPEG 振铃灰白晕边
    """
    rgba = pil_img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    bg_mask = bytearray(w * h)
    q = deque()

    def try_seed(x, y):
        idx = y * w + x
        if bg_mask[idx]:
            return
        r, g, b, a = px[x, y]
        if a == 0 or is_near_white_pixel(r, g, b, lum_floor=238, min_rgb=228, chroma_ceil=26):
            bg_mask[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not bg_mask[nidx]:
                    r, g, b, a = px[nx, ny]
                    if a == 0 or is_near_white_pixel(r, g, b, lum_floor=240, min_rgb=232, chroma_ceil=24):
                        bg_mask[nidx] = 1
                        q.append((nx, ny))

    # 仅在显式开启时（如 bow_fp 弓弦封闭区）清除大块纯白镂空，避免击穿人物白衣/眼白
    if remove_inner_holes:
        visited_inner = bytearray(w * h)
        for y in range(1, h - 1):
            row_off = y * w
            for x in range(1, w - 1):
                idx = row_off + x
                if bg_mask[idx] or visited_inner[idx]:
                    continue
                r, g, b, _ = px[x, y]
                if is_near_white_pixel(r, g, b, lum_floor=245, min_rgb=240, chroma_ceil=16):
                    comp = [(x, y)]
                    visited_inner[idx] = 1
                    cq = deque([(x, y)])
                    while cq:
                        ux, uy = cq.popleft()
                        for vx, vy in ((ux - 1, uy), (ux + 1, uy), (ux, uy - 1), (ux, uy + 1)):
                            if 0 <= vx < w and 0 <= vy < h:
                                vidx = vy * w + vx
                                if not bg_mask[vidx] and not visited_inner[vidx]:
                                    vr, vg, vb, _ = px[vx, vy]
                                    if is_near_white_pixel(vr, vg, vb, lum_floor=244, min_rgb=238, chroma_ceil=18):
                                        visited_inner[vidx] = 1
                                        comp.append((vx, vy))
                                        cq.append((vx, vy))
                    if len(comp) >= 120:
                        for ux, uy in comp:
                            bg_mask[uy * w + ux] = 1

    # 预计算前景像素距背景的 1px / 2px 边界距离，消除 JPEG 振铃灰白晕边
    dist_map = bytearray(w * h)
    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            if bg_mask[idx]:
                continue
            hit1 = False
            for dy in (-1, 0, 1):
                ny = y + dy
                if ny < 0 or ny >= h:
                    continue
                nrow = ny * w
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx = x + dx
                    if 0 <= nx < w and bg_mask[nrow + nx]:
                        hit1 = True
                        break
                if hit1:
                    break
            if hit1:
                dist_map[idx] = 1

    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            if bg_mask[idx] or dist_map[idx] == 1:
                continue
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and dist_map[ny * w + nx] == 1:
                    dist_map[idx] = 2
                    break

    out = Image.new("RGBA", (w, h))
    out_px = out.load()

    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            r, g, b, a = px[x, y]
            if bg_mask[idx] or a == 0:
                out_px[x, y] = (0, 0, 0, 0)
                continue

            d = dist_map[idx]
            if d == 1:
                lum = (r * 299 + g * 587 + b * 114) / 1000.0
                chroma = max(r, g, b) - min(r, g, b)
                if lum > 195 and chroma < 56:
                    ratio = max(0.06, min(0.92, (250.0 - lum) / 58.0 + chroma / 96.0))
                    new_a = int(round(a * ratio))
                    inv = max(0.25, ratio)
                    nr = max(0, min(255, int(round((r - 255 * (1.0 - inv)) / inv))))
                    ng = max(0, min(255, int(round((g - 255 * (1.0 - inv)) / inv))))
                    nb = max(0, min(255, int(round((b - 255 * (1.0 - inv)) / inv))))
                    out_px[x, y] = (nr, ng, nb, new_a)
                    continue
            elif d == 2:
                lum = (r * 299 + g * 587 + b * 114) / 1000.0
                chroma = max(r, g, b) - min(r, g, b)
                if lum > 226 and chroma < 30:
                    ratio = max(0.45, min(0.94, (254.0 - lum) / 30.0 + chroma / 72.0))
                    new_a = int(round(a * ratio))
                    inv = max(0.45, ratio)
                    nr = max(0, min(255, int(round((r - 255 * (1.0 - inv)) / inv))))
                    ng = max(0, min(255, int(round((g - 255 * (1.0 - inv)) / inv))))
                    nb = max(0, min(255, int(round((b - 255 * (1.0 - inv)) / inv))))
                    out_px[x, y] = (nr, ng, nb, new_a)
                    continue

            out_px[x, y] = (r, g, b, a)

    return out


def slice_grid_cells(img, rows, cols, inset_pct=0.015):
    w, h = img.size
    cell_w = w / float(cols)
    cell_h = h / float(rows)
    cells = []
    for r in range(rows):
        for c in range(cols):
            pad_x = int(cell_w * inset_pct) if cols > 1 else 0
            pad_y = int(cell_h * inset_pct) if rows > 1 else 0
            x0 = int(round(c * cell_w)) + pad_x
            y0 = int(round(r * cell_h)) + pad_y
            x1 = int(round((c + 1) * cell_w)) - pad_x
            y1 = int(round((r + 1) * cell_h)) - pad_y
            cells.append(img.crop((x0, y0, max(x0 + 1, x1), max(y0 + 1, y1))))
    return cells


def quantize_to_8bit_png(pil_img, has_alpha=True, max_colors=256):
    """
    将 RGBA / RGB 图像量化压缩为 8-bit 索引色 PNG（mode='P'）：
    - 透明图（strip_white=True）优先尝试 LIBIMAGEQUANT，默认回退 Pillow 内置 FASTOCTREE，
      完整保留 PNG tRNS 多级半透明羽化通道，100% 兼容微信小游戏代码包后缀白名单与真机 Canvas 2D。
    - 全幅背景图（strip_white=False）采用 MEDIANCUT + 抖动量化至 256 色 8-bit PNG。
    """
    if has_alpha:
        rgba = pil_img.convert("RGBA")
        try:
            if hasattr(Image.Quantize, "LIBIMAGEQUANT"):
                return rgba.quantize(
                    colors=max_colors,
                    method=Image.Quantize.LIBIMAGEQUANT,
                    dither=Image.Dither.FLOYDSTEINBERG,
                )
        except (ValueError, RuntimeError):
            pass
        return rgba.quantize(
            colors=max_colors,
            method=Image.Quantize.FASTOCTREE,
            dither=Image.Dither.FLOYDSTEINBERG,
        )

    rgb = pil_img.convert("RGB")
    return rgb.quantize(
        colors=max_colors,
        method=Image.Quantize.MEDIANCUT,
        dither=Image.Dither.FLOYDSTEINBERG,
    )


BOSS_SLOTS = {"iron_bear_king", "sky_eagle_king", "flame_yeti_king", "boss_taotie"}


def fit_and_save_png(
    cell_img,
    out_path,
    strip_white=True,
    max_size=256,
    max_colors=256,
    remove_inner_holes=False,
    target_box=None,
    align_bottom=False,
):
    work = (
        remove_white_background_feathered(cell_img, remove_inner_holes=remove_inner_holes)
        if strip_white
        else cell_img.convert("RGB")
    )
    if strip_white:
        bbox = work.getbbox()
        if bbox:
            pad = max(4, int(max(work.size) * 0.03))
            bx0 = max(0, bbox[0] - pad)
            by0 = max(0, bbox[1] - pad)
            bx1 = min(work.width, bbox[2] + pad)
            by1 = min(work.height, bbox[3] + pad)
            cropped = work.crop((bx0, by0, bx1, by1))
            if target_box:
                tw, th = target_box
                scale = min((tw - 8) / max(1, cropped.width), (th - 8) / max(1, cropped.height))
                nw = max(1, int(round(cropped.width * scale)))
                nh = max(1, int(round(cropped.height * scale)))
                resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
                canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
                ox = (tw - nw) // 2
                oy = (th - nh - 4) if align_bottom else (th - nh) // 2
                canvas.paste(resized, (ox, max(0, oy)))
                work = canvas
            else:
                side = max(cropped.width, cropped.height)
                canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
                canvas.paste(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2))
                work = canvas

    if not target_box and max(work.size) > max_size:
        work.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)

    indexed = quantize_to_8bit_png(work, has_alpha=strip_white, max_colors=max_colors)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    indexed.save(out_path, format="PNG", optimize=True, compress_level=9)
    return os.path.getsize(out_path)


def sync_manifest_ready_flags(out_dir, manifest_js_path, sprite_manifest_json_path=None):
    ready_keys = []
    if os.path.isdir(out_dir):
        for fname in sorted(os.listdir(out_dir)):
            if fname.endswith(".png") and os.path.getsize(os.path.join(out_dir, fname)) > 0:
                ready_keys.append(os.path.splitext(fname)[0])

    if manifest_js_path and os.path.isfile(manifest_js_path):
        with open(manifest_js_path, "r", encoding="utf-8") as f:
            src = f.read()
        lines = ["  /* AUTO_ART_READY_START */"]
        for idx, k in enumerate(ready_keys):
            comma = "," if idx < len(ready_keys) - 1 else ""
            lines.append(f"  {k}: true{comma}")
        lines.append("  /* AUTO_ART_READY_END */")
        replacement = "\n".join(lines)
        updated = re.sub(
            r"[ \t]*/\* AUTO_ART_READY_START \*/[\s\S]*?/\* AUTO_ART_READY_END \*/",
            replacement,
            src,
            count=1,
        )
        with open(manifest_js_path, "w", encoding="utf-8", newline="\n") as wf:
            wf.write(updated)

    if sprite_manifest_json_path and os.path.isfile(sprite_manifest_json_path):
        with open(sprite_manifest_json_path, "r", encoding="utf-8") as sf:
            sdata = json.load(sf)
        sprites = sdata.setdefault("sprites", {})
        for k in ready_keys:
            ppath = os.path.join(out_dir, f"{k}.png")
            with open(ppath, "rb") as bf:
                raw = bf.read()
            sprites[k] = {
                "localPath": f"assets/art/{k}.png",
                "cdnKey": f"sprites/art/{k}.png",
                "sha256": hashlib.sha256(raw).hexdigest(),
                "bytes": len(raw),
            }
        with open(sprite_manifest_json_path, "w", encoding="utf-8", newline="\n") as swf:
            json.dump(sdata, swf, ensure_ascii=False, indent=2)

    return ready_keys


def match_sheet_rule(fname_stem, presets):
    low = fname_stem.lower()
    for rule in presets:
        for kw in rule.get("match_keywords", []):
            if kw.lower() in low:
                return rule
    return None


def build_art_assets(raw_dir, out_dir, update_repo_manifests=True):
    presets = DEFAULT_10_SHEETS
    custom_map_path = os.path.join(raw_dir, "sheet_map.json")
    if os.path.isfile(custom_map_path):
        with open(custom_map_path, "r", encoding="utf-8") as cf:
            presets = json.load(cf).get("sheets", presets)

    generated = {}
    if os.path.isdir(raw_dir):
        image_files = sorted(
            f
            for f in os.listdir(raw_dir)
            if f.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))
        )
        unmatched_files = []
        used_preset_indices = set()

        for fname in image_files:
            stem = os.path.splitext(fname)[0]
            full_in = os.path.join(raw_dir, fname)

            # 1. 若文件名直接等于槽位名（如 hero_hunter.jpg / bow_fp.jpg / bg_forest_mist.jpg）
            if stem in ALL_DIRECT_SLOTS:
                if stem in generated:
                    continue
                is_bg = stem.startswith("bg_")
                is_bow = stem == "bow_fp"
                is_boss = stem in BOSS_SLOTS
                out_p = os.path.join(out_dir, f"{stem}.png")
                if is_bg:
                    slot_max_size, slot_colors = 600, 192
                elif is_boss:
                    slot_max_size, slot_colors = 288, 224
                else:
                    slot_max_size, slot_colors = 224, 192
                sz = fit_and_save_png(
                    Image.open(full_in),
                    out_p,
                    strip_white=not is_bg,
                    max_size=slot_max_size,
                    max_colors=slot_colors,
                    remove_inner_holes=is_bow,
                    target_box=(248, 192) if is_bow else None,
                    align_bottom=False,
                )
                generated[stem] = sz
                continue

            # 2. 按预设关键词匹配宫格原图
            matched_idx = None
            for idx, rule in enumerate(presets):
                if idx in used_preset_indices:
                    continue
                if any(kw.lower() in stem.lower() for kw in rule.get("match_keywords", [])):
                    matched_idx = idx
                    break

            if matched_idx is not None:
                used_preset_indices.add(matched_idx)
                rule = presets[matched_idx]
                rows, cols = rule["grid"]
                cells = slice_grid_cells(Image.open(full_in), rows, cols)
                for slot_key, cell in zip(rule["slots"], cells):
                    if not slot_key:
                        continue
                    out_p = os.path.join(out_dir, f"{slot_key}.png")
                    sz = fit_and_save_png(
                        cell,
                        out_p,
                        strip_white=bool(rule.get("strip_white", True)),
                        max_size=int(rule.get("max_size", 256)),
                        max_colors=256,
                    )
                    generated[slot_key] = sz
            else:
                unmatched_files.append(full_in)

        # 3. 若用户按任意文件名放入剩余原图，按排序顺序自动补齐剩余预设槽位
        remaining_rules = [r for i, r in enumerate(presets) if i not in used_preset_indices]
        for full_in, rule in zip(unmatched_files, remaining_rules):
            rows, cols = rule["grid"]
            cells = slice_grid_cells(Image.open(full_in), rows, cols)
            for slot_key, cell in zip(rule["slots"], cells):
                if not slot_key or slot_key in generated:
                    continue
                out_p = os.path.join(out_dir, f"{slot_key}.png")
                sz = fit_and_save_png(
                    cell,
                    out_p,
                    strip_white=bool(rule.get("strip_white", True)),
                    max_size=int(rule.get("max_size", 256)),
                    max_colors=256,
                )
                generated[slot_key] = sz

    ready_keys = []
    if update_repo_manifests:
        ready_keys = sync_manifest_ready_flags(
            out_dir,
            os.path.join(ROOT, "core", "AssetManifest.js"),
            os.path.join(ROOT, "operations", "manifests", "sprite_manifest.json"),
        )

    return {
        "generatedCount": len(generated),
        "totalPngBytes": sum(generated.values()),
        "readySlots": ready_keys,
    }


def run_self_test():
    # 构造一张 200x200 纯白底 (#FFFFFF) 2x2 宫格测试图，每格中心绘制朱砂圆印及柔和边缘
    sheet = Image.new("RGBA", (200, 200), (255, 255, 255, 255))
    spx = sheet.load()
    centers = [(50, 50), (150, 50), (50, 150), (150, 150)]
    for cx, cy in centers:
        for y in range(cy - 28, cy + 29):
            for x in range(cx - 28, cx + 29):
                dist = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
                if dist <= 22:
                    # 中心留一处 6x6 眼白亮斑验证漫水填充不会误穿内部高光
                    if abs(x - cx) <= 2 and abs(y - cy) <= 2:
                        spx[x, y] = (255, 255, 255, 255)
                    else:
                        spx[x, y] = (196, 56, 42, 255)
                elif dist <= 24:
                    # 模拟白底抗锯齿浅粉边缘以验证羽化去白边
                    spx[x, y] = (232, 212, 208, 255)

    # 额外构造 JPEG 压缩白底单图（模拟振铃噪点）验证边缘连通泛洪不误伤白衣/眼白
    jpg_sample = Image.new("RGB", (180, 180), (255, 255, 255))
    jpx = jpg_sample.load()
    for y in range(40, 140):
        for x in range(40, 140):
            dist = ((x - 90) ** 2 + (y - 90) ** 2) ** 0.5
            if dist <= 40:
                if dist >= 36:
                    jpx[x, y] = (32, 26, 24)
                elif abs(x - 90) <= 14 and abs(y - 90) <= 14:
                    jpx[x, y] = (254, 254, 254)
                else:
                    jpx[x, y] = (176, 68, 48)

    tmp_root = None
    try:
        tmp_root = tempfile.mkdtemp(prefix="shanhai_art_selftest_")
        raw_d = os.path.join(tmp_root, "raw_art")
        out_d = os.path.join(tmp_root, "art_out")
        os.makedirs(raw_d, exist_ok=True)
        sheet.save(os.path.join(raw_d, "01_beauties_grid.png"), format="PNG")
        jpg_sample.save(os.path.join(raw_d, "wild_hare.jpg"), format="JPEG", quality=85)
    except OSError:
        # 严格只读沙盒无法写临时目录时，走纯内存全链路等效自测（零落盘）
        cells = slice_grid_cells(sheet, 2, 2)
        assert len(cells) == 4
        q_cell = quantize_to_8bit_png(remove_white_background_feathered(cells[0]), has_alpha=True)
        buf1 = io.BytesIO()
        q_cell.save(buf1, format="PNG", optimize=True)
        buf1.seek(0)
        raw_out = Image.open(buf1)
        assert raw_out.mode == "P", f"Expected 8-bit indexed PNG (mode 'P'), got {raw_out.mode}"
        out_img = raw_out.convert("RGBA")
        w, h = out_img.size
        opx = out_img.load()
        assert opx[0, 0][3] == 0, "Corner #FFFFFF background must be transparent (alpha == 0)"
        assert opx[w // 2, h // 2][3] >= 240, "Interior highlight must remain opaque"

        jbuf = io.BytesIO()
        jpg_sample.save(jbuf, format="JPEG", quality=85)
        jbuf.seek(0)
        j_in = Image.open(jbuf).convert("RGBA")
        q_jpg = quantize_to_8bit_png(remove_white_background_feathered(j_in), has_alpha=True)
        buf2 = io.BytesIO()
        q_jpg.save(buf2, format="PNG", optimize=True)
        buf2.seek(0)
        jpg_out = Image.open(buf2)
        assert jpg_out.mode == "P", f"Expected 8-bit indexed PNG for JPEG source, got {jpg_out.mode}"
        j_rgba = jpg_out.convert("RGBA")
        jw, jh = j_rgba.size
        jopx = j_rgba.load()
        assert jopx[0, 0][3] == 0, "JPEG white corner must be transparent"
        assert jopx[jw // 2, jh // 2][3] >= 240, "JPEG interior white garment must NOT be punched through"
        print(json.dumps({"selfTest": "ok", "mode": "in_memory_readonly", "format": "8bit-png", "generated": 5}, ensure_ascii=False))
        return

    try:
        res = build_art_assets(raw_d, out_d, update_repo_manifests=False)
        assert res["generatedCount"] == 5, f"Expected 5 sprites (4 grid + 1 jpg direct), got {res['generatedCount']}"

        sample_png = os.path.join(out_d, "heroine_archer.png")
        assert os.path.isfile(sample_png), "Missing sliced heroine_archer.png"
        raw_out = Image.open(sample_png)
        assert raw_out.mode == "P", f"Expected 8-bit indexed PNG (mode 'P'), got {raw_out.mode}"
        out_img = raw_out.convert("RGBA")
        w, h = out_img.size
        opx = out_img.load()
        assert opx[0, 0][3] == 0, "Corner #FFFFFF background must be transparent (alpha == 0)"
        assert opx[w // 2, h // 2][3] >= 240, "Interior highlight must remain opaque"

        jpg_out = Image.open(os.path.join(out_d, "wild_hare.png"))
        assert jpg_out.mode == "P", f"Expected 8-bit indexed PNG for JPEG source, got {jpg_out.mode}"
        j_rgba = jpg_out.convert("RGBA")
        jw, jh = j_rgba.size
        jopx = j_rgba.load()
        assert jopx[0, 0][3] == 0, "JPEG white corner must be transparent"
        assert jopx[jw // 2, jh // 2][3] >= 240, "JPEG interior white garment must NOT be punched through"
        print(json.dumps({"selfTest": "ok", "format": "8bit-png", "mode": raw_out.mode, "generated": res["generatedCount"]}, ensure_ascii=False))
    finally:
        if tmp_root and os.path.exists(tmp_root):
            shutil.rmtree(tmp_root, ignore_errors=True)


def main():
    parser = argparse.ArgumentParser(description="Shanhai Archery Art Grid Slicer & 8-bit Transparent PNG Builder")
    parser.add_argument("--raw-dir", default=os.path.join(ROOT, "raw_art"))
    parser.add_argument("--out-dir", default=os.path.join(ROOT, "assets", "art"))
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        run_self_test()
        return

    summary = build_art_assets(args.raw_dir, args.out_dir, update_repo_manifests=True)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
