#!/usr/bin/env python3
r"""
《山海猎魂录》v1.1.0 美术 WebP 清洗去重与美术/音频双分包构建流水线
1. 校验 ..\webp_backup_manifest.md 与 ..\webp_backup.zip 全部 41 张 .webp 的字节数与 MD5
2. 将 13 张合成母版原样隔离归档至 assets_source/masters/（不入包），旧 PNG 迁移至 assets_source/legacy_png/
3. 将 28 张运行单图去白底抠 Alpha，并按主包 assets_main/ 与高清分包 subpackages/pkg_art_hd/ 物理分流
4. 切分并合成三境与通天塔三层视差贴图、核心 UI 九宫格、双箭袋图标、五凶首领与 5 件暗金古宝立绘
5. 从 H:\Game_OST_Vault\ShanHaiJing_V1 精选零笛国风无损母带，经 FFmpeg 转码写入主包 2 首 + 音频分包 9 首
6. 生成分包入口桩 subpackages/pkg_art_hd/game.js 与 subpackages/pkg_audio/game.js 及核验回执
"""

from collections import deque
import hashlib
import io
import json
import math
import os
import re
import shutil
import subprocess
import zipfile
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PARENT_DIR = os.path.dirname(ROOT)
ZIP_PATH = os.path.join(PARENT_DIR, "webp_backup.zip")
MANIFEST_MD_PATH = os.path.join(PARENT_DIR, "webp_backup_manifest.md")
OST_VAULT = r"H:\Game_OST_Vault\ShanHaiJing_V1"

MASTERS_OUT_DIR = os.path.join(ROOT, "assets_source", "masters")
LEGACY_PNG_BACKUP_DIR = os.path.join(ROOT, "assets_source", "legacy_png")
MAIN_ART_DIR = os.path.join(ROOT, "assets_main", "art")
MAIN_BGM_DIR = os.path.join(ROOT, "assets_main", "bgm")
HD_ART_DIR = os.path.join(ROOT, "subpackages", "pkg_art_hd", "art")
AUDIO_SUB_DIR = os.path.join(ROOT, "subpackages", "pkg_audio")
RECEIPT_PATH = os.path.join(ROOT, "operations", "manifests", "webp_subpackage_receipt.json")


def md5_bytes(data):
    return hashlib.md5(data).hexdigest()


def parse_manifest_md(path):
    entries = []
    row_re = re.compile(
        r"^\|\s*(masters|singles)\s*\|\s*([^\s|]+\.webp)\s*\|\s*(\d+)\s*\|\s*(\d+)x(\d+)\s*\|\s*([0-9a-fA-F]{32})\s*\|$"
    )
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            m = row_re.match(line.strip())
            if m:
                entries.append({
                    "group": m.group(1),
                    "filename": m.group(2),
                    "zipPath": f"{m.group(1)}/{m.group(2)}",
                    "expectedBytes": int(m.group(3)),
                    "expectedWidth": int(m.group(4)),
                    "expectedHeight": int(m.group(5)),
                    "expectedMd5": m.group(6).lower(),
                })
    if len(entries) != 41:
        raise RuntimeError(f"Expected 41 entries in webp_backup_manifest.md, got {len(entries)}")
    return entries


def is_near_white(r, g, b, lum_floor=238, min_rgb=228, chroma_ceil=26):
    hi = max(r, g, b)
    lo = min(r, g, b)
    lum = (r * 299 + g * 587 + b * 114) / 1000.0
    return lum >= lum_floor and lo >= min_rgb and (hi - lo) <= chroma_ceil


def _clear_border_bleed_strips(arr):
    """清除切图边缘残留的相邻网格渗边细条（垂直边缘厚度 <= 14px 且面积 < 主体 4% 的非主连通块）"""
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    a = arr[:, :, 3]
    lum = (r * 299 + g * 587 + b * 114) // 1000
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    chroma = mx - mn
    fg = ~((a == 0) | ((lum >= 232) & (mn >= 218) & (chroma <= 32)))
    if not np.any(fg):
        return arr

    try:
        from scipy import ndimage
        labeled, num = ndimage.label(fg)
        if num <= 1:
            return arr
        sizes = ndimage.sum(fg, labeled, range(1, num + 1))
        main_lbl = int(np.argmax(sizes)) + 1
        main_size = float(sizes[main_lbl - 1])
        border_mask = np.zeros_like(fg)
        border_mask[0, :] = True
        border_mask[-1, :] = True
        border_mask[:, 0] = True
        border_mask[:, -1] = True
        border_labels = set(int(v) for v in np.unique(labeled[border_mask])) - {0, main_lbl}
        for lbl in border_labels:
            if float(sizes[lbl - 1]) >= main_size * 0.04:
                continue
            ys, xs = np.where(labeled == lbl)
            bw = int(xs.max() - xs.min() + 1)
            bh = int(ys.max() - ys.min() + 1)
            is_thin_edge_strip = (
                (int(ys.min()) == 0 and bh <= 14)
                or (int(ys.max()) == h - 1 and bh <= 14)
                or (int(xs.min()) == 0 and bw <= 14)
                or (int(xs.max()) == w - 1 and bw <= 14)
            )
            if is_thin_edge_strip:
                arr[labeled == lbl] = [255, 255, 255, 0]
    except Exception:
        pass
    return arr


