import datetime
import fnmatch
import json
import os
import re
import subprocess
import wave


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
        "core/AssetManifest.js": 80,
        "core/StoryEngine.js": 120,
        "core/CampMinigames.js": 160,
        "core/HuntingRenderer.js": 220,
        "pages/index/index.js": 450,
        "pages/index/index.wxml": 200,
        "pages/index/index.wxss": 220,
        "pages/index/index.json": 4,
        "tools/build_art_assets.py": 120,
    }
    stub_tokens = ["TO" + "DO", "FIX" + "ME", "待实现", "空函数桩"]
    details = {"lineCounts": {}, "errors": []}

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
            proc = subprocess.run(
                ["node", "--check", full],
                capture_output=True,
                text=True,
                cwd=ROOT,
            )
            if proc.returncode != 0:
                details["errors"].append(f"Syntax error in {rel}: {proc.stderr.strip()}")
        elif rel == "tools/build_art_assets.py":
            proc = subprocess.run(
                ["python", full, "--self-test"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                cwd=ROOT,
            )
            if proc.returncode != 0:
                details["errors"].append(f"build_art_assets self-test failed: {proc.stderr.strip() or proc.stdout.strip()}")

    return len(details["errors"]) == 0, details


def check_data_and_sfx():
    errors = []
    stats = {}
    try:
        scenes = read_utf8_no_bom_json("data/scenes_3acts.json")
        equip = read_utf8_no_bom_json("data/equipment_seed.json")
        chars = read_utf8_no_bom_json("data/characters_10.json")
        dlgs = read_utf8_no_bom_json("data/dialogues_v1.json")
        _ = read_utf8_no_bom_json("project.config.json")
        _ = read_utf8_no_bom_json("app.json")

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

        if len(acts) != 3:
            errors.append(f"Expected 3 acts, got {len(acts)}")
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
  dialogues: 'dialogues_v1.json'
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
delete global.wx;
delete require.cache[require.resolve('./core/DataRegistry')];
console.log(JSON.stringify({ parityTablesVerified: 4, wxReadFileCount }));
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
    for req_label in ("凡尘境", "凶兽境", "荒神境", "郑庖丁", "古渡鱼篓", "炉火百炼", "庖丁解兽", "文武煎茶", "山海兽谱"):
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
    audit_sensitive = ["恶" + "魔", "地" + "狱", "屠" + "户", "流" + "血", "扣" + "血", "血" + "量"]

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
    for jname in ("scenes_3acts.json", "equipment_seed.json", "characters_10.json", "dialogues_v1.json"):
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

    # 3) core/ 与 pages/ JS 字符串字面量（剥除注释与模板插值表达式后含中文的玩家提示）检查
    for scan_dir in ("core", "pages"):
        for dp, _, fns in os.walk(os.path.join(ROOT, scan_dir)):
            for fn in fns:
                if not fn.endswith(".js"):
                    continue
                fp = os.path.join(dp, fn)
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

    return len(hits) == 0, {"violations": hits}


def check_main_package_budget():
    proj = read_utf8_no_bom_json("project.config.json")
    ignore_rules = proj.get("packOptions", {}).get("ignore", [])
    ignored_folders = {r["value"].strip("/") for r in ignore_rules if r.get("type") == "folder"}
    ignored_files = {r["value"] for r in ignore_rules if r.get("type") == "file"}
    ignored_globs = [r["value"] for r in ignore_rules if r.get("type") == "glob"]

    required_ignored_folders = {"tools", "operations", "governance", ".agents", "docs"}
    errors = []
    missing_ignores = required_ignored_folders - ignored_folders
    if missing_ignores:
        errors.append(f"Missing packOptions.ignore folders: {sorted(missing_ignores)}")
    if "*.md" not in ignored_globs:
        errors.append("Missing *.md in packOptions.ignore")
    if "raw_art/**" not in ignored_globs and "raw_art" not in ignored_folders:
        errors.append("Missing raw_art/** in packOptions.ignore")
    if "data/*.json" not in ignored_globs:
        errors.append("Missing data/*.json in packOptions.ignore for main package slimming")

    excluded_data_json_bytes = 0
    for jname in ("scenes_3acts.json", "equipment_seed.json", "characters_10.json", "dialogues_v1.json"):
        jp = os.path.join(ROOT, "data", jname)
        if os.path.isfile(jp):
            excluded_data_json_bytes += os.path.getsize(jp)

    packaged_bytes = 0
    packaged_files = []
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
            packaged_bytes += sz
            packaged_files.append((rel_file, sz))

            if fname.endswith((".psd", ".flac")):
                errors.append(f"Forbidden raw asset in package: {rel_file}")
            if fname.endswith(".wav") and not rel_file.startswith("assets_main/sfx/"):
                errors.append(f"Stray wav outside assets_main/sfx/: {rel_file}")

    packaged_names = {rel_f for rel_f, _ in packaged_files}
    if "data/DataBundle.js" not in packaged_names:
        errors.append("data/DataBundle.js must remain in main package")
    leaked_data_json = sorted(rel_f for rel_f in packaged_names if rel_f.startswith("data/") and rel_f.endswith(".json"))
    if leaked_data_json:
        errors.append(f"Redundant data/*.json still packaged: {leaked_data_json}")

    limit_bytes = int(1.2 * 1024 * 1024)
    if packaged_bytes > limit_bytes:
        errors.append(f"Main package {packaged_bytes} bytes > 1.2 MB ({limit_bytes})")
    if packaged_bytes > 590 * 1024:
        errors.append(f"Expected slimmed main package <= 590 KB after ignoring data/*.json, got {round(packaged_bytes / 1024, 2)} KB")

    return len(errors) == 0, {
        "packagedBytes": packaged_bytes,
        "packagedKB": round(packaged_bytes / 1024, 2),
        "excludedDataJsonBytes": excluded_data_json_bytes,
        "excludedDataJsonKB": round(excluded_data_json_bytes / 1024, 2),
        "preSlimEstimatedKB": round((packaged_bytes + excluded_data_json_bytes) / 1024, 2),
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

// 1. 验证普通难度 1000 次击杀首领/精英：暗金、精品、魔法掉落数严格为 0，100% 白装
let normalUniques = 0;
let normalNonWhite = 0;
const bearBoss = DataRegistry.getScenes().bosses[0];
for (let i = 0; i < 1000; i += 1) {
  const res = LootEngine.rollKillDrops({
    target: bearBoss,
    isBoss: true,
    difficulty: 'normal',
    totalMF: 300,
    unlockedBlueprints: []
  });
  if (res.equipment.rarity === 'unique') normalUniques += 1;
  if (res.equipment.rarity !== 'white') normalNonWhite += 1;
  assert.strictEqual(res.charm, null, 'Normal difficulty must drop 0 charms');
  assert.strictEqual(res.blueprint, null, 'Normal difficulty must drop 0 blueprints');
}
assert.strictEqual(normalUniques, 0, 'Normal 1000 drops must yield 0 uniques');
assert.strictEqual(normalNonWhite, 0, 'Normal 1000 drops must yield 100% white');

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
assert.strictEqual(normStats.mf, 0, 'Normal difficulty must seal MF to 0');
assert.strictEqual(normStats.slotStates.mainHand.sealed, true, 'Unique bow must be marked sealed in normal');
assert.strictEqual(save.equipped.mainHand.templateId, 'u_chuanyun_bow', 'Sealed item must remain equipped');
assert.strictEqual(save.equipped.offHand.subType, 'quiver', 'Two-hand bow + quiver must remain compatible');

SaveContract.setDifficulty(save, 'hell');
const hellStats = SaveContract.computeEffectiveStats(save);
assert(hellStats.mf >= 27, 'Switching back to hell must restore unique + charm MF');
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
  assert(entry && entry.path.startsWith('/assets/art/') && entry.path.endsWith('.webp'), `Missing portrait slot ${pk}`);
  const meta = AssetManifest.getPortraitRenderMeta(pk);
  assert(meta && typeof meta.sealText === 'string' && meta.sealText.length >= 1, `Missing seal fallback for ${pk}`);
}
assert(AssetManifest.getAssetEntry('bow_fp').path === '/assets/art/bow_fp.webp', 'Missing bow_fp slot');
for (const m of DataRegistry.getScenes().monsters) {
  const mEntry = AssetManifest.getAssetEntry(m.id);
  assert(mEntry && mEntry.path.endsWith('.webp'), `Missing monster art slot ${m.id}`);
}
for (const b of ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king', 'boss_taotie', 'taotie_world_boss']) {
  const bEntry = AssetManifest.getAssetEntry(b);
  assert(bEntry && bEntry.path.endsWith('.webp'), `Missing boss art slot ${b}`);
}
for (const bg of ['bg_forest_mist', 'bg_snow_peak', 'bg_shennong_gorge']) {
  const bgEntry = AssetManifest.getAssetEntry(bg);
  assert(bgEntry && bgEntry.path.endsWith('.webp'), `Missing background art slot ${bg}`);
}
assert.strictEqual(AssetManifest.resolveCanvasSprite(null, 'hero_hunter'), null, 'Must fallback cleanly when art missing');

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
assert.strictEqual(SaveContract.computeEffectiveStats(bondSave).mf, 0, 'Normal difficulty MF must remain 0 even with bonds');
SaveContract.setDifficulty(bondSave, 'hell');

// (e) 老胡知己降低铁匠锻造铜钱消耗 & 江畔渔翁同心提升灵饵双倍产出
StoryEngine.addBondAffinity(bondSave, 'tieshou_laohu', 40);
bondSave.essence = 10;
bondSave.gold = 200;
const bpGoldCfg = DataRegistry.getEquipmentSeed().blueprints.find((b) => b.blueprintId === 'bp_gold_wolf_quiver');
const goldBeforeCraft = bondSave.gold;
const craftRes = SaveContract.craftFromBlueprint(bondSave, 'bp_gold_wolf_quiver');
assert.strictEqual(craftRes.ok, true);
assert(goldBeforeCraft - bondSave.gold < bpGoldCfg.goldCost, 'Lao Hu bond must discount smith blueprint gold cost');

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
const forgedCraftRes = SaveContract.craftFromBlueprint(mgSave, 'bp_gold_wolf_quiver', masterForge);
assert.strictEqual(forgedCraftRes.ok, true);
assert((forgedCraftRes.crafted.stats.armorPen || 0) >= 6, 'Master forged item must gain bonus armorPen affix');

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
const bagBowId = forgedCraftRes.crafted.instanceId;
const preTemperAtk = forgedCraftRes.crafted.stats.atk;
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

console.log(JSON.stringify({
  normalUniques,
  hellZeroMfUniques,
  hellHighMfUniques,
  restoredHellMF: hellStats.mf,
  matrixRowVerified: pawRow,
  taotieStageVerified: taotie.worldBossStage,
  riverBaitVerified: baitRow,
  assetSlotCount: Object.keys(AssetManifest.ASSET_SLOTS).length,
  bondRosterVerified: true,
  campMinigamesVerified: true,
  wenwuTeaAtomicVerified: true,
  inFlightArrowsEscrowVerified: true,
  encounterSuYueniangVerified: true,
  inventoryCapsAndPersistToastVerified: true,
  lifecycleAndRealTimersVerified: true
}));
"""
    proc = subprocess.run(
        ["node", "-"],
        input=node_script,
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=ROOT,
    )
    if proc.returncode != 0:
        return False, {"error": proc.stderr.strip() or proc.stdout.strip()}
    return True, {"simulation": json.loads(proc.stdout.strip())}


def check_redlines_clean():
    errors = []
    abs_root = os.path.abspath(ROOT)
    if not abs_root.upper().startswith("H:"):
        errors.append(f"Workspace is not on H: drive ({abs_root})")

    proj = read_utf8_no_bom_json("project.config.json")
    if not proj.get("appid"):
        errors.append("Missing appid in project.config.json")
    if proj.get("compileType") != "miniprogram":
        errors.append(f"compileType must remain 'miniprogram', got {proj.get('compileType')}")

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
            with open(fpath, "r", encoding="utf-8") as f:
                text = f.read()
            for needle in forbidden_Needles:
                if needle in text:
                    errors.append(f"{rel}: matched redline token '{needle}'")

    return len(errors) == 0, {"appid": proj.get("appid"), "errors": errors}


def main():
    receipt_dir = os.path.join(ROOT, "operations", "receipts")
    os.makedirs(receipt_dir, exist_ok=True)
    receipt_path = os.path.join(receipt_dir, "v1_deploy_ready.receipt.json")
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
        "version": "1.0.0",
        "all_core_modules_implemented": c1,
        "data_and_sfx_complete": c2,
        "zero_ugc_and_compliant_copy": c3,
        "main_package_under_2_5mb": c4,
        "save_contract_verified": c5,
        "redlines_clean": c6,
        "summary_metrics": {
            "packagedKB": d4.get("packagedKB"),
            "packagedFileCount": d4.get("packagedFileCount"),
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

    with open(receipt_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(receipt, f, ensure_ascii=False, indent=2)

    all_passed = all([c1, c2, c3, c4, c5, c6])
    print(json.dumps({
        "all_passed": all_passed,
        "all_core_modules_implemented": c1,
        "data_and_sfx_complete": c2,
        "zero_ugc_and_compliant_copy": c3,
        "main_package_under_2_5mb": c4,
        "save_contract_verified": c5,
        "redlines_clean": c6,
        "packagedKB": d4.get("packagedKB"),
        "totalSfxKB": round((d2.get("stats", {}).get("totalSfxBytes", 0)) / 1024, 2)
    }, ensure_ascii=False, indent=2))

    if not all_passed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
