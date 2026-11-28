const PlatformAdapter = require('./PlatformAdapter');
const DataRegistry = require('./DataRegistry');
const ReleaseConfig = require('./ReleaseConfig');
const StoryEngine = require('./StoryEngine');
const CharacterProgression = require('./CharacterProgression');
const QuestEngine = require('./QuestEngine');
const CampProfessions = require('./CampProfessions');
const MartialArts = require('./MartialArts');

const CAMPFIRE_PATROL_MAX_HOURS = 12;
const CAMPFIRE_PATROL_MAX_MINUTES = CAMPFIRE_PATROL_MAX_HOURS * 60;

const EQUIPMENT_SLOTS = [
  'mainHand', 'offHand', 'head', 'amulet', 'chest', 'gloves', 'belt', 'ringLeft', 'ringRight', 'boots'
];
const SLOT_CN_NAMES = Object.freeze({
  mainHand: '正手弓弩',
  offHand: '副手箭袋',
  head: '头部冠胄',
  amulet: '颈部玉佩',
  chest: '胸部身甲',
  gloves: '手部护腕',
  belt: '腰部束带',
  ringLeft: '左扳指',
  ringRight: '右灵戒',
  boots: '脚部战靴'
});
const MAX_BAG_EQUIPMENT = 40;
const MAX_CHARM_STASH = 30;
const QIANKUN_TAB_CAPACITY = 60;
const MAX_QIANKUN_STASH = 240;
const PERSIST_WARN_COOLDOWN_MS = 4000;
const TOWER_DAILY_LIMIT = 3;
const CLOCK_BACKWARD_TOLERANCE_MS = 60 * 1000;
const SHADOW_SALT = 'shanhai_buzhou_shadow_v110';
const RARITY_RANK = {
  white: 1,
  common: 1,
  magic: 2,
  rare: 3,
  set: 4,
  unique: 5,
  legendary: 5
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

function getSaveBakKey() {
  return ReleaseConfig.LOCAL_SAVE_BAK_KEY || 'shanhai_archery_save_v1_bak';
}

const LEGACY_BOSS_STAGE_MAP = Object.freeze({
  iron_bear_king: 'forest_mist_s3',
  sky_eagle_king: 'snow_peak_s3',
  flame_yeti_king: 'shennong_gorge_s3'
});

function normalizeClearedStageKeys(rawKeys, statsRecord, towerState, shadowFirstClear) {
  const out = {};
  let migrated = false;
  if (rawKeys && typeof rawKeys === 'object' && !Array.isArray(rawKeys)) {
    const keys = Object.keys(rawKeys);
    for (let i = 0; i < keys.length; i += 1) {
      const k = String(keys[i] || '').trim();
      if (rawKeys[k] === true && /^[a-z0-9_]{2,48}$/.test(k)) {
        out[k] = true;
      }
    }
  }
  const addKey = (k) => {
    if (k && !out[k]) {
      out[k] = true;
      migrated = true;
    }
  };
  if (statsRecord && statsRecord.act1Stage3FirstCleared === true) {
    addKey('forest_mist_s3');
  }
  if (towerState && towerState.floor10FirstCleared === true) {
    addKey('tower_f10');
  }
  const defeated = statsRecord && Array.isArray(statsRecord.defeatedBossIds) ? statsRecord.defeatedBossIds : [];
  for (let i = 0; i < defeated.length; i += 1) {
    const mapped = LEGACY_BOSS_STAGE_MAP[defeated[i]];
    if (mapped) addKey(mapped);
  }
  if (shadowFirstClear && typeof shadowFirstClear === 'object') {
    if (shadowFirstClear.act1Stage3FirstCleared === true) addKey('forest_mist_s3');
    const sk = shadowFirstClear.clearedStageKeys;
    if (sk && typeof sk === 'object') {
      const skList = Object.keys(sk);
      for (let i = 0; i < skList.length; i += 1) {
        const k = String(skList[i] || '').trim();
        if (sk[k] === true && /^[a-z0-9_]{2,48}$/.test(k)) addKey(k);
      }
    }
  }
  return { keys: out, migrated };
}

function getSaveRev(saveObj) {
  if (!saveObj || typeof saveObj !== 'object' || !saveObj._saveMeta) return 0;
  return normNonNegInt(saveObj._saveMeta.rev);
}

function stampSaveMeta(saveObj, nowMs) {
  if (!saveObj || typeof saveObj !== 'object') return;
  const prevRev = getSaveRev(saveObj);
  saveObj._saveMeta = {
    rev: prevRev + 1,
    savedAtMs: typeof nowMs === 'number' && Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now(),
    schemaVersion: String(saveObj.schemaVersion || SAVE_SCHEMA_VERSION_V2),
    fnv1a: computeSaveFnv1aChecksum(saveObj)
  };
}

function writeTowerShadow(towerState, progState, extraShadow) {
  if (!towerState || typeof towerState !== 'object') return false;
  const sig = prepareTowerSignature(towerState);
  const prevRaw = PlatformAdapter.getStorage(ReleaseConfig.SHADOW_SAVE_KEY || 'shanhai_save_shadow_v1', null);
  let progShadow = null;
  if (progState && typeof progState === 'object') {
    const pCopy = JSON.parse(JSON.stringify(progState));
    pCopy.integritySig = CharacterProgression.computeProgressionIntegritySig(pCopy);
    progShadow = pCopy;
  } else if (prevRaw && prevRaw.progShadow && typeof prevRaw.progShadow === 'object') {
    progShadow = prevRaw.progShadow;
  }
  const ext = extraShadow || {};
  let martialShadow = (prevRaw && prevRaw.martialShadow) ? prevRaw.martialShadow : null;
  if (ext.martial && typeof ext.martial === 'object') {
    martialShadow = JSON.parse(JSON.stringify(ext.martial));
  }
  let campfireShadow = (prevRaw && prevRaw.campfireShadow) ? prevRaw.campfireShadow : null;
  if (ext.campfirePatrol && typeof ext.campfirePatrol === 'object') {
    campfireShadow = {
      lastClaimMs: normNonNegInt(ext.campfirePatrol.lastClaimMs),
      maxObservedMs: normNonNegInt(ext.campfirePatrol.maxObservedMs)
    };
  }
  let firstClearShadow = (prevRaw && prevRaw.firstClearShadow && typeof prevRaw.firstClearShadow === 'object')
    ? prevRaw.firstClearShadow
    : null;
  if (ext.statsRecord && typeof ext.statsRecord === 'object') {
    const normFc = normalizeClearedStageKeys(ext.statsRecord.clearedStageKeys, ext.statsRecord, towerState, firstClearShadow);
    firstClearShadow = {
      act1Stage3FirstCleared: Boolean(ext.statsRecord.act1Stage3FirstCleared || normFc.keys.forest_mist_s3),
      clearedStageKeys: normFc.keys
    };
  }
  let voucherShadow = (prevRaw && prevRaw.voucherShadow && typeof prevRaw.voucherShadow === 'object')
    ? prevRaw.voucherShadow
    : null;
  if (ext.rescueVoucher && typeof ext.rescueVoucher === 'object') {
    voucherShadow = {
      remaining: Math.min(1, normNonNegInt(ext.rescueVoucher.remaining)),
      totalConsumed: normNonNegInt(ext.rescueVoucher.totalConsumed)
    };
  }
  let recallShadow = (prevRaw && prevRaw.recallShadow && typeof prevRaw.recallShadow === 'object')
    ? prevRaw.recallShadow
    : null;
  if (ext.recallHooks && typeof ext.recallHooks === 'object') {
    recallShadow = {
      myMiniappClaimed: Boolean(ext.recallHooks.myMiniappClaimed),
      dailyChallengeDateKey: String(ext.recallHooks.dailyChallengeDateKey || ''),
      dailyChallengeCleared: Boolean(ext.recallHooks.dailyChallengeCleared),
      realAdErrorDateKey: String(ext.recallHooks.realAdErrorDateKey || ''),
      realAdErrorUsed: normNonNegInt(ext.recallHooks.realAdErrorUsed)
    };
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
    martialShadow,
    campfireShadow,
    firstClearShadow,
    voucherShadow,
    recallShadow,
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

function getEquipmentEvictScore(item) {
  return getEquipmentRank(item) + (item && item.locked ? 100 : 0);
}

const TAVERN_DAILY_FREE_TICKETS = 3, TAVERN_DAILY_HUNT_DROP_MAX = 2, TAVERN_DAILY_AD_REFILL_MAX = 2, TAVERN_TICKET_MAX = 30;
const TAVERN_MATERIAL_META = {
  relic_sunbow_shard_1: { name: '射日神弓残片·壹', rarity: 'unique', category: 'relic', desc: '射日神弓残片' },
  relic_sunbow_shard_2: { name: '射日神弓残片·贰', rarity: 'unique', category: 'relic', desc: '收藏我的小程序所赠射日神弓残片' },
  bp_tavern_magic: { name: '灵品器械图纸', rarity: 'magic', category: 'blueprint', desc: '铁匠铺灵品图纸' },
  bp_tavern_rare_shard: { name: '珍品器械残图', rarity: 'rare', category: 'blueprint', desc: '铁匠铺珍品残图' },
  bp_tavern_rare_master: { name: '宗师珍品器械整图', rarity: 'rare', category: 'blueprint', desc: '酒肆五重宗师整图' },
  forge_quench_essence: { name: '淬火锻造精华', rarity: 'rare', category: 'material', desc: '铁匠铺淬火秘料' },
  meat_roast_feast: { name: '山珍烤肉', rarity: 'common', category: 'meat', desc: '酒肆热炭山珍烤肉' }
};
const TAVERN_FORGE_RECIPES = [
  { id: 'tavern_forge_magic', name: '百炼灵品器械', desc: '图×1·精华×1·铁×8', rarity: 'magic', blueprintId: 'bp_tavern_magic', blueprintCost: 1, quenchCost: 1, ironCost: 8, bonusAtk: 10, bonusArmorPen: 4 },
  { id: 'tavern_forge_rare_shard', name: '残图熔铸珍品', desc: '残图×1·精华×3·铁×18', rarity: 'rare', blueprintId: 'bp_tavern_rare_shard', blueprintCost: 1, quenchCost: 3, ironCost: 18, bonusAtk: 22, bonusArmorPen: 8 },
  { id: 'tavern_forge_rare_master', name: '宗师整图百炼', desc: '整图×1·精华×5·铁×25', rarity: 'rare', blueprintId: 'bp_tavern_rare_master', blueprintCost: 1, quenchCost: 5, ironCost: 25, bonusAtk: 38, bonusArmorPen: 12, masterCraft: true }
];

function getMaterialMeta(itemId) {
  if (TAVERN_MATERIAL_META[itemId]) return Object.assign({ itemId }, TAVERN_MATERIAL_META[itemId]);
  const seed = DataRegistry.getEquipmentSeed() || {};
  const lp = (seed.lootPrices && seed.lootPrices[itemId]) || null;
  if (lp) {
    return {
      itemId,
      name: lp.name || '山海灵材',
      rarity: lp.rarity || 'common',
      category: lp.category || 'material',
      desc: lp.desc || '山海灵材'
    };
  }
  return {
    itemId,
    name: '山海灵材',
    rarity: 'common',
    category: 'material',
    desc: '山海行囊灵材'
  };
}

function isRingLikeItem(it) {
  if (!it || typeof it !== 'object') return false;
  const sub = String(it.subType || '').toLowerCase();
  if (sub === 'amulet' || sub === 'talisman' || sub === 'necklace') return false;
  return sub === 'ring' || it.slot === 'ringLeft' || it.slot === 'ringRight' || it.slot === 'ring';
}

function isAmuletLikeItem(it) {
  if (!it || typeof it !== 'object') return false;
  const sub = String(it.subType || '').toLowerCase();
  if (sub === 'amulet' || sub === 'talisman' || sub === 'necklace') return true;
  if (it.slot === 'amulet') return true;
  if (it.slot === 'ring' && /[佩链坠璜璎]/.test(String(it.name || ''))) return true;
  return false;
}

const SOCKET_ALLOWED_SLOTS = new Set(['mainHand', 'head', 'chest']);

function convertLegacyLegsNameToGloves(rawName) {
  const n = String(rawName || '护腕');
  if (n.includes('麒麟踏岳')) return n.replace(/(胫甲|护胫|护腿)/g, '护腕');
  if (n.includes('山鳞')) return n.replace(/(胫甲|护胫|护腿)/g, '射韝');
  if (/(胫甲|护胫|护腿)/.test(n)) return n.replace(/(胫甲|护胫|护腿)/g, '护腕');
  return n;
}

function normalizeEquipmentObject(it) {
  if (!it || typeof it !== 'object') return null;
  if (typeof it.name === 'string' && /^(百炼·){2,}/.test(it.name)) {
    it.name = it.name.replace(/^(百炼·)+/, '百炼·');
  }
  const wasLegs = it.slot === 'legs' || it.subType === 'legs';
  if (it.slot === 'weapon') it.slot = 'mainHand';
  else if (it.slot === 'armor') it.slot = 'chest';
  else if (it.slot === 'helm') it.slot = 'head';
  else if (it.slot === 'legs') it.slot = 'gloves';
  else if (it.slot === 'ring') {
    if (isAmuletLikeItem(it)) {
      it.slot = 'amulet';
      if (!it.subType || it.subType === 'talisman') it.subType = 'amulet';
    } else {
      it.slot = 'ringLeft';
      if (!it.subType) it.subType = 'ring';
    }
  }
  if (it.subType === 'armor') it.subType = 'chest';
  else if (it.subType === 'helm') it.subType = 'head';
  else if (it.subType === 'legs') it.subType = 'gloves';

  if (wasLegs) {
    it.name = convertLegacyLegsNameToGloves(it.name);
    if (it.templateId === 'base_scale_legs') it.templateId = 'base_scale_gloves';
    else if (it.templateId === 'u_qilin_legguards') it.templateId = 'u_qilin_bracers';
    it.migratedFromSlot = 'legs';
  }

  if (!it.uid) {
    it.uid = String(it.instanceId || `uid_${fnv1aUint32(JSON.stringify([it.templateId, it.name, it.slot]))}`);
  }
  if (!it.instanceId) {
    it.instanceId = it.uid;
  }

  if (!it.stats || typeof it.stats !== 'object') {
    it.stats = {};
  }
  if (it.stats.shaResist !== undefined) {
    const legacySha = Number(it.stats.shaResist) || 0;
    if (legacySha > 0) {
      it.stats.poisonResist = (Number(it.stats.poisonResist) || 0) + legacySha;
    }
    delete it.stats.shaResist;
  }
  if (it.stats.potionRows !== undefined) {
    delete it.stats.potionRows;
  }
  if (it.slot === 'belt') {
    if (!it.stats.maxHp && !it.stats.hpBonus && !it.stats.hp) {
      it.stats.maxHp = Math.max(15, Math.round(12 + (Number(it.reqLevel) || 1) * 1.2));
    }
    if (!it.stats.fhr) {
      it.stats.fhr = 10;
    }
  }
  if (Array.isArray(it.affixes)) {
    for (let ai = 0; ai < it.affixes.length; ai += 1) {
      const af = it.affixes[ai];
      if (af && af.key === 'shaResist') {
        const v = Number(af.value) || 0;
        af.key = 'poisonResist';
        af.label = '毒素抗性';
        af.text = `毒素抗性+${v}%`;
      }
    }
  }

  if (!SOCKET_ALLOWED_SLOTS.has(it.slot)) {
    it.maxSockets = 0;
    it.sockets = 0;
    if (Array.isArray(it.socketedGems)) it.socketedGems = [];
  } else {
    it.maxSockets = Math.min(1, Math.max(0, Math.floor(Number(it.maxSockets !== undefined ? it.maxSockets : (it.sockets || 0)) || 0)));
    it.sockets = Math.min(it.maxSockets, Math.max(0, Math.floor(Number(it.sockets) || 0)));
    if (!Array.isArray(it.socketedGems)) it.socketedGems = [];
  }

  if (it.reqLevel !== undefined) {
    it.reqLevel = Math.min(60, Math.max(1, Math.floor(Number(it.reqLevel) || 1)));
  }
  return it;
}

function migrateEquipped5To10(saveState) {
  if (!saveState || typeof saveState !== 'object') return { migrated: false, legsMigrated: false };
  let migrated = false;
  let legsMigrated = false;
  if (!saveState.equipped || typeof saveState.equipped !== 'object') {
    saveState.equipped = {};
    migrated = true;
  }
  if (!Array.isArray(saveState.bagEquipment)) {
    saveState.bagEquipment = [];
  }
  const rawEq = saveState.equipped;
  if (Object.prototype.hasOwnProperty.call(rawEq, 'weapon')) {
    if (rawEq.weapon && (!rawEq.mainHand || rawEq.mainHand.instanceId === 'starter_pine_bow')) rawEq.mainHand = rawEq.weapon;
    else if (rawEq.weapon) saveState.bagEquipment.unshift(normalizeEquipmentObject(rawEq.weapon));
    delete rawEq.weapon;
    migrated = true;
  }
  if (Object.prototype.hasOwnProperty.call(rawEq, 'armor')) {
    if (rawEq.armor && !rawEq.chest) rawEq.chest = rawEq.armor;
    else if (rawEq.armor) saveState.bagEquipment.unshift(normalizeEquipmentObject(rawEq.armor));
    delete rawEq.armor;
    migrated = true;
  }
  if (Object.prototype.hasOwnProperty.call(rawEq, 'helm')) {
    if (rawEq.helm && !rawEq.head) rawEq.head = rawEq.helm;
    else if (rawEq.helm) saveState.bagEquipment.unshift(normalizeEquipmentObject(rawEq.helm));
    delete rawEq.helm;
    migrated = true;
  }
  if (Object.prototype.hasOwnProperty.call(rawEq, 'legs')) {
    if (rawEq.legs && typeof rawEq.legs === 'object') {
      const convertedGloves = normalizeEquipmentObject(rawEq.legs);
      if (!rawEq.gloves) {
        rawEq.gloves = convertedGloves;
      } else {
        saveState.bagEquipment.unshift(convertedGloves);
      }
      legsMigrated = true;
    }
    delete rawEq.legs;
    migrated = true;
  }

  for (let i = 0; i < EQUIPMENT_SLOTS.length; i += 1) {
    const sl = EQUIPMENT_SLOTS[i];
    if (rawEq[sl] && typeof rawEq[sl] === 'object') {
      rawEq[sl] = normalizeEquipmentObject(rawEq[sl]);
    } else if (rawEq[sl] !== null) {
      rawEq[sl] = null;
    }
  }

  if (Object.prototype.hasOwnProperty.call(rawEq, 'ring')) {
    migrated = true;
    const legacyRing = rawEq.ring;
    delete rawEq.ring;
    if (legacyRing && typeof legacyRing === 'object') {
      normalizeEquipmentObject(legacyRing);
      if (isAmuletLikeItem(legacyRing)) {
        legacyRing.slot = 'amulet';
        if (!rawEq.amulet) rawEq.amulet = legacyRing;
        else saveState.bagEquipment.unshift(legacyRing);
      } else {
        legacyRing.slot = 'ringLeft';
        if (!rawEq.ringLeft) rawEq.ringLeft = legacyRing;
        else if (!rawEq.ringRight && (!rawEq.ringLeft || rawEq.ringLeft.uid !== legacyRing.uid)) rawEq.ringRight = legacyRing;
        else saveState.bagEquipment.unshift(legacyRing);
      }
    }
  }

  if (rawEq.ringLeft && rawEq.ringRight && rawEq.ringLeft.uid === rawEq.ringRight.uid) {
    rawEq.ringRight = null;
    migrated = true;
  }

  for (let bi = 0; bi < saveState.bagEquipment.length; bi += 1) {
    const bIt = saveState.bagEquipment[bi];
    if (bIt && (bIt.slot === 'legs' || bIt.subType === 'legs')) legsMigrated = true;
    normalizeEquipmentObject(bIt);
  }

  return { migrated, legsMigrated };
}

const SAVE_SCHEMA_VERSION_V2 = '2.1.0';

function computeSaveFnv1aChecksum(saveObj) {
  if (!saveObj || typeof saveObj !== 'object') return '00000000';
  const copy = Object.assign({}, saveObj);
  delete copy._saveMeta;
  delete copy._recoveredFromBak;
  delete copy._corruptRecoveryBlocked;
  delete copy._storageLoadStatus;
  return fnv1aHash32(JSON.stringify(copy));
}

const MIGRATIONS = Object.freeze([
  {
    id: 'v2_1_0_ten_slots_gloves_four_resists',
    targetVersion: SAVE_SCHEMA_VERSION_V2,
    apply(saveState) {
      const slotRes = migrateEquipped5To10(saveState);
      ensureQiankunStashState(saveState);
      if (saveState.activeShaPressurePct !== undefined) {
        if (typeof saveState.activeShaPressurePct === 'number' && saveState.activeRealmPenaltyPct === undefined) {
          saveState.activeRealmPenaltyPct = saveState.activeShaPressurePct;
        }
        delete saveState.activeShaPressurePct;
      }
      saveState.schemaVersion = SAVE_SCHEMA_VERSION_V2;
      return { migrated: true, legsMigrated: slotRes.legsMigrated };
    }
  }
]);

function runSaveMigrations(saveState, rawBeforeMigrate) {
  if (!saveState || typeof saveState !== 'object') return { migrated: false, legsMigrated: false, fnv1a: '00000000' };
  const curVer = String(saveState.schemaVersion || '1.0.0');
  let didMigrate = false;
  let legsMigrated = false;
  if (curVer !== SAVE_SCHEMA_VERSION_V2 || (saveState.equipped && (saveState.equipped.legs || saveState.equipped.helm || saveState.equipped.armor || saveState.equipped.weapon))) {
    if (rawBeforeMigrate && typeof rawBeforeMigrate === 'object') {
      const preBak = Object.assign({}, rawBeforeMigrate, {
        _preMigrationFnv1a: computeSaveFnv1aChecksum(rawBeforeMigrate)
      });
      PlatformAdapter.setStorage(getSaveBakKey(), preBak);
    }
    for (let i = 0; i < MIGRATIONS.length; i += 1) {
      const r = MIGRATIONS[i].apply(saveState);
      if (r && r.migrated) didMigrate = true;
      if (r && r.legsMigrated) legsMigrated = true;
    }
  }
  return { migrated: didMigrate, legsMigrated, fnv1a: computeSaveFnv1aChecksum(saveState) };
}

function createDefaultQiankunStash() {
  return {
    capacity: MAX_QIANKUN_STASH,
    tabCapacity: QIANKUN_TAB_CAPACITY,
    equipment: [],
    materials: [],
    treasures: [],
    charms: [],
    scrolls: []
  };
}

function ensureQiankunStashState(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return createDefaultQiankunStash();
  }
  if (!saveState.qiankunStash || typeof saveState.qiankunStash !== 'object') {
    saveState.qiankunStash = createDefaultQiankunStash();
  }
  const st = saveState.qiankunStash;
  st.capacity = MAX_QIANKUN_STASH;
  st.tabCapacity = QIANKUN_TAB_CAPACITY;
  const cleanEquipment = Array.isArray(st.equipment)
    ? st.equipment.filter((it) => it && typeof it === 'object' && it.instanceId).map((it) => normalizeEquipmentObject(Object.assign({}, it, {
      locked: Boolean(it.locked),
      stashKind: 'equipment'
    })))
    : [];
  const cleanMaterials = Array.isArray(st.materials)
    ? st.materials
      .filter((it) => it && typeof it === 'object' && it.itemId && normNonNegInt(it.qty) > 0)
      .map((it) => {
        const meta = getMaterialMeta(it.itemId);
        return {
          itemId: String(it.itemId),
          name: it.name || meta.name,
          qty: normNonNegInt(it.qty),
          rarity: it.rarity || meta.rarity,
          category: it.category || meta.category,
          stashKind: 'material'
        };
      })
    : [];
  const cleanTreasures = Array.isArray(st.treasures)
    ? st.treasures
      .filter((it) => it && typeof it === 'object' && (it.instanceId || it.charmId))
      .map((it) => {
        const kind = it.stashKind === 'charm' || (!it.instanceId && it.charmId) ? 'charm' : 'equipment';
        const copy = Object.assign({}, it, { locked: Boolean(it.locked), stashKind: kind });
        return kind === 'equipment' ? normalizeEquipmentObject(copy) : copy;
      })
    : [];
  const cleanCharms = Array.isArray(st.charms)
    ? st.charms.filter((it) => it && typeof it === 'object' && it.charmId)
    : [];
  const cleanScrolls = Array.isArray(st.scrolls)
    ? st.scrolls.filter((it) => it && typeof it === 'object' && (it.itemId || it.blueprintId || it.targetId))
    : [];

  let overflow = (cleanEquipment.length + cleanMaterials.length + cleanTreasures.length + cleanCharms.length + cleanScrolls.length) - MAX_QIANKUN_STASH;
  while (overflow > 0 && cleanEquipment.length > 0) { cleanEquipment.pop(); overflow -= 1; }
  while (overflow > 0 && cleanMaterials.length > 0) { cleanMaterials.pop(); overflow -= 1; }
  while (overflow > 0 && cleanTreasures.length > 0) { cleanTreasures.pop(); overflow -= 1; }

  st.equipment = cleanEquipment;
  st.materials = cleanMaterials;
  st.treasures = cleanTreasures;
  st.charms = cleanCharms;
  st.scrolls = cleanScrolls;
  return st;
}

function getQiankunStashSummary(saveState) {
  const st = ensureQiankunStashState(saveState);
  const equipmentCount = st.equipment.length;
  const materialsCount = st.materials.length;
  const treasuresCount = st.treasures.length;
  const charmsCount = st.charms.length;
  const scrollsCount = st.scrolls.length;
  const used = equipmentCount + materialsCount + treasuresCount + charmsCount + scrollsCount;
  return {
    capacity: MAX_QIANKUN_STASH,
    tabCapacity: QIANKUN_TAB_CAPACITY,
    used,
    remaining: Math.max(0, MAX_QIANKUN_STASH - used),
    equipmentCount,
    materialsCount,
    treasuresCount,
    charmsCount,
    scrollsCount
  };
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

  const { victimIdx, minVal } = findLowestOldestIndex(saveState.bagEquipment, getEquipmentEvictScore);
  if (getEquipmentEvictScore(newItem) < minVal) {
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
      const { victimIdx } = findLowestOldestIndex(saveState.bagEquipment, getEquipmentEvictScore);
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

function createDefaultCampfirePatrolState(nowMs) {
  const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  return {
    lastClaimMs: Math.max(0, ts - 30 * 60 * 1000),
    maxObservedMs: ts,
    totalGoldClaimed: 0,
    totalEssenceClaimed: 0,
    clockFrozen: false
  };
}

function ensureCampfirePatrolState(saveState, nowMs) {
  const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  if (!saveState || typeof saveState !== 'object') {
    return createDefaultCampfirePatrolState(ts);
  }
  const def = createDefaultCampfirePatrolState(ts);
  if (!saveState.campfirePatrol || typeof saveState.campfirePatrol !== 'object') {
    saveState.campfirePatrol = def;
  }
  const cp = saveState.campfirePatrol;
  cp.lastClaimMs = normNonNegInt(cp.lastClaimMs !== undefined ? cp.lastClaimMs : def.lastClaimMs);
  cp.maxObservedMs = Math.max(normNonNegInt(cp.maxObservedMs), cp.lastClaimMs);
  cp.totalGoldClaimed = normNonNegInt(cp.totalGoldClaimed);
  cp.totalEssenceClaimed = normNonNegInt(cp.totalEssenceClaimed);
  cp.clockFrozen = Boolean(cp.clockFrozen);
  return cp;
}

function createDefaultTavernState(ms) {
  const ts = typeof ms === 'number' && Number.isFinite(ms) ? ms : Date.now();
  return { dateKey: getBeijingDateKeyFromMs(ts), tickets: TAVERN_DAILY_FREE_TICKETS, dailyHuntDrops: 0, dailyAdRefills: 0, dailyGrandPrizeClaimed: false, totalRoundsPlayed: 0, totalStage5Clears: 0 };
}
function ensureTavernState(sv, ms) {
  const ts = typeof ms === 'number' && Number.isFinite(ms) ? ms : Date.now(), today = getBeijingDateKeyFromMs(ts);
  if (!sv || typeof sv !== 'object') return createDefaultTavernState(ts);
  const d = createDefaultTavernState(ts), r = (sv.tavern && typeof sv.tavern === 'object') ? sv.tavern : {};
  const cl = (v, mx) => Math.max(0, Math.min(mx, Math.floor(Number(v) || 0)));
  const st = { dateKey: (typeof r.dateKey === 'string' && r.dateKey.length >= 10) ? r.dateKey.slice(0, 10) : d.dateKey, tickets: cl(r.tickets !== undefined ? r.tickets : d.tickets, TAVERN_TICKET_MAX), dailyHuntDrops: cl(r.dailyHuntDrops, TAVERN_DAILY_HUNT_DROP_MAX), dailyAdRefills: cl(r.dailyAdRefills, TAVERN_DAILY_AD_REFILL_MAX), dailyGrandPrizeClaimed: r.dailyGrandPrizeClaimed === true, totalRoundsPlayed: Math.max(0, Math.floor(Number(r.totalRoundsPlayed) || 0)), totalStage5Clears: Math.max(0, Math.floor(Number(r.totalStage5Clears) || 0)) };
  if (!(sv.tower && sv.tower.clockFrozen) && today > st.dateKey) { st.dateKey = today; st.tickets = Math.max(TAVERN_DAILY_FREE_TICKETS, st.tickets); st.dailyHuntDrops = st.dailyAdRefills = 0; st.dailyGrandPrizeClaimed = false; }
  sv.tavern = st; return st;
}
function tryAwardBossTavernTicket(sv, rng, ms) {
  const st = ensureTavernState(sv, ms);
  if (st.dailyHuntDrops >= TAVERN_DAILY_HUNT_DROP_MAX) return { awarded: false, reason: 'daily_cap', tickets: st.tickets };
  if ((typeof rng === 'function' ? rng() : Math.random()) >= 0.35) return { awarded: false, reason: 'miss', tickets: st.tickets };
  st.dailyHuntDrops += 1; st.tickets = Math.min(TAVERN_TICKET_MAX, st.tickets + 1); persistSave(sv);
  return { awarded: true, tickets: st.tickets, dailyHuntDrops: st.dailyHuntDrops, message: `获赠【酒肆竹牌×1】（${st.tickets}枚）` };
}
function refillTavernTicketViaAd(sv, o0, cb0) {
  const o = o0 || {}, cb = typeof cb0 === 'function' ? cb0 : (() => {}), st = ensureTavernState(sv, o.nowMs);
  if (st.dailyAdRefills >= TAVERN_DAILY_AD_REFILL_MAX) { const f = { ok: false, reason: 'daily_ad_limit', tickets: st.tickets, message: '今日添酒已达上限' }; cb(f); return f; }
  require('./AdManager').showRewardedPlacement('tavern_refill_ticket', Object.assign({ saveState: sv, reasonLabel: '请掌柜添酒' }, o), (r) => {
    if (!r || r.rewarded !== true) { cb({ ok: false, reason: (r && r.reason) || 'ad_not_rewarded', tickets: st.tickets, message: (r && r.message) || '未发放竹牌' }); return; }
    st.dailyAdRefills = Math.min(TAVERN_DAILY_AD_REFILL_MAX, st.dailyAdRefills + 1); st.tickets = Math.min(TAVERN_TICKET_MAX, st.tickets + 1); persistSave(sv);
    cb({ ok: true, mode: r.mode || 'audit_safe_assist', noAdFallbackMode: Boolean(r.noAdFallbackMode), tickets: st.tickets, dailyAdRefills: st.dailyAdRefills, message: `掌柜添酒赠竹牌×1（${st.tickets}枚）` });
  });
  return true;
}
function craftFromTavernBlueprint(sv, rid, rng) {
  const rec = TAVERN_FORGE_RECIPES.find((r) => r.id === rid);
  if (!rec) return { ok: false, message: '配方不存在' };
  const m = sv.materials || (sv.materials = {}), bp = Math.floor(Number(m[rec.blueprintId]) || 0), q = Math.floor(Number(m.forge_quench_essence) || 0), fe = Math.floor(Number(m.refined_iron) || 0);
  if (bp < rec.blueprintCost || q < rec.quenchCost || fe < rec.ironCost) return { ok: false, message: '图纸、淬火精华或精铁不足' };
  const dec = (k, n) => { m[k] = (Math.floor(Number(m[k]) || 0)) - n; if (m[k] <= 0) delete m[k]; };
  dec(rec.blueprintId, rec.blueprintCost); dec('forge_quench_essence', rec.quenchCost); dec('refined_iron', rec.ironCost);
  const rty = rec.rarity === 'rare' ? 'rare' : 'magic', it = require('./LootEngine').generateEquipmentByRarity(rty, rty === 'rare' ? 'nightmare' : 'normal', null, rng);
  it.rarity = it.rarityTier = rty; it.qualityLabel = rty === 'rare' ? '珍品' : '灵品';
  delete it.legendaryEffectId; delete it.legendaryEffectName; delete it.legendaryEffectDesc;
  const s = it.stats = Object.assign({}, it.stats || {});
  s.atk = Math.round((Number(s.atk) || 0) + rec.bonusAtk); s.armorPen = Math.round((Number(s.armorPen) || 0) + rec.bonusArmorPen);
  if (rec.masterCraft) { it.name = `百炼宗师·${it.name}`; s.critBonus = Math.round(((Number(s.critBonus) || 0) + 0.14) * 100) / 100; s.bossDmgBonus = Math.round(((Number(s.bossDmgBonus) || 0) + 0.18) * 100) / 100; s.allMartialLevel = (Number(s.allMartialLevel) || 0) + 1; } else it.name = `酒肆秘锻·${it.name}`;
  const b = addEquipmentToBag(sv, it); persistSave(sv);
  const nt = b.notice ? '（' + b.notice + '）' : '';
  return { ok: true, crafted: it, recipeId: rec.id, message: `百炼成器：【${it.name}】入囊！${nt}` };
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
    stats: { atk: 18 }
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
    schemaVersion: SAVE_SCHEMA_VERSION_V2,
    heroId: 'hero_hunter',
    difficulty: 'normal',
    onboardingSeen: false,
    newbieGiftClaimed: false,
    prologueCompleted: false,
    gold: 85,
    arrows: 30,
    inFlightArrows: 0,
    essence: 2,
    qiCap: 100,
    progression: CharacterProgression.createDefaultProgressionState(),
    martial: MartialArts.createDefaultMartialState(),
    quests: QuestEngine.createDefaultQuestState(),
    professions: CampProfessions.createDefaultProfessionsState(nowMs),
    campfirePatrol: createDefaultCampfirePatrolState(nowMs),
    equipped: {
      mainHand: normalizeEquipmentObject(starterBow),
      offHand: normalizeEquipmentObject(starterQuiver),
      head: null,
      amulet: null,
      chest: null,
      gloves: null,
      belt: null,
      ringLeft: null,
      ringRight: null,
      boots: null
    },
    bagEquipment: [],
    qiankunStash: createDefaultQiankunStash(),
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
      tempMaxHpPct: 0,
      soupBuffName: '',
      remainingRounds: 0
    },
    campHealth: {
      hp: null,
      wounded: false,
      lastRegenAtMs: nowMs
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
      act1Stage3FirstCleared: false,
      clearedStageKeys: {}
    },
    dailyAssist: {
      dateKey: PlatformAdapter.getBeijingIsoNow().slice(0, 10),
      usedCount: 0,
      maxCount: ReleaseConfig.DAILY_FREE_ASSIST_MAX
    },
    tavern: createDefaultTavernState(nowMs),
    tower: createDefaultTowerState(nowMs),
    rescueVoucher: createDefaultRescueVoucherState(),
    recallHooks: createDefaultRecallHooksState(nowMs),
    settings: {
      muted: false,
      autoSmeltCommon: false
    }
  };
}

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
    migrated = true;
    towerMutated = true;
  }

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

  if (nowMs > watermark) {
    t.maxObservedEpochMs = nowMs;
    towerMutated = true;
  }
  if (nowMs >= watermark && t.clockFrozen) {
    t.clockFrozen = false;
    t.clockFrozenReason = '';
    towerMutated = true;
  }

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
  const progLevel = saveState && saveState.progression ? (Number(saveState.progression.level) || 1) : 1;
  return Boolean(
    progLevel >= 15 ||
    (saveState &&
      saveState.statsRecord &&
      (saveState.statsRecord.act1Stage3FirstCleared === true ||
        (Array.isArray(saveState.statsRecord.defeatedBossIds) && saveState.statsRecord.defeatedBossIds.includes('iron_bear_king'))))
  );
}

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

  const prevTowerSnapshot = (check.rolledBack || !preVerifyTower)
    ? JSON.parse(JSON.stringify(t))
    : preVerifyTower;
  const prevGold = saveState.gold;
  const prevEssence = saveState.essence;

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

  if (!p.integritySig && !pShadowValid && inv.valid) {
    p.integritySig = expectedSig;
    return { ok: true, tampered: false, rolledBack: false, migrated: true };
  }
  if (inv.valid && typeof CharacterProgression.isMatchingAnyLegacySig === 'function' && CharacterProgression.isMatchingAnyLegacySig(p)) {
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
    const totalExpected = (p.level - 1) * CharacterProgression.POINTS_PER_LEVEL + p.permanentQuestPoints;
    p.attrs = { bili: 15, shenfa: 15, gengu: 15, shenshi: 15 };
    p.unspentPoints = Math.min(CharacterProgression.MAX_TOTAL_ALLOCATABLE, totalExpected);
    CharacterProgression.prepareProgressionSignature(saveState);
    return { ok: true, tampered: true, rolledBack: true };
  }
  return { ok: true, tampered: false, rolledBack: false };
}

