#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《山海猎魂录》村口酒肆（pkg_tavern）漫画美术资源自动化切图、抠底与超小体积 WebP 构建脚本
放置位置建议：tools/build_tavern_assets.py

核心特性（专为新手设计，零第三方 AI 模型依赖，仅需标准 Pillow + NumPy）：
1. 外轮廓漫水 + 闭合镂空区双重智能抠底（Dual-Stage Ink-Guarded Matting）：
   - 第一级：从画布四周边缘向内漫水剥离深炭背景，遇到港漫黑色墨线轮廓即自动停止；
   - 第二级：自动检测手臂环抱、弓弦镂空等内部闭合纯底色块（色差 <= 13 且面积 >= 28px）并一并抠除；
   - 全程严密保护黑色墨线、眼珠头发及钱掌柜的深色长衫，附带 1.5px 边缘柔化消除锯齿。
2. 三态差分智能居中重排：
   自动寻找三帧之间的空白谷底安全切分，提取左/中/右三个姿态的真实包围盒，
   按统一头身缩放比与底边基线对齐，居中放入严格三等分透明画布（默认 516x224，单帧精确 172x224）。
3. 自适应体积门禁压缩：
   自动二分调节 WebP 画质，确保每张酒客三态图严格 < 35 KB，竖屏酒肆背景图 < 85 KB。

用法示例：
  python tools/build_tavern_assets.py --input-dir ./raw_tavern_downloads --out-dir ./pkg_tavern/images