def strip_white_bg_rgba(pil_img, remove_inner_holes=False, max_dim=None):
    """全分辨率去网格渗边 + NumPy 边缘连通泛洪去白底 + 1px 抗锯齿去白晕，最后再缩放保真"""
    rgba = pil_img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    arr = _clear_border_bleed_strips(arr)
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    a = arr[:, :, 3]
    lum = (r * 299 + g * 587 + b * 114) // 1000
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    chroma = mx - mn

    cand = (a == 0) | ((lum >= 236) & (mn >= 224) & (chroma <= 28))
    bg = np.zeros((h, w), dtype=np.uint8)

    # 从四边种子做快速连通泛洪
    q = deque()
    for x in range(w):
        if cand[0, x] and not bg[0, x]:
            bg[0, x] = 1
            q.append((x, 0))
        if cand[h - 1, x] and not bg[h - 1, x]:
            bg[h - 1, x] = 1
            q.append((x, h - 1))
    for y in range(h):
        if cand[y, 0] and not bg[y, 0]:
            bg[y, 0] = 1
            q.append((0, y))
        if cand[y, w - 1] and not bg[y, w - 1]:
            bg[y, w - 1] = 1
            q.append((w - 1, y))

    cand_list = cand.tolist()
    bg_list = bg.tolist()
    while q:
        cx, cy = q.popleft()
        if cx > 0 and cand_list[cy][cx - 1] and not bg_list[cy][cx - 1]:
            bg_list[cy][cx - 1] = 1
            q.append((cx - 1, cy))
        if cx + 1 < w and cand_list[cy][cx + 1] and not bg_list[cy][cx + 1]:
            bg_list[cy][cx + 1] = 1
            q.append((cx + 1, cy))
        if cy > 0 and cand_list[cy - 1][cx] and not bg_list[cy - 1][cx]:
            bg_list[cy - 1][cx] = 1
            q.append((cx, cy - 1))
        if cy + 1 < h and cand_list[cy + 1][cx] and not bg_list[cy + 1][cx]:
            bg_list[cy + 1][cx] = 1
            q.append((cx, cy + 1))

    if remove_inner_holes:
        hole_cand = ((lum >= 242) & (mn >= 234) & (chroma <= 24)).tolist()
        visited = [row[:] for row in bg_list]
        min_hole_pixels = max(100, int(w * h * 0.0022))
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if visited[y][x] or not hole_cand[y][x]:
                    continue
                comp = []
                hq = deque([(x, y)])
                visited[y][x] = 1
                while hq:
                    hx, hy = hq.popleft()
                    comp.append((hx, hy))
                    for nx, ny in ((hx - 1, hy), (hx + 1, hy), (hx, hy - 1), (hx, hy + 1)):
                        if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and hole_cand[ny][nx]:
                            visited[ny][nx] = 1
                            hq.append((nx, ny))
                if len(comp) >= min_hole_pixels:
                    for hx, hy in comp:
                        bg_list[hy][hx] = 1

    bg = np.array(bg_list, dtype=bool)
    # 向量化清理背景与 1px 邻接亮边去白晕柔化
    arr[bg] = [0, 0, 0, 0]
    padded = np.pad(bg, 1, mode="constant", constant_values=False)
    adj_count = (
        padded[:-2, 1:-1].astype(np.uint8)
        + padded[2:, 1:-1].astype(np.uint8)
        + padded[1:-1, :-2].astype(np.uint8)
        + padded[1:-1, 2:].astype(np.uint8)
    )
    edge_soft = (~bg) & (adj_count > 0) & (lum >= 200) & (chroma <= 32)
    if np.any(edge_soft):
        alpha_ramp = np.clip((242.0 - lum[edge_soft].astype(np.float32)) / 48.0, 0.0, 1.0)
        new_a = (alpha_ramp * arr[edge_soft, 3].astype(np.float32)).astype(np.uint8)
        arr[edge_soft, :3] = (arr[edge_soft, :3].astype(np.float32) * 0.84).astype(np.uint8)
        arr[edge_soft, 3] = new_a
        arr[arr[:, :, 3] < 8] = [0, 0, 0, 0]

    out = Image.fromarray(arr, mode="RGBA")
    bbox = out.getbbox()
    if bbox:
        pad = 6
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        out = out.crop((x0, y0, x1, y1))

    if max_dim:
        out = resize_fit(out, max_dim)
        out_arr = np.array(out, dtype=np.uint8)
        out_arr[out_arr[:, :, 3] < 8] = [0, 0, 0, 0]
        out = Image.fromarray(out_arr, mode="RGBA")
    return out


def resize_fit(img, max_dim):
    w, h = img.size
    if max(w, h) <= max_dim:
        return img
    scale = max_dim / float(max(w, h))
    nw = max(16, int(round(w * scale)))
    nh = max(16, int(round(h * scale)))
    return img.resize((nw, nh), Image.Resampling.LANCZOS)


def save_webp(img, out_path, quality=82):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, format="WEBP", quality=quality, method=4)
    return {
        "path": os.path.relpath(out_path, ROOT).replace("\\", "/"),
        "width": img.size[0],
        "height": img.size[1],
        "bytes": os.path.getsize(out_path),
    }


