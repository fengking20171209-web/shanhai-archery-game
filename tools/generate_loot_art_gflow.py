#!/usr/bin/env python3
"""
《山海猎魂录》通关宝箱战利品结算界面 3 张核心美术母版生图工具
- 全部严格使用 Positive-Only 正向提示词（零负面词）
- 优先支持 APIHub `agnes-image-2.5-flash`（OpenAI 兼容 `/v1/images/generations` 通道）与 Google Flow (`gflow`) 双后端
- 原始高清母版落盘至 raw_loot_downloads/（project.config.json 已忽略，不计入主包/分包）
"""

import argparse
import base64
import json
import os
import random
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "raw_loot_downloads")
DEFAULT_GFLOW_HOME = os.environ.get("GFLOW_CLI_HOME") or r"H:\GFlow_Studio\gflow_home"
DEFAULT_PROXY = "http://127.0.0.1:10808"
DEFAULT_PROJECT_ID = "a1f6ebba-b297-4c5e-b0bb-0a4bbe64af45"
APIHUB_BASE_URL = "https://apihub.agnes-ai.com/v1"

LOOT_ART_TASKS = [
    {
        "key": "bg_loot_chest_victory_raw",
        "aspect": "9:16",
        "size": "768x1360",
        "fallback_sizes": ["1024x1792", "576x1024", "1024x1536"],
        "label": "通关战利品结算全屏底图 (9:16)",
        "prompt": (
            "竖屏 9:16 游戏结算背景插画，山海经东方神话暗黑破坏神3史诗质感，工笔重彩与厚涂体积光结合。"
            "画面下半部正中央一座敞开75度的巨型商周饕餮云雷纹青铜鎏金重型宝箱稳立于玄黑古石祭坛之上，"
            "箱膛内部迸发出璀璨夺目的琥珀暗金与暖金通天光柱直冲画面中上部，金光中漂浮闪烁的金色星尘微粒与温润青玉流光。"
            "画面上半部60%区域为深邃纯净的玄黑苍青水墨暗云与柔和暗金光晕渐变留白，便于叠加游戏战利品格子。"
            "构图严格中轴对称，高对比电影级光影，神圣辉煌，纯净画面。"
        ),
    },
    {
        "key": "atlas_loot_equip_4x4_raw",
        "aspect": "1:1",
        "size": "1024x1024",
        "fallback_sizes": ["1024x1024"],
        "label": "山海装备与图纸 4x4 缩略图集 (1:1)",
        "prompt": (
            "正方形 1:1 游戏道具图标精灵图集，严格整齐排列为 4行乘4列 共16个独立等距方格图标，"
            "纯深邃玄黑背景便于抠图，每个图标居中独立互不重叠，暗黑破坏神2写实厚涂金属玉石质感融合中国先秦汉唐古风："
            "第1行（神弓与弩）：1.青松木反曲猎弓，2.紫檀错金长弓，3.金雕双翼暗金神弓，4.商周青铜机括连弩；"
            "第2行（箭囊与甲胄）：5.白柳叶竹编箭囊，6.贪狼皮毛镶金箭囊，7.山林皮甲猎衣，8.唐代明光铠青铜胸甲；"
            "第3行（冠冕与佩饰）：9.苍鹰翎羽束发金冠，10.玄铁武士战盔，11.青丘九尾白玉雕花玉佩，12.商周青铜饕餮纹扳指与护身灵符；"
            "第4行（古卷设计图）：13.竹简缠金丝兵器设计图卷轴，14.青铜匣百炼机关残卷，15.朱砂封印羊皮秘术残卷，16.发光的太阳神弓金色神木残片。"
            "每个物品轮廓清晰锐利，中心高光饱满，东方古典矿物色泽。"
        ),
    },
    {
        "key": "atlas_loot_materials_3x3_raw",
        "aspect": "1:1",
        "size": "1024x1024",
        "fallback_sizes": ["1024x1024"],
        "label": "狩猎肉食与炼丹辅料 3x3 缩略图集 (1:1)",
        "prompt": (
            "正方形 1:1 游戏材料图标精灵图集，严格整齐排列为 3行乘3列 共9个独立等距方格图标，"
            "纯深邃玄黑背景，每个图标居中独立互不重叠，暗黑破坏神写实厚涂质感融合山海经古风："
            "第1行（猎肉与胆）：1.鲜嫩带骨野山猪肉块，2.泛着暗金灵光的首领异兽精肉，3.饱满晶莹的碧绿蛇胆；"
            "第2行（矿石与甲壳）：4.百炼玄铁矿锭，5.熔甲巨虫赤红甲壳碎片，6.毒蟾紫绿晶核；"
            "第3行（晶魄与丹药）：7.绝顶寒山冰蓝灵魄结晶，8.凶兽尖锐白骨兽筋，9.青瓷小药瓶金疮药。"
            "体积光影立体逼真，轮廓分明，古朴厚重。"
        ),
    },
]


