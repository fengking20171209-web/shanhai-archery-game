#!/usr/bin/env python3
"""
《山海猎魂录》暗黑3风格火焰 4x4 (512x512) PNG8 离线烘焙脚本
原理：Julian Love GDC 2013 + WhiteoutFlakes ps_firewall_am4x_flow
- 3 层 2 的幂次无缝周期噪声 (0.5x / 1.0x / 2.0x) 含湍流脊波(Ridged Billow)向上浮力滚动相乘
- Flowmap 旋涡扭曲 + 火尖分叉甩尾 + Scale by Mids 对比度提拉 + 顶部侵蚀溶解
- 标准 PNG8 (color_type=3) 自适应行滤波 (Sub/Up/Paeth) + zlib 9 极致无损压缩
- 产出 3 张 512x512 (128x128/格, 16帧无缝循环) 索引色 PNG8 放入 subpackages/pkg_art_hd/art/：
  1) fx_diablo_fire_smoke_4x4.png   — PNG8 + 8-bit Alpha (tRNS)，纯暗炭烟 RGB，走 source-over（绝无白边）
  2) fx_diablo_fire_core_4x4.png    — PNG8 不透明纯黑底 (#000000)，赤红->熔橙->炽金->白热，走 lighter
  3) fx_diablo_fire_nether_4x4.png  — PNG8 不透明纯黑底 (#000000)，幽紫->绛紫->魂粉->苍白，走 lighter
"""

import os
import struct
import zlib
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "subpackages", "pkg_art_hd", "art")

ATLAS_SIZE = 512
GRID = 4
CELL = ATLAS_SIZE // GRID  # 128
FRAMES = GRID * GRID       # 16
BORDER_PAD = 3             # 3px 安全空边防相邻格采样渗色


def make_periodic_noise_grid(grid_n, seed):
    rng = np.random.default_rng(seed)
    return rng.random((grid_n, grid_n), dtype=np.float32)


def sample_periodic(grid, u, v):
    """向量化周期 C2 Quintic 平滑采样，u/v 为任意实数周期坐标"""
    n = grid.shape[0]
    x = (u % 1.0) * n
    y = (v % 1.0) * n
    x0 = np.floor(x).astype(np.int32) % n
    y0 = np.floor(y).astype(np.int32) % n
    x1 = (x0 + 1) % n
    y1 = (y0 + 1) % n
    fx = x - np.floor(x)
    fy = y - np.floor(y)
    sx = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
    sy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)
    v00 = grid[y0, x0]
    v10 = grid[y0, x1]
    v01 = grid[y1, x0]
    v11 = grid[y1, x1]
    return (v00 * (1.0 - sx) + v10 * sx) * (1.0 - sy) + (v01 * (1.0 - sx) + v11 * sx) * sy


def scale_by_mids(val, gain):
    """Julian Love 隐藏参数：围绕中灰 0.5 拉伸动态范围"""
    return np.clip((val - 0.5) * gain + 0.5, 0.0, 1.0)


def lerp_palette(stops, count):
    pal = []
    for i in range(count):
        t = i / max(1, count - 1)
        rgb = stops[-1][1]
        for k in range(len(stops) - 1):
            t0, c0 = stops[k]
            t1, c1 = stops[k + 1]
            if t <= t1:
                u = (t - t0) / max(1e-6, (t1 - t0))
                rgb = (
                    int(round(c0[0] + (c1[0] - c0[0]) * u)),
                    int(round(c0[1] + (c1[1] - c0[1]) * u)),
                    int(round(c0[2] + (c1[2] - c0[2]) * u)),
                )
                break
        pal.append(rgb)
    return pal


