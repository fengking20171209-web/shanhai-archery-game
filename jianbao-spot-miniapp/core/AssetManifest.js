const AssetLoader = require('./AssetLoader');
const PACKAGED_ART_READY = {
porc_01_qinghua_L: true,
porc_01_qinghua_R: true,
porc_02_ru_L: true,
porc_02_ru_R: true,
porc_03_jun_L: true,
porc_03_jun_R: true,
porc_04_ge_L: true,
porc_04_ge_R: true,
porc_05_ding_L: true,
porc_05_ding_R: true,
porc_06_guan_L: true,
porc_06_guan_R: true,
bai_zhi: true,
bg_camp: true,
bg_forest_mist: true,
bg_shennong_gorge: true,
bg_snow_peak: true,
bg_tower: true,
boss_taotie: true,
bow_fp: true,
bow_xingtian_earthbreaker: true,
cliff_bharal: true,
crimson_bifang: true,
crossbow_first_person: true,
emerald_mingshe: true,
fierce_boar: true,
flame_yeti_king: true,
hero_hunter: true,
heroine_archer: true,
high_goose: true,
icon_quiver_leather: true,
icon_quiver_spirit: true,
iron_bear_king: true,
lantern_muke: true,
lantern_muke_elite: true,
leg_baibu_quiver: true,
leg_houyi_sun_bow: true,
leg_kunlun_frost_xbow: true,
leg_qingqiu_nine_tail_pendant: true,
lu_qingzhou: true,
nuomask_shansao: true,
obsidian_stone_elite: true,
qingqiu_fox: true,
river_fisher: true,
shen_qingming: true,
sky_eagle_king: true,
snow_hare: true,
spotted_deer: true,
su_yueniang: true,
tieshou_laohu: true,
tower_wave1_bear: true,
tower_wave2_diao: true,
tower_wave3_tiger: true,
tower_wave4_huodou: true,
tower_wave5_xingtian: true,
treasure_red_fox: true,
ui_panel_9slice: true,
wild_hare: true,
xiao_hanyi: true,
zheng_paoding: true
};
const SLOT_ALIASES = {
taotie_world_boss: 'boss_taotie',
tower_taotie_true: 'boss_taotie',
tower_taotie_clone: 'boss_taotie',
forest_mist: 'bg_forest_mist',
snow_peak: 'bg_snow_peak',
shennong_gorge: 'bg_shennong_gorge',
kunlun_abyss: 'bg_tower',
fallen_general_xingyuan: 'tower_wave5_xingtian',
hellforge_guardian: 'tower_wave4_huodou',
chaos_devourer_beast: 'boss_taotie',
thunder_kui_ox_king: 'tower_wave1_bear',
armored_halberd_bull: 'fierce_boar',
kui_ox_valley: 'bg_forest_mist',
thunder_soul_wraith: 'lantern_muke',
lava_split_larva: 'fierce_boar',
lava_split_mite: 'wild_hare',
tower_throne: 'bg_tower',
forest_demon_archer: 'nuomask_shansao',
stone_shanxiao: 'lantern_muke',
blood_wolf: 'snow_hare',
crag_black_bear: 'iron_bear_king',
frost_wing_bat: 'crimson_bifang',
frost_wraith: 'high_goose',
snow_white_wolf: 'snow_hare',
tundra_giant_ape: 'obsidian_stone_elite',
bog_poison_toad: 'fierce_boar',
miasma_wraith: 'lantern_muke',
thorn_spider: 'emerald_mingshe',
molten_beetle: 'fierce_boar',
gorge_berserk_savage: 'flame_yeti_king'
};
const ASSET_SLOTS = {
porc_01_qinghua_L: { key: 'porc_01_qinghua_L', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_01_qinghua_L.webp', name: '青花瓷', sealText: '永宣', sealColor: '#D4AF37' },
porc_01_qinghua_R: { key: 'porc_01_qinghua_R', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_01_qinghua_R.webp', name: '青花瓷', sealText: '永宣', sealColor: '#D4AF37' },
porc_02_ru_L: { key: 'porc_02_ru_L', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_02_ru_L.webp', name: '汝窑', sealText: '天青', sealColor: '#D4AF37' },
porc_02_ru_R: { key: 'porc_02_ru_R', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_02_ru_R.webp', name: '汝窑', sealText: '天青', sealColor: '#D4AF37' },
porc_03_jun_L: { key: 'porc_03_jun_L', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_03_jun_L.webp', name: '钧窑', sealText: '窑变', sealColor: '#D4AF37' },
porc_03_jun_R: { key: 'porc_03_jun_R', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_03_jun_R.webp', name: '钧窑', sealText: '窑变', sealColor: '#D4AF37' },
porc_04_ge_L: { key: 'porc_04_ge_L', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_04_ge_L.webp', name: '哥窑', sealText: '金丝', sealColor: '#D4AF37' },
porc_04_ge_R: { key: 'porc_04_ge_R', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_04_ge_R.webp', name: '哥窑', sealText: '金丝', sealColor: '#D4AF37' },
porc_05_ding_L: { key: 'porc_05_ding_L', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_05_ding_L.webp', name: '定窑', sealText: '牙白', sealColor: '#D4AF37' },
porc_05_ding_R: { key: 'porc_05_ding_R', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_05_ding_R.webp', name: '定窑', sealText: '牙白', sealColor: '#D4AF37' },
porc_06_guan_L: { key: 'porc_06_guan_L', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_06_guan_L.webp', name: '官窑', sealText: '粉青', sealColor: '#D4AF37' },
porc_06_guan_R: { key: 'porc_06_guan_R', category: 'porcelain', path: 'subpackages/pkg_porcelain/porc_06_guan_R.webp', name: '官窑', sealText: '粉青', sealColor: '#D4AF37' },
hero_hunter: { key: 'hero_hunter', category: 'portrait', path: 'assets_main/art/hero_hunter.webp', name: '秦烈', title: '束发唐甲猎魂师', sealText: '秦烈', sealColor: '#d6b065' },
bow_fp: { key: 'bow_fp', category: 'weapon_fp', path: 'assets_main/art/bow_first_person.webp', name: '反曲猎弓', title: '第一人称持弓', sealText: '神弓', sealColor: '#e6be74' },
crossbow_first_person: { key: 'crossbow_first_person', category: 'weapon_fp', path: 'assets_main/art/crossbow_first_person.webp', name: '寒霜重弩', title: '第一人称持弩', sealText: '重弩', sealColor: '#78c6ff' },
heroine_archer: { key: 'heroine_archer', category: 'portrait', path: 'assets_main/art/heroine_jinghong.webp', name: '云惊鸿', title: '飞羽女猎师', sealText: '惊鸿', sealColor: '#e69c56' },
su_yueniang: { key: 'su_yueniang', category: 'portrait', path: 'assets_main/art/heroine_su_xiaochu.webp', name: '苏月娘', title: '迎客掌柜', sealText: '月娘', sealColor: '#f28b82' },
shen_qingming: { key: 'shen_qingming', category: 'portrait', path: 'assets_main/art/npc_qinji.webp', name: '沈清茗', title: '清风茶博士', sealText: '清茗', sealColor: '#81c995' },
bai_zhi: { key: 'bai_zhi', category: 'portrait', path: 'assets_main/art/heroine_yixian.webp', name: '白芷', title: '山林医女', sealText: '白芷', sealColor: '#78d9ec' },
qingqiu_fox: { key: 'qingqiu_fox', category: 'portrait', path: 'assets_main/art/heroine_linghu.webp', name: '青丘灵狐', title: '秘林瑞兽', sealText: '灵狐', sealColor: '#f6ad55' },
lu_qingzhou: { key: 'lu_qingzhou', category: 'portrait', path: 'assets_main/art/hero_lu_qingzhou.webp', name: '陆轻舟', title: '四海行商', sealText: '轻舟', sealColor: '#63b3ed' },
xiao_hanyi: { key: 'xiao_hanyi', category: 'portrait', path: 'assets_main/art/hero_xiao_hanyi.webp', name: '萧寒衣', title: '孤峰剑客', sealText: '寒衣', sealColor: '#a3bffa' },
tieshou_laohu: { key: 'tieshou_laohu', category: 'portrait', path: 'assets_main/art/hero_lao_hu.webp', name: '铁手老胡', title: '百炼匠师', sealText: '老胡', sealColor: '#ed8936' },
river_fisher: { key: 'river_fisher', category: 'portrait', path: 'assets_main/art/hero_yu_weng.webp', name: '江畔渔翁', title: '寒江隐士', sealText: '渔翁', sealColor: '#4fd1c5' },
zheng_paoding: { key: 'zheng_paoding', category: 'portrait', path: 'assets_main/art/npc_zheng_paoding.webp', name: '郑庖丁', title: '解兽名庖', sealText: '庖丁', sealColor: '#e59866' },
wild_hare: { key: 'wild_hare', category: 'monster', path: 'assets_main/art/beast_yutu.webp', name: '林间野兔', sealText: '林兔', sealColor: '#c8b094' },
spotted_deer: { key: 'spotted_deer', category: 'monster', path: 'assets_main/art/beast_linglu.webp', name: '梅花灵鹿', sealText: '灵鹿', sealColor: '#e0a96d' },
fierce_boar: { key: 'fierce_boar', category: 'monster', path: 'assets_main/art/beast_yezhu.webp', name: '铁鬃猛山猪', sealText: '山彘', sealColor: '#a98467' },
emerald_mingshe: { key: 'emerald_mingshe', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_mingshe.webp', fallbackKey: 'high_goose', name: '翠翼鸣蛇', sealText: '鸣蛇', sealColor: '#52c4a0' },
high_goose: { key: 'high_goose', category: 'monster', path: 'assets_main/art/beast_qingshe.webp', name: '高空云雁', sealText: '云雁', sealColor: '#98c1d9' },
snow_hare: { key: 'snow_hare', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_shuanglang.webp', fallbackKey: 'wild_hare', name: '冰原霜狼', sealText: '霜狼', sealColor: '#cfe8ff' },
cliff_bharal: { key: 'cliff_bharal', category: 'monster', path: 'assets_main/art/beast_linglu.webp', name: '峭壁岩羊', sealText: '岩羊', sealColor: '#b7c4cf' },
crimson_bifang: { key: 'crimson_bifang', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_bifang.webp', fallbackKey: 'high_goose', name: '赤羽毕方', sealText: '毕方', sealColor: '#ff7b54' },
nuomask_shansao: { key: 'nuomask_shansao', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_shanxiao.webp', fallbackKey: 'fierce_boar', name: '傩面山臊', sealText: '山臊', sealColor: '#d4a373' },
lantern_muke: { key: 'lantern_muke', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_muke.webp', fallbackKey: 'fierce_boar', name: '灯笼木客', sealText: '木客', sealColor: '#76c893' },
lantern_muke_elite: { key: 'lantern_muke_elite', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_muke.webp', fallbackKey: 'fierce_boar', name: '青灯老木客', sealText: '老木', sealColor: '#52b788' },
obsidian_stone_elite: { key: 'obsidian_stone_elite', category: 'monster', path: 'subpackages/pkg_art_hd/art/beast_shikui.webp', fallbackKey: 'fierce_boar', name: '玄角石魁', sealText: '石魁', sealColor: '#9e9ec4' },
treasure_red_fox: { key: 'treasure_red_fox', category: 'monster', path: 'assets_main/art/beast_chili.webp', name: '招财赤狸', sealText: '赤狸', sealColor: '#ff9248' },
iron_bear_king: { key: 'iron_bear_king', category: 'boss', path: 'assets_main/art/boss_xiong.webp', name: '玄铁黑熊王', sealText: '熊王', sealColor: '#e07a5f' },
sky_eagle_king: { key: 'sky_eagle_king', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_diao.webp', fallbackKey: 'iron_bear_king', name: '苍穹金雕王', sealText: '雕王', sealColor: '#f4d35e' },
flame_yeti_king: { key: 'flame_yeti_king', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_yerenwang.webp', fallbackKey: 'iron_bear_king', name: '赤焰雪怪王', sealText: '焰王', sealColor: '#ff6b4a' },
boss_taotie: { key: 'boss_taotie', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_taotie.webp', fallbackKey: 'iron_bear_king', name: '吞天饕餮', sealText: '饕餮', sealColor: '#ffb703' },
tower_wave1_bear: { key: 'tower_wave1_bear', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_xiong_berserk.webp', fallbackKey: 'iron_bear_king', name: '狂化·玄铁黑熊王', sealText: '狂熊', sealColor: '#ff5252' },
tower_wave2_diao: { key: 'tower_wave2_diao', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_diao_bone.webp', fallbackKey: 'iron_bear_king', name: '青丘·蚀骨蛊雕', sealText: '蛊雕', sealColor: '#b388ff' },
tower_wave3_tiger: { key: 'tower_wave3_tiger', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_tiger_thunder.webp', fallbackKey: 'iron_bear_king', name: '昆仑·雷纹白虎', sealText: '白虎', sealColor: '#80d8ff' },
tower_wave4_huodou: { key: 'tower_wave4_huodou', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_huodou_flame.webp', fallbackKey: 'iron_bear_king', name: '赤炎·祸斗兽王', sealText: '祸斗', sealColor: '#ff8a65' },
tower_wave5_xingtian: { key: 'tower_wave5_xingtian', category: 'boss', path: 'subpackages/pkg_art_hd/art/boss_xingtian_berserk.webp', fallbackKey: 'iron_bear_king', name: '刑天残魂·战狂', sealText: '刑天', sealColor: '#ffd54f' },
bg_camp: { key: 'bg_camp', category: 'bg', path: 'assets_main/art/bg_camp.webp', name: '青松村营地', sealText: '营地', sealColor: '#e6be74' },
bg_forest_mist: { key: 'bg_forest_mist', category: 'bg', path: 'assets_main/art/bg_act1_far.webp', name: '第一境·青丘密林', sealText: '密林', sealColor: '#8bd4a6' },
bg_snow_peak: { key: 'bg_snow_peak', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act2_far.webp', fallbackKey: 'bg_forest_mist', name: '第二境·昆仑冰原', sealText: '冰原', sealColor: '#9ad0ff' },
bg_shennong_gorge: { key: 'bg_shennong_gorge', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_act3_far.webp', fallbackKey: 'bg_forest_mist', name: '第三境·幽冥焦土', sealText: '幽谷', sealColor: '#d3a6ff' },
bg_tower: { key: 'bg_tower', category: 'bg', path: 'subpackages/pkg_art_hd/art/bg_tower_far.webp', fallbackKey: 'bg_forest_mist', name: '不周绝顶·万妖王座', sealText: '通天', sealColor: '#ffd166' },
ui_panel_9slice: { key: 'ui_panel_9slice', category: 'ui', path: 'assets_main/art/ui_panel_9slice.webp', name: '鎏金边框', sealText: '金框', sealColor: '#e6be74' },
icon_quiver_leather: { key: 'icon_quiver_leather', category: 'icon', path: 'assets_main/art/icon_quiver_leather.webp', name: '兽皮箭袋', sealText: '兽袋', sealColor: '#d99a54' },
icon_quiver_spirit: { key: 'icon_quiver_spirit', category: 'icon', path: 'assets_main/art/icon_quiver_spirit.webp', name: '玄灵箭袋', sealText: '玄袋', sealColor: '#b48bff' },
leg_houyi_sun_bow: { key: 'leg_houyi_sun_bow', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_houyi_sun_bow.webp', fallbackKey: 'bow_fp', name: '后羿落日弓', sealText: '落日', sealColor: '#ff9f43' },
leg_kunlun_frost_xbow: { key: 'leg_kunlun_frost_xbow', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_kunlun_frost_xbow.webp', fallbackKey: 'crossbow_first_person', name: '昆仑寒霜弩', sealText: '寒霜', sealColor: '#70d6ff' },
leg_baibu_quiver: { key: 'leg_baibu_quiver', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_baibu_quiver.webp', fallbackKey: 'icon_quiver_spirit', name: '百步穿杨壶', sealText: '穿杨', sealColor: '#ffd166' },
leg_qingqiu_nine_tail_pendant: { key: 'leg_qingqiu_nine_tail_pendant', category: 'legendary', path: 'subpackages/pkg_art_hd/art/leg_qingqiu_nine_tail_pendant.webp', fallbackKey: 'qingqiu_fox', name: '青丘九尾佩', sealText: '九尾', sealColor: '#7bf1a8' },
bow_xingtian_earthbreaker: { key: 'bow_xingtian_earthbreaker', category: 'legendary', path: 'subpackages/pkg_art_hd/art/bow_xingtian_earthbreaker.webp', fallbackKey: 'bow_fp', name: '刑天断岳弓', sealText: '断岳', sealColor: '#c084fc' }
};
function normalizeSlotKey(rawKey) {
if (!rawKey) return '';
const k = String(rawKey);
return SLOT_ALIASES[k] || k;
}
function getAssetEntry(rawKey) {
const key = normalizeSlotKey(rawKey);
return ASSET_SLOTS[key] || null;
}
function isAssetAvailable(rawKey) {
const entry = getAssetEntry(rawKey);
if (!entry) return false;
return Boolean(PACKAGED_ART_READY[entry.key] || AssetLoader.getAssetSpec(entry.key));
}
function markAssetFailed() {
}
function getPortraitRenderMeta(rawKey) {
const entry = getAssetEntry(rawKey);
if (!entry) {
return {
artKey: String(rawKey || ''),
hasArt: false,
artPath: '',
sealText: '山海',
sealColor: '#e6be74',
name: '山海侠士'
};
}
const effSpec = AssetLoader.resolveEffectiveSpec(entry.key);
return {
artKey: entry.key,
hasArt: Boolean(effSpec),
artPath: effSpec ? effSpec.path : entry.path,
sealText: entry.sealText || entry.name.slice(0, 2),
sealColor: entry.sealColor || '#e6be74',
name: entry.name
};
}
function resolveCanvasSprite(canvasNode, rawKey) {
const key = normalizeSlotKey(rawKey);
return AssetLoader.resolveSprite(canvasNode, key);
}
function resetAssetCache() {
AssetLoader.resetLoaderCache();
}
function drawGuofengSealBadge(ctx, x, y, radius, sealText, borderColor) {
if (!ctx || !sealText) return;
const r = radius || 14;
ctx.save();
ctx.translate(x, y);
ctx.fillStyle = 'rgba(138, 34, 26, 0.86)';
ctx.beginPath();
ctx.arc(0, 0, r, 0, Math.PI * 2);
ctx.fill();
ctx.strokeStyle = borderColor || '#f0cf8e';
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
ctx.stroke();
ctx.fillStyle = '#fff1d6';
ctx.font = `bold ${Math.max(9, Math.round(r * 0.78))}px serif`;
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(String(sealText).slice(0, 2), 0, 0.5);
ctx.restore();
}
module.exports = {
PACKAGED_ART_READY,
SLOT_ALIASES,
ASSET_SLOTS,
normalizeSlotKey,
getAssetEntry,
isAssetAvailable,
markAssetFailed,
getPortraitRenderMeta,
resolveCanvasSprite,
drawGuofengSealBadge,
resetAssetCache
};
