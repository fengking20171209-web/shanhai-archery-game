import argparse
import json
import os
import random
import shutil
import subprocess
import sys
import time
from PIL import Image


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_ART_DIR = os.path.join(ROOT, "raw_art")
PROJECT_CACHE_PATH = os.path.join(RAW_ART_DIR, ".gflow_project.json")
DEFAULT_GFLOW_HOME = r"H:\GFlow_Studio\gflow_home"
DEFAULT_PROXY = "http://127.0.0.1:10808"
PROJECT_NAME = "ShanHai_Art_V1"

STYLE_SPRITE_COMMON = (
    "Traditional Chinese Gongbi heavy-color hand-painted game art illustration, "
    "rich mineral pigment shading, clean crisp dark ink Gongbi contour outline around the entire subject silhouette, "
    "isolated single subject centered cleanly with generous white margin on all four sides, "
    "pure solid #FFFFFF white background, NO text, NO watermark, NO drop shadow, NO cast shadow, NO border frame"
)

STYLE_PORTRAIT_COMMON = (
    f"{STYLE_SPRITE_COMMON}, upper-body three-quarter heroic character portrait, "
    "serene dignified expression with naturally closed lips, refined ancient Chinese attire"
)

STYLE_BG_COMMON = (
    "Traditional Chinese Gongbi and ink-wash atmospheric vertical hunting game backdrop painting, "
    "rich layered depth for mobile portrait gameplay, moody cinematic lighting, "
    "empty scenic wilderness with NO people, NO animals, NO creatures, NO text, NO watermark, NO frame border, full bleed"
)

# 逐槽位精调视觉描述（自动与 characters_10.json / scenes_3acts.json / sprite_manifest.json 盘点对齐）
PORTRAIT_VISUALS = {
    "hero_hunter": (
        "Young heroic Guanzhong male hunter Qin Lie, dark topknot hair with bronze-gold headband, "
        "wearing light Tang-dynasty scale armor over deep ink-teal hunting tunic and leather bracers, "
        "calm resolute gaze, naturally closed lips"
    ),
    "heroine_archer": (
        "Graceful heroic Chinese female archer Yun Jinghong, high ponytail secured with jade hairpin, "
        "crimson and dark slate hunting attire trimmed with gilded cloud embroidery and feathered shoulder guard, "
        "confident poised gaze, naturally closed lips"
    ),
    "su_yueniang": (
        "Warm refined Chinese tavern mistress Su Yueniang, neat classic updo with osmanthus gold hairpin, "
        "coral-red embroidered silk beizi jacket over warm ivory ruqun dress, gentle welcoming poise, naturally closed lips"
    ),
    "shen_qingming": (
        "Elegant Jiangnan female tea master Shen Qingming, black hair pinned with bamboo hairpin, "
        "bamboo-celadon and pale jade Song-style tea scholar robe, holding a celadon teacup lightly near chest, "
        "tranquil serene demeanor, naturally closed lips"
    ),
    "bai_zhi": (
        "Gentle Chinese mountain herbalist maiden Bai Zhi, twin braided buns with pale cyan jade hairpins, "
        "sky-blue and soft off-white apothecary dress with woven bamboo herb basket strap showing green spirit herbs, "
        "peaceful kind expression, naturally closed lips"
    ),
    "qingqiu_fox": (
        "Ethereal mythical Qingqiu nine-tail fox maiden spirit, fluffy amber-white fox ears adorned with delicate gold cloud ornaments, "
        "warm amber-orange and snow-white fur-trimmed silk shawl over festive brocade robe, mystical graceful eyes, naturally closed lips"
    ),
    "lu_qingzhou": (
        "Dashing handsome Chinese traveling arms merchant Lu Qingzhou, jade hair crown on neat black hair, "
        "indigo cloud-brocade scholar robe with charcoal traveling cloak, holding a folded bamboo fan near chest, "
        "composed suave gaze, naturally closed lips"
    ),
    "xiao_hanyi": (
        "Aloof cold-eyed Chinese snowy-peak swordsman Xiao Hanyi, long dark hair bound in silver crown, "
        "moon-white and deep frost-blue martial arts robe with dark iron sword hilt peeking behind shoulder, "
        "sharp focused expression, naturally closed lips"
    ),
    "tieshou_laohu": (
        "Sturdy middle-aged Chinese master blacksmith Tieshou Laohu, thick eyebrows and neat short beard, "
        "rust-copper short tunic under dark iron-studded leather smith apron, muscular forearms, "
        "stalwart warm expression, naturally closed lips"
    ),
    "river_fisher": (
        "Wise white-bearded Chinese hermit old fisherman, wearing woven green bamboo conical hat and woven straw rain cloak "
        "over slate-gray coarse linen robe, carrying a small bamboo creel strap, peaceful sage demeanor, naturally closed lips"
    ),
    "zheng_paoding": (
        "Capable friendly Chinese mountain village master butcher-chef Zheng Paoding, brown cloth headband, "
        "ochre-brown short jacket with heavy dark canvas apron and antique bone-carving knife sheath at waist, "
        "composed seasoned expression, naturally closed lips"
    ),
}