function verifyMartialAndCampfireIntegrity(saveState, nowMs, options) {
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, rolledBack: false };
  }
  const opts = options || {};
  const m = MartialArts.ensureMartialState(saveState);
  const cp = ensureCampfirePatrolState(saveState, nowMs);
  const shadow = readTowerShadow();
  let rolledBack = false;

  if (!opts.skipMartialRollback) {
    const inv = MartialArts.validateMartialInvariant(saveState);
    if (!inv.valid) {
      if (shadow && shadow.martialShadow && typeof shadow.martialShadow === 'object') {
        saveState.martial = JSON.parse(JSON.stringify(shadow.martialShadow));
        MartialArts.ensureMartialState(saveState);
      } else {
        saveState.martial = MartialArts.createDefaultMartialState();
      }
      rolledBack = true;
    } else if (shadow && shadow.martialShadow && typeof shadow.martialShadow === 'object') {
      const curPayload = MartialArts.buildCanonicalMartialPayload(saveState);
      const shPayload = MartialArts.buildCanonicalMartialPayload({ martial: shadow.martialShadow });
      if (curPayload !== shPayload) {
        saveState.martial = JSON.parse(JSON.stringify(shadow.martialShadow));
        MartialArts.ensureMartialState(saveState);
        rolledBack = true;
      }
    }
  }

  if (shadow && shadow.campfireShadow && typeof shadow.campfireShadow === 'object') {
    const shClaim = normNonNegInt(shadow.campfireShadow.lastClaimMs);
    const shMax = normNonNegInt(shadow.campfireShadow.maxObservedMs);
    if (cp.lastClaimMs < shClaim) {
      cp.lastClaimMs = shClaim;
      rolledBack = true;
    }
    if (cp.maxObservedMs < shMax) {
      cp.maxObservedMs = shMax;
      rolledBack = true;
    }
  }

  const watermark = Math.max(
    normNonNegInt(saveState.tower && saveState.tower.maxObservedEpochMs),
    normNonNegInt(cp.maxObservedMs)
  );
  if (watermark > 0 && nowMs + CLOCK_BACKWARD_TOLERANCE_MS < watermark) {
    cp.clockFrozen = true;
  } else {
    cp.clockFrozen = Boolean(saveState.tower && saveState.tower.clockFrozen);
    if (nowMs > cp.maxObservedMs) {
      cp.maxObservedMs = nowMs;
    }
  }
  const rawRvRem = normNonNegInt(saveState.rescueVoucher && saveState.rescueVoucher.remaining);
  const rv = ensureRescueVoucherState(saveState);
  if (rawRvRem > rv.remaining) {
    rolledBack = true;
  }
  if (shadow && shadow.voucherShadow && typeof shadow.voucherShadow === 'object') {
    const shRem = Math.min(1, normNonNegInt(shadow.voucherShadow.remaining));
    const shCons = normNonNegInt(shadow.voucherShadow.totalConsumed);
    if (rv.remaining > shRem || rv.totalConsumed < shCons) {
      rv.remaining = shRem;
      rv.totalConsumed = Math.max(rv.totalConsumed, shCons);
      rolledBack = true;
    }
  }
  const rh = ensureRecallHooksState(saveState, nowMs);
  if (shadow && shadow.recallShadow && typeof shadow.recallShadow === 'object') {
    if (shadow.recallShadow.myMiniappClaimed && !rh.myMiniappClaimed) {
      rh.myMiniappClaimed = true;
      rolledBack = true;
    }
    if (
      shadow.recallShadow.dailyChallengeCleared
      && shadow.recallShadow.dailyChallengeDateKey
      && rh.dailyChallengeDateKey === shadow.recallShadow.dailyChallengeDateKey
      && !rh.dailyChallengeCleared
    ) {
      rh.dailyChallengeCleared = true;
      rolledBack = true;
    }
    if (shadow.recallShadow.realAdErrorDateKey && rh.realAdErrorDateKey === shadow.recallShadow.realAdErrorDateKey) {
      const shErrUsed = normNonNegInt(shadow.recallShadow.realAdErrorUsed);
      if (rh.realAdErrorUsed < shErrUsed) {
        rh.realAdErrorUsed = shErrUsed;
        rolledBack = true;
      }
    }
  }
  return { ok: true, rolledBack, martial: m, campfirePatrol: cp };
}

