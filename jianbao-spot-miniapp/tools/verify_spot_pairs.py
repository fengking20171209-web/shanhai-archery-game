#!/usr/bin/env python3
"""Offline Pixel-Diff & Connected-Component QA Gate for 《鉴宝找茬》 (GDD §6.2).
Strictly excluded from WeChat mini-game package via project.config.json packOptions.ignore.

Checks per (L, R) 768x1152 WebP pair:
1. Connected diff regions (after filtering <16px WebP macroblock compression noise) MUST strictly == 5.
2. Each region minimum enclosing circle diameter in [6%, 14%] of image width (768px).
3. Pairwise center distance >= 14% of image width.
4. Small-screen readability check at 180x270 (375px half-screen width): local mean RGB/gradient delta above threshold.
5. Single WebP <= 85 KB and 12-image total <= 1.0 MB.

GDD §6 outside-hotspot zero-diff assertion (fix/appraisal-spot-difference-gdd6):
Adds verify_outside_hotspot_zero_diff(), a separate hard gate that requires L and R to be
pixel-identical everywhere except inside the calibrated hotspot circles from
col_porc_01.json. This has no size/threshold tolerance (diff_thresh=0, no blob-size filter) --
it exists specifically to catch whole-frame drift from a lossy re-encode, which the
connected-component gate above (by design) tolerates as "compression noise" below
diff_thresh/min_area_px.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
import cv2
import numpy as np


def hotspot_union_mask(h: int, w: int, diffs: list, margin: float = 1.0) -> np.ndarray:
    """Build a boolean mask of every calibrated hotspot circle (union over all diffs).

    ``margin`` scales each hotspot's nominal ``r`` (as stored in col_porc_01.json, already a
    generous calibration radius) so legitimate anti-aliased edge pixels right at a hotspot's
    boundary are not mistaken for an out-of-hotspot violation. margin=1.0 uses the nominal
    radius as-is; it is intentionally NOT inflated further, since GDD §6 draws the line at the
    hotspot boundary, not somewhere outside it.
    """
    mask = np.zeros((h, w), dtype=bool)
    yy, xx = np.mgrid[0:h, 0:w]
    for d in diffs:
        cx_px = d["cx"] * w
        cy_px = d["cy"] * h
        rad_px = d["r"] * w * margin
        mask |= (xx - cx_px) ** 2 + (yy - cy_px) ** 2 <= rad_px ** 2
    return mask


def verify_outside_hotspot_zero_diff(
    left_path: Path,
    right_path: Path,
    diffs: list,
    margin: float = 1.0,
) -> dict:
    """GDD §6 assertion: outside every calibrated hotspot, L and R MUST be pixel-identical.

    This is independent of ``verify_pair``'s connected-component gate (which only looks at
    diff blobs above ``diff_thresh`` and already discards sub-16px specks as "compression
    noise"). That tolerance is appropriate for judging whether a hotspot reads as one blob,
    but it is exactly the blind spot that let a lossy WebP re-encode (41.6%-62.2% of pixels
    differing outside hotspots) pass unnoticed. This check uses diff_thresh=0 (ANY difference
    counts) and never filters by blob size, so a single drifted pixel outside every hotspot
    is a hard failure.
    """
    l_bgr = cv2.imread(str(left_path), cv2.IMREAD_COLOR)
    r_bgr = cv2.imread(str(right_path), cv2.IMREAD_COLOR)
    if l_bgr is None or r_bgr is None:
        return {"ok": False, "error": f"无法读取图像: {left_path} 或 {right_path}"}
    if l_bgr.shape != r_bgr.shape:
        return {"ok": False, "error": f"左右图尺寸不一致: L={l_bgr.shape}, R={r_bgr.shape}"}

    h, w = l_bgr.shape[:2]
    inside_hotspot = hotspot_union_mask(h, w, diffs, margin=margin)
    outside_hotspot = ~inside_hotspot

    diff_rgb = cv2.absdiff(l_bgr, r_bgr)
    any_diff = np.max(diff_rgb, axis=2) > 0

    violating = any_diff & outside_hotspot
    violating_count = int(np.count_nonzero(violating))
    outside_total = int(np.count_nonzero(outside_hotspot))
    pct = round(100.0 * violating_count / outside_total, 4) if outside_total else 0.0

    max_violation_delta = 0
    if violating_count:
        max_violation_delta = int(np.max(np.max(diff_rgb, axis=2)[violating]))

    return {
        "ok": violating_count == 0,
        "left": left_path.name,
        "right": right_path.name,
        "outside_hotspot_px": outside_total,
        "outside_hotspot_diff_px": violating_count,
        "outside_hotspot_diff_pct": pct,
        "max_outside_hotspot_delta": max_violation_delta,
    }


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

    # Load calibrated hotspots from col_porc_01.json so the GDD §6 outside-hotspot
    # zero-diff assertion knows exactly which circles are allowed to differ.
    catalog_path = pkg_dir / "col_porc_01.json"
    diffs_by_base_img: dict[str, list] = {}
    if catalog_path.exists():
        catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
        for lv in catalog.get("levels", []):
            diffs_by_base_img[lv["baseImg"]] = lv.get("diffs", [])

    results = []
    hotspot_results = []
    total_bytes = 0
    all_ok = True
    for lp in left_files:
        rp = pkg_dir / lp.name.replace("_L.webp", "_R.webp")
        total_bytes += lp.stat().st_size + (rp.stat().st_size if rp.exists() else 0)
        res = verify_pair(lp, rp)
        results.append(res)
        if not res["ok"]:
            all_ok = False

        base_img_key = lp.stem  # e.g. "porc_01_qinghua_L"
        diffs = diffs_by_base_img.get(base_img_key)
        if diffs is None:
            hres = {"ok": False, "left": lp.name, "right": rp.name,
                    "error": f"col_porc_01.json 中找不到 {base_img_key} 对应关卡的 diffs 热区定义"}
        elif not rp.exists():
            hres = {"ok": False, "left": lp.name, "right": rp.name, "error": f"未找到右图: {rp}"}
        else:
            hres = verify_outside_hotspot_zero_diff(lp, rp, diffs)
        hotspot_results.append(hres)
        if not hres["ok"]:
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
        "outside_hotspot_zero_diff": hotspot_results,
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

    print(f"[GDD §6 热区外零差异断言] 共 {len(hotspot_results)} 对图")
    for hr in hotspot_results:
        status = "PASS" if hr["ok"] else "FAIL"
        if "error" in hr:
            print(f"  - [{status}] {hr['left']} vs {hr['right']}: {hr['error']}")
        else:
            print(
                f"  - [{status}] {hr['left']} vs {hr['right']}: "
                f"热区外差异像素={hr['outside_hotspot_diff_px']}/{hr['outside_hotspot_px']} "
                f"({hr['outside_hotspot_diff_pct']}%), 最大差值={hr['max_outside_hotspot_delta']}"
            )

    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