MONSTER_VISUALS = {
    "wild_hare": (
        "Agile wild Chinese forest hare mid-bound in clean side-three-quarter hunting pose, "
        "warm chestnut-brown and tan textured fur, alert upright ears"
    ),
    "spotted_deer": (
        "Graceful mythical Chinese sika spirit deer standing alert in three-quarter profile, "
        "warm chestnut coat with ivory spots, branching jade-tinted antlers"
    ),
    "fierce_boar": (
        "Sturdy dark iron-bristled mountain wild boar charging in three-quarter profile, "
        "thick charcoal-brown fur mane, curved ivory tusks, muscular build"
    ),
    "emerald_mingshe": (
        "Mythical Shan Hai Jing winged serpent Mingshe coiled gracefully mid-air, "
        "gleaming emerald-jade scales, four outstretched feathered turquoise-green wings"
    ),
    "high_goose": (
        "Majestic wild Chinese cloud goose soaring in mid-flight, outstretched silver-gray and slate-trimmed wings, "
        "crisp dark ink feather contours"
    ),
    "snow_hare": (
        "Fluffy winter snow mountain hare in alert leaping pose, frost-tinted pale ice-blue and silver-cream fur "
        "with distinct dark slate-blue Gongbi ink contour outline so silhouette stands out crisply"
    ),
    "cliff_bharal": (
        "Sturdy Himalayan icy-ridge bharal mountain ram poised on alert, "
        "slate-blue and ash-gray wool coat, thick sweeping dark curved horns with frost highlights"
    ),
    "crimson_bifang": (
        "Mythical Shan Hai Jing spirit crane Bifang perched on one leg with wings spread, "
        "vivid crimson-vermilion plumage with deep azure markings and glowing amber wing tips"
    ),
    "nuomask_shansao": (
        "Mysterious Shan Hai Jing gorge spirit Shansao in crouching stance, wearing ornate painted ancient wooden Nuo mask "
        "with bronze-gold patterns, wild dark-brown fur cloak and forest vine ornaments"
    ),
    "lantern_muke": (
        "Mythical ancient bark-skinned forest dryad spirit Muke, gnarled wood-textured body draped in moss cloth, "
        "holding aloft a glowing emerald-cyan spirit paper lantern"
    ),
    "lantern_muke_elite": (
        "Elder elite mythical wood spirit king Qingdeng Muke, towering gnarled ancient tree-bark armor crowned with moss "
        "and a floating amber-jade spiritual halo ring, holding a radiant emerald spirit lantern"
    ),
    "obsidian_stone_elite": (
        "Heavy elite mythical obsidian stone golem beast with dark blue-black carved rock armor plates, "
        "twin curved black stone horns, and a glowing crimson crystal core embedded in its forehead"
    ),
    "treasure_red_fox": (
        "Auspicious rare treasure crimson fox running nimbly in three-quarter view, "
        "fluffy fiery-orange fur, huge swirling cloud-like tail, golden collar bell and lucky gold silk ribbon"
    ),
}

