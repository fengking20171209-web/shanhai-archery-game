const PlatformAdapter = require('../core/PlatformAdapter');
const AudioManager = require('../core/AudioManager');
const SaveContract = require('../core/SaveContract');
const LOCKER_TIMING = Object.freeze({
PANEL_SPRING_SEC: 0.38,
BACK_OVERSHOOT_C1: 1.55,
CELL_STAGGER_MS: 55,
CELL_POP_SEC: 0.22,
ORB_FLIGHT_SEC: 0.50
});
const BG_VICTORY_WEBP_PATH = 'pkg_loot/images/bg_loot_chest_victory.webp';
const ATLAS_EQUIP_WEBP_PATH = 'pkg_loot/images/atlas_loot_equip_4x4.webp';
const ATLAS_MATS_WEBP_PATH = 'pkg_loot/images/atlas_loot_materials_3x3.webp';
const ATLAS_SHANHAI_SLOTS_PNG8_PATH = 'pkg_loot/images/atlas_shanhai_slots_4x4_png8.png';
const ICON_TILE_SIZE = 128;
const RARITY_STYLES = Object.freeze({
primal: {
label: '太古',
color: '#ff6454',
nameColor: '#ff9688',
sealBg: 'rgba(138, 20, 22, 0.94)',
sealText: '#fff0d2',
glow: 'rgba(232, 68, 56, 0.34)',
innerGlow: 'rgba(255, 118, 86, 0.36)',
border: '#ff5c4a',
outerBorder: '#ffd078',
isOrnate: true
},
unique: {
label: '暗金',
color: '#ff9c2a',
nameColor: '#ffd480',
sealBg: 'rgba(132, 62, 10, 0.95)',
sealText: '#fff3d0',
glow: 'rgba(255, 156, 42, 0.38)',
innerGlow: 'rgba(255, 198, 92, 0.40)',
border: '#ff9c2a',
outerBorder: '#ffe08a',
isOrnate: true
},
legendary: {
label: '暗金',
color: '#ff9c2a',
nameColor: '#ffd480',
sealBg: 'rgba(132, 62, 10, 0.95)',
sealText: '#fff3d0',
glow: 'rgba(255, 156, 42, 0.38)',
innerGlow: 'rgba(255, 198, 92, 0.40)',
border: '#ff9c2a',
outerBorder: '#ffe08a',
isOrnate: true
},
rare: {
label: '珍品',
color: '#f5c542',
nameColor: '#ffe48a',
sealBg: 'rgba(116, 82, 14, 0.94)',
sealText: '#fff6d4',
glow: 'rgba(245, 197, 66, 0.32)',
innerGlow: 'rgba(255, 224, 122, 0.34)',
border: '#f5c542',
outerBorder: '#b88824',
isOrnate: false
},
epic: {
label: '奇珍',
color: '#a875ff',
nameColor: '#d4b8ff',
sealBg: 'rgba(72, 34, 122, 0.94)',
sealText: '#f4e8ff',
glow: 'rgba(168, 117, 255, 0.32)',
innerGlow: 'rgba(202, 166, 255, 0.34)',
border: '#a875ff',
outerBorder: '#6e45b8',
isOrnate: false
},
white: {
label: '奇珍',
color: '#a875ff',
nameColor: '#d4b8ff',
sealBg: 'rgba(72, 34, 122, 0.94)',
sealText: '#f4e8ff',
glow: 'rgba(168, 117, 255, 0.28)',
innerGlow: 'rgba(196, 158, 255, 0.30)',
border: '#a875ff',
outerBorder: '#6e45b8',
isOrnate: false
},
magic: {
label: '灵品',
color: '#4ad6b8',
nameColor: '#8ef5df',
sealBg: 'rgba(16, 84, 72, 0.94)',
sealText: '#e2fff8',
glow: 'rgba(74, 214, 184, 0.30)',
innerGlow: 'rgba(132, 240, 216, 0.32)',
border: '#4ad6b8',
outerBorder: '#2a8f7a',
isOrnate: false
},
common: {
label: '灵品',
color: '#4ad6b8',
nameColor: '#a6e8d8',
sealBg: 'rgba(22, 74, 66, 0.92)',
sealText: '#e2fff8',
glow: 'rgba(74, 214, 184, 0.22)',
innerGlow: 'rgba(120, 214, 194, 0.24)',
border: '#44b89f',
outerBorder: '#2a7566',
isOrnate: false
}
});
const LOOT_ICON_ATLAS_MAP = (() => {
const m = {};
const eq = ['eq_bow_pine','eq_bow_rosewood','eq_bow_golden_eagle','eq_xbow_bronze','eq_quiver_willow','eq_quiver_wolf','eq_armor_leather','eq_armor_mingguang','eq_helm_crown','eq_helm_iron','eq_pendant_jade','eq_ring_talisman','eq_blueprint_bamboo','eq_blueprint_bronze','eq_scroll_vermilion','eq_sunbow_shard'];
eq.forEach((k, i) => { const r = Math.floor(i / 4), c = i % 4; m[k] = { atlasKey: 'equip', row: r, col: c, sx: c * 128, sy: r * 128, sw: 128, sh: 128 }; });
const mt = ['mat_meat_boar','mat_meat_boss','mat_snake_gall','mat_iron_ore','mat_red_carapace','mat_venom_core','mat_ice_crystal','mat_beast_bone','mat_potion_celadon'];
mt.forEach((k, i) => { const r = Math.floor(i / 3), c = i % 3; m[k] = { atlasKey: 'mats', row: r, col: c, sx: c * 128, sy: r * 128, sw: 128, sh: 128 }; });
const sh = ['sh_houyi_sun_bow','sh_xingtian_bow','sh_kunlun_frost_xbow','sh_baibu_quiver','sh_belt_leather','sh_belt_xuanwu_unique','sh_legs_scale','sh_legs_qilin_unique','sh_boots_wind','sh_boots_zhuque_unique','sh_amulet_jade','sh_amulet_qingqiu_unique','sh_ring_bone','sh_ring_qingqiu_unique','sh_ring_shennong_unique','sh_charm_grand'];
sh.forEach((k, i) => { const r = Math.floor(i / 4), c = i % 4; m[k] = { atlasKey: 'shslots', row: r, col: c, sx: c * 128, sy: r * 128, sw: 128, sh: 128 }; });
return Object.freeze(m);
})();
const EXACT_ITEM_ICON_MAP = Object.freeze({
leg_houyi_sun_bow: 'eq_bow_golden_eagle',
primal_sunbow: 'eq_bow_golden_eagle',
bow_xingtian_earthbreaker: 'eq_bow_golden_eagle',
u_chuanyun_bow: 'eq_bow_rosewood',
leg_kunlun_frost_xbow: 'eq_xbow_bronze',
u_luori_crossbow: 'eq_xbow_bronze',
u_liuxing_handbow: 'eq_xbow_bronze',
u_jingwei_handbow: 'eq_xbow_bronze',
leg_baibu_quiver: 'eq_quiver_wolf',
u_qiongqi_quiver: 'eq_quiver_wolf',
u_kuafu_armor: 'eq_armor_mingguang',
u_yingzhao_helm: 'eq_helm_crown',
leg_qingqiu_nine_tail_pendant: 'eq_pendant_jade',
u_xuanwu_belt: 'sh_belt_xuanwu_unique',
u_qilin_legguards: 'sh_legs_qilin_unique',
u_zhuque_boots: 'sh_boots_zhuque_unique',
u_qingqiu_ring: 'eq_ring_talisman',
u_shennong_ring: 'eq_ring_talisman',
base_jade_amulet: 'sh_amulet_jade',
base_beast_belt: 'sh_belt_leather',
base_scale_legs: 'sh_legs_scale',
base_wind_boots: 'sh_boots_wind',
armory_blue_belt: 'sh_belt_leather',
armory_blue_boots: 'sh_boots_wind',
w_wood_bow: 'eq_bow_pine',
base_pine_bow: 'eq_bow_pine',
base_iron_xbow: 'eq_xbow_bronze',
base_swift_hxbow: 'eq_xbow_bronze',
armory_blue_crossbow: 'eq_xbow_bronze',
armory_rare_bow: 'eq_xbow_bronze',
w_willow_quiver: 'eq_quiver_willow',
base_leather_quiver: 'eq_quiver_willow',
armory_blue_quiver: 'eq_quiver_wolf',
base_hunt_coat: 'eq_armor_leather',
base_hawk_hood: 'eq_helm_crown',
base_bone_ring: 'eq_ring_talisman',
armory_rare_ring: 'eq_ring_talisman',
small_charm: 'eq_ring_talisman',
large_charm: 'sh_charm_grand',
bp_hundred_pierce_bow: 'eq_blueprint_bamboo',
bp_twin_star_hxbow: 'eq_blueprint_bamboo',
bp_gold_wolf_quiver: 'eq_blueprint_bamboo',
bp_xuanwu_coat: 'eq_blueprint_bronze',
bp_rhino_belt: 'eq_blueprint_bronze',
bp_scale_legs: 'eq_blueprint_bronze',
bp_wind_boots: 'eq_blueprint_bamboo',
bp_spirit_amulet: 'eq_blueprint_bamboo',
bp_tavern_magic: 'eq_blueprint_bamboo',
bp_tavern_rare_shard: 'eq_blueprint_bronze',
bp_tavern_rare_master: 'eq_blueprint_bronze',
relic_sunbow_shard_1: 'eq_sunbow_shard',
relic_sunbow_shard_2: 'eq_sunbow_shard',
meat_hare: 'mat_meat_boar',
meat_boar: 'mat_meat_boar',
meat_goose: 'mat_meat_boar',
meat_deer: 'mat_meat_boar',
meat_roast_feast: 'mat_meat_boar',
meat_boss_paw: 'mat_meat_boss',
meat_boss_wing: 'mat_meat_boss',
meat_boss_prime: 'mat_meat_boss',
herb_snake_gall: 'mat_snake_gall',
herb_bear_gall: 'mat_snake_gall',
bait_musk_liver: 'mat_meat_boar',
bait_jade_gall: 'mat_snake_gall',
bait_beast_king: 'mat_meat_boss',
refined_iron: 'mat_iron_ore',
ore_cold_iron: 'mat_iron_ore',
ore_crimson_copper: 'mat_red_carapace',
ore_buzhou_meteor: 'mat_venom_core',
forge_quench_essence: 'mat_venom_core',
settlement_essence: 'mat_venom_core',
overflow_essence: 'mat_venom_core',
smelt_essence: 'mat_venom_core',
settlement_gold: 'eq_sunbow_shard',
overflow_gold: 'eq_sunbow_shard',
arrow_armor_pierce: 'eq_quiver_willow',
arrow_meteor_pierce: 'mat_iron_ore',
coat_crimson_flame: 'mat_red_carapace',
coat_frost_venom: 'mat_venom_core',
coat_thunder_ward: 'mat_ice_crystal',
fish_yellow_carp: 'mat_meat_boss',
fish_red_bream: 'mat_meat_boar',
fish_frost_turtle: 'mat_ice_crystal',
herb_morning_dew: 'mat_potion_celadon',
item_taixu_elixir: 'mat_potion_celadon',
item_xisui_pill: 'mat_potion_celadon',
dish_warm_cold_soup: 'mat_potion_celadon',
dish_roasted_venison: 'mat_meat_boar',
dish_braised_bear_paw: 'mat_meat_boss',
dish_golden_carp_soup: 'mat_potion_celadon',
dish_frost_turtle_broth: 'mat_ice_crystal'
});
const spriteCache = {
bg: null,
equip: null,
mats: null,
shslots: null
};
const SPRITE_PATHS = Object.freeze({
bg: BG_VICTORY_WEBP_PATH,
equip: ATLAS_EQUIP_WEBP_PATH,
mats: ATLAS_MATS_WEBP_PATH,
shslots: ATLAS_SHANHAI_SLOTS_PNG8_PATH
});
function clamp(v, lo, hi) {
return Math.max(lo, Math.min(hi, v));
}
function easeOutBack(t, c1) {
const c = typeof c1 === 'number' ? c1 : LOCKER_TIMING.BACK_OVERSHOOT_C1;
const c3 = c + 1;
const x = clamp(t, 0, 1);
return 1 + c3 * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
}
function resetFailedSprites() {
  const keys = Object.keys(spriteCache);
  for (let i = 0; i < keys.length; i += 1) {
    const rec = spriteCache[keys[i]];
    if (rec && (rec.failed || !rec.loaded)) {
      delete spriteCache[keys[i]];
    }
  }
}

