#!/usr/bin/env python3
import os, subprocess, time, json, math
import numpy as np
from PIL import Image

OUT_DIR = os.environ.get("DIABLO_VFX_OUT_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "_staging", "diablo_vfx_kit", "baked_out"))

def hash2d(ix, iy, seed=0):
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 4294967295.0

def tileable_noise(res, freq, seed=0):
    y, x = np.mgrid[0:res, 0:res].astype(np.float32) / res * freq
    x0 = np.floor(x).astype(np.int64) % freq
    y0 = np.floor(y).astype(np.int64) % freq
    x1 = (x0 + 1) % freq
    y1 = (y0 + 1) % freq
    fx = x - np.floor(x)
    fy = y - np.floor(y)
    u = fx * fx * (3.0 - 2.0 * fx)
    v = fy * fy * (3.0 - 2.0 * fy)
    n00 = hash2d(x0, y0, seed)
    n10 = hash2d(x1, y0, seed)
    n01 = hash2d(x0, y1, seed)
    n11 = hash2d(x1, y1, seed)
    return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v

def tileable_fbm(res, base_freq=4, octaves=4, seed=1, ridged=False):
    val = np.zeros((res, res), dtype=np.float32)
    amp, tot, freq = 0.5, 0.0, base_freq
    for i in range(octaves):
        n = tileable_noise(res, freq, seed + i * 31)
        if ridged:
            n = (1.0 - np.abs(n * 2.0 - 1.0)) ** 2
        val += n * amp
        tot += amp
        amp *= 0.5
        freq *= 2
    return val / tot

def scale_by_mids(arr, contrast=1.35, bias=0.05):
    return np.clip((arr - 0.5) * contrast + 0.5 + bias, 0.0, 1.0)

def sample_bilinear(img2d, u, v):
    h, w = img2d.shape
    x = (u % 1.0) * w
    y = (v % 1.0) * h
    x0 = np.floor(x).astype(np.int32) % w
    y0 = np.floor(y).astype(np.int32) % h
    x1 = (x0 + 1) % w
    y1 = (y0 + 1) % h
    fx = x - np.floor(x)
    fy = y - np.floor(y)
    return (img2d[y0, x0] * (1 - fx) * (1 - fy) +
            img2d[y0, x1] * fx * (1 - fy) +
            img2d[y1, x0] * (1 - fx) * fy +
            img2d[y1, x1] * fx * fy)

def clean_zero_alpha(rgba):
    mask = rgba[..., 3] == 0
    rgba[mask, :3] = 0
    return rgba

def run_blendadd_experiment():
    H, W = 256, 256
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    bg_base = 0.34 + 0.16 * tileable_fbm(256, 8, 3, seed=99)
    bg = np.stack([bg_base * 0.96, bg_base * 0.90, bg_base * 0.82], axis=-1)
    noise = scale_by_mids(tileable_fbm(128, 4, 3, seed=7), 1.3, 0.08)

    def make_fire_particle(cx, cy, radius, seed_off):
        dx = (xx - cx) / radius
        dy = (yy - cy) / (radius * 1.35)
        r = np.sqrt(dx * dx + dy * dy)
        mask = np.clip(1.0 - r, 0.0, 1.0) ** 1.35
        u = xx / 128.0 + seed_off * 0.37
        v = yy / 128.0 + seed_off * 0.61
        n1 = sample_bilinear(noise, u * 0.5, v * 0.5)
        n2 = sample_bilinear(noise, u * 1.0 + 0.2, v * 1.0 - 0.3)
        n3 = sample_bilinear(noise, u * 2.0 - 0.1, v * 2.0 + 0.4)
        d3_prod = np.clip(((n1 * n2 * 2.0) * n3 * 2.0), 0.0, 1.4) * mask
        eroded = np.minimum(1.0, np.power(np.maximum(d3_prod, 0.0), 1.35))
        s0_a = np.clip(mask * 0.82 * (0.45 + 0.55 * n1), 0.0, 0.85)
        s0_rgb = np.stack([np.full_like(s0_a, 0.09), np.full_like(s0_a, 0.04), np.full_like(s0_a, 0.03)], axis=-1)
        t = np.clip(eroded * 1.25, 0.0, 1.0)
        s1_a = np.clip(eroded, 0.0, 1.0)
        s1_rgb = np.stack([
            np.clip(t * 2.2, 0.0, 1.0),
            np.clip((t - 0.18) * 1.75, 0.0, 1.0),
            np.clip((t - 0.55) * 2.35, 0.0, 1.0),
        ], axis=-1)
        return s0_rgb, s0_a, s1_rgb, s1_a

    results = {}
    for count in [1, 4, 8, 16]:
        particles = []
        for i in range(count):
            ang = 2 * math.pi * i / max(count, 1)
            dist = 0.0 if count == 1 else 22.0 * (0.35 + 0.65 * (i % 3) / 2.0)
            particles.append(make_fire_particle(128 + math.cos(ang) * dist, 128 + math.sin(ang) * dist, 64.0, i + 1))

        img_gt = bg.copy()
        for s0_rgb, s0_a, s1_rgb, s1_a in particles:
            out_rgb = s0_rgb * s0_a[..., None] + s1_rgb * s1_a[..., None]
            img_gt = out_rgb + img_gt * (1.0 - s0_a[..., None])
        img_gt_clamped = np.clip(img_gt, 0.0, 1.0)

        img_add = bg.copy()
        for s0_rgb, s0_a, s1_rgb, s1_a in particles:
            img_add = img_add + s1_rgb * s1_a[..., None]
        img_add_clamped = np.clip(img_add, 0.0, 1.0)

        img_interleaved = bg.copy()
        for s0_rgb, s0_a, s1_rgb, s1_a in particles:
            img_interleaved = np.clip(s0_rgb * s0_a[..., None] + img_interleaved * (1.0 - s0_a[..., None]), 0.0, 1.0)
            img_interleaved = np.clip(img_interleaved + s1_rgb * s1_a[..., None], 0.0, 1.0)

        img_batched = bg.copy()
        for s0_rgb, s0_a, _, _ in particles:
            img_batched = np.clip(s0_rgb * s0_a[..., None] + img_batched * (1.0 - s0_a[..., None]), 0.0, 1.0)
        for _, _, s1_rgb, s1_a in particles:
            # Attenuate per-instance additive gain slightly (0.72x) when batching to approximate rear-smoke self-occlusion
            img_batched = np.clip(img_batched + s1_rgb * (s1_a[..., None] * (1.0 if count == 1 else 0.76)), 0.0, 1.0)

        def metrics(cand):
            rmse = float(np.sqrt(np.mean((cand - img_gt_clamped) ** 2)) * 255.0)
            whiteout_pct = float(np.mean(np.all(cand >= 0.96, axis=-1)) * 100.0)
            return {"rmse_0_255": round(rmse, 3), "whiteout_pct": round(whiteout_pct, 2)}

        results[f"overlap_{count}"] = {
            "gt_d3_pma": {"rmse_0_255": 0.0, "whiteout_pct": round(float(np.mean(np.all(img_gt_clamped >= 0.96, axis=-1)) * 100.0), 2)},
            "pure_additive": metrics(img_add_clamped),
            "canvas2d_interleaved": metrics(img_interleaved),
            "canvas2d_2pass_batched": metrics(img_batched),
        }
    return results

def bake_fire_atlases():
    res, grid = 128, 4
    W = H = res * grid
    smoke_atlas = np.zeros((H, W, 4), dtype=np.uint8)
    core_atlas = np.zeros((H, W, 4), dtype=np.uint8)
    n_base = scale_by_mids(tileable_fbm(128, 4, 4, seed=11), 1.35, 0.06)
    n_ridge = tileable_fbm(128, 4, 3, seed=29, ridged=True)
    flow_x = tileable_fbm(128, 2, 2, seed=53)
    yy, xx = np.mgrid[0:res, 0:res].astype(np.float32) / res
    x_c = xx * 2.0 - 1.0
    h_up = 1.0 - yy
    buoy_y = 0.42 * np.log(1.0 + h_up / 0.42)
    width_prof = 0.72 * np.power(np.maximum(1.0 - h_up * 0.88, 0.0), 0.62) * np.clip(h_up * 6.5, 0.18, 1.0)
    plume_mask = np.clip(1.0 - (np.abs(x_c) / np.maximum(width_prof, 1e-3)) ** 2, 0.0, 1.0) * np.clip((1.0 - h_up) * 2.2, 0.0, 1.0)
    smoke_mask = np.clip(1.0 - (np.abs(x_c) / np.maximum(width_prof * 1.32, 1e-3)) ** 2, 0.0, 1.0) * np.clip((1.05 - h_up * 0.92) * 1.8, 0.0, 1.0)

    for f in range(16):
        phase = f / 16.0
        gx, gy = (f % grid) * res, (f // grid) * res
        fx_off = (sample_bilinear(flow_x, xx, buoy_y - phase) - 0.5) * 0.16 * h_up
        t1 = sample_bilinear(n_base, (xx + fx_off) * 0.5, buoy_y * 0.5 - phase * 1.0)
        t2 = sample_bilinear(n_base, (xx - fx_off) * 1.0 + 0.31, buoy_y * 1.0 - phase * 2.0)
        t3 = sample_bilinear(n_ridge, (xx + fx_off * 0.5) * 2.0 + 0.67, buoy_y * 2.0 - phase * 4.0)
        flame_raw = np.clip(((t1 * t2 * 2.0) * t3 * 2.0), 0.0, 1.5) * plume_mask
        flame_eroded = np.minimum(1.0, np.power(np.maximum(flame_raw, 0.0), 1.45))

        s_alpha = np.clip(smoke_mask * (t1 * t2 * 2.2) * 0.88, 0.0, 0.90)
        lit = np.clip(0.35 + 0.65 * h_up, 0.0, 1.0)
        smoke_atlas[gy:gy+res, gx:gx+res, 0] = np.clip((0.18 * (1.0 - h_up) + 0.07 * lit) * 255, 0, 255).astype(np.uint8)
        smoke_atlas[gy:gy+res, gx:gx+res, 1] = np.clip((0.06 * (1.0 - h_up) + 0.055 * lit) * 255, 0, 255).astype(np.uint8)
        smoke_atlas[gy:gy+res, gx:gx+res, 2] = np.clip((0.04 * (1.0 - h_up) + 0.055 * lit) * 255, 0, 255).astype(np.uint8)
        smoke_atlas[gy:gy+res, gx:gx+res, 3] = (s_alpha * 255).astype(np.uint8)

        temp = np.clip(flame_eroded * (1.18 - 0.32 * h_up), 0.0, 1.0)
        core_atlas[gy:gy+res, gx:gx+res, 0] = (np.clip(temp * 2.15, 0.0, 1.0) * flame_eroded * 255).astype(np.uint8)
        core_atlas[gy:gy+res, gx:gx+res, 1] = (np.clip((temp - 0.20) * 1.65, 0.0, 1.0) * flame_eroded * 255).astype(np.uint8)
        core_atlas[gy:gy+res, gx:gx+res, 2] = (np.clip((temp - 0.64) * 2.40, 0.0, 1.0) * flame_eroded * 255).astype(np.uint8)
        core_atlas[gy:gy+res, gx:gx+res, 3] = 255

    return clean_zero_alpha(smoke_atlas), core_atlas

def bake_slash_atlas():
    res = 128
    W, H = res * 4, res * 2
    atlas = np.zeros((H, W, 4), dtype=np.uint8)
    n_streak = tileable_fbm(128, 8, 3, seed=88, ridged=True)
    yy, xx = np.mgrid[0:res, 0:res].astype(np.float32) / res
    cx, cy = xx - 0.5, yy - 0.5
    r = np.sqrt(cx * cx + cy * cy) * 2.0
    ang = (np.arctan2(cy, cx) + math.pi) / (2.0 * math.pi)
    for f in range(8):
        prog = (f + 0.7) / 8.0 * 1.45
        gx, gy = (f % 4) * res, (f // 4) * res
        trail_len = 0.58
        s = (ang - (prog - trail_len)) / trail_len
        vis = ((s >= 0.0) & (s <= 1.0)).astype(np.float32)
        s_cl = np.clip(s, 0.0, 1.0)
        thick = 0.38 * np.power(s_cl, 0.55) * np.clip((1.0 - s_cl) * 8.0, 0.0, 1.0)
        nd = sample_bilinear(n_streak, ang * 3.0, r * 2.0 + f * 0.13)
        mask = vis * np.clip(1.0 - np.abs(r - 0.76) / np.maximum(thick * (1.0 - 0.35 * (1.0 - s_cl) * nd), 1e-3), 0.0, 1.0)
        edge = vis * np.exp(-np.abs(r - 0.84) / 0.035) * np.clip(s_cl * 1.4, 0.0, 1.0) * (1.0 - np.clip((s_cl - 0.92) * 12.5, 0.0, 1.0))
        energy = np.clip(mask * (0.55 + 0.75 * nd) + edge * 1.25, 0.0, 1.0)
        atlas[gy:gy+res, gx:gx+res, 0] = np.clip(energy * 1.55 * 255, 0, 255).astype(np.uint8)
        atlas[gy:gy+res, gx:gx+res, 1] = np.clip((energy ** 1.7) * 1.15 * 255, 0, 255).astype(np.uint8)
        atlas[gy:gy+res, gx:gx+res, 2] = np.clip((edge ** 2.2) * 0.95 * 255, 0, 255).astype(np.uint8)
        atlas[gy:gy+res, gx:gx+res, 3] = 255
    return atlas

def bake_frost_decal_atlas():
    res = 256
    W = H = res * 2
    atlas = np.zeros((H, W, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:res, 0:res].astype(np.float32) / res
    dx, dy = (xx - 0.5) * 2.0, (yy - 0.5) * 2.0
    r = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)
    for f in range(4):
        gx, gy = (f % 2) * res, (f // 2) * res
        ridge = tileable_fbm(res, 8, 4, seed=101 + f * 17, ridged=True)
        blotch = tileable_fbm(res, 4, 3, seed=211 + f * 19, ridged=False)
        star_edge = 0.78 + 0.16 * np.cos(ang * 6.0 + f) * blotch + 0.08 * np.cos(ang * 12.0 - f * 2.0)
        inside = np.clip(r / np.maximum(star_edge, 0.05), 0.0, 1.5)
        field = ridge * 0.74 + blotch * 0.26
        lim = 0.18 + 0.72 * np.clip((inside - 0.22) / 0.78, 0.0, 1.0)
        cov = np.clip((field - (lim - 0.08)) / 0.18, 0.0, 1.0) * (inside < 1.02).astype(np.float32)
        dendrite = np.clip((ridge - 0.35) / 0.35, 0.0, 1.0)
        atlas[gy:gy+res, gx:gx+res, 0] = np.clip((0.30 + 0.62 * dendrite) * 255, 0, 255).astype(np.uint8)
        atlas[gy:gy+res, gx:gx+res, 1] = np.clip((0.62 + 0.35 * dendrite) * 255, 0, 255).astype(np.uint8)
        atlas[gy:gy+res, gx:gx+res, 2] = np.clip((0.88 + 0.12 * dendrite) * 255, 0, 255).astype(np.uint8)
        atlas[gy:gy+res, gx:gx+res, 3] = np.clip(cov * (0.28 + 0.64 * dendrite) * 255, 0, 255).astype(np.uint8)
    return clean_zero_alpha(atlas)

def bake_lightning_atlas():
    W, H, strip_h = 512, 256, 64
    atlas = np.zeros((H, W, 4), dtype=np.uint8)
    rng = np.random.default_rng(777)
    for s_idx in range(4):
        y_off = s_idx * strip_h
        pts = np.zeros(W, dtype=np.float32)
        step, amp = W // 2, strip_h * 0.28
        while step >= 2:
            for x in range(step, W - 1, step * 2):
                pts[x] = 0.5 * (pts[x - step] + pts[min(x + step, W - 1)]) + rng.uniform(-amp, amp)
                for k in range(1, step):
                    t = k / step
                    if x - step + k < W: pts[x - step + k] = pts[x - step] * (1 - t) + pts[x] * t
                    if x + k < W: pts[x + k] = pts[x] * (1 - t) + pts[min(x + step, W - 1)] * t
            amp *= 0.58
            step //= 2
        yy, xx = np.mgrid[0:strip_h, 0:W].astype(np.float32)
        center_y = strip_h * 0.5 + pts[xx.astype(np.int32)]
        d = np.abs(yy - center_y)
        end_fade = np.clip(xx / 24.0, 0.0, 1.0) * np.clip((W - 1 - xx) / 24.0, 0.0, 1.0)
        core = np.exp(-(d * d) / 2.2) * end_fade
        tight_glow = np.exp(-d / 3.8) * 0.72 * end_fade
        wide_halo = np.exp(-d / 11.5) * 0.34 * end_fade
        for fk in range(2):
            fx0, flen = int(W * (0.25 + 0.35 * fk)), int(W * 0.24)
            fdir = 1.0 if (fk + s_idx) % 2 == 0 else -1.0
            for dx in range(flen):
                x = fx0 + dx
                if x >= W: break
                fy = center_y[0, fx0] + fdir * (dx * 0.36 + 3.5 * math.sin(dx * 0.27 + s_idx))
                fd = np.abs(yy[:, x] - fy)
                ffade = 1.0 - dx / flen
                core[:, x] += np.exp(-(fd * fd) / 1.3) * 0.55 * ffade
                tight_glow[:, x] += np.exp(-fd / 2.6) * 0.40 * ffade
        atlas[y_off:y_off+strip_h, :, 0] = np.clip((core * 1.15 + tight_glow * 0.42 + wide_halo * 0.20) * 255, 0, 255).astype(np.uint8)
        atlas[y_off:y_off+strip_h, :, 1] = np.clip((core * 1.18 + tight_glow * 0.68 + wide_halo * 0.32) * 255, 0, 255).astype(np.uint8)
        atlas[y_off:y_off+strip_h, :, 2] = np.clip((core * 1.25 + tight_glow * 1.00 + wide_halo * 0.98) * 255, 0, 255).astype(np.uint8)
        atlas[y_off:y_off+strip_h, :, 3] = 255
    return atlas

def bake_loot_and_aura_atlas():
    atlas = np.zeros((512, 512, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:256, 0:256].astype(np.float32) / 256.0
    dx, dy = (xx - 0.5) * 2.0, (yy - 0.5) * 2.0
    r = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)
    ring1 = np.exp(-((r - 0.82) / 0.035) ** 2)
    ring2 = np.exp(-((r - 0.64) / 0.022) ** 2)
    glyphs = ((r > 0.66) & (r < 0.80)).astype(np.float32) * np.clip(np.sin(ang * 16.0) * np.cos(r * 42.0) * 1.8, 0.0, 1.0)
    spokes = ((r > 0.25) & (r < 0.64)).astype(np.float32) * np.exp(-((np.abs(np.sin(ang * 4.0))) / 0.08) ** 2) * 0.55
    rune_e = np.clip(ring1 + ring2 * 0.85 + glyphs * 0.9 + spokes, 0.0, 1.0)
    atlas[0:256, 0:256, 0] = (rune_e * 255).astype(np.uint8)
    atlas[0:256, 0:256, 1] = (np.clip(rune_e ** 1.35 * 0.78, 0, 1) * 255).astype(np.uint8)
    atlas[0:256, 0:256, 2] = (np.clip(rune_e ** 2.2 * 0.35, 0, 1) * 255).astype(np.uint8)
    atlas[0:256, 0:256, 3] = 255

    bx, by = (xx - 0.5) * 2.0, 1.0 - yy
    n_beam = tileable_fbm(256, 6, 3, seed=303)
    core_col = np.exp(-(bx / 0.09) ** 2) * np.power(np.clip(1.0 - by, 0.0, 1.0), 0.55)
    outer_col = np.exp(-(bx / 0.34) ** 2) * np.power(np.clip(1.0 - by, 0.0, 1.0), 1.15) * (0.55 + 0.65 * n_beam)
    base_flare = np.exp(-((bx / 0.55) ** 2 + ((by - 0.05) / 0.045) ** 2))
    beam_e = np.clip(core_col * 1.2 + outer_col * 0.65 + base_flare * 1.1, 0.0, 1.0)
    atlas[0:256, 256:512, 0] = (beam_e * 255).astype(np.uint8)
    atlas[0:256, 256:512, 1] = (np.clip(beam_e ** 1.45 * 0.72 + core_col * 0.35, 0, 1) * 255).astype(np.uint8)
    atlas[0:256, 256:512, 2] = (np.clip(core_col ** 2.0 * 0.55, 0, 1) * 255).astype(np.uint8)
    atlas[0:256, 256:512, 3] = 255

    star = np.exp(-r / 0.22) + np.exp(-np.abs(dx) / 0.03) * np.exp(-r * 2.2) + np.exp(-np.abs(dy) / 0.03) * np.exp(-r * 2.2)
    imp_e = np.clip(star + np.exp(-((r - 0.72) / 0.05) ** 2) * 0.75, 0.0, 1.0)
    atlas[256:512, 0:256, 0] = (imp_e * 255).astype(np.uint8)
    atlas[256:512, 0:256, 1] = (np.clip(imp_e ** 1.25 * 0.92, 0, 1) * 255).astype(np.uint8)
    atlas[256:512, 0:256, 2] = (np.clip(imp_e ** 1.8 * 0.75, 0, 1) * 255).astype(np.uint8)
    atlas[256:512, 0:256, 3] = 255

    spiral_u = (ang / (2 * math.pi) + r * 0.85) % 1.0
    n_sp = sample_bilinear(n_beam, spiral_u * 2.0, r * 1.5)
    rad_fall = np.power(np.maximum(1.0 - r, 0.0), 1.3)
    orb_e = np.clip(rad_fall * (0.4 + 1.15 * n_sp) + np.exp(-(r / 0.22) ** 2) * 0.85, 0.0, 1.0) * (r < 0.98).astype(np.float32)
    atlas[256:512, 256:512, 0] = (np.clip(orb_e ** 1.6 * 0.68, 0, 1) * 255).astype(np.uint8)
    atlas[256:512, 256:512, 1] = (np.clip(orb_e ** 1.3 * 0.85, 0, 1) * 255).astype(np.uint8)
    atlas[256:512, 256:512, 2] = (orb_e * 255).astype(np.uint8)
    atlas[256:512, 256:512, 3] = 255
    return atlas

def visual_premul_psnr(orig, recon):
    """Measures true rendered visual PSNR on premultiplied RGBA so invisible alpha=0 pixels don't skew RGB MSE."""
    o_f = orig.astype(np.float32)
    r_f = recon.astype(np.float32)
    o_pm = np.concatenate([o_f[..., :3] * (o_f[..., 3:4] / 255.0), o_f[..., 3:4]], axis=-1)
    r_pm = np.concatenate([r_f[..., :3] * (r_f[..., 3:4] / 255.0), r_f[..., 3:4]], axis=-1)
    mse = np.mean((o_pm - r_pm) ** 2)
    return 99.0 if mse < 1e-9 else float(10.0 * math.log10((255.0 ** 2) / mse))

def benchmark_atlas(name, rgba_arr):
    p_png32 = os.path.join(OUT_DIR, f"{name}_png32.png")
    p_png8_pq = os.path.join(OUT_DIR, f"{name}_png8_pq.png")
    p_png8_pil = os.path.join(OUT_DIR, f"{name}_png8_pil.png")
    p_webp_q85 = os.path.join(OUT_DIR, f"{name}_q85.webp")
    p_webp_lossless = os.path.join(OUT_DIR, f"{name}_lossless.webp")

    im = Image.fromarray(rgba_arr, mode="RGBA")
    im.save(p_png32, optimize=True)
    subprocess.run(["pngquant", "--force", "--quality=65-95", "--speed=1", "--output", p_png8_pq, p_png32], check=True)
    im.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(p_png8_pil, optimize=True)
    im.save(p_webp_q85, format="WEBP", quality=85, method=6)
    im.save(p_webp_lossless, format="WEBP", lossless=True, method=6)

    rec_pq = np.array(Image.open(p_png8_pq).convert("RGBA"))
    rec_pil = np.array(Image.open(p_png8_pil).convert("RGBA"))
    rec_webp = np.array(Image.open(p_webp_q85).convert("RGBA"))

    return {
        "resolution": f"{rgba_arr.shape[1]}x{rgba_arr.shape[0]}",
        "has_alpha": bool(np.min(rgba_arr[..., 3]) < 255),
        "png32_kb": round(os.path.getsize(p_png32) / 1024, 2),
        "png8_pngquant_kb": round(os.path.getsize(p_png8_pq) / 1024, 2),
        "png8_pillow_kb": round(os.path.getsize(p_png8_pil) / 1024, 2),
        "webp_q85_kb": round(os.path.getsize(p_webp_q85) / 1024, 2),
        "webp_lossless_kb": round(os.path.getsize(p_webp_lossless) / 1024, 2),
        "visual_psnr_png8_pq_db": round(visual_premul_psnr(rgba_arr, rec_pq), 2),
        "visual_psnr_png8_pil_db": round(visual_premul_psnr(rgba_arr, rec_pil), 2),
        "visual_psnr_webp_q85_db": round(visual_premul_psnr(rgba_arr, rec_webp), 2),
    }


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    blend_res = run_blendadd_experiment()
    t_bake0 = time.perf_counter()
    smoke_a, core_a = bake_fire_atlases()
    slash_a = bake_slash_atlas()
    frost_a = bake_frost_decal_atlas()
    light_a = bake_lightning_atlas()
    loot_a = bake_loot_and_aura_atlas()
    bake_ms = (time.perf_counter() - t_bake0) * 1000.0

    atlas_stats = {
        "fx_fire_smoke_4x4": benchmark_atlas("fx_fire_smoke_4x4", smoke_a),
        "fx_fire_core_4x4": benchmark_atlas("fx_fire_core_4x4", core_a),
        "fx_slash_arc_4x2": benchmark_atlas("fx_slash_arc_4x2", slash_a),
        "fx_frost_decal_2x2": benchmark_atlas("fx_frost_decal_2x2", frost_a),
        "fx_lightning_beam_1x4": benchmark_atlas("fx_lightning_beam_1x4", light_a),
        "fx_loot_aura_pack": benchmark_atlas("fx_loot_aura_pack", loot_a),
    }
    totals = {
        k: round(sum(v[k] for v in atlas_stats.values()), 2)
        for k in ["png32_kb", "png8_pngquant_kb", "png8_pillow_kb", "webp_q85_kb", "webp_lossless_kb"]
    }
    summary = {
        "bake_all_6_atlases_ms": round(bake_ms, 1),
        "blendadd_overlap_experiment": blend_res,
        "atlas_benchmarks": atlas_stats,
        "suite_total_kb": totals,
    }
    with open(os.path.join(OUT_DIR, "suite_1_2_results.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2, ensure_ascii=False)
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
