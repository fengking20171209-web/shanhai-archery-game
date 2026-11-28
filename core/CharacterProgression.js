/**
 * 《山海猎魂录》V2.0 角色六十级成长、手动四维潜能、正统四系元素抗性与三境天劫核心引擎
 * 纯 CommonJS / 零外部专有指纹 / 潜能守恒防篡改不变量
 */

const BASE_ATTR_VALUE = 15;
const MAX_LEVEL = 60;
const LEGACY_V1_MAX_LEVEL = 30;
const LEGACY_MAX_LEVEL = 60;
const POINTS_PER_LEVEL = 5;
const MAX_QUEST_PERM_POINTS = 15;
const MAX_TOTAL_ALLOCATABLE = (MAX_LEVEL - 1) * POINTS_PER_LEVEL + MAX_QUEST_PERM_POINTS; // 310
const PARAGON_EXP_STEP = 10000;
const PARAGON_MF_CAP = 30;
const DEFENSE_HARD_CAP = 50;
const DEFAULT_RESIST_CAP = 75;
const MAX_RESIST_HARD_CAP = 95;
const FIVE_RESIST_CAP = DEFAULT_RESIST_CAP;
const FIVE_RESIST_FLOOR = -100;
const V1_ACTIVE_REALMS = Object.freeze(['normal', 'nightmare', 'hell']);

const TEN_EQUIP_SLOTS = Object.freeze([
  'mainHand', 'offHand', 'head', 'amulet', 'chest', 'gloves', 'belt', 'ringLeft', 'ringRight', 'boots'
]);

const FOUR_RESIST_META = Object.freeze([
  { key: 'fire', statKey: 'fireResist', maxStatKey: 'maxFireResist', label: '火焰抗性', shortLabel: '火焰' },
  { key: 'ice', statKey: 'iceResist', maxStatKey: 'maxIceResist', label: '冰冷抗性', shortLabel: '冰冷' },
  { key: 'lightning', statKey: 'lightningResist', maxStatKey: 'maxLightningResist', label: '闪电抗性', shortLabel: '闪电' },
  { key: 'poison', statKey: 'poisonResist', maxStatKey: 'maxPoisonResist', label: '毒素抗性', shortLabel: '毒素' }
]);
const FIVE_RESIST_META = FOUR_RESIST_META;

const ATTR_KEYS = ['bili', 'shenfa', 'gengu', 'shenshi'];
const ATTR_LABELS = Object.freeze({
  bili: '臂力',
  shenfa: '身法',
  gengu: '根骨',
  shenshi: '灵识',
  lingshi: '灵识'
});

// 1~60 级三段式精确经验表（累计：27级=210,000；46级=2,150,000；56级=8,750,000；60级=18,190,000）
const EXP_TO_NEXT_TABLE = Object.freeze([
  // 1->2 至 26->27（凡境主线区间，累计 210,000）
  120, 200, 320, 480, 700,
  980, 1320, 1740, 2240, 2820,
  3500, 4280, 5160, 6160, 7280,
  8520, 9880, 11360, 12960, 14680,
  16520, 18080, 19400, 20100, 20500, 20700,
  // 27->28 至 45->46（劫境主线区间，本段 1,940,000，累计 2,150,000）
  22000, 28000, 35000, 42000, 50000,
  58000, 67000, 76000, 86000, 96000,
  107000, 118000, 130000, 142000, 155000,
  167000, 177000, 187000, 197000,
  // 46->47 至 55->56（绝境主线区间，本段 6,600,000，累计 8,750,000）
  260000, 320000, 390000, 470000, 560000,
  660000, 770000, 890000, 1040000, 1240000,
  // 56->57 至 59->60（秘境冲顶翻倍段，本段 9,440,000，累计 18,190,000）
  1820000, 2160000, 2540000, 2920000
]);

const DIFFICULTY_PROFILES = Object.freeze({
  normal: {
    key: 'normal',
    label: '凡境',
    levelMin: 1,
    levelMax: 27,
    resistPenalty: 0,
    leechEfficiency: 1.0,
    chillDurationMult: 1.0,
    deathExpLossPct: 0,
    expMult: 1.0,
    rareDropBonus: 0,
    eliteAffixCount: 1,
    torsoPhysImmune: false,
    hiddenInV1: false,
    desc: '一至二十七级 · 初涉山海'
  },
  nightmare: {
    key: 'nightmare',
    label: '劫境',
    levelMin: 28,
    levelMax: 46,
    resistPenalty: -35,
    leechEfficiency: 0.50,
    chillDurationMult: 0.50,
    deathExpLossPct: 0.05,
    expMult: 1.8,
    rareDropBonus: 0.25,
    eliteAffixCount: 2,
    torsoPhysImmune: false,
    hiddenInV1: false,
    desc: '二十八至四十六级 · 天劫涤荡'
  },
  hell: {
    key: 'hell',
    label: '绝境',
    levelMin: 47,
    levelMax: 60,
    resistPenalty: -85,
    leechEfficiency: 0.33,
    chillDurationMult: 0.25,
    deathExpLossPct: 0.10,
    expMult: 3.0,
    rareDropBonus: 0.50,
    eliteAffixCount: 3,
    torsoPhysImmune: false,
    hiddenInV1: false,
    desc: '四十七至六十级 · 大荒绝境'
  }
});

const ELITE_AFFIX_POOL = Object.freeze([
  { id: 'swift_wind', label: '疾风', speedMult: 1.30, desc: '移速提升三成' },
  { id: 'stone_skin', label: '硬化石肤', physDmgMult: 0.65, desc: '常规物理减伤三成五' },
  { id: 'fanatic_drum', label: '狂热战鼓', atkSpeedMult: 1.28, desc: '周围妖兽攻速暴涨' },
  { id: 'frost_shock', label: '寒霜震击', chillOnHitSec: 1.8, desc: '攻击附带寒气迟缓' }
]);

const PROG_SHADOW_SALT = 'shanhai_prog_v200_salt';

