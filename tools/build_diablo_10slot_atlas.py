#!/usr/bin/env python3
"""
《山海猎魂录》暗黑2十部位与暗金神兵专属高清图标图集生成器
- 输出：pkg_loot/images/atlas_diablo_slots_4x4_png8.png（512x512, 4x4 格 128x128，PNG8 真透明 RGBA alpha_min=0，0 KB 主包占用）
- 2x 超采样 (256x256 -> 128x128 LANCZOS) 绘制暗黑青铜/鎏金/玄铁质感图标
"""

import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "pkg_loot", "images", "atlas_diablo_slots_4x4_png8.png")

TILE = 128
SS = 256

ICON_KEYS = [
    "d2_houyi_sun_bow",
    "d2_xingtian_bow",
    "d2_kunlun_frost_xbow",
    "d2_baibu_quiver",
    "d2_belt_leather",
    "d2_belt_xuanwu_unique",
    "d2_legs_scale",
    "d2_legs_qilin_unique",
    "d2_boots_wind",
    "d2_boots_zhuque_unique",
    "d2_amulet_jade",
    "d2_amulet_qingqiu_unique",
    "d2_ring_bone",
    "d2_ring_qingqiu_unique",
    "d2_ring_shennong_unique",
    "d2_charm_grand",
]