BOSS_VISUALS = {
    "iron_bear_king": (
        "Colossal mythical Shan Hai Jing Iron-Armored Black Bear King boss in fierce rearing battle stance, "
        "metallic dark iron-black bristled fur, bold glowing golden crescent crest on chest, ancient bronze shoulder plates"
    ),
    "sky_eagle_king": (
        "Colossal mythical Golden Imperial Eagle King boss diving forward with wide sweeping golden-bronze wings, "
        "fierce golden talons, radiant golden chest plumage, ancient wind-cloud markings on feathers"
    ),
    "flame_yeti_king": (
        "Towering mythical Shan Hai Jing Crimson-Maned Mountain Giant boss in powerful battle posture, "
        "dark bronze-brown heavy fur, blazing ember-orange fiery shoulder mane, volcanic obsidian-crusted forearms"
    ),
    "boss_taotie": (
        "Legendary Shan Hai Jing primordial beast Taotie ultimate boss in imposing frontal-three-quarter posture, "
        "majestic deep-violet and ancient Shang-Zhou bronze taotie-pattern horned armor, fierce tiger fangs, "
        "glowing amber-gold throat scale weakspot, compact golden wind swirl contained cleanly within margin"
    ),
}

BACKGROUND_VISUALS = {
    "bg_forest_mist": (
        "First Realm Misty Ancient Pine Forest at dawn, towering gnarled deep-emerald pine trees framing layered teal mountain ridges, "
        "soft warm golden Tyndall sunbeams piercing cool jade morning mist, atmospheric dark-teal mossy clearing at bottom"
    ),
    "bg_snow_peak": (
        "Second Realm High Snowy Mountain Summit in winter twilight, dramatic deep indigo-slate sky, "
        "jagged frosted crags and snow-laden ancient pines, drifting silvery windblown snow clouds, dark icy ridge foreground"
    ),
    "bg_shennong_gorge": (
        "Third Realm Mysterious Shennong Cliff Gorge at dusk, towering dark purple-indigo vertical stone cliffs, "
        "drifting lavender and warm amber spirit mist across deep ravine, ancient twisted gorge trees in dark silhouette foreground"
    ),
}

BOW_FP_PROMPT = (
    "Top-down 2D game HUD weapon sprite of a traditional Chinese recurve hunting bow aimed straight UP toward 12 o'clock (top edge of image), "
    "strictly left-right symmetrical gull-wing inverted-U arch shape like a capital omega or umbrella arch: "
    "the ornate gilded lacquered rosewood grip riser and arrow rest sit centered at the top apex of the arch facing straight up, "
    "two symmetrical horn-and-wood recurve bow limbs curve gracefully outward to the left and right and sweep downward toward the lower-left and lower-right, "
    "with a single straight taut pale silk bowstring drawn horizontally across the bottom connecting the left and right limb tips, "
    "clean crisp silhouette with NO hands, NO fingers, NO arrow, NO tassel, NO lanyard, centered with generous white margin, "
    f"{STYLE_SPRITE_COMMON}"
)


def read_json(rel_path):
    with open(os.path.join(ROOT, rel_path), "r", encoding="utf-8") as f:
        return json.load(f)


def resolve_gflow_bin():
    found = shutil.which("gflow")
    if found:
        return found
    user_profile = os.environ.get("USERPROFILE") or os.path.expanduser("~")
    candidates = [
        os.path.join(user_profile, ".local", "bin", "gflow.exe"),
        os.path.join(user_profile, ".local", "bin", "gflow"),
    ]
    for cand in candidates:
        if os.path.isfile(cand):
            return cand
    raise FileNotFoundError(
        "gflow executable not found in PATH or %USERPROFILE%\\.local\\bin\\gflow.exe"
    )


def build_child_env(gflow_home=DEFAULT_GFLOW_HOME, proxy=DEFAULT_PROXY):
    env = os.environ.copy()
    env["GFLOW_CLI_HOME"] = gflow_home
    if proxy:
        env["HTTPS_PROXY"] = proxy
        env["HTTP_PROXY"] = proxy
    env.pop("GEMINI_API_KEY", None)
    return env


def parse_json_output(raw_text):
    text = (raw_text or "").strip()
    if not text:
        return None
    try:
        return json.loads(text)
    except Exception:
        pass
    # 兼容 CLI 在 JSON 前后打印日志的情况，尝试解析最后一个 JSON 对象
    decoder = json.JSONDecoder()
    for idx in range(len(text) - 1, -1, -1):
        if text[idx] == "{":
            try:
                obj, _ = decoder.raw_decode(text[idx:])
                if isinstance(obj, dict):
                    return obj
            except Exception:
                continue
    return None