function fnv1aUint32(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function murmur3Mix32(h) {
  let x = h >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

function computeSig16(payload) {
  const s = String(payload || '');
  const a = murmur3Mix32(fnv1aUint32(s));
  const b = murmur3Mix32(fnv1aUint32(`${PROG_SHADOW_SALT}#${s.length}#${s}`));
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

function clampInt(val, min, max) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function normalizeAttrKey(rawKey) {
  if (rawKey === 'lingshi') return 'shenshi';
  return rawKey;
}

function getExpRequiredForLevel(level) {
  const L = clampInt(level, 1, MAX_LEVEL);
  if (L >= MAX_LEVEL) {
    return PARAGON_EXP_STEP;
  }
  return EXP_TO_NEXT_TABLE[L - 1] || PARAGON_EXP_STEP;
}

function getCumulativeExpForLevel(level) {
  const L = clampInt(level, 1, MAX_LEVEL);
  let total = 0;
  for (let i = 0; i < L - 1; i += 1) {
    total += EXP_TO_NEXT_TABLE[i] || 0;
  }
  return total;
}

function computeCrossLevelExpMultiplier(playerLevel, monsterLevel) {
  const pLv = clampInt(playerLevel, 1, MAX_LEVEL);
  const mLv = clampInt(monsterLevel, 1, MAX_LEVEL + 10);
  const diff = Math.abs(pLv - mLv);
  if (diff <= 5) return 1.0;
  if (diff >= 10) return 0.05;
  return Math.round((1.0 - (diff - 5) * 0.19) * 100) / 100;
}

function createDefaultProgressionState() {
  const state = {
    level: 1,
    exp: 0,
    paragonExp: 0,
    paragonPoints: 0,
    unspentPoints: 0,
    attrs: {
      bili: BASE_ATTR_VALUE,
      shenfa: BASE_ATTR_VALUE,
      gengu: BASE_ATTR_VALUE,
      shenshi: BASE_ATTR_VALUE
    },
    permanentQuestPoints: 0,
    permanentHpBonus: 0,
    permanentResistBonus: 0,
    permanentMfBonus: 0,
    coatingChargeBonusPct: 0,
    bagCapBonus: 0,
    charmStashCapBonus: 0,
    freeRespecRemaining: 0,
    realmClearBlessings: {
      normal: false,
      nightmare: false,
      hell: false
    },
    unlockedRealms: {
      normal: true,
      nightmare: false,
      hell: false
    },
    titleUnlocked: false,
    titleName: '',
    integritySig: ''
  };
  state.integritySig = computeProgressionIntegritySig(state);
  return state;
}

function ensureProgressionState(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return createDefaultProgressionState();
  }
  const def = createDefaultProgressionState();
  if (!saveState.progression || typeof saveState.progression !== 'object') {
    saveState.progression = def;
    return saveState.progression;
  }
  const p = saveState.progression;
  p.level = clampInt(p.level !== undefined ? p.level : 1, 1, MAX_LEVEL);
  p.exp = Math.max(0, Math.floor(Number(p.exp) || 0));
  p.paragonExp = Math.max(0, Math.floor(Number(p.paragonExp) || 0));
  p.paragonPoints = clampInt(Math.floor(p.paragonExp / PARAGON_EXP_STEP), 0, PARAGON_MF_CAP);
  p.permanentQuestPoints = clampInt(p.permanentQuestPoints || 0, 0, MAX_QUEST_PERM_POINTS);
  p.permanentHpBonus = clampInt(p.permanentHpBonus || 0, 0, 120);
  p.permanentResistBonus = clampInt(p.permanentResistBonus || 0, 0, 40);
  p.permanentMfBonus = clampInt(p.permanentMfBonus || 0, 0, 60);
  p.coatingChargeBonusPct = Math.max(0, Math.min(1.0, Number(p.coatingChargeBonusPct) || 0));
  p.bagCapBonus = clampInt(p.bagCapBonus || 0, 0, 40);
  p.charmStashCapBonus = clampInt(p.charmStashCapBonus || 0, 0, 30);
  p.freeRespecRemaining = clampInt(p.freeRespecRemaining || 0, 0, 3);

  if (!p.attrs || typeof p.attrs !== 'object') {
    p.attrs = Object.assign({}, def.attrs);
  }
  if (p.attrs.lingshi !== undefined && p.attrs.shenshi === undefined) {
    p.attrs.shenshi = p.attrs.lingshi;
  }
  for (let i = 0; i < ATTR_KEYS.length; i += 1) {
    const k = ATTR_KEYS[i];
    p.attrs[k] = Math.max(BASE_ATTR_VALUE, Math.floor(Number(p.attrs[k]) || BASE_ATTR_VALUE));
  }
  p.unspentPoints = Math.max(0, Math.floor(Number(p.unspentPoints) || 0));

  if (!p.realmClearBlessings || typeof p.realmClearBlessings !== 'object') {
    p.realmClearBlessings = { normal: false, nightmare: false, hell: false };
  }
  p.realmClearBlessings.normal = Boolean(p.realmClearBlessings.normal);
  p.realmClearBlessings.nightmare = Boolean(p.realmClearBlessings.nightmare);
  p.realmClearBlessings.hell = Boolean(p.realmClearBlessings.hell);

  if (!p.unlockedRealms || typeof p.unlockedRealms !== 'object') {
    p.unlockedRealms = { normal: true, nightmare: false, hell: false };
  }
  p.unlockedRealms.normal = true;
  p.unlockedRealms.nightmare = Boolean(p.unlockedRealms.nightmare || p.realmClearBlessings.normal);
  p.unlockedRealms.hell = Boolean(p.unlockedRealms.hell || p.realmClearBlessings.nightmare);
  p.titleUnlocked = Boolean(p.titleUnlocked);
  p.titleName = p.titleUnlocked ? String(p.titleName || '山海封圣·守山神羿') : '';
  return p;
}

function buildCanonicalProgressionPayloadV2Legacy(prog, maxLevelCap) {
  if (!prog || typeof prog !== 'object') return '';
  const a = prog.attrs || {};
  const ur = prog.unlockedRealms || {};
  const cap = Number.isFinite(Number(maxLevelCap)) && Number(maxLevelCap) >= 30
    ? Math.floor(Number(maxLevelCap))
    : 30;
  return [
    'pv=2',
    `lvl=${clampInt(prog.level, 1, cap)}`,
    `exp=${Math.max(0, Math.floor(Number(prog.exp) || 0))}`,
    `pExp=${Math.max(0, Math.floor(Number(prog.paragonExp) || 0))}`,
    `unspent=${Math.max(0, Math.floor(Number(prog.unspentPoints) || 0))}`,
    `bili=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.bili) || BASE_ATTR_VALUE))}`,
    `shenfa=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.shenfa) || BASE_ATTR_VALUE))}`,
    `gengu=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.gengu) || BASE_ATTR_VALUE))}`,
    `shenshi=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.shenshi) || BASE_ATTR_VALUE))}`,
    `permPt=${clampInt(prog.permanentQuestPoints || 0, 0, MAX_QUEST_PERM_POINTS)}`,
    `permHp=${clampInt(prog.permanentHpBonus || 0, 0, 100)}`,
    `permRes=${clampInt(prog.permanentResistBonus || 0, 0, 40)}`,
    `permMf=${clampInt(prog.permanentMfBonus || 0, 0, 60)}`,
    `coatPct=${Math.round((Number(prog.coatingChargeBonusPct) || 0) * 100)}`,
    `bagB=${clampInt(prog.bagCapBonus || 0, 0, 40)}`,
    `chB=${clampInt(prog.charmStashCapBonus || 0, 0, 30)}`,
    `fRes=${clampInt(prog.freeRespecRemaining || 0, 0, 3)}`,
    `nm=${ur.nightmare ? 1 : 0}`,
    `hl=${ur.hell ? 1 : 0}`,
    `title=${prog.titleUnlocked ? 1 : 0}`
  ].join('|');
}

function buildCanonicalProgressionPayload(prog, maxLevelCap) {
  if (!prog || typeof prog !== 'object') return '';
  const a = prog.attrs || {};
  const ur = prog.unlockedRealms || {};
  const rb = prog.realmClearBlessings || {};
  const cap = Number.isFinite(Number(maxLevelCap)) && Number(maxLevelCap) >= 1
    ? Math.floor(Number(maxLevelCap))
    : MAX_LEVEL;
  return [
    'pv=3',
    `lvl=${clampInt(prog.level, 1, cap)}`,
    `exp=${Math.max(0, Math.floor(Number(prog.exp) || 0))}`,
    `pExp=${Math.max(0, Math.floor(Number(prog.paragonExp) || 0))}`,
    `unspent=${Math.max(0, Math.floor(Number(prog.unspentPoints) || 0))}`,
    `bili=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.bili) || BASE_ATTR_VALUE))}`,
    `shenfa=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.shenfa) || BASE_ATTR_VALUE))}`,
    `gengu=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.gengu) || BASE_ATTR_VALUE))}`,
    `shenshi=${Math.max(BASE_ATTR_VALUE, Math.floor(Number(a.shenshi) || BASE_ATTR_VALUE))}`,
    `permPt=${clampInt(prog.permanentQuestPoints || 0, 0, MAX_QUEST_PERM_POINTS)}`,
    `permHp=${clampInt(prog.permanentHpBonus || 0, 0, 120)}`,
    `permRes=${clampInt(prog.permanentResistBonus || 0, 0, 40)}`,
    `permMf=${clampInt(prog.permanentMfBonus || 0, 0, 60)}`,
    `coatPct=${Math.round((Number(prog.coatingChargeBonusPct) || 0) * 100)}`,
    `bagB=${clampInt(prog.bagCapBonus || 0, 0, 40)}`,
    `chB=${clampInt(prog.charmStashCapBonus || 0, 0, 30)}`,
    `fRes=${clampInt(prog.freeRespecRemaining || 0, 0, 3)}`,
    `rb=${rb.normal ? 1 : 0}${rb.nightmare ? 1 : 0}${rb.hell ? 1 : 0}`,
    `nm=${ur.nightmare ? 1 : 0}`,
    `hl=${ur.hell ? 1 : 0}`,
    `title=${prog.titleUnlocked ? 1 : 0}`
  ].join('|');
}

function computeProgressionIntegritySig(prog) {
  return computeSig16(buildCanonicalProgressionPayload(prog, MAX_LEVEL));
}

function computeLegacyProgressionIntegritySig(prog) {
  return computeSig16(buildCanonicalProgressionPayloadV2Legacy(prog, LEGACY_V1_MAX_LEVEL));
}

function isMatchingAnyLegacySig(prog) {
  if (!prog || !prog.integritySig) return false;
  const sig30 = computeSig16(buildCanonicalProgressionPayloadV2Legacy(prog, 30));
  if (prog.integritySig === sig30) return true;
  const sig60 = computeSig16(buildCanonicalProgressionPayloadV2Legacy(prog, 60));
  return prog.integritySig === sig60;
}

function prepareProgressionSignature(saveState) {
  const p = ensureProgressionState(saveState);
  p.integritySig = computeProgressionIntegritySig(p);
  return p.integritySig;
}

function downgradeLegacyProgressionIfNeeded(saveState, rawProgression) {
  if (!saveState || typeof saveState !== 'object' || !rawProgression || typeof rawProgression !== 'object') {
    return { migrated: false, clampedFromLevel: 0, refundedAll: false };
  }
  const p = ensureProgressionState(saveState);
  const inv = validatePotentialInvariant(saveState);
  if (inv.valid && isMatchingAnyLegacySig(rawProgression)) {
    prepareProgressionSignature(saveState);
    return { migrated: true, clampedFromLevel: 0, refundedAll: false };
  }
  if (Number(rawProgression.level) > MAX_LEVEL) {
    const oldLv = Math.floor(Number(rawProgression.level) || MAX_LEVEL);
    p.level = MAX_LEVEL;
    p.exp = 0;
    const expectedTotal = (MAX_LEVEL - 1) * POINTS_PER_LEVEL + p.permanentQuestPoints;
    p.attrs = {
      bili: BASE_ATTR_VALUE,
      shenfa: BASE_ATTR_VALUE,
      gengu: BASE_ATTR_VALUE,
      shenshi: BASE_ATTR_VALUE
    };
    p.unspentPoints = expectedTotal;
    prepareProgressionSignature(saveState);
    return { migrated: true, clampedFromLevel: oldLv, refundedAll: true };
  }
  return { migrated: false, clampedFromLevel: 0, refundedAll: false };
}

function validatePotentialInvariant(saveState) {
  const p = ensureProgressionState(saveState);
  const spent =
    (p.attrs.bili - BASE_ATTR_VALUE) +
    (p.attrs.shenfa - BASE_ATTR_VALUE) +
    (p.attrs.gengu - BASE_ATTR_VALUE) +
    (p.attrs.shenshi - BASE_ATTR_VALUE);
  const expectedTotal = (p.level - 1) * POINTS_PER_LEVEL + p.permanentQuestPoints;
  const actualTotal = spent + p.unspentPoints;
  const attrsValid = ATTR_KEYS.every((k) => p.attrs[k] >= BASE_ATTR_VALUE);
  const valid = Boolean(
    attrsValid &&
    p.unspentPoints >= 0 &&
    expectedTotal <= MAX_TOTAL_ALLOCATABLE &&
    actualTotal === expectedTotal
  );
  return {
    valid,
    spent,
    unspent: p.unspentPoints,
    actualTotal,
    expectedTotal,
    maxCap: MAX_TOTAL_ALLOCATABLE
  };
}

function isDifficultyVisibleInV1(diffKey) {
  const prof = DIFFICULTY_PROFILES[diffKey];
  return Boolean(prof && !prof.hiddenInV1);
}

function isDifficultyUnlocked(saveState, diffKey) {
  if (diffKey === 'normal') return true;
  const p = ensureProgressionState(saveState);
  const defeated = (saveState && saveState.statsRecord && Array.isArray(saveState.statsRecord.defeatedBossIds))
    ? saveState.statsRecord.defeatedBossIds
    : [];
  const clearedKeys = (saveState && saveState.statsRecord && saveState.statsRecord.clearedStageKeys) || {};
  const completedQuests = (saveState && saveState.quests && Array.isArray(saveState.quests.completedIds))
    ? saveState.quests.completedIds
    : [];

  if (diffKey === 'nightmare') {
    if (p.unlockedRealms.nightmare || p.realmClearBlessings.normal) return true;
    return p.level >= 24 || Boolean(
      clearedKeys.kunlun_abyss_s5 ||
      completedQuests.includes('act4_q3') ||
      completedQuests.includes('act3_q3') ||
      defeated.includes('chaos_devourer_beast') ||
      defeated.includes('flame_yeti_king')
    );
  }
  if (diffKey === 'hell') {
    if (p.unlockedRealms.hell || p.realmClearBlessings.nightmare) return true;
    return isDifficultyUnlocked(saveState, 'nightmare') && (
      p.level >= 44 ||
      Boolean(clearedKeys.nightmare_kunlun_abyss_s5)
    );
  }
  return false;
}

function getLevelCapForSave() {
  return MAX_LEVEL;
}

function getDifficultyUnlockHint(diffKey) {
  if (diffKey === 'nightmare') {
    return '首通凡境第四幕终章或修行达二十四级方可踏入劫境';
  }
  if (diffKey === 'hell') {
    return '首通劫境第四幕终章或修行达四十四级方可踏入绝境';
  }
  return '';
}

function trySwitchDifficulty(saveState, nextDiff) {
  if (!DIFFICULTY_PROFILES[nextDiff]) {
    return { ok: false, locked: false, difficulty: saveState.difficulty, message: '未知境界档位' };
  }
  if (!isDifficultyUnlocked(saveState, nextDiff)) {
    return {
      ok: false,
      locked: true,
      difficulty: saveState.difficulty,
      message: getDifficultyUnlockHint(nextDiff)
    };
  }
  saveState.difficulty = nextDiff;
  return {
    ok: true,
    locked: false,
    difficulty: nextDiff,
    profile: DIFFICULTY_PROFILES[nextDiff],
    message: `已切换至【${DIFFICULTY_PROFILES[nextDiff].label}】！`
  };
}

function grantExp(saveState, rawExp, options) {
  const opts = options || {};
  const p = ensureProgressionState(saveState);
  const diffKey = (saveState && saveState.difficulty) || 'normal';
  const profile = DIFFICULTY_PROFILES[diffKey] || DIFFICULTY_PROFILES.normal;
  const diffMult = opts.raw ? 1.0 : profile.expMult;
  const levelDiffMult = opts.monsterLevel !== undefined
    ? computeCrossLevelExpMultiplier(p.level, opts.monsterLevel)
    : 1.0;
  const gained = Math.max(0, Math.round((Number(rawExp) || 0) * diffMult * levelDiffMult));
  if (gained <= 0) {
    return { gained: 0, levelsGained: 0, level: p.level, paragonGained: 0, capped: false, levelDiffMult };
  }

  const oldMaxHp = estimateMaxHpForProgression(saveState);
  const levelCap = MAX_LEVEL;
  let levelsGained = 0;
  let paragonGained = 0;

  if (p.level >= MAX_LEVEL) {
    const prevParagon = p.paragonPoints;
    p.paragonExp += gained;
    p.paragonPoints = clampInt(Math.floor(p.paragonExp / PARAGON_EXP_STEP), 0, PARAGON_MF_CAP);
    paragonGained = Math.max(0, p.paragonPoints - prevParagon);
  } else {
    p.exp += gained;
    let levelGuard = 0;
    while (p.level < levelCap) {
      levelGuard += 1;
      if (levelGuard > 500) {
        throw new Error('grantExp level-up loop exceeded safety guard');
      }
      const req = getExpRequiredForLevel(p.level);
      if (p.exp < req) break;
      p.exp -= req;
      p.level += 1;
      p.unspentPoints += POINTS_PER_LEVEL;
      levelsGained += 1;
    }
    if (p.level >= MAX_LEVEL && p.exp > 0) {
      const prevParagon = p.paragonPoints;
      p.paragonExp += p.exp;
      p.exp = 0;
      p.paragonPoints = clampInt(Math.floor(p.paragonExp / PARAGON_EXP_STEP), 0, PARAGON_MF_CAP);
      paragonGained = Math.max(0, p.paragonPoints - prevParagon);
    }
  }

  if (levelsGained > 0) {
    syncProportionalCampHp(saveState, oldMaxHp);
  }
  prepareProgressionSignature(saveState);
  return {
    gained,
    levelsGained,
    level: p.level,
    unspentPoints: p.unspentPoints,
    paragonPoints: p.paragonPoints,
    paragonGained,
    levelDiffMult,
    capped: false
  };
}

function applyDeathExpPenalty(saveState) {
  const p = ensureProgressionState(saveState);
  const diffKey = (saveState && saveState.difficulty) || 'normal';
  const profile = DIFFICULTY_PROFILES[diffKey] || DIFFICULTY_PROFILES.normal;
  const lossPct = Number(profile.deathExpLossPct) || 0;
  if (lossPct <= 0 || p.exp <= 0) {
    return { lostExp: 0, level: p.level, exp: p.exp, lossPct };
  }
  const req = getExpRequiredForLevel(p.level);
  const rawLoss = Math.max(0, Math.round(req * lossPct));
  const actualLoss = Math.min(p.exp, rawLoss);
  p.exp = Math.max(0, p.exp - actualLoss);
  prepareProgressionSignature(saveState);
  return {
    lostExp: actualLoss,
    level: p.level,
    exp: p.exp,
    lossPct
  };
}

function grantRealmAct4ClearBlessing(saveState, realmKey) {
  const p = ensureProgressionState(saveState);
  const rk = DIFFICULTY_PROFILES[realmKey] ? realmKey : ((saveState && saveState.difficulty) || 'normal');
  if (p.realmClearBlessings[rk]) {
    return {
      granted: false,
      alreadyGranted: true,
      realm: rk,
      permanentResistBonus: p.permanentResistBonus,
      message: `【${DIFFICULTY_PROFILES[rk].label}】四幕首通赐福已铭刻`
    };
  }
  p.realmClearBlessings[rk] = true;
  p.permanentResistBonus = clampInt((Number(p.permanentResistBonus) || 0) + 10, 0, 40);
  if (rk === 'normal') {
    p.unlockedRealms.nightmare = true;
  } else if (rk === 'nightmare') {
    p.unlockedRealms.nightmare = true;
    p.unlockedRealms.hell = true;
  } else if (rk === 'hell') {
    p.unlockedRealms.nightmare = true;
    p.unlockedRealms.hell = true;
    p.titleUnlocked = true;
    p.titleName = '山海封圣·守山神羿';
  }
  prepareProgressionSignature(saveState);
  return {
    granted: true,
    alreadyGranted: false,
    realm: rk,
    resistAdded: 10,
    permanentResistBonus: p.permanentResistBonus,
    message: `首破【${DIFFICULTY_PROFILES[rk].label}】第四幕终章！获天道赐福：全元素抗性永久 +10%！`
  };
}

function estimateMaxHpForProgression(saveState) {
  if (!saveState || typeof saveState !== 'object') return 120;
  const p = ensureProgressionState(saveState);
  const dGengu = Math.max(0, (Number(p.attrs.gengu) || BASE_ATTR_VALUE) - BASE_ATTR_VALUE);
  let eqHp = 0;
  const eqMap = saveState.equipped || {};
  for (let i = 0; i < TEN_EQUIP_SLOTS.length; i += 1) {
    const it = eqMap[TEN_EQUIP_SLOTS[i]];
    if (!it) continue;
    if (it.stats) eqHp += Number(it.stats.maxHp || it.stats.hpBonus || it.stats.hp) || 0;
  }
  const buff = saveState.nextRoundBuff || {};
  const baseMax = 120 + (p.level - 1) * 14 + dGengu * 6 + p.permanentHpBonus + (Number(buff.tempMaxHpBonus) || 0) + eqHp;
  const pct = Math.max(0, Math.min(0.5, Number(buff.tempMaxHpPct) || 0));
  return Math.max(1, baseMax + (pct > 0 ? Math.round(baseMax * pct) : 0));
}

function syncProportionalCampHp(saveState, oldMaxHp) {
  if (!saveState || !saveState.campHealth || typeof saveState.campHealth.hp !== 'number') return;
  const newMaxHp = estimateMaxHpForProgression(saveState);
  if (oldMaxHp > 0 && newMaxHp > 0 && oldMaxHp !== newMaxHp) {
    const curHp = Math.max(1, Math.min(oldMaxHp, Math.round(saveState.campHealth.hp)));
    saveState.campHealth.hp = Math.max(1, Math.min(newMaxHp, Math.round((curHp / oldMaxHp) * newMaxHp)));
  }
}

function backfillLegacyUnspentPoints(saveState) {
  const p = ensureProgressionState(saveState);
  const spent =
    (p.attrs.bili - BASE_ATTR_VALUE) +
    (p.attrs.shenfa - BASE_ATTR_VALUE) +
    (p.attrs.gengu - BASE_ATTR_VALUE) +
    (p.attrs.shenshi - BASE_ATTR_VALUE);
  const expectedTotal = (p.level - 1) * POINTS_PER_LEVEL + p.permanentQuestPoints;
  if (spent <= expectedTotal && spent + p.unspentPoints < expectedTotal) {
    const added = expectedTotal - (spent + p.unspentPoints);
    p.unspentPoints = expectedTotal - spent;
    prepareProgressionSignature(saveState);
    return { backfilled: true, addedPoints: added, unspentPoints: p.unspentPoints };
  }
  return { backfilled: false, addedPoints: 0, unspentPoints: p.unspentPoints };
}

function aggregateEffectiveAttributesBySource(saveState, options) {
  const opts = options || {};
  const p = ensureProgressionState(saveState);
  const seenSources = new Set();
  const totals = {
    bili: p.attrs.bili,
    shenfa: p.attrs.shenfa,
    gengu: p.attrs.gengu,
    shenshi: p.attrs.shenshi
  };
  seenSources.add('base:progression');
  const eqMap = (saveState && saveState.equipped) || {};
  const excludeUid = opts.excludeItem ? String(opts.excludeItem.uid || opts.excludeItem.instanceId || '') : '';

  if (saveState && saveState.charms) {
    const activeCharms = (saveState.charms.smallEquipped || []).slice(0, 8)
      .concat((saveState.charms.largeEquipped || []).slice(0, 2));
    for (let ci = 0; ci < activeCharms.length; ci += 1) {
      const ch = activeCharms[ci];
      if (!ch) continue;
      const srcId = `charm:${ch.charmId || ci}`;
      if (seenSources.has(srcId)) continue;
      seenSources.add(srcId);
      totals.bili += Math.floor(Number(ch.biliBonus) || 0);
      totals.shenfa += Math.floor(Number(ch.shenfaBonus) || 0);
      totals.gengu += Math.floor(Number(ch.genguBonus) || 0);
      totals.shenshi += Math.floor(Number(ch.shenshiBonus || ch.lingshiBonus) || 0);
    }
  }

  for (let pass = 0; pass < TEN_EQUIP_SLOTS.length; pass += 1) {
    let progressed = false;
    for (let i = 0; i < TEN_EQUIP_SLOTS.length; i += 1) {
      const sl = TEN_EQUIP_SLOTS[i];
      if ((opts.excludeSlot && opts.excludeSlot === sl) || (Array.isArray(opts.excludeSlots) && opts.excludeSlots.includes(sl))) continue;
      const eq = eqMap[sl];
      if (!eq || typeof eq !== 'object') continue;
      const eqUid = String(eq.uid || eq.instanceId || sl);
      if (excludeUid && eqUid === excludeUid) continue;
      const srcId = `equip:${eqUid}`;
      if (seenSources.has(srcId)) continue;
      const eqReqLv = Number(eq.reqLevel || eq.minLevel || (eq.requirements && eq.requirements.level) || 0);
      if (eqReqLv > 0 && p.level < clampInt(eqReqLv, 1, MAX_LEVEL)) continue;
      const reqObj = eq.requirements || null;
      if (reqObj && typeof reqObj === 'object') {
        let metNow = true;
        for (let ak = 0; ak < ATTR_KEYS.length; ak += 1) {
          const k = ATTR_KEYS[ak];
          const reqVal = k === 'shenshi'
            ? (Number(reqObj.shenshi || reqObj.lingshi) || 0)
            : (Number(reqObj[k]) || 0);
          if (reqVal > totals[k]) {
            metNow = false;
            break;
          }
        }
        if (!metNow) continue;
      }
      seenSources.add(srcId);
      const st = eq.stats || {};
      const allAdd = Math.floor(Number(st.allAttrs) || 0);
      totals.bili += Math.floor(Number(st.biliBonus) || 0) + allAdd;
      totals.shenfa += Math.floor(Number(st.shenfaBonus) || 0) + allAdd;
      totals.gengu += Math.floor(Number(st.genguBonus) || 0) + allAdd;
      totals.shenshi += Math.floor(Number(st.shenshiBonus || st.lingshiBonus) || 0) + allAdd;
      progressed = true;
    }
    if (!progressed) break;
  }
  return { effectiveAttrs: totals, sourceIds: Array.from(seenSources) };
}

function allocateAttribute(saveState, rawAttrKey, amount) {
  const attrKey = normalizeAttrKey(rawAttrKey);
  if (!ATTR_KEYS.includes(attrKey)) {
    return { ok: false, message: '无效潜能属性' };
  }
  const oldMaxHp = estimateMaxHpForProgression(saveState);
  const p = ensureProgressionState(saveState);
  const reqAmt = Math.max(1, Math.floor(Number(amount) || 1));
  if (p.unspentPoints <= 0) {
    return { ok: false, message: '暂无可分配自由属性点' };
  }
  const actualAmt = Math.min(reqAmt, p.unspentPoints);
  p.attrs[attrKey] += actualAmt;
  p.unspentPoints -= actualAmt;
  syncProportionalCampHp(saveState, oldMaxHp);
  prepareProgressionSignature(saveState);
  return {
    ok: true,
    attrKey,
    added: actualAmt,
    newValue: p.attrs[attrKey],
    unspentPoints: p.unspentPoints,
    message: `${ATTR_LABELS[attrKey]}提升至 ${p.attrs[attrKey]}（剩余属性点 ${p.unspentPoints}）`
  };
}

function checkItemRequirements(saveState, item, options) {
  if (!item || typeof item !== 'object') {
    return { met: true, canEquip: true, missing: [], effectiveAttrs: null, message: '' };
  }
  const p = ensureProgressionState(saveState);
  const agg = aggregateEffectiveAttributesBySource(saveState, Object.assign({ excludeItem: item }, options || {}));
  const effAttrs = agg.effectiveAttrs;
  const missing = [];
  const rawReqLv = Number(item.reqLevel || item.minLevel || (item.requirements && item.requirements.level) || 0);
  const reqLevel = rawReqLv > 0 ? clampInt(rawReqLv, 1, MAX_LEVEL) : 0;
  if (reqLevel > 0 && p.level < reqLevel) {
    missing.push({
      key: 'level',
      label: '等级',
      required: reqLevel,
      current: p.level
    });
  }
  if (item.requirements && typeof item.requirements === 'object') {
    for (let i = 0; i < ATTR_KEYS.length; i += 1) {
      const k = ATTR_KEYS[i];
      const rawNeed = k === 'shenshi'
        ? (item.requirements.shenshi || item.requirements.lingshi || 0)
        : (item.requirements[k] || 0);
      const need = Math.floor(Number(rawNeed) || 0);
      if (need > 0 && effAttrs[k] < need) {
        missing.push({
          key: k,
          label: ATTR_LABELS[k],
          required: need,
          current: effAttrs[k]
        });
      }
    }
  }
  if (missing.length === 0) {
    return { met: true, canEquip: true, missing: [], effectiveAttrs: effAttrs, reqLevel, message: '' };
  }
  const parts = missing.map((m) => `${m.label}需${m.required}（现${m.current}）`);
  return {
    met: false,
    canEquip: false,
    missing,
    effectiveAttrs: effAttrs,
    reqLevel,
    shortReason: `${missing.map((m) => m.label).join('/')}不足，灵效暂封`,
    message: `${parts.join('、')}，暂无法激发【${item.name || '此器械'}】灵效`
  };
}

function canEquip(saveState, item, options) {
  return checkItemRequirements(saveState, item, options);
}

function respecAttributes(saveState, options) {
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, message: '存档异常' };
  }
  const opts = options || {};
  const oldMaxHp = estimateMaxHpForProgression(saveState);
  const p = ensureProgressionState(saveState);
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  const totalRefunded =
    (p.attrs.bili - BASE_ATTR_VALUE) +
    (p.attrs.shenfa - BASE_ATTR_VALUE) +
    (p.attrs.gengu - BASE_ATTR_VALUE) +
    (p.attrs.shenshi - BASE_ATTR_VALUE);
  if (totalRefunded <= 0) {
    return { ok: false, message: '四维属性皆为初始状态，无需洗髓重置' };
  }

  const useFreePrivilege = !opts.forceUsePill && p.freeRespecRemaining > 0;
  const pills = Math.floor(Number(saveState.materials.item_xisui_pill) || 0);
  const usePill = !useFreePrivilege && (opts.forceUsePill || pills >= 1);
  const usePre30Free = !useFreePrivilege && !usePill && !opts.forceUsePill && p.level < 30;
  const goldCost = p.level * 120;
  const canPayGold = !useFreePrivilege && !usePill && !usePre30Free && !opts.forceUsePill && (Number(saveState.gold) || 0) >= goldCost;

  if (!useFreePrivilege && !usePill && !usePre30Free && !canPayGold) {
    return { ok: false, message: `需【洗髓易筋丹】一枚或铜钱 ${goldCost} 方可洗髓退点` };
  }

  let spentGold = 0;
  if (useFreePrivilege) {
    p.freeRespecRemaining = Math.max(0, p.freeRespecRemaining - 1);
  } else if (usePill) {
    saveState.materials.item_xisui_pill = pills - 1;
    if (saveState.materials.item_xisui_pill <= 0) {
      delete saveState.materials.item_xisui_pill;
    }
  } else if (canPayGold) {
    spentGold = goldCost;
    saveState.gold = Math.max(0, Math.floor(Number(saveState.gold) || 0) - goldCost);
  }

  p.attrs.bili = BASE_ATTR_VALUE;
  p.attrs.shenfa = BASE_ATTR_VALUE;
  p.attrs.gengu = BASE_ATTR_VALUE;
  p.attrs.shenshi = BASE_ATTR_VALUE;
  p.unspentPoints = (p.level - 1) * POINTS_PER_LEVEL + p.permanentQuestPoints;
  syncProportionalCampHp(saveState, oldMaxHp);
  prepareProgressionSignature(saveState);

  const temporarilySealedSlots = [];
  for (let i = 0; i < TEN_EQUIP_SLOTS.length; i += 1) {
    const slot = TEN_EQUIP_SLOTS[i];
    const eq = saveState.equipped && saveState.equipped[slot];
    if (eq) {
      const chk = checkItemRequirements(saveState, eq, { excludeSlot: slot });
      if (!chk.met) {
        temporarilySealedSlots.push({
          slot,
          name: eq.name,
          reason: chk.shortReason
        });
      }
    }
  }

  const sealTip = temporarilySealedSlots.length > 0
    ? `；${temporarilySealedSlots.length}件器械因属性不足暂封灵效，补足属性即复原`
    : '';
  const usedFreeRespec = Boolean(useFreePrivilege || usePre30Free);
  const lead = useFreePrivilege
    ? '白芷免费洗髓告成！'
    : (usePre30Free ? '新秀免费洗髓告成！' : (usePill ? '服食洗髓易筋丹！' : `消耗铜钱 ${spentGold} 洗髓告成！`));
  return {
    ok: true,
    usedFreeRespec,
    spentGold,
    freeRespecRemaining: p.freeRespecRemaining,
    refundedPoints: totalRefunded,
    unspentPoints: p.unspentPoints,
    temporarilySealedSlots,
    message: `${lead}已无损归还 ${totalRefunded} 点属性（待分配 ${p.unspentPoints} 点）${sealTip}`
  };
}

