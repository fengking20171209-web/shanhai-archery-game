#!/usr/bin/env python3
"""
《山海猎魂录》第二阶段炉石传说级人物特写与微表情贴片生图 + 精切对齐压制流水线
- 全部采用 Positive-Only 正向提示词（零负面词）
- 原始母版落盘 raw_loot_downloads/（不入微信包）
- 产出至 pkg_loot/images/portraits/（0 KB 主包占用）：
  1. hero_qin_master.webp (300x340 RGBA 透明抠底半身特写，<= 28 KB)
  2. hero_qin_patches_4x1.webp (512x128 = 4x 128x128 柔边羽化局部五官表情贴片，<= 22 KB)
  3. hero_cutin_eyes.webp (360x112 实战眼神破框特写横幅条，<= 14 KB)
  4. guide_shen_master.webp (300x340 RGBA 透明抠底半身特写，<= 26 KB)
  5. guide_shen_patches_3x1.webp (384x128 = 3x 128x128 柔边羽化局部五官表情贴片，<= 18 KB)
"""

import argparse
from collections import deque
import json
import os
import sys
import time
import urllib.error
import urllib.request
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "raw_loot_downloads")
OUT_DIR = os.path.join(ROOT, "pkg_loot", "images", "portraits")
MANIFEST_OUT = os.path.join(RAW_DIR, "hearthstone_portraits_meta.json")
APIHUB_BASE_URL = "https://apihub.agnes-ai.com/v1"
DEFAULT_PROXY = "http://127.0.0.1:10808"

PORTRAIT_TASKS = [
    {
        "key": "hero_qin_4states_raw",
        "aspect": "1:1",
        "size": "1024x1024",
        "label": "主角秦风武将四态表情母版 (2x2)",
        "prompt": (
            "正方形 1:1 游戏角色半身肖像四格立绘表情设定图，严格整齐排列为 2行乘2列 共4个等大独立画格，"
            "纯深邃玄黑背景便于抠图，四格中人物位置、构图大小、头部朝向、光影与铠甲完全一致，仅面部眼眉表情有细腻变化。"
            "角色设定：炉石传说史诗厚涂风格融合中国先秦唐代古风，三十岁左右成熟稳重硬朗东方男弓将（项少龙般刚毅沉稳气质），"
            "秦代青铜玉冠高束黑发，身披唐代明光铠商周鎏金青铜护颈胸甲与雕刻云雷纹肩甲，肩披墨青粗麻战氅，剑眉星目，轮廓刀削般硬朗，"
            "四格全程严格双唇自然闭合抿紧："
            "左上第1格：常态沉稳凝视前方，目光深邃坚定，嘴唇自然闭合；"
            "右上第2格：自然轻闭双眼眨眼瞬间，神态从容沉静，嘴唇自然闭合；"
            "左下第3格：满弦蓄力释放绝技神态，剑眉紧蹙，双目微眯绽放锐利琥珀金芒，目光凌厉逼人，嘴唇紧闭；"
            "右下第4格：受创硬扛神态，眉头深锁，眼神坚毅无畏，下颌咬紧发力，双唇严密抿紧。"
            "工笔厚涂电影级体积侧逆光，温暖暗金勾边光，纯净画格。"
        ),
    },
    {
        "key": "guide_shen_3states_raw",
        "aspect": "16:9",
        "size": "1344x768",
        "label": "司巫沈清茗三态表情母版 (1x3)",
        "prompt": (
            "横屏 16:9 游戏角色半身肖像三格立绘表情设定图，严格整齐横排为 1行乘3列 共3个等大独立画格，"
            "纯深邃玄黑背景便于抠图，三格中人物位置、构图大小、头部朝向、光影与服饰完全一致，仅眼眉微表情细腻变化。"
            "角色设定：炉石传说史诗厚涂风格融合山海经东方古风，温润高雅的中国古代女司巫沈清茗，"
            "一头飘逸雅致的银白长发盘以商周青铜云雷纹古玉高冠，身披墨青鎏金商周云雷纹宽袖鹤氅与温润青玉颈饰，气质空灵端庄，"
            "三格全程朱唇自然柔美闭合："
            "左第1格：常态温润端庄凝视前方，清眸含光，唇线自然轻闭；"
            "中第2格：轻闭双眸自然眨眼瞬间，宁静安详，唇线自然轻闭；"
            "右第3格：凝重嘱托神情，秀眉微蹙，目光深邃关切，唇线微抿闭合。"
            "东方矿物重彩与电影级暖金青玉体积光，纯净画面。"
        ),
    },
]


