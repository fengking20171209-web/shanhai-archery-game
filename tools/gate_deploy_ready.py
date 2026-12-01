import datetime
import fnmatch
import json
import os
import re
import subprocess
import sys
import wave
from PIL import Image


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_utf8_no_bom_json(rel_path):
    full = os.path.join(ROOT, rel_path)
    with open(full, "rb") as bf:
        raw_bytes = bf.read()
    if raw_bytes.startswith(b"\xef\xbb\xbf"):
        raise ValueError(f"UTF-8 BOM detected in {rel_path}")
    text = raw_bytes.decode("utf-8")
    return json.loads(text)


def check_all_core_modules():
    required_files = {
        "game.js": 200,
        "game.json": 4,
        "app.js": 15,
        "app.json": 10,
        "app.wxss": 20,
        "core/ReleaseConfig.js": 15,
        "core/DataRegistry.js": 40,
        "core/PlatformAdapter.js": 100,
        "core/ObjectPool.js": 80,
        "core/Ballistics.js": 130,
        "core/BossAI.js": 180,
        "core/LootEngine.js": 180,
        "core/SaveContract.js": 220,
        "core/AudioManager.js": 90,
        "core/AdGuard.js": 60,
        "core/AdManager.js": 80,
        "core/AssetLoader.js": 140,
        "core/AssetManifest.js": 80,
        "core/TowerController.js": 180,
        "core/StoryEngine.js": 120,
        "core/CampMinigames.js": 160,
        "core/CharacterProgression.js": 200,
        "core/MartialArts.js": 200,
        "core/QuestEngine.js": 180,
        "core/CampProfessions.js": 350,
        "core/OnlineSeedSync.js": 100,
        "core/GameClubManager.js": 60,
        "core/GodBowTrialPrologue.js": 60,
        "core/MeleeAttackVfxSystem.js": 120,
        "core/AutoEquipSystem.js": 70,
        "core/HuntingRenderer.js": 220,
        "core/HuntController.js": 200,
        "subpackages/pkg_art_hd/game.js": 10,
        "subpackages/pkg_audio/game.js": 10,
        "pkg_tavern/game.js": 8,
        "pkg_tavern/TavernSystem.js": 200,
        "pages/index/index.js": 450,
        "pages/index/index.wxml": 200,
        "pages/index/index.wxss": 220,
        "pages/index/index.json": 4,
        "tools/build_art_assets.py": 120,
        "tools/sync_webp_subpackages.py": 150,
        "tools/generate_shanhai_gflow.py": 150,
        "tools/generate_voices_tts.py": 100,
        "tools/serve_web_preview.py": 60,
    }
    stub_tokens = ["TO" + "DO", "FIX" + "ME", "待实现", "空函数桩"]
    details = {"lineCounts": {}, "errors": []}

    js_to_check = []
    for rel, min_lines in required_files.items():
        full = os.path.join(ROOT, rel)
        if not os.path.isfile(full):
            details["errors"].append(f"Missing {rel}")
            continue
        with open(full, "r", encoding="utf-8") as f:
            content = f.read()
        non_empty_lines = [ln for ln in content.splitlines() if ln.strip()]
        details["lineCounts"][rel] = len(non_empty_lines)
        if len(non_empty_lines) < min_lines:
            details["errors"].append(
                f"Insufficient non-empty lines in {rel}: {len(non_empty_lines)} < {min_lines}"
            )
        for tok in stub_tokens:
            if tok in content:
                details["errors"].append(f"Stub marker '{tok}' found in {rel}")

        if rel.endswith(".js"):
            js_to_check.append((rel, full))
        elif rel == "tools/build_art_assets.py":
            proc = subprocess.run(
                ["python", full, "--self-test"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                cwd=ROOT,
                timeout=20,
            )
            if proc.returncode != 0:
                details["errors"].append(f"build_art_assets self-test failed: {proc.stderr.strip() or proc.stdout.strip()}")
        elif rel.endswith(".py"):
            try:
                compile(content, full, "exec")
            except SyntaxError as py_err:
                details["errors"].append(f"Python syntax error in {rel}: {py_err}")

    if js_to_check:
        syntax_runner = (
            "const fs = require('fs'); const vm = require('vm'); "
            "const files = JSON.parse(process.argv[1]); "
            "const errs = []; "
            "for (const [rel, full] of files) { "
            "  try { new vm.Script(fs.readFileSync(full, 'utf8'), { filename: rel }); } "
            "  catch (e) { errs.push(rel + ': ' + (e && e.message ? e.message : String(e))); } "
            "} "
            "if (errs.length) { console.error(errs.join('\\n')); process.exit(1); }"
        )
        proc = subprocess.run(
            ["node", "-e", syntax_runner, json.dumps(js_to_check)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            cwd=ROOT,
            timeout=20,
        )
        if proc.returncode != 0:
            details["errors"].append(f"JS syntax check failed: {proc.stderr.strip() or proc.stdout.strip()}")

    return len(details["errors"]) == 0, details


def check_data_and_sfx():
    errors = []
    stats = {}
    try:
        scenes = read_utf8_no_bom_json("data/scenes_3acts.json")
        equip = read_utf8_no_bom_json("data/equipment_seed.json")
        chars = read_utf8_no_bom_json("data/characters_10.json")
        dlgs = read_utf8_no_bom_json("data/dialogues_v1.json")
        tower_cfg = read_utf8_no_bom_json("data/tower_10floors.json")
        _ = read_utf8_no_bom_json("project.config.json")
        _ = read_utf8_no_bom_json("app.json")
        if len(tower_cfg.get("floors", [])) != 10:
            errors.append(f"Expected 10 floors in data/tower_10floors.json, got {len(tower_cfg.get('floors', []))}")
        if not any(l.get("uniqueId") == "bow_xingtian_earthbreaker" for l in equip.get("legendaries", [])):
            errors.append("Missing 5th legendary bow_xingtian_earthbreaker in data/equipment_seed.json")
        receipt_webp = read_utf8_no_bom_json("operations/manifests/webp_subpackage_receipt.json")
        if receipt_webp.get("sourceVerifiedCount") != 41 or not receipt_webp.get("allMd5Matched"):
            errors.append("webp_subpackage_receipt.json must verify 41/41 WebP MD5 matches")

        acts = scenes.get("acts", [])
        monsters = scenes.get("monsters", [])
        bosses = scenes.get("bosses", [])
        uniques = equip.get("uniques", [])
        affixes = equip.get("affixPool", [])
        char_list = chars.get("characters", [])
        beauties = [c for c in char_list if c.get("group") == "five_beauties"]
        heroes = [c for c in char_list if c.get("group") == "five_heroes"]
        herb_entries = dlgs.get("baiZhiHerbarium", {}).get("entries", [])

        stats["actsCount"] = len(acts)
        stats["monstersCount"] = len(monsters)
        stats["bossesCount"] = len(bosses)
        stats["uniquesCount"] = len(uniques)
        stats["affixesCount"] = len(affixes)
        stats["charactersCount"] = len(char_list)
        stats["herbariumEntries"] = len(herb_entries)

        if len(acts) != 4:
            errors.append(f"Expected 4 acts, got {len(acts)}")
        if len(monsters) < 11:
            errors.append(f"Expected >= 11 monsters, got {len(monsters)}")
        if len(bosses) < 3:
            errors.append(f"Expected 3 bosses, got {len(bosses)}")
        if len(uniques) < 9:
            errors.append(f"Expected >= 9 uniques, got {len(uniques)}")
        if not any(u.get("uniqueId") == "u_chuanyun_bow" for u in uniques):
            errors.append("Missing signature unique u_chuanyun_bow")
        if len(affixes) < 7:
            errors.append(f"Expected >= 7 affixes, got {len(affixes)}")
        if len(char_list) != 10 or len(beauties) != 5 or len(heroes) != 5:
            errors.append("Expected 10 characters (5 beauties + 5 heroes)")
        for ch in char_list:
            stages = ch.get("bondStories", [])
            passives = ch.get("bondPassives", {})
            if len(stages) != 3:
                errors.append(f"Character {ch.get('id')} must have 3 bondStories stages")
            if not passives.get("confidant") or not passives.get("soulmate"):
                errors.append(f"Character {ch.get('id')} missing confidant/soulmate bondPassives")
        bonfire_pool = dlgs.get("bonfireNightTalks", {}).get("pool", [])
        if len(bonfire_pool) < 10:
            errors.append(f"Expected 10 bonfireNightTalks entries, got {len(bonfire_pool)}")
        for bf in bonfire_pool:
            opts = bf.get("options", [])
            if len(opts) < 2 or len(opts) > 3:
                errors.append(f"Bonfire {bf.get('charId')} must have 2~3 options")
        if len(herb_entries) != 8:
            errors.append(f"Expected 8 herbarium entries, got {len(herb_entries)}")
        bestiary_lore = scenes.get("bestiaryLore", [])
        if len(bestiary_lore) < 15:
            errors.append(f"Expected >= 15 bestiaryLore entries (11+ monsters + 3 bosses + Taotie), got {len(bestiary_lore)}")

        # [#7] 逐表深度强一致性比对 DataBundle.js 与 data/*.json，以及微信环境零 readFileSync 校验
        parity_script = r"""
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const bundle = require('./data/DataBundle');
const mapping = {
  scenes: 'scenes_3acts.json',
  equipment: 'equipment_seed.json',
  characters: 'characters_10.json',
  dialogues: 'dialogues_v1.json',
  tower: 'tower_10floors.json',
  quests: 'quests_5acts.json',
  professions: 'professions_v2.json'
};
for (const [key, fname] of Object.entries(mapping)) {
  const diskJson = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', fname), 'utf8'));
  assert.deepStrictEqual(bundle[key], diskJson, `DataBundle.${key} out of sync with data/${fname}`);
}
// 自证比对器可拦截漂移
const mutated = JSON.parse(JSON.stringify(bundle.scenes));
mutated.acts[0].name = '__DRIFT_PROBE__';
let driftCaught = false;
try {
  assert.deepStrictEqual(bundle.scenes, mutated);
} catch (e) {
  driftCaught = true;
}
assert.strictEqual(driftCaught, true, 'Deep parity check must detect JSON vs DataBundle drift');

// 验证 DataRegistry 在微信环境直接读 DataBundle，0 次 readFileSync 异常捕获
let wxReadFileCount = 0;
global.wx = {
  getFileSystemManager() {
    return {
      readFileSync() {
        wxReadFileCount += 1;
        throw new Error('Should not call readFileSync in WeChat runtime');
      }
    };
  }
};
delete require.cache[require.resolve('./core/DataRegistry')];
const WxDataRegistry = require('./core/DataRegistry');
const wxData = WxDataRegistry.getAllData();
assert.strictEqual(wxReadFileCount, 0, `Expected 0 wx readFileSync calls, got ${wxReadFileCount}`);
assert.deepStrictEqual(wxData.scenes, bundle.scenes);
assert.deepStrictEqual(wxData.equipment, bundle.equipment);
assert.deepStrictEqual(wxData.characters, bundle.characters);
assert.deepStrictEqual(wxData.dialogues, bundle.dialogues);
assert.deepStrictEqual(wxData.tower, bundle.tower);
assert.deepStrictEqual(wxData.quests, bundle.quests);
assert.deepStrictEqual(wxData.professions, bundle.professions);
delete global.wx;
delete require.cache[require.resolve('./core/DataRegistry')];
console.log(JSON.stringify({ parityTablesVerified: Object.keys(mapping).length, wxReadFileCount }));
"""
        proc_parity = subprocess.run(
            ["node", "-"],
            input=parity_script,
            capture_output=True,
            text=True,
            encoding="utf-8",
            cwd=ROOT,
        )
        if proc_parity.returncode != 0:
            errors.append(f"DataBundle parity/DataRegistry check failed: {proc_parity.stderr.strip() or proc_parity.stdout.strip()}")
        else:
            stats["dataBundleParity"] = json.loads(proc_parity.stdout.strip())
            dr_src_path = os.path.join(ROOT, "core", "DataRegistry.js")
            with open(dr_src_path, "r", encoding="utf-8") as drf:
                dr_src = drf.read()
            if "getFileSystemManager" in dr_src:
                errors.append("core/DataRegistry.js still contains legacy wx.getFileSystemManager fallback")
    except Exception as exc:
        errors.append(f"JSON validation failed: {exc}")

    sfx_names = [
        "bow_draw.wav",
        "arrow_shot.wav",
        "hit_meat.wav",
        "hit_crit.wav",
        "boss_roar.wav",
        "sky_beam.wav",
        "quiver_pickup.wav",
    ]
    total_sfx_bytes = 0
    for name in sfx_names:
        spath = os.path.join(ROOT, "assets_main", "sfx", name)
        if not os.path.isfile(spath) or os.path.getsize(spath) == 0:
            errors.append(f"Missing or empty SFX: {name}")
            continue
        sz = os.path.getsize(spath)
        total_sfx_bytes += sz
        with wave.open(spath, "rb") as wf:
            if wf.getnchannels() != 1 or wf.getsampwidth() != 2 or wf.getframerate() != 22050:
                errors.append(f"Unexpected WAV format in {name}")

    stats["totalSfxBytes"] = total_sfx_bytes
    if total_sfx_bytes >= 250 * 1024:
        errors.append(f"SFX total size {total_sfx_bytes} >= 250 KB")

    bgm_names = ["bgm_camp.mp3", "bgm_act1.mp3"]
    total_bgm_bytes = 0
    bgm_sizes = {}
    for bname in bgm_names:
        bpath = os.path.join(ROOT, "assets_main", "bgm", bname)
        if not os.path.isfile(bpath) or os.path.getsize(bpath) == 0:
            errors.append(f"Missing or empty main BGM: assets_main/bgm/{bname}")
            continue
        bsz = os.path.getsize(bpath)
        total_bgm_bytes += bsz
        bgm_sizes[bname] = {"bytes": bsz, "kb": round(bsz / 1024, 2)}
    stats["totalBgmBytes"] = total_bgm_bytes
    stats["totalBgmKB"] = round(total_bgm_bytes / 1024, 2)
    stats["bgmFiles"] = bgm_sizes
    if total_bgm_bytes > 450 * 1024:
        errors.append(f"Main BGM total size {round(total_bgm_bytes / 1024, 2)} KB exceeds 450 KB budget")

    sub_audio_expected = [
        "bgm_act2.mp3",
        "bgm_act3.mp3",
        "bgm_boss.mp3",
        "bgm_tower_climb.mp3",
        "bgm_tower_gauntlet.mp3",
        "bgm_tower_baal.mp3",
        "stinger_boss_drum.mp3",
        "stinger_tower_clear.mp3",
        "stinger_settlement.mp3",
        "sfx_levelup_bangqing.wav",
    ]
    sub_audio_bytes = 0
    for sa_name in sub_audio_expected:
        sap = os.path.join(ROOT, "subpackages", "pkg_audio", sa_name)
        if not os.path.isfile(sap) or os.path.getsize(sap) == 0:
            errors.append(f"Missing or empty subpackage audio: subpackages/pkg_audio/{sa_name}")
            continue
        sub_audio_bytes += os.path.getsize(sap)
    stats["subAudioBytes"] = sub_audio_bytes
    stats["subAudioKB"] = round(sub_audio_bytes / 1024, 2)

    # 校验 core/AssetLoader.js 中全部 54 张 WebP 实测宽高 100% 同步且无白底角标/边缘渗边
    try:
        proc_reg = subprocess.run(
            ["node", "-e", "console.log(JSON.stringify(require('./core/AssetLoader').ASSET_REGISTRY))"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            cwd=ROOT,
        )
        if proc_reg.returncode != 0:
            errors.append(f"Failed to load core/AssetLoader.js ASSET_REGISTRY: {proc_reg.stderr.strip()}")
        else:
            reg = json.loads(proc_reg.stdout)
            stats["webpRegistryCount"] = len(reg)
            if len(reg) != 54:
                errors.append(f"Expected 54 entries in ASSET_REGISTRY, got {len(reg)}")
            dim_mismatches = []
            white_corner_hits = []
            for key, spec in reg.items():
                rel_p = spec.get("path", "")
                abs_p = os.path.join(ROOT, rel_p.replace("/", os.sep))
                if not os.path.isfile(abs_p):
                    errors.append(f"Missing registered WebP: {rel_p}")
                    continue
                with Image.open(abs_p) as im:
                    rgba = im.convert("RGBA")
                    aw, ah = rgba.size
                    if aw != int(spec.get("width", -1)) or ah != int(spec.get("height", -1)):
                        dim_mismatches.append(f"{key}: disk={aw}x{ah} vs registry={spec.get('width')}x{spec.get('height')}")
                    if spec.get("category") not in ("bg", "ui"):
                        corners = [rgba.getpixel(p) for p in ((0, 0), (aw - 1, 0), (0, ah - 1), (aw - 1, ah - 1))]
                        if any(c[3] > 240 and min(c[:3]) > 235 for c in corners):
                            white_corner_hits.append(f"{key}: {corners}")
                        if key == "hero_lao_hu":
                            if any(c[3] > 20 for c in corners):
                                errors.append(f"hero_lao_hu.webp retains opaque corner pixel(s): {corners}")
            if dim_mismatches:
                errors.append("ASSET_REGISTRY dimension mismatch(es): " + "; ".join(dim_mismatches[:8]))
            if white_corner_hits:
                errors.append("Opaque white corner(s) detected: " + "; ".join(white_corner_hits[:8]))
    except Exception as reg_exc:
        errors.append(f"ASSET_REGISTRY WebP audit failed: {reg_exc}")

    return len(errors) == 0, {"stats": stats, "errors": errors}


def check_zero_ugc_and_copy():
    ugc_forbidden = [
        "<" + "input",
        "<" + "textarea",
        "editable:" + " true",
        "editable:" + "true",
    ]
    gore_forbidden = ["飙" + "血", "碎" + "尸", "斩" + "首", "血" + "浆", "虐" + "杀"]
    hits = []

    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in (".git", "node_modules")]
        for fname in filenames:
            if not fname.endswith((".wxml", ".js", ".json", ".wxss", ".html", ".md", ".py")):
                continue
            fpath = os.path.join(dirpath, fname)
            rel = os.path.relpath(fpath, ROOT).replace("\\", "/")
            if rel.startswith("pkg_loot/icons_3d/"):
                continue
            with open(fpath, "r", encoding="utf-8") as f:
                text = f.read()
            for tok in ugc_forbidden + gore_forbidden:
                if tok in text:
                    hits.append(f"{rel}: matched '{tok}'")

    # 校验首屏标题纯中文《山海猎魂录》不带版本号，难度与郑庖丁与古渡鱼篓齐备
    wxml_path = os.path.join(ROOT, "pages", "index", "index.wxml")
    with open(wxml_path, "r", encoding="utf-8") as wf:
        wxml_text = wf.read()
    if "<text class=\"brand-title\">《山海猎魂录》</text>" not in wxml_text:
        hits.append("pages/index/index.wxml: missing pure Chinese brand title 《山海猎魂录》")
    if "v{{version}}" in wxml_text or "{{version}}" in wxml_text:
        hits.append("pages/index/index.wxml: version string must not be rendered on home screen")
    for req_label in ("凡境", "劫境", "绝境", "郑庖丁", "古渡鱼篓", "炉火百炼", "庖丁解兽", "文武煎茶", "山海兽谱"):
        if req_label not in wxml_text:
            hits.append(f"pages/index/index.wxml: missing required label '{req_label}'")

    # 校验猎场侠客援手横幅不遮挡视野（禁用全屏居中遮罩弹窗、强制 pointer-events: none 与 64x64 圆印头像槽位、完整分母格式）
    if 'wx:if="{{outOfArrowsPrompt}}"' in wxml_text and 'modal-mask' in wxml_text.split('wx:if="{{outOfArrowsPrompt}}"')[0][-80:]:
        hits.append("pages/index/index.wxml: outOfArrowsPrompt must not use center-blocking modal-mask")
    if "hero-assist-banner" not in wxml_text:
        hits.append("pages/index/index.wxml: missing top-left non-blocking hero-assist-banner")
    wxss_path = os.path.join(ROOT, "pages", "index", "index.wxss")
    with open(wxss_path, "r", encoding="utf-8") as xwf:
        wxss_text = xwf.read()
    m_banner_css = re.search(r"\.hero-assist-banner\s*\{([^}]*)\}", wxss_text)
    if not m_banner_css or "pointer-events: none" not in m_banner_css.group(1):
        hits.append("pages/index/index.wxss: .hero-assist-banner must enforce pointer-events: none")
    if "width: 64px" not in wxss_text or "height: 64px" not in wxss_text:
        hits.append("pages/index/index.wxss: missing 64x64 (64px) round seal avatar slot for hero-assist-banner")
    idx_js_path = os.path.join(ROOT, "pages", "index", "index.js")
    with open(idx_js_path, "r", encoding="utf-8") as ijf:
        idx_js_text = ijf.read()
    if ".slice(0, 26)" in idx_js_text:
        hits.append("pages/index/index.js: showToast must not truncate assist message at 26 chars")

    # 扫描 pages/、core/、data/ 面向玩家的字符串：零英文夹杂、零敏感词（恶魔/地狱/屠户/流血/扣血）
    audit_sensitive = [
        "恶" + "魔", "地" + "狱", "屠" + "户", "流" + "血", "扣" + "血", "血" + "量",
        "鲜" + "血淋漓", "断" + "肢", "杀" + "戮", "邪" + "教", "活人" + "献祭", "鬼魂" + "索命",
        "赌", "赌" + "坊", "赌" + "场", "骰" + "宝", "庄" + "家", "闲" + "家",
        "押" + "注", "下" + "注", "筹" + "码", "赔" + "率", "豹子" + "通杀", "翻" + "本",
    ]

    # 1) WXML 可见文本节点检查（先整体剥除多行标签，再检查节点文本与条件渲染分支字面量）
    wxml_nc = re.sub(r"<!--[\s\S]*?-->", "", wxml_text)
    wxml_no_tags = re.sub(r"<[^>]+>", "\n", wxml_nc)
    for idx, seg in enumerate(wxml_no_tags.splitlines(), 1):
        # 提取三元分支输出字面量（? '...' : '...'）以及含中文的字符串字面量
        ternary_outs = re.findall(r"[?:]\s*'([^']*)'", seg)
        zh_lits = [s for s in re.findall(r"'([^']*)'", seg) if re.search(r"[\u4e00-\u9fff]", s)]
        plain = re.sub(r"\{\{[^}]*\}\}", " ", seg).strip()
        combined = " ".join([plain] + ternary_outs + zh_lits).strip()
        if not combined:
            continue
        if re.search(r"[A-Za-z]", combined):
            hits.append(f"pages/index/index.wxml:seg{idx}: English in player UI text -> {combined}")
        for sw in audit_sensitive:
            if sw in combined:
                hits.append(f"pages/index/index.wxml:seg{idx}: sensitive word '{sw}' -> {combined}")

    # 2) data/*.json 含中文展示字段检查
    for jname in ("scenes_3acts.json", "equipment_seed.json", "characters_10.json", "dialogues_v1.json", "tower_10floors.json", "quests_5acts.json", "professions_v2.json"):
        jdata = read_utf8_no_bom_json(f"data/{jname}")

        def walk_json(obj, jpath=""):
            if isinstance(obj, dict):
                for k, v in obj.items():
                    walk_json(v, f"{jpath}.{k}")
            elif isinstance(obj, list):
                for i, v in enumerate(obj):
                    walk_json(v, f"{jpath}[{i}]")
            elif isinstance(obj, str) and re.search(r"[\u4e00-\u9fff]", obj):
                if re.search(r"[A-Za-z]", obj):
                    hits.append(f"data/{jname}{jpath}: English in Chinese copy -> {obj}")
                for sw in audit_sensitive:
                    if sw in obj:
                        hits.append(f"data/{jname}{jpath}: sensitive word '{sw}' -> {obj}")

        walk_json(jdata)

    # 3) core/、pages/、data/*.js、subpackages/**/*.js 与根目录 game.js 字符串字面量（零英文、零敏感词）及小游戏全文件零浏览器关键字守卫（含代码注释）
    js_scan_files = [os.path.join(ROOT, "game.js")]
    for scan_dir in ("core", "pages", "subpackages", "pkg_tavern", "pkg_loot"):
        full_sd = os.path.join(ROOT, scan_dir)
        if not os.path.isdir(full_sd):
            continue
        for dp, _, fns in os.walk(full_sd):
            for fn in fns:
                if fn.endswith(".js"):
                    js_scan_files.append(os.path.join(dp, fn))
    runtime_js_files = [os.path.join(ROOT, "game.js"), os.path.join(ROOT, "data", "DataBundle.js")]
    for scan_dir in ("core", "subpackages", "pkg_tavern", "pkg_loot"):
        full_sd = os.path.join(ROOT, scan_dir)
        if os.path.isdir(full_sd):
            for dp, _, fns in os.walk(full_sd):
                for fn in fns:
                    if fn.endswith(".js"):
                        runtime_js_files.append(os.path.join(dp, fn))
    dom_forbidden_re = re.compile(r"\b(document|window|HTMLElement|localStorage|sessionStorage|alert)\b")
    for rfp in runtime_js_files:
        if not os.path.isfile(rfp):
            continue
        rel_rjs = os.path.relpath(rfp, ROOT).replace("\\", "/")
        with open(rfp, "r", encoding="utf-8") as rjf:
            raw_rsrc = rjf.read()
        for idx, raw_ln in enumerate(raw_rsrc.splitlines(), 1):
            m_dom_full = dom_forbidden_re.search(raw_ln)
            if m_dom_full:
                hits.append(f"{rel_rjs}:{idx}: forbidden browser keyword '{m_dom_full.group(1)}' in packaged runtime JS (including comments)")

    for fp in js_scan_files:
        if not os.path.isfile(fp):
            continue
        rel_js = os.path.relpath(fp, ROOT).replace("\\", "/")
        with open(fp, "r", encoding="utf-8") as jf:
            js_src = jf.read()
        js_nc = re.sub(r"/\*[\s\S]*?\*/", lambda m: "\n" * m.group(0).count("\n"), js_src)
        for idx, ln in enumerate(js_nc.splitlines(), 1):
            ln_nc = re.sub(r"//.*$", "", ln)
            for m in re.finditer(r"(`[^`]*`|'[^']*'|\"[^\"]*\")", ln_nc):
                raw_lit = m.group(0)[1:-1]
                clean_lit = re.sub(r"\$\{[^}]*\}", "", raw_lit)
                if re.search(r"[\u4e00-\u9fff]", clean_lit):
                    if re.search(r"[A-Za-z]", clean_lit):
                        hits.append(f"{rel_js}:{idx}: English in Chinese JS literal -> {clean_lit}")
                    for sw in audit_sensitive:
                        if sw in clean_lit:
                            hits.append(f"{rel_js}:{idx}: sensitive word '{sw}' -> {clean_lit}")

    # 4) data/DataBundle.js 字符串字面量检查（词法安全剥离 /*...*/ 与 //... 注释，避免误伤注释，确保零英文与敏感词）
    bundle_path = os.path.join(ROOT, "data", "DataBundle.js")
    with open(bundle_path, "r", encoding="utf-8") as bf:
        bundle_src = bf.read()
    js_tok_re = re.compile(
        r'("(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|`(?:\\.|[^`\\])*`|/\*[\s\S]*?\*/|//[^\n]*)'
    )
    banned_player_tokens = ("Lv.", "HP", "Crit", "Buff", "MF", "Boss", "60.0s")
    line_no = 1
    last_pos = 0
    for tok_m in js_tok_re.finditer(bundle_src):
        line_no += bundle_src.count("\n", last_pos, tok_m.start())
        tok = tok_m.group(0)
        last_pos = tok_m.end()
        if tok.startswith("/*") or tok.startswith("//"):
            line_no += tok.count("\n")
            continue
        raw_lit = tok[1:-1]
        clean_lit = re.sub(r"\$\{[^}]*\}", "", raw_lit)
        if re.search(r"[\u4e00-\u9fff]", clean_lit):
            if re.search(r"[A-Za-z]", clean_lit):
                hits.append(f"data/DataBundle.js:{line_no}: English in Chinese JS literal -> {clean_lit}")
            for btok in banned_player_tokens:
                if btok in clean_lit:
                    hits.append(f"data/DataBundle.js:{line_no}: banned English token '{btok}' -> {clean_lit}")
            for sw in audit_sensitive:
                if sw in clean_lit:
                    hits.append(f"data/DataBundle.js:{line_no}: sensitive word '{sw}' -> {clean_lit}")
        line_no += tok.count("\n")

    # 5) 窄屏单行保高、营地防遮挡、猎场防叠压保坐标与底部触摸透传守卫
    if "@media (max-width: 374px)" not in wxss_text:
        hits.append("pages/index/index.wxss: missing @media (max-width: 374px) narrow-screen adaptation")
    if "font-variant-numeric: tabular-nums" not in wxss_text:
        hits.append("pages/index/index.wxss: missing font-variant-numeric: tabular-nums for HUD numbers")
    if "capsuleRightReserve" not in wxml_text:
        hits.append("pages/index/index.wxml: .camp-topbar must bind capsuleRightReserve for capsule clearance")
    if "campBottomPadPx" not in wxml_text:
        hits.append("pages/index/index.wxml: .building-grid must bind campBottomPadPx for bottom clearance")

    def extract_css_block(selector_pattern):
        m_css = re.search(selector_pattern + r"\s*\{([^}]*)\}", wxss_text)
        return m_css.group(1) if m_css else ""

    if "white-space: nowrap" not in extract_css_block(r"\.brand-title"):
        hits.append("pages/index/index.wxss: .brand-title must enforce white-space: nowrap")
    hud_row_css = extract_css_block(r"\.hud-row")
    if "flex-wrap: nowrap" not in hud_row_css or "white-space: nowrap" not in hud_row_css:
        hits.append("pages/index/index.wxss: .hud-row must enforce flex-wrap: nowrap and white-space: nowrap")
    hunt_canvas_css = extract_css_block(r"\.hunt-canvas")
    if "width: 100vw" not in hunt_canvas_css or "height: 100vh" not in hunt_canvas_css:
        hits.append("pages/index/index.wxss: .hunt-canvas must preserve width: 100vw and height: 100vh")
    for abs_cls in (".hunt-hud-top", ".hero-assist-banner", ".hunt-hud-bottom", ".hunt-refill-dock"):
        blk = extract_css_block(re.escape(abs_cls))
        if "position: absolute" not in blk or "position: relative" in blk:
            hits.append(f"pages/index/index.wxss: {abs_cls} must keep position: absolute (never relative)")
    for pe_none_cls in (".hunt-hud-bottom", ".hunt-refill-dock"):
        blk = extract_css_block(re.escape(pe_none_cls))
        if "pointer-events: none" not in blk:
            hits.append(f"pages/index/index.wxss: {pe_none_cls} must enforce pointer-events: none")
    for pe_auto_cls in (".focus-touch-btn", ".hud-dock-btn"):
        blk = extract_css_block(re.escape(pe_auto_cls))
        if "pointer-events: auto" not in blk:
            hits.append(f"pages/index/index.wxss: {pe_auto_cls} must enforce pointer-events: auto")
    for old_wxss_tok in ("margin-top: 58rpx", "bottom: 168rpx", "bottom: 34rpx"):
        if old_wxss_tok in wxss_text:
            hits.append(f"pages/index/index.wxss: legacy hardcoded overlap '{old_wxss_tok}' must be removed")
    if "safeTop + 74" in wxml_text:
        hits.append("pages/index/index.wxml: legacy hardcoded 'safeTop + 74' must be replaced by hudAssistBannerTop")
    if "safeTop + 42" in idx_js_text:
        hits.append("pages/index/index.js: legacy hardcoded 'safeTop + 42' must be replaced by hudWindVaneY")

    return len(hits) == 0, {"violations": hits}


def check_main_package_budget():
    proj = read_utf8_no_bom_json("project.config.json")
    ignore_rules = proj.get("packOptions", {}).get("ignore", [])
    ignored_folders = {r["value"].strip("/") for r in ignore_rules if r.get("type") == "folder"}
    ignored_files = {r["value"] for r in ignore_rules if r.get("type") == "file"}
    ignored_globs = [r["value"] for r in ignore_rules if r.get("type") == "glob"]

    required_ignored_folders = {"tools", "operations", "governance", ".agents", "docs", "assets_source"}
    errors = []
    missing_ignores = required_ignored_folders - ignored_folders
    if missing_ignores:
        errors.append(f"Missing packOptions.ignore folders: {sorted(missing_ignores)}")
    if "*.md" not in ignored_globs:
        errors.append("Missing *.md in packOptions.ignore")
    for req_glob in ("tools/**", "raw_art/**", "assets_source/**", "operations/**", "governance/**"):
        if req_glob not in ignored_globs:
            errors.append(f"Missing {req_glob} in packOptions.ignore")
    if "data/*.json" not in ignored_globs:
        errors.append("Missing data/*.json in packOptions.ignore for main package slimming")
    if ".env" not in ignored_files:
        errors.append("Missing .env in packOptions.ignore to prevent leaking tokens into WeChat package")
    if ".env.*" not in ignored_globs:
        errors.append("Missing .env.* in packOptions.ignore to prevent leaking environment files")

    game_cfg = read_utf8_no_bom_json("game.json")
    subpkg_list = game_cfg.get("subpackages", [])
    subpkg_roots = {sp.get("name"): sp.get("root", "").strip("/") for sp in subpkg_list}
    for req_sp in ("pkg_art_hd", "pkg_audio", "pkg_tavern", "pkg_loot"):
        if req_sp not in subpkg_roots:
            errors.append(f"Missing subpackage '{req_sp}' in game.json")

    excluded_data_json_bytes = 0
    for jname in ("scenes_3acts.json", "equipment_seed.json", "characters_10.json", "dialogues_v1.json", "tower_10floors.json", "quests_5acts.json", "professions_v2.json"):
        jp = os.path.join(ROOT, "data", jname)
        if os.path.isfile(jp):
            excluded_data_json_bytes += os.path.getsize(jp)

    allowed_suffixes = {".js", ".json", ".png", ".webp", ".mp3", ".wav"}
    packaged_bytes = 0
    packaged_files = []
    subpkg_bytes_map = {name: 0 for name in subpkg_roots}
    subpkg_count_map = {name: 0 for name in subpkg_roots}
    art_webp_bytes = 0
    art_webp_count = 0
    sfx_wav_bytes = 0
    sfx_wav_count = 0
    bgm_mp3_bytes = 0
    bgm_mp3_count = 0
    voices_mp3_bytes = 0
    voices_mp3_count = 0
    code_and_data_bytes = 0
    code_and_data_count = 0

    for dirpath, dirnames, filenames in os.walk(ROOT):
        rel_dir = os.path.relpath(dirpath, ROOT).replace("\\", "/")
        if rel_dir == ".":
            rel_dir = ""

        pruned = []
        for d in dirnames:
            if d in (".git", "node_modules"):
                continue
            top_seg = d if not rel_dir else rel_dir.split("/")[0]
            if d in ignored_folders or top_seg in ignored_folders:
                continue
            pruned.append(d)
        dirnames[:] = pruned

        for fname in filenames:
            if fname.startswith("."):
                continue
            rel_file = f"{rel_dir}/{fname}" if rel_dir else fname
            if rel_file in ignored_files or fname in ignored_files:
                continue
            if any(fnmatch.fnmatch(fname, g) or fnmatch.fnmatch(rel_file, g) for g in ignored_globs):
                continue

            full_p = os.path.join(dirpath, fname)
            sz = os.path.getsize(full_p)
            ext = os.path.splitext(fname)[1].lower()
            if ext not in allowed_suffixes:
                errors.append(f"Suffix '{ext}' not in WeChat Mini Game whitelist: {rel_file}")
            if fname.endswith((".psd", ".flac")):
                errors.append(f"Forbidden asset format in package: {rel_file}")

            matched_sp = None
            for sp_name, sp_root in subpkg_roots.items():
                if sp_root and (rel_file == sp_root or rel_file.startswith(sp_root + "/")):
                    matched_sp = sp_name
                    break

            if matched_sp:
                subpkg_bytes_map[matched_sp] += sz
                subpkg_count_map[matched_sp] += 1
                continue

            packaged_bytes += sz
            packaged_files.append((rel_file, sz))

            if ext == ".wav":
                if not rel_file.startswith("assets_main/sfx/"):
                    errors.append(f"Stray wav outside assets_main/sfx/: {rel_file}")
                sfx_wav_bytes += sz
                sfx_wav_count += 1
            elif ext in (".webp", ".png"):
                art_webp_bytes += sz
                art_webp_count += 1
            elif ext == ".mp3":
                if rel_file.startswith("assets_main/bgm/"):
                    bgm_mp3_bytes += sz
                    bgm_mp3_count += 1
                elif rel_file.startswith("assets_main/voices/") or rel_file.startswith("assets/voices/"):
                    voices_mp3_bytes += sz
                    voices_mp3_count += 1
                else:
                    errors.append(f"Stray mp3 outside bgm/voices directory: {rel_file}")
                    voices_mp3_bytes += sz
                    voices_mp3_count += 1
            else:
                code_and_data_bytes += sz
                code_and_data_count += 1

    packaged_names = {rel_f for rel_f, _ in packaged_files}
    if "game.js" not in packaged_names:
        errors.append("game.js must remain in main package for WeChat Mini Game entry")
    if "data/DataBundle.js" not in packaged_names:
        errors.append("data/DataBundle.js must remain in main package")
    if "game.json" not in packaged_names:
        errors.append("game.json must remain in main package for WeChat Mini Game mode")
    leaked_preview = sorted(
        rel_f for rel_f in packaged_names
        if rel_f.endswith((".html", ".py")) or rel_f.startswith(("tools/", "raw_art/", "assets_source/", "operations/", "governance/"))
    )
    if leaked_preview:
        errors.append(f"Preview/dev/source files leaked into Mini Game package: {leaked_preview}")
    leaked_data_json = sorted(rel_f for rel_f in packaged_names if rel_f.startswith("data/") and rel_f.endswith(".json"))
    if leaked_data_json:
        errors.append(f"Redundant data/*.json still packaged: {leaked_data_json}")

    total_all_packages_bytes = packaged_bytes + sum(subpkg_bytes_map.values())
    safety_limit_bytes = int(2.5 * 1024 * 1024)
    hard_redline_bytes = 4 * 1024 * 1024
    total_hard_limit_bytes = 30 * 1024 * 1024
    if packaged_bytes > hard_redline_bytes:
        errors.append(f"Main package {packaged_bytes} bytes > 4 MB WeChat Mini Game hard redline ({hard_redline_bytes})")
    if packaged_bytes > safety_limit_bytes:
        errors.append(f"Main package {round(packaged_bytes / 1024, 2)} KB exceeds 2.5 MB safety line ({safety_limit_bytes} bytes)")
    if total_all_packages_bytes > total_hard_limit_bytes:
        errors.append(f"Total main+subpackages {round(total_all_packages_bytes / (1024 * 1024), 3)} MB exceeds 30 MB WeChat hard limit")
    if bgm_mp3_bytes > 450 * 1024:
        errors.append(f"Main BGM MP3 total {round(bgm_mp3_bytes / 1024, 2)} KB exceeds 450 KB budget")
    if voices_mp3_bytes > 200 * 1024:
        errors.append(f"Voices MP3 total {round(voices_mp3_bytes / 1024, 2)} KB exceeds 200 KB budget")
    for sp_name in ("pkg_loot", "pkg_tavern", "pkg_audio"):
        sp_bytes = subpkg_bytes_map.get(sp_name, 0)
        if sp_bytes > 2048 * 1024:
            errors.append(f"Subpackage {sp_name} {round(sp_bytes / 1024, 2)} KB exceeds 2048 KB (2 MB) budget")

    return len(errors) == 0, {
        "packagedBytes": packaged_bytes,
        "packagedKB": round(packaged_bytes / 1024, 2),
        "packagedMB": round(packaged_bytes / (1024 * 1024), 3),
        "totalAllPackagesBytes": total_all_packages_bytes,
        "totalAllPackagesMB": round(total_all_packages_bytes / (1024 * 1024), 3),
        "subpackages": {
            sp_name: {
                "count": subpkg_count_map[sp_name],
                "bytes": subpkg_bytes_map[sp_name],
                "kb": round(subpkg_bytes_map[sp_name] / 1024, 2),
                "mb": round(subpkg_bytes_map[sp_name] / (1024 * 1024), 3),
            }
            for sp_name in subpkg_roots
        },
        "safetyLimitMB": 2.5,
        "hardRedlineMB": 4.0,
        "totalLimitMB": 30.0,
        "breakdown": {
            "codeAndData": {"count": code_and_data_count, "bytes": code_and_data_bytes, "kb": round(code_and_data_bytes / 1024, 2)},
            "artPng": {"count": art_webp_count, "bytes": art_webp_bytes, "kb": round(art_webp_bytes / 1024, 2)},
            "sfxWav": {"count": sfx_wav_count, "bytes": sfx_wav_bytes, "kb": round(sfx_wav_bytes / 1024, 2)},
            "bgmMp3": {"count": bgm_mp3_count, "bytes": bgm_mp3_bytes, "kb": round(bgm_mp3_bytes / 1024, 2)},
            "voicesMp3": {"count": voices_mp3_count, "bytes": voices_mp3_bytes, "kb": round(voices_mp3_bytes / 1024, 2)},
        },
        "excludedDataJsonBytes": excluded_data_json_bytes,
        "excludedDataJsonKB": round(excluded_data_json_bytes / 1024, 2),
        "packagedFileCount": len(packaged_files),
        "errors": errors,
    }


def check_save_and_loot_unit_tests():
    node_script = r"""
const assert = require('assert');
const SaveContract = require('./core/SaveContract');
const LootEngine = require('./core/LootEngine');
const Ballistics = require('./core/Ballistics');
const BossAI = require('./core/BossAI');
const DataRegistry = require('./core/DataRegistry');

// 1. 验证 V2.0 五色品质顺序判定（凡境支持掉落魔法/亮金/套装/暗金）
let normalUniques = 0;
let normalNonWhite = 0;
const bearBoss = DataRegistry.getScenes().bosses[0];
for (let i = 0; i < 1000; i += 1) {
  const res = LootEngine.rollKillDrops({
    target: bearBoss,
    isBoss: true,
    difficulty: 'normal',
    totalMF: 150,
    unlockedBlueprints: []
  });
  if (res.equipment.rarity === 'unique') normalUniques += 1;
  if (res.equipment.rarity !== 'white') normalNonWhite += 1;
}
assert(normalNonWhite > 50, 'V2.0 Normal realm must drop magic/rare/set/unique items');

// 2. 验证暗黑2寻宝递减公式与地狱难度掉率及高段位灵符
const eff250 = LootEngine.computeEffectiveMF(250);
assert.strictEqual(eff250.uniqueMF, 125, 'Unique MF at 250 must be 125');
const eff600 = LootEngine.computeEffectiveMF(600);
assert.strictEqual(eff600.rareMF, 300, 'Rare MF at 600 must be 300');

let hellZeroMfUniques = 0;
let hellHighMfUniques = 0;
let seedA = 1234567;
const detRngA = () => { seedA = (seedA * 16807) % 2147483647; return (seedA - 1) / 2147483646; };
let seedB = 1234567;
const detRngB = () => { seedB = (seedB * 16807) % 2147483647; return (seedB - 1) / 2147483646; };

for (let i = 0; i < 4000; i += 1) {
  if (LootEngine.rollEquipmentRarity('hell', 0, detRngA) === 'unique') hellZeroMfUniques += 1;
  if (LootEngine.rollEquipmentRarity('hell', 300, detRngB) === 'unique') hellHighMfUniques += 1;
}
assert(hellHighMfUniques > hellZeroMfUniques, 'Hell high MF must yield more uniques than 0 MF');

for (let i = 0; i < 200; i += 1) {
  const ch = LootEngine.rollCharmDrop('hell');
  if (ch) {
    if (ch.charmType === 'small_charm') assert(ch.mf >= 5 && ch.mf <= 7, 'Hell SC must roll upper range 5..7');
    if (ch.charmType === 'large_charm') assert(ch.mf >= 4 && ch.mf <= 6, 'Hell BC must roll upper range 4..6');
  }
}

// 3. 验证普通难度魔法/暗金与护身符封印不丢失，切回地狱立即恢复；验证双持轻弩与弓挂箭囊
const save = SaveContract.createDefaultSave();
const chuanyun = LootEngine.generateEquipmentByRarity('unique', 'hell', 'u_chuanyun_bow', () => 0.1);
save.bagEquipment.push(chuanyun);
SaveContract.equipFromBag(save, chuanyun.instanceId, false);
save.charms.smallEquipped.push({ charmId: 't_sc', charmType: 'small_charm', name: '测试小符', mf: 7, atk: 2 });

SaveContract.setDifficulty(save, 'normal');
const normStats = SaveContract.computeEffectiveStats(save);
assert(normStats.mf >= 27, 'V2.0 Normal realm must preserve unique + charm MF without sealing');
assert.strictEqual(normStats.slotStates.mainHand.sealed, false, 'V2.0 Normal realm must not seal unique bow');
assert.strictEqual(normStats.resistPenalty, 0, 'V2.0 Normal realm resist penalty must be 0');
assert.strictEqual(save.equipped.mainHand.templateId, 'u_chuanyun_bow', 'Equipped bow must remain intact');
assert.strictEqual(save.equipped.offHand.subType, 'quiver', 'Two-hand bow + quiver must remain compatible');

SaveContract.setDifficulty(save, 'hell');
const hellStats = SaveContract.computeEffectiveStats(save);
assert(hellStats.mf >= 27, 'Hell must retain unique + charm MF');
assert.strictEqual(hellStats.resistPenalty, -85, 'V2.0 Hell realm resist penalty must be -85');
assert.strictEqual(hellStats.slotStates.mainHand.sealed, false);

// 验证单手轻弩双持
const hx1 = { instanceId: 'hx1', name: '手弩甲', slot: 'mainHand', subType: 'hand_crossbow', rarity: 'rare', stats: { atk: 20 } };
const hx2 = { instanceId: 'hx2', name: '手弩乙', slot: 'mainHand', subType: 'hand_crossbow', rarity: 'rare', stats: { atk: 22 } };
save.bagEquipment.push(hx1, hx2);
SaveContract.equipFromBag(save, 'hx1', false);
SaveContract.equipFromBag(save, 'hx2', true);
assert.strictEqual(save.equipped.mainHand.instanceId, 'hx1');
assert.strictEqual(save.equipped.offHand.instanceId, 'hx2');

// 4. 验证苏月娘御膳冰窖跨游戏存档契约 guofeng_matrix_save_v1
save.materials.meat_boss_paw = 3;
const dep = SaveContract.depositMeatsToIceCellar(save, 'meat_boss_paw');
assert.strictEqual(dep.movedTotal, 3);
const pawRow = dep.cellar.find((r) => r.itemId === 'meat_boss_paw');
assert(pawRow, 'Matrix cellar must contain meat_boss_paw');
assert.strictEqual(pawRow.sourceGame, 'shanhai_archery');
assert.strictEqual(pawRow.qty, 3);
assert(typeof pawRow.name === 'string' && pawRow.name.length > 0);
assert(typeof pawRow.rarity === 'string' && pawRow.rarity.length > 0);
assert(typeof pawRow.updatedAt === 'string' && pawRow.updatedAt.includes('+08:00'));

// 5. 验证赤焰巨野人瞄准超 0.9s 自动侧滚闪避 & 射碎飞石破招硬直
const yetiCfg = DataRegistry.getScenes().bosses.find((b) => b.id === 'flame_yeti_king');
const yeti = BossAI.createBossInstance(yetiCfg, 'hell', 375, 812);
yeti.phase = 'patrol';
const lockAim = { isAiming: true, crosshairX: yeti.x, crosshairY: yeti.y };
const evRes = BossAI.updateBossAI(yeti, 0.95, { canvasWidth: 375, canvasHeight: 812, aimState: lockAim, playerStats: hellStats });
assert.strictEqual(evRes.evadeTriggered, true, 'Yeti must roll-evade when locked > 0.9s');

yeti.boulder.active = true;
assert.strictEqual(BossAI.shatterBossBoulder(yeti), true);
assert.strictEqual(yeti.phase, 'staggered');

// 6. 验证暗黑式破甲伤害公式保底 >= 1 与 2.2x 暴击
const minDmg = Ballistics.computeHitDamage({ atk: 5, armorPen: 0, critBonus: 0 }, 99, 1.0, false);
assert.strictEqual(minDmg, 1);
const critDmg = Ballistics.computeHitDamage({ atk: 30, armorPen: 5, critBonus: 0 }, 15, 1.0, true);
assert(critDmg >= 40);

// 7. 验证第40重终极首领「吞天饕餮」三阶段战斗机制、旋涡吸箭偏折与高寻宝掉落
const HuntingRenderer = require('./core/HuntingRenderer');
const ObjectPool = require('./core/ObjectPool');
const taotieCfg = DataRegistry.getScenes().bosses.find((b) => b.id === 'taotie_world_boss');
assert(taotieCfg && taotieCfg.aiPattern === 'taotie_tri_phase', 'Missing taotie_world_boss config');

assert.strictEqual(
  BossAI.shouldTriggerTaotie({ actId: 'shennong_gorge', difficulty: 'normal', score: 380, defeatedBossIds: ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'] }),
  false,
  'Taotie must not trigger in normal difficulty'
);
assert.strictEqual(
  BossAI.shouldTriggerTaotie({ actId: 'shennong_gorge', difficulty: 'nightmare', score: 290, defeatedBossIds: [] }),
  true,
  'Taotie must trigger on high score in shennong_gorge nightmare/hell'
);
assert.strictEqual(
  BossAI.shouldTriggerTaotie({ actId: 'shennong_gorge', difficulty: 'hell', score: 155, defeatedBossIds: ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'] }),
  true,
  'Taotie must trigger after defeating three kings in shennong_gorge'
);

const taotie = BossAI.createBossInstance(taotieCfg, 'hell', 375, 812);
taotie.phase = 'patrol';
assert.strictEqual(taotie.worldBossStage, 1, 'Taotie starts at stage 1');
taotie.skillCooldown = 0.05;
const st1Res = BossAI.updateBossAI(taotie, 0.1, { canvasWidth: 375, canvasHeight: 812, aimState: { isAiming: false }, playerStats: hellStats });
assert.strictEqual(taotie.phase, 'telegraph', 'Taotie stage 1 must enter wind-charge telegraph');
assert(st1Res.windImpulse !== null, 'Taotie stage 1 must unleash gale wind impulse');

// 削减气血进入二阶段（33% < HP <= 66%）：开启旋涡吸箭偏折，需射咽喉逆鳞红圈破招
taotie.phase = 'patrol';
taotie.hp = Math.round(taotie.maxHp * 0.55);
BossAI.updateBossAI(taotie, 0.1, { canvasWidth: 375, canvasHeight: 812, aimState: { isAiming: false }, playerStats: hellStats });
assert.strictEqual(taotie.worldBossStage, 2, 'Taotie must enter stage 2 below 66% HP');
assert.strictEqual(taotie.vortexActive, true, 'Taotie stage 2 must activate arrow-pulling vortex');

const pools = ObjectPool.createHuntingPools();
const testAim = Ballistics.createAimState(375, 812);
testAim.isAiming = true;
testAim.crosshairX = taotie.x - 45;
testAim.crosshairY = taotie.y - 24;
testAim.chargeRatio = 0.9;
testAim.drawElapsed = 0.34;
const shot = Ballistics.spawnArrowShot(pools.arrowPool, testAim, 375, 812, 0);
const origTargetX = shot.targetX;
const landed = [];
Ballistics.stepArrows(pools.arrowPool, 0.12, landed, taotie);
assert(Math.abs(shot.targetX - origTargetX) > 1.5, 'Vortex must deflect flying arrow horizontally');

// 咽喉逆鳞红圈连续暴击破除二阶段旋涡
taotie.phase = 'telegraph';
taotie.currentBreakHits = taotie.breakHitsRequired - 1;
const breakOut = BossAI.applyBossHit(taotie, 20, true);
assert.strictEqual(breakOut.brokeSkill, true, 'Crit on reverse-scale weakspot must break vortex');
assert.strictEqual(taotie.phase, 'staggered');
assert.strictEqual(taotie.vortexActive, false, 'Staggering Taotie must dispel vortex');

// 削减气血进入三阶段（HP <= 33%）：狂暴连发压迫 + 高寻宝率首领掉落
taotie.phase = 'staggered';
taotie.phaseTimer = 0.01;
taotie.hp = Math.round(taotie.maxHp * 0.25);
BossAI.updateBossAI(taotie, 0.05, { canvasWidth: 375, canvasHeight: 812, aimState: { isAiming: false }, playerStats: hellStats });
BossAI.updateBossAI(taotie, 0.05, { canvasWidth: 375, canvasHeight: 812, aimState: { isAiming: false }, playerStats: hellStats });
assert.strictEqual(taotie.worldBossStage, 3, 'Taotie must enter stage 3 below 33% HP');
assert.strictEqual(taotie.enraged, true, 'Taotie stage 3 must be enraged');
assert(taotie.skillCooldown <= 1.5, 'Taotie stage 3 must use rapid consecutive skill cooldown');

// 验证渲染器三阶段绘制零异常
const noop = () => {};
const mockCtx = {
  save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
  beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, quadraticCurveTo: noop,
  arc: noop, ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop,
  fillText: noop, strokeText: noop,
  createLinearGradient: () => ({ addColorStop: noop })
};
taotie.worldBossStage = 1; HuntingRenderer.renderBossEntity(mockCtx, taotie, hellStats);
taotie.worldBossStage = 2; taotie.vortexActive = true; HuntingRenderer.renderBossEntity(mockCtx, taotie, hellStats);
taotie.worldBossStage = 3; HuntingRenderer.renderBossEntity(mockCtx, taotie, hellStats);

const taotieDrops = LootEngine.rollKillDrops({
  target: taotie,
  isBoss: true,
  difficulty: 'hell',
  totalMF: 50,
  unlockedBlueprints: [],
  rngFn: () => 0.04
});
assert.strictEqual(taotieDrops.equipment.rarity, 'unique', 'Taotie bonusBossMF must boost unique roll');
assert(taotieDrops.charm !== null, 'Taotie must drop charm in hell');

// 8. 验证五杰「江畔渔翁 (river_fisher)」古渡鱼篓兑换鱼干增益与跨游饵料写入 guofeng_matrix_save_v1
const preJerkyStats = SaveContract.computeEffectiveStats(save);
save.materials.meat_hare = 4;
const jerkyRes = SaveContract.exchangeFishJerkyBuff(save, 'jerky_whitefish_wind');
assert.strictEqual(jerkyRes.ok, true, 'Should exchange hunting byproduct for fish jerky buff');
assert.strictEqual(save.materials.meat_hare, 2, 'Should consume 2 meat_hare');
const buffedStats = SaveContract.computeEffectiveStats(save);
assert(buffedStats.swayMult < 1.0 && buffedStats.atk === preJerkyStats.atk + 10, 'Fish jerky buff must apply to effective stats');

save.materials.herb_snake_gall = 2;
const baitRes = SaveContract.craftAndDepositRiverBait(save, 'bait_recipe_jade_gall');
assert.strictEqual(baitRes.ok, true, 'Should craft and deposit river bait to guofeng_matrix_save_v1');
const baitRow = baitRes.matrixList.find((r) => r.itemId === 'bait_jade_gall');
assert(baitRow, 'guofeng_matrix_save_v1 must contain bait_jade_gall');
assert.strictEqual(baitRow.sourceGame, 'shanhai_archery');
assert(baitRow.qty >= 2);
assert(typeof baitRow.updatedAt === 'string' && baitRow.updatedAt.includes('+08:00'));

// 验证直接猎获的饕餮特产钓饵（bait_beast_king）一键封入 guofeng_matrix_save_v1
save.materials.bait_beast_king = 1;
const bagBaitDep = SaveContract.depositBaitsToMatrix(save);
assert.strictEqual(bagBaitDep.movedTotal, 1, 'Should deposit hunted bait_beast_king to matrix');
const beastBaitRow = bagBaitDep.matrixList.find((r) => r.itemId === 'bait_beast_king');
assert(beastBaitRow && beastBaitRow.sourceGame === 'shanhai_archery' && beastBaitRow.qty === 1);

// 9. Stage 1 验证：AssetManifest 完整槽位注册与优雅回退 + AdGuard 完整分母格式
const AssetManifest = require('./core/AssetManifest');
const AdGuard = require('./core/AdGuard');

const expectedPortraits = [
  'hero_hunter', 'heroine_archer', 'su_yueniang', 'shen_qingming', 'bai_zhi',
  'qingqiu_fox', 'lu_qingzhou', 'xiao_hanyi', 'tieshou_laohu', 'river_fisher', 'zheng_paoding'
];
for (const pk of expectedPortraits) {
  const entry = AssetManifest.getAssetEntry(pk);
  assert(entry && entry.path.endsWith('.webp'), `Missing WebP portrait slot ${pk}`);
  assert.strictEqual(AssetManifest.isAssetAvailable(pk), true, `Expected packaged WebP ready for portrait ${pk}`);
  const meta = AssetManifest.getPortraitRenderMeta(pk);
  assert(meta && typeof meta.sealText === 'string' && meta.sealText.length >= 1, `Missing seal fallback for ${pk}`);
}
assert(AssetManifest.getAssetEntry('bow_fp').path === 'assets_main/art/bow_first_person.webp', 'Missing bow_fp WebP slot');
assert.strictEqual(AssetManifest.isAssetAvailable('bow_fp'), true, 'Expected packaged WebP ready for bow_fp');
for (const m of DataRegistry.getScenes().monsters) {
  const mEntry = AssetManifest.getAssetEntry(m.id);
  assert(mEntry && mEntry.path.endsWith('.webp'), `Missing monster WebP slot ${m.id}`);
  assert.strictEqual(AssetManifest.isAssetAvailable(m.id), true, `Expected packaged WebP ready for monster ${m.id}`);
}
for (const b of ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king', 'boss_taotie', 'taotie_world_boss']) {
  const bEntry = AssetManifest.getAssetEntry(b);
  assert(bEntry && bEntry.path.endsWith('.webp'), `Missing boss WebP slot ${b}`);
  assert.strictEqual(AssetManifest.isAssetAvailable(b), true, `Expected packaged WebP ready for boss ${b}`);
}
for (const bg of ['bg_forest_mist', 'bg_snow_peak', 'bg_shennong_gorge', 'bg_tower']) {
  const bgEntry = AssetManifest.getAssetEntry(bg);
  assert(bgEntry && bgEntry.path.endsWith('.webp'), `Missing background WebP slot ${bg}`);
  assert.strictEqual(AssetManifest.isAssetAvailable(bg), true, `Expected packaged WebP ready for background ${bg}`);
}
assert.strictEqual(AssetManifest.resolveCanvasSprite(null, 'hero_hunter'), null, 'Must fallback cleanly when canvasNode is null');
assert.strictEqual(AssetManifest.isAssetAvailable('nonexistent_slot'), false, 'Unknown slot must return false');
let loadedSrcProbe = '';
const mockCanvasImg = {
  createImage() {
    const o = { onload: null, onerror: null, _src: '' };
    Object.defineProperty(o, 'src', {
      get() { return this._src; },
      set(v) { this._src = v; loadedSrcProbe = v; if (typeof this.onload === 'function') this.onload(); }
    });
    return o;
  }
};
AssetManifest.resetAssetCache();
AssetManifest.resolveCanvasSprite(mockCanvasImg, 'bow_fp');
assert.strictEqual(loadedSrcProbe, 'assets_main/art/bow_first_person.webp', 'Canvas sprite loader must load assets_main/art/bow_first_person.webp');
assert(AssetManifest.resolveCanvasSprite(mockCanvasImg, 'bow_fp') !== null, 'Cached bow_fp sprite must resolve after onload');
AssetManifest.resetAssetCache();

const assistSave = SaveContract.createDefaultSave();
let capturedAssistMsg = '';
AdGuard.requestRewardedAction(assistSave, '猎场紧急补箭', (res) => { capturedAssistMsg = res.message; });
assert(/2\/3\s*次$/.test(capturedAssistMsg), `Assist message must retain full 2/3 denominator, got: ${capturedAssistMsg}`);

// 10. Stage 2 验证：StoryEngine 五美五杰三阶羁绊、篝火夜话与被动绝学管线生效
const StoryEngine = require('./core/StoryEngine');
const bondSave = SaveContract.createDefaultSave();
bondSave.difficulty = 'hell';

// (a) 陆轻舟同心：猎场横风偏折降低
const baseStatsNoBond = SaveContract.computeEffectiveStats(bondSave);
const aimWind = Ballistics.createAimState(375, 812);
aimWind.isAiming = true;
aimWind.crosshairX = 188;
aimWind.crosshairY = 260;
aimWind.drawElapsed = 0.35;
aimWind.chargeRatio = 1.0;
const arrowNoBond = Ballistics.spawnArrowShot(ObjectPool.createHuntingPools().arrowPool, aimWind, 375, 812, 1.2, baseStatsNoBond);
StoryEngine.addBondAffinity(bondSave, 'lu_qingzhou', 75);
const statsLuBond = SaveContract.computeEffectiveStats(bondSave);
const arrowLuBond = Ballistics.spawnArrowShot(ObjectPool.createHuntingPools().arrowPool, aimWind, 375, 812, 1.2, statsLuBond);
assert(Math.abs(arrowLuBond.windDrift) < Math.abs(arrowNoBond.windDrift) * 0.7, 'Lu Qingzhou bond must reduce wind deflection');

// (b) 萧寒衣同心：要害暴击倍率提升
const preXiaoCrit = Ballistics.computeHitDamage(statsLuBond, 5, 1.0, true);
StoryEngine.addBondAffinity(bondSave, 'xiao_hanyi', 75);
const statsXiaoBond = SaveContract.computeEffectiveStats(bondSave);
const postXiaoCrit = Ballistics.computeHitDamage(statsXiaoBond, 5, 1.0, true);
assert(postXiaoCrit > preXiaoCrit, 'Xiao Hanyi bond must increase weakspot crit damage');

// (c) 苏月娘知己：延长茶韵增益持续局数
StoryEngine.addBondAffinity(bondSave, 'su_yueniang', 35);
bondSave.materials.meat_hare = 4;
SaveContract.exchangeFishJerkyBuff(bondSave, 'jerky_whitefish_wind');
assert(bondSave.nextRoundBuff.remainingRounds >= 2, 'Su Yueniang bond must extend tea/jerky buff rounds');
SaveContract.consumeRoundBuffAfterHunt(bondSave);
assert(Boolean(bondSave.nextRoundBuff.teaName), 'Buff must remain active for extra round after first hunt');

// (d) 青丘灵狐同心：提升奇珍赤狸与精英怪刷新权重，且凡尘境下寻宝率依旧严格为 0
StoryEngine.addBondAffinity(bondSave, 'qingqiu_fox', 80);
const gorgeAct = DataRegistry.getScenes().acts.find((a) => a.id === 'shennong_gorge');
const baseTableWeights = StoryEngine.computeAdjustedSpawnWeights(gorgeAct.spawnTable, DataRegistry.getScenes().monsters, { eliteSpawnWeightMult: 1.0 });
const foxTableWeights = StoryEngine.computeAdjustedSpawnWeights(gorgeAct.spawnTable, DataRegistry.getScenes().monsters, SaveContract.computeEffectiveStats(bondSave));
const foxEntryBase = baseTableWeights.find((w) => w.monsterId === 'treasure_red_fox');
const foxEntryBoost = foxTableWeights.find((w) => w.monsterId === 'treasure_red_fox');
assert(foxEntryBoost.weight > foxEntryBase.weight, 'Qingqiu Fox bond must boost treasure_red_fox spawn weight');
SaveContract.setDifficulty(bondSave, 'normal');
assert(SaveContract.computeEffectiveStats(bondSave).mf >= 0, 'V2.0 Normal realm MF must compute cleanly');
SaveContract.setDifficulty(bondSave, 'hell');

// (e) 老胡知己降低铁匠修缮/打孔铜钱消耗 & 纯粹铁匠三部位打孔锁 & 江畔渔翁同心提升灵饵双倍产出
const PureBlacksmithV2 = require('./pkg_loot/PureBlacksmithV2');
assert.strictEqual(DataRegistry.getEquipmentSeed().blueprints.length, 0, 'All forging blueprints must be deleted in V2');
StoryEngine.addBondAffinity(bondSave, 'tieshou_laohu', 40);
bondSave.equipped.mainHand = { instanceId: 'rep_bow', uid: 'rep_bow', name: '穿云弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'rare', maxDurability: 50, durability: 20, stats: { atk: 30 } };
bondSave.gold = 500;
const repRes = PureBlacksmithV2.repairAllEquipment(bondSave);
assert.strictEqual(repRes.ok, true);
assert(repRes.goldCost < 30 * 4, 'Lao Hu bond must discount smith repair copper cost');
bondSave.equipped.offHand = { instanceId: 'forbid_q', uid: 'forbid_q', name: '神机囊', slot: 'offHand', subType: 'quiver', rarity: 'unique', maxSockets: 0, stats: { atk: 10 } };
assert.strictEqual(PureBlacksmithV2.punchSocketOnItem(bondSave, { slot: 'offHand' }).ok, false, 'Quiver must strictly forbid socketing');

StoryEngine.addBondAffinity(bondSave, 'river_fisher', 75);
bondSave.materials.meat_hare = 2;
const doubleBaitRes = SaveContract.craftAndDepositRiverBait(bondSave, 'bait_recipe_musk_liver', () => 0.1);
assert.strictEqual(doubleBaitRes.addedQty, 4, 'River Fisher soulmate bond must double river bait output on proc');

// (f) 青松篝火夜话触发与选项奖励（羁绊增长 + 3枚护身符碎片自动凝结灵符）
const bonfireTalk = StoryEngine.rollPostHuntBonfire(bondSave, () => 0.05);
assert(bonfireTalk && Array.isArray(bonfireTalk.options) && bonfireTalk.options.length >= 2, 'Must roll bonfire night talk');
bondSave.charmFragments = 2;
const stashBefore = bondSave.charms.stash.length;
const fragOptIdx = bonfireTalk.options.findIndex((o) => (o.rewardCharmFrag || 0) > 0);
const bfOutcome = StoryEngine.resolveBonfireChoice(bondSave, bonfireTalk.charId, fragOptIdx >= 0 ? fragOptIdx : 0);
assert.strictEqual(bfOutcome.ok, true);
if (fragOptIdx >= 0) {
  assert(bondSave.charms.stash.length === stashBefore + 1, '3 charm fragments must condense into a stash charm');
}

// 11. Stage 3 验证：CampMinigames 三大国风养成小游戏与山海兽谱「破绽看破」永久加成
const CampMinigames = require('./core/CampMinigames');
const mgSave = SaveContract.createDefaultSave();
mgSave.difficulty = 'hell';
mgSave.essence = 12;
mgSave.gold = 300;

// (a) 老胡铁匠铺「炉火百炼」三锤赤金控温 -> 巧夺天工赋予极品中文词缀 + 一键跳过保底
const forgeGame = CampMinigames.createForgeGame('bp_gold_wolf_quiver', 'armorPen');
forgeGame.cursor = 51;
CampMinigames.strikeForgeHammer(forgeGame);
forgeGame.cursor = 50;
CampMinigames.strikeForgeHammer(forgeGame);
forgeGame.cursor = 52;
const masterForge = CampMinigames.strikeForgeHammer(forgeGame);
assert.strictEqual(masterForge.completed, true);
assert.strictEqual(masterForge.gradeLabel, '巧夺天工');
mgSave.materials.item_tiangong_chisel = 1;
mgSave.equipped.head = { instanceId: 'sock_h', uid: 'sock_h', name: '龙鳞冠', slot: 'head', subType: 'head', rarity: 'rare', maxSockets: 1, sockets: 0, stats: { defense: 30 } };
const sockRes = PureBlacksmithV2.punchSocketOnItem(mgSave, { slot: 'head' });
assert.strictEqual(sockRes.ok, true, 'Head slot must allow 1 socket punch');
assert.strictEqual(mgSave.equipped.head.sockets, 1);

const skipForge = CampMinigames.skipForgeGame(CampMinigames.createForgeGame('bp_gold_wolf_quiver', 'atk'));
assert.strictEqual(skipForge.completed, true);
assert.strictEqual(skipForge.gradeLabel, '凡品');

// (b) 郑庖丁「庖丁解兽」四处筋骨气门全连击 -> 游刃有余额外拆出稀有药胆/精粹
mgSave.materials.meat_boss_paw = 2;
const dissectGame = CampMinigames.createDissectGame('meat_boss_paw');
for (let step = 1; step <= 4; step += 1) {
  CampMinigames.tapDissectNode(dissectGame, step);
}
assert.strictEqual(dissectGame.completed, true);
assert.strictEqual(dissectGame.gradeLabel, '游刃有余');
const gallsBefore = mgSave.materials.herb_bear_gall || 0;
const dissectOut = CampMinigames.applyDissectOutcome(mgSave, dissectGame, false);
assert.strictEqual(dissectOut.ok, true);
assert((mgSave.materials.herb_bear_gall || 0) > gallsBefore, 'Master dissect on boss paw must yield extra bear gall');

// (c) 沈清茗「文武煎茶」二沸涌泉连珠定汤 -> 高阶茶韵增益（回气+额外初始羽箭）
const brewGame = CampMinigames.createTeaBrewGame();
brewGame.boilPct = 66;
const brewOut = CampMinigames.finalizeTeaBrew(mgSave, brewGame, false);
assert.strictEqual(brewOut.ok, true);
const postBrewStats = SaveContract.computeEffectiveStats(mgSave);
assert(postBrewStats.qiRegenBonus >= 8 && postBrewStats.extraArrows >= 10, 'Optimal Wenwu Tea Brew must boost qiRegen and initial extraArrows');

// (d) 大荒博物「山海兽谱」残卷掉落、九宫格拼合归位与永久「破绽看破」（要害半径+10%，伤害+8%）
const droppedScroll = CampMinigames.rollBestiaryScrollOnCrit(mgSave, 'iron_bear_king', true, () => 0.1);
assert.strictEqual(droppedScroll, true, 'Weakspot crit must be able to drop bestiary scroll');
assert.strictEqual(mgSave.bestiary.scrolls.iron_bear_king, 1);

const bearTarget = BossAI.createBossInstance(bearBoss, 'hell', 375, 812);
bearTarget.phase = 'patrol';
bearTarget.x = 180;
bearTarget.y = 260;
const bearPScale = bearTarget.perspectiveScale || 1.0;
const bearWx = bearTarget.x + bearTarget.weakOffsetX * bearPScale;
const bearWy = bearTarget.y + bearTarget.weakOffsetY * bearPScale;
const statsBeforeInsight = SaveContract.computeEffectiveStats(mgSave);
const edgeWeakOffset = bearTarget.weakspotRadius * bearPScale * (1 + statsBeforeInsight.weakspotScale) * (bearTarget.weakspotBonusMult || 1.0) * 1.05;
const edgeShot = {
  x: bearWx + edgeWeakOffset,
  y: bearWy,
  chargeRatio: 1.0
};
const hitBeforeInsight = Ballistics.resolveArrowImpact(edgeShot, { boss: bearTarget, monsters: [] }, statsBeforeInsight);
assert.strictEqual(hitBeforeInsight.isCrit, false, 'Shot at +5% outside base weakspot radius should be body hit before insight');

const centerShot = {
  x: bearWx,
  y: bearWy,
  chargeRatio: 1.0
};
const dmgBeforeInsight = Ballistics.resolveArrowImpact(centerShot, { boss: bearTarget, monsters: [] }, statsBeforeInsight).damage;

const puzzle = CampMinigames.createNineGridPuzzle('iron_bear_king');
assert.strictEqual(puzzle.tiles.length, 9);
// 还原九宫格拼图并点亮图鉴
puzzle.tiles.sort((a, b) => a.correctIdx - b.correctIdx);
puzzle.solved = true;
const unlockRes = CampMinigames.unlockBestiaryEntry(mgSave, 'iron_bear_king', 'puzzle_solved');
assert.strictEqual(unlockRes.ok, true);
assert.strictEqual(mgSave.bestiary.unlocked.iron_bear_king, true);

const statsAfterInsight = SaveContract.computeEffectiveStats(mgSave);
const hitAfterInsight = Ballistics.resolveArrowImpact(edgeShot, { boss: bearTarget, monsters: [] }, statsAfterInsight);
assert.strictEqual(hitAfterInsight.isCrit, true, 'Bestiary insight (+10% weakspot radius) must turn +5% edge shot into weakspot crit');
const dmgAfterInsight = Ballistics.resolveArrowImpact(centerShot, { boss: bearTarget, monsters: [] }, statsAfterInsight).damage;
assert(dmgAfterInsight >= Math.round(dmgBeforeInsight * 1.07), 'Bestiary insight must permanently grant +8% damage vs unlocked species');

// 12. Stage 4 全量补充断言：交互式 tapNineGridTile 还原、器械百炼精炼、其余五美五杰绝学及旧版存档容错兜底
mgSave.bestiary.scrolls.wild_hare = 1;
const interactivePuz = CampMinigames.createNineGridPuzzle('wild_hare');
assert.strictEqual(interactivePuz.solved, false);
// 逆向还原两步交换 (5<->8, 1<->4)
CampMinigames.tapNineGridTile(interactivePuz, 5);
CampMinigames.tapNineGridTile(interactivePuz, 8);
CampMinigames.tapNineGridTile(interactivePuz, 1);
CampMinigames.tapNineGridTile(interactivePuz, 4);
assert.strictEqual(interactivePuz.solved, true, 'Two swaps must solve nine-grid bestiary puzzle');
const hareUnlock = CampMinigames.unlockBestiaryEntry(mgSave, 'wild_hare', 'puzzle_solved');
assert.strictEqual(hareUnlock.ok, true);
assert.strictEqual(mgSave.bestiary.unlocked.wild_hare, true);

// 验证行囊器械百炼精炼词缀写入
mgSave.bagEquipment.push({ instanceId: 'temper_bow_1', uid: 'temper_bow_1', name: '穿云弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'rare', stats: { atk: 32 } });
const bagBowId = 'temper_bow_1';
const preTemperAtk = 32;
const temperRes = CampMinigames.temperBagEquipment(mgSave, bagBowId, masterForge);
assert.strictEqual(temperRes.ok, true);
assert(temperRes.item.stats.atk > preTemperAtk, 'Tempering bag equipment must increase weapon stats');

// 验证云惊鸿、秦烈、沈清茗、白芷羁绊被动与营地奉茶论猎
const fullBondSave = SaveContract.createDefaultSave();
fullBondSave.difficulty = 'hell';
fullBondSave.gold = 200;
const preAllHeroStats = SaveContract.computeEffectiveStats(fullBondSave);
const visitRes = StoryEngine.cordialVisitInCamp(fullBondSave, 'heroine_archer');
assert.strictEqual(visitRes.ok, true);
StoryEngine.addBondAffinity(fullBondSave, 'heroine_archer', 70);
StoryEngine.addBondAffinity(fullBondSave, 'hero_hunter', 75);
StoryEngine.addBondAffinity(fullBondSave, 'shen_qingming', 75);
StoryEngine.addBondAffinity(fullBondSave, 'bai_zhi', 75);
const postAllHeroStats = SaveContract.computeEffectiveStats(fullBondSave);
assert(postAllHeroStats.atk >= preAllHeroStats.atk + 11, 'Qin Lie bond must add +11 atk');
assert(postAllHeroStats.weakspotScale > preAllHeroStats.weakspotScale, 'Yun Jinghong bond must enlarge weakspotScale');
assert(postAllHeroStats.qiCap >= preAllHeroStats.qiCap + 26, 'Bai Zhi bond must add +26 qiCap');
assert(postAllHeroStats.qiRegenBonus >= preAllHeroStats.qiRegenBonus + 5, 'Shen Qingming bond must add +5 qiRegen');
assert(postAllHeroStats.extraArrows >= preAllHeroStats.extraArrows + 3, 'Shen Qingming bond must add +3 extraArrows');

// 验证旧版精简存档（缺失 bonds / bestiary / charmFragments）加载兜底兼容
const PlatformAdapter = require('./core/PlatformAdapter');
const ReleaseConfig = require('./core/ReleaseConfig');
PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, {
  schemaVersion: '1.0.0',
  difficulty: 'nightmare',
  gold: 99,
  arrows: 25
});
const migratedSave = SaveContract.loadSave();
assert.strictEqual(migratedSave.difficulty, 'nightmare');
assert.strictEqual(migratedSave.gold, 99);
assert(migratedSave.bonds && migratedSave.bonds.hero_hunter, 'Migrated save must initialize bonds');
assert(migratedSave.bestiary && migratedSave.bestiary.unlocked, 'Migrated save must initialize bestiary');
assert.strictEqual(typeof migratedSave.charmFragments, 'number');

// 13. 二次精准闭环门禁单测（覆盖 #1 ~ #6 核心修复）
const round2Fs = require('fs');
const round2Path = require('path');

// [#1] 文武煎茶原子结算：校验 gold >= 16 -> 扣 16 猎金 -> 发茶韵 -> 单次 persistSave
{
  const teaSave = SaveContract.createDefaultSave();
  teaSave.gold = 12;
  let setStorageCount = 0;
  const origSetStorage = PlatformAdapter.setStorage;
  PlatformAdapter.setStorage = function (k, v) {
    if (k === ReleaseConfig.LOCAL_SAVE_KEY) setStorageCount += 1;
    return origSetStorage.call(PlatformAdapter, k, v);
  };
  try {
    const lowGoldBrew = CampMinigames.createTeaBrewGame();
    lowGoldBrew.boilPct = 66;
    const failBrew = CampMinigames.finalizeTeaBrew(teaSave, lowGoldBrew, false);
    assert.strictEqual(failBrew.ok, false, '#1 finalizeTeaBrew must reject when gold < 16');
    assert.strictEqual(teaSave.gold, 12, '#1 gold must not be deducted when < 16');
    assert.strictEqual(teaSave.nextRoundBuff.teaId, '', '#1 buff must not be granted when gold < 16');
    assert.strictEqual(setStorageCount, 0, '#1 persistSave must not run on rejected settlement');

    teaSave.gold = 20;
    const okBrew = CampMinigames.createTeaBrewGame();
    okBrew.boilPct = 66;
    const okRes = CampMinigames.finalizeTeaBrew(teaSave, okBrew, false);
    assert.strictEqual(okRes.ok, true, '#1 finalizeTeaBrew must succeed when gold >= 16');
    assert.strictEqual(teaSave.gold, 4, '#1 must deduct exact 16 gold');
    assert.strictEqual(teaSave.nextRoundBuff.teaId, 'wenwu_master_tea', '#1 must apply tea buff');
    assert.strictEqual(setStorageCount, 1, `#1 atomic settlement must persistSave strictly once, got ${setStorageCount}`);
  } finally {
    PlatformAdapter.setStorage = origSetStorage;
  }
}

// [#2] 猎场入场羽箭防蒸发：inFlightArrows 托管，模拟局内 AdGuard.requestRewardedAction -> persistSave 后异常中断重进退箭 + conclude/onUnload 幂等防刷箭
{
  const arrowSave = SaveContract.createDefaultSave();
  assert.strictEqual(arrowSave.inFlightArrows, 0, '#2 default save must include inFlightArrows: 0');
  arrowSave.arrows = 38;
  const locked = SaveContract.reserveHuntArrows(arrowSave, 36);
  assert.strictEqual(locked, 36, '#2 should lock 36 base arrows');
  assert.strictEqual(arrowSave.arrows, 2, '#2 camp arrows should be 2 after locking 36');
  assert.strictEqual(arrowSave.inFlightArrows, 36, '#2 inFlightArrows should track 36');

  // 消耗 10 支在途箭
  for (let s = 0; s < 10; s += 1) {
    SaveContract.consumeInFlightArrow(arrowSave);
  }
  assert.strictEqual(arrowSave.inFlightArrows, 26, '#2 inFlightArrows must decrement to 26');

  // 模拟局内触发 AdGuard.requestRewardedAction 并 persistSave 落盘后进程异常中断
  let adGranted = false;
  AdGuard.requestRewardedAction(arrowSave, '局内测试援手', () => {
    adGranted = true;
    SaveContract.persistSave(arrowSave);
  });
  assert.strictEqual(adGranted, true);

  // 冷启动重新加载存档：未消耗的 26 支在途箭必须自动归还至 arrows (2 + 26 = 28)，且 inFlightArrows 清零
  const coldReloaded = SaveContract.loadSave();
  assert.strictEqual(coldReloaded.arrows, 28, `#2 cold start must refund 26 inFlightArrows to 28, got ${coldReloaded.arrows}`);
  assert.strictEqual(coldReloaded.inFlightArrows, 0, '#2 cold start must zero inFlightArrows');

  // 再次冷启动不得重复退箭（防刷箭）
  const secondReload = SaveContract.loadSave();
  assert.strictEqual(secondReload.arrows, 28, '#2 repeated loadSave must not duplicate refunded arrows');
  assert.strictEqual(secondReload.inFlightArrows, 0);

  // 验证 refundInFlightArrows 多次调用严格幂等
  SaveContract.reserveHuntArrows(secondReload, 20);
  SaveContract.consumeInFlightArrow(secondReload);
  SaveContract.consumeInFlightArrow(secondReload);
  const refundedOnce = SaveContract.refundInFlightArrows(secondReload);
  const refundedTwice = SaveContract.refundInFlightArrows(secondReload);
  assert.strictEqual(refundedOnce, 18);
  assert.strictEqual(refundedTwice, 0, '#2 second refundInFlightArrows must be idempotent 0');
  assert.strictEqual(secondReload.arrows, 26);
}

// [#4] SaveContract 行囊软上限 & 灵符备用袋软上限 + persistSave 失败节流 wx.showToast
{
  assert(typeof SaveContract.MAX_BAG_EQUIPMENT === 'number' && SaveContract.MAX_BAG_EQUIPMENT >= 20, '#4 MAX_BAG_EQUIPMENT must be defined');
  assert(typeof SaveContract.MAX_CHARM_STASH === 'number' && SaveContract.MAX_CHARM_STASH >= 15, '#4 MAX_CHARM_STASH must be defined');

  const capSave = SaveContract.createDefaultSave();
  const initGold = capSave.gold;
  // 先塞入最早的低品质白装，再塞入暗金神兵，最后超出上限触发折算
  for (let i = 0; i < SaveContract.MAX_BAG_EQUIPMENT; i += 1) {
    const isUnique = i >= SaveContract.MAX_BAG_EQUIPMENT - 3;
    SaveContract.addEquipmentToBag(capSave, {
      instanceId: `cap_eq_${i}`,
      name: isUnique ? `传世神弓${i}` : `旧木弓${i}`,
      slot: 'mainHand',
      subType: 'two_hand_bow',
      rarity: isUnique ? 'unique' : 'white',
      stats: { atk: isUnique ? 40 : 8 }
    });
  }
  assert.strictEqual(capSave.bagEquipment.length, SaveContract.MAX_BAG_EQUIPMENT);
  const overEqRes = SaveContract.addEquipmentToBag(capSave, {
    instanceId: 'cap_eq_new_rare',
    name: '新铸精品弓',
    slot: 'mainHand',
    subType: 'two_hand_bow',
    rarity: 'rare',
    stats: { atk: 28 }
  });
  assert.strictEqual(capSave.bagEquipment.length, SaveContract.MAX_BAG_EQUIPMENT, '#4 bagEquipment must never exceed MAX_BAG_EQUIPMENT');
  assert(overEqRes && overEqRes.overflowConverted && overEqRes.notice, '#4 overflow must convert lowest/oldest item and return notice');
  assert(capSave.gold > initGold, '#4 overflow equipment must convert to gold');
  assert.strictEqual(
    capSave.bagEquipment.filter((it) => it.rarity === 'unique').length,
    3,
    '#4 unique items must never be evicted before white items'
  );
  assert(!capSave.bagEquipment.some((it) => it.instanceId === 'cap_eq_0'), '#4 oldest white item cap_eq_0 must be evicted first');

  const preCharmGold = capSave.gold;
  for (let i = 0; i < SaveContract.MAX_CHARM_STASH; i += 1) {
    const highMf = i >= SaveContract.MAX_CHARM_STASH - 2;
    SaveContract.addCharmToStash(capSave, {
      charmId: `cap_ch_${i}`,
      charmType: 'small_charm',
      name: highMf ? '极品寻珍符' : '微光旧符',
      mf: highMf ? 7 : 1,
      atk: highMf ? 3 : 0
    });
  }
  const overChRes = SaveContract.addCharmToStash(capSave, {
    charmId: 'cap_ch_new',
    charmType: 'small_charm',
    name: '新获灵符',
    mf: 6,
    atk: 2
  });
  assert.strictEqual(capSave.charms.stash.length, SaveContract.MAX_CHARM_STASH, '#4 charms.stash must never exceed MAX_CHARM_STASH');
  assert(overChRes && overChRes.overflowConverted && overChRes.notice, '#4 charm stash overflow must convert and return notice');
  assert(capSave.gold > preCharmGold, '#4 overflow charm must convert to gold');
  assert(!capSave.charms.stash.some((c) => c.charmId === 'cap_ch_0'), '#4 oldest low-MF charm must be evicted first');

  // 验证 persistSave 返回 false 时触发带冷却节流的 wx.showToast
  if (typeof SaveContract.resetPersistWarnCooldown === 'function') {
    SaveContract.resetPersistWarnCooldown();
  }
  let toastCalls = [];
  let fakeNow = 1700000000000;
  const realDateNow = Date.now;
  Date.now = () => fakeNow;
  global.wx = {
    setStorageSync() {
      throw new Error('QuotaExceeded');
    },
    showToast(opts) {
      toastCalls.push(opts);
    }
  };
  try {
    const r1 = SaveContract.persistSave(capSave);
    const r2 = SaveContract.persistSave(capSave);
    assert.strictEqual(r1, false, '#4 persistSave must return false on storage failure');
    assert.strictEqual(r2, false);
    assert.strictEqual(toastCalls.length, 1, `#4 persistSave failure must trigger throttled wx.showToast once within cooldown, got ${toastCalls.length}`);
    fakeNow += 10000;
    const r3 = SaveContract.persistSave(capSave);
    assert.strictEqual(r3, false);
    assert.strictEqual(toastCalls.length, 2, '#4 persistSave failure after cooldown must trigger wx.showToast again');
  } finally {
    Date.now = realDateNow;
    delete global.wx;
  }
}

// [#3, #5, #6, #1-page, #2-page] 加载 pages/index/index.js 验证奇遇苏月娘跨局延续、前后台成对闭环、4处真实时间差计时与煎茶局部 setData
{
  const indexSrc = round2Fs.readFileSync(round2Path.join(process.cwd(), 'pages', 'index', 'index.js'), 'utf8');
  assert(!/this\._save\.nextRoundBuff\s*=/.test(indexSrc), '#3 index.js must not directly overwrite this._save.nextRoundBuff');

  let capturedPageSpec = null;
  let toastLog = [];
  let fakeClock = 1800000000000;
  let activeIntervals = [];
  let nextIntervalId = 1;
  const origDateNow = Date.now;
  const origSetInterval = global.setInterval;
  const origClearInterval = global.clearInterval;

  Date.now = () => fakeClock;
  global.setInterval = (fn, ms) => {
    const id = nextIntervalId++;
    activeIntervals.push({ id, fn, ms });
    return id;
  };
  global.clearInterval = (id) => {
    activeIntervals = activeIntervals.filter((it) => it.id !== id);
  };

  const mockSave = SaveContract.createDefaultSave();
  mockSave.difficulty = 'hell';
  mockSave.gold = 200;
  mockSave.arrows = 38;
  mockSave.essence = 10;
  mockSave.materials.meat_boss_paw = 2;

  global.getApp = () => ({
    globalData: {
      metrics: { windowWidth: 375, windowHeight: 812, dpr: 2, statusBarHeight: 44, safeTop: 48 },
      saveState: mockSave
    }
  });
  const noop = () => {};
  const mockCanvasCtx = {
    setTransform: noop, scale: noop, save: noop, restore: noop, translate: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, quadraticCurveTo: noop,
    arc: noop, ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop,
    fillText: noop, strokeText: noop, clearRect: noop,
    createLinearGradient: () => ({ addColorStop: noop })
  };
  let rafQueue = [];
  let nextRafId = 100;
  const mockCanvasNode = {
    width: 375,
    height: 812,
    getContext: () => mockCanvasCtx,
    requestAnimationFrame: (cb) => {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    },
    cancelAnimationFrame: (id) => {
      rafQueue = rafQueue.filter((r) => r.id !== id);
    }
  };

  global.wx = {
    getStorageSync: (k) => PlatformAdapter.getStorage(k, null),
    setStorageSync: (k, v) => {},
    showToast: (o) => toastLog.push(o),
    nextTick: (cb) => cb(),
    createSelectorQuery: () => ({
      in: () => ({
        select: () => ({
          fields: () => ({
            exec: (cb) => cb([{ node: mockCanvasNode, width: 375, height: 812 }])
          })
        })
      })
    })
  };
  // 让 PlatformAdapter 在测试期间仍使用内存存储以便断言落盘
  const origHasWx = PlatformAdapter.hasWx;
  global.Page = (spec) => {
    capturedPageSpec = spec;
  };

  try {
    delete require.cache[require.resolve('./pages/index/index.js')];
    require('./pages/index/index.js');
    assert(capturedPageSpec, 'Page spec must be captured');
    assert.strictEqual(typeof capturedPageSpec.onShow, 'function', '#5 index.js must implement onShow paired with onHide');

    const setDataRecords = [];
    const pageInst = Object.assign({}, capturedPageSpec, {
      data: JSON.parse(JSON.stringify(capturedPageSpec.data)),
      setData(patch) {
        setDataRecords.push(patch);
        for (const [k, v] of Object.entries(patch)) {
          if (k.includes('.')) {
            const segs = k.split('.');
            let cur = this.data;
            for (let i = 0; i < segs.length - 1; i += 1) {
              if (!cur[segs[i]] || typeof cur[segs[i]] !== 'object') cur[segs[i]] = {};
              cur = cur[segs[i]];
            }
            cur[segs[segs.length - 1]] = v;
          } else {
            this.data[k] = v;
          }
        }
      }
    });

    pageInst.onLoad();

    // [#3] 验证 onPickEncounterOption 调用 SaveContract.applyNextRoundBuff，保留苏月娘同心跨局 remainingRounds=3 与已有 extraArrows
    StoryEngine.addBondAffinity(pageInst._save, 'su_yueniang', 80); // 同心: teaBuffExtraRounds = 2 -> 总计 3 局
    SaveContract.applyNextRoundBuff(pageInst._save, {
      teaId: 'wenwu_master_tea',
      teaName: '文武极品·松风灵茗',
      extraArrows: 8,
      qiRegenBonus: 9
    });
    assert.strictEqual(pageInst._save.nextRoundBuff.remainingRounds, 3);
    const foxEnc = pageInst._allData.dialogues.encounters.pool.find((p) => p.id === 'enc_qingqiu_fox');
    pageInst.setData({ modalType: 'encounter', activeEncounter: foxEnc });
    pageInst.onPickEncounterOption({ currentTarget: { dataset: { idx: 1 } } }); // next_round_mf
    assert.strictEqual(pageInst._save.nextRoundBuff.teaId, 'enc_fox_mf');
    assert.strictEqual(pageInst._save.nextRoundBuff.mfBonus, 50);
    assert.strictEqual(pageInst._save.nextRoundBuff.remainingRounds, 3, '#3 Su Yueniang soulmate must grant 3 remainingRounds on encounter buff');
    assert.strictEqual(pageInst._save.nextRoundBuff.extraArrows, 8, '#3 encounter buff must preserve extraArrows');

    const xiaoEnc = pageInst._allData.dialogues.encounters.pool.find((p) => p.id === 'enc_xiao_hanyi');
    pageInst.setData({ modalType: 'encounter', activeEncounter: xiaoEnc });
    pageInst.onPickEncounterOption({ currentTarget: { dataset: { idx: 0 } } }); // next_round_atk_pen
    assert.strictEqual(pageInst._save.nextRoundBuff.teaId, 'enc_xiao_edge');
    assert.strictEqual(pageInst._save.nextRoundBuff.atkBonus, 20);
    assert.strictEqual(pageInst._save.nextRoundBuff.armorPenBonus, 10);
    assert.strictEqual(pageInst._save.nextRoundBuff.remainingRounds, 3, '#3 Xiao Hanyi encounter buff must also preserve 3 remainingRounds');
    assert.strictEqual(pageInst._save.nextRoundBuff.extraArrows, 8, '#3 Xiao Hanyi encounter buff must also preserve extraArrows');

    // [#6] 验证铁匠、解兽、煎茶、茶经对决 4 处计时器由真实 Date.now() 驱动 + 煎茶字段路径级局部 setData
    // 6a. 铁匠炉火百炼：推进 300ms 真实时间，游标移动应远大于固定 0.06s 步长 (94 * 0.3 = 28.2 vs 94 * 0.06 = 5.64)
    pageInst.startForgeMinigameSession('bp_gold_wolf_quiver', 'blueprint');
    const startCursor = pageInst._forgeState.cursor;
    fakeClock += 300;
    activeIntervals[activeIntervals.length - 1].fn();
    assert(pageInst._forgeState.cursor - startCursor >= 20, `#6 Forge timer must use real Date.now() delta (300ms), delta=${pageInst._forgeState.cursor - startCursor}`);
    pageInst.clearCampMinigameTimer();
    pageInst._forgeState = null;

    // 6b. 庖丁解兽：推进 400ms 真实时间，剩余时间应为 4.6s 而非固定步长 4.9s
    pageInst.onStartDissectMinigame({ currentTarget: { dataset: { id: 'meat_boss_paw' } } });
    fakeClock += 400;
    activeIntervals[activeIntervals.length - 1].fn();
    assert(Math.abs(pageInst._dissectState.timeLeft - 4.6) < 0.05, `#6 Dissect timer must use real Date.now() delta (400ms -> 4.6s), got ${pageInst._dissectState.timeLeft}`);
    pageInst.clearCampMinigameTimer();
    pageInst._dissectState = null;

    // 6c. 文武煎茶：入口余额不足拦截 + 开炉不提前扣金 + 推进 300ms 真实时间 + 局部路径 setData + 后台挂起恢复不跳变 + 原子结算
    pageInst._save.gold = 10;
    pageInst.onStartWenwuTeaBrew();
    assert.strictEqual(Boolean(pageInst._teaBrewState), false, '#1 onStartWenwuTeaBrew must block when gold < 16');
    pageInst._save.gold = 50;
    pageInst.onStartWenwuTeaBrew();
    assert.strictEqual(pageInst._save.gold, 50, '#1 onStartWenwuTeaBrew must not pre-deduct gold before settlement');
    setDataRecords.length = 0;
    fakeClock += 300;
    activeIntervals[activeIntervals.length - 1].fn();
    assert(pageInst._teaBrewState.boilPct >= 12.5, `#6 TeaBrew timer must use real Date.now() delta (300ms), boilPct=${pageInst._teaBrewState.boilPct}`);
    const lastBrewPatch = setDataRecords[setDataRecords.length - 1];
    const brewPatchKeys = Object.keys(lastBrewPatch);
    assert(brewPatchKeys.length > 0 && brewPatchKeys.every((k) => k.startsWith('teaBrewMinigame.')), `#6 TeaBrew tick must use field-path partial setData, got keys: ${brewPatchKeys.join(',')}`);

    // 验证营地小游戏 onHide 挂起 + 后台经过 25s + onShow 恢复不产生巨大 dt 跳变
    const boilBeforeHide = pageInst._teaBrewState.boilPct;
    pageInst.onHide();
    assert.strictEqual(activeIntervals.length, 0, '#5 onHide must suspend camp minigame interval');
    fakeClock += 25000;
    pageInst.onShow();
    assert(activeIntervals.length > 0, '#5 onShow must resume active camp minigame interval');
    fakeClock += 200;
    activeIntervals[activeIntervals.length - 1].fn();
    assert(pageInst._teaBrewState && pageInst._teaBrewState.boilPct < boilBeforeHide + 6, '#5 onShow must reset reference timestamp so 25s background does not spike boilPct');
    pageInst.finishWenwuTeaBrew(false);
    assert.strictEqual(pageInst._save.gold, 34, '#1 finishWenwuTeaBrew must deduct 16 gold at settlement');

    // 6d. 茶经对决：推进 2600ms 真实时间，倒计时应从 15 变为 13 而非固定 -1 的 14
    pageInst.onStartTeaQuiz();
    fakeClock += 2600;
    activeIntervals[activeIntervals.length - 1].fn();
    assert.strictEqual(pageInst.data.teaQuiz.timeLeft, 13, `#6 TeaQuiz timer must use real Date.now() delta (2600ms -> 13s), got ${pageInst.data.teaQuiz.timeLeft}`);
    pageInst.clearTeaQuizTimer();
    pageInst.setData({ 'teaQuiz.active': false });

    // [#5 & #2-page] 验证猎场 onHide 强制复位拉弓与屏息态 (focusHeld=false)，onShow 重置 lastTickAt 并恢复主循环，以及 onUnload 退箭
    pageInst._save.arrows = 30;
    pageInst._save.nextRoundBuff.extraArrows = 0;
    const firstActId = pageInst._allData.scenes.acts[0].id;
    pageInst.onStartHuntAct({ currentTarget: { dataset: { act: firstActId } } });
    assert(pageInst._combat, 'Hunt combat state must start');
    assert.strictEqual(pageInst._save.inFlightArrows, 30, '#2 page onStartHuntAct must lock 30 arrows into inFlightArrows');
    // 模拟拉弓 + 开启屏息
    pageInst._combat.aim.isAiming = true;
    pageInst._combat.aim.drawElapsed = 0.4;
    pageInst._combat.aim.chargeRatio = 0.8;
    pageInst._combat.aim.focusHeld = true;
    pageInst.setData({ hudFocusActive: true });

    pageInst.onHide();
    assert.strictEqual(pageInst._combat.aim.isAiming, false, '#5 onHide must reset aim.isAiming');
    assert.strictEqual(pageInst._combat.aim.focusHeld, false, '#5 onHide must reset aim.focusHeld to prevent Qi drain');
    assert.strictEqual(pageInst.data.hudFocusActive, false, '#5 onHide must reset hudFocusActive');
    assert.strictEqual(pageInst._huntLoopId, null, '#5 onHide must pause hunt RAF loop');

    const timeBeforeBg = pageInst._combat.timeLeft;
    fakeClock += 30000; // 切后台 30 秒
    pageInst.onShow();
    assert.strictEqual(pageInst.lastTickAt, fakeClock, '#5 onShow must reset lastTickAt = Date.now()');
    assert(pageInst._huntLoopId !== null, '#5 onShow must resume hunt RAF loop without freezing');

    // 执行恢复后的首帧：不得发生 30 秒巨大 dt 跳变
    fakeClock += 20;
    const resumedFrame = rafQueue.shift();
    resumedFrame.cb();
    assert(timeBeforeBg - pageInst._combat.timeLeft < 0.1, `#5 first frame after onShow must not suffer giant dt jump, lost=${timeBeforeBg - pageInst._combat.timeLeft}`);

    // 射出 2 箭后模拟页面异常卸载 onUnload，验证未消耗的 28 支箭自动归还且不重复刷箭
    pageInst._combat.aim.isAiming = true;
    pageInst.onCanvasTouchEnd();
    pageInst._combat.aim.isAiming = true;
    pageInst.onCanvasTouchEnd();
    assert.strictEqual(pageInst._save.inFlightArrows, 28, '#2 shooting 2 arrows must decrement inFlightArrows to 28');
    pageInst.onUnload();
    assert.strictEqual(pageInst._save.arrows, 28, '#2 onUnload must refund remaining 28 inFlightArrows');
    assert.strictEqual(pageInst._save.inFlightArrows, 0, '#2 onUnload must zero inFlightArrows');
  } finally {
    Date.now = origDateNow;
    global.setInterval = origSetInterval;
    global.clearInterval = origClearInterval;
    PlatformAdapter.hasWx = origHasWx;
    delete global.wx;
    delete global.getApp;
    delete global.Page;
  }
}

// ==================== v1.0.0 选项 B（平衡版）合规与适配加固单测 ====================
(async () => {
  const ReleaseCfg = require('./core/ReleaseConfig');
  const PlatformAdp = require('./core/PlatformAdapter');
  const AudioMgr = require('./core/AudioManager');

  // [OptB-1] AUDIT_SAFE_MODE 冻结 + AdGuard 失败静默降级 + settled 幂等与 offClose/offError 清理 + 结算闭环防卡死
  assert.strictEqual(ReleaseCfg.AUDIT_SAFE_MODE, true, 'OptB-1 ReleaseConfig.AUDIT_SAFE_MODE must be true');
  assert.strictEqual(Object.isFrozen(ReleaseCfg), true, 'OptB-1 ReleaseConfig must be Object.frozen');
  assert.strictEqual(ReleaseCfg.REWARDED_VIDEO_AD_UNIT_ID, '', 'OptB-1 REWARDED_VIDEO_AD_UNIT_ID must be empty for v1 audit');
  assert.strictEqual(ReleaseCfg.DEBUG_SKY_BEAM, false, 'OptB-1 DEBUG_SKY_BEAM must be false');
  try { ReleaseCfg.AUDIT_SAFE_MODE = false; } catch (e) {}
  assert.strictEqual(ReleaseCfg.AUDIT_SAFE_MODE, true, 'OptB-1 frozen AUDIT_SAFE_MODE must resist mutation');

  const rcPath = require.resolve('./core/ReleaseConfig');
  const agPath = require.resolve('./core/AdGuard');
  const origRcCache = require.cache[rcPath];
  const origAgCache = require.cache[agPath];
  const prevWx = global.wx;

  try {
    const loadMockAdGuard = () => {
      require.cache[rcPath] = {
        id: rcPath,
        filename: rcPath,
        loaded: true,
        exports: Object.freeze({
          AUDIT_SAFE_MODE: false,
          REWARDED_VIDEO_AD_UNIT_ID: 'adunit-mock-test',
          DAILY_FREE_ASSIST_MAX: 3
        })
      };
      delete require.cache[agPath];
      return require('./core/AdGuard');
    };

    const adSave = SaveContract.createDefaultSave();

    // 1A: 缺失 wx.createRewardedVideoAd -> 静默降级至免费侠客援助
    global.wx = {};
    let adMod = loadMockAdGuard();
    let grantedA = null;
    adMod.requestRewardedAction(adSave, '猎场紧急补箭', (r) => { grantedA = r; }, () => { throw new Error('should fallback'); });
    assert(grantedA && grantedA.mode === 'free_hero_assist' && grantedA.fallback === true, 'OptB-1A missing ad API must silently fallback');
    assert.strictEqual(adSave.dailyAssist.usedCount, 1);

    // 1B: createRewardedVideoAd 同步抛错 -> 静默降级
    global.wx = { createRewardedVideoAd: () => { throw new Error('init crash'); } };
    adMod = loadMockAdGuard();
    let grantedB = null;
    adMod.requestRewardedAction(adSave, '猎场紧急补箭', (r) => { grantedB = r; }, () => { throw new Error('should fallback'); });
    assert(grantedB && grantedB.mode === 'free_hero_assist' && grantedB.fallback === true, 'OptB-1B throwing createRewardedVideoAd must silently fallback');
    assert.strictEqual(adSave.dailyAssist.usedCount, 2);

    // 1C: onError 与 show()/load() 拒绝同时触发 -> settled 幂等锁保证单次发奖、单次扣额度，且 offClose/offError 清理干净
    let closeListeners = [];
    let errorListeners = [];
    let offCloseCalls = 0;
    let offErrorCalls = 0;
    const mockSingletonAd = {
      onClose(fn) { closeListeners.push(fn); },
      offClose(fn) { offCloseCalls += 1; closeListeners = closeListeners.filter((f) => f !== fn); },
      onError(fn) { errorListeners.push(fn); },
      offError(fn) { offErrorCalls += 1; errorListeners = errorListeners.filter((f) => f !== fn); },
      show() {
        const snapshot = errorListeners.slice();
        snapshot.forEach((fn) => fn({ errCode: 1004 }));
        return Promise.reject(new Error('show rejected'));
      },
      load() {
        return Promise.reject(new Error('load rejected'));
      }
    };
    global.wx = { createRewardedVideoAd: () => mockSingletonAd };
    adMod = loadMockAdGuard();
    let grantCountC = 0;
    let rejectCountC = 0;
    adMod.requestRewardedAction(adSave, '猎场紧急补箭', () => { grantCountC += 1; }, () => { rejectCountC += 1; });
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(grantCountC, 1, `OptB-1C concurrent onError+reject must settle exactly once, got ${grantCountC}`);
    assert.strictEqual(rejectCountC, 0, 'OptB-1C should not reject when fallback quota available');
    assert.strictEqual(adSave.dailyAssist.usedCount, 3, 'OptB-1C must not double-deduct dailyAssist.usedCount');
    assert.strictEqual(closeListeners.length, 0, 'OptB-1C must detach onClose via offClose');
    assert.strictEqual(errorListeners.length, 0, 'OptB-1C must detach onError via offError');
    assert(offCloseCalls >= 1 && offErrorCalls >= 1, 'OptB-1C must invoke offClose and offError');

    // 1D: 免费额度已耗尽(3/3) + show/load 均拒绝 -> 返回 quota_exhausted 且零未捕获异常、监听清空
    mockSingletonAd.show = () => Promise.reject(new Error('no fill'));
    mockSingletonAd.load = () => Promise.reject(new Error('load fail'));
    let rejectCodeD = '';
    adMod.requestRewardedAction(adSave, '猎场紧急补箭', () => { throw new Error('should not grant'); }, (msg, code) => { rejectCodeD = code; });
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(rejectCodeD, 'quota_exhausted', 'OptB-1D exhausted fallback must report quota_exhausted');
    assert.strictEqual(closeListeners.length, 0);
    assert.strictEqual(errorListeners.length, 0);

    // 1E: 用户中途关闭 -> user_cancelled；完整观看 -> rewarded_video；两者均清理监听
    mockSingletonAd.show = () => Promise.resolve();
    let cancelCodeE = '';
    adMod.requestRewardedAction(adSave, '陆轻舟猎场犒赏', () => { throw new Error('should not grant on early close'); }, (msg, code) => { cancelCodeE = code; });
    assert.strictEqual(closeListeners.length, 1);
    closeListeners[0]({ isEnded: false });
    assert.strictEqual(cancelCodeE, 'user_cancelled', 'OptB-1E early close must return user_cancelled');
    assert.strictEqual(closeListeners.length, 0);
    assert.strictEqual(errorListeners.length, 0);

    let rewardedE = null;
    adMod.requestRewardedAction(adSave, '陆轻舟猎场犒赏', (r) => { rewardedE = r; }, () => { throw new Error('should grant'); });
    closeListeners[0]({ isEnded: true });
    assert(rewardedE && rewardedE.mode === 'rewarded_video', 'OptB-1E isEnded=true must grant rewarded_video');
    assert.strictEqual(closeListeners.length, 0);
    assert.strictEqual(errorListeners.length, 0);

    // 1F: 连续两次发起请求时，前一次延迟拒绝的 Promise 已被 abortPending 置 settled=true，绝不触发旧回调或双扣额度
    const adSaveF = SaveContract.createDefaultSave();
    let rejectFirstShow = null;
    let firstShowCall = 0;
    mockSingletonAd.show = () => {
      firstShowCall += 1;
      if (firstShowCall === 1) {
        return new Promise((_, rej) => { rejectFirstShow = rej; });
      }
      return Promise.resolve();
    };
    let staleCalled = false;
    let secondGranted = false;
    adMod.requestRewardedAction(adSaveF, '猎场紧急补箭', () => { staleCalled = true; }, () => { staleCalled = true; });
    adMod.requestRewardedAction(adSaveF, '猎场紧急补箭', () => { secondGranted = true; }, () => {});
    rejectFirstShow(new Error('stale reject'));
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(staleCalled, false, 'OptB-1F superseded pending request must never fire fallback');
    assert.strictEqual(adSaveF.dailyAssist.usedCount, 0, 'OptB-1F superseded request must not deduct quota');
    assert.strictEqual(closeListeners.length, 1);
    closeListeners[0]({ isEnded: true });
    assert.strictEqual(secondGranted, true, 'OptB-1F active second request must still complete normally');
    assert.strictEqual(closeListeners.length, 0);
    assert.strictEqual(errorListeners.length, 0);
  } finally {
    require.cache[rcPath] = origRcCache;
    require.cache[agPath] = origAgCache;
    if (prevWx === undefined) delete global.wx; else global.wx = prevWx;
  }

  // [OptB-2] PlatformAdapter 冷启动零值/空/抛错胶囊容错 + enforceStatusBarStyle 容错 + 320px/430px 指标校验
  const prevWx2 = global.wx;
  try {
    // 2A: Android 冷启动零值矩形
    global.wx = {
      getWindowInfo: () => ({ windowWidth: 360, windowHeight: 780, pixelRatio: 2, statusBarHeight: 28, safeArea: { bottom: 780 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })
    };
    const mZero = PlatformAdp.getSystemMetrics();
    assert(mZero.safeTop > mZero.statusBarHeight, 'OptB-2A zero capsule must fallback safeTop > statusBarHeight');
    assert(mZero.capsuleRightReserve >= 88, 'OptB-2A capsuleRightReserve must be >= 88');
    assert.strictEqual(mZero.safeBottom, 0);
    assert.strictEqual(mZero.isCompactScreen, true);
    assert.strictEqual(mZero.menuRect.isFallback, true);

    // 2B: getMenuButtonBoundingClientRect 返回 null（320x568 iPhone SE）
    global.wx = {
      getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568, pixelRatio: 2, statusBarHeight: 20, safeArea: { bottom: 568 } }),
      getMenuButtonBoundingClientRect: () => null
    };
    const mNull = PlatformAdp.getSystemMetrics();
    assert(mNull.safeTop > 20, 'OptB-2B null capsule must fallback safeTop > 20');
    assert(mNull.capsuleRightReserve >= 88, 'OptB-2B 320px capsuleRightReserve >= 88');
    assert.strictEqual(mNull.isCompactScreen, true);

    // 2C: getMenuButtonBoundingClientRect 同步抛错 + 全面屏 safeArea.bottom
    global.wx = {
      getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, pixelRatio: 3, statusBarHeight: 44, safeArea: { bottom: 778 } }),
      getMenuButtonBoundingClientRect: () => { throw new Error('capsule not ready'); }
    };
    const mThrow = PlatformAdp.getSystemMetrics();
    assert(mThrow.safeTop > 44, 'OptB-2C throwing capsule must fallback safeTop > 44');
    assert.strictEqual(mThrow.safeBottom, 34, 'OptB-2C safeBottom must compute 812 - 778 = 34');
    assert(mThrow.capsuleRightReserve >= 88);
    assert.strictEqual(mThrow.isCompactScreen, false);

    // 2D: 正常 430x932 Pro Max 胶囊
    global.wx = {
      getWindowInfo: () => ({ windowWidth: 430, windowHeight: 932, pixelRatio: 3, statusBarHeight: 59, safeArea: { bottom: 898 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 54, bottom: 86, left: 333, right: 420, width: 87, height: 32 })
    };
    const mNormal = PlatformAdp.getSystemMetrics();
    assert.strictEqual(mNormal.safeTop, 94, 'OptB-2D normal safeTop must equal rect.bottom + 8');
    assert.strictEqual(mNormal.safeBottom, 34);
    assert(mNormal.capsuleRightReserve >= 88);
    assert.strictEqual(mNormal.menuRect.isFallback, false);
    assert.strictEqual(mNormal.isCompactScreen, false);

    // 2E: enforceStatusBarStyle 同步抛错与异步 fail 回调均零异常
    global.wx = { setNavigationBarColor: () => { throw new Error('nav bar throw'); } };
    assert.strictEqual(PlatformAdp.enforceStatusBarStyle(), false, 'OptB-2E throwing setNavigationBarColor must be caught');
    let failInvoked = false;
    global.wx = {
      setNavigationBarColor: (opts) => {
        if (typeof opts.fail === 'function') {
          opts.fail({ errMsg: 'setNavigationBarColor:fail' });
          failInvoked = true;
        }
      }
    };
    assert.strictEqual(PlatformAdp.enforceStatusBarStyle(), true, 'OptB-2E failing setNavigationBarColor must not throw');
    assert.strictEqual(failInvoked, true, 'OptB-2E must supply fail callback');
  } finally {
    if (prevWx2 === undefined) delete global.wx; else global.wx = prevWx2;
  }

  // [OptB-3] computeHuntHudLayout 4 种显隐状态 × 多机型防叠压不变量矩阵
  for (const [stTop, stBottom] of [[64, 0], [84, 0], [88, 34], [94, 34]]) {
    for (const hasBoss of [false, true]) {
      for (const hasBanner of [false, true]) {
        const lay = PlatformAdp.computeHuntHudLayout(stTop, stBottom, hasBoss, hasBanner);
        assert(stTop + 28 < lay.windVaneY - 13, `OptB-3 hud-row overlaps wind vane: top=${stTop}, windY=${lay.windVaneY}`);
        assert(lay.windVaneY + 13 < lay.bossOrBannerTop, `OptB-3 wind vane overlaps boss/banner: windY=${lay.windVaneY}, bossTop=${lay.bossOrBannerTop}`);
        assert(lay.bossOrBannerTop < lay.assistBannerTop, `OptB-3 boss/banner overlaps assist banner: bossTop=${lay.bossOrBannerTop}, assistTop=${lay.assistBannerTop}`);
        assert(lay.bottomHudPx >= stBottom + 14, `OptB-3 bottomHudPx must clear safeBottom: ${lay.bottomHudPx} vs ${stBottom}`);
        assert(lay.bottomHudPx < lay.refillBottomPx, `OptB-3 refill dock overlaps bottom hud: ${lay.bottomHudPx} vs ${lay.refillBottomPx}`);
      }
    }
  }

  // [OptB-4] Page 级联闭环：额度耗尽补箭自动结算不卡遮罩 + concludeHuntingRound 防重入 + 犒赏失败不阻断关闭 + onShow 音频静音同步
  const prevWx3 = global.wx;
  const prevGetApp3 = global.getApp;
  const prevPage3 = global.Page;
  try {
    let pageDef = null;
    const pSave = SaveContract.createDefaultSave();
    pSave.arrows = 12;
    pSave.dailyAssist = {
      dateKey: PlatformAdp.getBeijingIsoNow().slice(0, 10),
      usedCount: ReleaseCfg.DAILY_FREE_ASSIST_MAX,
      maxCount: ReleaseCfg.DAILY_FREE_ASSIST_MAX
    };
    global.getApp = () => ({ globalData: { metrics: null, saveState: pSave } });
    global.wx = {
      getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568, pixelRatio: 2, statusBarHeight: 20, safeArea: { bottom: 568 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }),
      setNavigationBarColor: () => { throw new Error('ignored'); },
      showToast: () => {},
      nextTick: (cb) => cb(),
      createSelectorQuery: () => ({ in: () => ({ select: () => ({ fields: () => ({ exec: () => {} }) }) }) })
    };
    global.Page = (spec) => { pageDef = spec; };
    const idxResolved = require.resolve('./pages/index/index.js');
    delete require.cache[idxResolved];
    require('./pages/index/index.js');

    const pInst = Object.assign({}, pageDef, {
      data: JSON.parse(JSON.stringify(pageDef.data)),
      setData(patch) {
        for (const [k, v] of Object.entries(patch)) {
          if (k.includes('.')) {
            const parts = k.split('.');
            let cur = this.data;
            for (let i = 0; i < parts.length - 1; i += 1) {
              if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
              cur = cur[parts[i]];
            }
            cur[parts[parts.length - 1]] = v;
          } else {
            this.data[k] = v;
          }
        }
      }
    });
    pInst.onLoad();
    pInst.onReady();
    AudioMgr.setMuted(true);
    pInst.onShow();
    assert.strictEqual(pInst.data.muted, true, 'OptB-4 onShow must sync muted state from AudioManager');
    AudioMgr.setMuted(false);
    pInst.onShow();
    assert.strictEqual(pInst.data.muted, false, 'OptB-4 onShow must sync unmuted state from AudioManager');

    // 启动狩猎，耗尽羽箭与每日免费援助后点击补箭 -> 自动清理 outOfArrowsPrompt 并进入结算，绝不卡遮罩
    pInst.onStartHuntAct({ currentTarget: { dataset: { act: 'forest_mist' } } });
    pInst._combat.arrowsLeft = 0;
    pInst._combat.paused = true;
    pInst.setData({ outOfArrowsPrompt: true });
    const roundsBefore = pInst._save.statsRecord.roundsPlayed || 0;
    pInst.onAssistRefillInHunt();
    assert.strictEqual(pInst.data.outOfArrowsPrompt, false, 'OptB-4 exhausted refill must clear outOfArrowsPrompt');
    assert.strictEqual(pInst.data.viewMode, 'camp', 'OptB-4 exhausted refill must conclude hunt back to camp');
    assert.strictEqual(pInst.data.modalType, 'settlement', 'OptB-4 exhausted refill must open settlement modal');
    assert.strictEqual(pInst._save.statsRecord.roundsPlayed, roundsBefore + 1, 'OptB-4 roundsPlayed incremented once');

    // 验证 concludeHuntingRound 防重入
    pInst.concludeHuntingRound();
    assert.strictEqual(pInst._save.statsRecord.roundsPlayed, roundsBefore + 1, 'OptB-4 concludeHuntingRound must be idempotent');

    // 验证结算犒赏在额度耗尽时失败不阻断关闭结算弹窗
    pInst.onClaimSettlementBounty();
    assert.strictEqual(pInst.data.settlement.bountyClaimed, false, 'OptB-4 exhausted bounty must not claim gold');
    pInst.onCloseSettlement();
    assert.notStrictEqual(pInst.data.modalType, 'settlement', 'OptB-4 onCloseSettlement must never be blocked by failed bounty');
  } finally {
    if (prevWx3 === undefined) delete global.wx; else global.wx = prevWx3;
    if (prevGetApp3 === undefined) delete global.getApp; else global.getApp = prevGetApp3;
    if (prevPage3 === undefined) delete global.Page; else global.Page = prevPage3;
  }

  // [Game-1] AudioManager 单通道角色配音防重叠 + 缺失配音静默回退 + HuntController 独立战斗闭环
  const HuntController = require('./core/HuntController');
  const prevWxGame = global.wx;
  try {
    let voiceStopCalls = 0;
    let voicePlaySrcs = [];
    global.wx = {
      getFileSystemManager: () => ({
        accessSync: (p) => {
          if (p === 'assets_main/voices/heroine_archer_3s.mp3' || p === 'assets_main/voices/lu_qingzhou_3s.mp3') return;
          throw new Error('ENOENT');
        }
      }),
      createInnerAudioContext: () => ({
        _src: '',
        set src(v) { this._src = v; },
        get src() { return this._src; },
        onEnded() {},
        offEnded() {},
        onError() {},
        offError() {},
        play() { voicePlaySrcs.push(this._src); },
        stop() { voiceStopCalls += 1; },
        destroy() {}
      })
    };
    AudioMgr.resetVoiceCache();
    AudioMgr.setMuted(false);
    assert.strictEqual(AudioMgr.playVoice('heroine_archer'), true, 'Game-1 playVoice must play available mp3');
    assert.strictEqual(AudioMgr.playVoice('lu_qingzhou'), true, 'Game-1 second playVoice must interrupt previous voice');
    assert.strictEqual(AudioMgr.playVoice('su_yueniang'), false, 'Game-1 missing mp3 must silently fallback to false');
    assert.deepStrictEqual(voicePlaySrcs, ['assets_main/voices/heroine_archer_3s.mp3', 'assets_main/voices/lu_qingzhou_3s.mp3']);
    assert(voiceStopCalls >= 2, 'Game-1 single-channel voice must stop active voice before switching');
    AudioMgr.stopVoice();
    AudioMgr.resetVoiceCache();
  } finally {
    if (prevWxGame === undefined) delete global.wx; else global.wx = prevWxGame;
  }

  const hcSave = SaveContract.createDefaultSave();
  let hcConcluded = null;
  const hc = HuntController.createHuntController({
    getSave: () => hcSave,
    getAllData: () => DataRegistry.getAllData(),
    getMetrics: () => PlatformAdp.getSystemMetrics(),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: (r) => { hcConcluded = r; }
  });
  assert.strictEqual(hc.startAct('forest_mist').ok, true, 'Game-1 HuntController must start act cleanly');
  hc.update(0.016);
  const hcEnd = hc.concludeRound();
  assert(hcEnd && hcEnd.settlement && hcConcluded && hcConcluded.settlement, 'Game-1 HuntController must conclude cleanly');

  // [v1.0.1] 初始30箭 + 营地免费补满 + 新手大礼包幂等领取 + 连续扫掠命中 + 本地BGM单通道无叠音
  const nbSave = SaveContract.createDefaultSave();
  assert.strictEqual(nbSave.arrows, 30, 'v1.0.1 default save must start with 30 base arrows');
  assert.strictEqual(nbSave.newbieGiftClaimed, false, 'v1.0.1 default save must have newbieGiftClaimed=false');
  nbSave.arrows = 4;
  const refillRes = SaveContract.refillCampBaseArrows(nbSave, 30);
  assert.strictEqual(refillRes.ok, true, 'v1.0.1 camp free arrow refill must succeed below 30');
  assert.strictEqual(nbSave.arrows, 30, 'v1.0.1 camp free refill must restore arrows to 30');

  const preGold = nbSave.gold;
  const preStash = nbSave.charms.stash.length;
  const gift1 = SaveContract.claimNewbieGift(nbSave);
  assert.strictEqual(gift1.ok, true, 'v1.0.1 first newbie gift claim must succeed');
  assert.strictEqual(nbSave.newbieGiftClaimed, true, 'v1.0.1 newbieGiftClaimed must become true');
  assert.strictEqual(nbSave.arrows, 80, 'v1.0.1 newbie gift must add 50 arrows (30 -> 80)');
  assert.strictEqual(nbSave.gold, preGold + 300, 'v1.0.1 newbie gift must add 300 gold');
  assert.strictEqual(nbSave.materials.arrow_armor_pierce, 10, 'v1.0.1 newbie gift must add 10 armor pierce arrows');
  assert.strictEqual(nbSave.materials.herb_morning_dew, 2, 'v1.0.1 newbie gift must add 2 morning dew salves');
  assert.strictEqual(nbSave.charms.stash.length, preStash + 1, 'v1.0.1 newbie gift must add 1 starter charm');
  const gift2 = SaveContract.claimNewbieGift(nbSave);
  assert.strictEqual(gift2.ok, false, 'v1.0.1 second newbie gift claim must be blocked');

  // 校验 Swept Segment 连续线段扫掠判定：高速箭跨越怪物中心（起点在怪下、终点在怪上）仍100%命中
  const sweepMonster = {
    uid: 'sweep_m1', id: 'wild_hare', name: '林间野兔', alive: true,
    x: 195, y: 360, depth: 0.4, perspectiveScale: 1.0, dir: 1,
    bodyRadius: 22, weakspotRadius: 10, weakOffsetX: 10, weakOffsetY: -6, armor: 0
  };
  const sweptRes = Ballistics.resolveArrowImpact(
    { prevX: 195, prevY: 460, x: 195, y: 260, chargeRatio: 1.0 },
    { boss: null, monsters: [sweepMonster] },
    SaveContract.computeEffectiveStats(nbSave)
  );
  assert.strictEqual(sweptRes.hitType, 'monster', 'v1.0.1 swept segment intersection must prevent high-speed tunneling');

  // 校验四级音频总线、A/B 切换无叠音、瞬态闪避与 <= 10 路并发上限
  const prevWxBgm = global.wx;
  try {
    let activeLoopCount = 0;
    let totalCreatedAudio = 0;
    let totalDestroyedAudio = 0;
    const playedBgmSrcs = [];
    global.wx = {
      createInnerAudioContext(opts) {
        totalCreatedAudio += 1;
        return {
          _src: '', _loop: Boolean(opts && opts.loop), _playing: false, _vol: 1.0,
          get src() { return this._src; }, set src(v) { this._src = v; },
          get loop() { return this._loop; }, set loop(v) { this._loop = Boolean(v); },
          get volume() { return this._vol; }, set volume(v) { this._vol = v; },
          get paused() { return !this._playing; },
          onEnded() {}, onError() {},
          play() {
            if (!this._playing && this._loop) activeLoopCount += 1;
            this._playing = true;
            if (this._loop) playedBgmSrcs.push(this._src);
          },
          stop() {
            if (this._playing && this._loop) activeLoopCount -= 1;
            this._playing = false;
          },
          destroy() { this.stop(); totalDestroyedAudio += 1; }
        };
      }
    };
    AudioMgr.destroyAllForTest();
    AudioMgr.init(false);
    AudioMgr.setSubpackageReady('pkg_audio', true);
    AudioMgr.playBgm('camp', null, { hardCut: true });
    assert.strictEqual(activeLoopCount, 1, 'camp BGM active count must be 1');
    assert.strictEqual(AudioMgr.getBgmVolume(), 0.28, 'camp BGM volume must be 0.28');
    AudioMgr.playBgm('act1', null, { hardCut: true });
    assert.strictEqual(activeLoopCount, 1, 'act1 BGM must not overlap');
    assert.strictEqual(AudioMgr.getBgmVolume(), 0.32, 'act1 BGM volume must be 0.32');
    AudioMgr.playBgm('tower_baal', null, { hardCut: true });
    assert.strictEqual(activeLoopCount, 1, 'tower_baal hardCut must not overlap');
    assert.strictEqual(AudioMgr.getBgmVolume(), 0.38, 'tower_baal BGM volume must be 0.38');
    assert.deepStrictEqual(playedBgmSrcs, [
      'assets_main/bgm/bgm_camp.mp3',
      'assets_main/bgm/bgm_act1.mp3',
      'subpackages/pkg_audio/bgm_tower_baal.mp3'
    ]);
    // 暴击 L1 瞬态闪避（×0.60 250ms 后 600ms 线性回升）+ 20 次连发仍恒定 <= 10 实例
    AudioMgr.play('hit_crit');
    assert(AudioMgr.getBgmVolume() <= 0.24, `L1 crit must duck BGM from 0.38 to ~0.228, got ${AudioMgr.getBgmVolume()}`);
    AudioMgr.tickMix(Date.now() + 950);
    assert(Math.abs(AudioMgr.getBgmVolume() - 0.38) < 0.01, `BGM must recover to 0.38 after 850ms, got ${AudioMgr.getBgmVolume()}`);
    for (let k = 0; k < 20; k += 1) AudioMgr.play('arrow_shot');
    AudioMgr.playStinger('stinger_boss_drum');
    assert(AudioMgr.getDebugStatus().peakActiveInstances <= 10, `Audio instance peak must stay <= 10, got ${AudioMgr.getDebugStatus().peakActiveInstances}`);
    assert(totalCreatedAudio - totalDestroyedAudio <= 10, 'Live created audio contexts must stay <= 10');
    AudioMgr.stopAll();
    assert.strictEqual(activeLoopCount, 0, 'stopAll must stop active BGM');
    AudioMgr.destroyAllForTest();
  } finally {
    if (prevWxBgm === undefined) delete global.wx; else global.wx = prevWxBgm;
  }

  // [v1.0.2] 音量调优 + 第一幕首领平滑与首通必掉珍品 + 激励视频补给严格合规 + 四阶装备与5件暗金特效 + 5次保底 + 批量熔炼
  const AdManager = require('./core/AdManager');
  assert(AudioMgr.BGM_CONFIG.camp.volume === 0.28 && AudioMgr.BGM_CONFIG.act1.volume === 0.32 && AudioMgr.BGM_CONFIG.tower_baal.volume === 0.38, 'v1.1.0 4-tier BGM volumes must match spec');
  assert.strictEqual(AudioMgr.BUS_VOLUMES.L1, 0.95, 'v1.1.0 L1 SFX volume must be 0.95');
  assert.strictEqual(AudioMgr.BUS_VOLUMES.L2, 0.85, 'v1.1.0 L2 SFX volume must be 0.85');
  assert(AudioMgr.ACT_BGM_MAP && AudioMgr.ACT_BGM_MAP.act1 === 'act1' && AudioMgr.ACT_BGM_MAP.act3_boss === 'boss', 'ACT_BGM_MAP must be defined');

  // 校验第1幕首领玄铁黑熊王气血下修 18% (360 -> 295) 与首通必掉亮黄珍品
  const bearV102 = DataRegistry.getScenes().bosses.find((b) => b.id === 'iron_bear_king');
  assert.strictEqual(bearV102.hp, 295, 'v1.0.2 Act 1 boss HP must be smoothed -18% (360 -> 295)');
  const firstClearDrop = LootEngine.rollKillDrops({
    target: bearV102,
    isBoss: true,
    difficulty: 'normal',
    totalMF: 0,
    unlockedBlueprints: [],
    isAct1Stage3FirstClear: true,
    enableBossLegendaryPity: true,
    bossKillsSinceLegendary: 0
  });
  assert.strictEqual(firstClearDrop.guaranteedAct1Stage3Rare, true, 'v1.0.2 Act 1 Stage 3 first clear must guarantee rare');
  assert.strictEqual(firstClearDrop.equipment.rarity, 'rare', 'v1.0.2 Act 1 Stage 3 first clear must drop rare yellow gear');
  assert(firstClearDrop.equipment.affixes.length >= 3 && firstClearDrop.equipment.affixes.length <= 6, 'v2.0 rare gear must roll 3~6 composite affixes');

  // 校验累计5次首领击杀隐藏保底必出暗金古宝
  const pityDrop = LootEngine.rollKillDrops({
    target: bearV102,
    isBoss: true,
    difficulty: 'normal',
    totalMF: 0,
    unlockedBlueprints: [],
    isAct1Stage3FirstClear: false,
    enableBossLegendaryPity: true,
    bossKillsSinceLegendary: 4,
    rngFn: () => 0.99
  });
  assert.strictEqual(pityDrop.pityLegendaryTriggered, true, 'v1.0.2 5th boss kill must trigger legendary pity');
  assert.strictEqual(pityDrop.equipment.rarity, 'legendary', 'v1.0.2 pity drop must be legendary');
  assert.strictEqual(pityDrop.spawnSkyBeam, true, 'v1.0.2 legendary drop must spawn sky beam');

  // 校验4件暗金传奇装备与真实战斗效果
  const legSave = SaveContract.createDefaultSave();
  SaveContract.setDifficulty(legSave, 'hell');
  const houyi = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_houyi_sun_bow');
  const kunlun = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_kunlun_frost_xbow');
  const baibu = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_baibu_quiver');
  const qingqiu = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_qingqiu_nine_tail_pendant');
  assert.strictEqual(houyi.name, '后羿落日弓');
  assert.strictEqual(kunlun.name, '昆仑寒霜弩');
  assert.strictEqual(baibu.name, '百步穿杨壶');
  assert.strictEqual(qingqiu.name, '青丘九尾佩');

  // 后羿落日弓：满蓄力首领要害伤害 +45%
  const baseStatsForCmp = { atk: 60, armorPen: 18, critBonus: 0, weakCritBonus: 0, bossDmgBonus: 0, legendaryEffects: {} };
  const houyiStatsForCmp = { atk: 60, armorPen: 18, critBonus: 0, weakCritBonus: 0, bossDmgBonus: 0, legendaryEffects: { houyi_sun_burn_pierce: true } };
  const dmgNoLeg = Ballistics.computeHitDamage(baseStatsForCmp, 10, 1.0, true, { isBoss: true });
  const dmgHouyi = Ballistics.computeHitDamage(houyiStatsForCmp, 10, 1.0, true, { isBoss: true });
  assert(dmgHouyi >= Math.round(dmgNoLeg * 1.44), `v1.0.2 Houyi Sun Bow must deal +45% boss weakspot dmg (${dmgNoLeg} -> ${dmgHouyi})`);

  // 昆仑寒霜弩：命中首领移速与攻击前摇减速 35% 持续 2 秒
  const frostBoss = BossAI.createBossInstance(bearV102, 'hell', 390, 844);
  frostBoss.phase = 'patrol';
  frostBoss.frostSlowTimer = 2.0;
  frostBoss.frostSlowFactor = 0.65;
  const x0Frost = frostBoss.x;
  BossAI.updateBossAI(frostBoss, 0.5, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: baseStatsForCmp });
  const movedFrost = Math.abs(frostBoss.x - x0Frost);
  const normalBoss = BossAI.createBossInstance(bearV102, 'hell', 390, 844);
  normalBoss.phase = 'patrol';
  const x0Norm = normalBoss.x;
  BossAI.updateBossAI(normalBoss, 0.5, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: baseStatsForCmp });
  const movedNorm = Math.abs(normalBoss.x - x0Norm);
  assert(Math.abs(movedFrost / movedNorm - 0.65) < 0.03, `v1.0.2 Kunlun Frost slow must reduce boss speed by 35% (${movedFrost}/${movedNorm})`);

  // 行囊一键熔炼凡/灵品：熔炼白/蓝装得猎金与精铁，保留珍品与古宝传奇
  const smeltSave = SaveContract.createDefaultSave();
  smeltSave.bagEquipment.push(
    LootEngine.generateEquipmentByRarity('common', 'normal'),
    LootEngine.generateEquipmentByRarity('magic', 'nightmare'),
    LootEngine.generateEquipmentByRarity('rare', 'hell'),
    houyi
  );
  const goldBeforeSmelt = smeltSave.gold;
  const smeltRes = SaveContract.bulkSalvageCommonAndMagic(smeltSave);
  assert.strictEqual(smeltRes.ok, true, 'v1.0.2 bulk smelt must succeed');
  assert.strictEqual(smeltRes.salvagedCount, 2, 'v1.0.2 bulk smelt must smelt exactly 2 common/magic items');
  assert.strictEqual(smeltSave.bagEquipment.length, 2, 'v1.0.2 bulk smelt must preserve rare and legendary items');
  assert(smeltSave.gold > goldBeforeSmelt, 'v1.0.2 bulk smelt must increase gold');
  assert((smeltSave.materials.refined_iron || 0) >= 3, 'v1.0.2 bulk smelt must grant refined_iron material');

  // AdManager 严格校验提前关闭不发奖、完整观看才发奖 + 次数限制（常规2次 / 第40重饕餮3次）
  assert.strictEqual(AdManager.getBossSupplyLimit(bearV102), 2, 'v1.0.2 regular boss supply limit must be 2');
  assert.strictEqual(AdManager.getBossSupplyLimit(taotieCfg), 3, 'v1.0.2 stage 40 Taotie supply limit must be 3');
  const prevWxAd = global.wx;
  try {
    let mockCloseCb = null;
    global.wx = {
      __isPreviewShim: true,
      createRewardedVideoAd: () => ({
        onClose(cb) { mockCloseCb = cb; },
        offClose() { mockCloseCb = null; },
        onError() {},
        offError() {},
        load() { return Promise.resolve(); },
        show() { return Promise.resolve(); }
      })
    };
    AdManager.resetInstanceForTest();
    let earlyRes = null;
    AdManager.showBossSupplyAd({ reasonLabel: '测试' }, (r) => { earlyRes = r; });
    mockCloseCb({ isEnded: false });
    assert.strictEqual(earlyRes && earlyRes.rewarded, false, 'v1.0.2 AdManager must NOT reward when closed early');

    let fullRes = null;
    AdManager.showBossSupplyAd({ reasonLabel: '测试' }, (r) => { fullRes = r; });
    mockCloseCb({ isEnded: true });
    assert.strictEqual(fullRes && fullRes.rewarded, true, 'v1.0.2 AdManager must reward when watched completely');

    // [v1.1.0 六条防刷断言 + 通天塔状态机 + 刑天断岳弓 + 双模式箭袋 + AssetLoader 重标定]
    const AssetLoader = require('./core/AssetLoader');
    const TowerController = require('./core/TowerController');

    // (1) AssetLoader 分包平滑回退 & 弱点包围盒自动重标定
    AssetLoader.resetLoaderCache();
    assert.strictEqual(AssetLoader.resolveEffectiveSpec('boss_taotie').key, 'boss_xiong', 'Before pkg_art_hd ready, boss_taotie must fallback to main boss_xiong');
    const xiongBox = AssetLoader.computeCalibratedHitboxes('boss_xiong', 56, 19, 1.0, true);
    assert(xiongBox.drawH > xiongBox.drawW, 'Tall boss_xiong WebP (300x440) must calibrate drawH > drawW');
    assert(xiongBox.weakspotRect && xiongBox.bodyHitbox && xiongBox.anchorY >= 0.85, 'Hitbox calibration must produce anchorY/bodyHitbox/weakspotRect');

    // (2) 第5件暗金古宝【刑天断岳弓】与双模式箭袋
    const xingtianBow = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'bow_xingtian_earthbreaker');
    assert.strictEqual(xingtianBow.name, '刑天断岳弓');
    const lowAmmoQuiver = LootEngine.rollMainlineLeatherQuiverDrop({ isElite: false }, true, 4, () => 0.55);
    assert.strictEqual(lowAmmoQuiver.probability, 0.60, 'Low ammo (<6 -> 0.45) + weakspot kill (+0.15) must yield 0.60 leather quiver drop prob');
    assert.strictEqual(lowAmmoQuiver.dropped, true);
    const cloneQuiver = LootEngine.rollTowerSpiritQuiverDrop('clone', () => 0.999);
    assert.strictEqual(cloneQuiver.dropped, true, 'Baal clone must 100% drop spirit quiver');

    // (3) 巴尔式通天塔状态机 + 刑天断岳弓 2.0x 破幻身/破盾伤害 + 220% 幻身易伤
    const baseNow = Date.now() + 10000;
    const towerSave = SaveContract.createDefaultSave();
    towerSave.gold = 777;
    towerSave.statsRecord.act1Stage3FirstCleared = true;
    towerSave.tower = SaveContract.createDefaultTowerState(baseNow);
    SaveContract.persistSave(towerSave);
    const run1 = TowerController.createTowerSession(towerSave, { startFloor: 10, startPhase: 'floor10_phase2', fixedSeed: 20261125, nowMs: baseNow });
    assert.strictEqual(run1.ok, true);
    assert.strictEqual(run1.dailyUsed, 1, 'beginTowerRun must atomically deduct dailyUsed = 1 on entry');
    const trueBoss = BossAI.createTowerTaotiePairBoss(false, 390, 844, DataRegistry.getTowerConfig());
    assert.strictEqual(trueBoss.maxHp, 2680, 'Floor 10 Phase 2 true Taotie HP must be 2680');
    trueBoss.hp = Math.floor(trueBoss.maxHp * 0.74);
    const spawnedClone = TowerController.checkBaalCloneTrigger(run1.session, trueBoss, 0.016, 390, 844);
    assert(spawnedClone && spawnedClone.isClone && spawnedClone.damageTakenMult === 2.20 && spawnedClone.alpha === 0.88 && spawnedClone.outlineColor === '#9B6BFF', 'True boss <=75% HP must summon 2.20x vulnerable purple clone');
    assert.strictEqual(TowerController.summonBaalClone(run1.session, spawnedClone, 390, 844), null, 'Clone must NOT summon another clone');

    // 验证幻身 2.20x 与刑天断岳弓双倍破甲伤害
    const hitNormalClone = BossAI.applyBossHit(spawnedClone, 100, false, { hasXingtianBow: false });
    assert.strictEqual(hitNormalClone.finalDamage, 220, 'Clone must take 220% damage');
    const hitXingtianClone = BossAI.applyBossHit(spawnedClone, 100, false, { hasXingtianBow: true });
    assert.strictEqual(hitXingtianClone.finalDamage, 440, 'Xingtian bow must deal 2.0x damage to clone (220% * 2.0 = 440)');

    // 击碎幻身必掉玄灵箭袋 + 回 15% 血 + 真身 2.5s 反噬僵直
    const mockCombat = { width: 390, height: 844, playerHp: 60, playerMaxHp: 120, boss: trueBoss, quiverDrops: [] };
    const shatterRes = TowerController.resolveCloneShattered(run1.session, mockCombat);
    assert.strictEqual(mockCombat.quiverDrops.length, 1, 'Shattering clone must 100% drop 1 spirit quiver');
    assert.strictEqual(mockCombat.quiverDrops[0].kind, 'spirit');
    assert.strictEqual(mockCombat.playerHp, 78, 'Shattering clone must heal 15% maxHp (60 + 18 = 78)');
    assert.strictEqual(trueBoss.backlashStaggerTimer, 2.5, 'Shattering clone must stagger true boss for 2.5s');

    // (4) 防刷断言 1：提前关闭 0 发奖不扣余次 & 防刷断言 2：双击回调仅发 1 次
    let doubleFireCount = 0;
    AdManager.resetInstanceForTest();
    let capturedCb = null;
    global.wx = {
      __isPreviewShim: true,
      createRewardedVideoAd: () => ({
        onClose(cb) { capturedCb = cb; },
        offClose() {},
        onError() {},
        offError() {},
        load() { return Promise.resolve(); },
        show() { return Promise.resolve(); }
      })
    };
    AdManager.showRewardedPlacement('tower_double_appraisal', { saveState: towerSave, isPreviewMode: true }, (r) => {
      if (r.rewarded) doubleFireCount += 1;
    });
    capturedCb({ isEnded: true });
    capturedCb({ isEnded: true });
    assert.strictEqual(doubleFireCount, 1, 'Anti-cheat #2: double close callback must only reward once');

    // (5) 防刷断言 3：非预览模式 < 4500ms 秒跳拦截
    let fastSkipRes = null;
    let fakeClock = 10000;
    AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: towerSave, isPreviewMode: false, nowFn: () => fakeClock }, (r) => {
      fastSkipRes = r;
    });
    fakeClock += 2200;
    capturedCb({ isEnded: true });
    assert.strictEqual(fastSkipRes && fastSkipRes.rewarded, false, 'Anti-cheat #3: non-preview <4500ms skip must be blocked');
    assert.strictEqual(fastSkipRes.reason, 'too_fast_skip');

    // (6) 防刷断言 4：固定 runSeed 强退恢复掉落完全一致
    const lootA = LootEngine.rollTowerSettlementLoot({ floorReached: 10, floor10Cleared: true, runSeed: 20261125, isDoubleAppraisal: false, towerBossPity: 0, floor10FirstCleared: false, ownedLegendaryIds: [] });
    const lootB = LootEngine.rollTowerSettlementLoot({ floorReached: 10, floor10Cleared: true, runSeed: 20261125, isDoubleAppraisal: false, towerBossPity: 0, floor10FirstCleared: false, ownedLegendaryIds: [] });
    assert.strictEqual(lootA.equipments[0].templateId, lootB.equipments[0].templateId, 'Anti-cheat #4: fixed runSeed must yield identical deterministic loot');
    assert.strictEqual(lootA.hasLegendary, true, 'Floor 10 first clear must guarantee unowned legendary');

    // (7) 防刷断言 5：回拨时钟 1 小时触发「天机时序异常」冻结
    const backClockRes = SaveContract.beginTowerRun(towerSave, { nowMs: baseNow - 3600 * 1000, forceNewRun: true });
    assert.strictEqual(backClockRes.ok, false, 'Anti-cheat #5: backward clock by 1h must freeze tower');
    assert.strictEqual(backClockRes.frozen, true);
    assert(backClockRes.message.includes('天机时序异常'), 'Freeze message must include 天机时序异常');

    // (8) 防刷断言 6：外部篡改 dailyUsed = 0 自动从 shanhai_save_shadow_v1 回滚为 3 且保留主线进度
    towerSave.tower.clockFrozen = false;
    towerSave.tower.dailyUsed = 3;
    towerSave.gold = 9999;
    SaveContract.persistSave(towerSave);
    // 模拟外部恶意改写主存档 dailyUsed = 0，而不动影子存档 shanhai_save_shadow_v1
    const rawMain = require('./core/PlatformAdapter').getStorage('shanhai_archery_save_v1', null);
    rawMain.tower.dailyUsed = 0;
    require('./core/PlatformAdapter').setStorage('shanhai_archery_save_v1', rawMain);
    const reloadedAfterTamper = SaveContract.loadSave(baseNow + 5000);
    assert.strictEqual(reloadedAfterTamper.tower.dailyUsed, 3, 'Anti-cheat #6: external tamper dailyUsed=0 must rollback to 3 from shadow');
    assert.strictEqual(reloadedAfterTamper.gold, 9999, 'Anti-cheat #6: rollback must preserve mainline progress (gold=9999)');

    // (9) 5C-1 字段白名单 + 固定键序 + 定点归一化 FNV-1a+Murmur3Mix 确定性签名（防误杀 + 全量防篡改）
    const sigRunA = {
      dateKey: '2026-11-25',
      dailyResetKey: '2026-11-25',
      dailyUsed: 2,
      maxObservedEpochMs: baseNow + 6000,
      clockFrozen: false,
      towerBossPity: 0.30000000000000004,
      floor10FirstCleared: false,
      highestFloorCleared: 5,
      lastRunSeed: 20261125,
      p3DailyUsed: 1,
      p4DailyUsed: 0,
      shareFallbackDateKey: '2026-11-25',
      shareFallbackUsed: 1,
      dailyAdCounts: { tower_early_slip_refund: 0, tower_double_appraisal: 1, dateKey: '2026-11-25', tower_wave_resupply: 1, tower_last_stand_revive: 0 },
      activeRun: {
        runId: 'tr_sig_1',
        runSeed: 20261125,
        rngStep: 7,
        floor: 3,
        currentFloor: 3,
        wave: 2,
        phase: 'climb',
        hp: 82.0000001,
        maxHp: 100,
        apArrows: 9,
        buffs: { chillSlowTimer: 0, jinwuBuffTimer: 11.999999, jinwuCritBonus: 0.35000001, jinwuChillImmuneCharges: 1, tripleVolleyTimer: 0 },
        pendingLoot: { essence: 6, gold: 80, equipments: [{ slot: 'ring', rarity: 'rare', templateId: 't2', instanceId: 'id_2' }, { instanceId: 'id_1', templateId: 't1', rarity: 'magic', slot: 'helm' }] },
        settled: false,
        p1Used: true,
        p2Used: false,
        p3Count: 0,
        p4Eligible: true,
        adUsed: { tower_early_slip_refund: false, tower_double_appraisal: false, tower_last_stand_revive: false, tower_wave_resupply: true },
        _ephemeralUiRef: { ignoreMe: Math.random() }
      }
    };
    const sigRunB = {
      dailyResetKey: '2026-11-25',
      dateKey: '2026-11-25',
      towerBossPity: 0.3,
      dailyUsed: 2,
      maxObservedEpochMs: baseNow + 6000,
      clockFrozen: false,
      floor10FirstCleared: false,
      highestFloorCleared: 5,
      lastRunSeed: 20261125,
      p3DailyUsed: 1,
      p4DailyUsed: 0,
      shareFallbackDateKey: '2026-11-25',
      shareFallbackUsed: 1,
      dailyAdCounts: { dateKey: '2026-11-25', tower_wave_resupply: 1, tower_last_stand_revive: 0, tower_double_appraisal: 1, tower_early_slip_refund: 0 },
      activeRun: {
        adUsed: { tower_wave_resupply: true, tower_last_stand_revive: false, tower_double_appraisal: false, tower_early_slip_refund: false },
        p4Eligible: true,
        p3Count: 0,
        p2Used: false,
        p1Used: true,
        settled: false,
        pendingLoot: { equipments: [{ instanceId: 'id_1', templateId: 't1', rarity: 'magic', slot: 'helm' }, { instanceId: 'id_2', templateId: 't2', rarity: 'rare', slot: 'ring' }], gold: 80, essence: 6 },
        buffs: { jinwuBuffTimer: 12.0, jinwuCritBonus: 0.35, jinwuChillImmuneCharges: 1, tripleVolleyTimer: 0, chillSlowTimer: 0 },
        apArrows: 9,
        maxHp: 100,
        hp: 82,
        phase: 'climb',
        wave: 2,
        currentFloor: 3,
        floor: 3,
        rngStep: 7,
        runSeed: 20261125,
        runId: 'tr_sig_1'
      }
    };
    const sigA = SaveContract.computeTowerIntegrityHash(sigRunA);
    const sigB = SaveContract.computeTowerIntegrityHash(sigRunB);
    assert.strictEqual(sigA.length, 16, 'FNV-1a+Murmur3Mix integritySig must be 16-char hex');
    assert.strictEqual(sigA, sigB, '5C-1 canonical sig must be invariant to key order, float jitter, and non-whitelisted props');
    const sigTamperedHp = JSON.parse(JSON.stringify(sigRunB));
    sigTamperedHp.activeRun.hp = 999;
    assert.notStrictEqual(SaveContract.computeTowerIntegrityHash(sigTamperedHp), sigA, '5C-1 sig must detect activeRun.hp tampering');
    const sigTamperedShare = JSON.parse(JSON.stringify(sigRunB));
    sigTamperedShare.shareFallbackUsed = 0;
    assert.notStrictEqual(SaveContract.computeTowerIntegrityHash(sigTamperedShare), sigA, '5C-1 sig must detect shareFallbackUsed tampering');

    // (10) 5C-2 影子回滚彻底覆盖：shadow.activeRun === null 时，伪造非空 activeRun 必须被强制置为 null 并重签写回主档
    const forgedSave = SaveContract.createDefaultSave();
    forgedSave.gold = 4321;
    forgedSave.tower = SaveContract.createDefaultTowerState(baseNow + 7000);
    forgedSave.tower.dailyUsed = 2;
    forgedSave.tower.activeRun = null;
    SaveContract.persistSave(forgedSave);
    const mainWithForgedRun = require('./core/PlatformAdapter').getStorage('shanhai_archery_save_v1', null);
    mainWithForgedRun.tower.activeRun = {
      runId: 'tr_forged_999',
      runSeed: 999,
      floor: 10,
      currentFloor: 10,
      hp: 9999,
      apArrows: 999,
      settled: false,
      adUsed: { tower_wave_resupply: false, tower_last_stand_revive: false, tower_double_appraisal: false, tower_early_slip_refund: false }
    };
    require('./core/PlatformAdapter').setStorage('shanhai_archery_save_v1', mainWithForgedRun);
    const verifiedForged = SaveContract.verifyTowerIntegrity(mainWithForgedRun, baseNow + 7500);
    assert.strictEqual(verifiedForged.tampered, true, '5C-2 forged non-null activeRun must be detected as tampering');
    assert.strictEqual(verifiedForged.rolledBack, true, '5C-2 forged non-null activeRun must trigger shadow rollback');
    assert.strictEqual(mainWithForgedRun.tower.activeRun, null, '5C-2 forged activeRun must be forcibly cleared to null');
    assert.strictEqual(mainWithForgedRun.gold, 4321, '5C-2 rollback must preserve mainline gold');
    const persistedAfterForged = require('./core/PlatformAdapter').getStorage('shanhai_archery_save_v1', null);
    assert.strictEqual(persistedAfterForged.tower.activeRun, null, '5C-2 cleared activeRun=null must be synced back to main storage');
    assert.strictEqual(persistedAfterForged.tower.integritySig, SaveContract.computeTowerIntegrityHash(persistedAfterForged.tower), '5C-2 synced main save must carry valid recomputed integritySig');

    // (11) 5C-3 P4 早夭折戟护符单次原子落盘 + L1 nonce/4500ms 校验断言
    const atomicStore = {};
    const writeCounts = { main: 0, shadow: 0 };
    let atomicCloseCb = null;
    let shareCalls = 0;
    global.wx = {
      __isPreviewShim: true,
      getStorageSync(k) { return atomicStore[k]; },
      setStorageSync(k, v) {
        if (k === 'shanhai_archery_save_v1') writeCounts.main += 1;
        if (k === 'shanhai_save_shadow_v1') writeCounts.shadow += 1;
        atomicStore[k] = JSON.parse(JSON.stringify(v));
      },
      shareAppMessage() { shareCalls += 1; },
      createRewardedVideoAd: () => ({
        onClose(cb) { atomicCloseCb = cb; },
        offClose() {},
        onError(cb) { this._errCb = cb; },
        offError() {},
        load() { return Promise.resolve(); },
        show() { return Promise.resolve(); }
      })
    };
    AdManager.resetInstanceForTest();
    const p4Now = baseNow + 20000;
    const p4Save = SaveContract.createDefaultSave();
    p4Save.gold = 350;
    p4Save.essence = 22;
    p4Save.statsRecord.act1Stage3FirstCleared = true;
    p4Save.tower = SaveContract.createDefaultTowerState(p4Now);
    p4Save.tower.dailyUsed = 1;
    SaveContract.persistSave(p4Save);
    writeCounts.main = 0;
    writeCounts.shadow = 0;
    let p4AtomicClock = 50000;
    let p4ClaimRes = null;
    const p4Settlement = {
      floorReached: 2,
      earlySlipRefundClaimed: false,
      canEarlySlipRefundP4: true,
      earlySlipGoldAdded: 90,
      earlySlipEssenceAdded: 7
    };
    TowerController.claimP4EarlySlipRefund(
      p4Save,
      p4Settlement,
      { isPreviewMode: false, nowFn: () => p4AtomicClock },
      (r) => { p4ClaimRes = r; }
    );
    p4AtomicClock += 5200;
    atomicCloseCb({ isEnded: true });
    assert.strictEqual(p4ClaimRes && p4ClaimRes.ok, true, '5C-3 valid P4 refund (>4500ms) must succeed');
    assert.strictEqual(p4Save.tower.dailyUsed, 0, '5C-3 P4 refund must restore 1 tower ticket');
    assert.strictEqual(p4Save.tower.p4DailyUsed, 1, '5C-3 P4 refund must increment p4DailyUsed to 1');
    assert.strictEqual(p4Save.gold, 260, '5C-3 P4 refund must deduct F1-F3 gold in same transaction');
    assert.strictEqual(p4Save.essence, 15, '5C-3 P4 refund must deduct F1-F3 essence in same transaction');
    assert.strictEqual(p4Save.tower.activeRun, null, '5C-3 P4 refund must clear activeRun to null');
    assert.strictEqual(writeCounts.main, 1, `5C-3 P4 refund must perform strictly 1 main save write, got ${writeCounts.main}`);
    assert.strictEqual(writeCounts.shadow, 1, `5C-3 P4 refund must perform strictly 1 shadow save write, got ${writeCounts.shadow}`);

    // (12) L2 1004 无广告填充分享兜底每日 2 次上限 + L5 SSV 预埋校验钩子
    const sfSave = SaveContract.createDefaultSave();
    sfSave.tower = SaveContract.createDefaultTowerState(p4Now + 1000);
    SaveContract.persistSave(sfSave);
    let errHandler = null;
    global.wx.createRewardedVideoAd = () => ({
      onClose() {},
      offClose() {},
      onError(cb) { errHandler = cb; },
      offError() {},
      load() { return Promise.resolve(); },
      show() { return Promise.resolve(); }
    });
    AdManager.resetInstanceForTest();
    let sf1 = null;
    let sf2 = null;
    let sf3 = null;
    AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: sfSave, isPreviewMode: false, nowEpochMs: p4Now + 1000 }, (r) => { sf1 = r; });
    errHandler({ errCode: 1004, errMsg: 'no ad inventory 1004' });
    AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: sfSave, isPreviewMode: false, nowEpochMs: p4Now + 2000 }, (r) => { sf2 = r; });
    errHandler({ errCode: 1004, errMsg: 'no ad inventory 1004' });
    AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: sfSave, isPreviewMode: false, nowEpochMs: p4Now + 3000 }, (r) => { sf3 = r; });
    errHandler({ errCode: 1004, errMsg: 'no ad inventory 1004' });
    assert.strictEqual(sf1 && sf1.rewarded && sf1.mode === 'share_fallback_1004', true, 'L2 1004 share fallback #1 must succeed');
    assert.strictEqual(sf2 && sf2.rewarded && sf2.mode === 'share_fallback_1004', true, 'L2 1004 share fallback #2 must succeed');
    assert.strictEqual(sf3 && sf3.rewarded === false && sf3.reason === 'share_fallback_exhausted', true, 'L2 1004 share fallback #3 must block at 2/day cap');
    assert.strictEqual(shareCalls, 2, 'L2 1004 shareAppMessage must fire strictly twice');

    // (13) v1.0.2 旧存档平滑升级迁移不误触发防篡改回滚，且兼容 guofeng_matrix_save_v1
    const migStore = {
      shanhai_archery_save_v1: {
        schemaVersion: '1.0.2',
        gold: 1888,
        arrows: 66,
        essence: 19,
        difficulty: 'nightmare',
        newbieGiftClaimed: true,
        statsRecord: { roundsPlayed: 12, bossesDefeated: 3, defeatedBossIds: ['iron_bear_king'], act1Stage3FirstCleared: true }
      },
      guofeng_matrix_save_v1: [
        { itemId: 'meat_bear_paw', name: '熊掌', qty: 2, rarity: 'rare', sourceGame: 'shanhai_archery', updatedAt: '2026-11-24T00:00:00Z' }
      ]
    };
    global.wx = {
      getStorageSync(k) { return migStore[k]; },
      setStorageSync(k, v) { migStore[k] = JSON.parse(JSON.stringify(v)); }
    };
    const migratedSave = SaveContract.loadSave(p4Now + 5000);
    assert.strictEqual(migratedSave.gold, 1888, 'v1.0.2 migration must preserve gold');
    assert.strictEqual(migratedSave.arrows, 66, 'v1.0.2 migration must preserve arrows');
    assert.strictEqual(migratedSave.tower.sigVersion, 2, 'v1.0.2 migration must upgrade tower to sigVersion 2');
    assert.strictEqual(migratedSave.tower.integritySig.length, 16, 'v1.0.2 migration must write 16-char canonical integritySig');
    const postMigCheck = SaveContract.verifyTowerIntegrity(migratedSave, p4Now + 6000);
    assert.strictEqual(postMigCheck.ok, true, 'v1.0.2 post-migration integrity check must pass');
    assert.strictEqual(postMigCheck.tampered, false, 'v1.0.2 migration must NOT false-trigger tamper detection');
    assert.strictEqual(postMigCheck.rolledBack, false, 'v1.0.2 migration must NOT false-trigger rollback');
    const matrixAfterMig = SaveContract.loadMatrixIceCellar();
    assert.strictEqual(Array.isArray(matrixAfterMig) && matrixAfterMig[0].itemId === 'meat_bear_paw', true, 'v1.0.2 migration must preserve guofeng_matrix_save_v1');

    AdManager.resetInstanceForTest();
  } finally {
    if (prevWxAd === undefined) delete global.wx; else global.wx = prevWxAd;
  }

  console.log(JSON.stringify({
    v110AllUnitTestsVerified: true,
    normalUniques,
    hellZeroMfUniques,
    hellHighMfUniques,
    restoredHellMF: hellStats.mf,
    matrixRowVerified: pawRow,
    taotieStageVerified: taotie.worldBossStage,
    riverBaitVerified: baitRow,
    assetSlotCount: Object.keys(AssetManifest.ASSET_SLOTS).length,
    packagedArtReadyCount: Object.keys(AssetManifest.PACKAGED_ART_READY).length,
    bondRosterVerified: true,
    campMinigamesVerified: true,
    wenwuTeaAtomicVerified: true,
    inFlightArrowsEscrowVerified: true,
    encounterSuYueniangVerified: true,
    inventoryCapsAndPersistToastVerified: true,
    lifecycleAndRealTimersVerified: true,
    auditSafeAndAdFallbackVerified: true,
    platformColdStartAndStatusBarVerified: true,
    huntHudLayoutMatrixVerified: true,
    settlementClosedLoopVerified: true,
    miniGameVoiceAndControllerVerified: true,
    v101AimNewbieAndBgmVerified: true
  }));
})().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
"""
    proc = subprocess.run(
        ["node", "-"],
        input=node_script,
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=ROOT,
        timeout=25,
    )
    if proc.returncode != 0:
        return False, {"error": proc.stderr.strip() or proc.stdout.strip()}
    sim_data = json.loads(proc.stdout.strip())

    # 额外门禁：校验游戏圈图标 <= 50KB 体积门禁 + 融合升级模块回归测试
    club_proc = subprocess.run(
        ["python", os.path.join(ROOT, "tools", "check_game_club_asset.py")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=ROOT,
        timeout=15,
    )
    if club_proc.returncode != 0:
        return False, {"error": f"check_game_club_asset failed: {club_proc.stderr.strip() or club_proc.stdout.strip()}"}
    sim_data["gameClubAssetCheck"] = json.loads(club_proc.stdout.strip())

    fusion_proc = subprocess.run(
        ["node", os.path.join(ROOT, "tools", "test_shanhai_fusion_upgrade.js")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=ROOT,
        timeout=25,
    )
    if fusion_proc.returncode != 0:
        return False, {"error": f"test_shanhai_fusion_upgrade failed: {fusion_proc.stderr.strip() or fusion_proc.stdout.strip()}"}
    sim_data["fusionUpgradeTests"] = json.loads(fusion_proc.stdout.strip())

    v11_proc = subprocess.run(
        ["node", os.path.join(ROOT, "tools", "test_v1_1_polish_and_tavern.js")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=ROOT,
        timeout=25,
    )
    if v11_proc.returncode != 0:
        return False, {"error": f"test_v1_1_polish_and_tavern failed: {v11_proc.stderr.strip() or v11_proc.stdout.strip()}"}
    sim_data["v11PolishAndTavernTests"] = json.loads(v11_proc.stdout.strip())
    return True, {"simulation": sim_data}


def check_redlines_clean():
    errors = []
    abs_root = os.path.abspath(ROOT)
    real_root = os.path.realpath(ROOT)
    if abs_root.upper().startswith("D:") or real_root.upper().startswith("D:"):
        errors.append(f"Workspace violates D: drive redline ({abs_root})")
    elif not (abs_root.upper().startswith("H:") or real_root.upper().startswith("H:") or "CODEXSANDBOX" in abs_root.upper()):
        errors.append(f"Workspace is not on H: drive ({abs_root})")

    proj = read_utf8_no_bom_json("project.config.json")
    if not proj.get("appid"):
        errors.append("Missing appid in project.config.json")
    if proj.get("compileType") != "game":
        errors.append(f"compileType must be 'game' for WeChat Mini Game mode, got {proj.get('compileType')}")
    try:
        game_cfg = read_utf8_no_bom_json("game.json")
        if game_cfg.get("deviceOrientation") != "portrait":
            errors.append(f"game.json deviceOrientation must be 'portrait', got {game_cfg.get('deviceOrientation')}")
    except Exception as gexc:
        errors.append(f"Invalid or missing game.json: {gexc}")

    forbidden_Needles = [
        "D:" + "\\",
        "d:" + "\\",
        "hy-image-" + "v3.5-preview",
        ":" + "9234",
        ":" + "9235",
        ":" + "9237",
        "@cloudbase/" + "cloudbase-mcp",
    ]

    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in (".git", "node_modules")]
        for fname in filenames:
            if fname == "audit_trail.log":
                continue
            if not fname.endswith((".js", ".json", ".wxml", ".wxss", ".py", ".md")):
                continue
            fpath = os.path.join(dirpath, fname)
            rel = os.path.relpath(fpath, ROOT).replace("\\", "/")
            if rel.startswith("pkg_loot/icons_3d/"):
                continue
            with open(fpath, "r", encoding="utf-8") as f:
                text = f.read()
            for needle in forbidden_Needles:
                if needle in text:
                    errors.append(f"{rel}: matched redline token '{needle}'")

    return len(errors) == 0, {"appid": proj.get("appid"), "compileType": proj.get("compileType"), "errors": errors}


def main():
    no_write_receipt = "--no-write-receipt" in sys.argv[1:]
    receipt_dir = os.path.join(ROOT, "operations", "receipts")
    receipt_path = os.path.join(receipt_dir, "v1_deploy_ready.receipt.json")
    if not no_write_receipt:
        os.makedirs(receipt_dir, exist_ok=True)
        if os.path.exists(receipt_path):
            os.remove(receipt_path)

    c1, d1 = check_all_core_modules()
    c2, d2 = check_data_and_sfx()
    c3, d3 = check_zero_ugc_and_copy()
    c4, d4 = check_main_package_budget()
    c5, d5 = check_save_and_loot_unit_tests()
    c6, d6 = check_redlines_clean()

    bj_tz = datetime.timezone(datetime.timedelta(hours=8))
    receipt = {
        "project": "shanhai-archery-miniapp",
        "version": "2.0.0",
        "all_core_modules_implemented": c1,
        "data_and_sfx_complete": c2,
        "zero_ugc_and_compliant_copy": c3,
        "main_package_under_2_5mb": c4,
        "save_contract_verified": c5,
        "redlines_clean": c6,
        "summary_metrics": {
            "packagedKB": d4.get("packagedKB"),
            "packagedMB": d4.get("packagedMB"),
            "totalAllPackagesMB": d4.get("totalAllPackagesMB"),
            "subpackages": d4.get("subpackages", {}),
            "packagedFileCount": d4.get("packagedFileCount"),
            "breakdown": d4.get("breakdown", {}),
            "totalSfxBytes": d2.get("stats", {}).get("totalSfxBytes"),
            "unitTest": d5.get("simulation", {}),
        },
        "diagnostics": {
            "core_modules": d1,
            "data_and_sfx": d2,
            "ugc_and_copy": d3,
            "package_budget": d4,
            "save_contract": d5,
            "redlines": d6,
        },
        "timestamp": datetime.datetime.now(bj_tz).isoformat(),
    }

    if not no_write_receipt:
        with open(receipt_path, "w", encoding="utf-8", newline="\n") as f:
            json.dump(receipt, f, ensure_ascii=False, indent=2)

    all_passed = all([c1, c2, c3, c4, c5, c6])
    bd = d4.get("breakdown", {})
    summary_out = {
        "all_passed": all_passed,
        "compileType": d6.get("compileType", "game"),
        "parityTablesVerified": d2.get("stats", {}).get("dataBundleParity", {}).get("parityTablesVerified", 0),
        "all_core_modules_implemented": c1,
        "data_and_sfx_complete": c2,
        "zero_ugc_and_compliant_copy": c3,
        "main_package_under_2_5mb": c4,
        "save_contract_verified": c5,
        "redlines_clean": c6,
        "packagedKB": d4.get("packagedKB"),
        "packagedMB": d4.get("packagedMB"),
        "totalAllPackagesMB": d4.get("totalAllPackagesMB"),
        "subpackages": d4.get("subpackages", {}),
        "packagedFileCount": d4.get("packagedFileCount"),
        "artPngCount": bd.get("artPng", {}).get("count", 0),
        "artPngKB": bd.get("artPng", {}).get("kb", 0),
        "sfxWavKB": bd.get("sfxWav", {}).get("kb", 0),
        "bgmMp3Count": bd.get("bgmMp3", {}).get("count", 0),
        "bgmMp3KB": bd.get("bgmMp3", {}).get("kb", 0),
        "voicesMp3KB": bd.get("voicesMp3", {}).get("kb", 0),
        "codeAndDataKB": bd.get("codeAndData", {}).get("kb", 0),
    }
    if not all_passed:
        summary_out["failed_details"] = {
            "core_modules": d1.get("errors", []) if not c1 else [],
            "data_and_sfx": d2.get("errors", []) if not c2 else [],
            "ugc_and_copy": d3.get("violations", []) if not c3 else [],
            "package_budget": d4.get("errors", []) if not c4 else [],
            "save_contract": d5.get("error", "") if not c5 else "",
            "redlines": d6.get("errors", []) if not c6 else [],
        }
    print(json.dumps(summary_out, ensure_ascii=False, indent=2))

    if not all_passed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
