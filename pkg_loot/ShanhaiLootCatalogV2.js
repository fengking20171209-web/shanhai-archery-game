'use strict';

/**
 * pkg_loot/ShanhaiLootCatalogV2.js
 * 《山海猎魂录》V2.0 五色品质装备库、三阶底材、亮金黄装6步词缀引擎、11件暗金与4套翠绿套装
 * 100% 下沉至 pkg_loot 分包（主包 0 KB 增量），零外部专有词汇，纯简体中文词条。
 */

const FIVE_RARITY_META = Object.freeze({
  white: { id: 'common', label: '凡品', color: '#E6E2D8', borderColor: '#E6E2D8', rank: 1 },
  common: { id: 'common', label: '凡品', color: '#E6E2D8', borderColor: '#E6E2D8', rank: 1 },
  magic: { id: 'magic', label: '魔法蓝装', color: '#59B2FF', borderColor: '#59B2FF', rank: 2 },
  rare: { id: 'rare', label: '亮金黄装', color: '#FFD84D', borderColor: '#FFD84D', rank: 3 },
  set: { id: 'set', label: '翠绿套装', color: '#38E065', borderColor: '#2ECC71', rank: 4 },
  unique: { id: 'unique', label: '暗金传奇', color: '#D49B38', borderColor: '#D49B38', rank: 5 },
  legendary: { id: 'legendary', label: '暗金传奇', color: '#D49B38', borderColor: '#D49B38', rank: 5 }
});