def build_smoke_palette_and_trns(levels=32):
    """32 级焦烟调色板（索引 0 严格为透明黑，半透明 RGB 锁定暗炭焦色，杜绝任何白边）"""
    rgb_list = [(0, 0, 0)]
    alpha_list = [0]
    stops_rgb = [
        (0.00, (14, 9, 8)),
        (0.35, (24, 12, 9)),
        (0.68, (42, 16, 8)),
        (0.88, (26, 13, 10)),
        (1.00, (12, 8, 7)),
    ]
    core_rgb = lerp_palette(stops_rgb, levels - 1)
    for i in range(1, levels):
        t = i / (levels - 1)
        rgb_list.append(core_rgb[i - 1])
        a = int(round(226.0 * (t ** 0.90)))
        alpha_list.append(max(4, min(230, a)))
    return rgb_list, bytes(alpha_list)


def build_fire_palette(stops, levels=48):
    """48 级黑体炽焰调色板（索引 0 严格为纯黑 #000000）"""
    pal = [(0, 0, 0)]
    pal.extend(lerp_palette(stops, levels - 1))
    return pal


def _png_chunk(ctype, payload):
    crc = zlib.crc32(ctype + payload) & 0xFFFFFFFF
    return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", crc)


def _paeth_predictor(a, b, c):
    p = a + b - c
    pa = np.abs(p - a)
    pb = np.abs(p - b)
    pc = np.abs(p - c)
    return np.where((pa <= pb) & (pa <= pc), a, np.where(pb <= pc, b, c))


def save_png8_optimal(indices_2d, rgb_palette, out_path, trns_bytes=None):
    """
    写入严格符合 PNG 规范的索引色 PNG8 (color_type=3, bit_depth=8)。
    由于调色板索引沿温度/烟密度单调有序，应用标准 PNG 行滤波 (None/Sub/Up/Avg/Paeth)
    可令体积缩减 ~50% 且 100% 像素无损、全端原生解码。
    """
    arr = np.ascontiguousarray(indices_2d, dtype=np.uint8)
    h, w = arr.shape
    plte_bytes = bytearray()
    for r, g, b in rgb_palette:
        plte_bytes.extend((r & 0xFF, g & 0xFF, b & 0xFF))

    # 向量化对比 5 种标准 PNG 滤波，取压缩率最优（纯 Sub / Up / Paeth / 自适应逐行最小绝对和）
    arr_i = arr.astype(np.int16)
    left = np.zeros_like(arr_i)
    left[:, 1:] = arr_i[:, :-1]
    up = np.zeros_like(arr_i)
    up[1:, :] = arr_i[:-1, :]
    up_left = np.zeros_like(arr_i)
    up_left[1:, 1:] = arr_i[:-1, :-1]

    f0 = arr
    f1 = ((arr_i - left) & 0xFF).astype(np.uint8)
    f2 = ((arr_i - up) & 0xFF).astype(np.uint8)
    f3 = ((arr_i - ((left + up) >> 1)) & 0xFF).astype(np.uint8)
    f4 = ((arr_i - _paeth_predictor(left, up, up_left)) & 0xFF).astype(np.uint8)

    candidates = []
    # 单一全局滤波器测试 + 自适应行选择器
    for fid, fmat in ((0, f0), (1, f1), (2, f2), (3, f3), (4, f4)):
        raw = np.empty((h, w + 1), dtype=np.uint8)
        raw[:, 0] = fid
        raw[:, 1:] = fmat
        candidates.append(zlib.compress(raw.tobytes(), level=9))

    # 自适应每行选择签名字节绝对和最小的滤波器（标准 pngcrush 启发式）
    mats = [f0, f1, f2, f3, f4]
    scores = np.stack([np.sum(np.abs(m.view(np.int8).astype(np.int32)), axis=1) for m in mats], axis=0)
    best_fid = np.argmin(scores, axis=0)
    adapt = np.empty((h, w + 1), dtype=np.uint8)
    for y in range(h):
        fid = int(best_fid[y])
        adapt[y, 0] = fid
        adapt[y, 1:] = mats[fid][y]
    candidates.append(zlib.compress(adapt.tobytes(), level=9))

    best_idat = min(candidates, key=len)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0)
    out = bytearray(b"\x89PNG\r\n\x1a\n")
    out.extend(_png_chunk(b"IHDR", ihdr))
    out.extend(_png_chunk(b"PLTE", bytes(plte_bytes)))
    if trns_bytes is not None:
        out.extend(_png_chunk(b"tRNS", trns_bytes))
    out.extend(_png_chunk(b"IDAT", best_idat))
    out.extend(_png_chunk(b"IEND", b""))

    with open(out_path, "wb") as f:
        f.write(out)

    # 使用 Pillow 反向解码校验 100% 合法可读且索引完全一致
    with Image.open(out_path) as check:
        assert check.mode == "P", f"Expected mode P, got {check.mode}"
        assert check.size == (w, h), f"Expected {(w, h)}, got {check.size}"
        assert np.array_equal(np.array(check), arr), f"Decoded pixels mismatch for {out_path}"


