/**
 * 《山海猎魂录》v2.0 暗黑式「1-60重三周目 × 四维自由加点 × 抗性惩罚 × 穿装门槛」核心引擎
 * 纯 CommonJS / 零浏览器关键字 / 潜能守恒防篡改不变量
 */

const BASE_ATTR_VALUE = 15;
const MAX_LEVEL = 30;
const LEGACY_MAX_LEVEL = 60;
const POINTS_PER_LEVEL = 5;
const MAX_QUEST_PERM_POINTS = 15;
const MAX_TOTAL_ALLOCATABLE = (MAX_LEVEL - 1) * POINTS_PER_LEVEL + MAX_QUEST_PERM_POINTS; // 160
const PARAGON_EXP_STEP = 10000;
const PARAGON_MF_CAP = 30;
const DEFENSE_HARD_CAP = 60;
const FIVE_RESIST_CAP = 75;
const FIVE_RESIST_FLOOR = -100;
const V1_ACTIVE_REALMS = Object.freeze(['normal', 'nightmare']);
const TEN_EQUIP_SLOTS = Object.freeze([
  'mainHand', 'offHand', 'helm', 'amulet', 'armor', 'belt', 'ringLeft', 'ringRight', 'legs', 'boots'
]);
const FIVE_RESIST_META = Object.freeze([
  { key: 'fire', statKey: 'fireResist', label: '烈焰抗性', shortLabel: '烈焰' },
  { key: 'ice', statKey: 'iceResist', label: '寒霜抗性', shortLabel: '寒霜' },
  { key: 'lightning', statKey: 'lightningResist', label: '雷殛抗性', shortLabel: '雷殛' },
  { key: 'poison', statKey: 'poisonResist', label: '毒瘴抗性', shortLabel: '毒瘴' },
  { key: 'sha', statKey: 'shaResist', label: '煞气抗性', shortLabel: '煞气' }
]);

const ATTR_KEYS = ['bili', 'shenfa', 'gengu', 'shenshi'];
const ATTR_LABELS = Object.freeze({
  bili: '臂力',
  shenfa: '身法',
  gengu: '根骨',
  shenshi: '神识'
});

const DIFFICULTY_PROFILES = Object.freeze({
  normal: {
    key: 'normal',
    label: '凡尘境',
    levelMin: 1,
    levelMax: 15,
    resistPenalty: 0,
    expMult: 1.0,
    rareDropBonus: 0,
    eliteAffixCount: 0,
    torsoPhysImmune: false,
    hiddenInV1: false,
    desc: '一至十五级 · 初入山海'
  },
  nightmare: {
    key: 'nightmare',
    label: '凶兽境',
    levelMin: 16,
    levelMax: 30,
    resistPenalty: -25,
    expMult: 1.8,
    rareDropBonus: 0.25,
    eliteAffixCount: 1,
    torsoPhysImmune: false,
    hiddenInV1: false,
    desc: '十六至三十级 · 凶兽试炼'
  },
  hell: {
    key: 'hell',
    label: '荒神境',
    levelMin: 31,
    levelMax: 60,
    resistPenalty: -50,
    expMult: 3.0,
    rareDropBonus: 0.50,
    eliteAffixCount: 2,
    torsoPhysImmune: false,
    hiddenInV1: true,
    desc: '三十一至六十级 · 暂封未启'
  }
});