def run_gflow(gflow_bin, args, child_env, timeout=240):
    cmd = [gflow_bin] + args
    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=child_env,
        cwd=ROOT,
        timeout=timeout,
    )
    return proc


def ensure_project_id(gflow_bin, child_env, explicit_project=None):
    if explicit_project:
        return explicit_project

    os.makedirs(RAW_ART_DIR, exist_ok=True)
    if os.path.isfile(PROJECT_CACHE_PATH):
        try:
            with open(PROJECT_CACHE_PATH, "r", encoding="utf-8") as cf:
                cached = json.load(cf)
            if cached.get("project_id") and cached.get("name") == PROJECT_NAME:
                return cached["project_id"]
        except Exception:
            pass

    # 先查询本地目录，避免断点续跑重复创建同名项目
    list_proc = run_gflow(gflow_bin, ["project", "list", "--json"], child_env, timeout=60)
    if list_proc.returncode == 0:
        ldata = parse_json_output(list_proc.stdout)
        if ldata and isinstance(ldata.get("projects"), list):
            for proj in ldata["projects"]:
                if proj.get("title") == PROJECT_NAME and proj.get("project_id"):
                    pid = proj["project_id"]
                    with open(PROJECT_CACHE_PATH, "w", encoding="utf-8", newline="\n") as wf:
                        json.dump({"name": PROJECT_NAME, "project_id": pid}, wf, ensure_ascii=False, indent=2)
                    return pid

    create_proc = run_gflow(
        gflow_bin,
        ["project", "create", "--name", PROJECT_NAME, "--json"],
        child_env,
        timeout=120,
    )
    if create_proc.returncode != 0:
        raise RuntimeError(
            f"gflow project create failed (code={create_proc.returncode}): "
            f"{(create_proc.stderr or create_proc.stdout).strip()}"
        )
    cdata = parse_json_output(create_proc.stdout) or {}
    pid = (
        cdata.get("project_id")
        or (cdata.get("project") or {}).get("project_id")
        or cdata.get("id")
    )
    if not pid:
        raise RuntimeError(f"Could not parse project_id from gflow output: {create_proc.stdout.strip()}")

    with open(PROJECT_CACHE_PATH, "w", encoding="utf-8", newline="\n") as wf:
        json.dump({"name": PROJECT_NAME, "project_id": pid}, wf, ensure_ascii=False, indent=2)
    return pid


def build_asset_tasks():
    sprite_manifest = read_json("operations/manifests/sprite_manifest.json")
    characters_data = read_json("data/characters_10.json")
    scenes_data = read_json("data/scenes_3acts.json")

    tasks = []
    seen = set()

    def add_task(key, group, aspect, prompt, label):
        if key in seen:
            return
        seen.add(key)
        tasks.append({
            "key": key,
            "group": group,
            "aspect": aspect,
            "prompt": prompt,
            "label": label,
        })

    # 1. 第一人称反曲猎弓（专项 4:3 对齐）
    add_task("bow_fp", "bow", "4:3", BOW_FP_PROMPT, "反曲猎弓（第一人称）")

    # 2. 五美五杰 10 角色 + 营地名庖郑庖丁
    for ch in characters_data.get("characters", []):
        cid = ch["id"]
        vis = PORTRAIT_VISUALS.get(cid, f"{ch['name']} {ch.get('title', '')}")
        add_task(
            cid,
            "portraits",
            "1:1",
            f"{vis}, {STYLE_PORTRAIT_COMMON}",
            f"{ch['name']}（{ch.get('title', '')}）",
        )
    add_task(
        "zheng_paoding",
        "portraits",
        "1:1",
        f"{PORTRAIT_VISUALS['zheng_paoding']}, {STYLE_PORTRAIT_COMMON}",
        "郑庖丁（解兽名庖）",
    )

    # 3. 三境精怪（13 种含精英与奇珍）
    for m in scenes_data.get("monsters", []):
        mid = m["id"]
        vis = MONSTER_VISUALS.get(mid, f"Mythical Chinese Shan Hai Jing creature {m['name']}")
        add_task(
            mid,
            "monsters",
            "1:1",
            f"{vis}, {STYLE_SPRITE_COMMON}",
            m["name"],
        )

    # 4. 三境镇关首领 + 第 40 重吞天饕餮（taotie_world_boss 映射至 boss_taotie）
    for b in scenes_data.get("bosses", []):
        raw_bid = b["id"]
        slot_key = "boss_taotie" if raw_bid == "taotie_world_boss" else raw_bid
        vis = BOSS_VISUALS.get(slot_key, f"Colossal mythical Shan Hai Jing boss {b['name']}")
        add_task(
            slot_key,
            "bosses",
            "1:1",
            f"{vis}, {STYLE_SPRITE_COMMON}",
            b["name"],
        )

    # 5. 三境竖屏猎场背景（3:4 全出血）
    for act in scenes_data.get("acts", []):
        bg_key = f"bg_{act['id']}"
        vis = BACKGROUND_VISUALS.get(bg_key, f"Chinese landscape {act['name']}")
        add_task(
            bg_key,
            "backgrounds",
            "3:4",
            f"{vis}, {STYLE_BG_COMMON}",
            act["name"],
        )

    # 6. 兜底校验 sprite_manifest.json 中声明的所有槽位均已被盘点覆盖
    for sk in sprite_manifest.get("sprites", {}).keys():
        if sk not in seen:
            add_task(
                sk,
                "misc",
                "1:1",
                f"Traditional Chinese Shan Hai Jing game sprite {sk}, {STYLE_SPRITE_COMMON}",
                sk,
            )

    return tasks


