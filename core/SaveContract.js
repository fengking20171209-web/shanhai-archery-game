const PlatformAdapter = require('./PlatformAdapter');
const DataRegistry = require('./DataRegistry');
const ReleaseConfig = require('./ReleaseConfig');
const StoryEngine = require('./StoryEngine');
const CharacterProgression = require('./CharacterProgression');
const QuestEngine = require('./QuestEngine');
const CampProfessions = require('./CampProfessions');

const EQUIPMENT_SLOTS = ['mainHand', 'offHand', 'armor', 'helm', 'ring'];
const MAX_BAG_EQUIPMENT = 40;
const MAX_CHARM_STASH = 30;
const PERSIST_WARN_COOLDOWN_MS = 4000;
const TOWER_DAILY_LIMIT = 3;
const CLOCK_BACKWARD_TOLERANCE_MS = 60 * 1000;
const SHADOW_SALT = 'shanhai_buzhou_shadow_v110';
const RARITY_RANK = {
  white: 1,
  common: 1,
  magic: 2,
  rare: 3,
  unique: 4,
  legendary: 4
};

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

function fnv1aHash32(str) {
  return fnv1aUint32(str).toString(16).padStart(8, '0');
}

function fnv1aMurmur3Sig(str) {
  const s = String(str || '');
  const laneA = murmur3Mix32(fnv1aUint32(s));
  const laneB = murmur3Mix32(fnv1aUint32(`${SHADOW_SALT}#${s.length}#${s}`));
  return laneA.toString(16).padStart(8, '0') + laneB.toString(16).padStart(8, '0');
}

function normNonNegInt(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

function normFixedInt(val, scale) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * scale);
}

function normBoolBit(val) {
  return val ? 1 : 0;
}

function normSigStr(val) {
  return String(val === undefined || val === null ? '' : val).replace(/[|:,;\n\r]/g, '_');
}

function canonicalizeEquipStats(stats) {
  if (!stats || typeof stats !== 'object') return '';
  const keys = Object.keys(stats).sort();
  const parts = [];
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    const v = stats[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      parts.push(`${normSigStr(k)}=${Math.round(v * 100)}`);
    } else if (typeof v === 'boolean') {
      parts.push(`${normSigStr(k)}=${v ? 1 : 0}`);
    } else if (typeof v === 'string' && v.length > 0) {
      parts.push(`${normSigStr(k)}=${normSigStr(v)}`);
    }
  }
  return parts.join('&');
}

function canonicalizeEquipAffixes(affixes) {
  if (!Array.isArray(affixes) || affixes.length === 0) return '';
  const parts = [];
  for (let i = 0; i < affixes.length; i += 1) {
    const a = affixes[i];
    if (!a || typeof a !== 'object') continue;
    const rawVal = a.value !== undefined ? a.value : a.val;
    const vNorm = typeof rawVal === 'number' && Number.isFinite(rawVal) ? Math.round(rawVal * 100) : normSigStr(rawVal);
    parts.push(`${normSigStr(a.key || a.id || a.stat)}:${normSigStr(a.label || a.name)}:${vNorm}`);
  }
  parts.sort();
  return parts.join('+');
}

function canonicalizePendingDrops(drops) {
  if (!Array.isArray(drops) || drops.length === 0) return '0';
  const rows = [];
  for (let i = 0; i < drops.length; i += 1) {
    const it = drops[i];
    if (!it || typeof it !== 'object') continue;
    rows.push([
      normSigStr(it.instanceId),
      normSigStr(it.templateId || it.uniqueId),
      normSigStr(it.uniqueId),
      normSigStr(it.name),
      normSigStr(it.rarity),
      normSigStr(it.slot),
      normSigStr(it.subType),
      normSigStr(it.legendaryEffectId),
      normSigStr(it.legendaryEffectName),
      normNonNegInt(it.itemLevel || it.level),
      canonicalizeEquipStats(it.stats),
      canonicalizeEquipAffixes(it.affixes)
    ].join('~'));
  }
  rows.sort();
  return `${rows.length}:${rows.join(';')}`;
}

/**
 * 确定性 32 位 Mulberry32 伪随机数生成器（通天塔锁种防 S/L 核心，附带步进状态追踪）
 */
function createMulberry32(seed, initialStep) {
  let a = (Number(seed) >>> 0) || 1;
  let step = 0;
  function nextRand() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    step += 1;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const skip = normNonNegInt(initialStep);
  for (let i = 0; i < skip; i += 1) {
    nextRand();
  }
  nextRand.getStep = () => step;
  return nextRand;
}

