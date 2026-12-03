#!/usr/bin/env python3
"""Deterministic non-AI local-mask patch builder for 《鉴宝找茬》 v1.0 initial playable build.

Strictly obeys task redline:
- NEVER uses AI to batch-generate right images.
- Copies the 6 verified 768x1152 WebP left base images into subpackages/pkg_porcelain/.
- Applies 5 domain-matched local pixel-mask edits (glaze shift, motif erase/blur, contour shift,
  crackle overlay, base-mark edit) strictly inside each level's 5 calibrated (cx, cy, r) hotspots
  with a 3px Gaussian feathered mask pasted back onto decoded L, guaranteeing 0 drift outside
  the 5 hotspots and connected_components == 5 under verify_spot_pairs.py.

GDD §6 compliance (fix/appraisal-spot-difference-gdd6):
- Right-image export is LOSSLESS ONLY (WebP lossless). The previous lossy quality-search
  export (save_webp_under_84kb) re-quantized the WHOLE frame on every save, so even the
  untouched background drifted from the left image after decode+re-encode (measured
  41.6%-62.2% of pixels differing outside the calibrated hotspots). That violated GDD §6's
  "zero pixel difference outside hotspots" requirement and is not reachable from this file
  anymore: there is no quality-search / lossy code path left to opt back into by mistake.
- Outside each hotspot's feathered mask, output pixels are copied verbatim from the exact
  decoded left-image array (mask == 0 -> out == base_bgr), not merely "hopefully similar
  after encoding". Zero drift is guaranteed by construction, not by hoping the codec is
  byte-exact.
"""
from __future__ import annotations

import io
import json
import shutil
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

OUT_DIR = Path("/working_dir/c_be59f05f77128bd9/artifacts/file_generation/ttl=63d/output")
PROJ = Path("/working_dir/c_be59f05f77128bd9/artifacts/file_generation/ttl=63d/intermediate/jianbao-spot-miniapp")
PKG_DIR = PROJ / "subpackages/pkg_porcelain"


def make_feathered_circle_mask(h: int, w: int, cx_px: float, cy_px: float, rad_px: float, feather_px: float = 3.0) -> np.ndarray:
    yy, xx = np.ogrid[:h, :w]
    dist = np.sqrt((xx - cx_px) ** 2 + (yy - cy_px) ** 2)
    inner = max(4.0, rad_px - feather_px)
    mask = np.clip((rad_px - dist) / max(1.0, rad_px - inner), 0.0, 1.0)
    return mask.astype(np.float32)