def soft_glow(base_im, cx, cy, r, rgba):
    layer = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=rgba)
    layer = layer.filter(ImageFilter.GaussianBlur(radius=max(6, r // 3)))
    return Image.alpha_composite(base_im, layer)


def draw_bevel_poly(d, pts, fill, outline, width=4, hi=None):
    d.polygon(pts, fill=fill, outline=outline)
    for i in range(len(pts)):
        p1 = pts[i]
        p2 = pts[(i + 1) % len(pts)]
        d.line([p1, p2], fill=outline, width=width)
    if hi and len(pts) >= 3:
        d.line([pts[0], pts[1]], fill=hi, width=max(2, width - 1))


def render_tile(key):
    im = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
    if "unique" in key or key in ("d2_houyi_sun_bow", "d2_xingtian_bow", "d2_kunlun_frost_xbow", "d2_baibu_quiver", "d2_charm_grand"):
        glow_col = (255, 146, 38, 68) if "frost" not in key else (80, 198, 255, 68)
        im = soft_glow(im, 128, 128, 92, glow_col)
    d = ImageDraw.Draw(im)

    if key == "d2_houyi_sun_bow":
        im = soft_glow(im, 134, 122, 86, (255, 96, 24, 92))
        d = ImageDraw.Draw(im)
        # 弓弦（炽金流光弦）
        d.line([(68, 36), (196, 214)], fill=(255, 232, 150, 235), width=4)
        # 双曲金乌神弓臂
        limb_pts = [
            (66, 34), (96, 28), (144, 52), (178, 92), (206, 148),
            (214, 196), (196, 218), (182, 192), (168, 146), (138, 102),
            (98, 68), (72, 54)
        ]
        draw_bevel_poly(d, limb_pts, (186, 104, 24, 255), (72, 34, 8, 255), 5, (255, 224, 132, 255))
        # 金乌羽翼分叉护手
        wing1 = [(118, 72), (164, 56), (154, 92), (128, 102)]
        wing2 = [(146, 110), (194, 118), (172, 146), (140, 128)]
        draw_bevel_poly(d, wing1, (238, 168, 46, 255), (96, 42, 10, 255), 3, (255, 244, 186, 255))
        draw_bevel_poly(d, wing2, (238, 168, 46, 255), (96, 42, 10, 255), 3, (255, 244, 186, 255))
        # 曜石弓把 + 太阳神晶核
        d.ellipse((120, 92, 162, 134), fill=(122, 24, 14, 255), outline=(255, 214, 102, 255), width=4)
        d.ellipse((130, 102, 152, 124), fill=(255, 196, 56, 255))
        # 搭弦贯日金箭
        d.line([(54, 198), (204, 54)], fill=(255, 214, 96, 255), width=6)
        d.polygon([(216, 42), (186, 54), (202, 70)], fill=(255, 244, 178, 255), outline=(146, 52, 12, 255))

    elif key == "d2_xingtian_bow":
        d.line([(64, 42), (194, 212)], fill=(198, 156, 255, 220), width=4)
        pts = [(62, 40), (108, 34), (162, 76), (206, 142), (198, 214), (176, 188), (148, 126), (104, 78)]
        draw_bevel_poly(d, pts, (68, 52, 88, 255), (28, 20, 38, 255), 5, (196, 168, 242, 255))
        d.ellipse((124, 96, 160, 132), fill=(148, 72, 224, 255), outline=(232, 194, 110, 255), width=4)
        d.line([(58, 194), (198, 58)], fill=(216, 184, 255, 255), width=5)

    elif key == "d2_kunlun_frost_xbow":
        # 重弩枪托
        draw_bevel_poly(d, [(54, 198), (74, 214), (182, 98), (164, 82)], (56, 74, 96, 255), (22, 32, 46, 255), 5, (156, 216, 255, 255))
        # 寒冰横弓翼
        draw_bevel_poly(d, [(76, 56), (144, 78), (198, 132), (214, 184), (188, 174), (154, 118), (94, 86)], (102, 198, 246, 255), (28, 76, 118, 255), 4, (224, 248, 255, 255))
        d.line([(80, 62), (132, 146), (206, 178)], fill=(214, 244, 255, 230), width=3)
        d.ellipse((134, 90, 168, 124), fill=(148, 234, 255, 255), outline=(238, 202, 118, 255), width=4)

    elif key == "d2_baibu_quiver":
        # 鎏金箭壶筒身
        draw_bevel_poly(d, [(78, 108), (142, 74), (190, 186), (124, 220)], (118, 68, 30, 255), (46, 24, 10, 255), 5, (238, 188, 96, 255))
        # 金箍纹饰
        d.line([(88, 132), (152, 98)], fill=(242, 198, 92, 255), width=8)
        d.line([(108, 178), (172, 144)], fill=(242, 198, 92, 255), width=8)
        # 四支金翎羽箭露出壶口
        for dx, dy in [(-18, -8), (-4, -16), (12, -14), (24, -4)]:
            d.line([(112 + dx, 92 + dy), (84 + dx, 36 + dy)], fill=(238, 206, 124, 255), width=5)
            d.polygon([(84 + dx, 34 + dy), (70 + dx, 48 + dy), (80 + dx, 62 + dy)], fill=(255, 232, 142, 255), outline=(124, 62, 18, 255))

    elif key in ("d2_belt_leather", "d2_belt_xuanwu_unique"):
        uniq = "unique" in key
        body_col = (74, 58, 34, 255) if uniq else (84, 52, 32, 255)
        rim_col = (238, 186, 78, 255) if uniq else (168, 134, 88, 255)
        # 宽版弧形重腰带
        d.rounded_rectangle((28, 88, 228, 168), radius=28, fill=body_col, outline=(28, 18, 10, 255), width=6)
        d.rounded_rectangle((36, 96, 220, 160), radius=22, fill=None, outline=rim_col, width=4)
        # 左右箭袋挂囊
        for bx in (46, 178):
            d.rounded_rectangle((bx, 102, bx + 32, 154), radius=6, fill=(52, 38, 26, 255), outline=rim_col, width=3)
        # 中央兽首/玄武盘龙扣
        d.rounded_rectangle((96, 80, 160, 176), radius=14, fill=(196, 146, 52, 255) if uniq else (142, 114, 76, 255), outline=(44, 26, 10, 255), width=5)
        gem_col = (72, 226, 168, 255) if uniq else (196, 72, 48, 255)
        d.ellipse((112, 108, 144, 148), fill=gem_col, outline=(255, 236, 168, 255), width=3)

    elif key in ("d2_legs_scale", "d2_legs_qilin_unique"):
        uniq = "unique" in key
        plate = (168, 126, 48, 255) if uniq else (88, 96, 108, 255)
        trim = (255, 218, 118, 255) if uniq else (162, 172, 186, 255)
        dark = (36, 26, 14, 255) if uniq else (28, 32, 38, 255)
        # 腰胯甲裙
        draw_bevel_poly(d, [(66, 38), (190, 38), (202, 84), (54, 84)], plate, dark, 5, trim)
        # 左右双胫甲腿柱
        for lx0, lx1 in [(60, 118), (138, 196)]:
            draw_bevel_poly(d, [(lx0, 82), (lx1, 82), (lx1 - 6, 218), (lx0 + 6, 218)], plate, dark, 5, trim)
            # 护膝菱形浮雕
            cx = (lx0 + lx1) // 2
            d.polygon([(cx, 112), (cx + 20, 134), (cx, 156), (cx - 20, 134)], fill=(96, 216, 198, 255) if uniq else trim, outline=dark)
            d.line([(lx0 + 10, 178), (lx1 - 10, 178)], fill=trim, width=4)

    elif key in ("d2_boots_wind", "d2_boots_zhuque_unique"):
        uniq = "unique" in key
        boot_col = (154, 46, 32, 255) if uniq else (72, 54, 40, 255)
        trim = (255, 208, 96, 255) if uniq else (168, 142, 98, 255)
        dark = (38, 16, 12, 255)
        # 左后靴 + 右前靴双靴错落构图（暗黑2经典双战靴透视）
        for ox, oy in [(-24, -12), (22, 10)]:
            pts = [
                (86 + ox, 48 + oy), (138 + ox, 48 + oy), (134 + ox, 154 + oy),
                (186 + ox, 178 + oy), (182 + ox, 206 + oy), (76 + ox, 206 + oy), (78 + ox, 150 + oy)
            ]
            draw_bevel_poly(d, pts, boot_col, dark, 5, trim)
            d.line([(84 + ox, 76 + oy), (134 + ox, 76 + oy)], fill=trim, width=5)
            # 踝侧疾风/朱雀羽翼
            wing = [(78 + ox, 98 + oy), (52 + ox, 78 + oy), (62 + ox, 122 + oy)]
            draw_bevel_poly(d, wing, trim, dark, 3)

    elif key in ("d2_amulet_jade", "d2_amulet_qingqiu_unique"):
        uniq = "unique" in key
        chain_col = (244, 198, 86, 255) if uniq else (188, 158, 104, 255)
        # 挂颈金链弧圈
        d.arc((56, 26, 200, 156), start=195, end=345, fill=chain_col, width=6)
        d.line([(64, 78), (128, 134)], fill=chain_col, width=5)
        d.line([(192, 78), (128, 134)], fill=chain_col, width=5)
        # 玉佩主体
        if uniq:
            # 九尾狐玉佩外环与灵青狐尾雕纹
            d.ellipse((82, 118, 174, 214), fill=(36, 132, 126, 255), outline=(248, 204, 96, 255), width=6)
            d.ellipse((104, 142, 152, 190), fill=(118, 246, 224, 255), outline=(28, 72, 68, 255), width=4)
        else:
            d.ellipse((88, 124, 168, 204), fill=(116, 188, 156, 255), outline=(52, 86, 70, 255), width=5)
            d.ellipse((116, 152, 140, 176), fill=(24, 34, 30, 255), outline=(198, 232, 212, 255), width=3)

    elif key in ("d2_ring_bone", "d2_ring_qingqiu_unique", "d2_ring_shennong_unique"):
        if key == "d2_ring_qingqiu_unique":
            band, gem, rim = (218, 162, 54, 255), (236, 52, 42, 255), (255, 228, 138, 255)
        elif key == "d2_ring_shennong_unique":
            band, gem, rim = (176, 144, 66, 255), (56, 208, 128, 255), (232, 248, 186, 255)
        else:
            band, gem, rim = (196, 186, 164, 255), (96, 112, 128, 255), (236, 228, 210, 255)
        # 立体斜视扳指指环
        d.ellipse((56, 74, 200, 206), fill=band, outline=(34, 24, 14, 255), width=6)
        d.ellipse((84, 104, 172, 182), fill=(0, 0, 0, 0))
        # 清空指环内孔为真透明
        hole = Image.new("L", (SS, SS), 255)
        hd = ImageDraw.Draw(hole)
        hd.ellipse((88, 108, 168, 178), fill=0)
        r, g, b, a = im.split()
        a = Image.composite(a, Image.new("L", (SS, SS), 0), hole)
        im = Image.merge("RGBA", (r, g, b, a))
        d = ImageDraw.Draw(im)
        d.ellipse((86, 106, 170, 180), outline=rim, width=4)
        # 戒面宝石镶座
        d.polygon([(128, 48), (158, 76), (128, 104), (98, 76)], fill=gem, outline=rim)

    elif key == "d2_charm_grand":
        # 赫拉迪克太古大护身符石碑
        d.rounded_rectangle((74, 34, 182, 222), radius=18, fill=(58, 48, 42, 255), outline=(228, 178, 78, 255), width=6)
        d.rounded_rectangle((86, 46, 170, 210), radius=12, fill=(34, 28, 26, 255), outline=(146, 108, 52, 255), width=3)
        # 古篆发光符文
        d.line([(128, 66), (128, 190)], fill=(255, 206, 88, 255), width=6)
        d.ellipse((104, 96, 152, 144), outline=(108, 240, 226, 255), width=5)
        d.line([(102, 76), (154, 76)], fill=(255, 206, 88, 255), width=5)
        d.line([(102, 176), (154, 176)], fill=(255, 206, 88, 255), width=5)

    return im.resize((TILE, TILE), Image.Resampling.LANCZOS)


def main():
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    atlas = Image.new("RGBA", (TILE * 4, TILE * 4), (0, 0, 0, 0))
    for idx, key in enumerate(ICON_KEYS):
        tile = render_tile(key)
        r, c = divmod(idx, 4)
        atlas.paste(tile, (c * TILE, r * TILE))

    # 压制为 PNG8 带透明通道（暗黑青铜 256 色调色板，规避 iOS WebP 偶发空白且严格满足 alpha_min == 0）
    png8 = atlas.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    png8.save(OUT_PATH, format="PNG", optimize=True)
    rgba_check = Image.open(OUT_PATH).convert("RGBA")
    alpha_extrema = rgba_check.getchannel("A").getextrema()
    sz_kb = round(os.path.getsize(OUT_PATH) / 1024.0, 2)
    print(f"Built {OUT_PATH} ({sz_kb} KB, mode={png8.mode}, alpha={alpha_extrema})")
    if alpha_extrema[0] >= 255:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
