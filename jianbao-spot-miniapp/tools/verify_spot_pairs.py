#!/usr/bin/env python3
"""Offline Pixel-Diff & Connected-Component QA Gate for 《鉴宝找茬》 (GDD §6.2).
Strictly excluded from WeChat mini-game package via project.config.json packOptions.ignore.

Checks per (L, R) 768x1152 WebP pair:
1. Connected diff regions (after filtering <16px WebP macroblock compression noise) MUST strictly == 5.
2. Each region minimum enclosing circle diameter in [6%, 14%] of image width (768px).
3. Pairwise center distance >= 14% of image width.
4. Small-screen readability check at 180x270 (375px half-screen width): local mean RGB/gradient delta above threshold.
5. Single WebP <= 85 KB and 12-image total <= 1.0 MB.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
import cv2
import numpy as np


def verify_pair(
    left_path: Path,
    right_path: Path,
    diff_thresh: int = 22,
    min_area_px: int = 16,
    close_kernel_px: int = 19,
) -> dict:
    l_bgr = cv2.imread(str(left_path), cv2.IMREAD_COLOR)
    r_bgr = cv2.imread(str(right_path), cv2.IMREAD_COLOR)
    if l_bgr is None or r_bgr is None:
        return {"ok": False, "error": f"无法读取图像: {left_path} 或 {right_path}"}

    if l_bgr.shape != (1152, 768, 3) or r_bgr.shape != (1152, 768, 3):
        return {"ok": False, "error": f"尺寸不符合 768x1152: L={l_bgr.shape}, R={r_bgr.shape}"}

    h, w = l_bgr.shape[:2]
    diff_rgb = cv2.absdiff(l_bgr, r_bgr)
    max_ch = np.max(diff_rgb, axis=2)

    # First filter isolated <16px lossy WebP compression specks, then close interior gaps within each hotspot
    raw_mask = (max_ch >= diff_thresh).astype(np.uint8) * 255
    num_raw, labels_raw, stats_raw, _ = cv2.connectedComponentsWithStats(raw_mask, connectivity=8)
    clean_mask = np.zeros_like(raw_mask)
    for idx in range(1, num_raw):
        if stats_raw[idx, cv2.CC_STAT_AREA] >= min_area_px:
            clean_mask[labels_raw == idx] = 255

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_kernel_px, close_kernel_px))
    closed = cv2.morphologyEx(clean_mask, cv2.MORPH_CLOSE, kernel)
    num_cc, labels, stats, centroids = cv2.connectedComponentsWithStats(closed, connectivity=8)

    regions = []
    for idx in range(1, num_cc):
        area = int(stats[idx, cv2.CC_STAT_AREA])
        if area < min_area_px:
            continue
        pts = np.column_stack(np.where(labels == idx))[:, ::-1].astype(np.float32)
        (cx_px, cy_px), radius_px = cv2.minEnclosingCircle(pts)
        diam_pct = (radius_px * 2.0) / w * 100.0
        regions.append({
            "cx": round(float(cx_px) / w, 4),
            "cy": round(float(cy_px) / h, 4),
            "r": round(float(radius_px) / w, 4),
            "diam_pct": round(float(diam_pct), 2),
            "area_px": area,
        })

    # Small-screen 180x270 readability probe
    l_small = cv2.resize(l_bgr, (180, 270), interpolation=cv2.INTER_AREA)
    r_small = cv2.resize(r_bgr, (180, 270), interpolation=cv2.INTER_AREA)
    small_diff = np.max(cv2.absdiff(l_small, r_small), axis=2)
    for reg in regions:
        sx = int(round(reg["cx"] * 180))
        sy = int(round(reg["cy"] * 270))
        sr = max(4, int(round(reg["r"] * 180)))
        patch = small_diff[max(0, sy - sr) : min(270, sy + sr + 1), max(0, sx - sr) : min(180, sx + sr + 1)]
        reg["small_screen_peak_diff"] = round(float(np.percentile(patch, 92)) if patch.size else 0.0, 2)

    errors = []
    if len(regions) != 5:
        errors.append(f"连通块数量={len(regions)}（红线要求严格==5）")

    for i, r1 in enumerate(regions):
        if not (6.0 <= r1["diam_pct"] <= 14.0):
            errors.append(f"区域#{i+1} 外接圆直径占比 {r1['diam_pct']}% 超出 [6%, 14%]")
        if r1["small_screen_peak_diff"] < 14.0:
            errors.append(f"区域#{i+1} 180x270 小屏峰值色差 {r1['small_screen_peak_diff']} 过低，真机肉眼难辨")
        for j in range(i + 1, len(regions)):
            r2 = regions[j]
            dist_pct = math.hypot(r1["cx"] - r2["cx"], (r1["cy"] - r2["cy"]) * (h / w)) * 100.0
            if dist_pct < 14.0:
                errors.append(f"区域#{i+1}与#{j+1} 中心间距 {dist_pct:.2f}% < 14%")

    l_kb = left_path.stat().st_size / 1024.0
    r_kb = right_path.stat().st_size / 1024.0
    if l_kb > 85.0:
        errors.append(f"左图体积 {l_kb:.1f} KB > 85 KB")
    if r_kb > 85.0:
        errors.append(f"右图体积 {r_kb:.1f} KB > 85 KB")

    return {
        "ok": len(errors) == 0,
        "left": left_path.name,
        "right": right_path.name,
        "left_kb": round(l_kb, 2),
        "right_kb": round(r_kb, 2),
        "component_count": len(regions),
        "regions": regions,
        "errors": errors,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="《鉴宝找茬》双图像素差分与5连通块硬门禁质检脚本")
    ap.add_argument("pkg_dir", type=Path, help="subpackages/pkg_porcelain 目录路径")
    ap.add_argument("--export-json", type=Path, help="导出差分热区报告 JSON 路径")
    args = ap.parse_args()

    pkg_dir = args.pkg_dir.resolve()
    left_files = sorted(pkg_dir.glob("porc_*_L.webp"))
    if not left_files:
        print(f"[ERROR] 未找到正本左图: {pkg_dir}", file=sys.stderr)
        return 2

    results = []
    total_bytes = 0
    all_ok = True
    for lp in left_files:
        rp = pkg_dir / lp.name.replace("_L.webp", "_R.webp")
        total_bytes += lp.stat().st_size + (rp.stat().st_size if rp.exists() else 0)
        res = verify_pair(lp, rp)
        results.append(res)
        if not res["ok"]:
            all_ok = False

    total_mb = total_bytes / (1024.0 * 1024.0)
    if total_mb > 1.0:
        all_ok = False

    summary = {
        "all_ok": all_ok,
        "pair_count": len(results),
        "total_12_webp_kb": round(total_bytes / 1024.0, 2),
        "total_12_webp_mb": round(total_mb, 4),
        "pairs": results,
    }
    if args.export_json:
        args.export_json.parent.mkdir(parents=True, exist_ok=True)
        args.export_json.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"[差分质检] 共 {len(results)} 对图 | 12张合计: {summary['total_12_webp_kb']} KB ({summary['total_12_webp_mb']} MB <= 1.0 MB) | 状态: {'PASS' if all_ok else 'FAIL'}")
    for r in results:
        status = "PASS" if r["ok"] else "FAIL"
        print(f"  - [{status}] {r['left']} vs {r['right']}: 连通块={r.get('component_count')} ({r.get('left_kb')}KB + {r.get('right_kb')}KB)")
        for err in r.get("errors", []):
            print(f"      ! {err}")

    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