function getBeijingDateKeyFromMs(epochMs) {
  const ms = typeof epochMs === 'number' && Number.isFinite(epochMs) ? epochMs : Date.now();
  const bj = new Date(ms + 8 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${bj.getUTCFullYear()}-${pad(bj.getUTCMonth() + 1)}-${pad(bj.getUTCDate())}`;
}

function syncTowerDerivedFields(towerState) {
  if (!towerState || typeof towerState !== 'object') return;
  const resetKey = String(towerState.dateKey || towerState.dailyResetKey || getBeijingDateKeyFromMs(Date.now()));
  towerState.dateKey = resetKey;
  towerState.dailyResetKey = resetKey;
  if (!towerState.dailyAdCounts || typeof towerState.dailyAdCounts !== 'object') {
    towerState.dailyAdCounts = {
      dateKey: resetKey,
      tower_wave_resupply: 0,
      tower_last_stand_revive: 0,
      tower_double_appraisal: 0,
      tower_early_slip_refund: 0
    };
  }
  if (!towerState.dailyAdCounts.dateKey) {
    towerState.dailyAdCounts.dateKey = resetKey;
  }
  towerState.dailyAdCounts.tower_wave_resupply = normNonNegInt(towerState.dailyAdCounts.tower_wave_resupply);
  towerState.dailyAdCounts.tower_last_stand_revive = normNonNegInt(towerState.dailyAdCounts.tower_last_stand_revive);
  towerState.dailyAdCounts.tower_double_appraisal = normNonNegInt(towerState.dailyAdCounts.tower_double_appraisal);
  towerState.dailyAdCounts.tower_early_slip_refund = normNonNegInt(towerState.dailyAdCounts.tower_early_slip_refund);
  towerState.p3DailyUsed = towerState.dailyAdCounts.tower_double_appraisal;
  towerState.p4DailyUsed = towerState.dailyAdCounts.tower_early_slip_refund;
  if (!towerState.shareFallbackDateKey) {
    towerState.shareFallbackDateKey = resetKey;
  }
  towerState.shareFallbackUsed = normNonNegInt(towerState.shareFallbackUsed);

  if (towerState.activeRun && typeof towerState.activeRun === 'object') {
    const run = towerState.activeRun;
    const fl = normNonNegInt(run.floor !== undefined ? run.floor : run.currentFloor);
    run.floor = fl;
    run.currentFloor = fl;
    run.wave = normNonNegInt(run.wave);
    run.rngStep = normNonNegInt(run.rngStep);
    run.hp = normNonNegInt(run.hp);
    run.maxHp = normNonNegInt(run.maxHp);
    run.apArrows = normNonNegInt(run.apArrows);
    if (!run.buffs || typeof run.buffs !== 'object') {
      run.buffs = {
        jinwuBuffTimer: 0,
        jinwuCritBonus: 0,
        jinwuChillImmuneCharges: 0,
        tripleVolleyTimer: 0,
        chillSlowTimer: 0
      };
    }
    if (!run.pendingLoot || typeof run.pendingLoot !== 'object') {
      run.pendingLoot = { gold: 0, essence: 0, equipments: [] };
    }
    if (!Array.isArray(run.pendingLoot.equipments)) {
      run.pendingLoot.equipments = [];
    }
    if (!run.adUsed || typeof run.adUsed !== 'object') {
      run.adUsed = {
        tower_wave_resupply: false,
        tower_last_stand_revive: false,
        tower_double_appraisal: false,
        tower_early_slip_refund: false
      };
    }
    run.p1Used = Boolean(run.adUsed.tower_wave_resupply || run.p1Used);
    run.p2Used = Boolean(run.adUsed.tower_last_stand_revive || run.p2Used);
    run.adUsed.tower_wave_resupply = run.p1Used;
    run.adUsed.tower_last_stand_revive = run.p2Used;
    run.p3Count = Math.max(normNonNegInt(run.p3Count), run.adUsed.tower_double_appraisal ? 1 : 0);
    run.p4Eligible = run.p4Eligible !== undefined
      ? Boolean(run.p4Eligible)
      : (fl >= 1 && fl <= 3 && !run.settled);
  }
}

function createDefaultTowerState(nowMs) {
  const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const dateKey = getBeijingDateKeyFromMs(ts);
  return {
    sigVersion: 2,
    dateKey,
    dailyResetKey: dateKey,
    dailyLimit: TOWER_DAILY_LIMIT,
    dailyUsed: 0,
    maxObservedEpochMs: ts,
    clockFrozen: false,
    clockFrozenReason: '',
    towerBossPity: 0,
    floor10FirstCleared: false,
    highestFloorCleared: 0,
    lastRunSeed: 0,
    p3DailyUsed: 0,
    p4DailyUsed: 0,
    shareFallbackDateKey: dateKey,
    shareFallbackUsed: 0,
    activeRun: null,
    dailyAdCounts: {
      dateKey,
      tower_wave_resupply: 0,
      tower_last_stand_revive: 0,
      tower_double_appraisal: 0,
      tower_early_slip_refund: 0
    },
    integritySig: '',
    integrityHash: ''
  };
}

/**
 * 兼容旧版 v1 8位 FNV 哈希（仅用于 v1.0.2 / 早期 RC 平滑升级迁移校验，不用于新签名）
 */
function computeLegacyTowerIntegrityHash(towerState) {
  if (!towerState || typeof towerState !== 'object') return '';
  const ad = towerState.dailyAdCounts || {};
  const run = towerState.activeRun || null;
  const runAd = (run && run.adUsed) || {};
  const runSig = run
    ? [
      run.runId || '',
      Number(run.runSeed) >>> 0,
      normNonNegInt(run.currentFloor),
      run.settled ? 1 : 0,
      runAd.tower_wave_resupply ? 1 : 0,
      runAd.tower_last_stand_revive ? 1 : 0,
      runAd.tower_double_appraisal ? 1 : 0,
      runAd.tower_early_slip_refund ? 1 : 0
    ].join(':')
    : 'none';
  const payload = [
    SHADOW_SALT,
    towerState.dateKey || '',
    normNonNegInt(towerState.dailyUsed),
    normNonNegInt(towerState.maxObservedEpochMs),
    towerState.clockFrozen ? 1 : 0,
    normFixedInt(towerState.towerBossPity, 100),
    towerState.floor10FirstCleared ? 1 : 0,
    normNonNegInt(towerState.highestFloorCleared),
    ad.dateKey || '',
    normNonNegInt(ad.tower_wave_resupply),
    normNonNegInt(ad.tower_last_stand_revive),
    normNonNegInt(ad.tower_double_appraisal),
    normNonNegInt(ad.tower_early_slip_refund),
    runSig
  ].join('|');
  return fnv1aHash32(payload);
}

/**
 * 显式字段白名单 + 固定键序（canonical key order）+ 整数/定点归一化签名载体
 * 严禁对未排序对象、浮点抖动或临时引用直接 JSON.stringify
 */
function buildCanonicalTowerSigPayload(towerState) {
  if (!towerState || typeof towerState !== 'object') return '';
  const ad = (towerState.dailyAdCounts && typeof towerState.dailyAdCounts === 'object') ? towerState.dailyAdCounts : {};
  const run = (towerState.activeRun && typeof towerState.activeRun === 'object') ? towerState.activeRun : null;
  const runAd = (run && run.adUsed && typeof run.adUsed === 'object') ? run.adUsed : {};
  const runBuffs = (run && run.buffs && typeof run.buffs === 'object') ? run.buffs : {};
  const runPending = (run && run.pendingLoot && typeof run.pendingLoot === 'object') ? run.pendingLoot : {};

  const resetKey = normSigStr(towerState.dailyResetKey || towerState.dateKey);
  const dateKey = normSigStr(towerState.dateKey || towerState.dailyResetKey);
  const adP3 = normNonNegInt(ad.tower_double_appraisal);
  const adP4 = normNonNegInt(ad.tower_early_slip_refund);
  const topP3 = towerState.p3DailyUsed !== undefined ? normNonNegInt(towerState.p3DailyUsed) : adP3;
  const topP4 = towerState.p4DailyUsed !== undefined ? normNonNegInt(towerState.p4DailyUsed) : adP4;

  const runCanonical = run
    ? [
      `runId=${normSigStr(run.runId)}`,
      `runSeed=${Number(run.runSeed) >>> 0}`,
      `rngStep=${normNonNegInt(run.rngStep)}`,
      `floor=${normNonNegInt(run.floor !== undefined ? run.floor : run.currentFloor)}`,
      `currentFloor=${normNonNegInt(run.currentFloor !== undefined ? run.currentFloor : run.floor)}`,
      `wave=${normNonNegInt(run.wave)}`,
      `phase=${normSigStr(run.phase)}`,
      `hp=${normFixedInt(run.hp, 1)}`,
      `maxHp=${normFixedInt(run.maxHp, 1)}`,
      `apArrows=${normNonNegInt(run.apArrows)}`,
      `buffJinwu=${normFixedInt(runBuffs.jinwuBuffTimer, 10)}`,
      `buffJinwuCrit=${normFixedInt(runBuffs.jinwuCritBonus, 100)}`,
      `buffChillImm=${normNonNegInt(runBuffs.jinwuChillImmuneCharges)}`,
      `buffTriple=${normFixedInt(runBuffs.tripleVolleyTimer, 10)}`,
      `buffChill=${normFixedInt(runBuffs.chillSlowTimer, 10)}`,
      `pendingGold=${normNonNegInt(runPending.gold)}`,
      `pendingEssence=${normNonNegInt(runPending.essence)}`,
      `pendingDrops=${canonicalizePendingDrops(runPending.equipments)}`,
      `settled=${normBoolBit(run.settled)}`,
      `p1Used=${normBoolBit(run.p1Used !== undefined ? run.p1Used : runAd.tower_wave_resupply)}`,
      `p2Used=${normBoolBit(run.p2Used !== undefined ? run.p2Used : runAd.tower_last_stand_revive)}`,
      `p3Count=${normNonNegInt(run.p3Count !== undefined ? run.p3Count : (runAd.tower_double_appraisal ? 1 : 0))}`,
      `p4Eligible=${normBoolBit(run.p4Eligible !== undefined ? run.p4Eligible : (normNonNegInt(run.floor !== undefined ? run.floor : run.currentFloor) <= 3 && !run.settled))}`,
      `adP1=${normBoolBit(runAd.tower_wave_resupply)}`,
      `adP2=${normBoolBit(runAd.tower_last_stand_revive)}`,
      `adP3=${normBoolBit(runAd.tower_double_appraisal)}`,
      `adP4=${normBoolBit(runAd.tower_early_slip_refund)}`
    ].join(',')
    : 'none';

  return [
    'v=2',
    `salt=${SHADOW_SALT}`,
    `dateKey=${dateKey}`,
    `dailyResetKey=${resetKey}`,
    `dailyUsed=${normNonNegInt(towerState.dailyUsed)}`,
    `maxObservedEpochMs=${normNonNegInt(towerState.maxObservedEpochMs)}`,
    `clockFrozen=${normBoolBit(towerState.clockFrozen)}`,
    `towerBossPity=${normFixedInt(towerState.towerBossPity, 100)}`,
    `floor10FirstCleared=${normBoolBit(towerState.floor10FirstCleared)}`,
    `highestFloorCleared=${normNonNegInt(towerState.highestFloorCleared)}`,
    `lastRunSeed=${Number(towerState.lastRunSeed) >>> 0}`,
    `adDateKey=${normSigStr(ad.dateKey || resetKey)}`,
    `p1DailyUsed=${normNonNegInt(ad.tower_wave_resupply)}`,
    `p2DailyUsed=${normNonNegInt(ad.tower_last_stand_revive)}`,
    `p3DailyUsed=${topP3}`,
    `adP3DailyUsed=${adP3}`,
    `p4DailyUsed=${topP4}`,
    `adP4DailyUsed=${adP4}`,
    `shareFallbackDateKey=${normSigStr(towerState.shareFallbackDateKey || resetKey)}`,
    `shareFallbackUsed=${normNonNegInt(towerState.shareFallbackUsed)}`,
    `activeRun=${runCanonical}`
  ].join('|');
}

function computeTowerIntegrityHash(towerState) {
  if (!towerState || typeof towerState !== 'object') return '';
  return fnv1aMurmur3Sig(buildCanonicalTowerSigPayload(towerState));
}

function cloneCanonicalActiveRun(run) {
  if (!run || typeof run !== 'object') return null;
  const fl = normNonNegInt(run.floor !== undefined ? run.floor : run.currentFloor);
  const runAd = (run.adUsed && typeof run.adUsed === 'object') ? run.adUsed : {};
  const runBuffs = (run.buffs && typeof run.buffs === 'object') ? run.buffs : {};
  const runPending = (run.pendingLoot && typeof run.pendingLoot === 'object') ? run.pendingLoot : {};
  const rawDrops = Array.isArray(runPending.equipments) ? runPending.equipments : [];
  const dropsCopy = [];
  for (let i = 0; i < rawDrops.length; i += 1) {
    const d = rawDrops[i];
    if (!d || typeof d !== 'object') continue;
    dropsCopy.push(JSON.parse(JSON.stringify(d)));
  }
  return {
    runId: String(run.runId || ''),
    runSeed: Number(run.runSeed) >>> 0,
    rngStep: normNonNegInt(run.rngStep),
    floor: fl,
    currentFloor: fl,
    wave: normNonNegInt(run.wave),
    phase: String(run.phase || ''),
    hp: normNonNegInt(run.hp),
    maxHp: normNonNegInt(run.maxHp),
    apArrows: normNonNegInt(run.apArrows),
    buffs: {
      jinwuBuffTimer: Math.round((Number(runBuffs.jinwuBuffTimer) || 0) * 10) / 10,
      jinwuCritBonus: Math.round((Number(runBuffs.jinwuCritBonus) || 0) * 100) / 100,
      jinwuChillImmuneCharges: normNonNegInt(runBuffs.jinwuChillImmuneCharges),
      tripleVolleyTimer: Math.round((Number(runBuffs.tripleVolleyTimer) || 0) * 10) / 10,
      chillSlowTimer: Math.round((Number(runBuffs.chillSlowTimer) || 0) * 10) / 10
    },
    pendingLoot: {
      gold: normNonNegInt(runPending.gold),
      essence: normNonNegInt(runPending.essence),
      equipments: dropsCopy
    },
    startedAtMs: normNonNegInt(run.startedAtMs),
    settled: Boolean(run.settled),
    p1Used: Boolean(run.p1Used !== undefined ? run.p1Used : runAd.tower_wave_resupply),
    p2Used: Boolean(run.p2Used !== undefined ? run.p2Used : runAd.tower_last_stand_revive),
    p3Count: normNonNegInt(run.p3Count !== undefined ? run.p3Count : (runAd.tower_double_appraisal ? 1 : 0)),
    p4Eligible: run.p4Eligible !== undefined ? Boolean(run.p4Eligible) : (fl >= 1 && fl <= 3 && !run.settled),
    adUsed: {
      tower_wave_resupply: Boolean(runAd.tower_wave_resupply || run.p1Used),
      tower_last_stand_revive: Boolean(runAd.tower_last_stand_revive || run.p2Used),
      tower_double_appraisal: Boolean(runAd.tower_double_appraisal || normNonNegInt(run.p3Count) > 0),
      tower_early_slip_refund: Boolean(runAd.tower_early_slip_refund)
    }
  };
}

function prepareTowerSignature(towerState) {
  if (!towerState || typeof towerState !== 'object') return '';
  syncTowerDerivedFields(towerState);
  towerState.sigVersion = 2;
  const sig = computeTowerIntegrityHash(towerState);
  towerState.integritySig = sig;
  towerState.integrityHash = sig;
  return sig;
}

function writeTowerShadow(towerState, progState) {
  if (!towerState || typeof towerState !== 'object') return false;
  const sig = prepareTowerSignature(towerState);
  let progShadow = null;
  if (progState && typeof progState === 'object') {
    const pCopy = JSON.parse(JSON.stringify(progState));
    pCopy.integritySig = CharacterProgression.computeProgressionIntegritySig(pCopy);
    progShadow = pCopy;
  } else {
    const prevRaw = PlatformAdapter.getStorage(ReleaseConfig.SHADOW_SAVE_KEY || 'shanhai_save_shadow_v1', null);
    if (prevRaw && prevRaw.progShadow && typeof prevRaw.progShadow === 'object') {
      progShadow = prevRaw.progShadow;
    }
  }
  const shadowPayload = {
    version: ReleaseConfig.VERSION || '2.0.0',
    sigVersion: 2,
    dateKey: towerState.dateKey,
    dailyResetKey: towerState.dailyResetKey,
    dailyLimit: TOWER_DAILY_LIMIT,
    dailyUsed: normNonNegInt(towerState.dailyUsed),
    maxObservedEpochMs: normNonNegInt(towerState.maxObservedEpochMs),
    clockFrozen: Boolean(towerState.clockFrozen),
    clockFrozenReason: towerState.clockFrozenReason || '',
    towerBossPity: Math.max(0, Math.round((Number(towerState.towerBossPity) || 0) * 100) / 100),
    floor10FirstCleared: Boolean(towerState.floor10FirstCleared),
    highestFloorCleared: normNonNegInt(towerState.highestFloorCleared),
    lastRunSeed: Number(towerState.lastRunSeed) >>> 0,
    p3DailyUsed: normNonNegInt(towerState.p3DailyUsed),
    p4DailyUsed: normNonNegInt(towerState.p4DailyUsed),
    shareFallbackDateKey: towerState.shareFallbackDateKey || towerState.dateKey,
    shareFallbackUsed: normNonNegInt(towerState.shareFallbackUsed),
    activeRun: cloneCanonicalActiveRun(towerState.activeRun),
    dailyAdCounts: Object.assign(
      {
        dateKey: towerState.dateKey,
        tower_wave_resupply: 0,
        tower_last_stand_revive: 0,
        tower_double_appraisal: 0,
        tower_early_slip_refund: 0
      },
      towerState.dailyAdCounts || {}
    ),
    progShadow,
    integritySig: sig,
    integrityHash: sig
  };
  return PlatformAdapter.setStorage(ReleaseConfig.SHADOW_SAVE_KEY || 'shanhai_save_shadow_v1', shadowPayload);
}

function readTowerShadow() {
  const raw = PlatformAdapter.getStorage(ReleaseConfig.SHADOW_SAVE_KEY || 'shanhai_save_shadow_v1', null);
  if (!raw || typeof raw !== 'object') return null;
  if (raw.integritySig) {
    const expected = computeTowerIntegrityHash(raw);
    if (raw.integritySig !== expected) {
      return null;
    }
    return raw;
  }
  // 兼容早期 RC 8位 FNV-1a 影子存档平滑升级
  if (raw.integrityHash && raw.integrityHash === computeLegacyTowerIntegrityHash(raw)) {
    return Object.assign({}, raw, { _legacyV1Shadow: true });
  }
  return null;
}

const consumedP4RefundNonces = new Set();
const MAX_P4_NONCES = 128;

function recordP4RefundNonce(nonce) {
  if (!nonce) return;
  if (consumedP4RefundNonces.size >= MAX_P4_NONCES) {
    const oldest = consumedP4RefundNonces.values().next().value;
    if (oldest !== undefined) consumedP4RefundNonces.delete(oldest);
  }
  consumedP4RefundNonces.add(String(nonce));
}

function syncTowerRunSnapshot(saveState, towerSession, combatState) {
  if (!saveState || !saveState.tower || !saveState.tower.activeRun) return false;
  const run = saveState.tower.activeRun;
  if (towerSession) {
    const fl = Math.max(1, Math.min(10, Math.floor(Number(towerSession.floor) || run.currentFloor || 1)));
    run.floor = fl;
    run.currentFloor = fl;
    run.wave = normNonNegInt(towerSession.gauntletWave);
    run.phase = String(towerSession.phase || run.phase || 'climb');
    if (towerSession.rng && typeof towerSession.rng.getStep === 'function') {
      run.rngStep = normNonNegInt(towerSession.rng.getStep());
    }
    if (!run.buffs || typeof run.buffs !== 'object') run.buffs = {};
    run.buffs.jinwuBuffTimer = Math.round(Math.max(0, Number(towerSession.jinwuBuffTimer) || 0) * 10) / 10;
    run.buffs.jinwuCritBonus = Math.round(Math.max(0, Number(towerSession.jinwuCritBonus) || 0) * 100) / 100;
    run.buffs.jinwuChillImmuneCharges = normNonNegInt(towerSession.jinwuChillImmuneCharges);
    run.buffs.chillSlowTimer = Math.round(Math.max(0, Number(towerSession.chillSlowTimer) || 0) * 10) / 10;
    run.pendingLoot = {
      gold: normNonNegInt(towerSession.accumulatedGold),
      essence: normNonNegInt(towerSession.accumulatedEssence),
      equipments: Array.isArray(towerSession.accumulatedEquipments)
        ? towerSession.accumulatedEquipments.map((it) => JSON.parse(JSON.stringify(it)))
        : []
    };
    run.p1Used = Boolean(towerSession.p1Banner && towerSession.p1Banner.used);
    run.p2Used = Boolean(towerSession.p2ReviveUsed);
    run.p3Count = towerSession.p3DoubleAppraisalUsed ? 1 : normNonNegInt(run.p3Count);
    run.p4Eligible = fl >= 1 && fl <= 3 && !run.settled;
    if (!run.adUsed || typeof run.adUsed !== 'object') run.adUsed = {};
    run.adUsed.tower_wave_resupply = run.p1Used;
    run.adUsed.tower_last_stand_revive = run.p2Used;
    run.adUsed.tower_double_appraisal = run.p3Count > 0;
  }
  if (combatState) {
    run.hp = normNonNegInt(Math.round(Number(combatState.playerHp) || 0));
    run.maxHp = normNonNegInt(Math.round(Number(combatState.playerMaxHp) || 100));
    run.apArrows = normNonNegInt(combatState.armorPierceArrows);
    if (!run.buffs || typeof run.buffs !== 'object') run.buffs = {};
    run.buffs.tripleVolleyTimer = Math.round(Math.max(0, Number(combatState.tripleVolleyTimer) || 0) * 10) / 10;
  }
  return true;
}

let lastPersistWarnAt = 0;

function resetPersistWarnCooldown() {
  lastPersistWarnAt = 0;
}

function showThrottledStorageToast(title) {
  const now = Date.now();
  if (now - lastPersistWarnAt < PERSIST_WARN_COOLDOWN_MS) {
    return false;
  }
  lastPersistWarnAt = now;
  if (PlatformAdapter.hasWx() && typeof wx.showToast === 'function') {
    try {
      wx.showToast({
        title: String(title).slice(0, 64),
        icon: 'none',
        duration: 2400
      });
      return true;
    } catch (err) {
      return false;
    }
  }
  return false;
}

function getEquipmentConvertValue(item) {
  const r = item && item.rarity;
  if (r === 'unique' || r === 'legendary') return { gold: 45, essence: 12, iron: 8 };
  if (r === 'rare') return { gold: 16, essence: 4, iron: 4 };
  if (r === 'magic') return { gold: 8, essence: 2, iron: 2 };
  return { gold: 4, essence: 1, iron: 1 };
}

function getCharmQualityScore(charm) {
  if (!charm) return 0;
  return (Number(charm.mf) || 0) * 2 + (Number(charm.atk) || 0) + (Number(charm.armorPen) || 0);
}

function getCharmConvertGold(charm) {
  return Math.max(10, 8 + (Number(charm && charm.mf) || 0) * 2);
}

function findLowestOldestIndex(list, scoreFn) {
  let victimIdx = list.length - 1;
  let minVal = Infinity;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const val = scoreFn(list[i]);
    if (val < minVal) {
      minVal = val;
      victimIdx = i;
    }
  }
  return { victimIdx, minVal };
}

function getEquipmentRank(item) {
  return RARITY_RANK[item && item.rarity] || 1;
}

function getEffectiveBagCap(saveState) {
  const bonus = (saveState && saveState.progression && Number(saveState.progression.bagCapBonus)) || 0;
  return MAX_BAG_EQUIPMENT + Math.max(0, Math.floor(bonus));
}

function getEffectiveCharmStashCap(saveState) {
  const bonus = (saveState && saveState.progression && Number(saveState.progression.charmStashCapBonus)) || 0;
  return MAX_CHARM_STASH + Math.max(0, Math.floor(bonus));
}

function addEquipmentToBag(saveState, newItem) {
  if (!saveState || !newItem) {
    return { added: false, overflowConverted: null, goldGain: 0, essenceGain: 0, notice: '' };
  }
  if (!Array.isArray(saveState.bagEquipment)) {
    saveState.bagEquipment = [];
  }
  const bagCap = getEffectiveBagCap(saveState);
  if (saveState.bagEquipment.length < bagCap) {
    saveState.bagEquipment.unshift(newItem);
    return { added: true, overflowConverted: null, goldGain: 0, essenceGain: 0, notice: '' };
  }

  const { victimIdx, minVal } = findLowestOldestIndex(saveState.bagEquipment, getEquipmentRank);
  if (getEquipmentRank(newItem) < minVal) {
    const conv = getEquipmentConvertValue(newItem);
    saveState.gold = (Number(saveState.gold) || 0) + conv.gold;
    saveState.essence = (Number(saveState.essence) || 0) + conv.essence;
    return {
      added: false,
      overflowConverted: newItem,
      goldGain: conv.gold,
      essenceGain: conv.essence,
      notice: `随身行囊已满，低品器械【${newItem.name}】已自动折算猎金+${conv.gold}`
    };
  }

  const evicted = saveState.bagEquipment.splice(victimIdx, 1)[0];
  const conv = getEquipmentConvertValue(evicted);
  saveState.gold = (Number(saveState.gold) || 0) + conv.gold;
  saveState.essence = (Number(saveState.essence) || 0) + conv.essence;
  saveState.bagEquipment.unshift(newItem);
  return {
    added: true,
    overflowConverted: evicted,
    goldGain: conv.gold,
    essenceGain: conv.essence,
    notice: `随身行囊已满，旧藏【${evicted.name}】已自动折算猎金+${conv.gold}`
  };
}

function addCharmToStash(saveState, newCharm) {
  if (!saveState || !newCharm) {
    return { added: false, overflowConverted: null, goldGain: 0, notice: '' };
  }
  if (!saveState.charms || typeof saveState.charms !== 'object') {
    saveState.charms = { smallEquipped: [], largeEquipped: [], stash: [] };
  }
  if (!Array.isArray(saveState.charms.stash)) {
    saveState.charms.stash = [];
  }
  const stash = saveState.charms.stash;
  const stashCap = getEffectiveCharmStashCap(saveState);
  if (stash.length < stashCap) {
    stash.unshift(newCharm);
    return { added: true, overflowConverted: null, goldGain: 0, notice: '' };
  }

  const { victimIdx, minVal } = findLowestOldestIndex(stash, getCharmQualityScore);
  if (getCharmQualityScore(newCharm) < minVal) {
    const goldGain = getCharmConvertGold(newCharm);
    saveState.gold = (Number(saveState.gold) || 0) + goldGain;
    return {
      added: false,
      overflowConverted: newCharm,
      goldGain,
      notice: `灵符备用袋已满，低品【${newCharm.name}】已自动折算猎金+${goldGain}`
    };
  }

  const evicted = stash.splice(victimIdx, 1)[0];
  const goldGain = getCharmConvertGold(evicted);
  saveState.gold = (Number(saveState.gold) || 0) + goldGain;
  stash.unshift(newCharm);
  return {
    added: true,
    overflowConverted: evicted,
    goldGain,
    notice: `灵符备用袋已满，旧藏【${evicted.name}】已自动折算猎金+${goldGain}`
  };
}

function enforceInventoryCaps(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return { convertedCount: 0, totalGoldGain: 0, notice: '' };
  }
  let convertedCount = 0;
  let totalGoldGain = 0;
  const bagCap = getEffectiveBagCap(saveState);
  const stashCap = getEffectiveCharmStashCap(saveState);
  if (Array.isArray(saveState.bagEquipment)) {
    while (saveState.bagEquipment.length > bagCap) {
      const { victimIdx } = findLowestOldestIndex(saveState.bagEquipment, getEquipmentRank);
      const evicted = saveState.bagEquipment.splice(victimIdx, 1)[0];
      const conv = getEquipmentConvertValue(evicted);
      saveState.gold = (Number(saveState.gold) || 0) + conv.gold;
      saveState.essence = (Number(saveState.essence) || 0) + conv.essence;
      convertedCount += 1;
      totalGoldGain += conv.gold;
    }
  }
  if (saveState.charms && Array.isArray(saveState.charms.stash)) {
    const stash = saveState.charms.stash;
    while (stash.length > stashCap) {
      const { victimIdx } = findLowestOldestIndex(stash, getCharmQualityScore);
      const evicted = stash.splice(victimIdx, 1)[0];
      const goldGain = getCharmConvertGold(evicted);
      saveState.gold = (Number(saveState.gold) || 0) + goldGain;
      convertedCount += 1;
      totalGoldGain += goldGain;
    }
  }
  const notice = convertedCount > 0
    ? `行囊超出容量上限，已自动折算 ${convertedCount} 件旧藏低品物，得猎金+${totalGoldGain}`
    : '';
  return { convertedCount, totalGoldGain, notice };
}

function createDefaultSave() {
  const nowMs = Date.now();
  const starterBow = {
    instanceId: 'starter_pine_bow',
    templateId: 'base_pine_bow',
    name: '青松长弓',
    slot: 'mainHand',
    subType: 'two_hand_bow',
    rarity: 'white',
    stats: { atk: 16 }
  };
  const starterQuiver = {
    instanceId: 'starter_willow_quiver',
    templateId: 'w_willow_quiver',
    name: '白柳叶箭囊',
    slot: 'offHand',
    subType: 'quiver',
    rarity: 'white',
    stats: { atk: 6, extraArrows: 4 }
  };

  return {
    schemaVersion: '2.0.0',
    heroId: 'hero_hunter',
    difficulty: 'normal',
    onboardingSeen: false,
    newbieGiftClaimed: false,
    gold: 85,
    arrows: 30,
    inFlightArrows: 0,
    essence: 2,
    qiCap: 100,
    progression: CharacterProgression.createDefaultProgressionState(),
    quests: QuestEngine.createDefaultQuestState(),
    professions: CampProfessions.createDefaultProfessionsState(nowMs),
    equipped: {
      mainHand: starterBow,
      offHand: starterQuiver,
      armor: null,
      helm: null,
      ring: null
    },
    bagEquipment: [],
    materials: {
      meat_hare: 2,
      herb_snake_gall: 1
    },
    charms: {
      smallEquipped: [],
      largeEquipped: [],
      stash: []
    },
    unlockedBlueprints: ['bp_gold_wolf_quiver'],
    charmFragments: 0,
    bonds: {},
    bestiary: {
      scrolls: {},
      unlocked: {}
    },
    nextRoundBuff: {
      teaId: '',
      teaName: '',
      swayMult: 1.0,
      qiRegenBonus: 0,
      critBonus: 0,
      mfBonus: 0,
      atkBonus: 0,
      armorPenBonus: 0,
      extraArrows: 0,
      resistBonus: 0,
      tempMaxHpBonus: 0,
      remainingRounds: 0
    },
    herbGarden: {
      lastClaimMs: nowMs - 25 * 60 * 1000,
      totalClaims: 0
    },
    statsRecord: {
      roundsPlayed: 0,
      bossesDefeated: 0,
      defeatedBossIds: [],
      highestScore: 0,
      encountersMet: 0,
      bossKillsSinceLegendary: 0,
      act1Stage3FirstCleared: false
    },
    dailyAssist: {
      dateKey: PlatformAdapter.getBeijingIsoNow().slice(0, 10),
      usedCount: 0,
      maxCount: ReleaseConfig.DAILY_FREE_ASSIST_MAX
    },
    tower: createDefaultTowerState(nowMs),
    settings: {
      muted: false
    }
  };
}

/**
 * 五层防刷核心校验：
 * 1. 比对主存档与 shanhai_save_shadow_v1 影子存档，检测外部篡改 dailyUsed / 时钟水位 / 广告次数，自动回滚 tower 字段且保留主线进度
 * 2. 单调时钟水位线 maxObservedEpochMs 校验：若系统时间回拨超过 60 秒（如回拨 1 小时），触发「天机时序异常」冻结
 * 3. 自然日跨日安全重置（仅在未回拨时钟且 dateKey 严格递增时清零 dailyUsed）
 */
function verifyTowerIntegrity(saveState, explicitNowMs, options) {
  const opts = options || {};
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, tampered: false, rolledBack: false, clockFrozen: false, message: '存档尚未就绪' };
  }
  const defTower = createDefaultTowerState(nowMs);
  let migrated = false;
  if (!saveState.tower || typeof saveState.tower !== 'object') {
    saveState.tower = defTower;
    migrated = true;
  } else {
    saveState.tower = Object.assign(defTower, saveState.tower, {
      dailyLimit: TOWER_DAILY_LIMIT,
      dailyAdCounts: Object.assign(defTower.dailyAdCounts, saveState.tower.dailyAdCounts || {})
    });
  }

  const t = saveState.tower;
  const shadow = readTowerShadow();
  let rolledBack = false;
  let tampered = false;
  let towerMutated = false;

  if (shadow) {
    const isSmoothLegacyUpgrade = Boolean(
      shadow._legacyV1Shadow &&
      !t.integritySig &&
      t.integrityHash &&
      t.integrityHash === computeLegacyTowerIntegrityHash(t)
    );
    if (isSmoothLegacyUpgrade) {
      migrated = true;
      towerMutated = true;
    } else {
      const expectedMainSig = computeTowerIntegrityHash(t);
      const currentSig = t.integritySig || t.integrityHash || '';
      const shadowSig = shadow.integritySig || shadow.integrityHash || '';
      const sigMismatch = (!currentSig || currentSig !== expectedMainSig || (shadow.integritySig && currentSig !== shadowSig));
      const sameDayQuotaLowered = shadow.dateKey === t.dateKey && normNonNegInt(t.dailyUsed) < normNonNegInt(shadow.dailyUsed);
      const earlierDayForged = String(t.dateKey || '') < String(shadow.dateKey || '');
      const clockLowered = normNonNegInt(t.maxObservedEpochMs) < normNonNegInt(shadow.maxObservedEpochMs);
      const sameAdDay = Boolean(
        shadow.dailyAdCounts && t.dailyAdCounts &&
        shadow.dailyAdCounts.dateKey === t.dailyAdCounts.dateKey
      );
      const adP1Lowered = sameAdDay &&
        normNonNegInt(t.dailyAdCounts.tower_wave_resupply) < normNonNegInt(shadow.dailyAdCounts.tower_wave_resupply);
      const adP2Lowered = sameAdDay &&
        normNonNegInt(t.dailyAdCounts.tower_last_stand_revive) < normNonNegInt(shadow.dailyAdCounts.tower_last_stand_revive);
      const adP3Lowered = sameAdDay &&
        Math.min(normNonNegInt(t.dailyAdCounts.tower_double_appraisal), normNonNegInt(t.p3DailyUsed)) < normNonNegInt(shadow.dailyAdCounts.tower_double_appraisal);
      const adP4Lowered = sameAdDay &&
        Math.min(normNonNegInt(t.dailyAdCounts.tower_early_slip_refund), normNonNegInt(t.p4DailyUsed)) < normNonNegInt(shadow.dailyAdCounts.tower_early_slip_refund);
      const shareFallbackLowered = (shadow.shareFallbackDateKey || shadow.dateKey) === (t.shareFallbackDateKey || t.dateKey) &&
        normNonNegInt(t.shareFallbackUsed) < normNonNegInt(shadow.shareFallbackUsed);
      const activeRunPresenceMismatch = Boolean(t.activeRun) !== Boolean(shadow.activeRun);
      const activeRunAdTampered = Boolean(
        shadow.activeRun && shadow.activeRun.adUsed && t.activeRun &&
        shadow.activeRun.runId === t.activeRun.runId &&
        ['tower_wave_resupply', 'tower_last_stand_revive', 'tower_double_appraisal', 'tower_early_slip_refund'].some(
          (k) => Boolean(shadow.activeRun.adUsed[k]) && !(t.activeRun.adUsed && t.activeRun.adUsed[k])
        )
      );

      if (
        sigMismatch ||
        sameDayQuotaLowered ||
        earlierDayForged ||
        clockLowered ||
        adP1Lowered ||
        adP2Lowered ||
        adP3Lowered ||
        adP4Lowered ||
        shareFallbackLowered ||
        activeRunPresenceMismatch ||
        activeRunAdTampered
      ) {
        // 5C-2 影子整包深拷贝彻底还原：以 shanhai_save_shadow_v1 为准，shadow.activeRun 为空时强制置 null
        tampered = true;
        rolledBack = true;
        t.sigVersion = 2;
        t.dateKey = shadow.dateKey;
        t.dailyResetKey = shadow.dailyResetKey || shadow.dateKey;
        t.dailyLimit = TOWER_DAILY_LIMIT;
        t.dailyUsed = normNonNegInt(shadow.dailyUsed);
        t.maxObservedEpochMs = Math.max(normNonNegInt(shadow.maxObservedEpochMs), normNonNegInt(t.maxObservedEpochMs));
        t.clockFrozen = Boolean(t.clockFrozen || shadow.clockFrozen);
        t.clockFrozenReason = t.clockFrozen ? (shadow.clockFrozenReason || t.clockFrozenReason || '') : '';
        t.dailyAdCounts = Object.assign(
          {
            dateKey: shadow.dateKey,
            tower_wave_resupply: 0,
            tower_last_stand_revive: 0,
            tower_double_appraisal: 0,
            tower_early_slip_refund: 0
          },
          shadow.dailyAdCounts ? JSON.parse(JSON.stringify(shadow.dailyAdCounts)) : {}
        );
        t.p3DailyUsed = normNonNegInt(t.dailyAdCounts.tower_double_appraisal);
        t.p4DailyUsed = normNonNegInt(t.dailyAdCounts.tower_early_slip_refund);
        t.shareFallbackDateKey = shadow.shareFallbackDateKey || shadow.dateKey;
        t.shareFallbackUsed = normNonNegInt(shadow.shareFallbackUsed);
        t.activeRun = shadow.activeRun ? cloneCanonicalActiveRun(shadow.activeRun) : null;
        t.towerBossPity = Math.max(0, Math.round((Number(shadow.towerBossPity) || 0) * 100) / 100);
        t.floor10FirstCleared = Boolean(shadow.floor10FirstCleared);
        t.highestFloorCleared = normNonNegInt(shadow.highestFloorCleared);
        t.lastRunSeed = Number(shadow.lastRunSeed) >>> 0;
      }
    }
  } else if (!t.integritySig) {
    // v1.0.2 旧存档首次升级迁移：尚无影子档，平滑补签且绝不误触发防篡改回滚
    migrated = true;
    towerMutated = true;
  }

  // 单调时钟水位线检测（防回拨时钟刷次）
  const watermark = normNonNegInt(t.maxObservedEpochMs);
  if (watermark > 0 && nowMs + CLOCK_BACKWARD_TOLERANCE_MS < watermark) {
    t.clockFrozen = true;
    t.clockFrozenReason = '天机时序异常：检测到系统时间异常回拨，通天塔试炼与驿报已暂时冻结';
    writeTowerShadow(t);
    PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, saveState);
    return {
      ok: false,
      tampered,
      rolledBack,
      migrated,
      clockFrozen: true,
      code: 'clock_tampered',
      message: t.clockFrozenReason
    };
  }

  // 正常时间前进：推进单调水位线，若时钟恢复至水位线之上自动解除冻结
  if (nowMs > watermark) {
    t.maxObservedEpochMs = nowMs;
    towerMutated = true;
  }
  if (nowMs >= watermark && t.clockFrozen) {
    t.clockFrozen = false;
    t.clockFrozenReason = '';
    towerMutated = true;
  }

  // 仅当自然日严格前移时刷新每日限额（含 1004 分享兜底计数）
  const todayKey = getBeijingDateKeyFromMs(nowMs);
  if (todayKey > String(t.dateKey || '')) {
    t.dateKey = todayKey;
    t.dailyResetKey = todayKey;
    t.dailyUsed = 0;
    t.p3DailyUsed = 0;
    t.p4DailyUsed = 0;
    t.shareFallbackDateKey = todayKey;
    t.shareFallbackUsed = 0;
    t.dailyAdCounts = {
      dateKey: todayKey,
      tower_wave_resupply: 0,
      tower_last_stand_revive: 0,
      tower_double_appraisal: 0,
      tower_early_slip_refund: 0
    };
    towerMutated = true;
  }
  if (!t.dailyAdCounts || t.dailyAdCounts.dateKey !== t.dateKey) {
    t.dailyAdCounts = {
      dateKey: t.dateKey,
      tower_wave_resupply: 0,
      tower_last_stand_revive: 0,
      tower_double_appraisal: 0,
      tower_early_slip_refund: 0
    };
    t.p3DailyUsed = 0;
    t.p4DailyUsed = 0;
    towerMutated = true;
  }
  if (t.shareFallbackDateKey !== t.dateKey) {
    t.shareFallbackDateKey = t.dateKey;
    t.shareFallbackUsed = 0;
    towerMutated = true;
  }

  if (rolledBack || (towerMutated && !opts.deferPersist)) {
    writeTowerShadow(t);
    PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, saveState);
  }
  return {
    ok: true,
    tampered,
    rolledBack,
    migrated,
    clockFrozen: false,
    code: rolledBack ? 'shadow_rolled_back' : 'ok',
    message: rolledBack ? '检测到通天塔次数异常，已自玄机影档恢复真实余次并保留主线进度' : ''
  };
}

function getTowerRemainingRuns(saveState, explicitNowMs) {
  verifyTowerIntegrity(saveState, explicitNowMs);
  const t = saveState.tower;
  return Math.max(0, TOWER_DAILY_LIMIT - (Number(t.dailyUsed) || 0));
}

function isTowerUnlocked(saveState) {
  return Boolean(
    saveState &&
    saveState.statsRecord &&
    (saveState.statsRecord.act1Stage3FirstCleared === true ||
      (Array.isArray(saveState.statsRecord.defeatedBossIds) && saveState.statsRecord.defeatedBossIds.includes('iron_bear_king')))
  );
}

/**
 * 开局原子扣次与 32 位 runSeed 锁种（点击入塔第 1 秒立即扣减 dailyUsed += 1，绝不售卖第 4 次）
 */
function beginTowerRun(saveState, options) {
  const opts = options || {};
  const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const check = verifyTowerIntegrity(saveState, nowMs);
  if (!check.ok || check.clockFrozen) {
    return {
      ok: false,
      frozen: true,
      code: check.code || 'clock_tampered',
      message: check.message || '天机时序异常，暂不可登塔'
    };
  }

  if (!opts.bypassUnlock && !isTowerUnlocked(saveState)) {
    return {
      ok: false,
      code: 'tower_locked',
      message: '通关第一幕第三关玄铁黑熊王后解锁通天塔·不周试炼'
    };
  }

  const t = saveState.tower;
  // 若存在未结算的对局（强退恢复），直接复用原 runSeed，绝不重掷种子防 S/L
  if (t.activeRun && !t.activeRun.settled && !opts.forceNewRun) {
    persistSave(saveState);
    return {
      ok: true,
      resumed: true,
      run: t.activeRun,
      dailyUsed: t.dailyUsed,
      remaining: Math.max(0, TOWER_DAILY_LIMIT - t.dailyUsed),
      message: `已恢复未竟登塔试炼（第${t.activeRun.currentFloor}层），本局天机命种保持不变`
    };
  }

  if ((Number(t.dailyUsed) || 0) >= TOWER_DAILY_LIMIT) {
    return {
      ok: false,
      code: 'daily_limit_reached',
      dailyUsed: t.dailyUsed,
      remaining: 0,
      message: '今日通天塔登塔令已用尽（3/3），明日寅时重置'
    };
  }

  // 原子扣减次数 + 生成 32 位确定性种子
  t.dailyUsed = Math.min(TOWER_DAILY_LIMIT, (Number(t.dailyUsed) || 0) + 1);
  const startFloor = Math.max(1, Math.min(10, Math.floor(Number(opts.startFloor) || 1)));
  const seedVal = (opts.fixedSeed !== undefined && opts.fixedSeed !== null)
    ? (Number(opts.fixedSeed) >>> 0) || 1
    : (((nowMs ^ (t.dailyUsed * 2654435761) ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0) || 1337);

  t.lastRunSeed = seedVal;
  t.activeRun = {
    runId: `tr_${nowMs.toString(36)}_${t.dailyUsed}`,
    runSeed: seedVal,
    rngStep: 0,
    floor: startFloor,
    currentFloor: startFloor,
    wave: startFloor === 10 ? 1 : 0,
    phase: startFloor === 10 ? (opts.startPhase === 'floor10_phase2' ? 'floor10_phase2' : 'floor10_phase1') : 'climb',
    hp: 100,
    maxHp: 100,
    apArrows: 12,
    buffs: {
      jinwuBuffTimer: 0,
      jinwuCritBonus: 0,
      jinwuChillImmuneCharges: 0,
      tripleVolleyTimer: 0,
      chillSlowTimer: 0
    },
    pendingLoot: {
      gold: 0,
      essence: 0,
      equipments: []
    },
    startedAtMs: nowMs,
    settled: false,
    p1Used: false,
    p2Used: false,
    p3Count: 0,
    p4Eligible: startFloor >= 1 && startFloor <= 3,
    adUsed: {
      tower_wave_resupply: false,
      tower_last_stand_revive: false,
      tower_double_appraisal: false,
      tower_early_slip_refund: false
    }
  };

  persistSave(saveState);
  return {
    ok: true,
    resumed: false,
    run: t.activeRun,
    dailyUsed: t.dailyUsed,
    remaining: Math.max(0, TOWER_DAILY_LIMIT - t.dailyUsed),
    message: `已消耗登塔令进入通天塔·不周试炼（今日剩余 ${Math.max(0, TOWER_DAILY_LIMIT - t.dailyUsed)}/${TOWER_DAILY_LIMIT}）`
  };
}

function finishTowerRun(saveState, summary) {
  if (!saveState || !saveState.tower) return false;
  const t = saveState.tower;
  const info = summary || {};
  if (typeof info.clearedFloor === 'number' && info.clearedFloor > (t.highestFloorCleared || 0)) {
    t.highestFloorCleared = Math.min(10, Math.floor(info.clearedFloor));
  }
  if (info.floor10Cleared) {
    t.floor10FirstCleared = true;
  }
  if (typeof info.pityDelta === 'number' && info.pityDelta !== 0) {
    t.towerBossPity = Math.max(0, Math.round(((Number(t.towerBossPity) || 0) + info.pityDelta) * 100) / 100);
  }
  if (info.resetPity) {
    t.towerBossPity = 0;
  }
  if (t.activeRun) {
    t.activeRun.settled = true;
  }
  t.activeRun = null;
  persistSave(saveState);
  return true;
}

/**
 * 5C-3 P4 早夭折戟护符单事务原子退票：
 * 校验 1-3 层失败、p4DailyUsed < 1 及 L1 激励视频有效关闭（nonce + performance.now() >= 4500ms）后，
 * 在同一次内存变更中完成退票、p4DailyUsed += 1、扣回前 3 层暂存金币与精粹、activeRun = null，
 * 最后仅执行一次重算签名与主档/影子档落盘。
 */
function applyTowerEarlySlipRefund(saveState, failedFloor, optionsOrNowMs) {
  const opts = (typeof optionsOrNowMs === 'object' && optionsOrNowMs !== null)
    ? optionsOrNowMs
    : { nowMs: optionsOrNowMs };
  const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const preVerifyTower = (saveState && saveState.tower && typeof saveState.tower === 'object')
    ? JSON.parse(JSON.stringify(saveState.tower))
    : null;
  const check = verifyTowerIntegrity(saveState, nowMs, { deferPersist: true });
  if (!check.ok || check.clockFrozen) {
    return { ok: false, code: check.code || 'clock_tampered', message: check.message || '天机时序异常' };
  }
  const fl = Math.floor(Number(failedFloor) || 0);
  if (fl < 1 || fl > 3) {
    return { ok: false, code: 'invalid_floor', message: '仅限第一至第三层折戟时可使用折戟护符' };
  }
  const t = saveState.tower;
  const p4DailyUsed = Math.max(
    normNonNegInt(t.p4DailyUsed),
    normNonNegInt(t.dailyAdCounts && t.dailyAdCounts.tower_early_slip_refund)
  );
  if (p4DailyUsed >= 1) {
    return { ok: false, code: 'p4_daily_limit', message: '今日早夭折戟护符已使用，明日重置' };
  }

  // L1 强制激励凭证核验：严格查验 AdManager 内部权威签发注册表，严禁信任调用方伪造 isPreview / mode / errCode
  const adProof = opts.adProof || null;
  if (!adProof || adProof.rewarded !== true) {
    return { ok: false, code: 'ad_not_rewarded', message: '未完成激励驿报观影，未触发折戟护符' };
  }
  const nonce = typeof adProof.nonce === 'string' ? adProof.nonce.trim() : '';
  if (!nonce) {
    return { ok: false, code: 'missing_nonce', message: '缺少一次性激励核验凭证，未触发折戟护符' };
  }
  if (consumedP4RefundNonces.has(nonce)) {
    return { ok: false, code: 'nonce_replayed', message: '该激励核验凭证已核销，禁止重复退票' };
  }

  const AdManagerRef = require('./AdManager');
  const issuedProof = AdManagerRef && typeof AdManagerRef.peekIssuedAdProof === 'function'
    ? AdManagerRef.peekIssuedAdProof(nonce, 'tower_early_slip_refund')
    : null;
  if (!issuedProof) {
    return { ok: false, code: 'unverified_ad_proof', message: '激励核验凭证未经权威通道签发，未触发折戟护符' };
  }
  if (issuedProof.consumed) {
    return { ok: false, code: 'nonce_replayed', message: '该激励核验凭证已核销，禁止重复退票' };
  }

  const isShareFallback1004 = Boolean(
    issuedProof.mode === 'share_fallback_1004' &&
    Number(issuedProof.errCode) === 1004
  );
  const shareMax = Number(ReleaseConfig.SHARE_FALLBACK_DAILY_MAX) || 2;
  const shareDateKey = String(issuedProof.shareFallbackDateKey || t.dateKey || getBeijingDateKeyFromMs(nowMs));
  const currentShareUsed = t.shareFallbackDateKey === shareDateKey ? normNonNegInt(t.shareFallbackUsed) : 0;
  const pendingShareDelta = isShareFallback1004 ? normNonNegInt(issuedProof.pendingShareFallbackDelta) : 0;

  const isAuditSafeAssist = Boolean(
    issuedProof.mode === 'audit_safe_assist' &&
    ReleaseConfig.AUDIT_SAFE_MODE === true &&
    !ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID
  );

  if (isShareFallback1004) {
    if (pendingShareDelta !== 1) {
      return { ok: false, code: 'invalid_share_delta', message: '分享兜底事务增量异常，未触发折戟护符' };
    }
    if (currentShareUsed + pendingShareDelta > shareMax) {
      return { ok: false, code: 'share_fallback_exhausted', message: '今日无广告分享兜底次数已用尽' };
    }
  } else if (isAuditSafeAssist) {
    // 提审纯净模式且未配置流量主广告位时，允许经由 AdManager 权威签发的一次性 audit_safe_assist 凭证生效
  } else if (issuedProof.isPreview !== true) {
    if (issuedProof.mode !== 'rewarded_video') {
      return { ok: false, code: 'invalid_ad_mode', message: '非法的激励核验通道，未触发折戟护符' };
    }
    const elapsed = Number(issuedProof.elapsedMs);
    if (!Number.isFinite(elapsed) || elapsed < 4500) {
      return { ok: false, code: 'too_fast_skip', message: '激励视频有效时长不足，未触发折戟护符' };
    }
  }

  const goldDeduct = normNonNegInt(opts.goldToDeduct);
  const essenceDeduct = normNonNegInt(opts.essenceToDeduct);

  // 落盘前快照：未发生回滚时取校验前落盘态，确保主档或影档任一写入失败时双档完整回滚零漂移
  const prevTowerSnapshot = (check.rolledBack || !preVerifyTower)
    ? JSON.parse(JSON.stringify(t))
    : preVerifyTower;
  const prevGold = saveState.gold;
  const prevEssence = saveState.essence;

  // 同一次原子内存变更：退还登塔令 + p4DailyUsed += 1 + 1004 分享兜底计数（如有）+ 扣回前 3 层暂存金币与精粹 + 清空 activeRun
  t.dailyUsed = Math.max(0, normNonNegInt(t.dailyUsed) - 1);
  if (!t.dailyAdCounts || typeof t.dailyAdCounts !== 'object') {
    t.dailyAdCounts = {
      dateKey: t.dateKey,
      tower_wave_resupply: 0,
      tower_last_stand_revive: 0,
      tower_double_appraisal: 0,
      tower_early_slip_refund: 0
    };
  }
  t.dailyAdCounts.tower_early_slip_refund = p4DailyUsed + 1;
  t.p4DailyUsed = t.dailyAdCounts.tower_early_slip_refund;
  if (isShareFallback1004) {
    t.shareFallbackDateKey = shareDateKey;
    t.shareFallbackUsed = currentShareUsed + pendingShareDelta;
  }
  saveState.gold = Math.max(0, normNonNegInt(saveState.gold) - goldDeduct);
  saveState.essence = Math.max(0, normNonNegInt(saveState.essence) - essenceDeduct);
  t.activeRun = null;

  // 单事务双档原子落盘：先写主档再写影档，任一失败均补偿回滚内存与磁盘主档，且绝不核销 nonce
  enforceInventoryCaps(saveState);
  prepareTowerSignature(saveState.tower);
  const mainWriteOk = PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, saveState);
  if (!mainWriteOk) {
    console.error('Critical: Failed to persist save!');
    showThrottledStorageToast('本地存储空间已满，存档写入失败，请清理闲置缓存');
    saveState.tower = prevTowerSnapshot;
    saveState.gold = prevGold;
    saveState.essence = prevEssence;
    return {
      ok: false,
      code: 'persist_failed',
      message: '本地存档写入失败，折戟护符未生效且未扣减资源'
    };
  }
  const shadowWriteOk = writeTowerShadow(saveState.tower);
  if (!shadowWriteOk) {
    console.error('Critical: Failed to persist tower shadow!');
    showThrottledStorageToast('本地存储空间已满，影档同步失败，请清理闲置缓存');
    saveState.tower = prevTowerSnapshot;
    saveState.gold = prevGold;
    saveState.essence = prevEssence;
    PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, saveState);
    return {
      ok: false,
      code: 'shadow_persist_failed',
      message: '影档同步失败，已自动回滚折戟护符且未扣减资源'
    };
  }
  AdManagerRef.consumeIssuedAdProof(nonce, 'tower_early_slip_refund');
  recordP4RefundNonce(nonce);
  return {
    ok: true,
    dailyUsed: t.dailyUsed,
    p4DailyUsed: t.p4DailyUsed,
    shareFallbackUsed: t.shareFallbackUsed,
    goldDeducted: goldDeduct,
    essenceDeducted: essenceDeduct,
    remaining: Math.max(0, TOWER_DAILY_LIMIT - t.dailyUsed),
    message: `早夭折戟护符生效！已返还登塔令一枚（今日剩余 ${Math.max(0, TOWER_DAILY_LIMIT - t.dailyUsed)}/${TOWER_DAILY_LIMIT}）并清零前三层碎料`
  };
}

function resetTowerDailyQuotaForPreview(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' ? explicitNowMs : Date.now();
  if (!saveState) return null;
  const dateKey = getBeijingDateKeyFromMs(nowMs);
  const prevPity = (saveState.tower && Number(saveState.tower.towerBossPity)) || 0;
  const prevFirst = Boolean(saveState.tower && saveState.tower.floor10FirstCleared);
  const prevHigh = (saveState.tower && Number(saveState.tower.highestFloorCleared)) || 0;
  saveState.tower = Object.assign(createDefaultTowerState(nowMs), {
    dateKey,
    dailyUsed: 0,
    maxObservedEpochMs: nowMs,
    clockFrozen: false,
    clockFrozenReason: '',
    towerBossPity: prevPity,
    floor10FirstCleared: prevFirst,
    highestFloorCleared: prevHigh,
    activeRun: null,
    dailyAdCounts: {
      dateKey,
      tower_wave_resupply: 0,
      tower_last_stand_revive: 0,
      tower_double_appraisal: 0,
      tower_early_slip_refund: 0
    }
  });
  if (saveState.statsRecord) {
    saveState.statsRecord.act1Stage3FirstCleared = true;
  }
  persistSave(saveState);
  return saveState.tower;
}

function verifyProgressionIntegrity(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, tampered: false, rolledBack: false };
  }
  const p = CharacterProgression.ensureProgressionState(saveState);
  const inv = CharacterProgression.validatePotentialInvariant(saveState);
  const expectedSig = CharacterProgression.computeProgressionIntegritySig(p);
  const shadow = readTowerShadow();
  const pShadow = shadow && shadow.progShadow && typeof shadow.progShadow === 'object' ? shadow.progShadow : null;
  const pShadowValid = Boolean(
    pShadow &&
    pShadow.integritySig &&
    pShadow.integritySig === CharacterProgression.computeProgressionIntegritySig(pShadow)
  );

  // 首次升级迁移（旧档无 integritySig 且影子无 progShadow）：平滑补齐签名不误报篡改
  if (!p.integritySig && !pShadowValid && inv.valid) {
    p.integritySig = expectedSig;
    return { ok: true, tampered: false, rolledBack: false, migrated: true };
  }

  const sigMismatch = Boolean(!p.integritySig || p.integritySig !== expectedSig || (pShadowValid && p.integritySig !== pShadow.integritySig));
  if (!inv.valid || sigMismatch) {
    if (pShadowValid) {
      saveState.progression = JSON.parse(JSON.stringify(pShadow));
      CharacterProgression.ensureProgressionState(saveState);
      CharacterProgression.prepareProgressionSignature(saveState);
      return { ok: true, tampered: true, rolledBack: true };
    }
    // 无有效影子时强制恢复潜能守恒不变量，防止负点或越界加点
    const totalExpected = (p.level - 1) * CharacterProgression.POINTS_PER_LEVEL + p.permanentQuestPoints;
    p.attrs = { bili: 15, shenfa: 15, gengu: 15, shenshi: 15 };
    p.unspentPoints = Math.min(CharacterProgression.MAX_TOTAL_ALLOCATABLE, totalExpected);
    CharacterProgression.prepareProgressionSignature(saveState);
    return { ok: true, tampered: true, rolledBack: true };
  }
  return { ok: true, tampered: false, rolledBack: false };
}

function loadSave(explicitNowMs) {
  const saved = PlatformAdapter.getStorage(ReleaseConfig.LOCAL_SAVE_KEY, null);
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const def = createDefaultSave();
  if (!saved || typeof saved !== 'object') {
    def.tower = createDefaultTowerState(nowMs);
    CharacterProgression.prepareProgressionSignature(def);
    writeTowerShadow(def.tower, def.progression);
    PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, def);
    return def;
  }
  const hadProgression = Boolean(saved.progression && typeof saved.progression === 'object');
  const mergedStats = Object.assign(def.statsRecord, saved.statsRecord || {});
  if (!Array.isArray(mergedStats.defeatedBossIds)) {
    mergedStats.defeatedBossIds = [];
  }
  mergedStats.bossKillsSinceLegendary = Math.max(0, Math.floor(Number(mergedStats.bossKillsSinceLegendary) || 0));
  mergedStats.act1Stage3FirstCleared = mergedStats.act1Stage3FirstCleared === true;
  const mergedBestiary = Object.assign(
    { scrolls: {}, unlocked: {} },
    saved.bestiary || {},
    {
      scrolls: Object.assign({}, (saved.bestiary && saved.bestiary.scrolls) || {}),
      unlocked: Object.assign({}, (saved.bestiary && saved.bestiary.unlocked) || {})
    }
  );
  const outSave = Object.assign(def, saved, {
    schemaVersion: '2.0.0',
    equipped: Object.assign(def.equipped, saved.equipped || {}),
    materials: Object.assign({}, saved.materials || {}),
    charms: Object.assign(def.charms, saved.charms || {}),
    bonds: Object.assign({}, saved.bonds || {}),
    bestiary: mergedBestiary,
    nextRoundBuff: Object.assign(def.nextRoundBuff, saved.nextRoundBuff || {}),
    herbGarden: Object.assign(def.herbGarden, saved.herbGarden || {}),
    statsRecord: mergedStats,
    tower: Object.assign(createDefaultTowerState(nowMs), saved.tower || {}),
    settings: Object.assign(def.settings, saved.settings || {})
  });
  outSave.newbieGiftClaimed = saved.newbieGiftClaimed === true;
  outSave.inFlightArrows = Math.max(0, Math.floor(Number(saved.inFlightArrows) || 0));
  StoryEngine.ensureBondSaveState(outSave);
  CharacterProgression.ensureProgressionState(outSave);
  QuestEngine.ensureQuestState(outSave);
  CampProfessions.ensureProfessionsState(outSave, nowMs);

  // 旧版 v1.0.2 / v1.1.0 存档平滑迁移：保留旧难度进度并自动补齐 v2.0 签名，不触发误报回滚
  let v2Migrated = !hadProgression;
  if (v2Migrated) {
    if (outSave.difficulty === 'nightmare') {
      outSave.progression.unlockedRealms.nightmare = true;
    } else if (outSave.difficulty === 'hell') {
      outSave.progression.unlockedRealms.nightmare = true;
      outSave.progression.unlockedRealms.hell = true;
    }
    CharacterProgression.prepareProgressionSignature(outSave);
  }
  const progCheck = v2Migrated
    ? { ok: true, tampered: false, rolledBack: false, migrated: true }
    : verifyProgressionIntegrity(outSave);

  const integrityRes = verifyTowerIntegrity(outSave, nowMs);
  const refundedArrows = refundInFlightArrows(outSave, { skipPersist: true });
  const capSweep = enforceInventoryCaps(outSave);
  if (
    refundedArrows > 0 ||
    capSweep.convertedCount > 0 ||
    integrityRes.rolledBack ||
    integrityRes.migrated ||
    progCheck.rolledBack ||
    progCheck.migrated ||
    !outSave.tower.integritySig
  ) {
    writeTowerShadow(outSave.tower, outSave.progression);
    PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, outSave);
  }
  return outSave;
}

function persistSave(saveState) {
  const capSweep = enforceInventoryCaps(saveState);
  if (saveState && saveState.tower) {
    prepareTowerSignature(saveState.tower);
  }
  if (saveState) {
    CharacterProgression.ensureProgressionState(saveState);
    CharacterProgression.prepareProgressionSignature(saveState);
  }
  const success = PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, saveState);
  if (!success) {
    console.error('Critical: Failed to persist save!');
    showThrottledStorageToast('本地存储空间已满，存档写入失败，请清理闲置缓存');
    return false;
  }
  if (saveState && saveState.tower) {
    const shadowOk = writeTowerShadow(saveState.tower, saveState.progression);
    if (!shadowOk) {
      console.error('Critical: Failed to persist tower shadow!');
      showThrottledStorageToast('本地存储空间已满，影档同步失败，请清理闲置缓存');
      return false;
    }
  }
  if (capSweep.convertedCount > 0 && PlatformAdapter.hasWx() && typeof wx.showToast === 'function') {
    try {
      wx.showToast({ title: capSweep.notice, icon: 'none', duration: 2200 });
    } catch (err) {
      // Ignore toast failure
    }
  }
  return true;
}

function refundInFlightArrows(saveState, options) {
  if (!saveState || typeof saveState !== 'object') return 0;
  const pending = Math.max(0, Math.floor(Number(saveState.inFlightArrows) || 0));
  if (pending <= 0) {
    saveState.inFlightArrows = 0;
    return 0;
  }
  saveState.arrows = Math.max(0, Math.floor(Number(saveState.arrows) || 0)) + pending;
  saveState.inFlightArrows = 0;
  if (!(options && options.skipPersist)) {
    persistSave(saveState);
  }
  return pending;
}

function reserveHuntArrows(saveState, maxCount) {
  if (!saveState || typeof saveState !== 'object') return 0;
  refundInFlightArrows(saveState, { skipPersist: true });
  const avail = Math.max(0, Math.floor(Number(saveState.arrows) || 0));
  const cap = maxCount !== undefined ? Math.max(0, Math.floor(Number(maxCount) || 0)) : 36;
  const locked = Math.min(avail, cap);
  saveState.arrows = avail - locked;
  saveState.inFlightArrows = locked;
  persistSave(saveState);
  return locked;
}

function consumeInFlightArrow(saveState) {
  if (!saveState || typeof saveState !== 'object') return false;
  const cur = Math.max(0, Math.floor(Number(saveState.inFlightArrows) || 0));
  if (cur > 0) {
    saveState.inFlightArrows = cur - 1;
    return true;
  }
  saveState.inFlightArrows = 0;
  return false;
}

function addInFlightArrows(saveState, count) {
  if (!saveState || typeof saveState !== 'object') return 0;
  const add = Math.max(0, Math.floor(Number(count) || 0));
  saveState.inFlightArrows = Math.max(0, Math.floor(Number(saveState.inFlightArrows) || 0)) + add;
  return saveState.inFlightArrows;
}

/**
 * 难度切换：普通难度自动封印魔法/精品/暗金词缀与护身符但保留不丢失；切回恶魔/地狱立即恢复
 */
function setDifficulty(saveState, nextDiff) {
  if (['normal', 'nightmare', 'hell'].includes(nextDiff)) {
    saveState.difficulty = nextDiff;
    persistSave(saveState);
  }
  return saveState.difficulty;
}

/**
 * 暗黑3猎魔人式主副手槽位规则校验：
 * - 主手装 two_hand_bow（双手弓）或 heavy_crossbow（重弩）：副手仍可装 quiver（箭囊），不可装 hand_crossbow
 * - 主手装 hand_crossbow（单手轻弩）：副手可双持第二把 hand_crossbow，也可装 quiver
 */
function validateSlotCompatibility(mainItem, offItem) {
  if (!offItem) return true;
  if (offItem.subType === 'quiver') {
    return true;
  }
  if (offItem.subType === 'hand_crossbow') {
    return Boolean(mainItem && mainItem.subType === 'hand_crossbow');
  }
  return false;
}

function equipFromBag(saveState, instanceId, preferOffHandForHandbow) {
  const idx = saveState.bagEquipment.findIndex((it) => it.instanceId === instanceId);
  if (idx === -1) {
    return { ok: false, reason: '未在行囊中找到该装备' };
  }
  const item = saveState.bagEquipment[idx];
  const reqCheck = CharacterProgression.checkItemRequirements(saveState, item);
  if (!reqCheck.met) {
    return {
      ok: false,
      requirementUnmet: true,
      missing: reqCheck.missing,
      reason: reqCheck.message
    };
  }
  let targetSlot = item.slot;

  // 单手轻弩支持主副手双持：若主手已有单手轻弩且要求挂副手（或主手已满且副手为空/非轻弩）
  if (item.subType === 'hand_crossbow') {
    const curMain = saveState.equipped.mainHand;
    if (preferOffHandForHandbow && curMain && curMain.subType === 'hand_crossbow') {
      targetSlot = 'offHand';
    } else if (!preferOffHandForHandbow && curMain && curMain.subType === 'hand_crossbow' && !saveState.equipped.offHand) {
      targetSlot = 'offHand';
    } else {
      targetSlot = 'mainHand';
    }
  } else if (item.subType === 'quiver') {
    targetSlot = 'offHand';
  }

  saveState.bagEquipment.splice(idx, 1);
  const replaced = saveState.equipped[targetSlot];
  if (replaced) {
    saveState.bagEquipment.push(replaced);
  }
  saveState.equipped[targetSlot] = item;

  // 若主手换成了双手弓或重弩，检查副手是否装着单手轻弩（若是则自动卸回行囊；若是箭囊则保留生效！）
  if (targetSlot === 'mainHand' && !validateSlotCompatibility(saveState.equipped.mainHand, saveState.equipped.offHand)) {
    const incompatibleOff = saveState.equipped.offHand;
    saveState.equipped.offHand = null;
    if (incompatibleOff) {
      saveState.bagEquipment.push(incompatibleOff);
    }
  }

  persistSave(saveState);
  return { ok: true, slot: targetSlot, item };
}

function unequipSlot(saveState, slotName) {
  if (!EQUIPMENT_SLOTS.includes(slotName)) return false;
  const cur = saveState.equipped[slotName];
  if (!cur) return false;
  if (Array.isArray(saveState.bagEquipment) && saveState.bagEquipment.length >= MAX_BAG_EQUIPMENT) {
    return false;
  }
  saveState.equipped[slotName] = null;
  saveState.bagEquipment.push(cur);
  // 若卸下主手单手轻弩，而副手还挂着第二把单手轻弩，则将副手轻弩自动移至主手
  if (slotName === 'mainHand' && saveState.equipped.offHand && saveState.equipped.offHand.subType === 'hand_crossbow') {
    saveState.equipped.mainHand = saveState.equipped.offHand;
    saveState.equipped.offHand = null;
  }
  persistSave(saveState);
  return true;
}

/**
 * 汇总玩家当前真实生效战斗与寻宝面板
 * 严格遵守：
 * 1. 难度本身绝不白送 MF，全靠生效装备词缀 + 生效护身符 + 单局茶馆/奇遇临时 Buff
 * 2. 普通难度下，非白装（magic/rare/unique）全部标记封印不生效（仅给保底木弓攻击防止卡死，随机词缀与MF归零），护身符全部封印不生效，但原物完好保留
 */
function applyNextRoundBuff(saveState, buffPayload, options) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const defaultRounds = 1 + (bondTotals.teaBuffExtraRounds || 0);
  const prev = (saveState && saveState.nextRoundBuff) || {};
  const hasActivePrev = Boolean(prev.teaName && (Number(prev.remainingRounds) || 0) > 0);
  const finalRounds = (buffPayload && buffPayload.remainingRounds !== undefined)
    ? Math.max(1, Number(buffPayload.remainingRounds) || defaultRounds)
    : (hasActivePrev ? Math.max(defaultRounds, Number(prev.remainingRounds) || 0) : defaultRounds);
  const finalExtraArrows = (buffPayload && buffPayload.extraArrows !== undefined)
    ? (Number(buffPayload.extraArrows) || 0)
    : (hasActivePrev ? (Number(prev.extraArrows) || 0) : 0);

  saveState.nextRoundBuff = Object.assign(
    {
      teaId: '',
      teaName: '',
      swayMult: 1.0,
      qiRegenBonus: 0,
      critBonus: 0,
      mfBonus: 0,
      atkBonus: 0,
      armorPenBonus: 0,
      extraArrows: 0,
      resistBonus: 0,
      tempMaxHpBonus: 0
    },
    buffPayload || {},
    {
      extraArrows: finalExtraArrows,
      remainingRounds: finalRounds
    }
  );
  if (!(options && options.skipPersist)) {
    persistSave(saveState);
  }
  return saveState.nextRoundBuff;
}

function consumeRoundBuffAfterHunt(saveState) {
  const cur = saveState.nextRoundBuff;
  if (!cur || !cur.teaName) return;
  const rem = (Number(cur.remainingRounds) || 1) - 1;
  if (rem > 0) {
    cur.remainingRounds = rem;
  } else {
    saveState.nextRoundBuff = {
      teaId: '',
      teaName: '',
      swayMult: 1.0,
      qiRegenBonus: 0,
      critBonus: 0,
      mfBonus: 0,
      atkBonus: 0,
      armorPenBonus: 0,
      extraArrows: 0,
      resistBonus: 0,
      tempMaxHpBonus: 0,
      remainingRounds: 0
    };
  }
  persistSave(saveState);
}

function computeEffectiveStats(saveState) {
  StoryEngine.ensureBondSaveState(saveState);
  CharacterProgression.ensureProgressionState(saveState);
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const isNormal = saveState.difficulty === 'normal';
  const buff = saveState.nextRoundBuff || {};

  let atk = 8 + (Number(buff.atkBonus) || 0) + bondTotals.atk;
  let armorPen = (Number(buff.armorPenBonus) || 0) + bondTotals.armorPen;
  let extraArrows = (Number(buff.extraArrows) || 0) + bondTotals.extraArrows;
  let weakspotScale = bondTotals.weakspotScale;
  let mf = isNormal ? 0 : ((Number(buff.mfBonus) || 0) + bondTotals.mf);
  let bossTimeSave = 0;
  let stayExtend = 0;
  let drawSpeedBonus = 0;
  let equipCritBonus = 0;
  let bossDmgBonus = 0;
  let weakCritBonus = 0;
  let arrowRecoverChance = 0;
  let equipResist = 0;
  const legendaryEffects = {};
  const slotStates = {};

  for (let i = 0; i < EQUIPMENT_SLOTS.length; i += 1) {
    const slot = EQUIPMENT_SLOTS[i];
    const eq = saveState.equipped[slot];
    if (!eq) {
      slotStates[slot] = { item: null, sealed: false, attrSealed: false, sealReason: '' };
      continue;
    }
    const realmSealed = isNormal && eq.rarity !== 'white' && eq.rarity !== 'common';
    const reqCheck = CharacterProgression.checkItemRequirements(saveState, eq);
    const attrSealed = !reqCheck.met;
    const sealed = realmSealed || attrSealed;
    const sealReason = attrSealed ? reqCheck.shortReason : (realmSealed ? '凡尘境封印' : '');
    slotStates[slot] = { item: eq, sealed, attrSealed, sealReason };

    if (sealed) {
      // 封印态：魔法/精品/暗金词缀或属性不足古宝灵效暂封，若为主武器仅提供基础木弓保底拉力 12
      if (slot === 'mainHand') {
        atk += 12;
      }
      continue;
    }

    const st = eq.stats || {};
    atk += Number(st.atk) || 0;
    armorPen += Number(st.armorPen) || 0;
    extraArrows += Number(st.extraArrows) || 0;
    weakspotScale += Number(st.weakspotScale) || 0;
    equipResist += Number(st.allResist) || 0;
    if (!isNormal) {
      mf += Number(st.mf) || 0;
    }
    bossTimeSave += Number(st.bossTimeSave) || 0;
    stayExtend += Number(st.stayExtend) || 0;
    drawSpeedBonus += Number(st.drawSpeedBonus) || 0;
    equipCritBonus += Number(st.critBonus) || 0;
    bossDmgBonus += Number(st.bossDmgBonus) || 0;
    weakCritBonus += Number(st.weakCritBonus) || 0;
    arrowRecoverChance += Number(st.arrowRecoverChance) || 0;
    if (eq.legendaryEffectId) {
      legendaryEffects[eq.legendaryEffectId] = true;
    }
  }

  let charmMF = 0;
  let charmResist = 0;
  let charmShenfaBonus = 0;
  let charmQiRegenBonus = 0;
  if (saveState.charms) {
    const smalls = (saveState.charms.smallEquipped || []).slice(0, 8);
    const larges = (saveState.charms.largeEquipped || []).slice(0, 2);
    for (let i = 0; i < smalls.length; i += 1) {
      const ch = smalls[i];
      // 伴生灵珠全抗/身法/回气常驻生效；凡尘境护身符寻宝率仍封印归零
      charmResist += Number(ch.allResist) || 0;
      charmShenfaBonus += Number(ch.shenfaBonus) || 0;
      charmQiRegenBonus += Number(ch.qiRegenBonus) || 0;
      if (!isNormal) {
        charmMF += Number(ch.mf) || 0;
        atk += Number(ch.atk) || 0;
      }
    }
    for (let i = 0; i < larges.length; i += 1) {
      const ch = larges[i];
      charmResist += Number(ch.allResist) || 0;
      if (!isNormal) {
        charmMF += Number(ch.mf) || 0;
        armorPen += Number(ch.armorPen) || 0;
      }
    }
    if (!isNormal) {
      mf += charmMF;
    }
  }

  // 合并四维自由潜能、三周目抗性惩罚与御膳临时抗性/气血
  const progDerived = CharacterProgression.computeDerivedFromProgression(saveState, {
    equipResist,
    charmResist,
    charmShenfaBonus,
    buffResist: Number(buff.resistBonus) || 0,
    tempMaxHpBonus: Number(buff.tempMaxHpBonus) || 0
  });

  atk += progDerived.biliAtkBonus;
  drawSpeedBonus += progDerived.shenfaDrawBonus;
  weakspotScale += progDerived.shenfaWeakspotBonus;
  equipCritBonus += progDerived.shenfaCritBonus;
  if (!isNormal) {
    mf += progDerived.shenshiMfBonus + progDerived.paragonMfBonus + progDerived.permanentMfBonus;
  }

  const unlockedBestiary = (saveState.bestiary && saveState.bestiary.unlocked) || {};
  const activeCoating = (saveState.professions && saveState.professions.alchemy && saveState.professions.alchemy.activeCoating) || { id: '', name: '', element: '', charges: 0 };

  return {
    atk: Math.round(atk),
    armorPen: Math.round(armorPen),
    extraArrows: Math.round(extraArrows),
    weakspotScale: Math.min(0.85, Math.round(weakspotScale * 100) / 100),
    mf: Math.round(mf),
    charmMF: Math.round(charmMF),
    bossTimeSave: Math.min(2.8, Math.round(bossTimeSave * 100) / 100),
    stayExtend: Math.min(0.65, Math.round(stayExtend * 100) / 100),
    drawSpeedBonus: Math.min(0.60, Math.round(drawSpeedBonus * 100) / 100),
    bossDmgBonus: Math.min(1.20, Math.round(bossDmgBonus * 100) / 100),
    weakCritBonus: Math.min(1.50, Math.round(weakCritBonus * 100) / 100),
    arrowRecoverChance: Math.min(0.65, Math.round(arrowRecoverChance * 100) / 100),
    legendaryEffects,
    maxHp: progDerived.maxHp,
    qiCap: (saveState.qiCap || 100) + bondTotals.qiCapBonus + progDerived.shenshiQiBonus,
    swayMult: Math.round(((Number(buff.swayMult) || 1.0) * bondTotals.swayMultFactor) * 1000) / 1000,
    qiRegenBonus: Math.round(((Number(buff.qiRegenBonus) || 0) + bondTotals.qiRegenBonus + charmQiRegenBonus) * 10) / 10,
    critBonus: Math.round(((Number(buff.critBonus) || 0) + bondTotals.critBonus + equipCritBonus) * 100) / 100,
    windDriftReduction: bondTotals.windDriftReduction,
    eliteSpawnWeightMult: bondTotals.eliteSpawnWeightMult,
    armoryDiscount: bondTotals.armoryDiscount,
    smithGoldDiscount: bondTotals.smithGoldDiscount,
    bestiaryUnlockedMap: unlockedBestiary,
    slotStates,
    charmsSealed: isNormal,
    // v2.0 暗黑养成与三周目抗性面板
    level: progDerived.level,
    unspentPoints: progDerived.unspentPoints,
    attrs: progDerived.attrs,
    staggerBreak: progDerived.staggerBreak,
    staggerResist: progDerived.staggerResist,
    elemDmgBonus: progDerived.elemDmgBonus,
    netResist: progDerived.netResist,
    resistPenalty: progDerived.resistPenalty,
    resistDamageMult: progDerived.resistDamageMult,
    chillSlowAmplifier: progDerived.chillSlowAmplifier,
    paragonPoints: progDerived.paragonPoints,
    titleUnlocked: progDerived.titleUnlocked,
    titleName: progDerived.titleName,
    activeCoating
  };
}

/**
 * 护身符专袋管理（上限：8格小符 SC + 2格大符 BC，满配 68% MF）
 */
function equipCharmFromStash(saveState, charmId) {
  const stash = saveState.charms.stash || [];
  const idx = stash.findIndex((c) => c.charmId === charmId);
  if (idx === -1) return { ok: false, message: '未找到该护身符' };

  const charm = stash[idx];
  if (charm.charmType === 'small_charm') {
    if (saveState.charms.smallEquipped.length >= 8) {
      return { ok: false, message: '小护身符槽已满（上限8格），请先卸下一枚' };
    }
    stash.splice(idx, 1);
    saveState.charms.smallEquipped.push(charm);
  } else {
    if (saveState.charms.largeEquipped.length >= 2) {
      return { ok: false, message: '大护身符槽已满（上限2格），请先卸下一枚' };
    }
    stash.splice(idx, 1);
    saveState.charms.largeEquipped.push(charm);
  }
  persistSave(saveState);
  return { ok: true, message: `已装入【${charm.name}】` };
}

function unequipCharm(saveState, charmId) {
  if (Array.isArray(saveState.charms.stash) && saveState.charms.stash.length >= MAX_CHARM_STASH) {
    return false;
  }
  let idx = saveState.charms.smallEquipped.findIndex((c) => c.charmId === charmId);
  if (idx !== -1) {
    const [removed] = saveState.charms.smallEquipped.splice(idx, 1);
    saveState.charms.stash.push(removed);
    persistSave(saveState);
    return true;
  }
  idx = saveState.charms.largeEquipped.findIndex((c) => c.charmId === charmId);
  if (idx !== -1) {
    const [removed] = saveState.charms.largeEquipped.splice(idx, 1);
    saveState.charms.stash.push(removed);
    persistSave(saveState);
    return true;
  }
  return false;
}

/**
 * 郑屠户一键卖野味（默认保留药材蛇胆/熊胆供白鹤药篓服食二选一）
 */
function sellAllMeats(saveState) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  let earned = 0;
  let soldCount = 0;
  const keys = Object.keys(saveState.materials || {});
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    const qty = Number(saveState.materials[k]) || 0;
    const cfg = prices[k];
    if (qty > 0 && cfg && cfg.category === 'meat') {
      earned += qty * cfg.sellPrice;
      soldCount += qty;
      delete saveState.materials[k];
    }
  }
  if (earned > 0) {
    earned = Math.round(earned * (1 + (bondTotals.meatSellBonusPct || 0)));
    saveState.gold += earned;
    persistSave(saveState);
  }
  return { earned, soldCount };
}

/**
 * 白鹤药篓：蛇胆/熊胆支持“服食永久涨丹田内力上限”或“卖钱”二选一
 */
function useOrSellHerb(saveState, herbId, mode) {
  const qty = Number(saveState.materials[herbId]) || 0;
  if (qty <= 0) return { ok: false, message: '行囊中暂无此药胆' };
  const cfg = (DataRegistry.getEquipmentSeed().lootPrices || {})[herbId];
  if (!cfg) return { ok: false, message: '未知药材' };

  saveState.materials[herbId] = qty - 1;
  if (saveState.materials[herbId] <= 0) {
    delete saveState.materials[herbId];
  }

  if (mode === 'consume_qi') {
    const addQi = Number(cfg.qiCapBonus) || 8;
    saveState.qiCap = (saveState.qiCap || 100) + addQi;
    persistSave(saveState);
    return { ok: true, message: `服食【${cfg.name}】，丹田内力上限永久 +${addQi}（当前 ${saveState.qiCap}）！` };
  }

  saveState.gold += cfg.sellPrice;
  persistSave(saveState);
  return { ok: true, message: `售出【${cfg.name}】，获得 ${cfg.sellPrice} 猎金！` };
}

/**
 * 苏月娘御膳冰窖：写入跨游戏共享协议 guofeng_matrix_save_v1
 * 标准字段：{ itemId, name, qty, rarity, sourceGame: "shanhai_archery", updatedAt }
 */
function loadMatrixIceCellar() {
  const list = PlatformAdapter.getStorage(ReleaseConfig.MATRIX_SAVE_KEY, []);
  return Array.isArray(list) ? list : [];
}

function depositMeatsToIceCellar(saveState, specificItemId) {
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  const cellar = loadMatrixIceCellar();
  const nowIso = PlatformAdapter.getBeijingIsoNow();
  let movedTotal = 0;

  const keys = specificItemId ? [specificItemId] : Object.keys(saveState.materials || {});
  for (let i = 0; i < keys.length; i += 1) {
    const itemId = keys[i];
    const qty = Number(saveState.materials[itemId]) || 0;
    const cfg = prices[itemId];
    if (qty <= 0 || !cfg || cfg.category !== 'meat') continue;

    let entry = cellar.find((row) => row.itemId === itemId && row.sourceGame === 'shanhai_archery');
    if (!entry) {
      entry = {
        itemId,
        name: cfg.name,
        qty: 0,
        rarity: cfg.rarity || 'common',
        sourceGame: 'shanhai_archery',
        updatedAt: nowIso
      };
      cellar.push(entry);
    }
    entry.qty += qty;
    entry.updatedAt = nowIso;
    movedTotal += qty;
    delete saveState.materials[itemId];
  }

  if (movedTotal > 0) {
    PlatformAdapter.setStorage(ReleaseConfig.MATRIX_SAVE_KEY, cellar);
    persistSave(saveState);
  }

  return { movedTotal, cellar };
}

/**
 * 江畔渔翁·古渡鱼篓：
 * 1. 用狩猎副产兑换行军鱼干茶韵增益（下一局生效）
 * 2. 将特产饵料按 guofeng_matrix_save_v1 契约写入共享存储（sourceGame: "shanhai_archery"），联动《黄河古渡垂钓》
 */
function exchangeFishJerkyBuff(saveState, jerkyId) {
  const fishery = (DataRegistry.getDialogues() && DataRegistry.getDialogues().riverFisherFishery) || {};
  const recipe = (fishery.jerkyRecipes || []).find((r) => r.id === jerkyId);
  if (!recipe) return { ok: false, message: '未找到该行军鱼干配方' };

  const haveQty = Number(saveState.materials[recipe.costItemId]) || 0;
  if (haveQty < recipe.costQty) {
    return {
      ok: false,
      message: `【${recipe.costItemName}】不足（需 ${recipe.costQty} 份，当前 ${haveQty} 份）`
    };
  }

  saveState.materials[recipe.costItemId] = haveQty - recipe.costQty;
  if (saveState.materials[recipe.costItemId] <= 0) {
    delete saveState.materials[recipe.costItemId];
  }

  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const mergedEffects = Object.assign({}, recipe.effects);
  mergedEffects.atkBonus = (Number(mergedEffects.atkBonus) || 0) + (bondTotals.jerkyBonusAtk || 0);
  applyNextRoundBuff(
    saveState,
    Object.assign(
      {
        teaId: recipe.id,
        teaName: recipe.name
      },
      mergedEffects
    )
  );
  return {
    ok: true,
    recipe,
    message: `渔翁炙好【${recipe.name}】，下一局出猎茶韵增益已备妥！`
  };
}

function craftAndDepositRiverBait(saveState, baitRecipeId, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const fishery = (DataRegistry.getDialogues() && DataRegistry.getDialogues().riverFisherFishery) || {};
  const recipe = (fishery.baitRecipes || []).find((r) => r.id === baitRecipeId);
  if (!recipe) return { ok: false, message: '未找到该古渡钓饵秘方' };

  const haveQty = Number(saveState.materials[recipe.costItemId]) || 0;
  if (haveQty < recipe.costQty) {
    return {
      ok: false,
      message: `【${recipe.costItemName}】不足（需 ${recipe.costQty} 份，当前 ${haveQty} 份）`
    };
  }

  saveState.materials[recipe.costItemId] = haveQty - recipe.costQty;
  if (saveState.materials[recipe.costItemId] <= 0) {
    delete saveState.materials[recipe.costItemId];
  }

  const critDouble = bondTotals.baitDoubleChance > 0 && rand() < bondTotals.baitDoubleChance;
  const finalQty = critDouble ? recipe.outputQty * 2 : recipe.outputQty;

  const matrixList = loadMatrixIceCellar();
  const nowIso = PlatformAdapter.getBeijingIsoNow();
  let entry = matrixList.find((row) => row.itemId === recipe.outputBaitId && row.sourceGame === 'shanhai_archery');
  if (!entry) {
    entry = {
      itemId: recipe.outputBaitId,
      name: recipe.outputName,
      qty: 0,
      rarity: recipe.rarity || 'magic',
      sourceGame: 'shanhai_archery',
      updatedAt: nowIso
    };
    matrixList.push(entry);
  }
  entry.qty += finalQty;
  entry.updatedAt = nowIso;

  PlatformAdapter.setStorage(ReleaseConfig.MATRIX_SAVE_KEY, matrixList);
  persistSave(saveState);
  return {
    ok: true,
    critDouble,
    addedQty: finalQty,
    baitId: recipe.outputBaitId,
    matrixList,
    message: critDouble
      ? `渔翁巧手暴击双倍！揉制【${recipe.outputName}】×${finalQty} 封入共享鱼篓！`
      : `揉制【${recipe.outputName}】×${finalQty} 封入共享鱼篓，可赴《黄河古渡垂钓》直接开竿！`
  };
}

function depositBaitsToMatrix(saveState, specificItemId) {
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  const matrixList = loadMatrixIceCellar();
  const nowIso = PlatformAdapter.getBeijingIsoNow();
  let movedTotal = 0;

  const keys = specificItemId ? [specificItemId] : Object.keys(saveState.materials || {});
  for (let i = 0; i < keys.length; i += 1) {
    const itemId = keys[i];
    const qty = Number(saveState.materials[itemId]) || 0;
    const cfg = prices[itemId];
    if (qty <= 0 || !cfg || cfg.category !== 'bait') continue;

    let entry = matrixList.find((row) => row.itemId === itemId && row.sourceGame === 'shanhai_archery');
    if (!entry) {
      entry = {
        itemId,
        name: cfg.name,
        qty: 0,
        rarity: cfg.rarity || 'magic',
        sourceGame: 'shanhai_archery',
        updatedAt: nowIso
      };
      matrixList.push(entry);
    }
    entry.qty += qty;
    entry.updatedAt = nowIso;
    movedTotal += qty;
    delete saveState.materials[itemId];
  }

  if (movedTotal > 0) {
    PlatformAdapter.setStorage(ReleaseConfig.MATRIX_SAVE_KEY, matrixList);
    persistSave(saveState);
  }
  return { movedTotal, matrixList };
}

/**
 * 铁手老胡铁匠铺：拆解蓝黄暗金装备得玄铁精粹 + 高级图纸合成
 */
function getEffectiveBlueprintGoldCost(saveState, rawGoldCost) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const disc = bondTotals.smithGoldDiscount || 0;
  return Math.max(1, Math.round((Number(rawGoldCost) || 0) * (1 - disc)));
}

function salvageBagEquipment(saveState, instanceId) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const idx = saveState.bagEquipment.findIndex((it) => it.instanceId === instanceId);
  if (idx === -1) return { ok: false, message: '未找到待拆解装备' };
  const item = saveState.bagEquipment[idx];
  const conv = getEquipmentConvertValue(item);
  const essenceGain = conv.essence + (bondTotals.salvageBonusEssence || 0);
  const goldGain = conv.gold;
  const ironGain = conv.iron || 1;
  saveState.bagEquipment.splice(idx, 1);
  saveState.essence = (saveState.essence || 0) + essenceGain;
  saveState.gold += goldGain;
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  saveState.materials.refined_iron = (Number(saveState.materials.refined_iron) || 0) + ironGain;
  persistSave(saveState);
  return {
    ok: true,
    essenceGain,
    goldGain,
    ironGain,
    message: `熔炼【${item.name}】，得猎金 +${goldGain}、精铁 ×${ironGain}、玄铁精粹 ×${essenceGain}`
  };
}

/**
 * 行囊一键熔炼多余未穿戴的凡品（白装）与灵品（蓝装），保留所有珍品（亮黄）与古宝传奇（暗金）
 */
function bulkSalvageCommonAndMagic(saveState) {
  if (!saveState || !Array.isArray(saveState.bagEquipment)) {
    return { ok: false, salvagedCount: 0, goldGain: 0, ironGain: 0, essenceGain: 0, message: '行囊暂无可熔炼器械' };
  }
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const kept = [];
  let salvagedCount = 0;
  let goldGain = 0;
  let ironGain = 0;
  let essenceGain = 0;

  for (let i = 0; i < saveState.bagEquipment.length; i += 1) {
    const it = saveState.bagEquipment[i];
    const r = it && it.rarity;
    if (!r || r === 'white' || r === 'common' || r === 'magic') {
      const conv = getEquipmentConvertValue(it);
      salvagedCount += 1;
      goldGain += conv.gold;
      ironGain += conv.iron || 1;
      essenceGain += conv.essence + (bondTotals.salvageBonusEssence || 0);
    } else {
      kept.push(it);
    }
  }

  if (salvagedCount === 0) {
    return {
      ok: false,
      salvagedCount: 0,
      goldGain: 0,
      ironGain: 0,
      essenceGain: 0,
      remainingCount: kept.length,
      message: '行囊中暂无闲置凡品或灵品器械可熔炼'
    };
  }

  saveState.bagEquipment = kept;
  saveState.gold = (Number(saveState.gold) || 0) + goldGain;
  saveState.essence = (Number(saveState.essence) || 0) + essenceGain;
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  saveState.materials.refined_iron = (Number(saveState.materials.refined_iron) || 0) + ironGain;
  persistSave(saveState);

  return {
    ok: true,
    salvagedCount,
    goldGain,
    ironGain,
    essenceGain,
    remainingCount: kept.length,
    message: `一键熔炼 ${salvagedCount} 件凡/灵品，得猎金 +${goldGain}、精铁 ×${ironGain}、玄铁精粹 ×${essenceGain}！`
  };
}

function recordBossKillPity(saveState, droppedLegendary) {
  if (!saveState || typeof saveState !== 'object') return 0;
  if (!saveState.statsRecord || typeof saveState.statsRecord !== 'object') {
    saveState.statsRecord = {};
  }
  if (droppedLegendary) {
    saveState.statsRecord.bossKillsSinceLegendary = 0;
  } else {
    saveState.statsRecord.bossKillsSinceLegendary = Math.max(0, Math.floor(Number(saveState.statsRecord.bossKillsSinceLegendary) || 0)) + 1;
  }
  persistSave(saveState);
  return saveState.statsRecord.bossKillsSinceLegendary;
}

function craftFromBlueprint(saveState, blueprintId, bonusForgedMeta) {
  if (!(saveState.unlockedBlueprints || []).includes(blueprintId)) {
    return { ok: false, message: '尚未猎获该锻造图谱' };
  }
  const bp = (DataRegistry.getEquipmentSeed().blueprints || []).find((b) => b.blueprintId === blueprintId);
  if (!bp) return { ok: false, message: '图谱不存在' };

  const effGoldCost = getEffectiveBlueprintGoldCost(saveState, bp.goldCost);
  if ((saveState.essence || 0) < bp.essenceCost) {
    return { ok: false, message: `玄铁精粹不足（需 ${bp.essenceCost}，当前 ${saveState.essence || 0}）` };
  }
  if (saveState.gold < effGoldCost) {
    return { ok: false, message: `猎金不足（需 ${effGoldCost}，当前 ${saveState.gold}）` };
  }

  saveState.essence -= bp.essenceCost;
  saveState.gold -= effGoldCost;

  const finalStats = Object.assign({}, bp.craftedItem.stats);
  let finalName = bp.craftedItem.name;
  let forgedTag = '';
  const extraAffixes = [];
  if (bonusForgedMeta && bonusForgedMeta.bonusStats) {
    const bKeys = Object.keys(bonusForgedMeta.bonusStats);
    for (let i = 0; i < bKeys.length; i += 1) {
      const k = bKeys[i];
      finalStats[k] = Math.round(((finalStats[k] || 0) + bonusForgedMeta.bonusStats[k]) * 100) / 100;
    }
    if (bonusForgedMeta.prefixLabel) {
      finalName = `${bonusForgedMeta.prefixLabel}·${finalName}`;
      forgedTag = bonusForgedMeta.gradeLabel || '';
    }
    if (bonusForgedMeta.grade === 'master') {
      finalStats.bossDmgBonus = Math.round(((finalStats.bossDmgBonus || 0) + 0.16) * 100) / 100;
      finalStats.weakCritBonus = Math.round(((finalStats.weakCritBonus || 0) + 0.20) * 100) / 100;
      extraAffixes.push(
        { key: 'bossDmgBonus', label: '首领增伤', value: 0.16, text: '首领增伤+16%' },
        { key: 'weakCritBonus', label: '弱点暴伤', value: 0.20, text: '弱点暴伤+20%' }
      );
    }
  }

  const crafted = {
    instanceId: `craft_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
    templateId: bp.blueprintId,
    name: finalName,
    slot: bp.craftedItem.slot,
    subType: bp.craftedItem.subType,
    rarity: bp.craftedItem.rarity,
    rarityTier: bp.craftedItem.rarity || 'rare',
    qualityLabel: '珍品',
    affixes: extraAffixes,
    stats: finalStats,
    forgedGrade: forgedTag
  };
  const bagRes = addEquipmentToBag(saveState, crafted);
  persistSave(saveState);
  const suffix = bagRes.notice ? `（${bagRes.notice}）` : '';
  return {
    ok: true,
    crafted,
    spentGold: effGoldCost,
    overflowNotice: bagRes.notice,
    message: `老胡重锤出炉：【${crafted.name}】已收入行囊！${suffix}`
  };
}