function resolveLootSprite(canvas, key) {
  const path = SPRITE_PATHS[key];
  if (!path) return null;
  const existing = spriteCache[key];
  if (existing) {
    if (existing.loaded && existing.img && (existing.img.naturalWidth || existing.img.width) > 0) {
      return existing.img;
    }
    if (!existing.failed) return null;
    const now = Date.now();
    if ((existing.retries || 0) >= 2 || (now - (existing.lastAttemptMs || 0)) < 1200) {
      return null;
    }
  }
  const img = PlatformAdapter.createImage(canvas);
  if (!img) return null;
  const retries = existing ? ((existing.retries || 0) + 1) : 0;
  const rec = { loaded: false, failed: false, img: null, retries, lastAttemptMs: Date.now() };
  spriteCache[key] = rec;
  try {
    img.onload = () => {
      if ((img.naturalWidth || img.width) > 0) {
        rec.img = img;
        rec.loaded = true;
        rec.failed = false;
      } else {
        rec.failed = true;
        rec.loaded = false;
      }
    };
    img.onerror = () => {
      rec.failed = true;
      rec.loaded = false;
    };
    img.src = path;
  } catch (e) {
    rec.failed = true;
  }
  return null;
}
function preloadLootSprites(canvas) {
resolveLootSprite(canvas, 'bg');
resolveLootSprite(canvas, 'equip');
resolveLootSprite(canvas, 'mats');
resolveLootSprite(canvas, 'shslots');
}
function normalizeRarity(r) {
const k = String(r || 'magic').toLowerCase();
if (k === 'primal' || k === 'ancient_primal') return 'primal';
if (k === 'unique' || k === 'legendary' || k === 'mythic') return 'unique';
if (k === 'rare') return 'rare';
if (k === 'epic' || k === 'treasure' || k === 'white') return 'epic';
if (k === 'magic') return 'magic';
return 'common';
}
function resolveLootIconId(item) {
if (!item) return 'eq_sunbow_shard';
const candidates = [
item.iconId,
item.templateId,
item.uniqueId,
item.materialId,
item.blueprintId,
item.charmId,
item.baseId,
item.id
];
for (let i = 0; i < candidates.length; i += 1) {
const cid = String(candidates[i] || '').trim();
if (!cid) continue;
if (LOOT_ICON_ATLAS_MAP[cid]) return cid;
if (EXACT_ITEM_ICON_MAP[cid]) return EXACT_ITEM_ICON_MAP[cid];
}
const name = String(item.name || '');
const idStr = String(item.id || '') + String(item.materialId || '') + String(item.blueprintId || '');
const kind = String(item.kind || '').toLowerCase();
const slot = String(item.slot || '').toLowerCase();
const subType = String(item.subType || '').toLowerCase();
const rar = normalizeRarity(item.rarity);
if (kind === 'scroll' || idStr.includes('bestiary_scroll') || name.includes('兽谱') || name.includes('羊皮') || name.includes('秘术')) {
return 'eq_scroll_vermilion';
}
if (kind === 'blueprint' || name.includes('图谱') || name.includes('图纸') || name.includes('残图') || name.includes('整图') || /^《.*图/.test(name)) {
return (name.includes('甲') || name.includes('机关') || name.includes('残图') || name.includes('宗师'))
? 'eq_blueprint_bronze'
: 'eq_blueprint_bamboo';
}
if (name.includes('残卷')) return 'eq_scroll_vermilion';
if (name.includes('残片') || name.includes('神木') || name.includes('猎金') || kind === 'gold') {
return 'eq_sunbow_shard';
}
if (subType === 'belt' || slot === 'belt' || name.includes('腰带') || name.includes('锁甲带')) {
return (rar === 'primal' || rar === 'unique' || name.includes('玄武')) ? 'sh_belt_xuanwu_unique' : 'sh_belt_leather';
}
if (subType === 'gloves' || slot === 'gloves' || subType === 'legs' || slot === 'legs' || name.includes('护腕') || name.includes('射韝') || name.includes('护手') || name.includes('鞲') || name.includes('护胫') || name.includes('胫甲') || name.includes('护腿')) {
return (rar === 'primal' || rar === 'unique' || name.includes('麒麟') || name.includes('赤鳞')) ? 'sh_legs_qilin_unique' : 'sh_legs_scale';
}
if (subType === 'boots' || slot === 'boots' || name.includes('靴') || name.includes('履')) {
return (rar === 'primal' || rar === 'unique' || name.includes('朱雀')) ? 'sh_boots_zhuque_unique' : 'sh_boots_wind';
}
if (name.includes('九尾佩')) return 'eq_pendant_jade';
if (subType === 'amulet' || slot === 'amulet' || name.includes('灵佩') || name.includes('玉佩') || name.includes('辟煞佩') || name.includes('玉璧') || name.includes('暗翠璧') || name.includes('古玉')) {
return (rar === 'primal' || rar === 'unique') ? 'sh_amulet_qingqiu_unique' : 'sh_amulet_jade';
}
if (kind === 'charm' || name.includes('护身符') || name.includes('灵符')) {
return (item.charmType === 'large_charm' || name.includes('大')) ? 'sh_charm_grand' : 'eq_ring_talisman';
}
if (subType === 'talisman' || subType === 'ring' || slot === 'ring' || slot === 'ringleft' || slot === 'ringright' || name.includes('扳指') || name.includes('玉韘') || name.includes('灵戒') || name.includes('戒')) {
return 'eq_ring_talisman';
}
if (subType === 'hand_crossbow' || subType === 'heavy_crossbow' || name.includes('弩')) {
return 'eq_xbow_bronze';
}
if (subType === 'two_hand_bow' || slot === 'mainhand' || name.includes('弓')) {
if (rar === 'primal' || rar === 'unique' || name.includes('落日') || name.includes('金雕') || name.includes('刑天')) {
return 'eq_bow_golden_eagle';
}
if (rar === 'rare' || name.includes('紫檀') || name.includes('穿云') || name.includes('百炼')) {
return 'eq_bow_rosewood';
}
return 'eq_bow_pine';
}
if (subType === 'quiver' || slot === 'offhand' || name.includes('箭囊') || name.includes('箭壶') || name.includes('箭袋') || name.includes('灵箭')) {
return (rar === 'primal' || rar === 'unique' || rar === 'rare' || name.includes('贪狼') || name.includes('穷奇') || name.includes('百步') || name.includes('犀皮'))
? 'eq_quiver_wolf'
: 'eq_quiver_willow';
}
if (subType === 'chest' || slot === 'chest' || subType === 'armor' || slot === 'armor' || name.includes('甲') || name.includes('铠') || name.includes('猎衣') || name.includes('猎装') || name.includes('疾风衣') || name.includes('羽衣')) {
return (rar === 'primal' || rar === 'unique' || rar === 'rare' || name.includes('明光') || name.includes('青铜') || name.includes('玄武') || name.includes('夸父') || name.includes('夔王'))
? 'eq_armor_mingguang'
: 'eq_armor_leather';
}
if (subType === 'head' || slot === 'head' || subType === 'helm' || slot === 'helm' || name.includes('冠') || name.includes('盔') || name.includes('兜') || name.includes('帽') || name.includes('胄')) {
return (name.includes('盔') || name.includes('玄铁')) ? 'eq_helm_iron' : 'eq_helm_crown';
}
if (name.includes('蛇胆') || name.includes('熊胆') || name.includes('灵胆')) return 'mat_snake_gall';
if (name.includes('首领') || name.includes('异兽肉') || name.includes('熊掌') || name.includes('雕翅') || name.includes('兽王')) return 'mat_meat_boss';
if (name.includes('肉') || name.includes('烤') || name.includes('肝饵')) return 'mat_meat_boar';
if (name.includes('精铁') || name.includes('矿') || name.includes('玄铁') && !name.includes('精粹')) return 'mat_iron_ore';
if (name.includes('甲壳') || name.includes('赤红') || name.includes('赤焰') || name.includes('赤铜')) return 'mat_red_carapace';
if (name.includes('毒') || name.includes('晶核') || name.includes('精粹') || name.includes('精华') || kind === 'essence') return 'mat_venom_core';
if (name.includes('冰') || name.includes('寒') || name.includes('灵魄') || name.includes('晶') || name.includes('钻') || name.includes('琥珀')) return 'mat_ice_crystal';
if (name.includes('骨') || name.includes('筋') || name.includes('爪') || name.includes('牙')) return 'mat_beast_bone';
if (name.includes('药') || name.includes('丹') || name.includes('散') || name.includes('羹') || name.includes('汤') || name.includes('露')) return 'mat_potion_celadon';
return kind === 'material' ? 'mat_iron_ore' : 'eq_sunbow_shard';
}
function resolveLootIconSpec(item) {
const iconId = resolveLootIconId(item);
const spec = LOOT_ICON_ATLAS_MAP[iconId] || LOOT_ICON_ATLAS_MAP.eq_sunbow_shard;
return Object.assign({ iconId }, spec);
}
function drawRoundRect(ctx, x, y, w, h, r, fill, stroke, lw) {
const rad = Math.min(r, w * 0.5, h * 0.5);
ctx.beginPath();
ctx.moveTo(x + rad, y);
if (typeof ctx.arcTo === 'function') {
ctx.arcTo(x + w, y, x + w, y + h, rad);
ctx.arcTo(x + w, y + h, x, y + h, rad);
ctx.arcTo(x, y + h, x, y, rad);
ctx.arcTo(x, y, x + w, y, rad);
} else {
ctx.lineTo(x + w, y);
ctx.lineTo(x + w, y + h);
ctx.lineTo(x, y + h);
}
if (typeof ctx.closePath === 'function') ctx.closePath();
if (fill) {
ctx.fillStyle = fill;
if (typeof ctx.fill === 'function') ctx.fill();
}
if (stroke) {
ctx.strokeStyle = stroke;
ctx.lineWidth = lw || 1.2;
if (typeof ctx.stroke === 'function') ctx.stroke();
}
}
function drawCloudThunderCorners(ctx, x, y, w, h, len, color, lw) {
ctx.save();
ctx.strokeStyle = color;
ctx.lineWidth = lw || 1.5;
ctx.lineCap = 'square';
const s = Math.max(5, Math.min(len, w * 0.22, h * 0.22));
const inner = Math.max(3, Math.round(s * 0.45));
const corners = [
{ cx: x, cy: y, dx: 1, dy: 1 },
{ cx: x + w, cy: y, dx: -1, dy: 1 },
{ cx: x, cy: y + h, dx: 1, dy: -1 },
{ cx: x + w, cy: y + h, dx: -1, dy: -1 }
];
for (let i = 0; i < corners.length; i += 1) {
const c = corners[i];
ctx.beginPath();
ctx.moveTo(c.cx, c.cy + c.dy * s);
ctx.lineTo(c.cx, c.cy);
ctx.lineTo(c.cx + c.dx * s, c.cy);
ctx.lineTo(c.cx + c.dx * s, c.cy + c.dy * inner);
ctx.lineTo(c.cx + c.dx * inner, c.cy + c.dy * inner);
ctx.stroke();
}
ctx.restore();
}
function getSessionRewardItems(session) {
if (!session) return [];
if (Array.isArray(session.allItems)) return session.allItems;
return Array.isArray(session.items) ? session.items : [];
}
function buildLockerItemsFromSettlement(settlement, opts) {
const s = settlement || {};
const o = opts || {};
const items = [];
const mergeIndex = new Map();
function attachIcon(entry) {
const spec = resolveLootIconSpec(entry);
entry.iconId = spec.iconId;
entry.atlasKey = spec.atlasKey;
return entry;
}
function pushOrMerge(entry) {
if (!entry) return;
attachIcon(entry);
let mergeKey = '';
if (!entry.alreadyClaimed) {
if (entry.kind === 'gold') {
mergeKey = `gold:${entry.alreadyGrantedBase ? 1 : 0}`;
} else if (entry.kind === 'essence') {
mergeKey = `essence:${entry.alreadyGrantedBase ? 1 : 0}`;
} else if (entry.kind === 'material' && entry.materialId) {
mergeKey = `mat:${entry.materialId}:${entry.alreadyGrantedBase ? 1 : 0}`;
} else if (entry.kind === 'scroll') {
mergeKey = entry.targetId
? `scroll:${entry.targetId}:${entry.alreadyGrantedBase ? 1 : 0}`
: `scroll:generic:${entry.alreadyGrantedBase ? 1 : 0}`;
}
}
if (mergeKey && mergeIndex.has(mergeKey)) {
const existing = items[mergeIndex.get(mergeKey)];
existing.qty += Math.max(0, Math.floor(Number(entry.qty) || 0));
if (entry.kind === 'gold') existing.goldAmount += Math.max(0, Math.floor(Number(entry.goldAmount) || 0));
if (entry.kind === 'essence') existing.essenceAmount += Math.max(0, Math.floor(Number(entry.essenceAmount) || 0));
return;
}
if (mergeKey) mergeIndex.set(mergeKey, items.length);
items.push(entry);
}
if (Array.isArray(o.items) && o.items.length > 0) {
for (let i = 0; i < o.items.length; i += 1) {
const it = o.items[i];
if (!it) continue;
const kind = it.kind || 'material';
const qty = Math.max(1, Math.floor(Number(it.qty) || 1));
const goldAmt = kind === 'gold'
? Math.max(0, Math.floor(Number(it.goldAmount !== undefined ? it.goldAmount : qty) || 0))
: (Number(it.goldAmount) || 0);
const essAmt = kind === 'essence'
? Math.max(0, Math.floor(Number(it.essenceAmount !== undefined ? it.essenceAmount : qty) || 0))
: (Number(it.essenceAmount) || 0);
const entry = {
id: it.id || `relic_${i}`,
uniqueId: it.uniqueId || '',
baseId: it.baseId || '',
slot: it.slot || '',
subType: it.subType || '',
blueprintId: it.blueprintId || '',
charmId: it.charmId || '',
name: String(it.name || '上古遗珍').trim(),
qty,
rarity: normalizeRarity(it.rarity),
iconId: it.iconId || '',
kind,
materialId: it.materialId || it.itemId || '',
targetId: String(it.targetId || it.monsterId || '').trim(),
goldAmount: goldAmt,
essenceAmount: essAmt,
firstClearStatus: String(it.firstClearStatus || (it.alreadyClaimed ? 'already_claimed' : (it.isFirstClearReward ? 'first_clear' : ''))),
alreadyClaimed: Boolean(it.alreadyClaimed || it.firstClearStatus === 'already_claimed'),
alreadyGrantedBase: Boolean(it.alreadyGrantedBase || it.alreadyClaimed || it.firstClearStatus === 'already_claimed')
};
items.push(attachIcon(entry));
}
return items;
}
const gears = Array.isArray(s.gearLines) ? s.gearLines : [];
for (let i = 0; i < gears.length; i += 1) {
const g = gears[i] || {};
const labelStr = String(g.label || g.name || '');
const entryType = g.entryType || (
/^\[首通已领\]/.test(labelStr) ? 'first_clear_claimed'
: (/^\[折算\]/.test(labelStr) ? 'overflow_convert'
: (/^\[凡品熔炉\]/.test(labelStr) ? 'auto_smelt'
: (/^\[灵符\]/.test(labelStr) ? 'charm'
: (/^\[新图谱\]/.test(labelStr) ? 'blueprint'
: (/^\[博物\]/.test(labelStr) ? 'scroll' : 'gear')))))
);
if (entryType === 'overflow_convert') {
const gAmt = Math.max(0, Math.floor(Number(g.goldGain) || 0));
const eAmt = Math.max(0, Math.floor(Number(g.essenceGain) || 0));
if (gAmt > 0) {
pushOrMerge({
id: 'overflow_gold',
name: '折算猎金',
qty: gAmt,
rarity: 'rare',
kind: 'gold',
materialId: '',
goldAmount: gAmt,
essenceAmount: 0,
alreadyGrantedBase: true
});
}
if (eAmt > 0) {
pushOrMerge({
id: 'overflow_essence',
name: '玄铁精粹',
qty: eAmt,
rarity: 'epic',
kind: 'essence',
materialId: '',
goldAmount: 0,
essenceAmount: eAmt,
alreadyGrantedBase: true
});
}
continue;
}
if (entryType === 'auto_smelt') {
const eAmt = Math.max(0, Math.floor(Number(g.essenceGain) || 0));
const ironAmt = Math.max(0, Math.floor(Number(g.ironGain) || 0));
if (eAmt > 0) {
pushOrMerge({
id: 'smelt_essence',
name: '玄铁精粹',
qty: eAmt,
rarity: 'epic',
kind: 'essence',
materialId: '',
goldAmount: 0,
essenceAmount: eAmt,
alreadyGrantedBase: true
});
}
if (ironAmt > 0) {
pushOrMerge({
id: 'refined_iron',
materialId: 'refined_iron',
name: '精铁',
qty: ironAmt,
rarity: 'magic',
kind: 'material',
goldAmount: 0,
essenceAmount: 0,
alreadyGrantedBase: true
});
}
continue;
}
const rawName = String(g.name || labelStr || '秘窟古兵')
.replace(/^\[[^\]]+\]\s*/, '')
.split(/[（(·\s]/)[0]
.trim();
if (entryType === 'first_clear_claimed') {
pushOrMerge({
id: g.equipmentId || g.uniqueId || g.blueprintId || `fc_claimed_${i}`,
uniqueId: g.uniqueId || '',
blueprintId: g.blueprintId || '',
slot: g.slot || '',
subType: g.subType || '',
name: rawName || '首通秘宝',
qty: 1,
rarity: normalizeRarity(g.rarity || 'unique'),
kind: g.subType === 'blueprint' ? 'blueprint' : 'gear',
materialId: '',
goldAmount: 0,
essenceAmount: 0,
firstClearStatus: 'already_claimed',
alreadyClaimed: true,
alreadyGrantedBase: true
});
continue;
}
if (entryType === 'charm') {
pushOrMerge({
id: g.charmId || `charm_${i}`,
charmId: g.charmId || 'small_charm',
name: rawName || '山海灵符',
qty: 1,
rarity: normalizeRarity(g.rarity || 'rare'),
kind: 'charm',
materialId: '',
goldAmount: 0,
essenceAmount: 0,
firstClearStatus: String(g.firstClearStatus || ''),
alreadyClaimed: false,
alreadyGrantedBase: true
});
continue;
}
if (entryType === 'blueprint') {
pushOrMerge({
id: g.blueprintId || `bp_${i}`,
blueprintId: g.blueprintId || '',
name: rawName || '锻造图谱',
qty: 1,
rarity: normalizeRarity(g.rarity || 'rare'),
kind: 'blueprint',
materialId: '',
goldAmount: 0,
essenceAmount: 0,
firstClearStatus: String(g.firstClearStatus || ''),
alreadyClaimed: false,
alreadyGrantedBase: true
});
continue;
}
if (entryType === 'scroll') {
const scrollTargetId = String(g.targetId || g.monsterId || '').trim();
const baseTarget = String(g.targetName || rawName || '山海兽谱')
.replace(/残卷$/, '')
.replace(/[（(·\s].*$/, '')
.trim();
const scrollDisplayName = `${baseTarget || '山海兽谱'}残卷`;
pushOrMerge({
id: scrollTargetId ? `bestiary_scroll_${scrollTargetId}` : 'bestiary_scroll',
name: scrollDisplayName,
qty: Math.max(1, Math.floor(Number(g.qty) || 1)),
rarity: normalizeRarity(g.rarity || 'epic'),
kind: 'scroll',
materialId: '',
targetId: scrollTargetId,
goldAmount: 0,
essenceAmount: 0,
alreadyGrantedBase: true
});
continue;
}
pushOrMerge({
id: g.equipmentId || `gear_${i}`,
uniqueId: g.uniqueId || '',
baseId: g.baseId || '',
slot: g.slot || '',
subType: g.subType || '',
name: rawName || '秘窟古兵',
qty: 1,
rarity: normalizeRarity(g.rarity),
kind: 'gear',
materialId: '',
goldAmount: 0,
essenceAmount: 0,
firstClearStatus: String(g.firstClearStatus || ''),
alreadyClaimed: Boolean(g.alreadyClaimed),
alreadyGrantedBase: true
});
}
const mats = Array.isArray(s.materialLines) ? s.materialLines : [];
for (let i = 0; i < mats.length; i += 1) {
const m = mats[i] || {};
const qtyRaw = Math.floor(Number(m.qty) || 0);
const matId = String(m.itemId || m.materialId || '').trim();
const isGoldRow = m.kind === 'gold' || matId === 'gold' || m.name === '猎金';
const isEssenceRow = m.kind === 'essence' || matId === 'essence' || m.name === '玄铁精粹';
if (isGoldRow) {
const goldAmt = Math.max(0, Math.floor(Number(m.goldAmount !== undefined ? m.goldAmount : qtyRaw) || 0));
if (goldAmt > 0) {
pushOrMerge({
id: 'settlement_gold',
name: String(m.name || '猎金').trim(),
qty: goldAmt,
rarity: normalizeRarity(m.rarity || (s.bossDefeated ? 'rare' : 'magic')),
kind: 'gold',
materialId: '',
goldAmount: goldAmt,
essenceAmount: 0,
alreadyGrantedBase: true
});
}
continue;
}
if (isEssenceRow) {
const essAmt = Math.max(0, Math.floor(Number(m.essenceAmount !== undefined ? m.essenceAmount : qtyRaw) || 0));
if (essAmt > 0) {
pushOrMerge({
id: 'settlement_essence',
name: String(m.name || '玄铁精粹').trim(),
qty: essAmt,
rarity: normalizeRarity(m.rarity || 'epic'),
kind: 'essence',
materialId: '',
goldAmount: 0,
essenceAmount: essAmt,
alreadyGrantedBase: true
});
}
continue;
}
if (qtyRaw <= 0) continue;
pushOrMerge({
id: matId || `mat_${i}`,
materialId: matId,
name: String(m.name || '秘窟灵材').trim(),
qty: qtyRaw,
rarity: normalizeRarity(m.rarity || (i === 0 && s.bossDefeated ? 'rare' : 'magic')),
kind: 'material',
goldAmount: 0,
essenceAmount: 0,
alreadyGrantedBase: true
});
}
return items;
}
function createEmberSpecs() {
const list = [];
for (let i = 0; i < 22; i += 1) {
list.push({
lane: ((i * 37) % 100) / 100 - 0.5,
phase: (i * 0.17) % 1,
speed: 0.24 + (i % 5) * 0.07,
size: 1.4 + (i % 3) * 1.0,
jade: i % 5 === 0
});
}
return list;
}
function setLockerPage(session, nextPage) {
  if (!session || !Array.isArray(session.allItems)) return 0;
  const pageSize = Math.max(1, session.pageSize || ((session.cols || 4) * (session.rows || 2)));
  const pageCount = Math.max(1, Math.ceil(session.allItems.length / pageSize));
  const idx = ((Math.floor(Number(nextPage) || 0) % pageCount) + pageCount) % pageCount;
  session.pageIndex = idx;
  session.pageCount = pageCount;
  session.items = session.allItems.slice(idx * pageSize, (idx + 1) * pageSize);
  return idx;
}

function cycleLockerPage(session) {
  if (!session) return 0;
  return setLockerPage(session, (session.pageIndex || 0) + 1);
}

function createLockerSession(settlement, opts) {
const o = opts || {};
const s = settlement || {};
const allItems = buildLockerItemsFromSettlement(s, o);
const wantCols = o.cols === 3 || o.cols === 4
? o.cols
: ((s.bossDefeated || allItems.length > 6) ? 4 : 3);
const rows = 2;
const maxSlots = wantCols * rows;
const trimmed = allItems.slice(0, maxSlots);
const totalCount = allItems.length;
const pageCount = Math.max(1, Math.ceil(totalCount / maxSlots));
const overflowCount = Math.max(0, totalCount - maxSlots);
const hasPrimal = allItems.some((x) => x.rarity === 'primal');
const hasUnique = allItems.some((x) => x.rarity === 'unique' || x.rarity === 'legendary');
const defaultBadge = s.isFirstClear
? '首通大捷'
: (s.bossDefeated ? '甲等大捷' : (s.score >= 330 ? '甲等大捷' : '秘窟丰收'));
return {
active: true,
elapsed: 0,
clock: 0,
cols: wantCols,
rows,
pageSize: maxSlots,
pageIndex: 0,
pageCount,
allItems,
items: trimmed,
totalCount,
overflowCount,
cellRects: [],
lastLayout: null,
badgeText: String(o.badgeText || defaultBadge),
titleText: String(o.titleText || '通关秘匣 · 战利品'),
score: Number(s.score) || 0,
bossDefeated: Boolean(s.bossDefeated),
isFirstClear: Boolean(s.isFirstClear),
isRepeatClear: Boolean(s.isRepeatClear),
hasPrimal,
hasUnique,
openSfxPlayed: false,
claimed: false,
cancelled: false,
orbFlightActive: false,
orbFlightElapsed: 0,
orbs: [],
completed: false,
embers: createEmberSpecs()
};
}
function playChestOpenOnce(session) {
if (!session || session.openSfxPlayed) return false;
session.openSfxPlayed = true;
return AudioManager.play('chest_open');
}
function stepLockerSession(session, dtSec, onFinished) {
if (!session || !session.active) return;
const dt = Math.max(0, Number(dtSec) || 0);
session.elapsed += dt;
session.clock += dt;
if (session.orbFlightActive) {
session.orbFlightElapsed += dt;
const p = clamp(session.orbFlightElapsed / LOCKER_TIMING.ORB_FLIGHT_SEC, 0, 1);
for (let i = 0; i < session.orbs.length; i += 1) {
const orb = session.orbs[i];
const lp = clamp((session.orbFlightElapsed - orb.delay) / Math.max(0.18, LOCKER_TIMING.ORB_FLIGHT_SEC - orb.delay), 0, 1);
const ease = 1 - Math.pow(1 - lp, 3);
const inv = 1 - ease;
orb.x = inv * inv * orb.sx + 2 * inv * ease * orb.cx + ease * ease * orb.tx;
orb.y = inv * inv * orb.sy + 2 * inv * ease * orb.cy + ease * ease * orb.ty;
orb.alpha = lp >= 1 ? 0 : (1 - lp * 0.3);
}
if (p >= 1) {
session.orbFlightActive = false;
session.completed = true;
session.active = false;
if (typeof onFinished === 'function') onFinished(session);
}
}
}
function grantLockerItemsToSave(saveState, session, grantOpts) {
const opts = (typeof grantOpts === 'object' && grantOpts !== null) ? grantOpts : { directGrantFull: true };
const directGrantFull = Boolean(opts.directGrantFull);
if (!saveState || !session) {
return { goldAdded: 0, essenceAdded: 0, materialsAdded: {}, scrollsAdded: {} };
}
let goldAdded = 0;
let essenceAdded = 0;
const materialsAdded = {};
const scrollsAdded = {};
if (!saveState.materials || typeof saveState.materials !== 'object') {
saveState.materials = {};
}
const allItems = getSessionRewardItems(session);
for (let i = 0; i < allItems.length; i += 1) {
const it = allItems[i];
if (!it || it.alreadyClaimed || it.firstClearStatus === 'already_claimed') continue;
const baseAlreadyGranted = !directGrantFull && Boolean(it.alreadyGrantedBase);
if (baseAlreadyGranted) continue;
if (it.kind === 'gold' && it.goldAmount > 0) {
const addG = Math.floor(it.goldAmount);
if (addG > 0) {
saveState.gold = (Number(saveState.gold) || 0) + addG;
goldAdded += addG;
}
} else if (it.kind === 'essence' && it.essenceAmount > 0) {
const addE = Math.floor(it.essenceAmount);
if (addE > 0) {
saveState.essence = (Number(saveState.essence) || 0) + addE;
essenceAdded += addE;
}
} else if (it.kind === 'material' && it.materialId) {
const addQ = Math.max(1, Math.floor(it.qty));
saveState.materials[it.materialId] = (Number(saveState.materials[it.materialId]) || 0) + addQ;
materialsAdded[it.materialId] = (materialsAdded[it.materialId] || 0) + addQ;
} else if (it.kind === 'scroll' && it.targetId) {
const addS = Math.max(1, Math.floor(Number(it.qty) || 1));
if (!saveState.bestiary || typeof saveState.bestiary !== 'object') {
saveState.bestiary = { scrolls: {}, unlocked: {} };
}
if (!saveState.bestiary.scrolls || typeof saveState.bestiary.scrolls !== 'object') {
saveState.bestiary.scrolls = {};
}
if (!saveState.bestiary.unlocked || typeof saveState.bestiary.unlocked !== 'object') {
saveState.bestiary.unlocked = {};
}
saveState.bestiary.scrolls[it.targetId] = (Number(saveState.bestiary.scrolls[it.targetId]) || 0) + addS;
scrollsAdded[it.targetId] = (scrollsAdded[it.targetId] || 0) + addS;
}
}
if (
goldAdded > 0
|| essenceAdded > 0
|| Object.keys(materialsAdded).length > 0
|| Object.keys(scrollsAdded).length > 0
) {
SaveContract.persistSave(saveState);
}
return { goldAdded, essenceAdded, materialsAdded, scrollsAdded };
}
function spawnClaimOrbs(session, targetX, targetY) {
const orbs = [];
const rects = session.cellRects || [];
for (let i = 0; i < session.items.length; i += 1) {
const it = session.items[i];
if (!it || it.alreadyClaimed || it.firstClearStatus === 'already_claimed') continue;
const r = rects[i] || { cx: 195, cy: 280 };
const st = RARITY_STYLES[it.rarity] || RARITY_STYLES.magic;
orbs.push({
sx: r.cx,
sy: r.cy,
cx: (r.cx + targetX) * 0.5 + ((i % 2 === 0 ? -1 : 1) * 42),
cy: Math.min(r.cy, targetY) - 24,
tx: targetX,
ty: targetY,
x: r.cx,
y: r.cy,
color: st.color,
delay: i * 0.030,
alpha: 1
});
}
session.orbs = orbs;
session.orbFlightActive = orbs.length > 0;
session.orbFlightElapsed = 0;
return orbs;
}
function claimLockerRewards(saveState, session, opts) {
const o = opts || {};
if (!session || session.claimed) return { ok: false, reason: 'already_claimed' };
if (session.cancelled) return { ok: false, reason: 'session_cancelled' };
const directGrantFull = Boolean(o.directGrantFull);
const granted = grantLockerItemsToSave(saveState, session, { directGrantFull });
session.claimed = true;
const bagTargetX = Number(o.bagTargetX) || 48;
const bagTargetY = Number(o.bagTargetY) || 68;
spawnClaimOrbs(session, bagTargetX, bagTargetY);
AudioManager.play('quiver_pickup');
if (o.instantFinish || session.orbs.length === 0) {
session.orbFlightActive = false;
session.completed = true;
session.active = false;
if (typeof o.onComplete === 'function') o.onComplete(session);
}
return { ok: true, orbCount: session.orbs.length, granted };
}
function renderVictoryBackground(ctx, canvas, w, h, session) {
let draws = 0;
const bgImg = resolveLootSprite(canvas, 'bg');
if (bgImg && (bgImg.naturalWidth || bgImg.width) > 0) {
const iw = bgImg.naturalWidth || bgImg.width;
const ih = bgImg.naturalHeight || bgImg.height;
const scale = Math.max(w / iw, h / ih);
const dw = Math.round(iw * scale);
const dh = Math.round(ih * scale);
const dx = Math.round((w - dw) * 0.5);
const dy = Math.round(h - dh); // 底部紧贴屏幕底缘，完整保留商周青铜宝箱与古石祭坛
ctx.drawImage(bgImg, dx, dy, dw, dh);
draws += 1;
} else {
const grad = ctx.createLinearGradient(0, 0, 0, h);
grad.addColorStop(0, '#090b10');
grad.addColorStop(0.55, '#131115');
grad.addColorStop(0.82, '#2b1d0d');
grad.addColorStop(1, '#120d08');
ctx.fillStyle = grad;
ctx.fillRect(0, 0, w, h);
draws += 1;
}
const topHaze = ctx.createLinearGradient(0, 0, 0, Math.round(h * 0.24));
topHaze.addColorStop(0, 'rgba(8, 7, 6, 0.52)');
topHaze.addColorStop(1, 'rgba(8, 7, 6, 0)');
ctx.fillStyle = topHaze;
ctx.fillRect(0, 0, w, Math.round(h * 0.24));
draws += 1;
const clock = session ? session.clock : 0;
const mouthY = Math.round(h * 0.74);
const embers = (session && session.embers) || [];
ctx.save();
for (let i = 0; i < embers.length; i += 1) {
const e = embers[i];
const prog = (e.phase + clock * e.speed) % 1;
const ex = w * 0.5 + e.lane * w * 0.52 + Math.sin(clock * 2.2 + i) * 6;
const ey = mouthY - prog * (h * 0.56);
const alpha = Math.sin(prog * Math.PI) * 0.72;
if (alpha <= 0.04) continue;
ctx.fillStyle = e.jade
? `rgba(118, 232, 206, ${alpha.toFixed(3)})`
: `rgba(255, 212, 118, ${alpha.toFixed(3)})`;
ctx.beginPath();
ctx.arc(ex, ey, e.size, 0, Math.PI * 2);
if (typeof ctx.fill === 'function') ctx.fill();
}
ctx.restore();
draws += 1;
return draws;
}
function resolveItemNameFontSize(ctx, name, maxInnerWidth) {
const len = String(name || '').length;
let size = len <= 4 ? 13 : (len <= 6 ? 12 : 11);
if (typeof ctx.measureText === 'function' && maxInnerWidth > 20) {
while (size > 8.5) {
ctx.font = `bold ${size}px sans-serif`;
const m = ctx.measureText(name);
if (!m || typeof m.width !== 'number' || m.width <= maxInnerWidth) break;
size = Math.round((size - 0.5) * 10) / 10;
}
}
return size;
}
function drawAtlasItemThumbnail(ctx, canvas, item, cx, cy, drawSize, dimmed) {
const spec = resolveLootIconSpec(item);
const atlasImg = resolveLootSprite(canvas, spec.atlasKey);
const half = drawSize * 0.5;
ctx.save();
if (dimmed) {
ctx.globalAlpha = 0.34;
}
if (atlasImg && (atlasImg.naturalWidth || atlasImg.width) > 0) {
ctx.drawImage(
atlasImg,
spec.sx,
spec.sy,
spec.sw,
spec.sh,
Math.round(cx - half),
Math.round(cy - half),
Math.round(drawSize),
Math.round(drawSize)
);
ctx.restore();
return true;
}
const r = drawSize * 0.28;
ctx.beginPath();
ctx.moveTo(cx, cy - r);
ctx.lineTo(cx + r * 0.85, cy);
ctx.lineTo(cx, cy + r);
ctx.lineTo(cx - r * 0.85, cy);
if (typeof ctx.closePath === 'function') ctx.closePath();
ctx.fillStyle = dimmed ? 'rgba(128, 132, 140, 0.45)' : 'rgba(224, 178, 92, 0.36)';
if (typeof ctx.fill === 'function') ctx.fill();
ctx.strokeStyle = dimmed ? '#7d828c' : '#e6bd6b';
ctx.lineWidth = 1.2;
ctx.stroke();
ctx.restore();
return false;
}
function drawAlreadyClaimedOverlay(ctx, lx, ly, cellW, iconAreaH) {
ctx.save();
drawRoundRect(ctx, lx + 2, ly + 2, cellW - 4, iconAreaH - 2, 6, 'rgba(20, 22, 26, 0.54)', null, 0);
const cx = 0;
const cy = ly + iconAreaH * 0.52;
const arm = Math.min(cellW * 0.28, iconAreaH * 0.28);
ctx.lineCap = 'round';
ctx.strokeStyle = 'rgba(24, 8, 6, 0.88)';
ctx.lineWidth = 6.5;
ctx.beginPath();
ctx.moveTo(cx - arm, cy - arm);
ctx.lineTo(cx + arm, cy + arm);
ctx.moveTo(cx + arm, cy - arm);
ctx.lineTo(cx - arm, cy + arm);
ctx.stroke();
ctx.strokeStyle = '#e03a2b';
ctx.lineWidth = 3.8;
ctx.beginPath();
ctx.moveTo(cx - arm, cy - arm);
ctx.lineTo(cx + arm, cy + arm);
ctx.moveTo(cx + arm, cy - arm);
ctx.lineTo(cx - arm, cy + arm);
ctx.stroke();
const stampW = Math.min(cellW - 8, 52);
const stampH = 15;
const stampX = -stampW * 0.5;
const stampY = cy - stampH * 0.5;
drawRoundRect(ctx, stampX, stampY, stampW, stampH, 3, 'rgba(92, 16, 14, 0.94)', '#f0624d', 1.0);
ctx.fillStyle = '#ffe5d4';
ctx.font = 'bold 9px serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('首通已领', 0, stampY + stampH * 0.5 + 0.5);
ctx.restore();
}
function drawFirstClearBadge(ctx, lx, ly, cellW) {
ctx.save();
const bw = Math.min(cellW * 0.56, 44);
const bh = 14;
const bx = lx + cellW - bw - 3;
const by = ly + 3;
drawRoundRect(ctx, bx, by, bw, bh, 3, 'rgba(154, 42, 14, 0.96)', '#ffd66b', 1.0);
ctx.fillStyle = '#fff5cf';
ctx.font = 'bold 8px serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('首通必得', bx + bw * 0.5, by + bh * 0.5 + 0.5);
ctx.restore();
}
function drawOrnateSheenSweep(ctx, lx, ly, cellW, cellH, clock, style) {
const pulse = 0.55 + 0.45 * Math.sin(clock * 3.8);
drawRoundRect(
ctx,
lx + 2,
ly + 2,
cellW - 4,
cellH - 4,
6,
null,
`rgba(255, 218, 128, ${(0.34 + 0.46 * pulse).toFixed(3)})`,
1.1
);
drawCloudThunderCorners(ctx, lx + 2, ly + 2, cellW - 4, cellH - 4, 8, style.outerBorder || '#ffe08a', 1.3);
const perim = (cellW + cellH) * 2;
const travel = ((clock * 64) % perim);
let sx = lx;
let sy = ly;
if (travel < cellW) {
sx = lx + travel;
sy = ly;
} else if (travel < cellW + cellH) {
sx = lx + cellW;
sy = ly + (travel - cellW);
} else if (travel < cellW * 2 + cellH) {
sx = lx + cellW - (travel - cellW - cellH);
sy = ly + cellH;
} else {
sx = lx;
sy = ly + cellH - (travel - cellW * 2 - cellH);
}
if (typeof ctx.createRadialGradient === 'function') {
const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, 14);
sg.addColorStop(0, `rgba(255, 244, 198, ${(0.72 * pulse).toFixed(3)})`);
sg.addColorStop(0.5, `rgba(255, 168, 52, ${(0.34 * pulse).toFixed(3)})`);
sg.addColorStop(1, 'rgba(255, 156, 42, 0)');
ctx.fillStyle = sg;
ctx.fillRect(lx, ly, cellW, cellH);
}
}
function renderBronzeClaimButton(ctx, id, x, y, w, h, label, disabled, clock, helpers, onTap) {
ctx.save();
const pulse = disabled ? 0 : (0.5 + 0.5 * Math.sin((clock || 0) * 3.4));
if (!disabled) {
drawRoundRect(ctx, x - 2, y - 2, w + 4, h + 4, 11, null, `rgba(255, 206, 98, ${(0.22 + 0.24 * pulse).toFixed(3)})`, 2.2);
}
const btnGrad = ctx.createLinearGradient(x, y, x, y + h);
if (disabled) {
btnGrad.addColorStop(0, '#3a342c');
btnGrad.addColorStop(1, '#24201b');
} else {
btnGrad.addColorStop(0, '#c6933a');
btnGrad.addColorStop(0.45, '#9d6a22');
btnGrad.addColorStop(1, '#684114');
}
drawRoundRect(ctx, x, y, w, h, 9, btnGrad, disabled ? '#6b5e4b' : '#ffe08c', 1.8);
drawRoundRect(ctx, x + 3, y + 3, w - 6, h - 6, 7, null, disabled ? 'rgba(160, 142, 114, 0.3)' : 'rgba(255, 236, 172, 0.58)', 1.0);
drawCloudThunderCorners(ctx, x + 4, y + 4, w - 8, h - 8, 7, disabled ? '#7d6e58' : '#ffeaad', 1.2);
if (!disabled) {
drawRoundRect(ctx, x + 12, y + 4, w - 24, 4, 2, 'rgba(255, 246, 206, 0.28)', null, 0);
}
ctx.fillStyle = disabled ? '#b2a690' : '#fff8e2';
ctx.font = 'bold 15px serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 1);
ctx.restore();
if (helpers && typeof helpers.registerHit === 'function') {
helpers.registerHit(id, x, y, w, h, () => {
if (!disabled && typeof onTap === 'function') onTap();
});
}
}
function renderLootLockerCeremony(ctx, canvas, metrics, saveState, session, helpers) {
if (!ctx || !metrics || !session || !helpers) return 0;
let drawCalls = 0;
preloadLootSprites(canvas);
const w = Number(metrics.windowWidth) || 390;
const h = Number(metrics.windowHeight) || 844;
const safeTop = Math.max(20, Number(metrics.safeTop) || 47);
const menuTop = (metrics.menuRect && typeof metrics.menuRect.top === 'number') ? metrics.menuRect.top : (safeTop + 4);
const menuHeight = (metrics.menuRect && typeof metrics.menuRect.height === 'number') ? metrics.menuRect.height : 32;
const menuBottom = (metrics.menuRect && typeof metrics.menuRect.bottom === 'number')
? metrics.menuRect.bottom
: (menuTop + menuHeight);
drawCalls += renderVictoryBackground(ctx, canvas, w, h, session);
const bagTargetX = 48;
const bagTargetY = Math.max(24, menuTop + Math.round(menuHeight * 0.5));
const onSingleClaim = () => {
if (session.claimed || session.cancelled) return;
if (typeof helpers.onSingleClaim === 'function') {
helpers.onSingleClaim();
} else {
claimLockerRewards(saveState, session, { bagTargetX, bagTargetY });
}
};
helpers.registerHit('loot_locker_backdrop_claim', 0, 0, w, h, onSingleClaim);
const bagPillH = 26;
const bagPillY = Math.max(12, Math.round(menuTop + (menuHeight - bagPillH) * 0.5));
drawRoundRect(ctx, 12, bagPillY, 78, bagPillH, 8, 'rgba(14, 11, 9, 0.78)', '#d2a24c', 1.2);
ctx.save();
ctx.fillStyle = '#fae1a6';
ctx.font = 'bold 11px serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('随身行囊', 51, bagPillY + bagPillH * 0.5 + 0.5);
ctx.restore();
drawCalls += 2;
if (helpers && helpers.showAddMiniappGuide) {
  const mpX = 96;
  const mpW = 116;
  drawRoundRect(ctx, mpX, bagPillY, mpW, bagPillH, 8, 'rgba(138, 62, 18, 0.94)', '#ffd86b', 1.2);
  ctx.save();
  ctx.fillStyle = '#fff5d4';
  ctx.font = 'bold 10px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('收藏小程序领残片', mpX + mpW * 0.5, bagPillY + bagPillH * 0.5 + 0.5, mpW - 8);
  ctx.restore();
  if (typeof helpers.registerHit === 'function') {
    helpers.registerHit('loot_locker_add_miniapp_btn', mpX, bagPillY, mpW, bagPillH, () => {
      if (typeof helpers.onOpenAddMiniapp === 'function') helpers.onOpenAddMiniapp();
    });
  }
  drawCalls += 2;
}
const panelTopMin = Math.max(safeTop + 52, menuBottom + 20);
const chestShowcaseBottomRatio = h >= 760 ? 0.40 : 0.39; // 严格落在 38%~42% 区间
const panelBottomMax = Math.round(h * (1 - chestShowcaseBottomRatio));
const panelH = Math.max(216, Math.min(panelBottomMax - panelTopMin, h - panelTopMin - Math.round(h * 0.38)));
const panelW = Math.min(w - 12, 378);
const panelX = Math.round((w - panelW) * 0.5);
const springP = clamp(session.elapsed / LOCKER_TIMING.PANEL_SPRING_SEC, 0, 1);
const springE = easeOutBack(springP, LOCKER_TIMING.BACK_OVERSHOOT_C1);
const springAmp = h < 720 ? 24 : 64;
const rawOffsetY = (1 - springE) * springAmp;
const panelY = Math.round(Math.max(panelTopMin, panelTopMin + Math.max(0, rawOffsetY)));
const totalCount = Array.isArray(session.allItems) ? session.allItems.length : session.items.length;
const pageCount = Math.max(1, session.pageCount || Math.ceil(totalCount / Math.max(1, (session.cols || 4) * (session.rows || 2))));
const pageIndex = Math.max(0, Math.min(pageCount - 1, session.pageIndex || 0));
if (pageCount > 1 && helpers && typeof helpers.registerHit === 'function') {
  helpers.registerHit('loot_locker_panel_guard', panelX, panelY, panelW, panelH, () => {});
}
ctx.save();
drawRoundRect(ctx, panelX, panelY, panelW, panelH, 12, 'rgba(14, 11, 9, 0.68)', '#cca04e', 1.8);
drawRoundRect(ctx, panelX + 3, panelY + 3, panelW - 6, panelH - 6, 10, null, 'rgba(240, 198, 116, 0.34)', 1.0);
drawCloudThunderCorners(ctx, panelX + 5, panelY + 5, panelW - 10, panelH - 10, 10, '#f0c670', 1.4);
drawCalls += 3;
const headerH = 36;
drawRoundRect(ctx, panelX + 3, panelY + 3, panelW - 6, headerH, 9, 'rgba(20, 15, 11, 0.80)', 'rgba(208, 162, 82, 0.48)', 1.0);
const headerTitle = totalCount > 0 ? `${session.titleText}（共${totalCount}件）` : session.titleText;
const badgeW = 70;
const badgeH = 22;
const badgeX = panelX + panelW - badgeW - 10;
const badgeY = panelY + 3 + Math.round((headerH - badgeH) * 0.5);
const probBtnW = 24;
const probBtnX = badgeX - probBtnW - 5;
const pageBtnW = pageCount > 1 ? 64 : 0;
const titleMaxRight = pageCount > 1 ? (probBtnX - pageBtnW - 6) : (probBtnX - 6);
ctx.fillStyle = '#fae0a2';
ctx.font = 'bold 13px serif';
ctx.textAlign = 'left';
ctx.textBaseline = 'middle';
ctx.fillText(headerTitle, panelX + 12, panelY + 3 + headerH * 0.5 + 0.5, Math.max(92, titleMaxRight - panelX - 12));
drawRoundRect(
  ctx,
  probBtnX,
  badgeY,
  probBtnW,
  badgeH,
  5,
  session.showProbDisclosure ? 'rgba(152, 86, 22, 0.96)' : 'rgba(42, 32, 20, 0.92)',
  '#f0c670',
  1.1
);
ctx.fillStyle = '#fff3cf';
ctx.font = 'bold 11px serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('？', probBtnX + probBtnW * 0.5, badgeY + badgeH * 0.5 + 0.5);
if (typeof helpers.registerHit === 'function') {
  helpers.registerHit('loot_locker_prob_btn', probBtnX, badgeY, probBtnW, badgeH, () => {
    session.showProbDisclosure = !Boolean(session.showProbDisclosure);
    AudioManager.play('ui_click');
  });
}
if (pageCount > 1 && typeof helpers.drawButton === 'function') {
  helpers.drawButton('loot_locker_page_btn', probBtnX - pageBtnW - 5, badgeY, pageBtnW, badgeH, `第${pageIndex + 1}/${pageCount}页`, {
    bg: 'rgba(64, 42, 18, 0.94)',
    border: '#f0c670',
    fontSize: 10,
    radius: 5,
    onTap: () => {
      cycleLockerPage(session);
      AudioManager.play('ui_click');
    }
  });
}
drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 5, 'rgba(138, 32, 22, 0.92)', '#ffd26a', 1.2);
ctx.fillStyle = '#fff0c2';
ctx.font = 'bold 11px serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(session.badgeText, badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5);
drawCalls += 3;
const cols = session.cols === 4 ? 4 : 3;
const rows = session.rows || 2;
const gridPadX = 8;
const gridGap = cols === 4 ? 6 : 8;
const actionAreaH = panelH < 260 ? 50 : 54;
const gridTopY = panelY + headerH + 8;
const gridAvailH = Math.max(104, panelH - headerH - actionAreaH - 14);
const cellW = Math.floor((panelW - gridPadX * 2 - gridGap * (cols - 1)) / cols);
const cellH = Math.floor((gridAvailH - gridGap * (rows - 1)) / rows);
const gridBottom = gridTopY + rows * cellH + (rows - 1) * gridGap;
const btnH = panelH < 260 ? 38 : 42;
const btnW = Math.min(panelW - 36, 276);
const btnX = Math.round(panelX + (panelW - btnW) * 0.5);
const btnY = panelY + panelH - actionAreaH + Math.round((actionAreaH - btnH) * 0.5);
session.lastLayout = {
panelX,
panelY,
panelW,
panelH,
panelTopMin,
panelBottom: panelY + panelH,
chestShowcaseRatio: Number(((h - (panelY + panelH)) / h).toFixed(3)),
menuBottom,
gridTopY,
gridBottom,
cellW,
cellH,
btnY,
btnBottom: btnY + btnH,
gridBtnGap: btnY - gridBottom,
pageIndex,
pageCount
};
session.cellRects = [];
for (let idx = 0; idx < cols * rows; idx += 1) {
const r = Math.floor(idx / cols);
const c = idx % cols;
const cx0 = panelX + gridPadX + c * (cellW + gridGap);
const cy0 = gridTopY + r * (cellH + gridGap);
const cellCenterX = cx0 + cellW * 0.5;
const cellCenterY = cy0 + cellH * 0.5;
session.cellRects.push({ x: cx0, y: cy0, w: cellW, h: cellH, cx: cellCenterX, cy: cellCenterY });
const item = session.items[idx] || null;
const delaySec = (idx * LOCKER_TIMING.CELL_STAGGER_MS) / 1000;
const cellElapsed = Math.max(0, session.elapsed - delaySec);
const popP = clamp(cellElapsed / LOCKER_TIMING.CELL_POP_SEC, 0, 1);
const popScale = item ? (0.76 + 0.24 * easeOutBack(popP, 1.25)) : 1;
ctx.save();
ctx.translate(cellCenterX, cellCenterY);
if (item && popP < 1) {
ctx.scale(popScale, popScale);
ctx.globalAlpha = Number(clamp(popP * 1.4, 0.15, 1).toFixed(3));
}
const lx = -cellW * 0.5;
const ly = -cellH * 0.5;
const st = item ? (RARITY_STYLES[item.rarity] || RARITY_STYLES.magic) : null;
const isClaimedRepeat = Boolean(item && (item.alreadyClaimed || item.firstClearStatus === 'already_claimed'));
const isFirstClear = Boolean(item && !isClaimedRepeat && item.firstClearStatus === 'first_clear');
const cellBg = isClaimedRepeat ? 'rgba(18, 19, 22, 0.86)' : 'rgba(12, 10, 9, 0.80)';
const borderColor = isClaimedRepeat ? '#646870' : (st ? st.border : 'rgba(116, 102, 82, 0.32)');
drawRoundRect(ctx, lx, ly, cellW, cellH, 8, cellBg, borderColor, item ? (st && st.isOrnate && !isClaimedRepeat ? 2.0 : 1.4) : 1.0);
drawCalls += 1;
if (item && st) {
const footerH = cellH < 72 ? 19 : 22;
const iconAreaH = Math.max(32, cellH - footerH);
if (!isClaimedRepeat) {
drawRoundRect(ctx, lx + 2.5, ly + 2.5, cellW - 5, cellH - 5, 6, null, st.innerGlow, 1.1);
if (typeof ctx.createRadialGradient === 'function') {
const rg = ctx.createRadialGradient(0, ly + iconAreaH * 0.52, 4, 0, ly + iconAreaH * 0.52, cellW * 0.48);
rg.addColorStop(0, st.glow);
rg.addColorStop(1, 'rgba(12, 10, 9, 0)');
ctx.fillStyle = rg;
ctx.fillRect(lx + 2, ly + 2, cellW - 4, iconAreaH - 2);
}
if (st.isOrnate) {
drawOrnateSheenSweep(ctx, lx, ly, cellW, cellH, session.clock, st);
}
}
const thumbSize = Math.min(cellW - 14, iconAreaH - 14, 68);
const thumbCy = ly + 10 + (iconAreaH - 10) * 0.5;
drawAtlasItemThumbnail(ctx, canvas, item, 0, thumbCy, thumbSize, isClaimedRepeat);
const sealW = 28;
const sealH = 14;
drawRoundRect(
ctx,
lx + 4,
ly + 4,
sealW,
sealH,
3,
isClaimedRepeat ? 'rgba(54, 58, 66, 0.90)' : st.sealBg,
isClaimedRepeat ? '#7d838e' : st.border,
0.9
);
ctx.fillStyle = isClaimedRepeat ? '#c2c6ce' : st.sealText;
ctx.font = 'bold 8.5px serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(st.label, lx + 4 + sealW * 0.5, ly + 4 + sealH * 0.5 + 0.5);
if (isClaimedRepeat) {
drawAlreadyClaimedOverlay(ctx, lx, ly, cellW, iconAreaH);
} else if (isFirstClear) {
drawFirstClearBadge(ctx, lx, ly, cellW);
}
if (!isClaimedRepeat) {
const qtyStr = `×${item.qty}`;
const qtyW = Math.min(cellW - 10, Math.max(24, qtyStr.length * 6.2 + 10));
const qtyH = 14;
const qtyX = lx + cellW - qtyW - 4;
const qtyY = ly + iconAreaH - qtyH - 2;
drawRoundRect(ctx, qtyX, qtyY, qtyW, qtyH, 7, 'rgba(10, 8, 6, 0.90)', 'rgba(224, 184, 102, 0.62)', 0.9);
ctx.fillStyle = '#ffebb0';
ctx.font = 'bold 9px sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(qtyStr, qtyX + qtyW * 0.5, qtyY + qtyH * 0.5);
}
drawRoundRect(ctx, lx + 2, ly + cellH - footerH, cellW - 4, footerH - 2, 5, 'rgba(8, 7, 6, 0.90)', null, 0);
const maxTextW = cellW - 8;
const fontSize = resolveItemNameFontSize(ctx, item.name, maxTextW);
ctx.fillStyle = isClaimedRepeat ? '#8f949e' : st.nameColor;
ctx.font = `bold ${fontSize}px sans-serif`;
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(item.name, 0, ly + cellH - footerH * 0.5 - 0.5, maxTextW);
drawCalls += 5;
}
ctx.restore();
}
const claimBtnId = helpers.claimBtnId || 'loot_locker_claim_btn';
const claimLabel = session.claimed ? '流光入囊中……' : '尽数收入行囊';
renderBronzeClaimButton(ctx, claimBtnId, btnX, btnY, btnW, btnH, claimLabel, session.claimed, session.clock, helpers, onSingleClaim);
if (session.showProbDisclosure) {
  const pw = panelW - 24;
  const ph = 66;
  const px = panelX + 12;
  const py = gridTopY + 4;
  drawRoundRect(ctx, px, py, pw, ph, 8, 'rgba(14, 18, 26, 0.96)', '#ffd86b', 1.4);
  ctx.fillStyle = '#ffe28a';
  ctx.font = 'bold 11px serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('秘匣品质掉率公示（透明公开 · 首通必得金标重宝）', px + 10, py + 8, pw - 20);
  ctx.fillStyle = '#dce6f2';
  ctx.font = '10px sans-serif';
  ctx.fillText('凡品 58%  ·  灵品 27%  ·  珍品 12%  ·  古宝传奇 3%（随寻宝率递增）', px + 10, py + 28, pw - 20);
  ctx.fillStyle = '#92f2c4';
  ctx.fillText('重复通关首通奖励显示【首通已领】，常规掉落与精铁全额入囊', px + 10, py + 46, pw - 20);
  if (typeof helpers.registerHit === 'function') {
    helpers.registerHit('loot_locker_prob_card_dismiss', px, py, pw, ph, () => { session.showProbDisclosure = false; });
  }
}
drawCalls += 4;
ctx.restore();
if (session.orbFlightActive && session.orbs.length > 0) {
ctx.save();
for (let oi = 0; oi < session.orbs.length; oi += 1) {
const orb = session.orbs[oi];
if (orb.alpha <= 0.02) continue;
ctx.globalAlpha = Number(orb.alpha.toFixed(3));
ctx.fillStyle = orb.color;
ctx.beginPath();
ctx.arc(orb.x, orb.y, 7.2, 0, Math.PI * 2);
if (typeof ctx.fill === 'function') ctx.fill();
ctx.fillStyle = '#fff9e6';
ctx.beginPath();
ctx.arc(orb.x, orb.y, 3.0, 0, Math.PI * 2);
if (typeof ctx.fill === 'function') ctx.fill();
drawCalls += 2;
}
ctx.restore();
}
return drawCalls;
}
module.exports = {
LOCKER_TIMING,
RARITY_STYLES,
BG_VICTORY_WEBP_PATH,
ATLAS_EQUIP_WEBP_PATH,
ATLAS_MATS_WEBP_PATH,
ATLAS_SHANHAI_SLOTS_PNG8_PATH,
ICON_TILE_SIZE,
LOOT_ICON_ATLAS_MAP,
EXACT_ITEM_ICON_MAP,
easeOutBack,
resolveLootSprite,
preloadLootSprites,
resetFailedSprites,
resolveLootIconId,
resolveLootIconSpec,
resolveItemNameFontSize,
buildLockerItemsFromSettlement,
createLockerSession,
setLockerPage,
cycleLockerPage,
playChestOpenOnce,
stepLockerSession,
claimLockerRewards,
renderLootLockerCeremony
};