function isValidSavePayload(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return (
    typeof v.schemaVersion === 'string'
    || typeof v.gold === 'number'
    || Boolean(v.statsRecord && typeof v.statsRecord === 'object' && !Array.isArray(v.statsRecord))
    || Boolean(v.equipped && typeof v.equipped === 'object' && !Array.isArray(v.equipped))
    || Boolean(v.tower && typeof v.tower === 'object' && !Array.isArray(v.tower))
  );
}

function loadSave(explicitNowMs) {
  const bakKey = getSaveBakKey();
  const primaryRes = typeof PlatformAdapter.getStorageResult === 'function'
    ? PlatformAdapter.getStorageResult(ReleaseConfig.LOCAL_SAVE_KEY)
    : { status: 'missing', value: PlatformAdapter.getStorage(ReleaseConfig.LOCAL_SAVE_KEY, null) };
  const bakRes = typeof PlatformAdapter.getStorageResult === 'function'
    ? PlatformAdapter.getStorageResult(bakKey)
    : { status: 'missing', value: PlatformAdapter.getStorage(bakKey, null) };
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const def = createDefaultSave();

  const primaryValid = primaryRes.status === 'valid' && isValidSavePayload(primaryRes.value);
  const bakValid = bakRes.status === 'valid' && isValidSavePayload(bakRes.value);
  const primaryMalformed = primaryRes.status === 'valid' && !primaryValid;
  const bakMalformed = bakRes.status === 'valid' && !bakValid;

  let saved = null;
  let recoveredFromBak = false;
  if (primaryValid && bakValid) {
    const pRev = getSaveRev(primaryRes.value);
    const bRev = getSaveRev(bakRes.value);
    if (pRev > 0 && bRev > pRev) {
      saved = bakRes.value;
      recoveredFromBak = true;
    } else {
      saved = primaryRes.value;
    }
  } else if (primaryValid) {
    saved = primaryRes.value;
  } else if (bakValid) {
    saved = bakRes.value;
    recoveredFromBak = true;
  }

  if (!saved || typeof saved !== 'object') {
    const hasCorruptOrIo = (
      primaryRes.status === 'corrupt'
      || primaryRes.status === 'io_error'
      || bakRes.status === 'corrupt'
      || bakRes.status === 'io_error'
      || primaryMalformed
      || bakMalformed
    );
    def.tower = createDefaultTowerState(nowMs);
    def.campfirePatrol = createDefaultCampfirePatrolState(nowMs);
    CharacterProgression.prepareProgressionSignature(def);
    if (hasCorruptOrIo) {
      def._corruptRecoveryBlocked = true;
      def._storageLoadStatus = primaryRes.status;
      return def;
    }
    stampSaveMeta(def, nowMs);
    const mainOk = PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, def);
    if (mainOk) {
      const bakOk = PlatformAdapter.setStorage(bakKey, def);
      const shadowOk = writeTowerShadow(def.tower, def.progression, {
        martial: def.martial,
        campfirePatrol: def.campfirePatrol,
        statsRecord: def.statsRecord,
        rescueVoucher: def.rescueVoucher,
        recallHooks: def.recallHooks
      });
      if (!bakOk || !shadowOk) {
        console.error('Warning: Initial save backup or shadow sync failed.');
      }
    }
    return def;
  }

  const shadowNow = readTowerShadow();
  const shadowFirstClear = shadowNow && shadowNow.firstClearShadow ? shadowNow.firstClearShadow : null;
  const hadProgression = Boolean(saved.progression && typeof saved.progression === 'object');
  const mergedStats = Object.assign(def.statsRecord, saved.statsRecord || {});
  if (!Array.isArray(mergedStats.defeatedBossIds)) {
    mergedStats.defeatedBossIds = [];
  }
  mergedStats.bossKillsSinceLegendary = Math.max(0, Math.floor(Number(mergedStats.bossKillsSinceLegendary) || 0));
  mergedStats.act1Stage3FirstCleared = mergedStats.act1Stage3FirstCleared === true;
  const fcNorm = normalizeClearedStageKeys(
    saved.statsRecord && saved.statsRecord.clearedStageKeys,
    mergedStats,
    saved.tower,
    shadowFirstClear
  );
  mergedStats.clearedStageKeys = fcNorm.keys;
  if (fcNorm.keys.forest_mist_s3 === true) {
    mergedStats.act1Stage3FirstCleared = true;
  }
  const mergedBestiary = Object.assign(
    { scrolls: {}, unlocked: {} },
    saved.bestiary || {},
    {
      scrolls: Object.assign({}, (saved.bestiary && saved.bestiary.scrolls) || {}),
      unlocked: Object.assign({}, (saved.bestiary && saved.bestiary.unlocked) || {})
    }
  );
  const rawSavedEq = (saved.equipped && typeof saved.equipped === 'object')
    ? Object.assign({}, saved.equipped)
    : {};
  if (Object.prototype.hasOwnProperty.call(rawSavedEq, 'weapon') && !Object.prototype.hasOwnProperty.call(rawSavedEq, 'mainHand')) {
    rawSavedEq.mainHand = rawSavedEq.weapon;
  }
  const outSave = Object.assign(def, saved, {
    schemaVersion: saved.schemaVersion || '1.0.0',
    equipped: Object.assign(def.equipped, rawSavedEq),
    materials: Object.assign({}, saved.materials || {}),
    charms: Object.assign(def.charms, saved.charms || {}),
    bonds: Object.assign({}, saved.bonds || {}),
    bestiary: mergedBestiary,
    nextRoundBuff: Object.assign(def.nextRoundBuff, saved.nextRoundBuff || {}),
    campHealth: Object.assign(def.campHealth, saved.campHealth || {}),
    herbGarden: Object.assign(def.herbGarden, saved.herbGarden || {}),
    campfirePatrol: Object.assign(createDefaultCampfirePatrolState(nowMs), saved.campfirePatrol || {}),
    statsRecord: mergedStats,
    tavern: Object.assign(createDefaultTavernState(nowMs), saved.tavern || {}),
    tower: Object.assign(createDefaultTowerState(nowMs), saved.tower || {}),
    rescueVoucher: Object.assign(createDefaultRescueVoucherState(), saved.rescueVoucher || {}),
    recallHooks: Object.assign(createDefaultRecallHooksState(nowMs), saved.recallHooks || {}),
    settings: Object.assign(def.settings, saved.settings || {})
  });
  outSave._recoveredFromBak = recoveredFromBak;
  outSave.newbieGiftClaimed = saved.newbieGiftClaimed === true;
  outSave.prologueCompleted = saved.prologueCompleted !== undefined
    ? saved.prologueCompleted === true
    : (Number(mergedStats && mergedStats.roundsPlayed) || 0) > 0;
  outSave.inFlightArrows = Math.max(0, Math.floor(Number(saved.inFlightArrows) || 0));
  const rawProgressionSnapshot = hadProgression ? JSON.parse(JSON.stringify(saved.progression)) : null;
  StoryEngine.ensureBondSaveState(outSave);
  const legacyDowngrade = CharacterProgression.downgradeLegacyProgressionIfNeeded(outSave, rawProgressionSnapshot);
  CharacterProgression.ensureProgressionState(outSave);
  MartialArts.ensureMartialState(outSave);
  if (legacyDowngrade.migrated && !MartialArts.validateMartialInvariant(outSave).valid) {
    outSave.martial = MartialArts.createDefaultMartialState();
  }
  QuestEngine.ensureQuestState(outSave);
  CampProfessions.ensureProfessionsState(outSave, nowMs);
  const slotMigration = runSaveMigrations(outSave, saved);
  ensureQiankunStashState(outSave);
  ensureCampfirePatrolState(outSave, nowMs);
  ensureTavernState(outSave, nowMs);
  ensureRescueVoucherState(outSave);
  ensureRecallHooksState(outSave, nowMs);

  const shadowForBackfill = readTowerShadow();
  let backfillMigrated = false;
  if (
    !shadowForBackfill
    || !shadowForBackfill.progShadow
    || (Number(shadowForBackfill.progShadow.level) || 1) < (Number(outSave.progression.level) || 1)
    || (!hadProgression)
  ) {
    const bf = CharacterProgression.backfillLegacyUnspentPoints(outSave);
    if (bf && bf.backfilled) backfillMigrated = true;
  }

  let v2Migrated = !hadProgression || legacyDowngrade.migrated || backfillMigrated;
  if (!hadProgression) {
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
  const extraIntegrity = verifyMartialAndCampfireIntegrity(outSave, nowMs, {
    skipMartialRollback: legacyDowngrade.migrated
  });
  const refundedArrows = refundInFlightArrows(outSave, { skipPersist: true });
  const capSweep = enforceInventoryCaps(outSave);
  if (
    recoveredFromBak ||
    fcNorm.migrated ||
    slotMigration.migrated ||
    backfillMigrated ||
    refundedArrows > 0 ||
    capSweep.convertedCount > 0 ||
    integrityRes.rolledBack ||
    integrityRes.migrated ||
    progCheck.rolledBack ||
    progCheck.migrated ||
    extraIntegrity.rolledBack ||
    !outSave.tower.integritySig ||
    !bakValid
  ) {
    stampSaveMeta(outSave, nowMs);
    const healedMain = PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, outSave);
    if (healedMain) {
      PlatformAdapter.setStorage(bakKey, outSave);
      writeTowerShadow(outSave.tower, outSave.progression, {
        martial: outSave.martial,
        campfirePatrol: outSave.campfirePatrol,
        statsRecord: outSave.statsRecord,
        rescueVoucher: outSave.rescueVoucher,
        recallHooks: outSave.recallHooks
      });
    }
  }
  return outSave;
}