function claimOfflineHerbGarden(saveState) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const yieldMult = bondTotals.herbYieldMult || 1.0;
  const now = Date.now();
  const last = (saveState.herbGarden && saveState.herbGarden.lastClaimMs) || (now - 15 * 60 * 1000);
  const elapsedMinutes = Math.max(0, Math.floor((now - last) / 60000));
  if (elapsedMinutes < 2) {
    return { ok: false, message: '药圃晨露尚在凝结，每满2分钟即可采收一次灵草津贴。' };
  }
  const cappedMin = Math.min(240, elapsedMinutes);
  const goldGain = Math.round(Math.max(8, Math.min(96, Math.floor(cappedMin * 0.8) + 6)) * yieldMult);
  const arrowsGain = Math.round(Math.max(3, Math.min(18, Math.floor(cappedMin / 10) + 3)) * yieldMult);
  saveState.gold += goldGain;
  saveState.arrows += arrowsGain;
  saveState.herbGarden.lastClaimMs = now;
  saveState.herbGarden.totalClaims = (saveState.herbGarden.totalClaims || 0) + 1;
  persistSave(saveState);
  return {
    ok: true,
    goldGain,
    arrowsGain,
    minutes: cappedMin,
    message: `采收白芷药圃晨露（累积 ${cappedMin} 分钟）：换得猎金 +${goldGain}、草药浸羽箭 +${arrowsGain}！`
  };
}