def make_opener(proxy):
    if proxy:
        return urllib.request.build_opener(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    return urllib.request.build_opener()


def find_existing_raw(key):
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        cand = os.path.join(RAW_DIR, f"{key}{ext}")
        if os.path.isfile(cand) and os.path.getsize(cand) > 4096:
            try:
                with Image.open(cand) as im:
                    im.verify()
                return cand
            except Exception:
                continue
    return None


def generate_via_apihub(task, model, proxy):
    api_key = os.environ.get("APIHUB_API_KEY", "").strip()
    if not api_key:
        return {"ok": False, "error": "APIHUB_API_KEY not set"}
    opener = make_opener(proxy)
    endpoint = f"{APIHUB_BASE_URL}/images/generations"
    candidate_sizes = [task["size"]] + [s for s in task.get("fallback_sizes", []) if s != task["size"]]
    last_err = ""

    for sz in candidate_sizes:
        payload = {
            "model": model,
            "prompt": task["prompt"],
            "size": sz,
            "aspect_ratio": task["aspect"],
            "n": 1,
        }
        try:
            req = urllib.request.Request(
                endpoint,
                data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with opener.open(req, timeout=120) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            err_body = ""
            try:
                err_body = e.read().decode("utf-8", errors="replace")[:300]
            except Exception:
                pass
            last_err = f"HTTP {e.code} ({sz}): {err_body}"
            continue
        except Exception as e:
            last_err = f"{type(e).__name__} ({sz}): {e}"
            continue

        data_list = body.get("data") or []
        if not data_list:
            last_err = f"Empty data in response ({sz}): {str(body)[:240]}"
            continue

        item = data_list[0]
        dest_path = os.path.join(RAW_DIR, f"{task['key']}.png")
        if item.get("b64_json"):
            raw_bytes = base64.b64decode(item["b64_json"])
            with open(dest_path, "wb") as wf:
                wf.write(raw_bytes)
        elif item.get("url"):
            dl_req = urllib.request.Request(item["url"], headers={"User-Agent": "Mozilla/5.0"})
            with opener.open(dl_req, timeout=90) as dl_resp:
                raw_bytes = dl_resp.read()
            with open(dest_path, "wb") as wf:
                wf.write(raw_bytes)
        else:
            last_err = f"Neither url nor b64_json returned ({sz})"
            continue

        with Image.open(dest_path) as im:
            w, h = im.size
        return {
            "ok": True,
            "backend": f"apihub:{model}",
            "requested_size": sz,
            "path": dest_path,
            "size": [w, h],
            "bytes": os.path.getsize(dest_path),
            "task_id": body.get("task_id", ""),
        }

    return {"ok": False, "error": last_err}


def main():
    parser = argparse.ArgumentParser(description="Generate 3 loot settlement art masters")
    parser.add_argument("--model", default="agnes-image-2.5-flash")
    parser.add_argument("--only", default="", help="Comma-separated task keys")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--proxy", default=DEFAULT_PROXY)
    args = parser.parse_args()

    os.makedirs(RAW_DIR, exist_ok=True)
    tasks = list(LOOT_ART_TASKS)
    if args.only.strip():
        wanted = {s.strip() for s in args.only.split(",") if s.strip()}
        tasks = [t for t in tasks if t["key"] in wanted]

    summary = {"model": args.model, "generated": [], "skipped": [], "failed": []}
    for idx, task in enumerate(tasks, 1):
        key = task["key"]
        existing = find_existing_raw(key)
        if existing and not args.force:
            with Image.open(existing) as im:
                sz = list(im.size)
            print(f"[{idx}/{len(tasks)}] SKIP {key} -> {os.path.basename(existing)} {sz}", flush=True)
            summary["skipped"].append({"key": key, "path": existing, "size": sz})
            continue
        if args.force:
            for ext in (".png", ".jpg", ".jpeg", ".webp"):
                old = os.path.join(RAW_DIR, f"{key}{ext}")
                if os.path.isfile(old):
                    os.remove(old)

        print(f"[{idx}/{len(tasks)}] GEN  {key} ({task['aspect']}) - {task['label']} ...", flush=True)
        t0 = time.time()
        res = generate_via_apihub(task, args.model, args.proxy)
        dt = time.time() - t0
        if res["ok"]:
            print(
                f"  [OK] {key} -> {os.path.basename(res['path'])} {res['size']} "
                f"({res['bytes']} B, {dt:.1f}s, backend={res['backend']})",
                flush=True,
            )
            summary["generated"].append(res)
        else:
            print(f"  [FAIL] {key}: {res['error']}", flush=True)
            summary["failed"].append({"key": key, "error": res["error"]})

    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    if summary["failed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