function computeDerivedFromProgression(saveState, bonusContext) {
  const p = ensureProgressionState(saveState);
  const ctx = bonusContext || {};
  const diffKey = (saveState && saveState.difficulty) || 'normal';
  const profile = DIFFICULTY_PROFILES[diffKey] || DIFFICULTY_PROFILES.normal;

  const effBili = p.attrs.bili + Math.max(0, Math.floor(Number(ctx.equipBiliBonus) || 0));
  const effShenfa = p.attrs.shenfa + Math.max(0, Math.floor(Number(ctx.charmShenfaBonus) || 0)) + Math.max(0, Math.floor(Number(ctx.equipShenfaBonus) || 0));
  const effGengu = p.attrs.gengu + Math.max(0, Math.floor(Number(ctx.equipGenguBonus) || 0));
  const effShenshi = p.attrs.shenshi + Math.max(0, Math.floor(Number(ctx.equipShenshiBonus) || 0));

  const dBili = Math.max(0, effBili - BASE_ATTR_VALUE);
  const dShenfa = Math.max(0, effShenfa - BASE_ATTR_VALUE);
  const dGengu = Math.max(0, effGengu - BASE_ATTR_VALUE);
  const dShenshi = Math.max(0, effShenshi - BASE_ATTR_VALUE);

  const biliAtkBonus = Math.round(dBili * 1.8 * 10) / 10;
  const staggerBreak = Math.floor(effBili / 15);
  const shenfaDrawBonus = Math.min(0.60, Math.round(dShenfa * 0.0045 * 10000) / 10000);
  const shenfaWeakspotBonus = Math.min(0.28, Math.round(dShenfa * 0.0035 * 10000) / 10000);
  const shenfaCritBonus = Math.round(dShenfa * 0.0025 * 10000) / 10000;
  const genguMaxHpBonus = dGengu * 6;
  const staggerResist = Math.min(0.45, Math.round(dGengu * 0.004 * 1000) / 1000);
  const naturalResist = Math.floor(effGengu / 5);
  const shenshiQiBonus = dShenshi * 4;
  const elemDmgBonus = Math.round(dShenshi * 0.012 * 10000) / 10000;
  const shenshiMfBonus = Math.floor(dShenshi / 4);
  const paragonMfBonus = p.paragonPoints;

  const equipResist = Math.floor(Number(ctx.equipResist) || 0);
  const equipPhysReduction = Math.floor(Number(ctx.equipPhysReduction) || 0);
  const charmResist = Math.floor(Number(ctx.charmResist) || 0);
  const buffResist = Math.floor(Number(ctx.buffResist) || 0);
  const buffPhysReduction = Math.floor(Number(ctx.buffPhysReduction) || 0);
  const tempMaxHpBonus = Math.max(0, Math.floor(Number(ctx.tempMaxHpBonus) || 0));
  const tempMaxHpPct = Math.max(0, Math.min(0.5, Number(ctx.tempMaxHpPct) || 0));

  const rawPhysReduction = Math.floor(dGengu * 0.45) + equipPhysReduction + buffPhysReduction;
  const physReductionPct = clampInt(rawPhysReduction, 0, DEFENSE_HARD_CAP);

  const customRealmPenalty = saveState && typeof saveState.activeRealmPenaltyPct === 'number'
    ? Math.max(0, Math.round(saveState.activeRealmPenaltyPct))
    : 0;
  const realmPenaltyPct = Math.max(Math.abs(profile.resistPenalty || 0), customRealmPenalty);
  const effResistPenalty = realmPenaltyPct > 0 ? -realmPenaltyPct : 0;

  const specificRes = ctx.specificResists || {};
  const maxResBonuses = ctx.maxResistBonuses || {};
  const maxAllAdd = Math.max(0, Math.floor(Number(maxResBonuses.maxAllResist) || 0));

  const fourResists = {};
  let sumEffective4 = 0;
  for (let ri = 0; ri < FOUR_RESIST_META.length; ri += 1) {
    const rm = FOUR_RESIST_META[ri];
    const specAdd = Math.floor(Number(specificRes[rm.statKey]) || 0);
    const maxAdd = maxAllAdd + Math.max(0, Math.floor(Number(maxResBonuses[rm.maxStatKey]) || 0));
    const capForElem = clampInt(DEFAULT_RESIST_CAP + maxAdd, DEFAULT_RESIST_CAP, MAX_RESIST_HARD_CAP);
    const gross = naturalResist + equipResist + specAdd + charmResist + p.permanentResistBonus + buffResist;
    const rawNet = gross - realmPenaltyPct;
    const effective = clampInt(rawNet, FIVE_RESIST_FLOOR, capForElem);
    sumEffective4 += effective;
    fourResists[rm.key] = {
      key: rm.key,
      label: rm.label,
      shortLabel: rm.shortLabel,
      gross,
      realmPenalty: realmPenaltyPct,
      rawNet,
      effective,
      maxCap: capForElem,
      capped: effective >= capForElem,
      negative: effective < 0,
      formulaText: `原始抗性 ${gross}% − 天劫扣减 ${realmPenaltyPct}% = 净抗性 ${effective}%（上限 ${capForElem}%）`
    };
  }

  const avgNetResist = Math.round(sumEffective4 / FOUR_RESIST_META.length);
  const rawElemResist = naturalResist + equipResist + charmResist + p.permanentResistBonus + buffResist + effResistPenalty;
  const elemResistPct = clampInt(avgNetResist, 0, MAX_RESIST_HARD_CAP);
  const netResist = clampInt(rawElemResist, FIVE_RESIST_FLOOR, DEFAULT_RESIST_CAP);

  const physDamageMult = Math.round(Math.max(0.50, 1 - physReductionPct / 100) * 1000) / 1000;
  const resistDamageMult = Math.round(Math.max(0.05, 1 - avgNetResist / 100) * 1000) / 1000;
  const chillSlowAmplifier = Math.round(Math.max(0.55, 1 - avgNetResist / 150) * 1000) / 1000;

  const levelHpBonus = (p.level - 1) * 14;
  const baseMaxHp = 120 + levelHpBonus + genguMaxHpBonus + p.permanentHpBonus + tempMaxHpBonus;
  const tempMaxHpPctBonus = tempMaxHpPct > 0 ? Math.round(baseMaxHp * tempMaxHpPct) : 0;
  const maxHp = baseMaxHp + tempMaxHpPctBonus;

  return {
    level: p.level,
    exp: p.exp,
    expRequired: getExpRequiredForLevel(p.level),
    paragonExp: p.paragonExp,
    paragonPoints: p.paragonPoints,
    unspentPoints: p.unspentPoints,
    attrs: {
      bili: effBili,
      shenfa: effShenfa,
      gengu: effGengu,
      shenshi: effShenshi
    },
    baseAttrs: Object.assign({}, p.attrs),
    biliAtkBonus,
    staggerBreak,
    shenfaDrawBonus,
    shenfaWeakspotBonus,
    shenfaCritBonus,
    genguMaxHpBonus,
    levelHpBonus,
    maxHp,
    staggerResist,
    naturalResist,
    physReductionPct,
    elemResistPct,
    physDamageMult,
    resistPenalty: effResistPenalty,
    realmPenaltyPct,
    leechEfficiency: profile.leechEfficiency,
    chillDurationMult: profile.chillDurationMult,
    deathExpLossPct: profile.deathExpLossPct,
    fourResists,
    fiveResists: fourResists,
    netResist,
    avgNetResist,
    resistDamageMult,
    chillSlowAmplifier,
    shenshiQiBonus,
    elemDmgBonus,
    shenshiMfBonus,
    paragonMfBonus,
    permanentMfBonus: p.permanentMfBonus,
    permanentHpBonus: p.permanentHpBonus,
    permanentResistBonus: p.permanentResistBonus,
    realmClearBlessings: Object.assign({}, p.realmClearBlessings),
    titleUnlocked: p.titleUnlocked,
    titleName: p.titleName,
    difficultyProfile: profile
  };
}