/**
 * 营地免费补满基础羽箭（保底补齐至 30 支，防止新手空筒卡死）
 */
function refillCampBaseArrows(saveState, minBase) {
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, added: 0, arrows: 0, message: '存档异常，暂无法补箭' };
  }
  const target = Math.max(30, Math.floor(Number(minBase) || 30));
  const cur = Math.max(0, Math.floor(Number(saveState.arrows) || 0));
  if (cur >= target) {
    return {
      ok: false,
      added: 0,
      arrows: cur,
      message: '当前箭囊羽箭充沛，无需免费补给'
    };
  }
  const added = target - cur;
  saveState.arrows = target;
  persistSave(saveState);
  return {
    ok: true,
    added,
    arrows: target,
    message: `已在青松村箭架免费补足 ${added} 支羽箭，现共 ${target} 支！`
  };
}

/**
 * 「初入山海·新手大礼包」原子领取闭环（单存档限领 1 次，持久化 newbieGiftClaimed: true）
 * 奖励：精铁羽箭 ×50、猎金 ×300、破甲灵箭 ×10、初级护身灵符 ×1、晨露疗伤散 ×2
 */
function claimNewbieGift(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, alreadyClaimed: false, message: '存档尚未就绪，稍后再试' };
  }
  if (saveState.newbieGiftClaimed === true) {
    return {
      ok: false,
      alreadyClaimed: true,
      message: '初入山海新手大礼包已领取，单存档限领一次'
    };
  }
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }

  saveState.arrows = Math.max(0, Math.floor(Number(saveState.arrows) || 0)) + 50;
  saveState.gold = Math.max(0, Math.floor(Number(saveState.gold) || 0)) + 300;
  saveState.materials.arrow_armor_pierce = (Number(saveState.materials.arrow_armor_pierce) || 0) + 10;
  saveState.materials.herb_morning_dew = (Number(saveState.materials.herb_morning_dew) || 0) + 2;

  const starterCharm = {
    charmId: 'newbie_starter_charm_01',
    charmType: 'small_charm',
    name: '初级护身灵符',
    rarity: 'magic',
    mf: 5,
    atk: 3
  };
  addCharmToStash(saveState, starterCharm);

  saveState.newbieGiftClaimed = true;
  persistSave(saveState);

  return {
    ok: true,
    alreadyClaimed: false,
    rewards: {
      arrows: 50,
      gold: 300,
      arrow_armor_pierce: 10,
      starterCharm: 1,
      herb_morning_dew: 2
    },
    message: '已收入行囊：精铁羽箭五十、猎金三百、破甲灵箭十、初级护身灵符一、晨露疗伤散二！'
  };
}