function persistSave(saveState, opts) {
  if (saveState && saveState._corruptRecoveryBlocked && !(opts && opts.forceOverwriteCorrupt)) {
    console.error('Blocked persistSave: corrupt-recovery read-only mode active!');
    showThrottledStorageToast('本地存档异常保护中，已暂停覆写以防丢失历史记录');
    return false;
  }
  migrateEquipped5To10(saveState);
  ensureQiankunStashState(saveState);
  MartialArts.ensureMartialState(saveState);
  ensureCampfirePatrolState(saveState);
  ensureTavernState(saveState);
  ensureRescueVoucherState(saveState);
  ensureRecallHooksState(saveState);
  if (saveState && saveState.statsRecord) {
    const fcNorm = normalizeClearedStageKeys(
      saveState.statsRecord.clearedStageKeys,
      saveState.statsRecord,
      saveState.tower,
      null
    );
    saveState.statsRecord.clearedStageKeys = fcNorm.keys;
    if (fcNorm.keys.forest_mist_s3 === true) {
      saveState.statsRecord.act1Stage3FirstCleared = true;
    }
  }
  const capSweep = enforceInventoryCaps(saveState);
  if (saveState && saveState.tower) {
    prepareTowerSignature(saveState.tower);
  }
  if (saveState) {
    CharacterProgression.ensureProgressionState(saveState);
    CharacterProgression.prepareProgressionSignature(saveState);
    stampSaveMeta(saveState, Date.now());
  }
  const success = PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, saveState);
  if (!success) {
    console.error('Critical: Failed to persist save!');
    showThrottledStorageToast('本地存储空间已满，存档写入失败，请清理闲置缓存');
    return false;
  }
  let readBackOk = true;
  if (typeof PlatformAdapter.getStorageResult === 'function') {
    const rb = PlatformAdapter.getStorageResult(ReleaseConfig.LOCAL_SAVE_KEY);
    readBackOk = Boolean(
      rb
      && rb.status === 'valid'
      && isValidSavePayload(rb.value)
      && getSaveRev(rb.value) === getSaveRev(saveState)
      && Number(rb.value.gold) === Number(saveState.gold)
    );
  }
  if (!readBackOk) {
    console.error('Critical: Primary save read-back verification failed; preserving .bak and shadow!');
    showThrottledStorageToast('存档校验异常，已保留备份槽以防数据损坏');
    return false;
  }
  const bakOk = PlatformAdapter.setStorage(getSaveBakKey(), saveState);
  if (!bakOk) {
    console.error('Critical: Failed to persist save backup (.bak)!');
    showThrottledStorageToast('本地存储空间已满，备份存档写入失败，请清理闲置缓存');
    return false;
  }
  if (saveState && saveState.tower) {
    const shadowOk = writeTowerShadow(saveState.tower, saveState.progression, {
      martial: saveState.martial,
      campfirePatrol: saveState.campfirePatrol,
      statsRecord: saveState.statsRecord,
      rescueVoucher: saveState.rescueVoucher,
      recallHooks: saveState.recallHooks
    });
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

function setDifficulty(saveState, nextDiff) {
  if (['normal', 'nightmare', 'hell'].includes(nextDiff)) {
    saveState.difficulty = nextDiff;
    persistSave(saveState);
  }
  return saveState.difficulty;
}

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

function resolveEquipSlotChoice(saveState, item, slotHintOrHandbowFlag) {
  normalizeEquipmentObject(item);
  const explicitSlot = typeof slotHintOrHandbowFlag === 'string'
    ? slotHintOrHandbowFlag
    : (slotHintOrHandbowFlag && typeof slotHintOrHandbowFlag === 'object' ? slotHintOrHandbowFlag.targetSlot : '');
  const preferOffHandForHandbow = slotHintOrHandbowFlag === true
    || Boolean(slotHintOrHandbowFlag && typeof slotHintOrHandbowFlag === 'object' && slotHintOrHandbowFlag.preferOffHand);

  if (item.subType === 'hand_crossbow') {
    const curMain = saveState.equipped.mainHand;
    if (explicitSlot === 'offHand' && curMain && curMain.subType === 'hand_crossbow') {
      return { ok: true, targetSlot: 'offHand' };
    }
    if (preferOffHandForHandbow && curMain && curMain.subType === 'hand_crossbow') {
      return { ok: true, targetSlot: 'offHand' };
    }
    if (!preferOffHandForHandbow && curMain && curMain.subType === 'hand_crossbow' && !saveState.equipped.offHand) {
      return { ok: true, targetSlot: 'offHand' };
    }
    return { ok: true, targetSlot: 'mainHand' };
  }
  if (item.subType === 'quiver') {
    return { ok: true, targetSlot: 'offHand' };
  }
  if (isAmuletLikeItem(item)) {
    return { ok: true, targetSlot: 'amulet' };
  }
  if (isRingLikeItem(item)) {
    let targetRing = 'ringLeft';
    if (explicitSlot === 'ringLeft' || explicitSlot === 'ringRight') {
      targetRing = explicitSlot;
    } else if (!saveState.equipped.ringLeft) {
      targetRing = 'ringLeft';
    } else if (!saveState.equipped.ringRight) {
      targetRing = 'ringRight';
    } else {
      targetRing = 'ringLeft';
    }
    const otherSlot = targetRing === 'ringLeft' ? 'ringRight' : 'ringLeft';
    const otherRing = saveState.equipped[otherSlot];
    const itemUid = String(item.uid || item.instanceId || '');
    if (otherRing && itemUid && String(otherRing.uid || otherRing.instanceId || '') === itemUid) {
      return { ok: false, duplicateRingUid: true, reason: '同一枚灵戒不可左右双手重复披挂' };
    }
    return { ok: true, targetSlot: targetRing };
  }
  const slot = EQUIPMENT_SLOTS.includes(item.slot) ? item.slot : 'mainHand';
  return { ok: true, targetSlot: slot };
}

function equipFromBag(saveState, instanceId, preferOffHandForHandbow) {
  migrateEquipped5To10(saveState);
  const preHpSnap = getCampHealthSnapshot(saveState);
  const idx = saveState.bagEquipment.findIndex((it) => it && (it.instanceId === instanceId || it.uid === instanceId));
  if (idx === -1) {
    return { ok: false, reason: '未在行囊中找到该装备' };
  }
  const item = normalizeEquipmentObject(saveState.bagEquipment[idx]);
  const slotChoice = resolveEquipSlotChoice(saveState, item, preferOffHandForHandbow);
  if (!slotChoice.ok) {
    return { ok: false, duplicateRingUid: Boolean(slotChoice.duplicateRingUid), reason: slotChoice.reason };
  }
  const targetSlot = slotChoice.targetSlot;
  const willDropOff = targetSlot === 'mainHand' && Boolean(saveState.equipped.offHand) && !validateSlotCompatibility(item, saveState.equipped.offHand);
  const reqCheck = CharacterProgression.checkItemRequirements(saveState, item, {
    excludeSlots: willDropOff ? ['mainHand', 'offHand'] : [targetSlot]
  });
  if (!reqCheck.met) {
    return {
      ok: false,
      requirementUnmet: true,
      missing: reqCheck.missing,
      reason: reqCheck.message
    };
  }

  const replaced = saveState.equipped[targetSlot];
  const bagCap = getEffectiveBagCap(saveState);
  if (replaced && willDropOff && saveState.bagEquipment.length >= bagCap) {
    return { ok: false, bagFull: true, reason: '随身行囊已满，请先腾出一格空位再换双手兵器' };
  }

  saveState.bagEquipment.splice(idx, 1);
  if (replaced) {
    saveState.bagEquipment.push(replaced);
  }
  saveState.equipped[targetSlot] = item;

  if (targetSlot === 'mainHand' && !validateSlotCompatibility(saveState.equipped.mainHand, saveState.equipped.offHand)) {
    const incompatibleOff = saveState.equipped.offHand;
    saveState.equipped.offHand = null;
    if (incompatibleOff) {
      saveState.bagEquipment.push(incompatibleOff);
    }
  }

  syncProportionalHpOnMaxHpChange(saveState, preHpSnap, Date.now(), { skipPersist: true });
  persistSave(saveState);
  return { ok: true, slot: targetSlot, item };
}

function unequipSlot(saveState, slotName) {
  migrateEquipped5To10(saveState);
  if (!EQUIPMENT_SLOTS.includes(slotName)) return false;
  const cur = saveState.equipped[slotName];
  if (!cur) return false;
  if (Array.isArray(saveState.bagEquipment) && saveState.bagEquipment.length >= getEffectiveBagCap(saveState)) {
    return false;
  }
  const preHpSnap = getCampHealthSnapshot(saveState);
  saveState.equipped[slotName] = null;
  saveState.bagEquipment.push(cur);
  if (slotName === 'mainHand' && saveState.equipped.offHand && saveState.equipped.offHand.subType === 'hand_crossbow') {
    saveState.equipped.mainHand = saveState.equipped.offHand;
    saveState.equipped.offHand = null;
  }
  syncProportionalHpOnMaxHpChange(saveState, preHpSnap, Date.now(), { skipPersist: true });
  persistSave(saveState);
  return true;
}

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
      tempMaxHpBonus: 0,
      tempMaxHpPct: Number(prev.tempMaxHpPct) || 0,
      soupBuffName: String(prev.soupBuffName || '')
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
  if (!cur || (!cur.teaName && !cur.soupBuffName && !(Number(cur.tempMaxHpPct) > 0))) return;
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
      tempMaxHpPct: 0,
      soupBuffName: '',
      remainingRounds: 0
    };
  }
  persistSave(saveState);
}