def make_parallax_layers_from_panel(panel_img, theme_cfg, target_w, target_h, quality=80):
    """
    将竖幅场景画作拆分为 3 层 2.5D 视差贴图：
    - far: 远景云海山峦（含横向额外冗余宽度供视差平移，微景深柔焦）
    - mid: 中景古木/冰柱/断碑透明剪影叠加层（透明 RGBA）
    - near: 近景林地/雪坡/焦土地面与暗金石阶前景层（透明 RGBA）
    """
    base = panel_img.convert("RGB").resize((target_w, target_h), Image.Resampling.LANCZOS)
    if theme_cfg.get("colorMult") is not None:
        base = ImageEnhance.Color(base).enhance(theme_cfg["colorMult"])
    if theme_cfg.get("brightnessMult") is not None:
        base = ImageEnhance.Brightness(base).enhance(theme_cfg["brightnessMult"])
    if theme_cfg.get("tint"):
        tr, tg, tb, ta = theme_cfg["tint"]
        tint_layer = Image.new("RGBA", (target_w, target_h), (tr, tg, tb, ta))
        base = Image.alpha_composite(base.convert("RGBA"), tint_layer).convert("RGB")

    # 1. Far layer: 完整底景微柔化 + 顶部云海大气
    far_img = base.filter(ImageFilter.GaussianBlur(radius=0.8)).convert("RGBA")
    far_draw = ImageDraw.Draw(far_img, "RGBA")
    cloud_col = theme_cfg["cloudColor"]
    for i in range(4):
        cy = int(target_h * (0.18 + i * 0.09))
        far_draw.ellipse(
            (-target_w * 0.15 + i * 35, cy - 28, target_w * 1.15, cy + 32),
            fill=(cloud_col[0], cloud_col[1], cloud_col[2], 24 + i * 6),
        )
    far_img = far_img.convert("RGB")

    # 2. Mid layer: 透明背景中景古木/断碑/晶峰剪影
    mid_img = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    mid_draw = ImageDraw.Draw(mid_img, "RGBA")
    mc = theme_cfg["midColor"]
    mc_hi = theme_cfg["midHighlight"]
    horizon_y = int(target_h * 0.54)
    style = theme_cfg["style"]

    if style == "forest":
        # 青丘密林古松树干与断碑
        pillars = [
            (0.06, 0.22, 0.08),
            (0.19, 0.28, 0.06),
            (0.79, 0.26, 0.07),
            (0.93, 0.20, 0.09),
        ]
        for px_r, top_r, w_r in pillars:
            x0 = int(target_w * px_r)
            pw = max(14, int(target_w * w_r))
            y0 = int(target_h * top_r)
            mid_draw.polygon(
                [(x0, y0), (x0 + pw, y0 + 18), (x0 + pw + 12, horizon_y + 110), (x0 - 10, horizon_y + 110)],
                fill=(mc[0], mc[1], mc[2], 195),
            )
            # 树冠层叠剪影
            mid_draw.ellipse((x0 - pw * 1.4, y0 - 26, x0 + pw * 2.1, y0 + 46), fill=(mc[0], mc[1], mc[2], 175))
            mid_draw.ellipse((x0 - pw * 0.9, y0 + 18, x0 + pw * 1.7, y0 + 78), fill=(mc_hi[0], mc_hi[1], mc_hi[2], 95))
        # 古断碑
        bx = int(target_w * 0.82)
        by = int(target_h * 0.44)
        mid_draw.polygon(
            [(bx, by), (bx + 36, by - 12), (bx + 44, by + 110), (bx - 4, by + 110)],
            fill=(mc[0] + 14, mc[1] + 18, mc[2] + 16, 210),
        )
    elif style == "ice":
        # 昆仑冰原寒晶冰棱与雪岭峭岩
        spires = [(0.05, 0.26, 0.14), (0.20, 0.34, 0.10), (0.78, 0.32, 0.12), (0.94, 0.24, 0.15)]
        for px_r, top_r, w_r in spires:
            cx = int(target_w * px_r)
            hw = int(target_w * w_r * 0.5)
            ty = int(target_h * top_r)
            mid_draw.polygon([(cx, ty), (cx + hw, horizon_y + 90), (cx - hw, horizon_y + 90)], fill=(mc[0], mc[1], mc[2], 190))
            mid_draw.polygon([(cx, ty), (cx + hw // 2, horizon_y + 90), (cx, horizon_y + 90)], fill=(mc_hi[0], mc_hi[1], mc_hi[2], 125))
    elif style == "nether":
        # 幽冥焦土断崖巨柱与暗火裂谷
        for side in (0, 1):
            if side == 0:
                pts = [(0, int(target_h * 0.16)), (int(target_w * 0.18), int(target_h * 0.30)), (int(target_w * 0.12), horizon_y + 120), (0, horizon_y + 120)]
            else:
                pts = [(target_w, int(target_h * 0.14)), (int(target_w * 0.82), int(target_h * 0.28)), (int(target_w * 0.88), horizon_y + 120), (target_w, horizon_y + 120)]
            mid_draw.polygon(pts, fill=(mc[0], mc[1], mc[2], 210))
        # 暗红符文断柱
        for rx in (0.14, 0.84):
            cx = int(target_w * rx)
            mid_draw.rectangle((cx - 12, int(target_h * 0.38), cx + 12, horizon_y + 90), fill=(mc[0], mc[1], mc[2], 220))
            mid_draw.line([(cx, int(target_h * 0.42)), (cx, horizon_y + 50)], fill=(mc_hi[0], mc_hi[1], mc_hi[2], 170), width=3)
    else:
        # 通天塔【不周绝顶·万妖王座】暗金蟠龙石柱与破碎王座阶台
        for rx in (0.09, 0.91):
            cx = int(target_w * rx)
            mid_draw.rectangle((cx - 24, int(target_h * 0.14), cx + 24, horizon_y + 130), fill=(mc[0], mc[1], mc[2], 225))
            mid_draw.rectangle((cx - 28, int(target_h * 0.14), cx + 28, int(target_h * 0.18)), fill=(mc_hi[0], mc_hi[1], mc_hi[2], 215))
            for gy in range(int(target_h * 0.22), horizon_y + 100, 36):
                mid_draw.line([(cx - 18, gy), (cx + 18, gy + 12)], fill=(mc_hi[0], mc_hi[1], mc_hi[2], 175), width=3)
        # 远中景暗金王座轮廓
        cx = target_w // 2
        ty = int(target_h * 0.28)
        mid_draw.polygon(
            [(cx - 90, horizon_y + 40), (cx - 65, ty + 35), (cx, ty), (cx + 65, ty + 35), (cx + 90, horizon_y + 40)],
            fill=(mc[0], mc[1], mc[2], 135),
        )
        mid_draw.line(
            [(cx - 65, ty + 35), (cx, ty), (cx + 65, ty + 35)],
            fill=(mc_hi[0], mc_hi[1], mc_hi[2], 195),
            width=4,
        )

    # 3. Near layer: 底部近景地面/焦土/暗金石砖前景（仅占底部 32% 保持透明中上部）
    near_img = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    near_draw = ImageDraw.Draw(near_img, "RGBA")
    nc = theme_cfg["nearColor"]
    nc_hi = theme_cfg["nearHighlight"]
    ground_top = int(target_h * 0.72)
    for y in range(ground_top, target_h):
        ratio = (y - ground_top) / max(1, (target_h - ground_top))
        alpha = int(min(225, 45 + ratio * 185))
        near_draw.line([(0, y), (target_w, y)], fill=(nc[0], nc[1], nc[2], alpha))

    # 近景左右暗影岩石与草丛/熔裂纹
    near_draw.polygon(
        [(0, int(target_h * 0.78)), (int(target_w * 0.24), int(target_h * 0.85)), (int(target_w * 0.16), target_h), (0, target_h)],
        fill=(max(0, nc[0] - 8), max(0, nc[1] - 8), max(0, nc[2] - 8), 235),
    )
    near_draw.polygon(
        [(target_w, int(target_h * 0.77)), (int(target_w * 0.76), int(target_h * 0.86)), (int(target_w * 0.84), target_h), (target_w, target_h)],
        fill=(max(0, nc[0] - 8), max(0, nc[1] - 8), max(0, nc[2] - 8), 235),
    )
    for k in range(5):
        lx = int(target_w * (0.12 + k * 0.19))
        ly = int(target_h * (0.80 + (k % 2) * 0.05))
        near_draw.line([(lx, ly), (lx + 38, ly + 12)], fill=(nc_hi[0], nc_hi[1], nc_hi[2], 115), width=2)

    return far_img, mid_img, near_img


def create_ui_and_icon_webps():
    """生成核心九宫格 UI 边框与双箭袋图标（纯透明高清 WebP）"""
    created = {}

    # 1. 核心九宫格鎏金暗纹 UI 边框 (192x192)
    panel = Image.new("RGBA", (192, 192), (0, 0, 0, 0))
    d = ImageDraw.Draw(panel, "RGBA")
    d.rounded_rectangle((4, 4, 187, 187), radius=18, fill=(20, 17, 15, 224), outline=(218, 178, 102, 245), width=4)
    d.rounded_rectangle((11, 11, 180, 180), radius=13, outline=(146, 104, 48, 185), width=2)
    # 四角回纹金角装饰
    for cx, cy, sx, sy in ((18, 18, 1, 1), (173, 18, -1, 1), (18, 173, 1, -1), (173, 173, -1, -1)):
        d.line([(cx, cy), (cx + sx * 18, cy)], fill=(255, 224, 148, 235), width=3)
        d.line([(cx, cy), (cx, cy + sy * 18)], fill=(255, 224, 148, 235), width=3)
        d.ellipse((cx - 3, cy - 3, cx + 3, cy + 3), fill=(255, 238, 178, 255))
    created["ui_panel_9slice"] = save_webp(panel, os.path.join(MAIN_ART_DIR, "ui_panel_9slice.webp"), quality=86)

    # 2. 兽皮箭袋图标 (160x160)
    ql = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
    dl = ImageDraw.Draw(ql, "RGBA")
    dl.ellipse((14, 14, 146, 146), fill=(36, 24, 16, 175), outline=(216, 166, 94, 230), width=4)
    # 箭羽（3 支）
    for dx, dy in ((-16, -6), (0, -14), (16, -6)):
        dl.line([(80 + dx, 48 + dy), (76 + dx // 2, 86)], fill=(242, 228, 198, 255), width=5)
        dl.polygon([(80 + dx, 32 + dy), (72 + dx, 48 + dy), (88 + dx, 48 + dy)], fill=(214, 72, 46, 255))
    # 兽皮箭囊主体
    dl.polygon([(52, 66), (108, 66), (98, 132), (62, 132)], fill=(138, 84, 44, 255), outline=(232, 186, 114, 255), width=3)
    dl.rectangle((50, 62, 110, 74), fill=(176, 120, 62, 255), outline=(245, 212, 145, 255), width=2)
    dl.line([(56, 98), (104, 98)], fill=(224, 174, 96, 235), width=4)
    created["icon_quiver_leather"] = save_webp(ql, os.path.join(MAIN_ART_DIR, "icon_quiver_leather.webp"), quality=86)

    # 3. 玄灵箭袋图标 (160x160，通天塔幽紫鎏金灵矢)
    qs = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
    ds = ImageDraw.Draw(qs, "RGBA")
    ds.ellipse((10, 10, 150, 150), fill=(26, 18, 44, 200), outline=(176, 128, 255, 245), width=4)
    ds.ellipse((18, 18, 142, 142), outline=(255, 214, 118, 195), width=2)
    for dx, dy in ((-18, -6), (0, -16), (18, -6)):
        ds.line([(80 + dx, 44 + dy), (78 + dx // 2, 84)], fill=(172, 244, 255, 255), width=5)
        ds.polygon([(80 + dx, 28 + dy), (72 + dx, 46 + dy), (88 + dx, 46 + dy)], fill=(255, 212, 104, 255))
    ds.polygon([(50, 66), (110, 66), (98, 134), (62, 134)], fill=(76, 46, 124, 255), outline=(255, 214, 122, 255), width=3)
    ds.rectangle((48, 62, 112, 74), fill=(224, 176, 82, 255), outline=(255, 240, 182, 255), width=2)
    ds.polygon([(80, 84), (92, 102), (80, 120), (68, 102)], fill=(138, 232, 255, 245), outline=(255, 246, 210, 255), width=2)
    created["icon_quiver_spirit"] = save_webp(qs, os.path.join(MAIN_ART_DIR, "icon_quiver_spirit.webp"), quality=86)

    return created


def tint_boss_variant(base_rgba, tint_rgb, strength=0.34, glow_rgb=None, size_cap=680):
    img = resize_fit(base_rgba.copy(), size_cap)
    arr = np.array(img, dtype=np.float32)
    mask = arr[:, :, 3] > 0
    tr, tg, tb = tint_rgb
    arr[mask, 0] = np.clip(arr[mask, 0] * (1.0 - strength) + tr * strength, 0, 255)
    arr[mask, 1] = np.clip(arr[mask, 1] * (1.0 - strength) + tg * strength, 0, 255)
    arr[mask, 2] = np.clip(arr[mask, 2] * (1.0 - strength) + tb * strength, 0, 255)
    img = Image.fromarray(arr.astype(np.uint8), mode="RGBA")
    w, h = img.size
    if glow_rgb:
        glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow, "RGBA")
        gr, gg, gb = glow_rgb
        gd.ellipse((w * 0.12, h * 0.12, w * 0.88, h * 0.88), outline=(gr, gg, gb, 92), width=6)
        glow = glow.filter(ImageFilter.GaussianBlur(radius=6))
        img = Image.alpha_composite(glow, img)
    return img


def create_legendary_artworks(bow_rgba, xbow_rgba):
    """生成 5 件暗金古宝高清立绘 WebP 放入 pkg_art_hd"""
    items = {}
    configs = [
        ("leg_houyi_sun_bow", bow_rgba, (255, 138, 42), (255, 210, 96), "bow"),
        ("leg_kunlun_frost_xbow", xbow_rgba, (92, 198, 255), (178, 242, 255), "xbow"),
        ("bow_xingtian_earthbreaker", bow_rgba, (214, 72, 255), (255, 196, 78), "xingtian"),
    ]
    for key, src_im, tint_c, halo_c, kind in configs:
        canvas = Image.new("RGBA", (420, 420), (0, 0, 0, 0))
        draw = ImageDraw.Draw(canvas, "RGBA")
        draw.ellipse((24, 24, 396, 396), fill=(24, 16, 12, 195), outline=(halo_c[0], halo_c[1], halo_c[2], 235), width=6)
        draw.ellipse((38, 38, 382, 382), outline=(tint_c[0], tint_c[1], tint_c[2], 145), width=3)
        weapon = tint_boss_variant(src_im, tint_c, strength=0.38 if kind != "xingtian" else 0.45, glow_rgb=halo_c, size_cap=320)
        wx = (420 - weapon.width) // 2
        wy = (420 - weapon.height) // 2
        canvas.alpha_composite(weapon, (wx, wy))
        items[key] = save_webp(canvas, os.path.join(HD_ART_DIR, f"{key}.webp"), quality=86)

    # 百步穿杨壶（高清暗金箭袋立绘）
    c_quiver = Image.new("RGBA", (420, 420), (0, 0, 0, 0))
    dq = ImageDraw.Draw(c_quiver, "RGBA")
    dq.ellipse((24, 24, 396, 396), fill=(26, 20, 12, 210), outline=(245, 196, 86, 245), width=6)
    for dx, dy in ((-48, -14), (-16, -28), (16, -24), (48, -10)):
        dq.line([(210 + dx, 118 + dy), (204 + dx // 2, 212)], fill=(255, 240, 200, 255), width=9)
        dq.polygon([(210 + dx, 76 + dy), (192 + dx, 120 + dy), (228 + dx, 120 + dy)], fill=(255, 184, 56, 255))
    dq.polygon([(132, 172), (288, 172), (258, 344), (162, 344)], fill=(122, 68, 28, 255), outline=(255, 214, 118, 255), width=6)
    dq.rectangle((124, 162, 296, 192), fill=(214, 158, 62, 255), outline=(255, 238, 176, 255), width=4)
    dq.ellipse((182, 224, 238, 280), fill=(255, 204, 88, 235), outline=(255, 248, 214, 255), width=4)
    items["leg_baibu_quiver"] = save_webp(c_quiver, os.path.join(HD_ART_DIR, "leg_baibu_quiver.webp"), quality=86)

    # 青丘九尾佩（高清暗金玉佩立绘）
    c_pend = Image.new("RGBA", (420, 420), (0, 0, 0, 0))
    dp = ImageDraw.Draw(c_pend, "RGBA")
    dp.ellipse((24, 24, 396, 396), fill=(28, 16, 36, 210), outline=(248, 196, 92, 245), width=6)
    for i in range(9):
        ang = -math.pi * 0.85 + i * (math.pi * 1.7 / 8.0)
        x1 = 210 + math.cos(ang) * 70
        y1 = 210 + math.sin(ang) * 70
        x2 = 210 + math.cos(ang) * 150
        y2 = 210 + math.sin(ang) * 150
        dp.line([(x1, y1), (x2, y2)], fill=(255, 214, 138, 190), width=12)
    dp.ellipse((134, 134, 286, 286), fill=(88, 186, 172, 245), outline=(255, 226, 134, 255), width=8)
    dp.ellipse((178, 178, 242, 242), fill=(28, 16, 36, 255), outline=(255, 226, 134, 255), width=4)
    items["leg_qingqiu_nine_tail_pendant"] = save_webp(c_pend, os.path.join(HD_ART_DIR, "leg_qingqiu_nine_tail_pendant.webp"), quality=86)
    return items


def resolve_ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def transcode_mp3(ffmpeg_exe, src_path, out_path, start_sec, duration_sec, bitrate_k, fade_sec=1.2):
    if not os.path.isfile(src_path):
        raise FileNotFoundError(f"Missing OST master: {src_path}")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    dur = float(duration_sec)
    fade_out_start = max(0.0, dur - fade_sec)
    af = (
        f"atrim=start={start_sec}:duration={dur},"
        f"asetpts=PTS-STARTPTS,"
        f"loudnorm=I=-16:TP=-1.5:LRA=11,"
        f"afade=t=in:st=0:d={fade_sec:.2f},"
        f"afade=t=out:st={fade_out_start:.2f}:d={fade_sec:.2f}"
    )
    cmd = [
        ffmpeg_exe, "-y",
        "-ss", f"{start_sec:.2f}",
        "-t", f"{dur:.2f}",
        "-i", src_path, "-vn",
        "-af", f"loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d={fade_sec:.2f},afade=t=out:st={fade_out_start:.2f}:d={fade_sec:.2f}",
        "-ac", "1", "-ar", "24000",
        "-c:a", "libmp3lame", "-b:a", f"{bitrate_k}k",
        "-map_metadata", "-1", "-id3v2_version", "0",
        out_path,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed for {out_path}:\n{proc.stderr[-800:]}")
    return {
        "path": os.path.relpath(out_path, ROOT).replace("\\", "/"),
        "source": os.path.basename(src_path),
        "durationSec": dur,
        "bitrateKbps": bitrate_k,
        "bytes": os.path.getsize(out_path),
    }


def build_audio_packages():
    """
    零笛国风无损母带双包压制：
    - 主包 assets_main/bgm/: 营地 + 第1幕青丘密林 共2首（清理旧 bgm_hunt/bgm_boss 防止主包超标）
    - 音频分包 subpackages/pkg_audio/: 第2幕/第3幕/常规首领/爬塔1-9/10层五凶/真假饕餮 + 3首仪式过场短曲（约 0.85~0.95 MB）
    """
    ffmpeg_exe = resolve_ffmpeg()
    os.makedirs(MAIN_BGM_DIR, exist_ok=True)
    os.makedirs(AUDIO_SUB_DIR, exist_ok=True)

    # 清理主包遗留的非首屏 BGM
    for old_name in ("bgm_hunt.mp3", "bgm_boss.mp3"):
        old_p = os.path.join(MAIN_BGM_DIR, old_name)
        if os.path.isfile(old_p):
            os.remove(old_p)

    main_specs = [
        ("camp", os.path.join(OST_VAULT, "Campfire Whispers in the Valley.wav"), os.path.join(MAIN_BGM_DIR, "bgm_camp.mp3"), 28.0, 28.0, 48, 1.4, 0.28),
        ("act1", os.path.join(OST_VAULT, "wav_masters", "Pipa Strike in the Shadows.wav"), os.path.join(MAIN_BGM_DIR, "bgm_act1.mp3"), 32.0, 28.0, 48, 1.4, 0.32),
    ]
    sub_specs = [
        ("act2", os.path.join(OST_VAULT, "Glacier Ridge Swordplay.wav"), os.path.join(AUDIO_SUB_DIR, "bgm_act2.mp3"), 34.0, 26.0, 48, 1.3, 0.33),
        ("act3", os.path.join(OST_VAULT, "wav_masters", "Ancient Canyon Battle.wav"), os.path.join(AUDIO_SUB_DIR, "bgm_act3.mp3"), 36.0, 26.0, 48, 1.3, 0.34),
        ("boss", os.path.join(OST_VAULT, "Awakening of the Ancient Guardian.wav"), os.path.join(AUDIO_SUB_DIR, "bgm_boss.mp3"), 40.0, 26.0, 48, 1.3, 0.36),
        ("tower_climb", os.path.join(OST_VAULT, "Clash at the Misty Pass.wav"), os.path.join(AUDIO_SUB_DIR, "bgm_tower_climb.mp3"), 36.0, 26.0, 48, 1.3, 0.34),
        ("tower_gauntlet", os.path.join(OST_VAULT, "wav_masters", "Arrival of the Ancient Sovereign.wav"), os.path.join(AUDIO_SUB_DIR, "bgm_tower_gauntlet.mp3"), 42.0, 26.0, 48, 1.3, 0.36),
        ("tower_baal", os.path.join(OST_VAULT, "wav_masters", "Frenzy of the Dragon God.wav"), os.path.join(AUDIO_SUB_DIR, "bgm_tower_baal.mp3"), 48.0, 28.0, 56, 1.3, 0.38),
        ("stinger_boss_drum", os.path.join(OST_VAULT, "wav_masters", "TR_02_row23_35s.wav"), os.path.join(AUDIO_SUB_DIR, "stinger_boss_drum.mp3"), 2.0, 3.6, 48, 0.25, 0.62),
        ("stinger_tower_clear", os.path.join(OST_VAULT, "wav_masters", "TR_04_row27_62s.wav"), os.path.join(AUDIO_SUB_DIR, "stinger_tower_clear.mp3"), 4.0, 3.6, 48, 0.25, 0.62),
        ("stinger_settlement", os.path.join(OST_VAULT, "wav_masters", "TR_05_row28_61s.wav"), os.path.join(AUDIO_SUB_DIR, "stinger_settlement.mp3"), 4.0, 3.6, 48, 0.25, 0.62),
    ]

    # 校验零笛关键字
    for group in (main_specs, sub_specs):
        for track_id, src_path, *_ in group:
            base_low = os.path.basename(src_path).lower()
            for banned in ("flute", "dizi", "xiao", "笛", "箫"):
                if banned in base_low:
                    raise RuntimeError(f"Flute keyword '{banned}' detected in track {track_id}: {src_path}")

    main_out = {}
    for tid, src, outp, st, dur, br, fd, vol in main_specs:
        meta = transcode_mp3(ffmpeg_exe, src, outp, st, dur, br, fd)
        meta["volume"] = vol
        main_out[tid] = meta

    sub_out = {}
    for tid, src, outp, st, dur, br, fd, vol in sub_specs:
        meta = transcode_mp3(ffmpeg_exe, src, outp, st, dur, br, fd)
        meta["volume"] = vol
        meta["kind"] = "stinger" if tid.startswith("stinger_") else "bgm"
        sub_out[tid] = meta

    audio_stub_js = (
        "// subpackages/pkg_audio 入口桩：导出纯弹拨打击古风中后期与通天塔配乐及仪式过场短曲元数据\n"
        "const PKG_AUDIO_MANIFEST = "
        + json.dumps(sub_out, ensure_ascii=False, indent=2)
        + ";\n\n"
        "module.exports = {\n"
        "  name: 'pkg_audio',\n"
        "  ready: true,\n"
        "  tracks: PKG_AUDIO_MANIFEST\n"
        "};\n"
    )
    with open(os.path.join(AUDIO_SUB_DIR, "game.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(audio_stub_js)

    return main_out, sub_out


def sync_asset_loader_dimensions(all_art_meta):
    """将全部 54 张 WebP 的实测像素宽高精确同步写入 core/AssetLoader.js 的 ASSET_REGISTRY"""
    loader_path = os.path.join(ROOT, "core", "AssetLoader.js")
    if not os.path.isfile(loader_path):
        return 0
    with open(loader_path, "r", encoding="utf-8") as f:
        src = f.read()

    updated = 0
    for key, meta in all_art_meta.items():
        w = int(meta["width"])
        h = int(meta["height"])
        pat = re.compile(
            r"(\b" + re.escape(key) + r":\s*\{[^}\n]*?\bwidth:\s*)(\d+)(,\s*height:\s*)(\d+)(\b)"
        )
        new_src, count = pat.subn(rf"\g<1>{w}\g<3>{h}\g<5>", src, count=1)
        if count == 1:
            if new_src != src:
                updated += 1
            src = new_src

    with open(loader_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(src)
    return updated


def main():
    manifest_entries = parse_manifest_md(MANIFEST_MD_PATH)
    os.makedirs(MASTERS_OUT_DIR, exist_ok=True)
    os.makedirs(MAIN_ART_DIR, exist_ok=True)
    os.makedirs(HD_ART_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(RECEIPT_PATH), exist_ok=True)

    # 备份并清理旧版 assets/art/*.png，避免与新 WebP 重复占主包空间
    legacy_dir = os.path.join(ROOT, "assets", "art")
    migrated_legacy_pngs = 0
    if os.path.isdir(legacy_dir):
        os.makedirs(LEGACY_PNG_BACKUP_DIR, exist_ok=True)
        for fname in sorted(os.listdir(legacy_dir)):
            src = os.path.join(legacy_dir, fname)
            if os.path.isfile(src):
                dst = os.path.join(LEGACY_PNG_BACKUP_DIR, fname)
                if not os.path.isfile(dst):
                    shutil.copy2(src, dst)
                os.remove(src)
                migrated_legacy_pngs += 1

    verified_records = []
    singles_raw_bytes = {}
    scenes_master_bytes = None

    with zipfile.ZipFile(ZIP_PATH, "r") as zf:
        for entry in manifest_entries:
            zp = entry["zipPath"]
            data = zf.read(zp)
            actual_bytes = len(data)
            actual_md5 = md5_bytes(data)
            if actual_bytes != entry["expectedBytes"] or actual_md5 != entry["expectedMd5"]:
                raise RuntimeError(
                    f"Integrity mismatch for {zp}: bytes {actual_bytes}!={entry['expectedBytes']} "
                    f"or md5 {actual_md5}!={entry['expectedMd5']}"
                )

            with Image.open(io.BytesIO(data)) as im:
                aw, ah = im.size
            if aw != entry["expectedWidth"] or ah != entry["expectedHeight"]:
                raise RuntimeError(f"Dimension mismatch for {zp}: {aw}x{ah} != {entry['expectedWidth']}x{entry['expectedHeight']}")

            rec = {
                "group": entry["group"],
                "filename": entry["filename"],
                "bytes": actual_bytes,
                "width": aw,
                "height": ah,
                "md5": actual_md5,
                "verified": True,
            }
            if entry["group"] == "masters":
                out_master = os.path.join(MASTERS_OUT_DIR, entry["filename"])
                with open(out_master, "wb") as mf:
                    mf.write(data)
                rec["destination"] = f"assets_source/masters/{entry['filename']}"
                if entry["filename"] == "scenes_3acts_bg.webp":
                    scenes_master_bytes = data
            else:
                singles_raw_bytes[entry["filename"]] = data
                rec["destination"] = "pending_split"
            verified_records.append(rec)

    # 按主包核心（首屏 + 第1幕 + 10名士头像 + 第1幕小怪与黑熊王）与高清分包（第2/3幕怪 + 强敌首领 + 饕餮 + 五凶 + 暗金古宝）物理切分
    MAIN_SINGLE_SPECS = {
        "hero_hunter.webp": {"maxDim": 420, "quality": 82, "innerHoles": False},
        "bow_first_person.webp": {"maxDim": 480, "quality": 82, "innerHoles": True},
        "crossbow_first_person.webp": {"maxDim": 480, "quality": 82, "innerHoles": True},
        "heroine_jinghong.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "heroine_su_xiaochu.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "heroine_yixian.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "heroine_linghu.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "npc_qinji.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "hero_lu_qingzhou.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "hero_xiao_hanyi.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "hero_lao_hu.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "hero_yu_weng.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "npc_zheng_paoding.webp": {"maxDim": 256, "quality": 80, "innerHoles": False},
        "beast_yutu.webp": {"maxDim": 320, "quality": 82, "innerHoles": False},
        "beast_linglu.webp": {"maxDim": 340, "quality": 82, "innerHoles": False},
        "beast_yezhu.webp": {"maxDim": 340, "quality": 82, "innerHoles": False},
        "beast_qingshe.webp": {"maxDim": 340, "quality": 82, "innerHoles": False},
        "beast_chili.webp": {"maxDim": 320, "quality": 82, "innerHoles": False},
        "boss_xiong.webp": {"maxDim": 440, "quality": 84, "innerHoles": False},
    }

    HD_SINGLE_SPECS = {
        "beast_shuanglang.webp": {"maxDim": 560, "quality": 84, "innerHoles": False},
        "beast_bifang.webp": {"maxDim": 780, "quality": 84, "innerHoles": False},
        "beast_mingshe.webp": {"maxDim": 560, "quality": 84, "innerHoles": False},
        "beast_shanxiao.webp": {"maxDim": 540, "quality": 84, "innerHoles": False},
        "beast_muke.webp": {"maxDim": 540, "quality": 84, "innerHoles": False},
        "beast_shikui.webp": {"maxDim": 580, "quality": 84, "innerHoles": False},
        "boss_diao.webp": {"maxDim": 740, "quality": 84, "innerHoles": False},
        "boss_yerenwang.webp": {"maxDim": 740, "quality": 84, "innerHoles": False},
        "boss_taotie.webp": {"maxDim": 900, "quality": 85, "innerHoles": False},
    }

    main_art_meta = {}
    hd_art_meta = {}
    rgba_cache = {}

    for fname, raw_data in sorted(singles_raw_bytes.items()):
        src_im = Image.open(io.BytesIO(raw_data))
        key = os.path.splitext(fname)[0]
        if fname in MAIN_SINGLE_SPECS:
            spec = MAIN_SINGLE_SPECS[fname]
            clean_rgba = strip_white_bg_rgba(src_im, remove_inner_holes=spec["innerHoles"], max_dim=spec["maxDim"])
            rgba_cache[key] = clean_rgba
            meta = save_webp(clean_rgba, os.path.join(MAIN_ART_DIR, fname), quality=spec["quality"])
            main_art_meta[key] = meta
            dest_path = meta["path"]
        elif fname in HD_SINGLE_SPECS:
            spec = HD_SINGLE_SPECS[fname]
            clean_rgba = strip_white_bg_rgba(src_im, remove_inner_holes=spec["innerHoles"], max_dim=spec["maxDim"])
            rgba_cache[key] = clean_rgba
            meta = save_webp(clean_rgba, os.path.join(HD_ART_DIR, fname), quality=spec["quality"])
            hd_art_meta[key] = meta
            dest_path = meta["path"]
        else:
            raise RuntimeError(f"Unassigned single WebP: {fname}")

        for rec in verified_records:
            if rec["group"] == "singles" and rec["filename"] == fname:
                rec["destination"] = dest_path
                break

    # 切分三境场景底图 + 合成营地与通天塔三层视差贴图
    scenes_im = Image.open(io.BytesIO(scenes_master_bytes)).convert("RGB")
    sw, sh = scenes_im.size
    panel1 = scenes_im.crop((0, 0, 554, sh))
    panel2 = scenes_im.crop((560, 0, 1110, sh))
    panel3 = scenes_im.crop((1118, 0, sw, sh))

    # 营地底图（暖金色青松村，放入主包）
    camp_bg = panel1.resize((460, 780), Image.Resampling.LANCZOS)
    camp_bg = ImageEnhance.Brightness(camp_bg).enhance(0.82)
    camp_tint = Image.new("RGBA", camp_bg.size, (42, 26, 12, 72))
    camp_bg = Image.alpha_composite(camp_bg.convert("RGBA"), camp_tint).convert("RGB")
    main_art_meta["bg_camp"] = save_webp(camp_bg, os.path.join(MAIN_ART_DIR, "bg_camp.webp"), quality=78)

    # 第 1 幕青丘密林三层视差（放入主包）
    a1_far, a1_mid, a1_near = make_parallax_layers_from_panel(
        panel1,
        {
            "style": "forest",
            "colorMult": 1.08,
            "brightnessMult": 0.94,
            "tint": (12, 34, 28, 36),
            "cloudColor": (196, 232, 214),
            "midColor": (16, 36, 30),
            "midHighlight": (64, 112, 88),
            "nearColor": (10, 22, 18),
            "nearHighlight": (96, 162, 118),
        },
        target_w=540,
        target_h=880,
    )
    main_art_meta["bg_act1_far"] = save_webp(a1_far, os.path.join(MAIN_ART_DIR, "bg_act1_far.webp"), quality=78)
    main_art_meta["bg_act1_mid"] = save_webp(a1_mid, os.path.join(MAIN_ART_DIR, "bg_act1_mid.webp"), quality=80)
    main_art_meta["bg_act1_near"] = save_webp(a1_near, os.path.join(MAIN_ART_DIR, "bg_act1_near.webp"), quality=80)

    # 第 2 幕昆仑冰原三层视差（放入高清美术分包）
    a2_far, a2_mid, a2_near = make_parallax_layers_from_panel(
        panel2,
        {
            "style": "ice",
            "colorMult": 1.12,
            "brightnessMult": 0.96,
            "tint": (18, 42, 78, 42),
            "cloudColor": (220, 240, 255),
            "midColor": (32, 54, 84),
            "midHighlight": (168, 218, 255),
            "nearColor": (18, 30, 48),
            "nearHighlight": (150, 212, 255),
        },
        target_w=720,
        target_h=1180,
    )
    hd_art_meta["bg_act2_far"] = save_webp(a2_far, os.path.join(HD_ART_DIR, "bg_act2_far.webp"), quality=86)
    hd_art_meta["bg_act2_mid"] = save_webp(a2_mid, os.path.join(HD_ART_DIR, "bg_act2_mid.webp"), quality=86)
    hd_art_meta["bg_act2_near"] = save_webp(a2_near, os.path.join(HD_ART_DIR, "bg_act2_near.webp"), quality=86)

    # 第 3 幕幽冥焦土三层视差（放入高清美术分包）
    a3_far, a3_mid, a3_near = make_parallax_layers_from_panel(
        panel3,
        {
            "style": "nether",
            "colorMult": 1.15,
            "brightnessMult": 0.84,
            "tint": (62, 18, 28, 66),
            "cloudColor": (192, 128, 168),
            "midColor": (32, 16, 26),
            "midHighlight": (232, 92, 64),
            "nearColor": (18, 10, 14),
            "nearHighlight": (224, 96, 52),
        },
        target_w=720,
        target_h=1180,
    )
    hd_art_meta["bg_act3_far"] = save_webp(a3_far, os.path.join(HD_ART_DIR, "bg_act3_far.webp"), quality=86)
    hd_art_meta["bg_act3_mid"] = save_webp(a3_mid, os.path.join(HD_ART_DIR, "bg_act3_mid.webp"), quality=86)
    hd_art_meta["bg_act3_near"] = save_webp(a3_near, os.path.join(HD_ART_DIR, "bg_act3_near.webp"), quality=86)

    # 通天塔【不周绝顶·万妖王座】暗金场景三层视差（放入高清美术分包）
    tw_far, tw_mid, tw_near = make_parallax_layers_from_panel(
        panel3,
        {
            "style": "tower",
            "colorMult": 1.05,
            "brightnessMult": 0.72,
            "tint": (48, 28, 14, 98),
            "cloudColor": (218, 172, 96),
            "midColor": (28, 18, 14),
            "midHighlight": (236, 184, 76),
            "nearColor": (16, 11, 10),
            "nearHighlight": (244, 178, 64),
        },
        target_w=760,
        target_h=1240,
    )
    hd_art_meta["bg_tower_far"] = save_webp(tw_far, os.path.join(HD_ART_DIR, "bg_tower_far.webp"), quality=88)
    hd_art_meta["bg_tower_mid"] = save_webp(tw_mid, os.path.join(HD_ART_DIR, "bg_tower_mid.webp"), quality=88)
    hd_art_meta["bg_tower_near"] = save_webp(tw_near, os.path.join(HD_ART_DIR, "bg_tower_near.webp"), quality=88)

    # 核心 UI 九宫格与双箭袋图标（主包）
    main_art_meta.update(create_ui_and_icon_webps())

    # 五凶车轮战首领高清立绘（放入高清美术分包）
    five_bosses = {
        "boss_xiong_berserk": tint_boss_variant(rgba_cache["boss_xiong"], (214, 42, 34), 0.34, (255, 78, 48), 720),
        "boss_diao_bone": tint_boss_variant(rgba_cache["boss_diao"], (128, 68, 214), 0.34, (176, 118, 255), 720),
        "boss_tiger_thunder": tint_boss_variant(rgba_cache["beast_shuanglang"], (108, 206, 255), 0.32, (148, 232, 255), 660),
        "boss_huodou_flame": tint_boss_variant(rgba_cache["beast_bifang"], (255, 110, 32), 0.34, (255, 184, 62), 720),
        "boss_xingtian_berserk": tint_boss_variant(rgba_cache["boss_yerenwang"], (228, 168, 52), 0.34, (255, 120, 48), 740),
    }
    for bkey, bim in five_bosses.items():
        hd_art_meta[bkey] = save_webp(bim, os.path.join(HD_ART_DIR, f"{bkey}.webp"), quality=84)

    # 全部 5 件暗金古宝高清立绘（放入高清美术分包）
    hd_art_meta.update(create_legendary_artworks(rgba_cache["bow_first_person"], rgba_cache["crossbow_first_person"]))

    # 生成 subpackages/pkg_art_hd/game.js 入口桩（导出路径与真实宽高元数据表）
    hd_export_map = {}
    for k, m in sorted(hd_art_meta.items()):
        hd_export_map[k] = {
            "path": m["path"],
            "width": m["width"],
            "height": m["height"],
            "aspectRatio": round(m["width"] / float(max(1, m["height"])), 4),
            "bytes": m["bytes"],
        }

    art_stub_js = (
        "// subpackages/pkg_art_hd 入口桩：导出高清美术分包内贴图相对路径与真实宽高元数据表\n"
        "const PKG_ART_HD_ASSETS = "
        + json.dumps(hd_export_map, ensure_ascii=False, indent=2)
        + ";\n\n"
        "module.exports = {\n"
        "  name: 'pkg_art_hd',\n"
        "  ready: true,\n"
        "  assets: PKG_ART_HD_ASSETS\n"
        "};\n"
    )
    with open(os.path.join(ROOT, "subpackages", "pkg_art_hd", "game.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(art_stub_js)

    # 构建双包音频（主包 2 首 + 音频分包 9 首）
    main_bgm_meta, sub_audio_meta = build_audio_packages()

    # 同步全部 54 张 WebP 实测宽高至 core/AssetLoader.js
    all_art_meta = {}
    all_art_meta.update(main_art_meta)
    all_art_meta.update(hd_art_meta)
    synced_loader_entries = sync_asset_loader_dimensions(all_art_meta)

    # 汇总核验回执
    main_art_bytes = sum(m["bytes"] for m in main_art_meta.values())
    main_bgm_bytes = sum(m["bytes"] for m in main_bgm_meta.values())
    hd_art_bytes = sum(m["bytes"] for m in hd_art_meta.values())
    sub_audio_bytes = sum(m["bytes"] for m in sub_audio_meta.values())

    receipt = {
        "schemaVersion": "1.1.0",
        "sourceZip": os.path.basename(ZIP_PATH),
        "sourceManifest": os.path.basename(MANIFEST_MD_PATH),
        "sourceVerifiedCount": len(verified_records),
        "sourceExpectedCount": 41,
        "mastersIsolatedCount": sum(1 for r in verified_records if r["group"] == "masters"),
        "singlesSplitCount": sum(1 for r in verified_records if r["group"] == "singles"),
        "migratedLegacyPngCount": migrated_legacy_pngs,
        "allMd5Matched": all(r["verified"] for r in verified_records),
        "sourceVerification": verified_records,
        "packages": {
            "mainArt": {
                "count": len(main_art_meta),
                "bytes": main_art_bytes,
                "kb": round(main_art_bytes / 1024.0, 2),
                "assets": main_art_meta,
            },
            "mainBgm": {
                "count": len(main_bgm_meta),
                "bytes": main_bgm_bytes,
                "kb": round(main_bgm_bytes / 1024.0, 2),
                "tracks": main_bgm_meta,
            },
            "pkgArtHd": {
                "count": len(hd_art_meta),
                "bytes": hd_art_bytes,
                "kb": round(hd_art_bytes / 1024.0, 2),
                "mb": round(hd_art_bytes / (1024.0 * 1024.0), 3),
                "assets": hd_art_meta,
            },
            "pkgAudio": {
                "count": len(sub_audio_meta),
                "bytes": sub_audio_bytes,
                "kb": round(sub_audio_bytes / 1024.0, 2),
                "mb": round(sub_audio_bytes / (1024.0 * 1024.0), 3),
                "tracks": sub_audio_meta,
            },
        },
    }

    with open(RECEIPT_PATH, "w", encoding="utf-8", newline="\n") as f:
        json.dump(receipt, f, ensure_ascii=False, indent=2)

    print(json.dumps({
        "ok": True,
        "sourceVerified": f"{len(verified_records)}/41",
        "mastersIsolated": receipt["mastersIsolatedCount"],
        "migratedLegacyPngCount": migrated_legacy_pngs,
        "mainArtCount": len(main_art_meta),
        "mainArtKB": receipt["packages"]["mainArt"]["kb"],
        "mainBgmKB": receipt["packages"]["mainBgm"]["kb"],
        "pkgArtHdCount": len(hd_art_meta),
        "pkgArtHdMB": receipt["packages"]["pkgArtHd"]["mb"],
        "pkgAudioCount": len(sub_audio_meta),
        "pkgAudioMB": receipt["packages"]["pkgAudio"]["mb"],
        "receiptPath": os.path.relpath(RECEIPT_PATH, ROOT).replace("\\", "/"),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