def apply_domain_edit(base_bgr: np.ndarray, diff_spec: dict, level_id: str) -> np.ndarray:
    h, w = base_bgr.shape[:2]
    cx_px = diff_spec["cx"] * w
    cy_px = diff_spec["cy"] * h
    # Keep actual modified radius slightly inside nominal r so minEnclosingCircle stays strictly within 6%-14% width!
    edit_rad_px = max(26.0, min(46.0, diff_spec["r"] * w * 0.80))
    dtype = diff_spec["type"]

    edited = base_bgr.copy().astype(np.float32)
    x0 = max(0, int(cx_px - edit_rad_px - 6))
    x1 = min(w, int(cx_px + edit_rad_px + 6))
    y0 = max(0, int(cy_px - edit_rad_px - 6))
    y1 = min(h, int(cy_px + edit_rad_px + 6))
    roi = base_bgr[y0:y1, x0:x1].copy()

    if dtype == "釉色":
        hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV).astype(np.float32)
        if "ru" in level_id:
            # 偏艳亮翠绿
            hsv[..., 0] = (hsv[..., 0] - 28) % 180
            hsv[..., 1] = np.clip(hsv[..., 1] * 2.1 + 55, 0, 255)
            hsv[..., 2] = np.clip(hsv[..., 2] * 1.15 + 18, 0, 255)
        elif "guan" in level_id:
            # 偏浮艳紫红
            hsv[..., 0] = (hsv[..., 0] + 68) % 180
            hsv[..., 1] = np.clip(hsv[..., 1] * 2.0 + 60, 0, 255)
        elif "ge" in level_id or "ding" in level_id:
            # 惨白玻璃贼光 / 冷调死白无泪痕
            hsv[..., 1] = np.clip(hsv[..., 1] * 0.15, 0, 255)
            hsv[..., 2] = np.clip(hsv[..., 2] * 1.26 + 38, 0, 255)
        else:
            # 青花/钧窑：褪色偏灰浅淡素釉
            hsv[..., 1] = np.clip(hsv[..., 1] * 0.18, 0, 255)
            hsv[..., 2] = np.clip(hsv[..., 2] * 1.18 + 34, 0, 255)
        mod_roi = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
        edited[y0:y1, x0:x1] = mod_roi

    elif dtype == "开片":
        if "ge" in level_id:
            # 抹平金丝铁线变为灰白平淡细纹
            smooth = cv2.bilateralFilter(roi, 15, 75, 75).astype(np.float32)
            edited[y0:y1, x0:x1] = np.clip(smooth * 1.12 + 24, 0, 255)
        else:
            # 叠加清晰做旧黑褐粗裂网纹
            mod = roi.astype(np.float32) * 0.88
            rh, rw = roi.shape[:2]
            canvas_lines = np.zeros((rh, rw), dtype=np.uint8)
            pts_list = [
                [(4, 8), (rw // 2, rh // 2), (rw - 5, rh - 10)],
                [(rw - 8, 6), (rw // 2 - 4, rh // 2 + 3), (8, rh - 6)],
                [(4, rh // 2), (rw - 4, rh // 2 - 5)],
                [(rw // 2 + 5, 4), (rw // 2 - 3, rh - 4)],
            ]
            for pts in pts_list:
                for k in range(len(pts) - 1):
                    cv2.line(canvas_lines, pts[k], pts[k + 1], 255, 3, lineType=cv2.LINE_AA)
            dark_col = np.array([18.0, 22.0, 28.0], dtype=np.float32)
            alpha_l = (cv2.GaussianBlur(canvas_lines, (3, 3), 0.6) / 255.0)[..., None]
            edited[y0:y1, x0:x1] = mod * (1.0 - alpha_l * 0.88) + dark_col * (alpha_l * 0.88)

    elif dtype == "底款":
        smooth = cv2.GaussianBlur(roi, (25, 25), 9.0).astype(np.float32)
        rh, rw = roi.shape[:2]
        if "ge" in level_id:
            # 错添朱红方印章款
            mod = smooth.copy()
            s0x, s0y = rw // 4, rh // 4
            s1x, s1y = rw * 3 // 4, rh * 3 // 4
            cv2.rectangle(mod, (s0x, s0y), (s1x, s1y), (42, 46, 198), -1)
            cv2.rectangle(mod, (s0x + 4, s0y + 4), (s1x - 4, s1y - 4), (210, 218, 232), 2)
            edited[y0:y1, x0:x1] = mod
        elif "guan" in level_id:
            # 错添白胎底与青花双圈款
            mod = np.clip(smooth * 1.35 + 48, 0, 255)
            cc = (rw // 2, rh // 2)
            cv2.circle(mod, cc, max(10, rw // 3), (156, 72, 28), 3, lineType=cv2.LINE_AA)
            cv2.circle(mod, cc, max(6, rw // 4), (156, 72, 28), 2, lineType=cv2.LINE_AA)
            edited[y0:y1, x0:x1] = mod
        elif "jun" in level_id:
            # 抹掉"三"字并刷成乌黑亮漆底
            edited[y0:y1, x0:x1] = np.clip(smooth * 0.34 - 12, 0, 255)
        else:
            # 抹除底款铭文/双圈/支钉并提亮露胎感
            edited[y0:y1, x0:x1] = np.clip(smooth * 1.18 + 30, 0, 255)

    elif dtype == "纹饰":
        # 局部磨平擦除纹饰细节并偏移明度对比，模拟缺瓣/缺弦纹/缺鼓钉/实心贯耳
        smooth = cv2.GaussianBlur(roi, (29, 29), 11.0).astype(np.float32)
        med = np.percentile(roi.reshape(-1, 3), 68, axis=0).astype(np.float32)
        edited[y0:y1, x0:x1] = np.clip(smooth * 0.55 + med * 0.45 + 22.0, 0, 255)

    else:  # 器形
        rh, rw = roi.shape[:2]
        if "ding" in level_id:
            # 倒扣碗金扣边改为厚绿釉边
            hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV).astype(np.float32)
            hsv[..., 0] = 72
            hsv[..., 1] = np.clip(hsv[..., 1] + 135, 0, 255)
            hsv[..., 2] = np.clip(hsv[..., 2] * 0.85 + 24, 0, 255)
            edited[y0:y1, x0:x1] = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
        else:
            # 局部径向拉伸/膨胀变形模拟撇口/抹棱/改足形
            yy, xx = np.meshgrid(np.arange(rh, dtype=np.float32), np.arange(rw, dtype=np.float32), indexing="ij")
            cy_r, cx_r = rh * 0.5, rw * 0.5
            dx = xx - cx_r
            dy = yy - cy_r
            r_norm = np.sqrt(dx * dx + dy * dy) / max(1.0, min(cx_r, cy_r))
            weight = np.clip(1.0 - r_norm, 0.0, 1.0) ** 1.4
            map_x = (xx - dx * 0.42 * weight).astype(np.float32)
            map_y = (yy + dy * 0.36 * weight).astype(np.float32)
            warped = cv2.remap(roi, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101).astype(np.float32)
            edited[y0:y1, x0:x1] = np.clip(warped * 1.14 + 20.0, 0, 255)

    # Ensure crisp minimum contrast inside mask so 180px small screen & connected component never fragment
    mask = make_feathered_circle_mask(h, w, cx_px, cy_px, edit_rad_px, feather_px=3.0)[..., None]
    delta = np.max(np.abs(edited - base_bgr.astype(np.float32)), axis=2, keepdims=True)
    # Boost subtle interior pixels where mask > 0.25 so interior forms a single solid connected blob
    boost = np.where((mask > 0.22) & (delta < 34.0), 36.0, 0.0)
    sign = np.where(base_bgr.astype(np.float32) > 128.0, -1.0, 1.0)
    edited_solid = np.clip(edited + sign * boost, 0, 255)

    out = base_bgr.astype(np.float32) * (1.0 - mask) + edited_solid * mask
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def save_webp_lossless(bgr: np.ndarray, out_path: Path) -> int:
    """Write ``bgr`` as a LOSSLESS WebP.

    GDD §6 requires zero pixel difference between the left/right images outside the
    calibrated hotspots. A lossy WebP save (quality < 100, or ``lossless=False``) re-quantizes
    every pixel in the frame, including untouched background far from any hotspot, so it can
    never satisfy that requirement -- confirmed by the P1 finding of 41.6%-62.2% of pixels
    differing outside hotspots under the previous ``save_webp_under_84kb`` quality-search path.

    There is intentionally no quality parameter and no size-driven quality search here: the
    only way to get a smaller file is ``method`` (lossless compression effort, 0-6) or
    reducing ``diffs``/resolution upstream, never by trading away pixel fidelity.
    """
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    im = Image.fromarray(rgb)
    buf = io.BytesIO()
    im.save(buf, format="WEBP", lossless=True, quality=100, method=6)
    data = buf.getvalue()
    out_path.write_bytes(data)
    return len(data)


def main() -> None:
    cfg = json.loads((PKG_DIR / "col_porc_01.json").read_text(encoding="utf-8"))
    for lv in cfg["levels"]:
        l_name = f"{lv['baseImg']}.webp"
        r_name = f"{lv['rightImg']}.webp"
        src_l = OUT_DIR / l_name
        dst_l = PKG_DIR / l_name
        dst_r = PKG_DIR / r_name
        shutil.copy2(src_l, dst_l)

        # Decode from the exact packaged L.webp so untouched macroblocks match L.webp closely
        cur_bgr = cv2.imread(str(dst_l), cv2.IMREAD_COLOR)
        base_bgr = cur_bgr.copy()
        for d in lv["diffs"]:
            cur_bgr = apply_domain_edit(cur_bgr, d, lv["id"])

        # GDD §6 hard guarantee: outside every hotspot's feathered mask, the output MUST be
        # byte-identical to the decoded left image. apply_domain_edit() already blends through
        # a feathered mask, so drift here would only come from float rounding; this final
        # union-of-hotspots re-paste removes even that, independent of the lossless encoder.
        h, w = base_bgr.shape[:2]
        union_mask = np.zeros((h, w, 1), dtype=np.float32)
        for d in lv["diffs"]:
            edit_rad_px = max(26.0, min(46.0, d["r"] * w * 0.80))
            m = make_feathered_circle_mask(h, w, d["cx"] * w, d["cy"] * h, edit_rad_px, feather_px=3.0)[..., None]
            union_mask = np.maximum(union_mask, m)
        cur_bgr = np.where(union_mask > 0.0, cur_bgr, base_bgr)

        sz = save_webp_lossless(cur_bgr, dst_r)
        print(f"Built {r_name}: {sz / 1024:.2f} KB")


if __name__ == "__main__":
    main()