def find_existing_raw_file(slot_key):
    for ext in (".jpg", ".jpeg", ".png"):
        cand = os.path.join(RAW_ART_DIR, f"{slot_key}{ext}")
        if os.path.isfile(cand) and os.path.getsize(cand) > 1024:
            try:
                with Image.open(cand) as im:
                    im.verify()
                return cand
            except Exception:
                continue
    return None


def extract_written_path(gflow_json):
    if not isinstance(gflow_json, dict):
        return None
    for k in ("file", "out_file", "output_file", "path", "saved_path"):
        v = gflow_json.get(k)
        if isinstance(v, str) and os.path.isfile(v):
            return v
    for list_key in ("files", "images", "outputs", "artifacts"):
        items = gflow_json.get(list_key)
        if isinstance(items, list):
            for it in items:
                if isinstance(it, str) and os.path.isfile(it):
                    return it
                if isinstance(it, dict):
                    for sub_k in ("file", "path", "out_file", "output_file", "local_path"):
                        sv = it.get(sub_k)
                        if isinstance(sv, str) and os.path.isfile(sv):
                            return sv
    return None


def generate_single_asset(gflow_bin, child_env, project_id, task, retries=2):
    slot_key = task["key"]
    requested_out = os.path.join(RAW_ART_DIR, f"{slot_key}.png")

    last_err = ""
    for attempt in range(1, retries + 2):
        cmd_args = [
            "image",
            "t2i",
            task["prompt"],
            "--project",
            project_id,
            "--model",
            "nano2",
            "--aspect",
            task["aspect"],
            "--out-file",
            requested_out,
            "--json",
        ]
        try:
            proc = run_gflow(gflow_bin, cmd_args, child_env, timeout=240)
        except subprocess.TimeoutExpired:
            last_err = f"timeout after 240s (attempt {attempt})"
            if attempt <= retries:
                time.sleep(random.uniform(6.0, 9.0))
            continue

        parsed = parse_json_output(proc.stdout)
        # gflow nano2 即使 --out-file 传 .png 也可能落盘为同名 .jpg，双后缀自动探测
        existing = find_existing_raw_file(slot_key)
        if not existing:
            reported = extract_written_path(parsed)
            if reported and os.path.isfile(reported):
                ext = os.path.splitext(reported)[1].lower() or ".jpg"
                dest = os.path.join(RAW_ART_DIR, f"{slot_key}{ext}")
                if os.path.abspath(reported) != os.path.abspath(dest):
                    shutil.copy2(reported, dest)
                existing = find_existing_raw_file(slot_key)

        if proc.returncode == 0 and existing:
            return {"ok": True, "path": existing, "bytes": os.path.getsize(existing), "attempt": attempt}

        err_msg = (proc.stderr or proc.stdout or "").strip()
        last_err = f"exit={proc.returncode} {err_msg[:300]}"
        if attempt <= retries:
            wait_s = random.uniform(6.0, 10.0)
            print(f"  [retry {attempt}/{retries}] {slot_key} failed ({last_err}); sleeping {wait_s:.1f}s...", flush=True)
            time.sleep(wait_s)

    return {"ok": False, "error": last_err}