def make_opener(proxy):
    if proxy:
        return urllib.request.build_opener(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    return urllib.request.build_opener()


def generate_raw_masters(model="agnes-image-2.5-flash", proxy=DEFAULT_PROXY, force=False, only=""):
    os.makedirs(RAW_DIR, exist_ok=True)
    api_key = os.environ.get("APIHUB_API_KEY", "").strip()
    opener = make_opener(proxy)
    wanted = {s.strip() for s in only.split(",") if s.strip()} if only else None
    results = []

    for task in PORTRAIT_TASKS:
        key = task["key"]
        if wanted and key not in wanted:
            continue
        dest = os.path.join(RAW_DIR, f"{key}.png")
        if os.path.isfile(dest) and os.path.getsize(dest) > 4096 and not force:
            with Image.open(dest) as im:
                results.append({"key": key, "path": dest, "size": list(im.size), "skipped": True})
            continue
        if not api_key:
            raise RuntimeError("APIHUB_API_KEY is not set")
        payload = {
            "model": model,
            "prompt": task["prompt"],
            "size": task["size"],
            "aspect_ratio": task["aspect"],
            "n": 1,
        }
        req = urllib.request.Request(
            f"{APIHUB_BASE_URL}/images/generations",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        t0 = time.time()
        with opener.open(req, timeout=120) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        item = (body.get("data") or [{}])[0]
        if item.get("url"):
            dl_req = urllib.request.Request(item["url"], headers={"User-Agent": "Mozilla/5.0"})
            with opener.open(dl_req, timeout=90) as dl:
                raw_bytes = dl.read()
            with open(dest, "wb") as wf:
                wf.write(raw_bytes)
        else:
            raise RuntimeError(f"No image URL returned for {key}: {str(body)[:240]}")
        with Image.open(dest) as im:
            sz = list(im.size)
        results.append({"key": key, "path": dest, "size": sz, "bytes": os.path.getsize(dest), "sec": round(time.time() - t0, 1)})
    return results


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


def cutout_dark_bg_rgba(img_rgb, dark_thr=24, luma_thr=20.0):
    arr = np.asarray(img_rgb, dtype=np.uint8)
    h, w, _ = arr.shape
    maxc = arr.max(axis=2)
    luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    bg = np.zeros((h, w), dtype=bool)
    dark = (maxc <= dark_thr) & (luma <= luma_thr)
    q = deque()
    for x in range(w):
        if dark[0, x]:
            bg[0, x] = True
            q.append((0, x))
        if dark[h - 1, x] and not bg[h - 1, x]:
            bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if dark[y, 0] and not bg[y, 0]:
            bg[y, 0] = True
            q.append((y, 0))
        if dark[y, w - 1] and not bg[y, w - 1]:
            bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and dark[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(bg, 0, 255).astype(np.uint8)
    bg_dil = np.zeros_like(bg)
    bg_dil[1:, :] |= bg[:-1, :]
    bg_dil[:-1, :] |= bg[1:, :]
    bg_dil[:, 1:] |= bg[:, :-1]
    bg_dil[:, :-1] |= bg[:, 1:]
    fringe = (~bg) & bg_dil & (luma < 48.0)
    alpha[fringe] = np.clip((luma[fringe] - 12.0) / 36.0 * 255.0, 0, 255).astype(np.uint8)
    alpha_img = Image.fromarray(alpha, mode="L").filter(ImageFilter.GaussianBlur(radius=0.55))
    alpha_arr = np.array(alpha_img, dtype=np.uint8, copy=True)
    alpha_arr[bg] = 0
    return Image.fromarray(np.dstack([arr, alpha_arr]), mode="RGBA")


def normalize_portrait_bust(rgba_img, target_w=300, target_h=340):
    """裁紧前景人物并居中底部对齐，顶部预留发冠完整轮廓用于破框 12%"""
    arr = np.asarray(rgba_img)
    alpha = arr[:, :, 3]
    ys, xs = np.where(alpha > 28)
    if len(xs) == 0:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0)), (0, 0, 1, 1)
    h, w = alpha.shape
    x0, x1 = max(0, int(xs.min()) - 4), min(w, int(xs.max()) + 5)
    y0, y1 = max(0, int(ys.min()) - 4), min(h, int(ys.max()) + 2)
    cropped = rgba_img.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    scale = min((target_w - 12) / max(1, cw), (target_h - 6) / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    px = (target_w - nw) // 2
    py = target_h - nh  # 底部贴齐，发冠自然位于顶端
    canvas.paste(resized, (px, py), resized)
    return canvas, (x0, y0, x1, y1)


def detect_face_roi(bust_rgba):
    """基于肤色暖色像素聚合精确定位脸部五官区域（含精确双眼中心 eyeY），输出归一化矩形与像素矩形"""
    arr = np.asarray(bust_rgba, dtype=np.float32)
    h, w, _ = arr.shape
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    # 限定在人物中上部区域检测真实面部暖肤色（避开顶部金冠与胸甲）
    mask = (
        (a > 120)
        & (r > 105) & (g > 64) & (b > 42)
        & (r > g + 10) & (r > b + 22) & (g > b - 2)
        & ((r - b) < 110)
    )
    mask[:int(h * 0.16), :] = False
    mask[int(h * 0.56):, :] = False
    mask[:, :int(w * 0.24)] = False
    mask[:, int(w * 0.76):] = False
    ys, xs = np.where(mask)
    if len(xs) < 60:
        cx, cy, s, eye_y = w * 0.50, h * 0.34, int(w * 0.36), int(h * 0.31)
    else:
        fx0, fx1 = float(np.percentile(xs, 8)), float(np.percentile(xs, 92))
        fy0, fy1 = float(np.percentile(ys, 8)), float(np.percentile(ys, 92))
        cx = (fx0 + fx1) * 0.5
        cy = (fy0 + fy1) * 0.50
        # 眼睛与眉骨位于肤色脸部高度约 36% 处
        eye_y = int(round(fy0 + (fy1 - fy0) * 0.36))
        side = max(fx1 - fx0, fy1 - fy0) * 1.28
        s = int(round(max(w * 0.30, min(w * 0.46, side))))
    x0 = int(max(0, min(w - s, round(cx - s * 0.5))))
    y0 = int(max(0, min(h - s, round(cy - s * 0.5))))
    return {
        "px": [x0, y0, s, s],
        "eyeCenter": [int(round(cx)), int(eye_y)],
        "norm": [
            round(x0 / w, 4),
            round(y0 / h, 4),
            round(s / w, 4),
            round(s / h, 4),
        ],
        "headSplitYRatio": round(min(0.62, max(0.44, (y0 + s * 1.02) / h)), 4),
    }


def make_feathered_face_patch(bust_rgba, roi_px, out_size=128):
    x0, y0, s, _ = roi_px
    crop = bust_rgba.crop((x0, y0, x0 + s, y0 + s)).resize((out_size, out_size), Image.Resampling.LANCZOS)
    arr = np.array(crop, dtype=np.uint8, copy=True)
    # 椭圆径向软羽化，令微表情贴片无缝融合在母版脸部上零硬矩形边
    yy, xx = np.mgrid[0:out_size, 0:out_size].astype(np.float32)
    nx = (xx - (out_size - 1) * 0.5) / (out_size * 0.46)
    ny = (yy - (out_size - 1) * 0.5) / (out_size * 0.48)
    dist = np.sqrt(nx * nx + ny * ny)
    feather = np.clip((1.0 - dist) / 0.24, 0.0, 1.0)
    arr[:, :, 3] = np.round(arr[:, :, 3].astype(np.float32) * feather).astype(np.uint8)
    return Image.fromarray(arr, mode="RGBA")


def align_and_extract_patch(base_bust, var_bust, base_roi_px, out_size=128):
    """先基于各自面部中心粗对齐，再在 ±14px 内做亮度相关微配准，确保眼眉鼻梁零抖动零重影"""
    x0, y0, s, _ = base_roi_px
    var_roi = detect_face_roi(var_bust)
    vx0, vy0, vs, _ = var_roi["px"]
    # 中心粗偏置（补偿微侧脸/拉弓姿态头位微偏）
    init_dx = int(round((vx0 + vs * 0.5) - (x0 + s * 0.5)))
    init_dy = int(round((vy0 + vs * 0.5) - (y0 + s * 0.5)))
    base_arr = np.asarray(base_bust.crop((x0, y0, x0 + s, y0 + s)).convert("L"), dtype=np.float32)
    var_full = np.asarray(var_bust.convert("L"), dtype=np.float32)
    h, w = var_full.shape
    best_dx, best_dy, best_err = init_dx, init_dy, 1e18
    sy0, sy1 = int(s * 0.14), int(s * 0.74)
    sx0, sx1 = int(s * 0.16), int(s * 0.84)
    tpl = base_arr[sy0:sy1, sx0:sx1]
    for dy in range(init_dy - 12, init_dy + 13, 2):
        for dx in range(init_dx - 12, init_dx + 13, 2):
            nx0, ny0 = x0 + dx, y0 + dy
            if nx0 < 0 or ny0 < 0 or nx0 + s > w or ny0 + s > h:
                continue
            cand = var_full[ny0 + sy0:ny0 + sy1, nx0 + sx0:nx0 + sx1]
            err = float(np.mean(np.abs(cand - tpl)))
            if err < best_err:
                best_err = err
                best_dx, best_dy = dx, dy
    aligned_roi = [
        max(0, min(w - s, x0 + best_dx)),
        max(0, min(h - s, y0 + best_dy)),
        s,
        s,
    ]
    return make_feathered_face_patch(var_bust, aligned_roi, out_size=out_size), [best_dx, best_dy]


def build_eye_cutin_banner(focus_cell_rgb, out_w=360, out_h=112):
    """直接从高分辨率 state_focus 原格检测真实双眼与眉骨鼻梁位置裁切 360x112 眼神特写横幅"""
    rgba = cutout_dark_bg_rgba(focus_cell_rgb)
    roi = detect_face_roi(rgba)
    ecx, ecy = roi["eyeCenter"]
    _, _, s, _ = roi["px"]
    fw, fh = focus_cell_rgb.size
    crop_w = int(round(max(s * 1.65, fw * 0.56)))
    crop_w = min(fw, crop_w)
    crop_h = max(48, int(round(crop_w * (out_h / out_w))))
    cx0 = int(max(0, min(fw - crop_w, round(ecx - crop_w * 0.5))))
    cy0 = int(max(0, min(fh - crop_h, round(ecy - crop_h * 0.48))))
    rgb = focus_cell_rgb.crop((cx0, cy0, cx0 + crop_w, cy0 + crop_h))
    resized = rgb.resize((out_w, out_h), Image.Resampling.LANCZOS)
    resized = ImageEnhance.Brightness(resized).enhance(1.16)
    resized = ImageEnhance.Contrast(resized).enhance(1.14)
    resized = ImageEnhance.Sharpness(resized).enhance(1.18)
    return resized


def save_webp_under(img, path, max_bytes, qualities=(86, 82, 78, 74, 70, 66, 62, 58, 54, 50)):
    for q in qualities:
        img.save(path, format="WEBP", quality=q, method=6, alpha_quality=max(70, q))
        sz = os.path.getsize(path)
        if sz <= max_bytes:
            return q, sz
    raise RuntimeError(f"{os.path.basename(path)} exceeded {max_bytes} B ({os.path.getsize(path)} B)")


def process_all_portraits():
    os.makedirs(OUT_DIR, exist_ok=True)
    meta = {}

    # 清除旧版局部矩形贴片资产（彻底消除人中黑线与锁骨横切缝根源）
    for legacy_name in ("hero_qin_patches_4x1.webp", "guide_shen_patches_3x1.webp"):
        legacy_path = os.path.join(OUT_DIR, legacy_name)
        if os.path.exists(legacy_path):
            os.remove(legacy_path)

    # 1. 主角秦烈 2x2 -> 严格内缩 12px 剔除拼图边缘线 -> 整图状态切分 (idle / focus / grit) + eye cut-in
    hero_src = os.path.join(RAW_DIR, "hero_qin_4states_raw.png")
    hero_im = Image.open(hero_src).convert("RGB")
    hw, hh = hero_im.size
    mx, my = hw // 2, hh // 2
    pad = 12
    hero_cells = {
        "idle": hero_im.crop((pad, pad, mx - pad, my - pad)),
        "focus": hero_im.crop((pad, my + pad, mx - pad, hh - pad)),
        "grit": hero_im.crop((mx + pad, my + pad, hw - pad, hh - pad)),
    }
    hero_out_specs = [
        ("idle", "hero_qin_master.webp", 19 * 1024),
        ("focus", "hero_qin_focus.webp", 19 * 1024),
        ("grit", "hero_qin_grit.webp", 19 * 1024),
    ]
    hero_bytes = {}
    hero_kb = {}
    for st_key, fname, budget in hero_out_specs:
        bust, _ = normalize_portrait_bust(cutout_dark_bg_rgba(hero_cells[st_key]), 256, 290)
        out_path = os.path.join(OUT_DIR, fname)
        _, sz = save_webp_under(bust, out_path, budget)
        hero_bytes[st_key] = sz
        hero_kb[st_key] = round(sz / 1024, 2)

    cutin_img = build_eye_cutin_banner(hero_cells["focus"], 360, 112)
    cutin_path = os.path.join(OUT_DIR, "hero_cutin_eyes.webp")
    _, csz = save_webp_under(cutin_img, cutin_path, 12 * 1024)
    hero_bytes["cutinEyes"] = csz
    hero_kb["cutinEyes"] = round(csz / 1024, 2)

    meta["hero_qin"] = {
        "states": {
            "idle": "pkg_loot/images/portraits/hero_qin_master.webp",
            "focus": "pkg_loot/images/portraits/hero_qin_focus.webp",
            "grit": "pkg_loot/images/portraits/hero_qin_grit.webp",
        },
        "cutinEyes": "pkg_loot/images/portraits/hero_cutin_eyes.webp",
        "mode": "full_bust_switch",
        "bytes": hero_bytes,
        "kb": hero_kb,
    }

    # 2. 司巫沈清茗 1x3 -> 整图状态切分 (idle 温润展颜态 / solemn 凝重关切态)
    shen_src = os.path.join(RAW_DIR, "guide_shen_3states_raw.png")
    shen_im = Image.open(shen_src).convert("RGB")
    sxs, sys_v = find_grid_valleys(np.asarray(shen_im, dtype=np.float32), 1, 3)
    shen_pad = 6
    shen_cells = {
        "idle": shen_im.crop((sxs[0] + shen_pad, sys_v[0] + shen_pad, sxs[1] - shen_pad, sys_v[1] - shen_pad)),
        "solemn": shen_im.crop((sxs[2] + shen_pad, sys_v[0] + shen_pad, sxs[3] - shen_pad, sys_v[1] - shen_pad)),
    }
    shen_out_specs = [
        ("idle", "guide_shen_master.webp", 20 * 1024),
        ("solemn", "guide_shen_solemn.webp", 20 * 1024),
    ]
    shen_bytes = {}
    shen_kb = {}
    for st_key, fname, budget in shen_out_specs:
        bust, _ = normalize_portrait_bust(cutout_dark_bg_rgba(shen_cells[st_key]), 256, 290)
        out_path = os.path.join(OUT_DIR, fname)
        _, sz = save_webp_under(bust, out_path, budget)
        shen_bytes[st_key] = sz
        shen_kb[st_key] = round(sz / 1024, 2)

    meta["guide_shen"] = {
        "states": {
            "idle": "pkg_loot/images/portraits/guide_shen_master.webp",
            "solemn": "pkg_loot/images/portraits/guide_shen_solemn.webp",
        },
        "mode": "full_bust_switch",
        "bytes": shen_bytes,
        "kb": shen_kb,
    }

    total_bytes = sum(hero_bytes.values()) + sum(shen_bytes.values())
    meta["totalBytes"] = total_bytes
    meta["totalKB"] = round(total_bytes / 1024, 2)
    with open(MANIFEST_OUT, "w", encoding="utf-8", newline="\n") as mf:
        json.dump(meta, mf, ensure_ascii=False, indent=2)
    return meta


def main():
    parser = argparse.ArgumentParser(description="Generate and build Hearthstone portrait masters + face patches")
    parser.add_argument("--skip-gen", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--only", default="")
    parser.add_argument("--model", default="agnes-image-2.5-flash")
    parser.add_argument("--proxy", default=DEFAULT_PROXY)
    args = parser.parse_args()

    gen_res = []
    if not args.skip_gen:
        gen_res = generate_raw_masters(model=args.model, proxy=args.proxy, force=args.force, only=args.only)
    meta = process_all_portraits()
    print(json.dumps({"generated": gen_res, "portraits": meta}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