function computeEffectiveStats(saveState) {
  migrateEquipped5To10(saveState);
  StoryEngine.ensureBondSaveState(saveState);
  CharacterProgression.ensureProgressionState(saveState);
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const buff = saveState.nextRoundBuff || {};

  let atk = 8 + (Number(buff.atkBonus) || 0) + bondTotals.atk;
  let armorPen = (Number(buff.armorPenBonus) || 0) + bondTotals.armorPen;
  let extraArrows = (Number(buff.extraArrows) || 0) + bondTotals.extraArrows;
  let weakspotScale = bondTotals.weakspotScale;
  let mf = (Number(buff.mfBonus) || 0) + bondTotals.mf;
  let goldFindPct = 0;
  let bossTimeSave = 0;
  let stayExtend = 0;
  let drawSpeedBonus = 0;
  let equipCritBonus = 0;
  let bossDmgBonus = 0;
  let weakCritBonus = 0;
  let arrowRecoverChance = 0;
  let equipResist = 0;
  let equipPhysReduction = 0;
  let flatPhysReduction = 0;
  let equipMaxHp = 0;
  let equipQiBonus = 0;
  let equipBiliBonus = 0;
  let equipShenfaBonus = 0;
  let equipGenguBonus = 0;
  let equipShenshiBonus = 0;
  let dodgePct = 0;
  let fhr = 0;
  let moveSpeedPct = 0;
  let piercePct = 0;
  let lifeStealPct = 0;
  let manaStealPct = 0;
  let cannotBeFrozen = false;
  let coldAbsorbPct = 0;
  let damageToManaPct = 0;
  let thorns = 0;
  let lifeOnKill = 0;
  let hpRegenPerSec = 0;
  let lightRadius = 0;
  let attackRating = 60;
  let arPerLevel = 0;
  let poisonLengthReducePct = 0;
  let sentryMaxBonus = 0;
  let sentryDmgBonus = 0;
  let lowHpHitHealFlat = 0;
  const specificResists = {
    fireResist: 0,
    iceResist: 0,
    lightningResist: 0,
    poisonResist: 0
  };
  const maxResistBonuses = {
    maxFireResist: 0,
    maxIceResist: 0,
    maxLightningResist: 0,
    maxPoisonResist: 0,
    maxAllResist: 0
  };
  let allMartialLevel = 0;
  let freeFireCrowChance = 0;
  let freeThunderChance = 0;
  const legendaryEffects = {};
  const slotStates = {};
  const setPieceCounts = {};
  const activeSetItems = [];

  const applyStatBag = (st) => {
    if (!st || typeof st !== 'object') return;
    const allAttrsAdd = Math.floor(Number(st.allAttrs) || 0);
    atk += Number(st.atk) || 0;
    armorPen += Number(st.armorPen) || 0;
    extraArrows += Number(st.extraArrows) || 0;
    weakspotScale += Number(st.weakspotScale) || 0;
    equipResist += Number(st.allResist) || 0;
    equipPhysReduction += Number(st.physReduction) || 0;
    flatPhysReduction += Number(st.flatPhysReduction) || 0;
    equipMaxHp += Number(st.maxHp || st.hpBonus || st.hp) || 0;
    equipQiBonus += Number(st.qiBonus || st.manaBonus) || 0;
    equipBiliBonus += Math.floor(Number(st.biliBonus) || 0) + allAttrsAdd;
    equipShenfaBonus += Math.floor(Number(st.shenfaBonus) || 0) + allAttrsAdd;
    equipGenguBonus += Math.floor(Number(st.genguBonus) || 0) + allAttrsAdd;
    equipShenshiBonus += Math.floor(Number(st.shenshiBonus || st.lingshiBonus) || 0) + allAttrsAdd;
    dodgePct += Number(st.dodgePct) || 0;
    fhr += Number(st.fhr) || 0;
    moveSpeedPct += Number(st.moveSpeedPct) || 0;
    piercePct += Number(st.piercePct) || 0;
    lifeStealPct += Number(st.lifeStealPct) || 0;
    manaStealPct += Number(st.manaStealPct) || 0;
    if (st.cannotBeFrozen) cannotBeFrozen = true;
    coldAbsorbPct += Number(st.coldAbsorbPct) || 0;
    damageToManaPct += Number(st.damageToManaPct) || 0;
    thorns += Number(st.thorns) || 0;
    lifeOnKill += Number(st.lifeOnKill) || 0;
    hpRegenPerSec += Number(st.hpRegenPerSec) || 0;
    lightRadius += Number(st.lightRadius) || 0;
    attackRating += Number(st.attackRating || st.ar) || 0;
    arPerLevel += Number(st.arPerLevel) || 0;
    poisonLengthReducePct += Number(st.poisonLengthReducePct) || 0;
    sentryMaxBonus += Math.floor(Number(st.sentryMaxBonus) || 0);
    sentryDmgBonus += Number(st.sentryDmgBonus) || 0;
    lowHpHitHealFlat += Number(st.lowHpHitHealFlat) || 0;
    specificResists.fireResist += Number(st.fireResist) || 0;
    specificResists.iceResist += Number(st.iceResist) || 0;
    specificResists.lightningResist += Number(st.lightningResist) || 0;
    specificResists.poisonResist += Number(st.poisonResist) || 0;
    maxResistBonuses.maxFireResist += Number(st.maxFireResist) || 0;
    maxResistBonuses.maxIceResist += Number(st.maxIceResist) || 0;
    maxResistBonuses.maxLightningResist += Number(st.maxLightningResist) || 0;
    maxResistBonuses.maxPoisonResist += Number(st.maxPoisonResist) || 0;
    maxResistBonuses.maxAllResist += Number(st.maxAllResist) || 0;
    allMartialLevel += Math.floor(Number(st.allMartialLevel || st.allBowSkills) || 0);
    freeFireCrowChance += Number(st.freeFireCrowChance) || 0;
    freeThunderChance += Number(st.freeThunderChance) || 0;
    mf += Number(st.mf) || 0;
    goldFindPct += Number(st.goldFindPct) || 0;
    bossTimeSave += Number(st.bossTimeSave) || 0;
    stayExtend += Number(st.stayExtend) || 0;
    const iasAdd = Number(st.iasPct) ? (Number(st.iasPct) / 100) : 0;
    drawSpeedBonus += (Number(st.drawSpeedBonus) || 0) + iasAdd;
    equipCritBonus += Number(st.critBonus) || 0;
    bossDmgBonus += Number(st.bossDmgBonus) || 0;
    weakCritBonus += Number(st.weakCritBonus) || 0;
    arrowRecoverChance += Number(st.arrowRecoverChance) || 0;
  };

  for (let i = 0; i < EQUIPMENT_SLOTS.length; i += 1) {
    const slot = EQUIPMENT_SLOTS[i];
    const eq = saveState.equipped[slot];
    if (!eq) {
      slotStates[slot] = { item: null, sealed: false, attrSealed: false, sealReason: '' };
      continue;
    }
    const reqCheck = CharacterProgression.checkItemRequirements(saveState, eq, { excludeSlot: slot });
    const attrSealed = !reqCheck.met;
    const sealed = attrSealed;
    const sealReason = attrSealed ? reqCheck.shortReason : '';
    slotStates[slot] = { item: eq, sealed, attrSealed, sealReason, missing: reqCheck.missing || [] };

    if (sealed) {
      if (slot === 'mainHand') {
        atk += 18;
      }
      continue;
    }

    applyStatBag(eq.stats);
    if (Array.isArray(eq.socketedGems)) {
      for (let gi = 0; gi < eq.socketedGems.length; gi += 1) {
        const gem = eq.socketedGems[gi];
        if (gem && gem.bonusStats) applyStatBag(gem.bonusStats);
      }
    }
    if (eq.legendaryEffectId) {
      legendaryEffects[eq.legendaryEffectId] = true;
    }
    if (eq.setId) {
      const sKey = String(eq.setId);
      const itemKey = String(eq.templateId || eq.setItemId || eq.name || slot);
      if (!setPieceCounts[sKey]) setPieceCounts[sKey] = new Set();
      setPieceCounts[sKey].add(itemKey);
      activeSetItems.push(eq);
    }
  }

  const activeSetSummaries = {};
  for (let si = 0; si < activeSetItems.length; si += 1) {
    const sItem = activeSetItems[si];
    const cnt = setPieceCounts[sItem.setId] ? setPieceCounts[sItem.setId].size : 0;
    if (Array.isArray(sItem.partialItemBonuses)) {
      for (let pi = 0; pi < sItem.partialItemBonuses.length; pi += 1) {
        const pb = sItem.partialItemBonuses[pi];
        if (pb && cnt >= (Number(pb.minPieces) || 2) && pb.stats) {
          applyStatBag(pb.stats);
        }
      }
    }
  }
  const setKeys = Object.keys(setPieceCounts);
  if (setKeys.length > 0) {
    const AssetLoaderRef = require('./AssetLoader');
    const pkgLoot = AssetLoaderRef && typeof AssetLoaderRef.getSubpackageExport === 'function'
      ? AssetLoaderRef.getSubpackageExport('pkg_loot')
      : null;
    const catSets = (pkgLoot && pkgLoot.ShanhaiLootCatalogV2 && pkgLoot.ShanhaiLootCatalogV2.GREEN_SETS_4) || [];
    const seedSets = catSets.concat((DataRegistry.getEquipmentSeed && DataRegistry.getEquipmentSeed().greenSets) || []);
    for (let ski = 0; ski < setKeys.length; ski += 1) {
      const sk = setKeys[ski];
      const cnt = setPieceCounts[sk].size;
      activeSetSummaries[sk] = cnt;
      const setDef = seedSets.find((sd) => sd && sd.setId === sk);
      if (setDef && Array.isArray(setDef.setBonuses)) {
        for (let bi = 0; bi < setDef.setBonuses.length; bi += 1) {
          const sb = setDef.setBonuses[bi];
          if (sb && cnt >= (Number(sb.pieces) || 2)) {
            if (sb.stats) applyStatBag(sb.stats);
            if (sb.effectId) legendaryEffects[sb.effectId] = true;
          }
        }
      }
    }
  }

  let charmMF = 0;
  let charmResist = 0;
  let charmShenfaBonus = 0;
  let charmQiRegenBonus = 0;
  if (saveState.charms) {
    const larges = (saveState.charms.largeEquipped || []).slice(0, 2);
    const maxSmallInZone = Math.max(0, 8 - larges.length * 2);
    const smalls = (saveState.charms.smallEquipped || []).slice(0, Math.max(maxSmallInZone, Math.min(8, (saveState.charms.smallEquipped || []).length)));
    for (let i = 0; i < smalls.length; i += 1) {
      const ch = smalls[i];
      charmResist += Number(ch.allResist || ch.bonusResist) || 0;
      charmShenfaBonus += Number(ch.shenfaBonus) || 0;
      charmQiRegenBonus += Number(ch.qiRegenBonus) || 0;
      charmMF += Number(ch.mf) || 0;
      atk += Number(ch.atk || ch.bonusAtk) || 0;
    }
    for (let i = 0; i < larges.length; i += 1) {
      const ch = larges[i];
      charmResist += Number(ch.allResist || ch.bonusResist) || 0;
      charmMF += Number(ch.mf) || 0;
      armorPen += Number(ch.armorPen || ch.bonusArmorPen) || 0;
    }
    mf += charmMF;
  }

  const progDerived = CharacterProgression.computeDerivedFromProgression(saveState, {
    equipResist,
    equipPhysReduction,
    equipBiliBonus,
    equipShenfaBonus,
    equipGenguBonus,
    equipShenshiBonus,
    specificResists,
    maxResistBonuses,
    charmResist,
    charmShenfaBonus,
    buffResist: Number(buff.resistBonus) || 0,
    tempMaxHpBonus: (Number(buff.tempMaxHpBonus) || 0) + equipMaxHp,
    tempMaxHpPct: Number(buff.tempMaxHpPct) || 0
  });
  const martialProfile = MartialArts.computeMartialCombatProfile(saveState, allMartialLevel, {
    hasGongshuQuiver: Boolean(legendaryEffects.gongshu_extra_sentry || sentryMaxBonus > 0)
  });

  atk += progDerived.biliAtkBonus;
  drawSpeedBonus += progDerived.shenfaDrawBonus;
  weakspotScale += progDerived.shenfaWeakspotBonus;
  equipCritBonus += progDerived.shenfaCritBonus + (Number(martialProfile.passiveCritChance) || 0);
  dodgePct += Math.round((Number(martialProfile.passiveDodgeChance) || 0) * 100);
  piercePct = Math.max(piercePct, Number(martialProfile.passivePiercePct) || 0);
  bossDmgBonus += Number(martialProfile.passiveBossIndependentMult) || 0;
  mf += progDerived.shenshiMfBonus + progDerived.paragonMfBonus + progDerived.permanentMfBonus;
  attackRating += (progDerived.level * arPerLevel) + Math.max(0, (progDerived.attrs.shenfa - 15) * 5) + (Number(martialProfile.passiveAttackRating) || 0);

  const unlockedBestiary = (saveState.bestiary && saveState.bestiary.unlocked) || {};
  const activeCoating = (saveState.professions && saveState.professions.alchemy && saveState.professions.alchemy.activeCoating) || { id: '', name: '', element: '', charges: 0 };
  const minArrowDmg = Math.max(1, Math.round(atk * 0.85));
  const maxArrowDmg = Math.max(minArrowDmg, Math.round(atk * 1.18));
  const estDps = Math.round(((minArrowDmg + maxArrowDmg) * 0.5) * (1 + Math.min(0.80, drawSpeedBonus)) * 1.35);
  const defenseRating = Math.round(40 + progDerived.physReductionPct * 6 + (progDerived.attrs.gengu || 15) * 2.2);

  return {
    atk: Math.round(atk),
    minArrowDmg,
    maxArrowDmg,
    estDps,
    defenseRating,
    attackRating: Math.round(attackRating),
    dodgePct: Math.min(45, Math.round(dodgePct)),
    fhr: Math.min(120, Math.round(fhr)),
    moveSpeedPct: Math.min(80, Math.round(moveSpeedPct)),
    piercePct: Math.min(95, Math.round(piercePct)),
    lifeStealPct: Math.max(0, Math.round(lifeStealPct * 10) / 10),
    manaStealPct: Math.max(0, Math.round(manaStealPct * 10) / 10),
    effectiveLifeStealPct: Math.round(lifeStealPct * progDerived.leechEfficiency * 100) / 100,
    effectiveManaStealPct: Math.round(manaStealPct * progDerived.leechEfficiency * 100) / 100,
    cannotBeFrozen,
    coldAbsorbPct: Math.min(40, Math.round(coldAbsorbPct)),
    damageToManaPct: Math.min(80, Math.round(damageToManaPct)),
    thorns: Math.round(thorns),
    lifeOnKill: Math.round(lifeOnKill),
    hpRegenPerSec: Math.round(hpRegenPerSec),
    lightRadius: Math.round(lightRadius),
    flatPhysReduction: Math.round(flatPhysReduction),
    poisonLengthReducePct: Math.min(75, Math.round(poisonLengthReducePct)),
    sentryMaxCount: Math.min(3, 2 + Math.max(0, sentryMaxBonus)),
    sentryDmgBonus: Math.max(0, Math.round(sentryDmgBonus * 100) / 100),
    lowHpHitHealFlat: Math.max(0, Math.round(lowHpHitHealFlat)),
    armorPen: Math.round(armorPen),
    extraArrows: Math.round(extraArrows),
    magMax: 6 + Math.max(0, Math.round(extraArrows)),
    weakspotScale: Math.min(0.85, Math.round(weakspotScale * 100) / 100),
    mf: Math.round(mf),
    goldFindPct: Math.round(goldFindPct),
    charmMF: Math.round(charmMF),
    bossTimeSave: Math.min(2.8, Math.round(bossTimeSave * 100) / 100),
    stayExtend: Math.min(0.65, Math.round(stayExtend * 100) / 100),
    drawSpeedBonus: Math.min(0.80, Math.round(drawSpeedBonus * 100) / 100),
    bossDmgBonus: Math.min(1.20, Math.round(bossDmgBonus * 100) / 100),
    weakCritBonus: Math.min(1.50, Math.round(weakCritBonus * 100) / 100),
    arrowRecoverChance: Math.min(0.65, Math.round(arrowRecoverChance * 100) / 100),
    allMartialLevel: Math.min(10, Math.max(0, allMartialLevel)),
    freeFireCrowChance: Math.min(0.45, Math.round(freeFireCrowChance * 100) / 100),
    freeThunderChance: Math.min(0.45, Math.round(freeThunderChance * 100) / 100),
    martialProfile,
    legendaryEffects,
    activeSetSummaries,
    maxHp: progDerived.maxHp,
    soupBuffPct: Number(buff.tempMaxHpPct) || 0,
    soupBuffName: String(buff.soupBuffName || ''),
    qiCap: (saveState.qiCap || 100) + bondTotals.qiCapBonus + progDerived.shenshiQiBonus + equipQiBonus,
    swayMult: Math.round(((Number(buff.swayMult) || 1.0) * bondTotals.swayMultFactor) * 1000) / 1000,
    qiRegenBonus: Math.round(((Number(buff.qiRegenBonus) || 0) + bondTotals.qiRegenBonus + charmQiRegenBonus) * 10) / 10,
    critBonus: Math.round(((Number(buff.critBonus) || 0) + bondTotals.critBonus + equipCritBonus) * 100) / 100,
    windDriftReduction: bondTotals.windDriftReduction,
    eliteSpawnWeightMult: bondTotals.eliteSpawnWeightMult,
    armoryDiscount: bondTotals.armoryDiscount,
    smithGoldDiscount: bondTotals.smithGoldDiscount,
    bestiaryUnlockedMap: unlockedBestiary,
    slotStates,
    charmsSealed: false,
    level: progDerived.level,
    exp: progDerived.exp,
    expRequired: progDerived.expRequired,
    unspentPoints: progDerived.unspentPoints,
    attrs: progDerived.attrs,
    baseAttrs: progDerived.baseAttrs,
    staggerBreak: progDerived.staggerBreak,
    staggerResist: progDerived.staggerResist,
    elemDmgBonus: progDerived.elemDmgBonus,
    physReductionPct: progDerived.physReductionPct,
    elemResistPct: progDerived.elemResistPct,
    physDamageMult: progDerived.physDamageMult,
    netResist: progDerived.netResist,
    resistPenalty: progDerived.resistPenalty,
    realmPenaltyPct: progDerived.realmPenaltyPct,
    leechEfficiency: progDerived.leechEfficiency,
    chillDurationMult: progDerived.chillDurationMult,
    deathExpLossPct: progDerived.deathExpLossPct,
    fourResists: progDerived.fourResists,
    fiveResists: progDerived.fourResists,
    resistDamageMult: progDerived.resistDamageMult,
    chillSlowAmplifier: progDerived.chillSlowAmplifier,
    paragonPoints: progDerived.paragonPoints,
    titleUnlocked: progDerived.titleUnlocked,
    titleName: progDerived.titleName,
    activeCoating
  };
}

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
  if (item && item.locked === true) {
    return {
      ok: false,
      locked: true,
      message: `【${item.name}】已加锁保护，请先解锁再熔炼`
    };
  }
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