function rollEliteAffixes(difficulty, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const profile = DIFFICULTY_PROFILES[difficulty] || DIFFICULTY_PROFILES.normal;
  const count = profile.eliteAffixCount || 0;
  if (count <= 0) return [];
  const pool = ELITE_AFFIX_POOL.slice();
  const picked = [];
  for (let i = 0; i < count && pool.length > 0; i += 1) {
    const idx = Math.floor(rand() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

module.exports = {
  BASE_ATTR_VALUE,
  MAX_LEVEL,
  LEGACY_MAX_LEVEL,
  DEFENSE_HARD_CAP,
  DEFAULT_RESIST_CAP,
  MAX_RESIST_HARD_CAP,
  V1_ACTIVE_REALMS,
  POINTS_PER_LEVEL,
  MAX_QUEST_PERM_POINTS,
  MAX_TOTAL_ALLOCATABLE,
  PARAGON_EXP_STEP,
  PARAGON_MF_CAP,
  ATTR_KEYS,
  ATTR_LABELS,
  EXP_TO_NEXT_TABLE,
  DIFFICULTY_PROFILES,
  ELITE_AFFIX_POOL,
  getExpRequiredForLevel,
  getCumulativeExpForLevel,
  computeCrossLevelExpMultiplier,
  createDefaultProgressionState,
  ensureProgressionState,
  buildCanonicalProgressionPayload,
  computeProgressionIntegritySig,
  computeLegacyProgressionIntegritySig,
  isMatchingAnyLegacySig,
  prepareProgressionSignature,
  downgradeLegacyProgressionIfNeeded,
  validatePotentialInvariant,
  isDifficultyVisibleInV1,
  isDifficultyUnlocked,
  getLevelCapForSave,
  getDifficultyUnlockHint,
  trySwitchDifficulty,
  grantExp,
  applyDeathExpPenalty,
  grantRealmAct4ClearBlessing,
  FIVE_RESIST_CAP,
  FIVE_RESIST_FLOOR,
  FOUR_RESIST_META,
  FIVE_RESIST_META,
  TEN_EQUIP_SLOTS,
  estimateMaxHpForProgression,
  syncProportionalCampHp,
  backfillLegacyUnspentPoints,
  aggregateEffectiveAttributesBySource,
  canEquip,
  allocateAttribute,
  checkItemRequirements,
  respecAttributes,
  computeDerivedFromProgression,
  rollEliteAffixes
};
