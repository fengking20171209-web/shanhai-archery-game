const PlatformAdapter = require('./PlatformAdapter');
const AudioManager = require('./AudioManager');
const ShanhaiWeChatVfxKernel = require('./ShanhaiWeChatVfxKernel');
const SUBPACKAGE_STATES = {
pkg_art_hd: { name: 'pkg_art_hd', status: 'idle', ready: false, progress: 0, error: '' },
pkg_audio: { name: 'pkg_audio', status: 'idle', ready: false, progress: 0, error: '' },
pkg_tavern: { name: 'pkg_tavern', status: 'idle', ready: false, progress: 0, error: '' },
pkg_loot: { name: 'pkg_loot', status: 'idle', ready: false, progress: 0, error: '' },
pkg_porcelain: { name: 'pkg_porcelain', status: 'idle', ready: false, progress: 0, error: '' }
};
const ASSET_REGISTRY = {
porc_01_qinghua_L: { key: 'porc_01_qinghua_L', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_01_qinghua_L.webp', width: 768, height: 1152 },
porc_01_qinghua_R: { key: 'porc_01_qinghua_R', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_01_qinghua_R.webp', width: 768, height: 1152 },
porc_02_ru_L: { key: 'porc_02_ru_L', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_02_ru_L.webp', width: 768, height: 1152 },
porc_02_ru_R: { key: 'porc_02_ru_R', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_02_ru_R.webp', width: 768, height: 1152 },
porc_03_jun_L: { key: 'porc_03_jun_L', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_03_jun_L.webp', width: 768, height: 1152 },
porc_03_jun_R: { key: 'porc_03_jun_R', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_03_jun_R.webp', width: 768, height: 1152 },
porc_04_ge_L: { key: 'porc_04_ge_L', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_04_ge_L.webp', width: 768, height: 1152 },
porc_04_ge_R: { key: 'porc_04_ge_R', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_04_ge_R.webp', width: 768, height: 1152 },
porc_05_ding_L: { key: 'porc_05_ding_L', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_05_ding_L.webp', width: 768, height: 1152 },
porc_05_ding_R: { key: 'porc_05_ding_R', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_05_ding_R.webp', width: 768, height: 1152 },
porc_06_guan_L: { key: 'porc_06_guan_L', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_06_guan_L.webp', width: 768, height: 1152 },
porc_06_guan_R: { key: 'porc_06_guan_R', pkg: 'pkg_porcelain', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_06_guan_R.webp', width: 768, height: 1152 },
bg_camp: { key: 'bg_camp', pkg: 'main', category: 'bg', path: 'assets_main/art/bg_camp.webp', width: 460, height: 780 },
bg_act1_far: { key: 'bg_act1_far', pkg: 'main', category: 'bg', path: 'assets_main/art/bg_act1_far.webp', width: 540, height: 880 },
bg_act1_mid: { key: 'bg_act1_mid', pkg: 'main', category: 'bg', path: 'assets_main/art/bg_act1_mid.webp', width: 540, height: 880 },
bg_act1_near: { key: 'bg_act1_near', pkg: 'main', category: 'bg', path: 'assets_main/art/bg_act1_near.webp', width: 540, height: 880 },
ui_panel_9slice: { key: 'ui_panel_9slice', pkg: 'main', category: 'ui', path: 'assets_main/art/ui_panel_9slice.webp', width: 192, height: 192 },
icon_quiver_leather: { key: 'icon_quiver_leather', pkg: 'main', category: 'icon', path: 'assets_main/art/icon_quiver_leather.webp', width: 160, height: 160 },
icon_quiver_spirit: { key: 'icon_quiver_spirit', pkg: 'main', category: 'icon', path: 'assets_main/art/icon_quiver_spirit.webp', width: 160, height: 160 },
hero_hunter: { key: 'hero_hunter', pkg: 'main', category: 'portrait', path: 'assets_main/art/hero_hunter.webp', width: 420, height: 420, anchorX: 0.5, anchorY: 0.92 },
bow_first_person: { key: 'bow_first_person', pkg: 'main', category: 'weapon_fp', path: 'assets_main/art/bow_first_person.webp', width: 270, height: 480 },
crossbow_first_person: { key: 'crossbow_first_person', pkg: 'main', category: 'weapon_fp', path: 'assets_main/art/crossbow_first_person.webp', width: 333, height: 480 },
heroine_jinghong: { key: 'heroine_jinghong', pkg: 'main', category: 'portrait', path: 'assets_main/art/heroine_jinghong.webp', width: 249, height: 256 },
heroine_su_xiaochu: { key: 'heroine_su_xiaochu', pkg: 'main', category: 'portrait', path: 'assets_main/art/heroine_su_xiaochu.webp', width: 200, height: 256 },
heroine_yixian: { key: 'heroine_yixian', pkg: 'main', category: 'portrait', path: 'assets_main/art/heroine_yixian.webp', width: 229, height: 256 },
heroine_linghu: { key: 'heroine_linghu', pkg: 'main', category: 'portrait', path: 'assets_main/art/heroine_linghu.webp', width: 242, height: 256 },
npc_qinji: { key: 'npc_qinji', pkg: 'main', category: 'portrait', path: 'assets_main/art/npc_qinji.webp', width: 254, height: 256 },
hero_lu_qingzhou: { key: 'hero_lu_qingzhou', pkg: 'main', category: 'portrait', path: 'assets_main/art/hero_lu_qingzhou.webp', width: 256, height: 256 },
hero_xiao_hanyi: { key: 'hero_xiao_hanyi', pkg: 'main', category: 'portrait', path: 'assets_main/art/hero_xiao_hanyi.webp', width: 256, height: 255 },
hero_lao_hu: { key: 'hero_lao_hu', pkg: 'main', category: 'portrait', path: 'assets_main/art/hero_lao_hu.webp', width: 253, height: 256 },
hero_yu_weng: { key: 'hero_yu_weng', pkg: 'main', category: 'portrait', path: 'assets_main/art/hero_yu_weng.webp', width: 255, height: 256 },
npc_zheng_paoding: { key: 'npc_zheng_paoding', pkg: 'main', category: 'portrait', path: 'assets_main/art/npc_zheng_paoding.webp', width: 227, height: 256 },
beast_yutu: { key: 'beast_yutu', pkg: 'main', category: 'monster', path: 'assets_main/art/beast_yutu.webp', width: 320, height: 262, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.34, weakXRatio: 0.08 },
beast_linglu: { key: 'beast_linglu', pkg: 'main', category: 'monster', path: 'assets_main/art/beast_linglu.webp', width: 340, height: 317, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.28, weakXRatio: 0.06 },
beast_yezhu: { key: 'beast_yezhu', pkg: 'main', category: 'monster', path: 'assets_main/art/beast_yezhu.webp', width: 340, height: 251, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.38, weakXRatio: 0.10 },
beast_qingshe: { key: 'beast_qingshe', pkg: 'main', category: 'monster', path: 'assets_main/art/beast_qingshe.webp', width: 340, height: 295, anchorX: 0.5, anchorY: 0.86, weakYRatio: 0.28, weakXRatio: 0.04 },
beast_chili: { key: 'beast_chili', pkg: 'main', category: 'monster', path: 'assets_main/art/beast_chili.webp', width: 320, height: 317, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.32, weakXRatio: 0.06 },
boss_xiong: { key: 'boss_xiong', pkg: 'main', category: 'boss', path: 'assets_main/art/boss_xiong.webp', width: 304, height: 440, anchorX: 0.5, anchorY: 0.90, weakYRatio: 0.30, weakXRatio: 0.0 },
bg_act2_far: { key: 'bg_act2_far', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_far', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act2_far.webp', width: 720, height: 1180 },
bg_act2_mid: { key: 'bg_act2_mid', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_mid', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act2_mid.webp', width: 720, height: 1180 },
bg_act2_near: { key: 'bg_act2_near', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_near', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act2_near.webp', width: 720, height: 1180 },
bg_act3_far: { key: 'bg_act3_far', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_far', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act3_far.webp', width: 720, height: 1180 },
bg_act3_mid: { key: 'bg_act3_mid', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_mid', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act3_mid.webp', width: 720, height: 1180 },
bg_act3_near: { key: 'bg_act3_near', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_near', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act3_near.webp', width: 720, height: 1180 },
bg_tower_far: { key: 'bg_tower_far', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_far', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_tower_far.webp', width: 760, height: 1240 },
bg_tower_mid: { key: 'bg_tower_mid', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_mid', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_tower_mid.webp', width: 760, height: 1240 },
bg_tower_near: { key: 'bg_tower_near', pkg: 'pkg_art_hd', fallbackKey: 'bg_act1_near', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_tower_near.webp', width: 760, height: 1240 },
beast_shuanglang: { key: 'beast_shuanglang', pkg: 'pkg_art_hd', fallbackKey: 'beast_yutu', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_shuanglang.webp', width: 560, height: 458, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.34, weakXRatio: 0.08 },
beast_bifang: { key: 'beast_bifang', pkg: 'pkg_art_hd', fallbackKey: 'beast_qingshe', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_bifang.webp', width: 780, height: 780, anchorX: 0.5, anchorY: 0.84, weakYRatio: 0.30, weakXRatio: 0.04 },
beast_mingshe: { key: 'beast_mingshe', pkg: 'pkg_art_hd', fallbackKey: 'beast_qingshe', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_mingshe.webp', width: 560, height: 436, anchorX: 0.5, anchorY: 0.86, weakYRatio: 0.30, weakXRatio: 0.06 },
beast_shanxiao: { key: 'beast_shanxiao', pkg: 'pkg_art_hd', fallbackKey: 'beast_yezhu', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_shanxiao.webp', width: 526, height: 473, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.28, weakXRatio: 0.02 },
beast_muke: { key: 'beast_muke', pkg: 'pkg_art_hd', fallbackKey: 'beast_yezhu', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_muke.webp', width: 513, height: 486, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.26, weakXRatio: 0.0 },
beast_shikui: { key: 'beast_shikui', pkg: 'pkg_art_hd', fallbackKey: 'beast_yezhu', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_shikui.webp', width: 574, height: 475, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.30, weakXRatio: 0.0 },
boss_diao: { key: 'boss_diao', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_diao.webp', width: 472, height: 740, anchorX: 0.5, anchorY: 0.84, weakYRatio: 0.34, weakXRatio: 0.0 },
boss_yerenwang: { key: 'boss_yerenwang', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_yerenwang.webp', width: 574, height: 613, anchorX: 0.5, anchorY: 0.90, weakYRatio: 0.28, weakXRatio: 0.0 },
boss_taotie: { key: 'boss_taotie', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_taotie.webp', width: 900, height: 896, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.34, weakXRatio: 0.0 },
boss_xiong_berserk: { key: 'boss_xiong_berserk', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_xiong_berserk.webp', width: 304, height: 440, anchorX: 0.5, anchorY: 0.90, weakYRatio: 0.30, weakXRatio: 0.0 },
boss_diao_bone: { key: 'boss_diao_bone', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_diao_bone.webp', width: 459, height: 720, anchorX: 0.5, anchorY: 0.84, weakYRatio: 0.34, weakXRatio: 0.0 },
boss_tiger_thunder: { key: 'boss_tiger_thunder', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_tiger_thunder.webp', width: 560, height: 458, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.34, weakXRatio: 0.04 },
boss_huodou_flame: { key: 'boss_huodou_flame', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_huodou_flame.webp', width: 720, height: 720, anchorX: 0.5, anchorY: 0.88, weakYRatio: 0.32, weakXRatio: 0.0 },
boss_xingtian_berserk: { key: 'boss_xingtian_berserk', pkg: 'pkg_art_hd', fallbackKey: 'boss_xiong', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_xingtian_berserk.webp', width: 574, height: 613, anchorX: 0.5, anchorY: 0.90, weakYRatio: 0.28, weakXRatio: 0.0 },
leg_houyi_sun_bow: { key: 'leg_houyi_sun_bow', pkg: 'pkg_art_hd', fallbackKey: 'bow_first_person', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_houyi_sun_bow.webp', width: 420, height: 420 },
leg_kunlun_frost_xbow: { key: 'leg_kunlun_frost_xbow', pkg: 'pkg_art_hd', fallbackKey: 'crossbow_first_person', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_kunlun_frost_xbow.webp', width: 420, height: 420 },
leg_baibu_quiver: { key: 'leg_baibu_quiver', pkg: 'pkg_art_hd', fallbackKey: 'icon_quiver_spirit', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_baibu_quiver.webp', width: 420, height: 420 },
leg_qingqiu_nine_tail_pendant: { key: 'leg_qingqiu_nine_tail_pendant', pkg: 'pkg_art_hd', fallbackKey: 'heroine_linghu', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_qingqiu_nine_tail_pendant.webp', width: 420, height: 420 },
bow_xingtian_earthbreaker: { key: 'bow_xingtian_earthbreaker', pkg: 'pkg_art_hd', fallbackKey: 'bow_first_person', category: 'legendary', path: 'subpackages/pkg_art_hd/art/bow_xingtian_earthbreaker.webp', width: 420, height: 420 }
};
const SEMANTIC_KEY_MAP = {
bow_fp: 'bow_first_person',
xbow_fp: 'crossbow_first_person',
heroine_archer: 'heroine_jinghong',
su_yueniang: 'heroine_su_xiaochu',
shen_qingming: 'npc_qinji',
bai_zhi: 'heroine_yixian',
qingqiu_fox: 'heroine_linghu',
lu_qingzhou: 'hero_lu_qingzhou',
xiao_hanyi: 'hero_xiao_hanyi',
tieshou_laohu: 'hero_lao_hu',
river_fisher: 'hero_yu_weng',
zheng_paoding: 'npc_zheng_paoding',
wild_hare: 'beast_yutu',
spotted_deer: 'beast_linglu',
fierce_boar: 'beast_yezhu',
emerald_mingshe: 'beast_mingshe',
high_goose: 'beast_qingshe',
snow_hare: 'beast_shuanglang',
cliff_bharal: 'beast_linglu',
crimson_bifang: 'beast_bifang',
nuomask_shansao: 'beast_shanxiao',
lantern_muke: 'beast_muke',
lantern_muke_elite: 'beast_muke',
obsidian_stone_elite: 'beast_shikui',
treasure_red_fox: 'beast_chili',
forest_demon_archer: 'beast_shanxiao',
stone_shanxiao: 'beast_muke',
blood_wolf: 'beast_shuanglang',
crag_black_bear: 'boss_xiong',
frost_wing_bat: 'beast_bifang',
frost_wraith: 'beast_qingshe',
snow_white_wolf: 'beast_shuanglang',
tundra_giant_ape: 'beast_shikui',
bog_poison_toad: 'beast_yezhu',
miasma_wraith: 'beast_muke',
thorn_spider: 'beast_mingshe',
molten_beetle: 'beast_yezhu',
gorge_berserk_savage: 'boss_yerenwang',
iron_bear_king: 'boss_xiong',
sky_eagle_king: 'boss_diao',
flame_yeti_king: 'boss_yerenwang',
taotie_world_boss: 'boss_taotie',
tower_taotie_true: 'boss_taotie',
tower_taotie_clone: 'boss_taotie',
tower_wave1_bear: 'boss_xiong_berserk',
tower_wave2_diao: 'boss_diao_bone',
tower_wave3_tiger: 'boss_tiger_thunder',
tower_wave4_huodou: 'boss_huodou_flame',
tower_wave5_xingtian: 'boss_xingtian_berserk',
fallen_general_xingyuan: 'boss_xingtian_berserk',
hellforge_guardian: 'boss_huodou_flame',
chaos_devourer_beast: 'boss_taotie',
thunder_kui_ox_king: 'boss_xiong_berserk',
armored_halberd_bull: 'beast_yezhu',
kui_ox_valley: 'bg_act1_far',
thunder_soul_wraith: 'beast_qingshe',
lava_split_larva: 'beast_yezhu',
lava_split_mite: 'beast_yezhu',
bg_forest_mist: 'bg_act1_far',
forest_mist: 'bg_act1_far',
bg_snow_peak: 'bg_act2_far',
snow_peak: 'bg_act2_far',
bg_shennong_gorge: 'bg_act3_far',
shennong_gorge: 'bg_act3_far',
kunlun_abyss: 'bg_tower_far',
bg_tower: 'bg_tower_far',
tower_throne: 'bg_tower_far'
};
const PARALLAX_THEME_MAP = {
forest_mist: { far: 'bg_act1_far', mid: 'bg_act1_mid', near: 'bg_act1_near' },
act1: { far: 'bg_act1_far', mid: 'bg_act1_mid', near: 'bg_act1_near' },
snow_peak: { far: 'bg_act2_far', mid: 'bg_act2_mid', near: 'bg_act2_near' },
act2: { far: 'bg_act2_far', mid: 'bg_act2_mid', near: 'bg_act2_near' },
shennong_gorge: { far: 'bg_act3_far', mid: 'bg_act3_mid', near: 'bg_act3_near' },
act3: { far: 'bg_act3_far', mid: 'bg_act3_mid', near: 'bg_act3_near' },
kunlun_abyss: { far: 'bg_tower_far', mid: 'bg_tower_mid', near: 'bg_tower_near' },
act4: { far: 'bg_tower_far', mid: 'bg_tower_mid', near: 'bg_tower_near' },
kui_ox_valley: { far: 'bg_act1_far', mid: 'bg_act1_mid', near: 'bg_act1_near' },
tower_throne: { far: 'bg_tower_far', mid: 'bg_tower_mid', near: 'bg_tower_near' },
tower: { far: 'bg_tower_far', mid: 'bg_tower_mid', near: 'bg_tower_near' }
};
const imageCache = {};
const whiteFlashCache = {};
const statusVariantCache = {};
const subpackageExports = {};
const VIGNETTE_CACHE_MAX = 8;
function registerSubpackageExport(n, m) { if (n && m) subpackageExports[String(n)] = m; }
function getSubpackageExport(n) {
const k = String(n || '');
if (subpackageExports[k]) return subpackageExports[k];
if (typeof process !== 'undefined' && process && process.versions && process.versions.node && (k === 'pkg_tavern' || k === 'pkg_loot')) {
try {
const m = require(['..', k, 'game'].join('/'));
if (k === 'pkg_tavern' && m && m.TavernSystem) return (subpackageExports[k] = m.TavernSystem);
if (k === 'pkg_loot' && m) return (subpackageExports[k] = m);
} catch (e) {}
}
return null;
}
const vignetteCache = new Map();
function resolveAssetKey(rawKey) {
const k = String(rawKey || '').trim();
if (!k) return '';
if (ASSET_REGISTRY[k]) return k;
if (SEMANTIC_KEY_MAP[k]) return SEMANTIC_KEY_MAP[k];
return k;
}
function getAssetSpec(rawKey) {
const k = resolveAssetKey(rawKey);
return ASSET_REGISTRY[k] || null;
}
function isSubpackageReady(pkgName) {
if (!pkgName || pkgName === 'main') return true;
return Boolean(SUBPACKAGE_STATES[pkgName] && SUBPACKAGE_STATES[pkgName].ready);
}
function resolveEffectiveSpec(rawKey) {
const spec = getAssetSpec(rawKey);
if (!spec) return null;
if (isSubpackageReady(spec.pkg)) {
return spec;
}
if (spec.fallbackKey && ASSET_REGISTRY[spec.fallbackKey]) {
return ASSET_REGISTRY[spec.fallbackKey];
}
return spec;
}
const STATUS_TINT_MAP = {
frozen: 'rgba(104, 212, 255, 0.58)',
poison: 'rgba(64, 224, 118, 0.54)',
petrify: 'rgba(110, 118, 130, 0.72)'
};
function buildWhiteFlashSilhouette(cacheKey, img, spec) {
if (!img) return null;
if (Object.prototype.hasOwnProperty.call(whiteFlashCache, cacheKey)) {
return whiteFlashCache[cacheKey];
}
if (!spec || (spec.category !== 'monster' && spec.category !== 'boss')) return null;
const srcW = Number(img.naturalWidth || img.width || spec.width || 256);
const srcH = Number(img.naturalHeight || img.height || spec.height || 256);
const halfW = Math.max(24, Math.round(srcW * 0.5));
const halfH = Math.max(24, Math.round(srcH * 0.5));
let whiteCanvas = ShanhaiWeChatVfxKernel.bakeStatusVariant(img, 0, 0, srcW, srcH, halfW, halfH, '#ffffff');
if (!whiteCanvas) {
const oc = PlatformAdapter.createOffscreenCanvas(halfW, halfH);
if (oc && typeof oc.getContext === 'function') {
try {
const octx = oc.getContext('2d');
if (octx) {
octx.clearRect(0, 0, halfW, halfH);
octx.drawImage(img, 0, 0, halfW, halfH);
octx.globalCompositeOperation = 'source-atop';
octx.fillStyle = '#ffffff';
octx.fillRect(0, 0, halfW, halfH);
octx.globalCompositeOperation = 'source-over';
whiteCanvas = oc;
}
} catch (err) {
whiteCanvas = null;
}
}
}
whiteFlashCache[cacheKey] = whiteCanvas || null;
if (!statusVariantCache[cacheKey]) {
const stScale = Math.min(0.5, 128 / Math.max(srcW, srcH, 1));
const stW = Math.max(24, Math.round(srcW * stScale));
const stH = Math.max(24, Math.round(srcH * stScale));
const variants = {};
const sk = Object.keys(STATUS_TINT_MAP);
for (let i = 0; i < sk.length; i += 1) {
const k = sk[i];
variants[k] = ShanhaiWeChatVfxKernel.bakeStatusVariant(img, 0, 0, srcW, srcH, stW, stH, STATUS_TINT_MAP[k]);
}
statusVariantCache[cacheKey] = variants;
}
return whiteFlashCache[cacheKey];
}
function getWhiteFlashCanvas(rawKey) {
const eff = resolveEffectiveSpec(rawKey);
if (!eff) return null;
return whiteFlashCache[eff.key] || null;
}
function getStatusVariantCanvas(rawKey, statusName) {
const eff = resolveEffectiveSpec(rawKey);
if (!eff || !statusName) return null;
const map = statusVariantCache[eff.key];
return (map && map[statusName]) || null;
}
function loadImageRecord(canvasNode, spec) {
if (!spec) return null;
const cacheKey = spec.key;
const existing = imageCache[cacheKey];
if (existing) {
if (existing.failed) return null;
return existing.loaded ? existing.img : null;
}
const img = PlatformAdapter.createImage(canvasNode);
if (!img) return null;
const rec = {
key: cacheKey,
path: spec.path,
loaded: false,
failed: false,
img: null,
naturalWidth: spec.width,
naturalHeight: spec.height
};
imageCache[cacheKey] = rec;
try {
img.onload = () => {
rec.img = img;
rec.loaded = true;
if (img.naturalWidth > 0) rec.naturalWidth = img.naturalWidth;
if (img.naturalHeight > 0) rec.naturalHeight = img.naturalHeight;
if (spec.category === 'monster' || spec.category === 'boss') {
buildWhiteFlashSilhouette(cacheKey, img, spec);
}
};
img.onerror = () => {
rec.failed = true;
rec.loaded = false;
};
img.src = spec.path;
} catch (err) {
rec.failed = true;
}
return null;
}
function resolveSprite(canvasNode, rawKey) {
const eff = resolveEffectiveSpec(rawKey);
if (!eff) return null;
const img = loadImageRecord(canvasNode, eff);
if (img) return img;
if (eff.fallbackKey && ASSET_REGISTRY[eff.fallbackKey]) {
return loadImageRecord(canvasNode, ASSET_REGISTRY[eff.fallbackKey]);
}
return null;
}
function resolveParallaxLayers(canvasNode, themeKey) {
const t = PARALLAX_THEME_MAP[String(themeKey || 'forest_mist')] || PARALLAX_THEME_MAP.forest_mist;
return {
far: resolveSprite(canvasNode, t.far),
mid: resolveSprite(canvasNode, t.mid),
near: resolveSprite(canvasNode, t.near)
};
}
function getVignetteOverlay(width, height, edgeAlpha) {
const w = Math.max(48, Math.round((Number(width) || 390) * 0.5));
const h = Math.max(48, Math.round((Number(height) || 844) * 0.5));
const rawAlpha = typeof edgeAlpha === 'number' ? edgeAlpha : 0.15;
const alpha = Math.max(0, Math.min(0.18, rawAlpha));
const key = `${w}x${h}_${alpha.toFixed(2)}`;
if (vignetteCache.has(key)) {
const hit = vignetteCache.get(key);
vignetteCache.delete(key);
vignetteCache.set(key, hit);
return hit;
}
const cacheVignette = (val) => {
while (vignetteCache.size >= VIGNETTE_CACHE_MAX) {
const oldestKey = vignetteCache.keys().next().value;
if (oldestKey === undefined) break;
vignetteCache.delete(oldestKey);
}
vignetteCache.set(key, val);
return val;
};
const oc = PlatformAdapter.createOffscreenCanvas(w, h);
if (!oc || typeof oc.getContext !== 'function') return cacheVignette(null);
try {
const octx = oc.getContext('2d');
if (!octx) return cacheVignette(null);
const cx = w * 0.5;
const cy = h * 0.48;
const innerR = Math.min(w, h) * 0.38;
const outerR = Math.hypot(w * 0.56, h * 0.58);
const grad = octx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
grad.addColorStop(0, 'rgba(6, 7, 10, 0)');
grad.addColorStop(0.68, `rgba(6, 7, 10, ${(alpha * 0.25).toFixed(3)})`);
grad.addColorStop(1, `rgba(4, 5, 8, ${alpha.toFixed(3)})`);
octx.fillStyle = grad;
octx.fillRect(0, 0, w, h);
return cacheVignette(oc);
} catch (err) {
return cacheVignette(null);
}
}
function computeCalibratedHitboxes(rawKey, baseBodyRadius, baseWeakspotRadius, perspectiveScale, isBoss) {
const spec = getAssetSpec(rawKey);
const rec = spec ? imageCache[spec.key] : null;
const pxW = (rec && rec.naturalWidth) || (spec && spec.width) || 320;
const pxH = (rec && rec.naturalHeight) || (spec && spec.height) || 320;
const aspect = Math.max(0.45, Math.min(1.85, pxW / Math.max(1, pxH)));
const scale = Number(perspectiveScale) || 1;
const baseR = (Number(baseBodyRadius) || (isBoss ? 56 : 28)) * scale;
const weakBaseR = (Number(baseWeakspotRadius) || (isBoss ? 18 : 11)) * scale;
const anchorX = (spec && typeof spec.anchorX === 'number') ? spec.anchorX : 0.5;
const anchorY = (spec && typeof spec.anchorY === 'number') ? spec.anchorY : (isBoss ? 0.89 : 0.88);
const refSpan = baseR * (isBoss ? 2.55 : 2.38);
let drawW = refSpan;
let drawH = refSpan;
if (aspect >= 1) {
drawW = refSpan * Math.min(1.24, Math.sqrt(aspect));
drawH = drawW / aspect;
} else {
drawH = refSpan * Math.min(1.30, Math.sqrt(1 / aspect));
drawW = drawH * aspect;
}
const bodyW = drawW * (isBoss ? 0.78 : 0.84);
const bodyH = drawH * (isBoss ? 0.80 : 0.82);
const centerOffsetY = (0.5 - anchorY) * drawH;
const weakYRatio = (spec && typeof spec.weakYRatio === 'number') ? spec.weakYRatio : (isBoss ? 0.30 : 0.32);
const weakXRatio = (spec && typeof spec.weakXRatio === 'number') ? spec.weakXRatio : 0.0;
const weakOffsetX = weakXRatio * drawW;
const weakOffsetY = (weakYRatio - anchorY) * drawH;
const weakW = Math.max(weakBaseR * 2.1, drawW * (isBoss ? 0.28 : 0.34));
const weakH = Math.max(weakBaseR * 2.1, drawH * (isBoss ? 0.24 : 0.32));
return {
assetKey: spec ? spec.key : String(rawKey || ''),
aspectRatio: Math.round(aspect * 1000) / 1000,
anchorX,
anchorY,
drawW,
drawH,
bodyHitbox: {
offsetX: 0,
offsetY: centerOffsetY,
width: bodyW,
height: bodyH,
radiusX: bodyW * 0.5,
radiusY: bodyH * 0.5
},
weakspotRect: {
offsetX: weakOffsetX,
offsetY: weakOffsetY,
width: weakW,
height: weakH,
radius: Math.max(weakBaseR, Math.min(weakW, weakH) * 0.5)
}
};
}
function prewarmGroup(canvasNode, pkgName) {
if (!canvasNode) return;
const keys = Object.keys(ASSET_REGISTRY);
for (let i = 0; i < keys.length; i += 1) {
const spec = ASSET_REGISTRY[keys[i]];
if (spec.pkg === pkgName) {
loadImageRecord(canvasNode, spec);
}
}
}
function prewarmMainAssets(canvasNode) {
prewarmGroup(canvasNode, 'main');
}
const SUBPACKAGE_WAITERS = Object.create(null);
function flushSubpackageWaiters(name, payload) {
const list = SUBPACKAGE_WAITERS[name];
SUBPACKAGE_WAITERS[name] = [];
if (!Array.isArray(list)) return;
for (let i = 0; i < list.length; i += 1) {
try { list[i](payload); } catch (e) {}
}
}
function loadSingleSubpackage(name, canvasNode, onDone) {
const st = SUBPACKAGE_STATES[name];
if (!st) {
if (typeof onDone === 'function') onDone({ ok: false, name });
return;
}
const needsCodeExport = name === 'pkg_tavern' || name === 'pkg_loot';
if (st.ready && (!needsCodeExport || Boolean(getSubpackageExport(name)))) {
if (typeof onDone === 'function') onDone({ ok: true, name, cached: true });
return;
}
if (!Array.isArray(SUBPACKAGE_WAITERS[name])) {
SUBPACKAGE_WAITERS[name] = [];
}
if (typeof onDone === 'function') {
SUBPACKAGE_WAITERS[name].push(onDone);
}
if (st.status === 'loading') {
return;
}
st.status = 'loading';
const markReady = () => {
if (needsCodeExport && !getSubpackageExport(name)) {
st.status = 'fallback';
st.ready = false;
st.error = 'subpackage_export_missing';
flushSubpackageWaiters(name, { ok: false, name, error: st.error });
return;
}
st.status = 'ready';
st.ready = true;
st.progress = 100;
st.error = '';
if (name === 'pkg_audio') {
AudioManager.setSubpackageReady('pkg_audio', true);
}
if (name === 'pkg_tavern') {
AudioManager.setSubpackageReady('pkg_tavern', true);
}
if (name === 'pkg_art_hd') {
if (canvasNode) prewarmGroup(canvasNode, 'pkg_art_hd');
ShanhaiWeChatVfxKernel.getShared().syncSubpackageHd(canvasNode, (c) => PlatformAdapter.createImage(c));
}
if (name === 'pkg_loot') {
const exp = getSubpackageExport('pkg_loot');
if (exp && exp.LootLockerCeremony && typeof exp.LootLockerCeremony.resetFailedSprites === 'function') {
exp.LootLockerCeremony.resetFailedSprites();
}
if (exp && exp.HearthstonePortraitSystem && typeof exp.HearthstonePortraitSystem.resetFailedSprites === 'function') {
exp.HearthstonePortraitSystem.resetFailedSprites();
}
}
flushSubpackageWaiters(name, { ok: true, name });
};
if (!PlatformAdapter.hasWx()) {
markReady();
return;
}
if (typeof wx.preDownloadSubpackage === 'function') {
try {
wx.preDownloadSubpackage({
name,
success() {},
fail() {}
});
} catch (e) {
}
}
if (typeof wx.loadSubpackage === 'function') {
try {
const task = wx.loadSubpackage({
name,
success() {
markReady();
},
fail(err) {
st.status = 'fallback';
st.ready = false;
st.error = (err && err.errMsg) ? String(err.errMsg) : 'load_failed';
flushSubpackageWaiters(name, { ok: false, name, error: st.error });
}
});
if (task && typeof task.onProgressUpdate === 'function') {
task.onProgressUpdate((res) => {
if (res && typeof res.progress === 'number') {
st.progress = Math.max(0, Math.min(100, res.progress));
}
});
}
return;
} catch (err) {
st.status = 'fallback';
st.ready = false;
st.error = String(err && err.message ? err.message : err);
flushSubpackageWaiters(name, { ok: false, name, error: st.error });
return;
}
}
if (
needsCodeExport
&& !getSubpackageExport(name)
&& typeof process !== 'undefined'
&& process
&& process.versions
&& process.versions.node
) {
try { require(['..', name, 'game'].join('/')); } catch (e) {}
}
if (needsCodeExport && !getSubpackageExport(name)) {
st.status = 'fallback';
st.ready = false;
st.error = 'loadSubpackage_unavailable';
flushSubpackageWaiters(name, { ok: false, name, error: st.error });
return;
}
markReady();
}
const CHAPTER_PACK_STATES = {
pkg_ch2_beiming: { id: 'pkg_ch2_beiming', title: '北冥玄冰卷', minStage: 7, maxStage: 11, preloadStage: 6, backingPkg: 'pkg_art_hd' },
pkg_ch3_kunlun: { id: 'pkg_ch3_kunlun', title: '昆仑赤焰卷', minStage: 12, maxStage: 15, preloadStage: 11, backingPkg: 'pkg_art_hd' }
};
function preloadChapterForStage(stageLevel, canvasNode) {
const stg = Math.max(1, Math.floor(Number(stageLevel) || 1));
if (stg >= 6) {
loadSingleSubpackage('pkg_art_hd', canvasNode);
loadSingleSubpackage('pkg_audio', canvasNode);
}
return getChapterPackState(stg);
}
function getChapterPackState(stageLevel) {
const stg = Math.max(1, Math.floor(Number(stageLevel) || 1));
const hdReady = isSubpackageReady('pkg_art_hd');
if (stg >= 12) {
return { chapterPack: 'pkg_ch3_kunlun', title: '昆仑赤焰卷', ready: hdReady, silhouetteFallback: !hdReady };
}
if (stg >= 7) {
return { chapterPack: 'pkg_ch2_beiming', title: '北冥玄冰卷', ready: hdReady, silhouetteFallback: !hdReady };
}
return { chapterPack: 'main_ch1', title: '青丘密林卷', ready: true, silhouetteFallback: false };
}
function prewarmSubpackages(canvasNode, onAllSettled) {
const names = ['pkg_art_hd', 'pkg_audio', 'pkg_loot'];
let remaining = names.length;
const results = {};
for (let i = 0; i < names.length; i += 1) {
const pkgName = names[i];
loadSingleSubpackage(pkgName, canvasNode, (res) => {
results[pkgName] = res;
remaining -= 1;
if (remaining <= 0 && typeof onAllSettled === 'function') {
onAllSettled(results);
}
});
}
}
function getSubpackageStatusSnapshot() {
return {
pkg_art_hd: Object.assign({}, SUBPACKAGE_STATES.pkg_art_hd),
pkg_audio: Object.assign({}, SUBPACKAGE_STATES.pkg_audio),
pkg_tavern: Object.assign({}, SUBPACKAGE_STATES.pkg_tavern),
pkg_loot: Object.assign({}, SUBPACKAGE_STATES.pkg_loot),
pkg_porcelain: Object.assign({}, SUBPACKAGE_STATES.pkg_porcelain)
};
}
function getCacheStats() {
const keys = Object.keys(imageCache);
let loaded = 0;
let failed = 0;
for (let i = 0; i < keys.length; i += 1) {
if (imageCache[keys[i]].loaded) loaded += 1;
if (imageCache[keys[i]].failed) failed += 1;
}
return {
registryTotal: Object.keys(ASSET_REGISTRY).length,
requested: keys.length,
loaded,
failed,
whiteFlashReadyCount: Object.keys(whiteFlashCache).length,
vignetteCacheCount: vignetteCache.size,
subpackages: getSubpackageStatusSnapshot()
};
}
function unloadAssetKeys(keys) {
if (!Array.isArray(keys)) return 0;
let released = 0;
for (let i = 0; i < keys.length; i += 1) {
const k = resolveAssetKey(keys[i]);
const rec = imageCache[k];
if (rec) {
if (rec.img) {
try { rec.img.onload = null; rec.img.onerror = null; rec.img.src = ''; } catch (e) {}
}
delete imageCache[k];
released += 1;
}
}
return released;
}
function resetLoaderCache() {
const ik = Object.keys(imageCache);
for (let i = 0; i < ik.length; i += 1) delete imageCache[ik[i]];
const wk = Object.keys(whiteFlashCache);
for (let i = 0; i < wk.length; i += 1) delete whiteFlashCache[wk[i]];
const sk = Object.keys(statusVariantCache);
for (let i = 0; i < sk.length; i += 1) delete statusVariantCache[sk[i]];
vignetteCache.clear();
SUBPACKAGE_STATES.pkg_art_hd.ready = false;
SUBPACKAGE_STATES.pkg_art_hd.status = 'idle';
SUBPACKAGE_STATES.pkg_art_hd.progress = 0;
SUBPACKAGE_STATES.pkg_audio.ready = false;
SUBPACKAGE_STATES.pkg_audio.status = 'idle';
SUBPACKAGE_STATES.pkg_audio.progress = 0;
SUBPACKAGE_STATES.pkg_tavern.ready = false;
SUBPACKAGE_STATES.pkg_tavern.status = 'idle';
SUBPACKAGE_STATES.pkg_tavern.progress = 0;
SUBPACKAGE_STATES.pkg_loot.ready = false;
SUBPACKAGE_STATES.pkg_loot.status = 'idle';
SUBPACKAGE_STATES.pkg_loot.progress = 0;
SUBPACKAGE_STATES.pkg_porcelain.ready = false;
SUBPACKAGE_STATES.pkg_porcelain.status = 'idle';
SUBPACKAGE_STATES.pkg_porcelain.progress = 0;
AudioManager.setSubpackageReady('pkg_audio', false);
AudioManager.setSubpackageReady('pkg_tavern', false);
}
module.exports = {
ASSET_REGISTRY,
SEMANTIC_KEY_MAP,
PARALLAX_THEME_MAP,
resolveAssetKey,
getAssetSpec,
resolveEffectiveSpec,
isSubpackageReady,
resolveSprite,
resolveParallaxLayers,
getWhiteFlashCanvas,
getStatusVariantCanvas,
getVignetteOverlay,
computeCalibratedHitboxes,
prewarmMainAssets,
prewarmSubpackages,
loadSingleSubpackage,
CHAPTER_PACK_STATES,
preloadChapterForStage,
getChapterPackState,
getSubpackageStatusSnapshot,
registerSubpackageExport,
getSubpackageExport,
getCacheStats,
unloadAssetKeys,
resetLoaderCache
};