function createMulberry32(seed) {
  let a = (Number(seed) >>> 0) || 0x9E3779B9;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 底材三品阶：凡品(1~24) -> 百炼(25~48) -> 天工(49~60)
const THREE_TIER_BASES = Object.freeze([
  // === 凡品底材（1~24级） ===
  { baseId: 'v2_b_pine_bow', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 24, name: '青松猎弓', slot: 'mainHand', subType: 'two_hand_bow', maxSockets: 1, baseStats: { atk: 18, minDmg: 14, maxDmg: 22 } },
  { baseId: 'v2_b_bronze_xbow', tier: 'normal', tierLabel: '凡品', minLv: 6, maxLv: 24, name: '青铜劲弩', slot: 'mainHand', subType: 'heavy_crossbow', maxSockets: 1, baseStats: { atk: 24, minDmg: 19, maxDmg: 29, armorPen: 3 } },
  { baseId: 'v2_b_swallow_hxbow', tier: 'normal', tierLabel: '凡品', minLv: 4, maxLv: 24, name: '飞燕手弩', slot: 'mainHand', subType: 'hand_crossbow', maxSockets: 1, baseStats: { atk: 16, minDmg: 13, maxDmg: 20 } },
  { baseId: 'v2_b_willow_quiver', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 24, name: '白柳箭袋', slot: 'offHand', subType: 'quiver', maxSockets: 0, baseStats: { atk: 6 } },
  { baseId: 'v2_b_hawk_cap', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 24, name: '苍鹰皮冠', slot: 'head', subType: 'head', maxSockets: 1, baseStats: { defense: 20, physReduction: 2 } },
  { baseId: 'v2_b_hunt_jerkin', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 24, name: '山林皮甲', slot: 'chest', subType: 'chest', maxSockets: 1, baseStats: { defense: 46, physReduction: 4 } },
  { baseId: 'v2_b_deer_gloves', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 24, name: '鹿皮射韝', slot: 'gloves', subType: 'gloves', maxSockets: 0, baseStats: { defense: 16, attackRating: 15 } },
  { baseId: 'v2_b_hide_belt', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 24, name: '玄犀束带', slot: 'belt', subType: 'belt', maxSockets: 0, baseStats: { defense: 15, maxHp: 24, fhr: 10 } },
  { baseId: 'v2_b_straw_boots', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 24, name: '疾风猎靴', slot: 'boots', subType: 'boots', maxSockets: 0, baseStats: { defense: 18, moveSpeedPct: 8 } },
  { baseId: 'v2_b_jade_amulet', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 60, name: '苍玉灵佩', slot: 'amulet', subType: 'amulet', maxSockets: 0, baseStats: { allResist: 4 } },
  { baseId: 'v2_b_bone_ring', tier: 'normal', tierLabel: '凡品', minLv: 1, maxLv: 60, name: '兽骨扳指', slot: 'ringLeft', subType: 'ring', maxSockets: 0, baseStats: { attackRating: 25 } },

  // === 百炼底材（25~48级） ===
  { baseId: 'v2_b_bailian_bow', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼紫檀弓', slot: 'mainHand', subType: 'two_hand_bow', maxSockets: 1, requirements: { bili: 48, shenfa: 52 }, baseStats: { atk: 54, minDmg: 42, maxDmg: 66 } },
  { baseId: 'v2_b_bailian_xbow', tier: 'exceptional', tierLabel: '百炼', minLv: 27, maxLv: 48, name: '百炼惊雷弩', slot: 'mainHand', subType: 'heavy_crossbow', maxSockets: 1, requirements: { bili: 62 }, baseStats: { atk: 64, minDmg: 50, maxDmg: 78, armorPen: 8 } },
  { baseId: 'v2_b_bailian_hxbow', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼追月弩', slot: 'mainHand', subType: 'hand_crossbow', maxSockets: 1, requirements: { shenfa: 54 }, baseStats: { atk: 44, minDmg: 35, maxDmg: 53 } },
  { baseId: 'v2_b_bailian_quiver', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼犀皮囊', slot: 'offHand', subType: 'quiver', maxSockets: 0, requirements: { shenfa: 42 }, baseStats: { atk: 18 } },
  { baseId: 'v2_b_bailian_head', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼玄铁胄', slot: 'head', subType: 'head', maxSockets: 1, requirements: { bili: 44 }, baseStats: { defense: 82, physReduction: 5 } },
  { baseId: 'v2_b_bailian_chest', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼明光铠', slot: 'chest', subType: 'chest', maxSockets: 1, requirements: { bili: 58, gengu: 46 }, baseStats: { defense: 162, physReduction: 8 } },
  { baseId: 'v2_b_bailian_gloves', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼玄鳞腕', slot: 'gloves', subType: 'gloves', maxSockets: 0, requirements: { bili: 38 }, baseStats: { defense: 64, attackRating: 45 } },
  { baseId: 'v2_b_bailian_belt', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼锁甲带', slot: 'belt', subType: 'belt', maxSockets: 0, requirements: { gengu: 42 }, baseStats: { defense: 58, maxHp: 46, fhr: 15 } },
  { baseId: 'v2_b_bailian_boots', tier: 'exceptional', tierLabel: '百炼', minLv: 25, maxLv: 48, name: '百炼踏云靴', slot: 'boots', subType: 'boots', maxSockets: 0, requirements: { shenfa: 45 }, baseStats: { defense: 66, moveSpeedPct: 12 } },

  // === 天工底材（49~60级） ===
  { baseId: 'v2_b_tiangong_bow', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工穿云弓', slot: 'mainHand', subType: 'two_hand_bow', maxSockets: 1, requirements: { bili: 86, shenfa: 98 }, baseStats: { atk: 108, minDmg: 84, maxDmg: 132 } },
  { baseId: 'v2_b_tiangong_xbow', tier: 'elite', tierLabel: '天工', minLv: 50, maxLv: 60, name: '天工裂岳弩', slot: 'mainHand', subType: 'heavy_crossbow', maxSockets: 1, requirements: { bili: 108 }, baseStats: { atk: 126, minDmg: 96, maxDmg: 156, armorPen: 16 } },
  { baseId: 'v2_b_tiangong_hxbow', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工流光弩', slot: 'mainHand', subType: 'hand_crossbow', maxSockets: 1, requirements: { shenfa: 96 }, baseStats: { atk: 86, minDmg: 68, maxDmg: 104 } },
  { baseId: 'v2_b_tiangong_quiver', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工乾坤囊', slot: 'offHand', subType: 'quiver', maxSockets: 0, requirements: { shenfa: 82 }, baseStats: { atk: 36 } },
  { baseId: 'v2_b_tiangong_head', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工龙鳞冠', slot: 'head', subType: 'head', maxSockets: 1, requirements: { bili: 78 }, baseStats: { defense: 164, physReduction: 8 } },
  { baseId: 'v2_b_tiangong_chest', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工山海铠', slot: 'chest', subType: 'chest', maxSockets: 1, requirements: { bili: 96, gengu: 82 }, baseStats: { defense: 336, physReduction: 13 } },
  { baseId: 'v2_b_tiangong_gloves', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工破军韝', slot: 'gloves', subType: 'gloves', maxSockets: 0, requirements: { bili: 68 }, baseStats: { defense: 132, attackRating: 85 } },
  { baseId: 'v2_b_tiangong_belt', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工盘龙带', slot: 'belt', subType: 'belt', maxSockets: 0, requirements: { gengu: 76 }, baseStats: { defense: 120, maxHp: 75, fhr: 20 } },
  { baseId: 'v2_b_tiangong_boots', tier: 'elite', tierLabel: '天工', minLv: 49, maxLv: 60, name: '天工逐日靴', slot: 'boots', subType: 'boots', maxSockets: 0, requirements: { shenfa: 80 }, baseStats: { defense: 138, moveSpeedPct: 15 } }
]);

const ALL_SLOTS = ['mainHand', 'offHand', 'head', 'amulet', 'chest', 'gloves', 'belt', 'ringLeft', 'boots'];
const WEAPON_SLOTS = ['mainHand', 'offHand'];
const ARMOR_SLOTS = ['head', 'chest', 'gloves', 'belt', 'boots'];
const JEWELRY_SLOTS = ['amulet', 'ringLeft'];

function buildFiveTiers(side, group, statKey, label, unit, slots, isCore, ranges, minAlvls) {
  const weights = [10, 8, 5, 3, 1];
  const lvls = minAlvls || [1, 14, 28, 42, 54];
  const out = [];
  for (let i = 0; i < 5; i += 1) {
    out.push({
      id: `${group}_t${i + 1}`,
      side,
      group,
      tier: i + 1,
      weight: weights[i],
      minAlvl: lvls[i],
      statKey,
      label,
      unit: unit || '',
      allowedSlots: slots,
      isCore: Boolean(isCore),
      min: ranges[i][0],
      max: ranges[i][1]
    });
  }
  return out;
}

// 严格6步词缀池：同组 T1~T5 严格权重 10:8:5:3:1，核心组占约60%权重，实用垫子组占约40%权重
const SIX_STEP_AFFIX_POOL = Object.freeze([
  // === 核心前缀（Core Prefixes） ===
  ...buildFiveTiers('prefix', 'grp_ed', 'atk', '箭矢伤害增强', '', ['mainHand', 'offHand', 'gloves', 'amulet', 'ringLeft'], true, [[4, 9], [10, 18], [19, 30], [31, 46], [47, 68]]),
  ...buildFiveTiers('prefix', 'grp_ar', 'attackRating', '命中值', '', ALL_SLOTS, true, [[20, 40], [41, 75], [76, 120], [121, 180], [181, 260]]),
  ...buildFiveTiers('prefix', 'grp_all_res', 'allResist', '全元素抗性', '%', ['amulet', 'ringLeft', 'chest', 'head', 'offHand'], true, [[3, 5], [6, 9], [10, 13], [14, 17], [18, 22]], [6, 18, 30, 44, 55]),
  ...buildFiveTiers('prefix', 'grp_fire_res', 'fireResist', '火焰抗性', '%', ALL_SLOTS, true, [[6, 11], [12, 18], [19, 26], [27, 34], [35, 42]]),
  ...buildFiveTiers('prefix', 'grp_ice_res', 'iceResist', '冰冷抗性', '%', ALL_SLOTS, true, [[6, 11], [12, 18], [19, 26], [27, 34], [35, 42]]),
  ...buildFiveTiers('prefix', 'grp_light_res', 'lightningResist', '闪电抗性', '%', ALL_SLOTS, true, [[6, 11], [12, 18], [19, 26], [27, 34], [35, 42]]),
  ...buildFiveTiers('prefix', 'grp_poison_res', 'poisonResist', '毒素抗性', '%', ALL_SLOTS, true, [[6, 11], [12, 18], [19, 26], [27, 34], [35, 42]]),
  ...buildFiveTiers('prefix', 'grp_armor_pen', 'armorPen', '破甲穿透', '', ['mainHand', 'offHand', 'gloves', 'head', 'amulet'], true, [[2, 4], [5, 8], [9, 13], [14, 19], [20, 26]]),
  ...buildFiveTiers('prefix', 'grp_bow_skill', 'allMartialLevel', '全部弓箭技艺', '', ['mainHand', 'amulet', 'head', 'gloves'], true, [[1, 1], [1, 1], [1, 1], [2, 2], [2, 2]], [15, 24, 34, 46, 56]),

  // === 垫子前缀（Pad Prefixes ~40% 权重池） ===
  ...buildFiveTiers('prefix', 'grp_pad_qi', 'qiBonus', '固定灵力', '', ALL_SLOTS, false, [[5, 8], [9, 13], [14, 19], [20, 26], [27, 35]]),
  ...buildFiveTiers('prefix', 'grp_pad_def', 'defense', '基础防御', '', ALL_SLOTS, false, [[6, 12], [13, 24], [25, 42], [43, 68], [69, 98]]),
  ...buildFiveTiers('prefix', 'grp_pad_fire_chip', 'atk', '附加微弱火伤', '', ALL_SLOTS, false, [[1, 2], [2, 3], [3, 4], [4, 5], [5, 7]]),
  ...buildFiveTiers('prefix', 'grp_pad_cold_chip', 'atk', '附加微弱冰伤', '', ALL_SLOTS, false, [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]),
  ...buildFiveTiers('prefix', 'grp_pad_light_chip', 'atk', '附加微弱电伤', '', ALL_SLOTS, false, [[1, 3], [2, 4], [3, 5], [4, 6], [5, 8]]),

  // === 核心后缀（Core Suffixes） ===
  ...buildFiveTiers('suffix', 'grp_ias', 'iasPct', '拉弓攻速', '%', ['mainHand', 'offHand', 'gloves', 'amulet'], true, [[5, 8], [9, 12], [13, 16], [17, 20], [21, 25]], [4, 16, 28, 42, 54]),
  ...buildFiveTiers('suffix', 'grp_life', 'maxHp', '最大气血', '', ALL_SLOTS, true, [[10, 18], [19, 30], [31, 45], [46, 65], [66, 90]]),
  ...buildFiveTiers('suffix', 'grp_fhr', 'fhr', '快速受创恢复', '%', ['chest', 'belt', 'gloves', 'boots', 'head'], true, [[8, 10], [11, 14], [15, 18], [19, 24], [25, 30]]),
  ...buildFiveTiers('suffix', 'grp_bili', 'biliBonus', '臂力', '', ALL_SLOTS, true, [[2, 4], [5, 8], [9, 12], [13, 16], [17, 22]]),
  ...buildFiveTiers('suffix', 'grp_shenfa', 'shenfaBonus', '身法', '', ALL_SLOTS, true, [[2, 4], [5, 8], [9, 12], [13, 16], [17, 22]]),
  ...buildFiveTiers('suffix', 'grp_gengu', 'genguBonus', '根骨', '', ALL_SLOTS, true, [[2, 4], [5, 8], [9, 12], [13, 16], [17, 22]]),
  ...buildFiveTiers('suffix', 'grp_leech_life', 'lifeStealPct', '击中偷取生命', '%', ['mainHand', 'ringLeft', 'amulet', 'gloves'], true, [[2, 2], [3, 3], [4, 5], [6, 6], [7, 8]], [8, 18, 30, 44, 55]),
  ...buildFiveTiers('suffix', 'grp_leech_mana', 'manaStealPct', '击中偷取灵力', '%', ['mainHand', 'ringLeft', 'amulet', 'gloves'], true, [[2, 2], [3, 3], [4, 4], [5, 6], [7, 7]], [8, 18, 30, 44, 55]),
  ...buildFiveTiers('suffix', 'grp_move_spd', 'moveSpeedPct', '移动速度', '%', ['boots', 'amulet'], true, [[8, 10], [11, 15], [16, 20], [21, 25], [26, 30]]),
  ...buildFiveTiers('suffix', 'grp_mf', 'mf', '装备寻珍率', '%', ALL_SLOTS, true, [[5, 9], [10, 14], [15, 19], [20, 24], [25, 30]]),

  // === 垫子后缀（Pad Suffixes ~40% 权重池） ===
  ...buildFiveTiers('suffix', 'grp_pad_gf', 'goldFindPct', '额外铜钱掉落', '%', ALL_SLOTS, false, [[25, 34], [35, 45], [46, 56], [57, 68], [69, 80]]),
  ...buildFiveTiers('suffix', 'grp_pad_lok', 'lifeOnKill', '击败恢复气血', '', ALL_SLOTS, false, [[3, 4], [4, 5], [5, 6], [6, 7], [7, 8]]),
  ...buildFiveTiers('suffix', 'grp_pad_light_rad', 'lightRadius', '照亮视野', '', ALL_SLOTS, false, [[1, 1], [1, 2], [2, 3], [3, 4], [4, 5]]),
  ...buildFiveTiers('suffix', 'grp_pad_thorns', 'thorns', '近战受击反伤', '', ALL_SLOTS, false, [[2, 4], [4, 6], [6, 8], [8, 10], [10, 14]]),
  ...buildFiveTiers('suffix', 'grp_pad_regen', 'hpRegenPerSec', '每秒恢复生命', '', ALL_SLOTS, false, [[2, 3], [3, 4], [4, 5], [5, 7], [7, 9]]),
  ...buildFiveTiers('suffix', 'grp_pad_ward_heal', 'lowHpHitHealFlat', '残血受击回生', '', ['amulet', 'chest', 'belt'], false, [[12, 18], [19, 26], [27, 36], [37, 48], [49, 62]])
]);

const RARE_NAME_PREFIXES = Object.freeze([
  '破军', '镇岳', '流火', '惊鸿', '玄冥', '苍穹', '裂石', '贯日',
  '追电', '凌霜', '斩浪', '定风', '紫霄', '赤霄', '幽影', '焚天',
  '断岳', '游龙', '鸣雷', '寒鸦', '灵犀', '吞月', '飞星', '撼山'
]);

const RARE_NAME_CORES = Object.freeze({
  mainHand: ['穿云弓', '射日弓', '破阵弩', '惊雷弓', '追魂弩', '落星弓'],
  offHand: ['神机囊', '贪狼壶', '鸣镝袋', '追风囊', '玄羽壶'],
  head: ['龙鳞冠', '玄铁胄', '苍鹰冕', '覆面盔', '凌云冠'],
  amulet: ['凝光佩', '九宫璧', '辟邪玦', '镇魂佩', '玄灵坠'],
  chest: ['明光铠', '玄鳞甲', '疾风衣', '镇岳甲', '山海袍'],
  gloves: ['玄鳞腕', '铁臂鞲', '穿云手', '赤铜韝', '破阵腕'],
  belt: ['盘龙带', '锁甲带', '裂石带', '固本扣', '玄犀带'],
  ringLeft: ['贪狼戒', '伴月环', '凝灵戒', '白玉韘', '赤金环'],
  ringRight: ['贪狼戒', '伴月环', '凝灵戒', '白玉韘', '赤金环'],
  boots: ['踏云靴', '逐风履', '踏山胫', '追电靴', '轻皮靴']
});

// 初版严控 11 件暗金传奇装备库（1 武器 + 7 日常过渡 + 3 中级机制核心，零全技能戒指）
const V2_UNIQUES_11 = Object.freeze([
  {
    uniqueId: 'v2_u_jinwu_sun_bow',
    name: '金乌落日弓',
    slot: 'mainHand',
    subType: 'two_hand_bow',
    rarity: 'unique',
    reqLevel: 15,
    maxSockets: 1,
    tierRole: '唯一过渡暗金武器',
    legendaryEffectId: 'jinwu_sun_splash',
    legendaryEffectName: '金乌溅炎',
    legendaryEffectDesc: '基础箭伤38至52，命中触发小范围阳炎溅射火伤18，破甲加8',
    stats: { atk: 45, minDmg: 38, maxDmg: 52, sunSplashFireDmg: 18, armorPen: 8 },
    lore: '汤谷扶桑神木合赤金乌羽所制，矢落之处阳炎四溅。'
  },
  {
    uniqueId: 'v2_u_fire_mouse_boots',
    name: '火鼠轻皮靴',
    slot: 'boots',
    subType: 'boots',
    rarity: 'unique',
    reqLevel: 8,
    maxSockets: 0,
    tierRole: '日常对策暗金',
    legendaryEffectId: 'fire_mouse_max_res',
    legendaryEffectName: '火浣辟炎',
    legendaryEffectDesc: '火焰抗性加45%，火焰抗性上限提高10%，气血加15，移速加15%',
    stats: { fireResist: 45, maxFireResist: 10, maxHp: 15, moveSpeedPct: 15, defense: 18 },
    lore: '南荒火山灵鼠绒皮缝制，入烈焰而不焦。'
  },
  {
    uniqueId: 'v2_u_crimson_bloodfist',
    name: '赤鳞血拳护手',
    slot: 'gloves',
    subType: 'gloves',
    rarity: 'unique',
    reqLevel: 12,
    maxSockets: 0,
    tierRole: '日常过渡暗金',
    legendaryEffectId: 'crimson_bloodfist_fervor',
    legendaryEffectName: '赤鳞劲腕',
    legendaryEffectDesc: '拉弓攻速加10%，最大气血加40，最小箭伤加5，快速受创恢复加30%',
    stats: { iasPct: 10, maxHp: 40, atk: 5, minDmgBonus: 5, fhr: 30, defense: 22 },
    lore: '赤鳞异兽前爪硬皮锻打而成，扣弦稳疾如风。'
  },
  {
    uniqueId: 'v2_u_mojin_ring',
    name: '摸金寻宝戒',
    slot: 'ringLeft',
    subType: 'ring',
    rarity: 'unique',
    reqLevel: 14,
    maxSockets: 0,
    tierRole: '日常寻宝暗金',
    legendaryEffectId: 'mojin_treasure_sense',
    legendaryEffectName: '寻龙探珍',
    legendaryEffectDesc: '装备寻珍率加28%，命中值加60，受近战击中反伤8',
    stats: { mf: 28, attackRating: 60, thorns: 8 },
    lore: '古冢摸金校尉传世铜戒，对奇珍灵光尤为敏锐。'
  },
  {
    uniqueId: 'v2_u_spirit_crow_cap',
    name: '灵鸦寻宝帽',
    slot: 'head',
    subType: 'head',
    rarity: 'unique',
    reqLevel: 15,
    maxSockets: 1,
    tierRole: '日常寻宝暗金',
    legendaryEffectId: 'spirit_crow_fortune',
    legendaryEffectName: '灵鸦衔金',
    legendaryEffectDesc: '全部弓箭技艺加1，装备寻珍率加45%，额外铜钱掉落加75%',
    stats: { allMartialLevel: 1, mf: 45, goldFindPct: 75, defense: 28 },
    lore: '缀三足灵鸦尾羽之猎帽，入林每有意外横财。'
  },
  {
    uniqueId: 'v2_u_rejuvenation_ring',
    name: '回春凝灵戒',
    slot: 'ringLeft',
    subType: 'ring',
    rarity: 'unique',
    reqLevel: 15,
    maxSockets: 0,
    tierRole: '日常续航暗金',
    legendaryEffectId: 'rejuvenation_mana_flow',
    legendaryEffectName: '回春生息',
    legendaryEffectDesc: '击中偷取灵力加6%，最大气血加20，每秒恢复生命加8',
    stats: { manaStealPct: 6, maxHp: 20, hpRegenPerSec: 8 },
    lore: '温润青玉雕琢的回春指环，箭出则灵气自还。'
  },
  {
    uniqueId: 'v2_u_yuan_gale_coat',
    name: '猿猱疾风衣',
    slot: 'chest',
    subType: 'chest',
    rarity: 'unique',
    reqLevel: 16,
    maxSockets: 1,
    tierRole: '日常攻速暗金',
    legendaryEffectId: 'yuan_gale_agility',
    legendaryEffectName: '白猿腾跃',
    legendaryEffectDesc: '拉弓攻速加20%，快速受创恢复加20%，臂力加10，身法加10，自动闪避加8%',
    stats: { iasPct: 20, fhr: 20, biliBonus: 10, shenfaBonus: 10, dodgePct: 8, defense: 68 },
    lore: '仿云梦白猿剑侠劲装裁成，腾挪引弦快若惊电。'
  },
  {
    uniqueId: 'v2_u_pierce_crag_belt',
    name: '穿山裂石带',
    slot: 'belt',
    subType: 'belt',
    rarity: 'unique',
    reqLevel: 28,
    maxSockets: 0,
    tierRole: '日常功能暗金',
    legendaryEffectId: 'pierce_crag_belt_shot',
    legendaryEffectName: '贯石穿林',
    legendaryEffectDesc: '箭矢穿透几率加33%，最大箭伤加10，身法加15，基础气血加35',
    stats: { piercePct: 33, maxDmgBonus: 10, atk: 8, shenfaBonus: 15, maxHp: 35, fhr: 12, defense: 62 },
    lore: '取穿山甲坚鳞铆合玄铁扣，助飞矢一贯数敌。'
  },
  {
    uniqueId: 'v2_u_frost_raven_ring',
    name: '玄冰乌鸦戒',
    slot: 'ringLeft',
    subType: 'ring',
    rarity: 'unique',
    reqLevel: 29,
    maxSockets: 0,
    tierRole: '中级机制暗金',
    legendaryEffectId: 'frost_raven_ward',
    legendaryEffectName: '寒鸦护体',
    legendaryEffectDesc: '无法被冰冻，冰冷伤害吸收15%，冰冷抗性加20%，身法加18，命中加150',
    stats: { cannotBeFrozen: true, coldAbsorbPct: 15, iceResist: 20, shenfaBonus: 18, attackRating: 150 },
    lore: '北冥玄冰寒鸦晶核所铸，纵涉万里冰原亦血脉炽然不僵。'
  },
  {
    uniqueId: 'v2_u_shennong_pendant',
    name: '神农百草佩',
    slot: 'amulet',
    subType: 'amulet',
    rarity: 'unique',
    reqLevel: 32,
    maxSockets: 0,
    tierRole: '中级机制暗金',
    legendaryEffectId: 'shennong_herbal_ward',
    legendaryEffectName: '神农护体',
    legendaryEffectDesc: '受击后若气血低于35%自动瞬回45%最大气血，驱散毒冰并获1.5秒30%减伤（冷却15秒）',
    stats: { allMartialLevel: 1, allResist: 15, shennongWardPct: 45, shennongCooldownSec: 15 },
    lore: '炎帝尝百草留下的生机古玉，濒危之际药香护体转危为安。'
  },
  {
    uniqueId: 'v2_u_gongshu_quiver',
    name: '公输神机囊',
    slot: 'offHand',
    subType: 'quiver',
    rarity: 'unique',
    reqLevel: 36,
    maxSockets: 0,
    tierRole: '中级机制暗金',
    legendaryEffectId: 'gongshu_sentry_core',
    legendaryEffectName: '墨家神机',
    legendaryEffectDesc: '神机弩卫在场上限加1（升至3座），弩卫自身伤害加20%，角色拉弓攻速加15%',
    stats: { sentryMaxBonus: 1, sentryDmgBonus: 0.20, iasPct: 15, atk: 24 },
    lore: '公输古卷秘传机关母囊，可同御三座神机弩卫成掎角之阵。'
  }
]);

// 初版 4 套共 11 件翠绿套装库（穿够2件解锁单件隐藏绿字 + 套装总绿字双层渲染）
const GREEN_SETS_4 = Object.freeze([
  {
    setId: 'set_kui_ox_king',
    setName: '荒古夔王战衣',
    kuiOxValleyExclusive: true,
    pieces: [
      {
        setItemId: 'set_kui_boots',
        setId: 'set_kui_ox_king',
        setName: '荒古夔王战衣',
        name: '夔王踏雷靴',
        slot: 'boots',
        subType: 'boots',
        rarity: 'set',
        reqLevel: 16,
        maxSockets: 0,
        stats: { moveSpeedPct: 25, fireDmgMin: 18, fireDmgMax: 32, atk: 12, shenfaBonus: 18, mf: 25, defense: 32 },
        partialItemBonuses: [
          { minPieces: 2, label: '闪电抗性 +20%（二件单件绿字）', stats: { lightningResist: 20 } }
        ]
      },
      {
        setItemId: 'set_kui_chest',
        setId: 'set_kui_ox_king',
        setName: '荒古夔王战衣',
        name: '夔王苍皮甲',
        slot: 'chest',
        subType: 'chest',
        rarity: 'set',
        reqLevel: 20,
        maxSockets: 1,
        stats: { allResist: 16, maxHp: 35, hitChainLightningChance: 0.15, defense: 96 },
        partialItemBonuses: [
          { minPieces: 2, label: '护体防御 +60（二件单件绿字）', stats: { defense: 60 } }
        ]
      },
      {
        setItemId: 'set_kui_head',
        setId: 'set_kui_ox_king',
        setName: '荒古夔王战衣',
        name: '夔王独角冠',
        slot: 'head',
        subType: 'head',
        rarity: 'set',
        reqLevel: 26,
        maxSockets: 1,
        stats: { chillDurationReducePct: 50, damageToManaPct: 30, defense: 58 },
        partialItemBonuses: [
          { minPieces: 2, label: '最大气血 +45（二件单件绿字）', stats: { maxHp: 45 } }
        ]
      }
    ],
    setBonuses: [
      {
        pieces: 2,
        label: '二件套装：毒素抗性 +28% · 额外铜钱掉落 +45%',
        stats: { poisonResist: 28, goldFindPct: 45 }
      },
      {
        pieces: 3,
        label: '三件全齐：拉弓攻速 +25% · 寻珍率额外 +85% · 铜钱掉落额外 +90% · 受击20%夔鼓震雷削周围小怪15%当前气血',
        effectId: 'kui_ox_drum_shock',
        stats: { iasPct: 25, mf: 85, goldFindPct: 90, kuiDrumShockChance: 0.20 }
      }
    ]
  },
  {
    setId: 'set_xuanming_shadow',
    setName: '玄冥幽影装',
    kuiOxValleyExclusive: false,
    pieces: [
      {
        setItemId: 'set_xm_gloves',
        setId: 'set_xuanming_shadow',
        setName: '玄冥幽影装',
        name: '玄冥缠丝手',
        slot: 'gloves',
        subType: 'gloves',
        rarity: 'set',
        reqLevel: 8,
        maxSockets: 0,
        stats: { poisonResist: 45, poisonLengthReducePct: 70, defense: 20 },
        partialItemBonuses: [
          { minPieces: 2, label: '拉弓攻速 +28%（二件单件绿字）', stats: { iasPct: 28 } }
        ]
      },
      {
        setItemId: 'set_xm_belt',
        setId: 'set_xuanming_shadow',
        setName: '玄冥幽影装',
        name: '玄冥锁魂带',
        slot: 'belt',
        subType: 'belt',
        rarity: 'set',
        reqLevel: 8,
        maxSockets: 0,
        stats: { cannotBeFrozen: true, maxHp: 25, fhr: 12, defense: 18 },
        partialItemBonuses: [
          { minPieces: 2, label: '全元素抗性 +14%（二件单件绿字）', stats: { allResist: 14 } }
        ]
      }
    ],
    setBonuses: [
      {
        pieces: 2,
        label: '二件全齐：击中偷取生命 +7%',
        stats: { lifeStealPct: 7 }
      }
    ]
  },
  {
    setId: 'set_xingtian_battle',
    setName: '刑天百战铠',
    kuiOxValleyExclusive: false,
    pieces: [
      {
        setItemId: 'set_xt_head',
        setId: 'set_xingtian_battle',
        setName: '刑天百战铠',
        name: '刑天覆面胄',
        slot: 'head',
        subType: 'head',
        rarity: 'set',
        reqLevel: 10,
        maxSockets: 1,
        stats: { defense: 35, qiBonus: 25 },
        partialItemBonuses: [
          { minPieces: 2, label: '每角色等级 +8 命中（二件单件绿字）', stats: { arPerLevel: 8 } }
        ]
      },
      {
        setItemId: 'set_xt_gloves',
        setId: 'set_xingtian_battle',
        setName: '刑天百战铠',
        name: '刑天铁臂鞲',
        slot: 'gloves',
        subType: 'gloves',
        rarity: 'set',
        reqLevel: 10,
        maxSockets: 0,
        stats: { biliBonus: 10, attackRating: 25, defense: 24 },
        partialItemBonuses: [
          { minPieces: 2, label: '拉弓攻速 +25%（二件单件绿字）', stats: { iasPct: 25 } }
        ]
      },
      {
        setItemId: 'set_xt_boots',
        setId: 'set_xingtian_battle',
        setName: '刑天百战铠',
        name: '刑天踏山胫',
        slot: 'boots',
        subType: 'boots',
        rarity: 'set',
        reqLevel: 10,
        maxSockets: 0,
        stats: { iceResist: 35, moveSpeedPct: 20, defense: 26 },
        partialItemBonuses: [
          { minPieces: 3, label: '装备寻珍率 +45%（三件单件绿字）', stats: { mf: 45 } }
        ]
      }
    ],
    setBonuses: [
      {
        pieces: 2,
        label: '二件套装：击中偷取生命 +9%',
        stats: { lifeStealPct: 9 }
      },
      {
        pieces: 3,
        label: '三件全齐：护体防御 +90 · 物理伤固定减免 8',
        stats: { defense: 90, physReduction: 6, flatPhysReduction: 8 }
      }
    ]
  },
  {
    setId: 'set_yaochi_starlight',
    setName: '瑶池星辉饰',
    kuiOxValleyExclusive: false,
    pieces: [
      {
        setItemId: 'set_yc_amulet',
        setId: 'set_yaochi_starlight',
        setName: '瑶池星辉饰',
        name: '瑶池凝光佩',
        slot: 'amulet',
        subType: 'amulet',
        rarity: 'set',
        reqLevel: 12,
        maxSockets: 0,
        stats: { damageToManaPct: 15 },
        partialItemBonuses: [
          { minPieces: 2, label: '最大气血 +65（二件单件绿字）', stats: { maxHp: 65 } }
        ]
      },
      {
        setItemId: 'set_yc_ring',
        setId: 'set_yaochi_starlight',
        setName: '瑶池星辉饰',
        name: '瑶池伴月环',
        slot: 'ringLeft',
        subType: 'ring',
        rarity: 'set',
        reqLevel: 12,
        maxSockets: 0,
        stats: { maxHp: 20, hpRegenPerSec: 6 },
        partialItemBonuses: [
          { minPieces: 2, label: '每角色等级 +10 命中（二件单件绿字）', stats: { arPerLevel: 10 } }
        ]
      },
      {
        setItemId: 'set_yc_chest',
        setId: 'set_yaochi_starlight',
        setName: '瑶池星辉饰',
        name: '瑶池羽衣',
        slot: 'chest',
        subType: 'chest',
        rarity: 'set',
        reqLevel: 12,
        maxSockets: 1,
        stats: { fireResist: 24, defense: 50 },
        partialItemBonuses: [
          { minPieces: 2, label: '全元素抗性 +15%（二件单件绿字）', stats: { allResist: 15 } }
        ]
      }
    ],
    setBonuses: [
      {
        pieces: 2,
        label: '二件套装：身法 +12',
        stats: { shenfaBonus: 12 }
      },
      {
        pieces: 3,
        label: '三件全齐：全部弓箭技艺 +1 · 击中吸灵 +5% · 移速 +15%',
        stats: { allMartialLevel: 1, manaStealPct: 5, moveSpeedPct: 15 }
      }
    ]
  }
]);

function getAllSetPieces(includeKuiOxExclusive) {
  const list = [];
  for (let i = 0; i < GREEN_SETS_4.length; i += 1) {
    const s = GREEN_SETS_4[i];
    if (!includeKuiOxExclusive && s.kuiOxValleyExclusive) continue;
    for (let j = 0; j < s.pieces.length; j += 1) {
      list.push(s.pieces[j]);
    }
  }
  return list;
}

function getSetDefinition(setId) {
  return GREEN_SETS_4.find((s) => s.setId === setId) || null;
}

function makeUid(prefix, rand) {
  const a = Math.floor(rand() * 0x100000000) >>> 0;
  const b = Math.floor(rand() * 0x100000000) >>> 0;
  return `${prefix}_${a.toString(36)}_${b.toString(36)}`;
}

function pickBaseForAlvl(alvl, slotFilter, forcedTier, rand) {
  const lv = Math.max(1, Math.min(60, Math.floor(Number(alvl) || 1)));
  const candidates = THREE_TIER_BASES.filter((b) => {
    if (slotFilter && b.slot !== slotFilter) return false;
    if (forcedTier) return b.tier === forcedTier || b.slot === 'amulet' || b.slot === 'ringLeft';
    return lv >= b.minLv && lv <= b.maxLv;
  });
  const pool = candidates.length > 0
    ? candidates
    : THREE_TIER_BASES.filter((b) => !slotFilter || b.slot === slotFilter);
  return pool[Math.floor(rand() * pool.length)] || THREE_TIER_BASES[0];
}

function weightedPickAffix(candidates, rand) {
  let totalW = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    totalW += candidates[i].weight;
  }
  if (totalW <= 0) return null;
  let roll = rand() * totalW;
  for (let i = 0; i < candidates.length; i += 1) {
    roll -= candidates[i].weight;
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

/**
 * 亮金黄装（Rare）严格 6 步词缀随机生成函数（支持 Mulberry32 独立掉落子种子）
 */
function generateSixStepRareEquipment(options) {
  const opts = options || {};
  const alvl = Math.max(1, Math.min(60, Math.floor(Number(opts.alvl || opts.itemLevel || 1))));
  const rand = opts.subSeed !== undefined
    ? createMulberry32(opts.subSeed)
    : (typeof opts.rngFn === 'function' ? opts.rngFn : Math.random);

  const base = opts.baseTemplate || pickBaseForAlvl(alvl, opts.slot || '', opts.forcedTier || '', rand);
  const slotMatch = base.slot === 'ringRight' ? 'ringLeft' : base.slot;

  // 第 1 步（词缀条数）：在 3、4、5、6 条总词缀中等概率各取 25%
  const totalAffixCount = 3 + Math.min(3, Math.floor(rand() * 4));

  // 第 2 步（前后缀拆分）：逐条 50%/50% 随机归入前缀或后缀，任一侧满 3 条后剩余强制归入另一侧
  let prefixQuota = 0;
  let suffixQuota = 0;
  const drawSides = [];
  for (let i = 0; i < totalAffixCount; i += 1) {
    if (prefixQuota >= 3) {
      suffixQuota += 1;
      drawSides.push('suffix');
    } else if (suffixQuota >= 3) {
      prefixQuota += 1;
      drawSides.push('prefix');
    } else if (rand() < 0.5) {
      prefixQuota += 1;
      drawSides.push('prefix');
    } else {
      suffixQuota += 1;
      drawSides.push('suffix');
    }
  }

  // 第 3 步（全档位准入不裁剪）+ 第 4 步（同组互斥锁）+ 第 5 步（10:8:5:3:1 倒金字塔权重与40%垫子稀释）
  const usedGroups = new Set();
  const pickedDefs = [];
  for (let i = 0; i < drawSides.length; i += 1) {
    const side = drawSides[i];
    const eligible = SIX_STEP_AFFIX_POOL.filter((af) => (
      af.side === side
      && af.minAlvl <= alvl
      && !usedGroups.has(af.group)
      && af.allowedSlots.includes(slotMatch)
    ));
    if (eligible.length === 0) continue;
    const chosen = weightedPickAffix(eligible, rand);
    if (!chosen) continue;
    usedGroups.add(chosen.group);
    pickedDefs.push(chosen);
  }

  // 第 6 步（区间落值与需求等级）：档位内均匀整数随机，reqLevel = clamp(1, 60, round(maxAffixLv * 0.75))
  const stats = Object.assign({}, base.baseStats || {});
  const affixes = [];
  let maxAffixLv = Math.max(1, base.minLv || 1);

  for (let i = 0; i < pickedDefs.length; i += 1) {
    const def = pickedDefs[i];
    if (def.minAlvl > maxAffixLv) maxAffixLv = def.minAlvl;
    const rolledVal = Math.floor(def.min + rand() * (def.max - def.min + 1));
    stats[def.statKey] = (Number(stats[def.statKey]) || 0) + rolledVal;
    affixes.push({
      id: def.id,
      side: def.side,
      group: def.group,
      tier: def.tier,
      minAlvl: def.minAlvl,
      isCore: def.isCore,
      key: def.statKey,
      label: def.label,
      value: rolledVal,
      text: `${def.label}+${rolledVal}${def.unit}`
    });
  }

  const reqLevel = Math.min(60, Math.max(1, Math.round(maxAffixLv * 0.75)));
  const pWord = RARE_NAME_PREFIXES[Math.floor(rand() * RARE_NAME_PREFIXES.length)];
  const corePool = RARE_NAME_CORES[slotMatch] || ['奇珍器'];
  const cWord = corePool[Math.floor(rand() * corePool.length)];
  const rareName = `${pWord}·${cWord}`;
  const instId = makeUid('eq_r6', rand);

  return {
    instanceId: instId,
    uid: instId,
    templateId: base.baseId,
    baseName: base.name,
    baseTier: base.tier,
    baseTierLabel: base.tierLabel,
    name: rareName,
    slot: base.slot,
    subType: base.subType,
    rarity: 'rare',
    rarityTier: 'rare',
    qualityLabel: '亮金黄装',
    itemLevel: alvl,
    reqLevel,
    maxSockets: base.maxSockets || 0,
    sockets: 0,
    socketedGems: [],
    requirements: base.requirements ? Object.assign({}, base.requirements) : undefined,
    prefixCount: prefixQuota,
    suffixCount: suffixQuota,
    affixes,
    stats
  };
}

/**
 * 评估黄装实战档次：
 * - godly: 六词缀传世神装（6词缀且至少5条核心高阶词缀含 >=3 条 T4/T5，约 < 0.1%）
 * - near_bis: 准毕业精品（核心 T3+ 达 3 条且至少含 1 条 T4/T5，或核心 T4/T5 >= 2 且总核心 >= 3，约 4.2%）
 * - transitional: 过渡可用（核心 T3+ >= 2，或核心总条数 >= 3 且含 T2+，约 22.5%）
 * - fodder: 拆解狗粮（约 73%）
 */
function classifyRareQuality(item) {
  const afs = (item && Array.isArray(item.affixes)) ? item.affixes : [];
  let coreCount = 0;
  let coreT2Plus = 0;
  let coreT3Plus = 0;
  let coreT4Plus = 0;
  for (let i = 0; i < afs.length; i += 1) {
    const a = afs[i];
    if (!a || !a.isCore) continue;
    coreCount += 1;
    if (a.tier >= 2) coreT2Plus += 1;
    if (a.tier >= 3) coreT3Plus += 1;
    if (a.tier >= 4) coreT4Plus += 1;
  }
  if (afs.length === 6 && coreCount >= 5 && coreT4Plus >= 3 && coreT3Plus >= 4) {
    return 'godly';
  }
  if ((coreT3Plus >= 3 && coreT4Plus >= 1) || (coreT4Plus >= 2 && coreCount >= 4)) {
    return 'near_bis';
  }
  if (coreT3Plus >= 2 || (coreCount >= 4 && coreT2Plus >= 3)) {
    return 'transitional';
  }
  return 'fodder';
}

function generateMagicEquipmentV2(options) {
  const opts = options || {};
  const alvl = Math.max(1, Math.min(60, Math.floor(Number(opts.alvl || 1))));
  const rand = opts.subSeed !== undefined
    ? createMulberry32(opts.subSeed)
    : (typeof opts.rngFn === 'function' ? opts.rngFn : Math.random);
  const base = opts.baseTemplate || pickBaseForAlvl(alvl, opts.slot || '', opts.forcedTier || '', rand);
  const slotMatch = base.slot === 'ringRight' ? 'ringLeft' : base.slot;
  const hasPrefix = rand() < 0.75;
  const hasSuffix = !hasPrefix || rand() < 0.45;
  const stats = Object.assign({}, base.baseStats || {});
  const affixes = [];
  let maxAffixLv = Math.max(1, base.minLv || 1);

  if (hasPrefix) {
    const pElig = SIX_STEP_AFFIX_POOL.filter((a) => a.side === 'prefix' && a.minAlvl <= alvl && a.allowedSlots.includes(slotMatch));
    const pDef = weightedPickAffix(pElig, rand);
    if (pDef) {
      maxAffixLv = Math.max(maxAffixLv, pDef.minAlvl);
      const v = Math.floor(pDef.min + rand() * (pDef.max - pDef.min + 1));
      stats[pDef.statKey] = (Number(stats[pDef.statKey]) || 0) + v;
      affixes.push({ id: pDef.id, side: 'prefix', group: pDef.group, tier: pDef.tier, minAlvl: pDef.minAlvl, key: pDef.statKey, label: pDef.label, value: v, text: `${pDef.label}+${v}${pDef.unit}` });
    }
  }
  if (hasSuffix) {
    const sElig = SIX_STEP_AFFIX_POOL.filter((a) => a.side === 'suffix' && a.minAlvl <= alvl && a.allowedSlots.includes(slotMatch));
    const sDef = weightedPickAffix(sElig, rand);
    if (sDef) {
      maxAffixLv = Math.max(maxAffixLv, sDef.minAlvl);
      const v = Math.floor(sDef.min + rand() * (sDef.max - sDef.min + 1));
      stats[sDef.statKey] = (Number(stats[sDef.statKey]) || 0) + v;
      affixes.push({ id: sDef.id, side: 'suffix', group: sDef.group, tier: sDef.tier, minAlvl: sDef.minAlvl, key: sDef.statKey, label: sDef.label, value: v, text: `${sDef.label}+${v}${sDef.unit}` });
    }
  }
  const instId = makeUid('eq_m2', rand);
  const pLabel = affixes[0] ? `${affixes[0].label.slice(0, 2)}之` : '灵铸之';
  return {
    instanceId: instId,
    uid: instId,
    templateId: base.baseId,
    baseName: base.name,
    baseTier: base.tier,
    baseTierLabel: base.tierLabel,
    name: `${pLabel}${base.name}`,
    slot: base.slot,
    subType: base.subType,
    rarity: 'magic',
    rarityTier: 'magic',
    qualityLabel: '魔法蓝装',
    itemLevel: alvl,
    reqLevel: Math.min(60, Math.max(1, Math.round(maxAffixLv * 0.75))),
    maxSockets: 0,
    sockets: 0,
    socketedGems: [],
    requirements: base.requirements ? Object.assign({}, base.requirements) : undefined,
    affixes,
    stats
  };
}

function instantiateUniqueV2(uniqueDef, randFn) {
  const rand = typeof randFn === 'function' ? randFn : Math.random;
  const instId = makeUid('eq_u2', rand);
  return {
    instanceId: instId,
    uid: instId,
    templateId: uniqueDef.uniqueId,
    uniqueId: uniqueDef.uniqueId,
    name: uniqueDef.name,
    slot: uniqueDef.slot,
    subType: uniqueDef.subType,
    rarity: 'unique',
    rarityTier: 'legendary',
    qualityLabel: '暗金传奇',
    reqLevel: uniqueDef.reqLevel,
    maxSockets: uniqueDef.maxSockets || 0,
    sockets: 0,
    socketedGems: [],
    legendaryEffectId: uniqueDef.legendaryEffectId,
    legendaryEffectName: uniqueDef.legendaryEffectName,
    legendaryEffectDesc: uniqueDef.legendaryEffectDesc,
    affixes: [{
      key: uniqueDef.legendaryEffectId,
      label: uniqueDef.legendaryEffectName,
      value: 1,
      text: uniqueDef.legendaryEffectDesc
    }],
    stats: Object.assign({}, uniqueDef.stats),
    lore: uniqueDef.lore || ''
  };
}

function instantiateSetPieceV2(pieceDef, randFn) {
  const rand = typeof randFn === 'function' ? randFn : Math.random;
  const instId = makeUid('eq_set', rand);
  return {
    instanceId: instId,
    uid: instId,
    templateId: pieceDef.setItemId,
    setItemId: pieceDef.setItemId,
    setId: pieceDef.setId,
    setName: pieceDef.setName,
    name: pieceDef.name,
    slot: pieceDef.slot,
    subType: pieceDef.subType,
    rarity: 'set',
    rarityTier: 'set',
    qualityLabel: '翠绿套装',
    reqLevel: pieceDef.reqLevel,
    maxSockets: pieceDef.maxSockets || 0,
    sockets: 0,
    socketedGems: [],
    partialItemBonuses: pieceDef.partialItemBonuses ? JSON.parse(JSON.stringify(pieceDef.partialItemBonuses)) : [],
    affixes: [],
    stats: Object.assign({}, pieceDef.stats)
  };
}

function rollV2SetPiece(options) {
  const opts = options || {};
  const rand = typeof opts.rngFn === 'function' ? opts.rngFn : Math.random;
  const alvl = Math.max(1, Math.min(60, Math.floor(Number(opts.alvl || 20))));
  const inKuiOxValley = Boolean(opts.inKuiOxValley);
  let pool = getAllSetPieces(inKuiOxValley).filter((p) => p.reqLevel <= alvl + 4);
  if (inKuiOxValley && rand() < 0.55) {
    const kuiSet = GREEN_SETS_4.find((s) => s.setId === 'set_kui_ox_king');
    if (kuiSet) pool = kuiSet.pieces;
  }
  if (opts.slot) {
    const bySlot = pool.filter((p) => p.slot === opts.slot || (opts.slot === 'ringRight' && p.slot === 'ringLeft'));
    if (bySlot.length > 0) pool = bySlot;
  }
  if (pool.length === 0) pool = getAllSetPieces(false);
  const chosen = pool[Math.floor(rand() * pool.length)];
  return instantiateSetPieceV2(chosen, rand);
}

function rollV2UniqueItem(options) {
  const opts = options || {};
  const rand = typeof opts.rngFn === 'function' ? opts.rngFn : Math.random;
  const alvl = Math.max(1, Math.min(60, Math.floor(Number(opts.alvl || 20))));
  if (opts.preferredUniqueId) {
    const exact = V2_UNIQUES_11.find((u) => u.uniqueId === opts.preferredUniqueId);
    if (exact) return instantiateUniqueV2(exact, rand);
  }
  let pool = V2_UNIQUES_11.filter((u) => u.reqLevel <= alvl + 4);
  if (opts.slot) {
    const bySlot = pool.filter((u) => u.slot === opts.slot || (opts.slot === 'ringRight' && u.slot === 'ringLeft'));
    if (bySlot.length > 0) pool = bySlot;
  }
  if (pool.length === 0) pool = V2_UNIQUES_11.slice(0, 4);
  const chosen = pool[Math.floor(rand() * pool.length)];
  return instantiateUniqueV2(chosen, rand);
}

module.exports = {
  FIVE_RARITY_META,
  THREE_TIER_BASES,
  SIX_STEP_AFFIX_POOL,
  V2_UNIQUES_11,
  GREEN_SETS_4,
  createMulberry32,
  getAllSetPieces,
  getSetDefinition,
  pickBaseForAlvl,
  generateSixStepRareEquipment,
  generateRareEquipmentV2: generateSixStepRareEquipment,
  classifyRareQuality,
  generateMagicEquipmentV2,
  instantiateUniqueV2,
  instantiateSetPieceV2,
  rollV2SetPiece,
  rollV2UniqueItem
};