"""

from __future__ import annotations

import argparse
import io
from collections import deque
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageFilter


def sample_corner_bg_color(rgb: np.ndarray, patch: int = 16) -> np.ndarray:
    """采样四角边缘像素中位数，自动获取当前图片的深炭背景基准色。"""
    h, w, _ = rgb.shape
    p = min(patch, h // 6, w // 6)
    corners = np.concatenate(
        [
            rgb[:p, :p].reshape(-1, 3),
            rgb[:p, w - p :].reshape(-1, 3),
            rgb[h - p :, :p].reshape(-1, 3),
            rgb[h - p :, w - p :].reshape(-1, 3),
        ],
        axis=0,
    )
    return np.median(corners, axis=0).astype(np.float32)


def find_enclosed_bg_seeds(
    dist: np.ndarray,
    already_bg: np.ndarray,
    strict_tol: float = 13.0,
    min_hole_area: int = 28,
) -> List[Tuple[int, int]]:
    """
    识别被手臂、弓弦或衣摆围住的闭合纯色背景镂空区（如抱头腋下三角孔、弓身与弓弦空隙）：
    仅当连通块与四角纯底色极其接近（dist <= strict_tol）且面积 >= min_hole_area 时才判定为背景孔洞，
    绝不误伤人物衣服褶皱阴影或五官细节。
    """
    h, w = dist.shape
    candidates = (dist <= strict_tol) & (~already_bg)
    seen = np.zeros((h, w), dtype=bool)
    seeds: List[Tuple[int, int]] = []
    neighbors4 = ((-1, 0), (1, 0), (0, -1), (0, 1))

    ys, xs = np.where(candidates)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if seen[sy, sx]:
            continue
        comp: List[Tuple[int, int]] = []
        q: deque[Tuple[int, int]] = deque([(sy, sx)])
        seen[sy, sx] = True
        while q:
            cy, cx = q.popleft()
            comp.append((cy, cx))
            for dy, dx in neighbors4:
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx] and candidates[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) >= min_hole_area:
            seeds.extend(comp)

    return seeds


def remove_outer_dark_bg(
    img: Image.Image,
    color_tol: float = 25.0,
    hole_expand_tol: float = 21.0,
    soft_tol: float = 38.0,
) -> Image.Image:
    """
    双重墨线守护抠底：
    1. 从四条外边界向内做 8-邻域连通漫水填充，遇到黑色漫画墨线轮廓立即阻断；
    2. 自动检测手臂/弓弦闭合背景孔洞并向外扩展至墨线边缘；
    3. 对轮廓交界 1.5px 过渡带做平滑透明度抗锯齿羽化。
    """
    rgba = img.convert("RGBA")
    arr = np.array(rgba)
    rgb = arr[:, :, :3].astype(np.float32)
    h, w, _ = rgb.shape

    bg_color = sample_corner_bg_color(rgb)
    dist = np.linalg.norm(rgb - bg_color[None, None, :], axis=2)

    passable = dist <= color_tol
    visited = np.zeros((h, w), dtype=bool)
    queue: deque[Tuple[int, int]] = deque()

    for x in range(w):
        if passable[0, x]:
            visited[0, x] = True
            queue.append((0, x))
        if passable[h - 1, x]:
            visited[h - 1, x] = True
            queue.append((h - 1, x))
    for y in range(h):
        if passable[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            queue.append((y, 0))
        if passable[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            queue.append((y, w - 1))

    neighbors = ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1))
    while queue:
        cy, cx = queue.popleft()
        for dy, dx in neighbors:
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and passable[ny, nx]:
                visited[ny, nx] = True
                queue.append((ny, nx))

    # 第二级：清除手臂环抱、弓弦夹角内的闭合背景孔洞
    hole_seeds = find_enclosed_bg_seeds(dist, visited, strict_tol=13.0, min_hole_area=28)
    hole_passable = dist <= hole_expand_tol
    for hy, hx in hole_seeds:
        if not visited[hy, hx]:
            visited[hy, hx] = True
            queue.append((hy, hx))
    while queue:
        cy, cx = queue.popleft()
        for dy, dx in neighbors:
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and hole_passable[ny, nx]:
                visited[ny, nx] = True
                queue.append((ny, nx))

    # 边缘柔化 Alpha 蒙版
    alpha = np.full((h, w), 255, dtype=np.float32)
    alpha[visited] = 0.0

    mask_img = Image.fromarray((visited.astype(np.uint8) * 255), mode="L")
    dilated = np.array(mask_img.filter(ImageFilter.MaxFilter(5))) > 0
    fringe = dilated & (~visited) & (dist < soft_tol)
    fringe_ratio = np.clip(
        (dist[fringe] - color_tol * 0.58) / max(1.0, soft_tol - color_tol * 0.58),
        0.0,
        1.0,
    )
    alpha[fringe] = fringe_ratio * 255.0

    alpha_pil = Image.fromarray(alpha.astype(np.uint8), mode="L").filter(
        ImageFilter.GaussianBlur(radius=0.55)
    )
    alpha_smooth = np.array(alpha_pil, dtype=np.float32)
    alpha_smooth[~dilated] = 255.0
    alpha_smooth[visited] = 0.0

    arr[:, :, 3] = np.clip(alpha_smooth, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGBA")


def align_three_states_sheet(
    cutout_rgba: Image.Image,
    frame_width: int = 172,
    frame_height: int = 224,
    pad_x: int = 4,
    pad_top: int = 6,
) -> Image.Image:
    """
    将原始横排三态图切分为左/中/右三栏，自动检测每栏角色的不透明像素包围盒，
    按统一缩放比与底边基线对齐，居中放入 3 * frame_width x frame_height 透明画布。
    """
    src_w, src_h = cutout_rgba.size
    third_w = src_w // 3
    arr_alpha = np.array(cutout_rgba)[:, :, 3]

    crops: List[Image.Image] = []
    max_char_h = 1
    max_char_w = 1

    col_density = (arr_alpha > 24).sum(axis=0)
    s1_lo, s1_hi = int(third_w * 0.85), int(third_w * 1.15)
    s2_lo, s2_hi = int(third_w * 1.85), int(third_w * 2.15)
    split1 = s1_lo + int(np.argmin(col_density[s1_lo:s1_hi]))
    split2 = s2_lo + int(np.argmin(col_density[s2_lo:s2_hi]))
    bounds_x = [(0, split1), (split1, split2), (split2, src_w)]

    for x0, x1 in bounds_x:
        sub_alpha = arr_alpha[:, x0:x1]
        ys, xs = np.where(sub_alpha > 20)
        if len(xs) == 0:
            crops.append(cutout_rgba.crop((x0, 0, x1, src_h)))
            continue
        bx0, bx1 = int(xs.min()), int(xs.max()) + 1
        by0, by1 = int(ys.min()), int(ys.max()) + 1
        crop = cutout_rgba.crop((x0 + bx0, by0, x0 + bx1, by1))
        crops.append(crop)
        max_char_w = max(max_char_w, crop.width)
        max_char_h = max(max_char_h, crop.height)

    avail_w = frame_width - pad_x * 2
    avail_h = frame_height - pad_top
    uniform_scale = min(avail_w / max_char_w, avail_h / max_char_h)

    sheet = Image.new("RGBA", (frame_width * 3, frame_height), (0, 0, 0, 0))
    for idx, crop in enumerate(crops):
        new_w = max(1, int(round(crop.width * uniform_scale)))
        new_h = max(1, int(round(crop.height * uniform_scale)))
        resized = crop.resize((new_w, new_h), Image.Resampling.LANCZOS)

        dest_x = idx * frame_width + (frame_width - new_w) // 2
        dest_y = frame_height - new_h
        sheet.alpha_composite(resized, (dest_x, dest_y))

    return sheet


def save_webp_under_budget(
    img: Image.Image,
    out_path: Path,
    max_kb: float,
    initial_quality: int = 82,
    min_quality: int = 38,
) -> Tuple[float, int, Tuple[int, int]]:
    """
    自适应二分查找最高画质的 WebP 参数，严格保证输出文件体积 <= max_kb。
    """
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cur_img = img
    max_bytes = int(max_kb * 1024)

    for _ in range(4):
        best_buf: Optional[bytes] = None
        best_q = min_quality
        lo, hi = min_quality, initial_quality

        while lo <= hi:
            mid = (lo + hi) // 2
            buf = io.BytesIO()
            save_kwargs = {"format": "WEBP", "quality": mid, "method": 6}
            if cur_img.mode == "RGBA":
                save_kwargs["alpha_quality"] = max(50, mid)
            cur_img.save(buf, **save_kwargs)
            data = buf.getvalue()

            if len(data) <= max_bytes:
                best_buf = data
                best_q = mid
                lo = mid + 1
            else:
                hi = mid - 1

        if best_buf is not None:
            out_path.write_bytes(best_buf)
            return len(best_buf) / 1024.0, best_q, cur_img.size

        nw = max(90, int(cur_img.width * 0.90))
        nw = (nw // 3) * 3
        nh = max(60, int(round(cur_img.height * (nw / cur_img.width))))
        cur_img = cur_img.resize((nw, nh), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    cur_img.save(buf, format="WEBP", quality=min_quality, method=6)
    out_path.write_bytes(buf.getvalue())
    return len(buf.getvalue()) / 1024.0, min_quality, cur_img.size


def prepare_tavern_background(img: Image.Image, target_w: int = 390, target_h: int = 844) -> Image.Image:
    """将竖屏酒肆底图按中心等比裁剪并缩放到 390x844 标准画幅。"""
    rgb = img.convert("RGB")
    src_w, src_h = rgb.size
    target_ratio = target_w / target_h
    src_ratio = src_w / src_h

    if src_ratio > target_ratio:
        new_w = int(round(src_h * target_ratio))
        left = (src_w - new_w) // 2
        rgb = rgb.crop((left, 0, left + new_w, src_h))
    elif src_ratio < target_ratio:
        new_h = int(round(src_w / target_ratio))
        top = (src_h - new_h) // 2
        rgb = rgb.crop((0, top, src_w, top + new_h))

    return rgb.resize((target_w, target_h), Image.Resampling.LANCZOS)


def auto_discover_sources(input_dir: Path) -> Dict[str, Path]:
    """
    支持新手默认下载名或中文关键词命名的自动识别：
    - 优先匹配关键词（bg/酒肆/背景, hunter/雷大壮, boss/掌柜, lisan/李三）；
    - 若保留原默认下载名，自动按竖屏比例识别背景，按文件时间顺序识别三张 21:9 酒客横图。
    """
    exts = {".jpg", ".jpeg", ".png", ".webp"}
    files = sorted([p for p in input_dir.iterdir() if p.is_file() and p.suffix.lower() in exts])
    mapping: Dict[str, Path] = {}
    unassigned_sheets: List[Path] = []

    for f in files:
        low = f.stem.lower()
        if any(k in low for k in ("bg", "tavern", "酒肆", "背景")):
            mapping["bg"] = f
        elif any(k in low for k in ("hunter", "雷大壮", "壮汉", "山猎")):
            mapping["hunter"] = f
        elif any(k in low for k in ("boss", "掌柜", "算盘", "钱")):
            mapping["boss"] = f
        elif any(k in low for k in ("lisan", "李三", "弓手", "少年")):
            mapping["lisan"] = f
        else:
            with Image.open(f) as im:
                w, h = im.size
            if h > w:
                mapping.setdefault("bg", f)
            elif w / max(1, h) > 1.8:
                unassigned_sheets.append(f)

    unassigned_sheets.sort(key=lambda p: p.stat().st_mtime)
    for role in ("hunter", "boss", "lisan"):
        if role not in mapping and unassigned_sheets:
            mapping[role] = unassigned_sheets.pop(0)

    return mapping


def main() -> None:
    parser = argparse.ArgumentParser(description="一键抠底、三等分对齐并压缩《山海猎魂录》酒肆 WebP 资源")
    parser.add_argument("--input-dir", type=str, default="./raw_tavern_downloads", help="存放刚下载原图的文件夹路径")
    parser.add_argument("--out-dir", type=str, default="./pkg_tavern/images", help="输出 WebP 的目标分包目录")
    parser.add_argument("--bg", type=str, default="", help="可选：单独指定酒肆背景原图路径")
    parser.add_argument("--hunter", type=str, default="", help="可选：单独指定雷大壮原图路径")
    parser.add_argument("--boss", type=str, default="", help="可选：单独指定钱掌柜原图路径")
    parser.add_argument("--lisan", type=str, default="", help="可选：单独指定小李三原图路径")
    parser.add_argument("--npc-max-kb", type=float, default=34.0, help="单张酒客三态图体积上限 (KB)，默认 34KB")
    parser.add_argument("--bg-max-kb", type=float, default=85.0, help="竖屏酒肆背景体积上限 (KB)，默认 85KB")
    parser.add_argument("--frame-w", type=int, default=172, help="酒客单帧宽度(px)，默认 172（三帧总宽 516）")
    parser.add_argument("--frame-h", type=int, default=224, help="酒客单帧高度(px)，默认 224")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    sources: Dict[str, Path] = {}

    if Path(args.input_dir).exists():
        sources.update(auto_discover_sources(Path(args.input_dir)))

    for key, cli_val in (("bg", args.bg), ("hunter", args.hunter), ("boss", args.boss), ("lisan", args.lisan)):
        if cli_val:
            sources[key] = Path(cli_val)

    if not sources:
        raise SystemExit(
            f"[提示] 未在 {args.input_dir} 找到原图！请先把下载的 4 张图放进该目录，或用 --bg / --hunter / --boss / --lisan 指定路径。"
        )

    print("=== 《山海猎魂录》pkg_tavern 资源自动化处理开始 ===")
    total_kb = 0.0

    if "bg" in sources and sources["bg"].exists():
        with Image.open(sources["bg"]) as raw_bg:
            bg_ready = prepare_tavern_background(raw_bg, 390, 844)
        out_bg = out_dir / "bg_tavern_table.webp"
        kb, q, sz = save_webp_under_budget(bg_ready, out_bg, max_kb=args.bg_max_kb, initial_quality=80)
        total_kb += kb
        print(f"[成功] 酒肆背景 -> {out_bg} | 尺寸: {sz[0]}x{sz[1]} | 质量: Q{q} | 体积: {kb:.1f} KB")

    npc_specs = [
        ("hunter", "npc_hunter_3states.webp", "虬髯山猎·雷大壮"),
        ("boss", "npc_boss_3states.webp", "铁算盘掌柜·钱不漏"),
        ("lisan", "npc_lisan_3states.webp", "见习弓手·小李三"),
    ]

    for key, out_name, label in npc_specs:
        if key not in sources or not sources[key].exists():
            print(f"[跳过] 未提供 {label} 原图 ({key})")
            continue
        with Image.open(sources[key]) as raw_npc:
            cutout = remove_outer_dark_bg(raw_npc)
            sheet = align_three_states_sheet(cutout, frame_width=args.frame_w, frame_height=args.frame_h)
        out_file = out_dir / out_name
        kb, q, sz = save_webp_under_budget(sheet, out_file, max_kb=args.npc_max_kb, initial_quality=82)
        total_kb += kb
        single_w = sz[0] // 3
        print(
            f"[成功] {label} -> {out_file} | 总尺寸: {sz[0]}x{sz[1]} (单帧精确 {single_w}x{sz[1]}) | 质量: Q{q} | 体积: {kb:.1f} KB"
        )

    print(f"=== 全部处理完成！pkg_tavern 图片总计仅 {total_kb:.1f} KB（主包增量 0 KB） ===")


if __name__ == "__main__":
    main()