function bulkSalvageCommonAndMagic(saveState) {
  if (!saveState || !Array.isArray(saveState.bagEquipment)) {
    return { ok: false, salvagedCount: 0, skippedLockedCount: 0, goldGain: 0, ironGain: 0, essenceGain: 0, message: '行囊暂无可熔炼器械' };
  }
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const kept = [];
  let salvagedCount = 0;
  let skippedLockedCount = 0;
  let goldGain = 0;
  let ironGain = 0;
  let essenceGain = 0;

  for (let i = 0; i < saveState.bagEquipment.length; i += 1) {
    const it = saveState.bagEquipment[i];
    const r = it && it.rarity;
    if (it && it.locked === true) {
      kept.push(it);
      if (!r || r === 'white' || r === 'common' || r === 'magic') {
        skippedLockedCount += 1;
      }
      continue;
    }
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
    const lockHint = skippedLockedCount > 0 ? `（已保护跳过 ${skippedLockedCount} 件加锁器械）` : '';
    return {
      ok: false,
      salvagedCount: 0,
      skippedLockedCount,
      goldGain: 0,
      ironGain: 0,
      essenceGain: 0,
      remainingCount: kept.length,
      message: `行囊中暂无未加锁的凡品或灵品器械可熔炼${lockHint}`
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

  const lockNote = skippedLockedCount > 0 ? `（已跳过 ${skippedLockedCount} 件加锁器械）` : '';
  return {
    ok: true,
    salvagedCount,
    skippedLockedCount,
    goldGain,
    ironGain,
    essenceGain,
    remainingCount: kept.length,
    message: `一键熔炼 ${salvagedCount} 件凡/灵品，得猎金 +${goldGain}、精铁 ×${ironGain}、玄铁精粹 ×${essenceGain}${lockNote}`
  };
}

function depositEquipmentToStash(saveState, instanceId) {
  const st = ensureQiankunStashState(saveState);
  const summary = getQiankunStashSummary(saveState);
  if (summary.used >= MAX_QIANKUN_STASH) {
    return { ok: false, message: '乾坤大箱一百二十格已满，请先整理腾位' };
  }
  if (!Array.isArray(saveState.bagEquipment)) {
    return { ok: false, message: '随身行囊暂无该器械' };
  }
  const idx = saveState.bagEquipment.findIndex((it) => it && it.instanceId === instanceId);
  if (idx === -1) {
    return { ok: false, message: '未在随身行囊中找到该器械' };
  }
  const item = Object.assign({}, saveState.bagEquipment[idx], {
    locked: Boolean(saveState.bagEquipment[idx].locked),
    stashKind: 'equipment'
  });
  saveState.bagEquipment.splice(idx, 1);
  const isTreasure = item.rarity === 'unique' || item.rarity === 'legendary';
  const targetTab = isTreasure ? 'treasures' : 'equipment';
  st[targetTab].unshift(item);
  persistSave(saveState);
  const tabLabel = isTreasure ? '传世秘宝' : '神兵甲胄';
  return {
    ok: true,
    tab: targetTab,
    item,
    used: getQiankunStashSummary(saveState).used,
    message: `已将【${item.name}】存入乾坤大箱·${tabLabel}`
  };
}

function withdrawEquipmentFromStash(saveState, instanceId) {
  const st = ensureQiankunStashState(saveState);
  if (!Array.isArray(saveState.bagEquipment)) {
    saveState.bagEquipment = [];
  }
  const bagCap = getEffectiveBagCap(saveState);
  if (saveState.bagEquipment.length >= bagCap) {
    return { ok: false, message: '随身行囊已满，请先腾出空位' };
  }
  let sourceKey = '';
  let idx = st.equipment.findIndex((it) => it && it.instanceId === instanceId);
  if (idx !== -1) {
    sourceKey = 'equipment';
  } else {
    idx = st.treasures.findIndex((it) => it && it.stashKind !== 'charm' && it.instanceId === instanceId);
    if (idx !== -1) sourceKey = 'treasures';
  }
  if (!sourceKey) {
    return { ok: false, message: '乾坤大箱中未找到该器械' };
  }
  const item = st[sourceKey].splice(idx, 1)[0];
  saveState.bagEquipment.unshift(item);
  persistSave(saveState);
  return {
    ok: true,
    sourceTab: sourceKey,
    item,
    used: getQiankunStashSummary(saveState).used,
    message: `已将【${item.name}】取回随身行囊`
  };
}

function equipFromQiankunStash(saveState, instanceId, preferOffHandForHandbow) {
  migrateEquipped5To10(saveState);
  const preHpSnap = getCampHealthSnapshot(saveState);
  const st = ensureQiankunStashState(saveState);
  let sourceKey = '';
  let idx = st.equipment.findIndex((it) => it && (it.instanceId === instanceId || it.uid === instanceId));
  if (idx !== -1) {
    sourceKey = 'equipment';
  } else {
    idx = st.treasures.findIndex((it) => it && it.stashKind !== 'charm' && (it.instanceId === instanceId || it.uid === instanceId));
    if (idx !== -1) sourceKey = 'treasures';
  }
  if (!sourceKey) {
    return { ok: false, reason: '乾坤大箱中未找到该器械' };
  }
  const item = normalizeEquipmentObject(st[sourceKey][idx]);
  const slotChoice = resolveEquipSlotChoice(saveState, item, preferOffHandForHandbow);
  if (!slotChoice.ok) {
    return { ok: false, duplicateRingUid: Boolean(slotChoice.duplicateRingUid), reason: slotChoice.reason };
  }
  const targetSlot = slotChoice.targetSlot;
  const willDropOff = targetSlot === 'mainHand' && Boolean(saveState.equipped.offHand) && !validateSlotCompatibility(item, saveState.equipped.offHand);
  const reqCheck = CharacterProgression.checkItemRequirements(saveState, item, {
    excludeSlots: willDropOff ? ['mainHand', 'offHand'] : [targetSlot]
  });
  if (!reqCheck.met) {
    return {
      ok: false,
      requirementUnmet: true,
      missing: reqCheck.missing,
      reason: reqCheck.message
    };
  }
  const displacedCount = (saveState.equipped[targetSlot] ? 1 : 0) + (willDropOff ? 1 : 0);
  const bagCurLen = Array.isArray(saveState.bagEquipment) ? saveState.bagEquipment.length : 0;
  const bagFree = Math.max(0, getEffectiveBagCap(saveState) - bagCurLen);
  const stashUsedAfterTake = Math.max(0, getQiankunStashSummary(saveState).used - 1);
  const stashFreeAfterTake = Math.max(0, MAX_QIANKUN_STASH - stashUsedAfterTake);
  if (displacedCount > bagFree + stashFreeAfterTake) {
    return { ok: false, stashAndBagFull: true, reason: '行囊与乾坤大箱均已满载，请先腾出一格空位' };
  }

  st[sourceKey].splice(idx, 1);
  const putBack = (oldItem) => {
    if (!oldItem) return;
    const bagCap = getEffectiveBagCap(saveState);
    if (!Array.isArray(saveState.bagEquipment)) saveState.bagEquipment = [];
    if (saveState.bagEquipment.length < bagCap) {
      saveState.bagEquipment.unshift(oldItem);
    } else {
      const isTr = oldItem.rarity === 'unique' || oldItem.rarity === 'legendary';
      st[isTr ? 'treasures' : 'equipment'].unshift(Object.assign({}, oldItem, { stashKind: 'equipment' }));
    }
  };

  const replaced = saveState.equipped[targetSlot];
  putBack(replaced);
  saveState.equipped[targetSlot] = item;

  if (targetSlot === 'mainHand' && !validateSlotCompatibility(saveState.equipped.mainHand, saveState.equipped.offHand)) {
    const incompatibleOff = saveState.equipped.offHand;
    saveState.equipped.offHand = null;
    putBack(incompatibleOff);
  }
  syncProportionalHpOnMaxHpChange(saveState, preHpSnap, Date.now(), { skipPersist: true });
  persistSave(saveState);
  return {
    ok: true,
    slot: targetSlot,
    item,
    message: `已直接披挂【${item.name}】`
  };
}

function depositCharmToStash(saveState, charmId) {
  const st = ensureQiankunStashState(saveState);
  const summary = getQiankunStashSummary(saveState);
  if (summary.used >= MAX_QIANKUN_STASH) {
    return { ok: false, message: '乾坤大箱一百二十格已满，请先整理腾位' };
  }
  const cStash = saveState && saveState.charms && Array.isArray(saveState.charms.stash) ? saveState.charms.stash : [];
  const idx = cStash.findIndex((c) => c && c.charmId === charmId);
  if (idx === -1) {
    return { ok: false, message: '灵符备用袋中未找到该灵符' };
  }
  const ch = Object.assign({}, cStash[idx], {
    locked: Boolean(cStash[idx].locked),
    stashKind: 'charm'
  });
  cStash.splice(idx, 1);
  st.treasures.unshift(ch);
  persistSave(saveState);
  return {
    ok: true,
    tab: 'treasures',
    charm: ch,
    used: getQiankunStashSummary(saveState).used,
    message: `已将【${ch.name}】存入乾坤大箱·传世秘宝`
  };
}

function withdrawCharmFromStash(saveState, charmId) {
  const st = ensureQiankunStashState(saveState);
  if (!saveState.charms || typeof saveState.charms !== 'object') {
    saveState.charms = { smallEquipped: [], largeEquipped: [], stash: [] };
  }
  if (!Array.isArray(saveState.charms.stash)) saveState.charms.stash = [];
  const cap = getEffectiveCharmStashCap(saveState);
  if (saveState.charms.stash.length >= cap) {
    return { ok: false, message: '随身灵符备用袋已满，请先整理' };
  }
  const idx = st.treasures.findIndex((it) => it && it.stashKind === 'charm' && it.charmId === charmId);
  if (idx === -1) {
    return { ok: false, message: '乾坤大箱中未找到该灵符' };
  }
  const ch = st.treasures.splice(idx, 1)[0];
  saveState.charms.stash.unshift(ch);
  persistSave(saveState);
  return {
    ok: true,
    charm: ch,
    used: getQiankunStashSummary(saveState).used,
    message: `已将【${ch.name}】取回灵符备用袋`
  };
}

function equipCharmFromQiankunStash(saveState, charmId) {
  const wRes = withdrawCharmFromStash(saveState, charmId);
  if (!wRes.ok) return wRes;
  const eqRes = equipCharmFromStash(saveState, charmId);
  if (!eqRes.ok) {
    depositCharmToStash(saveState, charmId);
    return eqRes;
  }
  return eqRes;
}

function depositMaterialToStash(saveState, itemId, qty) {
  const st = ensureQiankunStashState(saveState);
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    return { ok: false, message: '行囊中暂无该灵材' };
  }
  const avail = normNonNegInt(saveState.materials[itemId]);
  if (avail <= 0) {
    return { ok: false, message: '行囊中暂无该灵材' };
  }
  const moveQty = qty !== undefined ? Math.min(avail, Math.max(1, normNonNegInt(qty))) : avail;
  const existing = st.materials.find((m) => m && m.itemId === itemId);
  if (!existing) {
    if (getQiankunStashSummary(saveState).used >= MAX_QIANKUN_STASH) {
      return { ok: false, message: '乾坤大箱一百二十格已满，请先整理腾位' };
    }
    const meta = getMaterialMeta(itemId);
    st.materials.unshift({
      itemId: String(itemId),
      name: meta.name,
      qty: moveQty,
      rarity: meta.rarity,
      category: meta.category,
      stashKind: 'material'
    });
  } else {
    existing.qty = normNonNegInt(existing.qty) + moveQty;
  }
  const remain = avail - moveQty;
  if (remain > 0) {
    saveState.materials[itemId] = remain;
  } else {
    delete saveState.materials[itemId];
  }
  const metaOut = getMaterialMeta(itemId);
  persistSave(saveState);
  return {
    ok: true,
    itemId,
    movedQty: moveQty,
    used: getQiankunStashSummary(saveState).used,
    message: `已将【${metaOut.name} ×${moveQty}】存入乾坤大箱·灵材山珍`
  };
}

function withdrawMaterialFromStash(saveState, itemId, qty) {
  const st = ensureQiankunStashState(saveState);
  const idx = st.materials.findIndex((m) => m && m.itemId === itemId);
  if (idx === -1) {
    return { ok: false, message: '乾坤大箱中未找到该灵材' };
  }
  const row = st.materials[idx];
  const avail = normNonNegInt(row.qty);
  const moveQty = qty !== undefined ? Math.min(avail, Math.max(1, normNonNegInt(qty))) : avail;
  if (moveQty <= 0) {
    st.materials.splice(idx, 1);
    persistSave(saveState);
    return { ok: false, message: '该灵材余量为零' };
  }
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  saveState.materials[itemId] = normNonNegInt(saveState.materials[itemId]) + moveQty;
  if (avail - moveQty <= 0) {
    st.materials.splice(idx, 1);
  } else {
    row.qty = avail - moveQty;
  }
  persistSave(saveState);
  return {
    ok: true,
    itemId,
    movedQty: moveQty,
    used: getQiankunStashSummary(saveState).used,
    message: `已将【${row.name} ×${moveQty}】取回随身行囊`
  };
}

function toggleItemLock(saveState, targetId) {
  const st = ensureQiankunStashState(saveState);
  const pools = [
    Array.isArray(saveState.bagEquipment) ? saveState.bagEquipment : [],
    st.equipment,
    st.treasures
  ];
  for (let p = 0; p < pools.length; p += 1) {
    const arr = pools[p];
    for (let i = 0; i < arr.length; i += 1) {
      const it = arr[i];
      if (!it) continue;
      if (it.instanceId === targetId || it.charmId === targetId) {
        it.locked = !it.locked;
        persistSave(saveState);
        return {
          ok: true,
          locked: it.locked,
          item: it,
          message: it.locked
            ? `已为【${it.name}】加锁，熔炼时将强制跳过保护`
            : `已解除【${it.name}】加锁保护`
        };
      }
    }
  }
  return { ok: false, message: '未找到目标藏品' };
}

function sortQiankunStash(saveState) {
  const st = ensureQiankunStashState(saveState);
  const cmpEquip = (a, b) => {
    const rDiff = getEquipmentRank(b) - getEquipmentRank(a);
    if (rDiff !== 0) return rDiff;
    const lDiff = (b && b.locked ? 1 : 0) - (a && a.locked ? 1 : 0);
    if (lDiff !== 0) return lDiff;
    const atkDiff = (Number(b && b.stats && b.stats.atk) || 0) - (Number(a && a.stats && a.stats.atk) || 0);
    if (atkDiff !== 0) return atkDiff;
    const mfDiff = (Number(b && b.mf) || Number(b && b.stats && b.stats.mf) || 0) - (Number(a && a.mf) || Number(a && a.stats && a.stats.mf) || 0);
    if (mfDiff !== 0) return mfDiff;
    return String((a && a.name) || '').localeCompare(String((b && b.name) || ''));
  };
  const cmpMat = (a, b) => {
    const rDiff = getEquipmentRank(b) - getEquipmentRank(a);
    if (rDiff !== 0) return rDiff;
    const qDiff = (normNonNegInt(b && b.qty)) - (normNonNegInt(a && a.qty));
    if (qDiff !== 0) return qDiff;
    return String((a && a.name) || '').localeCompare(String((b && b.name) || ''));
  };
  st.equipment.sort(cmpEquip);
  st.treasures.sort(cmpEquip);
  st.materials.sort(cmpMat);
  persistSave(saveState);
  return {
    ok: true,
    summary: getQiankunStashSummary(saveState),
    message: '乾坤大箱已按品阶由高到低理顺归位！'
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
  let finalName = String(bp.craftedItem.name || '').replace(/^(百炼·)+/, '');
  let forgedTag = '';
  const extraAffixes = [];
  if (bonusForgedMeta && bonusForgedMeta.bonusStats) {
    const bKeys = Object.keys(bonusForgedMeta.bonusStats);
    for (let i = 0; i < bKeys.length; i += 1) {
      const k = bKeys[i];
      finalStats[k] = Math.round(((finalStats[k] || 0) + bonusForgedMeta.bonusStats[k]) * 100) / 100;
    }
    if (bonusForgedMeta.prefixLabel) {
      const cleanPref = String(bonusForgedMeta.prefixLabel).replace(/·+$/, '');
      finalName = finalName.startsWith(`${cleanPref}·`) ? finalName : `${cleanPref}·${finalName}`;
      forgedTag = bonusForgedMeta.gradeLabel || '';
    } else {
      finalName = `百炼·${finalName}`;
    }
    if (bonusForgedMeta.grade === 'master') {
      finalStats.bossDmgBonus = Math.round(((finalStats.bossDmgBonus || 0) + 0.16) * 100) / 100;
      finalStats.weakCritBonus = Math.round(((finalStats.weakCritBonus || 0) + 0.20) * 100) / 100;
      extraAffixes.push(
        { key: 'bossDmgBonus', label: '首领增伤', value: 0.16, text: '首领增伤+16%' },
        { key: 'weakCritBonus', label: '弱点暴伤', value: 0.20, text: '弱点暴伤+20%' }
      );
    }
  } else {
    finalName = `百炼·${finalName}`;
  }

  const cInstId = `craft_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
  const crafted = {
    instanceId: cInstId,
    uid: cInstId,
    templateId: bp.blueprintId,
    name: finalName,
    slot: bp.craftedItem.slot === 'ring' ? 'ringLeft' : bp.craftedItem.slot,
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

function computeCampfirePatrolPreview(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const cp = ensureCampfirePatrolState(saveState, nowMs);
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const bossClears = MartialArts.countActBossFirstClears(saveState);
  const towerCleared = Math.min(10, normNonNegInt(saveState && saveState.tower && saveState.tower.highestFloorCleared));
  const goldPerMin = Math.round((4 + bossClears * 3 + towerCleared * 1 + Math.floor((prog.level || 1) * 0.4)) * 10) / 10;
  const essencePerMin = Math.round((0.08 + bossClears * 0.04 + towerCleared * 0.02) * 100) / 100;

  const watermark = Math.max(
    normNonNegInt(saveState && saveState.tower && saveState.tower.maxObservedEpochMs),
    normNonNegInt(cp.maxObservedMs)
  );
  const clockTampered = Boolean(
    (saveState && saveState.tower && saveState.tower.clockFrozen) ||
    (watermark > 0 && nowMs + CLOCK_BACKWARD_TOLERANCE_MS < watermark)
  );
  if (clockTampered) {
    cp.clockFrozen = true;
    return {
      ok: false,
      clockFrozen: true,
      minutes: 0,
      maxMinutes: CAMPFIRE_PATROL_MAX_MINUTES,
      goldPerMin,
      essencePerMin,
      goldPending: 0,
      essencePending: 0,
      canClaim: false,
      message: '天机时序异常：检测到时钟回拨，篝火巡猎收益已暂停'
    };
  }

  const elapsedMs = Math.max(0, nowMs - cp.lastClaimMs);
  const minutes = Math.min(CAMPFIRE_PATROL_MAX_MINUTES, Math.floor(elapsedMs / 60000));
  const goldPending = Math.floor(minutes * goldPerMin);
  const essencePending = Math.floor(minutes * essencePerMin);
  return {
    ok: true,
    clockFrozen: false,
    minutes,
    maxMinutes: CAMPFIRE_PATROL_MAX_MINUTES,
    goldPerMin,
    essencePerMin,
    goldPending,
    essencePending,
    canClaim: goldPending > 0 || essencePending > 0,
    message: minutes > 0
      ? `篝火巡猎已积${minutes}分钟：猎金+${goldPending}、玄铁+${essencePending}`
      : '篝火巡猎蓄力中，满一分钟后即可领赏'
  };
}

function claimCampfirePatrolRewards(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const preview = computeCampfirePatrolPreview(saveState, nowMs);
  if (preview.clockFrozen) {
    persistSave(saveState);
    return preview;
  }
  if (!preview.canClaim) {
    return Object.assign({}, preview, { ok: false, message: '篝火巡猎刚归来，尚待累积满一分钟后再领' });
  }
  const cp = ensureCampfirePatrolState(saveState, nowMs);
  saveState.gold = Math.max(0, Math.floor(Number(saveState.gold) || 0)) + preview.goldPending;
  saveState.essence = Math.max(0, Math.floor(Number(saveState.essence) || 0)) + preview.essencePending;
  cp.lastClaimMs = nowMs;
  cp.maxObservedMs = Math.max(cp.maxObservedMs, nowMs);
  cp.totalGoldClaimed += preview.goldPending;
  cp.totalEssenceClaimed += preview.essencePending;
  if (saveState.tower && nowMs > normNonNegInt(saveState.tower.maxObservedEpochMs)) {
    saveState.tower.maxObservedEpochMs = nowMs;
  }
  persistSave(saveState);
  return {
    ok: true,
    clockFrozen: false,
    minutes: preview.minutes,
    goldGain: preview.goldPending,
    essenceGain: preview.essencePending,
    message: `领取篝火巡猎收益（${preview.minutes}分）：猎金+${preview.goldPending}、玄铁+${preview.essencePending}！`
  };
}

function toggleAutoSmeltCommon(saveState) {
  if (!saveState || typeof saveState !== 'object') return false;
  if (!saveState.settings || typeof saveState.settings !== 'object') {
    saveState.settings = { muted: false, autoSmeltCommon: false };
  }
  saveState.settings.autoSmeltCommon = !Boolean(saveState.settings.autoSmeltCommon);
  persistSave(saveState);
  return saveState.settings.autoSmeltCommon;
}

function smeltCommonEquipmentToEssence(saveState, item) {
  if (!saveState || !item || item.locked === true) {
    return { smelted: false, essenceGain: 0, ironGain: 0 };
  }
  const isCommon = !item.rarity || item.rarity === 'white' || item.rarity === 'common';
  if (!isCommon) {
    return { smelted: false, essenceGain: 0, ironGain: 0 };
  }
  saveState.essence = Math.max(0, Math.floor(Number(saveState.essence) || 0)) + 1;
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  saveState.materials.refined_iron = Math.max(0, Math.floor(Number(saveState.materials.refined_iron) || 0)) + 1;
  return { smelted: true, essenceGain: 1, ironGain: 1 };
}

const CAMP_DEFEAT_HP_RATIO = 0.25;
const CAMP_REGEN_RATE_PER_SEC = 0.018;
const CAMP_SOUP_HP_BUFF_PCT = 0.15;

function ensureCampHealthState(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  if (!saveState || typeof saveState !== 'object') {
    return { hp: null, wounded: false, lastRegenAtMs: nowMs };
  }
  if (!saveState.campHealth || typeof saveState.campHealth !== 'object') {
    saveState.campHealth = { hp: null, wounded: false, lastRegenAtMs: nowMs };
  }
  const ch = saveState.campHealth;
  if (typeof ch.lastRegenAtMs !== 'number' || !Number.isFinite(ch.lastRegenAtMs) || ch.lastRegenAtMs <= 0) {
    ch.lastRegenAtMs = nowMs;
  }
  ch.wounded = Boolean(ch.wounded);
  return ch;
}

function getCampHealthSnapshot(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const eff = saveState ? computeEffectiveStats(saveState) : { maxHp: 120, soupBuffPct: 0, soupBuffName: '' };
  const maxHp = Math.max(120, Math.round(Number(eff.maxHp) || 120));
  const ratePerSec = maxHp * CAMP_REGEN_RATE_PER_SEC;
  const soupBuffPct = Number(eff.soupBuffPct) || 0;
  const ch = ensureCampHealthState(saveState, nowMs);

  if (!ch.wounded && (ch.hp === null || ch.hp === undefined || Number(ch.hp) >= maxHp)) {
    return {
      hp: maxHp,
      hpFloat: maxHp,
      maxHp,
      ratio: 1,
      wounded: false,
      isRecovering: false,
      etaSec: 0,
      ratePerSec,
      lastRegenAtMs: ch.lastRegenAtMs,
      soupBuffPct,
      soupBuffActive: soupBuffPct > 0
    };
  }

  let elapsedSec = (nowMs - ch.lastRegenAtMs) / 1000;
  if (elapsedSec < 0) {
    ch.lastRegenAtMs = nowMs;
    elapsedSec = 0;
  }
  const baseHp = Math.max(0, Math.min(maxHp, Number(ch.hp) || Math.round(maxHp * CAMP_DEFEAT_HP_RATIO)));
  const liveHpFloat = Math.min(maxHp, baseHp + elapsedSec * ratePerSec);
  const fullNow = liveHpFloat >= maxHp - 0.05;
  if (fullNow) {
    ch.hp = maxHp;
    ch.wounded = false;
    ch.lastRegenAtMs = nowMs;
  }
  const liveHp = fullNow ? maxHp : Math.max(1, Math.min(maxHp, Math.floor(liveHpFloat + 0.5)));
  const etaSec = fullNow ? 0 : Math.max(1, Math.ceil((maxHp - liveHpFloat) / Math.max(0.01, ratePerSec)));
  return {
    hp: liveHp,
    hpFloat: fullNow ? maxHp : liveHpFloat,
    maxHp,
    ratio: fullNow ? 1 : Math.max(0, Math.min(1, liveHpFloat / maxHp)),
    wounded: !fullNow,
    isRecovering: !fullNow,
    etaSec,
    ratePerSec,
    lastRegenAtMs: ch.lastRegenAtMs,
    soupBuffPct,
    soupBuffActive: soupBuffPct > 0
  };
}

function applyDefeatWoundedState(saveState, explicitNowMs, options) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const eff = computeEffectiveStats(saveState);
  const maxHp = Math.max(120, Math.round(Number(eff.maxHp) || 120));
  const woundedHp = Math.max(1, Math.round(maxHp * CAMP_DEFEAT_HP_RATIO));
  saveState.campHealth = {
    hp: woundedHp,
    wounded: true,
    lastRegenAtMs: nowMs
  };
  if (!(options && options.skipPersist)) {
    persistSave(saveState);
  }
  return getCampHealthSnapshot(saveState, nowMs);
}

function restoreCampHealthFull(saveState, explicitNowMs, options) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const eff = computeEffectiveStats(saveState);
  const maxHp = Math.max(120, Math.round(Number(eff.maxHp) || 120));
  saveState.campHealth = {
    hp: maxHp,
    wounded: false,
    lastRegenAtMs: nowMs
  };
  if (!(options && options.skipPersist)) {
    persistSave(saveState);
  }
  return getCampHealthSnapshot(saveState, nowMs);
}

function healCampByAcupuncture(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const before = getCampHealthSnapshot(saveState, nowMs);
  const after = restoreCampHealthFull(saveState, nowMs);
  return {
    ok: true,
    wasWounded: before.wounded,
    healedAmount: Math.max(0, after.hp - before.hp),
    health: after,
    message: before.wounded
      ? '沈清茗以金针渡穴调息，气血瞬间回满，重创尽消！'
      : '沈清茗轻拭金针笑道：气血已然充盈安稳，随时可整装出猎！'
  };
}

function brewCampVitalitySoup(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, message: '存档异常，暂无法熬制灵汤' };
  }
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  const boarQty = Math.max(0, Math.floor(Number(saveState.materials.meat_boar) || 0));
  const deerQty = Math.max(0, Math.floor(Number(saveState.materials.meat_deer) || 0));
  let consumedId = '';
  let consumedName = '';
  if (boarQty >= 1) {
    consumedId = 'meat_boar';
    consumedName = '山猪肉';
  } else if (deerQty >= 1) {
    consumedId = 'meat_deer';
    consumedName = '鹿肉';
  } else {
    return {
      ok: false,
      boarQty,
      deerQty,
      message: '行囊中暂无山猪肉或鹿肉，请出猎获肉后再来熬制固本灵汤！'
    };
  }
  saveState.materials[consumedId] = Math.max(0, (Number(saveState.materials[consumedId]) || 0) - 1);
  const prevBuff = saveState.nextRoundBuff || {};
  applyNextRoundBuff(
    saveState,
    Object.assign({}, prevBuff, {
      teaName: prevBuff.teaName || '固本灵汤',
      soupBuffName: '固本灵汤',
      tempMaxHpPct: CAMP_SOUP_HP_BUFF_PCT,
      remainingRounds: Math.max(1, Number(prevBuff.remainingRounds) || 1)
    }),
    { skipPersist: true }
  );
  const after = restoreCampHealthFull(saveState, nowMs);
  return {
    ok: true,
    consumedId,
    consumedName,
    buffPct: CAMP_SOUP_HP_BUFF_PCT,
    health: after,
    message: `消耗${consumedName}×1熬制【固本灵汤】：气血回满至 ${after.maxHp}，下局护体气血上限 +15%！`
  };
}

function scaleHpProportionally(hp, oldMaxHp, newMaxHp) {
  const oMax = Math.max(1, Math.round(Number(oldMaxHp) || 120));
  const nMax = Math.max(1, Math.round(Number(newMaxHp) || 120));
  const curHp = Math.max(0, Math.min(oMax, Number(hp) || 0));
  return Math.max(1, Math.min(nMax, Math.round((curHp / oMax) * nMax)));
}

function syncProportionalHpOnMaxHpChange(saveState, beforeSnap, explicitNowMs, options) {
  if (!saveState || typeof saveState !== 'object' || !beforeSnap) return null;
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const eff = computeEffectiveStats(saveState);
  const newMaxHp = Math.max(120, Math.round(Number(eff.maxHp) || 120));
  const oldMaxHp = Math.max(120, Math.round(Number(beforeSnap.maxHp) || 120));
  const scaledHp = scaleHpProportionally(beforeSnap.hp, oldMaxHp, newMaxHp);
  const stillWounded = Boolean(beforeSnap.wounded && scaledHp < newMaxHp);
  saveState.campHealth = {
    hp: stillWounded ? scaledHp : newMaxHp,
    wounded: stillWounded,
    lastRegenAtMs: nowMs
  };
  if (!(options && options.skipPersist)) {
    persistSave(saveState);
  }
  return { oldHp: beforeSnap.hp, oldMaxHp, newHp: saveState.campHealth.hp, newMaxHp, wounded: stillWounded };
}

function createDefaultRescueVoucherState() {
  return {
    remaining: Math.max(0, Math.min(1, Math.floor(Number(ReleaseConfig.INITIAL_FREE_RESCUE_VOUCHERS) || 1))),
    grantedInitialOnce: true,
    totalConsumed: 0
  };
}

function ensureRescueVoucherState(saveState) {
  if (!saveState || typeof saveState !== 'object') return createDefaultRescueVoucherState();
  if (!saveState.rescueVoucher || typeof saveState.rescueVoucher !== 'object') {
    saveState.rescueVoucher = createDefaultRescueVoucherState();
  }
  const rv = saveState.rescueVoucher;
  rv.grantedInitialOnce = true;
  rv.totalConsumed = normNonNegInt(rv.totalConsumed);
  if (rv.totalConsumed > 0) {
    rv.remaining = 0;
  } else {
    rv.remaining = Math.min(1, normNonNegInt(rv.remaining));
  }
  return rv;
}

function getRescueVoucherCount(saveState) {
  return ensureRescueVoucherState(saveState).remaining;
}

function consumeRescueVoucher(saveState) {
  const rv = ensureRescueVoucherState(saveState);
  if (rv.remaining <= 0) {
    return { ok: false, remaining: 0, message: '免费救急券已核销完毕（新号仅赠一张且永不恢复）' };
  }
  rv.remaining = 0;
  rv.totalConsumed += 1;
  persistSave(saveState);
  return { ok: true, remaining: 0, totalConsumed: rv.totalConsumed, message: '已核销唯一免费救急券，救援立即生效！' };
}

const DAILY_FIXED_AFFIX_ROTATION = Object.freeze([
  { id: 'gale_pierce', name: '疾风破妄试炼', actId: 'forest_mist', stageLevel: 3, desc: '今日词缀：林间疾风劲吹，破招红圈奖励翻倍', goldBonus: 150, essenceBonus: 6 },
  { id: 'frost_shatter', name: '玄冰碎甲试炼', actId: 'snow_peak', stageLevel: 6, desc: '今日词缀：寒脊冰晶护体，射碎冰球额外回气', goldBonus: 165, essenceBonus: 6 },
  { id: 'ember_focus', name: '赤焰凝神试炼', actId: 'shennong_gorge', stageLevel: 12, desc: '今日词缀：幽谷炽焰涌动，凝神暴击增伤二成', goldBonus: 180, essenceBonus: 8 }
]);

function createDefaultRecallHooksState(nowMs) {
  const dk = getBeijingDateKeyFromMs(nowMs || Date.now());
  return {
    myMiniappClaimed: false,
    dailyChallengeDateKey: dk,
    dailyChallengeCleared: false,
    realAdErrorDateKey: dk,
    realAdErrorUsed: 0
  };
}

function ensureRecallHooksState(saveState, explicitNowMs) {
  if (!saveState || typeof saveState !== 'object') return createDefaultRecallHooksState(explicitNowMs);
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const dk = getBeijingDateKeyFromMs(nowMs);
  if (!saveState.recallHooks || typeof saveState.recallHooks !== 'object') {
    saveState.recallHooks = createDefaultRecallHooksState(nowMs);
  }
  const rh = saveState.recallHooks;
  rh.myMiniappClaimed = Boolean(rh.myMiniappClaimed);
  if (rh.dailyChallengeDateKey !== dk) {
    rh.dailyChallengeDateKey = dk;
    rh.dailyChallengeCleared = false;
  } else {
    rh.dailyChallengeCleared = Boolean(rh.dailyChallengeCleared);
  }
  if (rh.realAdErrorDateKey !== dk) {
    rh.realAdErrorDateKey = dk;
    rh.realAdErrorUsed = 0;
  } else {
    rh.realAdErrorUsed = normNonNegInt(rh.realAdErrorUsed);
  }
  return rh;
}

function claimAddToMyMiniappReward(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return { ok: false, message: '存档尚未就绪' };
  }
  const rh = ensureRecallHooksState(saveState);
  if (rh.myMiniappClaimed) {
    return { ok: false, alreadyClaimed: true, message: '【添加到我的小程序】专属珍品厚礼已领取过（单号限一次）' };
  }
  rh.myMiniappClaimed = true;
  if (!saveState.materials || typeof saveState.materials !== 'object') saveState.materials = {};
  saveState.materials.relic_sunbow_shard_2 = (Number(saveState.materials.relic_sunbow_shard_2) || 0) + 1;
  saveState.gold = (Number(saveState.gold) || 0) + 180;
  const LootEngineRef = require('./LootEngine');
  const rareGear = LootEngineRef.generateEquipmentByRarity('rare', saveState.difficulty || 'normal');
  if (rareGear) {
    addEquipmentToBag(saveState, rareGear);
  }
  persistSave(saveState);
  return {
    ok: true,
    rewardGear: rareGear,
    shardId: 'relic_sunbow_shard_2',
    goldGain: 180,
    message: `收藏厚礼入囊：获【射日神弓残片·贰】×1、珍品【${rareGear ? rareGear.name : '百炼猎弓'}】与猎金×180！`
  };
}

function getDailyFixedAffixChallenge(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const rh = ensureRecallHooksState(saveState, nowMs);
  const dk = rh.dailyChallengeDateKey;
  const idx = fnv1aUint32(dk) % DAILY_FIXED_AFFIX_ROTATION.length;
  const spec = DAILY_FIXED_AFFIX_ROTATION[idx];
  return Object.assign({ dateKey: dk, clearedToday: rh.dailyChallengeCleared }, spec);
}

function completeDailyFixedAffixChallenge(saveState, explicitNowMs) {
  if (!saveState || typeof saveState !== 'object') return { ok: false, alreadyCleared: false };
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  verifyMartialAndCampfireIntegrity(saveState, nowMs);
  const rh = ensureRecallHooksState(saveState, nowMs);
  const ch = getDailyFixedAffixChallenge(saveState, nowMs);
  if (rh.dailyChallengeCleared) {
    return { ok: true, alreadyCleared: true, challenge: ch, goldGain: 0, essenceGain: 0 };
  }
  rh.dailyChallengeCleared = true;
  saveState.gold = (Number(saveState.gold) || 0) + ch.goldBonus;
  saveState.essence = (Number(saveState.essence) || 0) + ch.essenceBonus;
  persistSave(saveState);
  return {
    ok: true,
    alreadyCleared: false,
    challenge: ch,
    goldGain: ch.goldBonus,
    essenceGain: ch.essenceBonus,
    message: `今日词缀【${ch.name}】首破！额外获猎金+${ch.goldBonus}、玄铁精粹+${ch.essenceBonus}！`
  };
}

module.exports = {
  CAMP_DEFEAT_HP_RATIO,
  CAMP_REGEN_RATE_PER_SEC,
  CAMP_SOUP_HP_BUFF_PCT,
  ensureCampHealthState,
  getCampHealthSnapshot,
  applyDefeatWoundedState,
  restoreCampHealthFull,
  healCampByAcupuncture,
  brewCampVitalitySoup,
  scaleHpProportionally,
  syncProportionalHpOnMaxHpChange,
  createDefaultRescueVoucherState,
  ensureRescueVoucherState,
  getRescueVoucherCount,
  consumeRescueVoucher,
  DAILY_FIXED_AFFIX_ROTATION,
  createDefaultRecallHooksState,
  ensureRecallHooksState,
  claimAddToMyMiniappReward,
  getDailyFixedAffixChallenge,
  completeDailyFixedAffixChallenge,
  EQUIPMENT_SLOTS,
  SLOT_CN_NAMES,
  MIGRATIONS,
  SAVE_SCHEMA_VERSION_V2,
  computeSaveFnv1aChecksum,
  runSaveMigrations,
  QIANKUN_TAB_CAPACITY,
  migrateEquipped5To10,
  normalizeEquipmentObject,
  isRingLikeItem,
  isAmuletLikeItem,
  MAX_BAG_EQUIPMENT,
  MAX_CHARM_STASH,
  MAX_QIANKUN_STASH,
  CAMPFIRE_PATROL_MAX_HOURS,
  CAMPFIRE_PATROL_MAX_MINUTES,
  PERSIST_WARN_COOLDOWN_MS,
  TOWER_DAILY_LIMIT,
  CLOCK_BACKWARD_TOLERANCE_MS,
  createMulberry32,
  fnv1aHash32,
  murmur3Mix32,
  buildCanonicalTowerSigPayload,
  createDefaultTowerState,
  createDefaultCampfirePatrolState,
  ensureCampfirePatrolState,
  computeTowerIntegrityHash,
  syncTowerRunSnapshot,
  verifyTowerIntegrity,
  verifyProgressionIntegrity,
  verifyMartialAndCampfireIntegrity,
  getMaterialMeta,
  createDefaultQiankunStash,
  ensureQiankunStashState,
  getQiankunStashSummary,
  depositEquipmentToStash,
  withdrawEquipmentFromStash,
  equipFromQiankunStash,
  depositCharmToStash,
  withdrawCharmFromStash,
  equipCharmFromQiankunStash,
  depositMaterialToStash,
  withdrawMaterialFromStash,
  toggleItemLock,
  sortQiankunStash,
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
  computeCampfirePatrolPreview,
  claimCampfirePatrolRewards,
  toggleAutoSmeltCommon,
  smeltCommonEquipmentToEssence,
  TAVERN_DAILY_FREE_TICKETS,
  TAVERN_DAILY_HUNT_DROP_MAX,
  TAVERN_DAILY_AD_REFILL_MAX,
  TAVERN_FORGE_RECIPES,
  createDefaultTavernState,
  ensureTavernState,
  tryAwardBossTavernTicket,
  refillTavernTicketViaAd,
  craftFromTavernBlueprint,
  refillCampBaseArrows,
  claimNewbieGift,
  normalizeClearedStageKeys
};
