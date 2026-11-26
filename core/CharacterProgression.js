/**
 * 《山海猎魂录》v2.0 暗黑式「1-60重三周目 × 四维自由加点 × 抗性惩罚 × 穿装门槛」核心引擎
 * 纯 CommonJS / 零浏览器关键字 / 潜能守恒防篡改不变量
 */

const BASE_ATTR_VALUE = 15;
const MAX_LEVEL = 60;
const POINTS_PER_LEVEL = 5;
const MAX_QUEST_PERM_POINTS = 15;
const MAX_TOTAL_ALLOCATABLE = (MAX_LEVEL - 1) * POINTS_PER_LEVEL + MAX_QUEST_PERM_POINTS; // 310
const PARAGON_EXP_STEP = 10000;
const PARAGON_MF_CAP = 30;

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
    levelMax: 20,
    resistPenalty: 0,
    expMult: 1.0,
    rareDropBonus: 0,
    eliteAffixCount: 0,
    torsoPhysImmune: false,
    desc: '一至二十重 · 零抗性惩罚'
  },
  nightmare: {
    key: 'nightmare',
    label: '凶兽境',
    levelMin: 21,
    levelMax: 40,
    resistPenalty: -25,
    expMult: 1.8,
    rareDropBonus: 0.25,
    eliteAffixCount: 1,
    torsoPhysImmune: false,
    desc: '二十一至四十重 · 全抗降二成五'
  },
  hell: {
    key: 'hell',
    label: '荒神境',
    levelMin: 41,
    levelMax: 60,
    resistPenalty: -50,
    expMult: 3.0,
    rareDropBonus: 0.50,
    eliteAffixCount: 2,
    torsoPhysImmune: true,
    desc: '四十一至六十重 · 全抗降五成'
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
  if (L <= 20) {
    return Math.round(60 + 25 * (L - 1) + 4 * Math.pow(L - 1, 1.6));
  }
  if (L <= 40) {
    return Math.round(950 + 85 * (L - 20) + 12 * Math.pow(L - 20, 1.75));
  }
  return Math.round(5200 + 260 * (L - 40) + 28 * Math.pow(L - 40, 1.85));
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

function buildCanonicalProgressionPayload(prog) {
  if (!prog || typeof prog !== 'object') return '';
  const a = prog.attrs || {};
  const ur = prog.unlockedRealms || {};
  return [
    'pv=2',
    `lvl=${clampInt(prog.level, 1, MAX_LEVEL)}`,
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
  return computeSig16(buildCanonicalProgressionPayload(prog));
}

function prepareProgressionSignature(saveState) {
  const p = ensureProgressionState(saveState);
  p.integritySig = computeProgressionIntegritySig(p);
  return p.integritySig;
}

/**
 * 潜能点守恒不变量校验：
 * (bili-15) + (shenfa-15) + (gengu-15) + (shenshi-15) + unspentPoints === (level - 1) * 5 + permanentQuestPoints
 * 且总和 <= 310（59 * 5 + 15）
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
    return p.level >= 20 && (completedQuests.includes('act3_q3') || defeated.includes('flame_yeti_king'));
  }
  if (diffKey === 'hell') {
    if (p.unlockedRealms.hell) return true;
    return p.level >= 40 && (
      completedQuests.includes('act4_q3') ||
      defeated.includes('taotie_world_boss') ||
      defeated.includes('boss_taotie')
    );
  }
  return false;
}

function getLevelCapForSave(saveState) {
  if (isDifficultyUnlocked(saveState, 'hell')) return 60;
  if (isDifficultyUnlocked(saveState, 'nightmare')) return 40;
  return 20;
}

function getDifficultyUnlockHint(diffKey) {
  if (diffKey === 'nightmare') {
    return '需达到修行20重且完成第三幕终战击败赤焰雪怪王方可踏入凶兽境';
  }
  if (diffKey === 'hell') {
    return '需达到修行40重且完成第四幕终战斩灭吞天饕餮方可踏入荒神境';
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
    while (p.level < levelCap) {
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

function allocateAttribute(saveState, attrKey, amount) {
  if (!ATTR_KEYS.includes(attrKey)) {
    return { ok: false, message: '无效潜能属性' };
  }
  const p = ensureProgressionState(saveState);
  const reqAmt = Math.max(1, Math.floor(Number(amount) || 1));
  if (p.unspentPoints <= 0) {
    return { ok: false, message: '暂无可分配自由潜能点' };
  }
  const actualAmt = Math.min(reqAmt, p.unspentPoints);
  p.attrs[attrKey] += actualAmt;
  p.unspentPoints -= actualAmt;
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

function checkItemRequirements(saveState, item) {
  if (!item || !item.requirements || typeof item.requirements !== 'object') {
    return { met: true, missing: [], message: '' };
  }
  const p = ensureProgressionState(saveState);
  const missing = [];
  for (let i = 0; i < ATTR_KEYS.length; i += 1) {
    const k = ATTR_KEYS[i];
    const need = Math.floor(Number(item.requirements[k]) || 0);
    if (need > 0 && p.attrs[k] < need) {
      missing.push({
        key: k,
        label: ATTR_LABELS[k],
        required: need,
        current: p.attrs[k]
      });
    }
  }
  if (missing.length === 0) {
    return { met: true, missing: [], message: '' };
  }
  const parts = missing.map((m) => `${m.label}需${m.required}（现${m.current}）`);
  return {
    met: false,
    missing,
    shortReason: `${missing.map((m) => m.label).join('/')}不足，古宝灵效暂封`,
    message: `${parts.join('、')}，暂无法激发【${item.name || '此器械'}】灵效`
  };
}

function respecAttributes(saveState, options) {
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, message: '存档异常' };
  }
  const opts = options || {};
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
  prepareProgressionSignature(saveState);

  const temporarilySealedSlots = [];
  const slots = ['mainHand', 'offHand', 'armor', 'helm', 'ring'];
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    const eq = saveState.equipped && saveState.equipped[slot];
    if (eq) {
      const chk = checkItemRequirements(saveState, eq);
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

/**
 * 计算四维属性与三周目抗性带来的完整衍生面板
 */
function computeDerivedFromProgression(saveState, bonusContext) {
  const p = ensureProgressionState(saveState);
  const ctx = bonusContext || {};
  const diffKey = (saveState && saveState.difficulty) || 'normal';
  const profile = DIFFICULTY_PROFILES[diffKey] || DIFFICULTY_PROFILES.normal;

  const extraShenfa = Math.max(0, Math.floor(Number(ctx.charmShenfaBonus) || 0));
  const effBili = p.attrs.bili;
  const effShenfa = p.attrs.shenfa + extraShenfa;
  const effGengu = p.attrs.gengu;
  const effShenshi = p.attrs.shenshi;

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
  const charmResist = Math.floor(Number(ctx.charmResist) || 0);
  const buffResist = Math.floor(Number(ctx.buffResist) || 0);
  const tempMaxHpBonus = Math.max(0, Math.floor(Number(ctx.tempMaxHpBonus) || 0));

  const rawResist = naturalResist + equipResist + charmResist + p.permanentResistBonus + buffResist + profile.resistPenalty;
  const netResist = clampInt(rawResist, -50, 75);

  // 负抗性放大反击损气血/扣时（最高放大 +50%）；正抗性最高减免 75%
  const resistDamageMult = netResist < 0
    ? Math.round((1 + Math.min(0.50, Math.abs(netResist) / 100)) * 1000) / 1000
    : Math.round(Math.max(0.25, 1 - netResist / 100) * 1000) / 1000;

  const chillSlowAmplifier = netResist < 0
    ? Math.round((1 + Math.min(0.50, Math.abs(netResist) / 100)) * 1000) / 1000
    : Math.round(Math.max(0.55, 1 - netResist / 150) * 1000) / 1000;

  const maxHp = 100 + genguMaxHpBonus + p.permanentHpBonus + tempMaxHpBonus;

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
    maxHp,
    staggerResist,
    naturalResist,
    resistPenalty: profile.resistPenalty,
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
  prepareProgressionSignature,
  validatePotentialInvariant,
  isDifficultyUnlocked,
  getLevelCapForSave,
  getDifficultyUnlockHint,
  trySwitchDifficulty,
  grantExp,
  allocateAttribute,
  checkItemRequirements,
  respecAttributes,
  computeDerivedFromProgression,
  rollEliteAffixes
};