def inspect_png_header(path):
    with open(path, "rb") as f:
        data = f.read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"Invalid PNG sig: {path}"
    pos = 8
    info = {"size_bytes": len(data), "has_trns": False, "trns_len": 0, "plte_colors": 0}
    while pos + 8 <= len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        cdata = data[pos + 8:pos + 8 + length]
        if ctype == b"IHDR":
            w, h, bit_depth, color_type = struct.unpack(">IIBB", cdata[:10])
            info.update({"width": w, "height": h, "bit_depth": bit_depth, "color_type": color_type})
        elif ctype == b"PLTE":
            info["plte_colors"] = length // 3
        elif ctype == b"tRNS":
            info["has_trns"] = True
            info["trns_len"] = length
        pos += 12 + length
    return info


def bake_all():
    os.makedirs(OUT_DIR, exist_ok=True)

    # 3 层 2 的幂次周期噪声 + Flowmap 噪声（确定性种子）
    g_oct0 = make_periodic_noise_grid(8, 1301)   # 0.5x 大团流形
    g_oct1 = make_periodic_noise_grid(16, 2707)  # 1.0x 主火舌脊波
    g_oct2 = make_periodic_noise_grid(32, 4919)  # 2.0x 细裂火丝
    g_flow_x = make_periodic_noise_grid(8, 7121)
    g_flow_y = make_periodic_noise_grid(8, 9343)

    lin = (np.arange(CELL, dtype=np.float32) + 0.5) / CELL
    xx, yy = np.meshgrid(lin, lin)

    # 3px 边框保护掩码：四周 3 像素绝对归零，杜绝图集采样渗边
    px = np.arange(CELL)
    border_1d = np.clip((np.minimum(px, CELL - 1 - px) - (BORDER_PAD - 1)) / 4.0, 0.0, 1.0).astype(np.float32)
    border_mask = np.outer(border_1d, border_1d)

    cx = (xx - 0.5) * 2.0
    # 垂直衰减：火根圆润、火尖柔化
    v_fade_top = np.clip((yy - 0.05) / 0.30, 0.0, 1.0) ** 1.05
    v_fade_bot = np.clip((0.94 - yy) / 0.16, 0.0, 1.0) ** 0.85
    s_fade_top = np.clip((yy - 0.03) / 0.22, 0.0, 1.0) ** 0.90
    s_fade_bot = np.clip((0.95 - yy) / 0.15, 0.0, 1.0) ** 0.85

    # 焦烟静态宽包络
    w_smoke = np.clip(0.30 + 0.54 * (np.maximum(0.0, np.sin(np.clip((yy - 0.02) / 0.92, 0.0, 1.0) * np.pi)) ** 0.65), 0.16, 0.86)
    # 炽焰尖锐水滴宽度（底部饱润 y≈0.76，向上急剧收束成锐利火舌）
    w_core = np.clip(0.12 + 0.54 * (np.clip((yy - 0.06) / 0.72, 0.0, 1.0) ** 0.78) * (np.clip((0.96 - yy) / 0.22, 0.0, 1.0) ** 0.45), 0.08, 0.64)

    smoke_atlas = np.zeros((ATLAS_SIZE, ATLAS_SIZE), dtype=np.uint8)
    core_atlas = np.zeros((ATLAS_SIZE, ATLAS_SIZE), dtype=np.uint8)
    nether_atlas = np.zeros((ATLAS_SIZE, ATLAS_SIZE), dtype=np.uint8)

    smoke_levels = 20
    core_levels = 32

    for f in range(FRAMES):
        t = f / float(FRAMES)  # [0, 1) 精确 16 帧无缝循环
        row = f // GRID
        col = f % GRID
        y0 = row * CELL
        x0 = col * CELL

        # 浮力非线性坐标（火尖拉伸提速，消除机械平面感）
        buoy_y = yy + 0.18 * (1.0 - yy) * (1.0 - yy)

        # Flowmap 旋涡扰动（周期滚动整数圈）
        fx = sample_periodic(g_flow_x, xx * 1.0, buoy_y * 1.0 + t * 1.0) * 2.0 - 1.0
        fy = sample_periodic(g_flow_y, xx * 1.0 + 0.37, buoy_y * 1.0 + t * 1.0) * 2.0 - 1.0
        # 周期摆尾函数：火尖随时间左右轻盈摇曳并分叉
        whip = np.sin(2.0 * np.pi * (t + (1.0 - yy) * 0.95)) * 0.18 * ((1.0 - yy) ** 1.35)
        cx_flame = cx + whip + fx * (0.14 + 0.36 * (1.0 - yy))
        cx_smoke = cx + whip * 0.75 + fx * (0.18 + 0.30 * (1.0 - yy))

        dist_core = np.abs(cx_flame) / np.maximum(0.07, w_core)
        mask_core = np.clip(1.0 - dist_core * dist_core, 0.0, 1.0) ** 1.30 * v_fade_top * v_fade_bot * border_mask

        dist_smoke = np.abs(cx_smoke) / np.maximum(0.10, w_smoke)
        mask_smoke = np.clip(1.0 - dist_smoke * dist_smoke, 0.0, 1.0) ** 1.15 * s_fade_top * s_fade_bot * border_mask

        base_heat = np.exp(-(((cx_flame / 0.36) ** 2) + (((yy - 0.74) / 0.21) ** 2))) * border_mask

        flow_amp = 0.055 + 0.135 * (1.0 - yy)
        u_w = xx + fx * flow_amp
        v_w = buoy_y + fy * (flow_amp * 0.65)

        # D3 三层 2 的幂次八度噪声（整数周期滚动 1x / 2x / 3x）
        n0 = sample_periodic(g_oct0, u_w * 0.5 + 0.12, v_w * 0.5 + t * 1.0)
        n1 = sample_periodic(g_oct1, u_w * 1.0 + 0.41, v_w * 1.0 + t * 2.0)
        n2 = sample_periodic(g_oct2, u_w * 2.0 + 0.73, v_w * 2.0 + t * 3.0)

        # 湍流脊波 (Billow / Ridged) 雕刻暗黑撕裂火舌纹理
        ridge1 = 1.0 - np.abs(n1 * 2.0 - 1.0)
        ridge2 = 1.0 - np.abs(n2 * 2.0 - 1.0)

        m0 = scale_by_mids(n0, 1.45)
        m1 = scale_by_mids(0.55 * n1 + 0.45 * ridge1, 1.65)
        m2 = scale_by_mids(0.50 * n2 + 0.50 * ridge2, 1.45)

        # D3 核心乘法链 ((m0 * m1 * 2) * m2 * 2)
        d3_mul = np.clip((m0 * m1 * 2.15) * (0.42 + 0.58 * m2) * 1.65, 0.0, 1.0)

        # 1) 焦烟层：浓黑炭烟包边，顶部自然飘散
        smoke_raw = np.clip((0.40 * m0 + 0.60 * d3_mul) * mask_smoke * 1.45 + base_heat * 0.28, 0.0, 1.0)
        smoke_clean = np.clip((smoke_raw - 0.10) / 0.90, 0.0, 1.0)
        smoke_idx = np.clip(np.round(smoke_clean * (smoke_levels - 1)), 0, smoke_levels - 1).astype(np.uint8)
        smoke_idx[border_mask <= 0.01] = 0
        smoke_atlas[y0:y0 + CELL, x0:x0 + CELL] = smoke_idx

        # 2) 炽焰核心层（暗黑3 _am4x 锐利舔舐火舌 + 底部白热焰核）
        erosion = 0.14 + 0.30 * ((1.0 - yy) ** 1.25)
        flame_field = np.clip((d3_mul * mask_core * 2.10 + base_heat * 0.76 - erosion) / (1.0 - erosion), 0.0, 1.0)
        core_val = np.clip(flame_field ** 0.88, 0.0, 1.0)
        core_idx = np.clip(np.round(core_val * (core_levels - 1)), 0, core_levels - 1).astype(np.uint8)
        core_idx[border_mask <= 0.01] = 0
        core_atlas[y0:y0 + CELL, x0:x0 + CELL] = core_idx

        # 3) 幽冥火变体（高频鬼火分叉尖端 + 幽魂紫芯）
        nether_erode = 0.13 + 0.28 * ((1.0 - yy) ** 1.18)
        nether_field = np.clip(((d3_mul * 0.80 + ridge2 * m0 * 0.42) * mask_core * 2.08 + base_heat * 0.72 - nether_erode) / (1.0 - nether_erode), 0.0, 1.0)
        nether_idx = np.clip(np.round((nether_field ** 0.90) * (core_levels - 1)), 0, core_levels - 1).astype(np.uint8)
        nether_idx[border_mask <= 0.01] = 0
        nether_atlas[y0:y0 + CELL, x0:x0 + CELL] = nether_idx

    smoke_pal, smoke_trns = build_smoke_palette_and_trns(smoke_levels)
    core_pal = build_fire_palette([
        (0.00, (38, 4, 0)),      # 焦红暗焰
        (0.20, (142, 18, 2)),    # 暗血赤红
        (0.44, (232, 72, 6)),    # 熔岩炽橙
        (0.70, (255, 168, 24)),  # 耀金焰舌
        (0.88, (255, 230, 128)), # 高温亮黄
        (1.00, (255, 252, 232)), # 白热核心
    ], core_levels)
    nether_pal = build_fire_palette([
        (0.00, (26, 4, 46)),     # 深渊墨紫
        (0.20, (92, 18, 166)),   # 幽冥紫焰
        (0.45, (176, 44, 240)),  # 妖火绛紫
        (0.70, (236, 112, 255)), # 灵焰霓粉
        (0.88, (250, 200, 255)), # 苍粉魂芯
        (1.00, (255, 248, 255)), # 幽白焰核
    ], core_levels)

    out_smoke = os.path.join(OUT_DIR, "fx_diablo_fire_smoke_4x4.png")
    out_core = os.path.join(OUT_DIR, "fx_diablo_fire_core_4x4.png")
    out_nether = os.path.join(OUT_DIR, "fx_diablo_fire_nether_4x4.png")

    save_png8_optimal(smoke_atlas, smoke_pal, out_smoke, trns_bytes=smoke_trns)
    save_png8_optimal(core_atlas, core_pal, out_core, trns_bytes=None)
    save_png8_optimal(nether_atlas, nether_pal, out_nether, trns_bytes=None)

    total_bytes = 0
    for p in (out_smoke, out_core, out_nether):
        h = inspect_png_header(p)
        total_bytes += h["size_bytes"]
        print(
            f"[OK] {os.path.basename(p)}: {h['width']}x{h['height']} "
            f"bit={h['bit_depth']} colorType={h['color_type']} (PNG8,{h['plte_colors']}c) "
            f"tRNS={h['has_trns']}({h['trns_len']}B) size={h['size_bytes']/1024:.2f} KB"
        )
    print(f"[TOTAL] 3 PNG8 atlases = {total_bytes/1024:.2f} KB ({total_bytes} bytes)")


if __name__ == "__main__":
    bake_all()