def main():
    parser = argparse.ArgumentParser(description="Serial gflow-cli art generator for Shanhai Archery Mini Game")
    parser.add_argument("--project", default=None, help="Reuse an explicit gflow project_id")
    parser.add_argument("--group", default="all", choices=["all", "bow", "portraits", "monsters", "bosses", "backgrounds"])
    parser.add_argument("--only", default="", help="Comma-separated slot keys to generate")
    parser.add_argument("--force", action="store_true", help="Regenerate even if raw_art/<slot>.jpg|.png exists")
    parser.add_argument("--dry-run", action="store_true", help="List planned tasks without invoking gflow")
    parser.add_argument("--delay-min", type=float, default=3.5)
    parser.add_argument("--delay-max", type=float, default=5.5)
    parser.add_argument("--gflow-home", default=DEFAULT_GFLOW_HOME)
    parser.add_argument("--proxy", default=DEFAULT_PROXY)
    args = parser.parse_args()

    os.makedirs(RAW_ART_DIR, exist_ok=True)
    tasks = build_asset_tasks()

    if args.group != "all":
        tasks = [t for t in tasks if t["group"] == args.group]
    if args.only.strip():
        wanted = {s.strip() for s in args.only.split(",") if s.strip()}
        tasks = [t for t in tasks if t["key"] in wanted]

    if args.dry_run:
        summary = [
            {
                "key": t["key"],
                "group": t["group"],
                "aspect": t["aspect"],
                "label": t["label"],
                "existing": os.path.basename(find_existing_raw_file(t["key"])) if find_existing_raw_file(t["key"]) else None,
            }
            for t in tasks
        ]
        print(json.dumps({"totalTasks": len(summary), "tasks": summary}, ensure_ascii=False, indent=2))
        return

    gflow_bin = resolve_gflow_bin()
    child_env = build_child_env(gflow_home=args.gflow_home, proxy=args.proxy)
    project_id = ensure_project_id(gflow_bin, child_env, explicit_project=args.project)
    print(f"[gflow] bin={gflow_bin} project_id={project_id} total={len(tasks)}", flush=True)

    results = {"project_id": project_id, "generated": [], "skipped": [], "failed": []}
    need_sleep = False

    for idx, task in enumerate(tasks, 1):
        key = task["key"]
        existing = find_existing_raw_file(key)
        if existing and not args.force:
            print(f"[{idx}/{len(tasks)}] SKIP {key} ({os.path.basename(existing)}, {os.path.getsize(existing)} B)", flush=True)
            results["skipped"].append({"key": key, "path": existing, "bytes": os.path.getsize(existing)})
            continue

        if args.force:
            for ext in (".jpg", ".jpeg", ".png"):
                old_p = os.path.join(RAW_ART_DIR, f"{key}{ext}")
                if os.path.isfile(old_p):
                    os.remove(old_p)

        if need_sleep:
            pause = random.uniform(args.delay_min, args.delay_max)
            print(f"  [pace] waiting {pause:.1f}s before {key}...", flush=True)
            time.sleep(pause)

        print(f"[{idx}/{len(tasks)}] GEN  {key} ({task['aspect']}) - {task['label']} ...", flush=True)
        t0 = time.time()
        res = generate_single_asset(gflow_bin, child_env, project_id, task)
        elapsed = time.time() - t0
        need_sleep = True

        if res["ok"]:
            print(
                f"  [OK] {key} -> {os.path.basename(res['path'])} ({res['bytes']} B, {elapsed:.1f}s)",
                flush=True,
            )
            results["generated"].append({"key": key, "path": res["path"], "bytes": res["bytes"], "sec": round(elapsed, 1)})
        else:
            print(f"  [FAIL] {key}: {res['error']}", flush=True)
            results["failed"].append({"key": key, "error": res["error"]})

    print(json.dumps({
        "project_id": results["project_id"],
        "generatedCount": len(results["generated"]),
        "skippedCount": len(results["skipped"]),
        "failedCount": len(results["failed"]),
        "failed": results["failed"],
    }, ensure_ascii=False, indent=2), flush=True)

    if results["failed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