module.exports = {
  EQUIPMENT_SLOTS,
  MAX_BAG_EQUIPMENT,
  MAX_CHARM_STASH,
  PERSIST_WARN_COOLDOWN_MS,
  TOWER_DAILY_LIMIT,
  CLOCK_BACKWARD_TOLERANCE_MS,
  createMulberry32,
  fnv1aHash32,
  murmur3Mix32,
  buildCanonicalTowerSigPayload,
  createDefaultTowerState,
  computeTowerIntegrityHash,
  syncTowerRunSnapshot,
  verifyTowerIntegrity,
  verifyProgressionIntegrity,
  getEffectiveBagCap,
  getEffectiveCharmStashCap,
  getTowerRemainingRuns,
  isTowerUnlocked,
  beginTowerRun,
  finishTowerRun,
  applyTowerEarlySlipRefund,
  resetTowerDailyQuotaForPreview,
  resetPersistWarnCooldown,
  addEquipmentToBag,
  addCharmToStash,
  enforceInventoryCaps,
  refundInFlightArrows,
  reserveHuntArrows,
  consumeInFlightArrow,
  addInFlightArrows,
  createDefaultSave,
  loadSave,
  persistSave,
  setDifficulty,
  validateSlotCompatibility,
  equipFromBag,
  unequipSlot,
  applyNextRoundBuff,
  consumeRoundBuffAfterHunt,
  computeEffectiveStats,
  getEffectiveBlueprintGoldCost,
  equipCharmFromStash,
  unequipCharm,
  sellAllMeats,
  useOrSellHerb,
  loadMatrixIceCellar,
  depositMeatsToIceCellar,
  exchangeFishJerkyBuff,
  craftAndDepositRiverBait,
  depositBaitsToMatrix,
  salvageBagEquipment,
  bulkSalvageCommonAndMagic,
  recordBossKillPity,
  craftFromBlueprint,
  claimOfflineHerbGarden,
  refillCampBaseArrows,
  claimNewbieGift
};