const ELITE_AFFIX_POOL = Object.freeze([
  { id: 'swift_wind', label: '疾风', speedMult: 1.30, desc: '移速提升三成' },
  { id: 'stone_skin', label: '石肤', physDmgMult: 0.65, desc: '常规物理减伤三成五' },
  { id: 'soul_shock', label: '震魂', counterTimeAddSec: 2.0, desc: '反击额外扣时二秒' }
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

function getExpRequiredForLevel(level) {
  const L = clampInt(level, 1, MAX_LEVEL);
  if (L >= MAX_LEVEL) {
    return PARAGON_EXP_STEP;
  }
  if (L <= 15) {
    return Math.round(60 + 28 * (L - 1) + 5 * Math.pow(L - 1, 1.55));
  }
  return Math.round(780 + 95 * (L - 15) + 14 * Math.pow(L - 15, 1.72));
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
  p.permanentHpBonus = clampInt(p.permanentHpBonus || 0, 0, 100);
  p.permanentResistBonus = clampInt(p.permanentResistBonus || 0, 0, 40);
  p.permanentMfBonus = clampInt(p.permanentMfBonus || 0, 0, 60);
  p.coatingChargeBonusPct = Math.max(0, Math.min(1.0, Number(p.coatingChargeBonusPct) || 0));
  p.bagCapBonus = clampInt(p.bagCapBonus || 0, 0, 40);
  p.charmStashCapBonus = clampInt(p.charmStashCapBonus || 0, 0, 30);
  p.freeRespecRemaining = clampInt(p.freeRespecRemaining || 0, 0, 3);

  if (!p.attrs || typeof p.attrs !== 'object') {
    p.attrs = Object.assign({}, def.attrs);
  }
  for (let i = 0; i < ATTR_KEYS.length; i += 1) {
    const k = ATTR_KEYS[i];
    p.attrs[k] = Math.max(BASE_ATTR_VALUE, Math.floor(Number(p.attrs[k]) || BASE_ATTR_VALUE));
  }
  p.unspentPoints = Math.max(0, Math.floor(Number(p.unspentPoints) || 0));
  if (!p.unlockedRealms || typeof p.unlockedRealms !== 'object') {
    p.unlockedRealms = { normal: true, nightmare: false, hell: false };
  }
  p.unlockedRealms.normal = true;
  p.unlockedRealms.nightmare = Boolean(p.unlockedRealms.nightmare);
  p.unlockedRealms.hell = Boolean(p.unlockedRealms.hell);
  p.titleUnlocked = Boolean(p.titleUnlocked);
  p.titleName = p.titleUnlocked ? String(p.titleName || '山海封圣·守山神羿') : '';
  return p;
}

function buildCanonicalProgressionPayload(prog, maxLevelCap) {
  if (!prog || typeof prog !== 'object') return '';
  const a = prog.attrs || {};
  const ur = prog.unlockedRealms || {};
  const cap = Number.isFinite(Number(maxLevelCap)) && Number(maxLevelCap) >= MAX_LEVEL
    ? Math.floor(Number(maxLevelCap))
    : MAX_LEVEL;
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

function computeProgressionIntegritySig(prog) {
  return computeSig16(buildCanonicalProgressionPayload(prog, MAX_LEVEL));
}

function computeLegacyProgressionIntegritySig(prog) {
  return computeSig16(buildCanonicalProgressionPayload(prog, LEGACY_MAX_LEVEL));
}

function prepareProgressionSignature(saveState) {
  const p = ensureProgressionState(saveState);
  p.integritySig = computeProgressionIntegritySig(p);
  return p.integritySig;
}

/**
 * 旧版（1-60 级）存档降级迁移至 V1.0（MAX_LEVEL = 30）：
 * 仅对满足旧版潜能守恒且（若有签名）旧版签名一致的 >30 级存档平滑钳制至 30 级并重算潜能点，
 * 绝不误触发清档或防作弊回滚，同时仍严格拦截外部篡改。
 */
function downgradeLegacyProgressionIfNeeded(saveState, rawProgression) {
  if (!saveState || typeof saveState !== 'object' || !rawProgression || typeof rawProgression !== 'object') {
    return { migrated: false, clampedFromLevel: 0, refundedAll: false };
  }
  const rawLevel = Math.floor(Number(rawProgression.level) || 1);
  if (rawLevel <= MAX_LEVEL || rawLevel > LEGACY_MAX_LEVEL) {
    return { migrated: false, clampedFromLevel: 0, refundedAll: false };
  }

  const rawAttrs = (rawProgression.attrs && typeof rawProgression.attrs === 'object') ? rawProgression.attrs : {};
  const aBili = Math.floor(Number(rawAttrs.bili));
  const aShenfa = Math.floor(Number(rawAttrs.shenfa));
  const aGengu = Math.floor(Number(rawAttrs.gengu));
  const aShenshi = Math.floor(Number(rawAttrs.shenshi));
  const attrsValid = [aBili, aShenfa, aGengu, aShenshi].every((v) => Number.isFinite(v) && v >= BASE_ATTR_VALUE);
  const rawUnspent = Math.floor(Number(rawProgression.unspentPoints));
  const rawPerm = clampInt(rawProgression.permanentQuestPoints || 0, 0, MAX_QUEST_PERM_POINTS);
  if (!attrsValid || !Number.isFinite(rawUnspent) || rawUnspent < 0) {
    return { migrated: false, clampedFromLevel: 0, refundedAll: false };
  }

  const rawSpent =
    (aBili - BASE_ATTR_VALUE) +
    (aShenfa - BASE_ATTR_VALUE) +
    (aGengu - BASE_ATTR_VALUE) +
    (aShenshi - BASE_ATTR_VALUE);
  const legacyExpectedTotal = (rawLevel - 1) * POINTS_PER_LEVEL + rawPerm;
  if (rawSpent + rawUnspent !== legacyExpectedTotal) {
    return { migrated: false, clampedFromLevel: 0, refundedAll: false };
  }

  // 若旧档携带签名，必须与旧版 60 级口径签名一致，防伪造高阶存档绕过校验
  if (rawProgression.integritySig) {
    const expectedLegacySig = computeLegacyProgressionIntegritySig(rawProgression);
    if (rawProgression.integritySig !== expectedLegacySig) {
      return { migrated: false, clampedFromLevel: 0, refundedAll: false };
    }
  }

  const p = ensureProgressionState(saveState);
  p.level = MAX_LEVEL;
  p.exp = 0;
  p.permanentQuestPoints = rawPerm;
  const v1ExpectedTotal = (MAX_LEVEL - 1) * POINTS_PER_LEVEL + rawPerm;
  let refundedAll = false;
  if (rawSpent <= v1ExpectedTotal) {
    p.attrs.bili = aBili;
    p.attrs.shenfa = aShenfa;
    p.attrs.gengu = aGengu;
    p.attrs.shenshi = aShenshi;
    p.unspentPoints = v1ExpectedTotal - rawSpent;
  } else {
    p.attrs.bili = BASE_ATTR_VALUE;
    p.attrs.shenfa = BASE_ATTR_VALUE;
    p.attrs.gengu = BASE_ATTR_VALUE;
    p.attrs.shenshi = BASE_ATTR_VALUE;
    p.unspentPoints = v1ExpectedTotal;
    refundedAll = true;
  }
  p.unlockedRealms.nightmare = true;
  if (saveState.difficulty === 'hell') {
    saveState.difficulty = 'nightmare';
  }
  prepareProgressionSignature(saveState);
  return { migrated: true, clampedFromLevel: rawLevel, refundedAll };
}

/**
 * 潜能点守恒不变量校验：
 * (bili-15) + (shenfa-15) + (gengu-15) + (shenshi-15) + unspentPoints === (level - 1) * 5 + permanentQuestPoints
 * 且总和 <= 160（29 * 5 + 15）
 */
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
  const completedQuests = (saveState && saveState.quests && Array.isArray(saveState.quests.completedIds))
    ? saveState.quests.completedIds
    : [];

  if (diffKey === 'nightmare') {
    if (p.unlockedRealms.nightmare) return true;
    return p.level >= 15 && (
      completedQuests.includes('act3_q3') ||
      defeated.includes('flame_yeti_king') ||
      defeated.includes('iron_bear_king')
    );
  }
  if (diffKey === 'hell') {
    // 首发版本前端封存荒神境入口，仅底层保留兼容标识
    return false;
  }
  return false;
}

function getLevelCapForSave(saveState) {
  if (isDifficultyUnlocked(saveState, 'nightmare')) return MAX_LEVEL;
  return 15;
}

function getDifficultyUnlockHint(diffKey) {
  if (diffKey === 'nightmare') {
    return '需达到修行十五级并击败镇关首领方可踏入凶兽境';
  }
  if (diffKey === 'hell') {
    return '荒神境暂未开放，敬请期待后续山海大章';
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
  const mult = opts.raw ? 1.0 : profile.expMult;
  const gained = Math.max(0, Math.round((Number(rawExp) || 0) * mult));
  if (gained <= 0) {
    return { gained: 0, levelsGained: 0, level: p.level, paragonGained: 0, capped: false };
  }

  const levelCap = opts.ignoreCap ? MAX_LEVEL : getLevelCapForSave(saveState);
  let levelsGained = 0;
  let paragonGained = 0;
  let capped = false;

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
    if (p.level >= levelCap && levelCap < MAX_LEVEL) {
      const capReq = getExpRequiredForLevel(p.level);
      if (p.exp >= capReq) {
        p.exp = capReq - 1;
        capped = true;
      }
    } else if (p.level >= MAX_LEVEL && p.exp > 0) {
      const prevParagon = p.paragonPoints;
      p.paragonExp += p.exp;
      p.exp = 0;
      p.paragonPoints = clampInt(Math.floor(p.paragonExp / PARAGON_EXP_STEP), 0, PARAGON_MF_CAP);
      paragonGained = Math.max(0, p.paragonPoints - prevParagon);
    }
  }

  prepareProgressionSignature(saveState);
  return {
    gained,
    levelsGained,
    level: p.level,
    unspentPoints: p.unspentPoints,
    paragonPoints: p.paragonPoints,
    paragonGained,
    capped
  };
}

function estimateMaxHpForProgression(saveState) {
  if (!saveState || typeof saveState !== 'object') return 120;
  const p = ensureProgressionState(saveState);
  const dGengu = Math.max(0, (Number(p.attrs.gengu) || BASE_ATTR_VALUE) - BASE_ATTR_VALUE);
  let eqHp = 0;
  const eqMap = saveState.equipped || {};
  const isNormal = saveState.difficulty === 'normal';
  for (let i = 0; i < TEN_EQUIP_SLOTS.length; i += 1) {
    const it = eqMap[TEN_EQUIP_SLOTS[i]];
    if (!it || (isNormal && it.rarity !== 'white' && it.rarity !== 'common')) continue;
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
  const isNormal = Boolean(saveState && saveState.difficulty === 'normal');
  const eqMap = (saveState && saveState.equipped) || {};
  const excludeUid = opts.excludeItem ? String(opts.excludeItem.uid || opts.excludeItem.instanceId || '') : '';

  if (!isNormal && saveState && saveState.charms) {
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
      totals.shenshi += Math.floor(Number(ch.shenshiBonus) || 0);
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
      if (isNormal && eq.rarity !== 'white' && eq.rarity !== 'common') continue;
      const srcId = `equip:${eqUid}`;
      if (seenSources.has(srcId)) continue;
      const eqReqLv = Number(eq.reqLevel || eq.minLevel || (eq.requirements && eq.requirements.level) || 0);
      if (eqReqLv > 0 && p.level < Math.min(28, Math.floor(eqReqLv))) continue;
      const reqObj = eq.requirements || null;
      if (reqObj && typeof reqObj === 'object') {
        let metNow = true;
        for (let ak = 0; ak < ATTR_KEYS.length; ak += 1) {
          const k = ATTR_KEYS[ak];
          if ((Number(reqObj[k]) || 0) > totals[k]) {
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
      totals.shenshi += Math.floor(Number(st.shenshiBonus) || 0) + allAdd;
      progressed = true;
    }
    if (!progressed) break;
  }
  return { effectiveAttrs: totals, sourceIds: Array.from(seenSources) };
}

function allocateAttribute(saveState, attrKey, amount) {
  if (!ATTR_KEYS.includes(attrKey)) {
    return { ok: false, message: '无效潜能属性' };
  }
  const oldMaxHp = estimateMaxHpForProgression(saveState);
  const p = ensureProgressionState(saveState);
  const reqAmt = Math.max(1, Math.floor(Number(amount) || 1));
  if (p.unspentPoints <= 0) {
    return { ok: false, message: '暂无可分配自由潜能点' };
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
    message: `${ATTR_LABELS[attrKey]}提升至 ${p.attrs[attrKey]}（剩余潜能 ${p.unspentPoints}）`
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
  const reqLevel = rawReqLv > 0 ? Math.min(28, Math.floor(rawReqLv)) : 0;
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
      const need = Math.floor(Number(item.requirements[k]) || 0);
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
    shortReason: `${missing.map((m) => m.label).join('/')}不足，古宝灵效暂封`,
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
    return { ok: false, message: '四维潜能皆为初始状态，无需洗髓重置' };
  }

  const useFreeRespec = !opts.forceUsePill && p.freeRespecRemaining > 0;
  const pills = Math.floor(Number(saveState.materials.item_xisui_pill) || 0);
  if (!useFreeRespec && pills < 1) {
    return { ok: false, message: '行囊中暂无【洗髓易筋丹】，可赴白芷丹炉炼制' };
  }

  if (useFreeRespec) {
    p.freeRespecRemaining = Math.max(0, p.freeRespecRemaining - 1);
  } else {
    saveState.materials.item_xisui_pill = pills - 1;
    if (saveState.materials.item_xisui_pill <= 0) {
      delete saveState.materials.item_xisui_pill;
    }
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
    ? `；${temporarilySealedSlots.length}件器械因属性不足暂封灵效，补足潜能即复原`
    : '';
  const lead = useFreeRespec ? '白芷免费洗髓告成！' : '服食洗髓易筋丹！';
  return {
    ok: true,
    usedFreeRespec: useFreeRespec,
    freeRespecRemaining: p.freeRespecRemaining,
    refundedPoints: totalRefunded,
    unspentPoints: p.unspentPoints,
    temporarilySealedSlots,
    message: `${lead}已无损归还 ${totalRefunded} 点潜能（待分配 ${p.unspentPoints} 点）${sealTip}`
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

  const customShaPressure = saveState && typeof saveState.activeShaPressurePct === 'number'
    ? Math.max(0, Math.round(saveState.activeShaPressurePct))
    : 0;
  const shaPressurePct = Math.max(Math.abs(profile.resistPenalty || 0), customShaPressure);
  const effResistPenalty = shaPressurePct > 0 ? -shaPressurePct : 0;

  const rawElemResist = naturalResist + equipResist + charmResist + p.permanentResistBonus + buffResist + effResistPenalty;
  const elemResistPct = clampInt(rawElemResist, 0, DEFENSE_HARD_CAP);
  const netResist = rawElemResist;

  const specificRes = ctx.specificResists || {};
  const fiveResists = {};
  for (let ri = 0; ri < FIVE_RESIST_META.length; ri += 1) {
    const rm = FIVE_RESIST_META[ri];
    const specAdd = Math.floor(Number(specificRes[rm.statKey]) || 0);
    const gross = naturalResist + equipResist + specAdd + charmResist + p.permanentResistBonus + buffResist;
    const rawNet5 = gross - shaPressurePct;
    const effective = clampInt(rawNet5, FIVE_RESIST_FLOOR, FIVE_RESIST_CAP);
    fiveResists[rm.key] = {
      key: rm.key,
      label: rm.label,
      shortLabel: rm.shortLabel,
      gross,
      shaPenalty: shaPressurePct,
      rawNet: rawNet5,
      effective,
      maxCap: FIVE_RESIST_CAP,
      capped: effective >= FIVE_RESIST_CAP,
      negative: effective < 0,
      formulaText: `披挂总抗 ${gross}% − 当前煞压 ${shaPressurePct}% = 生效净抗 ${effective}%`
    };
  }

  const physDamageMult = Math.round(Math.max(0.40, 1 - physReductionPct / 100) * 1000) / 1000;
  const resistDamageMult = Math.round(Math.max(0.40, 1 - netResist / 100) * 1000) / 1000;
  const chillSlowAmplifier = Math.round(Math.max(0.55, 1 - netResist / 150) * 1000) / 1000;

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
    shaPressurePct,
    fiveResists,
    netResist,
    resistDamageMult,
    chillSlowAmplifier,
    shenshiQiBonus,
    elemDmgBonus,
    shenshiMfBonus,
    paragonMfBonus,
    permanentMfBonus: p.permanentMfBonus,
    permanentHpBonus: p.permanentHpBonus,
    permanentResistBonus: p.permanentResistBonus,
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
  V1_ACTIVE_REALMS,
  POINTS_PER_LEVEL,
  MAX_QUEST_PERM_POINTS,
  MAX_TOTAL_ALLOCATABLE,
  PARAGON_EXP_STEP,
  PARAGON_MF_CAP,
  ATTR_KEYS,
  ATTR_LABELS,
  DIFFICULTY_PROFILES,
  ELITE_AFFIX_POOL,
  getExpRequiredForLevel,
  createDefaultProgressionState,
  ensureProgressionState,
  buildCanonicalProgressionPayload,
  computeProgressionIntegritySig,
  computeLegacyProgressionIntegritySig,
  prepareProgressionSignature,
  downgradeLegacyProgressionIfNeeded,
  validatePotentialInvariant,
  isDifficultyVisibleInV1,
  isDifficultyUnlocked,
  getLevelCapForSave,
  getDifficultyUnlockHint,
  trySwitchDifficulty,
  grantExp,
  FIVE_RESIST_CAP,
  FIVE_RESIST_META,
  TEN_EQUIP_SLOTS,
  backfillLegacyUnspentPoints,
  aggregateEffectiveAttributesBySource,
  canEquip,
  allocateAttribute,
  checkItemRequirements,
  respecAttributes,
  computeDerivedFromProgression,
  rollEliteAffixes
};
