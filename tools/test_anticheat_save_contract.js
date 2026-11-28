'use strict';

/**
 * 《山海猎魂录》v1.1.0 存档契约、5C 三项安全加固与 L1-L5 五层防作弊专项单元测试
 * 覆盖：5C-1 字段白名单+固定键序+定点归一化 FNV-1a+Murmur3Mix 签名、
 *       5C-2 影子整包深拷贝回滚（含伪造 activeRun 强置 null）、
 *       5C-3 P4 早夭折戟护符单事务原子落盘、
 *       L1-L5 五层防作弊（4500ms/nonce/1004分享兜底2次上限/首层扣票+Mulberry32/单调时钟/SSV预埋）、
 *       v1.0.2 旧档平滑迁移与 guofeng_matrix_save_v1 跨游契约兼容。
 */

const assert = require('assert');
const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const MartialArts = require('../core/MartialArts');
const TowerController = require('../core/TowerController');
const AdManager = require('../core/AdManager');
const LootEngine = require('../core/LootEngine');
const ReleaseConfig = require('../core/ReleaseConfig');

function makeMockWx(store, hooks) {
  const h = hooks || {};
  return {
    __isPreviewShim: true,
    getStorageSync(key) {
      if (!Object.prototype.hasOwnProperty.call(store, key)) return '';
      return JSON.parse(JSON.stringify(store[key]));
    },
    setStorageSync(key, val) {
      if (typeof h.onWrite === 'function') h.onWrite(key, val);
      store[key] = JSON.parse(JSON.stringify(val));
    },
    removeStorageSync(key) {
      delete store[key];
    },
    shareAppMessage(opts) {
      if (typeof h.onShare === 'function') h.onShare(opts);
    },
    createRewardedVideoAd() {
      return {
        onClose(cb) { if (typeof h.onBindClose === 'function') h.onBindClose(cb); },
        offClose() {},
        onError(cb) { if (typeof h.onBindError === 'function') h.onBindError(cb); },
        offError() {},
        load() { return Promise.resolve(); },
        show() { return Promise.resolve(); }
      };
    }
  };
}

function runAllTests() {
  const baseNow = 1795600000000;

  // =========================================================================
  // 1. 5C-1 Canonical Whitelist FNV-1a + Murmur3Mix Signature & Anti-False-Positive
  // =========================================================================
  const circularTemp = { label: 'ephemeral' };
  circularTemp.self = circularTemp;

  const towerStateA = {
    dateKey: '2026-11-25',
    dailyResetKey: '2026-11-25',
    dailyUsed: 2,
    maxObservedEpochMs: baseNow + 1000,
    clockFrozen: false,
    towerBossPity: 0.30000000000000004,
    floor10FirstCleared: false,
    highestFloorCleared: 6,
    lastRunSeed: 20261125,
    p3DailyUsed: 1,
    p4DailyUsed: 0,
    shareFallbackDateKey: '2026-11-25',
    shareFallbackUsed: 1,
    dailyAdCounts: {
      tower_early_slip_refund: 0,
      tower_double_appraisal: 1,
      tower_last_stand_revive: 0,
      tower_wave_resupply: 1,
      dateKey: '2026-11-25'
    },
    activeRun: {
      runId: 'tr_canonical_1',
      runSeed: 20261125,
      rngStep: 12,
      floor: 3,
      currentFloor: 3,
      wave: 2,
      phase: 'climb',
      hp: 85.0000002,
      maxHp: 100,
      apArrows: 11,
      buffs: {
        chillSlowTimer: 0,
        tripleVolleyTimer: 4.5000001,
        jinwuChillImmuneCharges: 1,
        jinwuCritBonus: 0.3500000001,
        jinwuBuffTimer: 11.999999
      },
      pendingLoot: {
        essence: 9,
        gold: 125,
        equipments: [
          { slot: 'ring', rarity: 'rare', templateId: 'eq_b', instanceId: 'inst_2' },
          { instanceId: 'inst_1', templateId: 'eq_a', rarity: 'magic', slot: 'helm' }
        ]
      },
      settled: false,
      p1Used: true,
      p2Used: false,
      p3Count: 0,
      p4Eligible: true,
      adUsed: {
        tower_early_slip_refund: false,
        tower_double_appraisal: false,
        tower_last_stand_revive: false,
        tower_wave_resupply: true
      },
      _nonWhitelistedCircularRef: circularTemp
    }
  };

  const towerStateB = {
    shareFallbackUsed: 1,
    shareFallbackDateKey: '2026-11-25',
    p4DailyUsed: 0,
    p3DailyUsed: 1,
    lastRunSeed: 20261125,
    highestFloorCleared: 6,
    floor10FirstCleared: false,
    towerBossPity: 0.3,
    clockFrozen: false,
    maxObservedEpochMs: baseNow + 1000,
    dailyUsed: 2,
    dailyResetKey: '2026-11-25',
    dateKey: '2026-11-25',
    dailyAdCounts: {
      dateKey: '2026-11-25',
      tower_wave_resupply: 1,
      tower_last_stand_revive: 0,
      tower_double_appraisal: 1,
      tower_early_slip_refund: 0
    },
    activeRun: {
      adUsed: {
        tower_wave_resupply: true,
        tower_last_stand_revive: false,
        tower_double_appraisal: false,
        tower_early_slip_refund: false
      },
      p4Eligible: true,
      p3Count: 0,
      p2Used: false,
      p1Used: true,
      settled: false,
      pendingLoot: {
        equipments: [
          { instanceId: 'inst_1', templateId: 'eq_a', rarity: 'magic', slot: 'helm' },
          { instanceId: 'inst_2', templateId: 'eq_b', rarity: 'rare', slot: 'ring' }
        ],
        gold: 125,
        essence: 9
      },
      buffs: {
        jinwuBuffTimer: 12.0,
        jinwuCritBonus: 0.35,
        jinwuChillImmuneCharges: 1,
        tripleVolleyTimer: 4.5,
        chillSlowTimer: 0
      },
      apArrows: 11,
      maxHp: 100,
      hp: 85,
      phase: 'climb',
      wave: 2,
      currentFloor: 3,
      floor: 3,
      rngStep: 12,
      runSeed: 20261125,
      runId: 'tr_canonical_1'
    }
  };

  const sigA = SaveContract.computeTowerIntegrityHash(towerStateA);
  const sigB = SaveContract.computeTowerIntegrityHash(towerStateB);
  assert.strictEqual(sigA.length, 16, 'integritySig must be 16-char FNV-1a + Murmur3Mix hex');
  assert.strictEqual(sigA, sigB, 'Canonical sig must ignore key order, float jitter, and circular non-whitelisted props');

  // Verify every critical field triggers signature change when tampered
  const tamperProbes = [
    ['activeRun.floor', (s) => { s.activeRun.floor = 10; s.activeRun.currentFloor = 10; }],
    ['activeRun.wave', (s) => { s.activeRun.wave = 5; }],
    ['activeRun.runSeed', (s) => { s.activeRun.runSeed = 12345; }],
    ['activeRun.rngStep', (s) => { s.activeRun.rngStep = 99; }],
    ['activeRun.hp', (s) => { s.activeRun.hp = 999; }],
    ['activeRun.apArrows', (s) => { s.activeRun.apArrows = 99; }],
    ['activeRun.buffs.jinwuBuffTimer', (s) => { s.activeRun.buffs.jinwuBuffTimer = 99; }],
    ['activeRun.pendingLoot.gold', (s) => { s.activeRun.pendingLoot.gold = 9999; }],
    ['activeRun.pendingLoot.equipments', (s) => { s.activeRun.pendingLoot.equipments.push({ instanceId: 'inst_3', templateId: 'leg_x', rarity: 'legendary', slot: 'mainHand' }); }],
    ['activeRun.p1Used', (s) => { s.activeRun.p1Used = false; }],
    ['activeRun.p2Used', (s) => { s.activeRun.p2Used = true; }],
    ['activeRun.p3Count', (s) => { s.activeRun.p3Count = 1; }],
    ['activeRun.p4Eligible', (s) => { s.activeRun.p4Eligible = false; }],
    ['dailyUsed', (s) => { s.dailyUsed = 0; }],
    ['dailyResetKey', (s) => { s.dailyResetKey = '2026-11-24'; }],
    ['p3DailyUsed', (s) => { s.p3DailyUsed = 0; }],
    ['p4DailyUsed', (s) => { s.p4DailyUsed = 1; }],
    ['shareFallbackUsed', (s) => { s.shareFallbackUsed = 0; }],
    ['maxObservedEpochMs', (s) => { s.maxObservedEpochMs = baseNow - 5000; }],
    ['towerBossPity', (s) => { s.towerBossPity = 2.5; }]
  ];
  for (const [label, mutate] of tamperProbes) {
    const copy = JSON.parse(JSON.stringify(towerStateB));
    mutate(copy);
    assert.notStrictEqual(
      SaveContract.computeTowerIntegrityHash(copy),
      sigB,
      `5C-1 integritySig must change when tampering ${label}`
    );
  }
  console.log('TEST_1_5C1_CANONICAL_WHITELIST_SIG: PASS');

  // =========================================================================
  // 2. 5C-2 Shadow Full Deep-Copy Rollback (Forged activeRun -> forced null)
  // =========================================================================
  const store2 = {};
  global.wx = makeMockWx(store2);
  const cleanSave = SaveContract.createDefaultSave();
  cleanSave.gold = 7654;
  cleanSave.arrows = 88;
  cleanSave.essence = 42;
  cleanSave.statsRecord.act1Stage3FirstCleared = true;
  cleanSave.tower = SaveContract.createDefaultTowerState(baseNow + 2000);
  cleanSave.tower.dailyUsed = 2;
  cleanSave.tower.activeRun = null;
  SaveContract.persistSave(cleanSave);

  // Inject forged activeRun into main save while shadow.activeRun is null
  const tamperedMain = JSON.parse(JSON.stringify(store2[ReleaseConfig.LOCAL_SAVE_KEY]));
  tamperedMain.tower.activeRun = {
    runId: 'tr_forged_boss',
    runSeed: 7777,
    floor: 10,
    currentFloor: 10,
    wave: 5,
    hp: 9999,
    apArrows: 999,
    settled: false,
    p1Used: false,
    p2Used: false,
    p3Count: 0,
    p4Eligible: false,
    adUsed: { tower_wave_resupply: false, tower_last_stand_revive: false, tower_double_appraisal: false, tower_early_slip_refund: false }
  };
  store2[ReleaseConfig.LOCAL_SAVE_KEY] = tamperedMain;

  const verifyForged = SaveContract.verifyTowerIntegrity(tamperedMain, baseNow + 2500);
  assert.strictEqual(verifyForged.ok, true);
  assert.strictEqual(verifyForged.tampered, true, 'Forged activeRun must be detected');
  assert.strictEqual(verifyForged.rolledBack, true, 'Forged activeRun must trigger rollback');
  assert.strictEqual(tamperedMain.tower.activeRun, null, 'shadow.activeRun===null must forcibly clear main activeRun to null');
  assert.strictEqual(tamperedMain.gold, 7654, 'Mainline gold preserved on rollback');
  assert.strictEqual(tamperedMain.arrows, 88, 'Mainline arrows preserved on rollback');
  assert.strictEqual(tamperedMain.essence, 42, 'Mainline essence preserved on rollback');
  const persistedMain2 = store2[ReleaseConfig.LOCAL_SAVE_KEY];
  assert.strictEqual(persistedMain2.tower.activeRun, null, 'Synced main storage must have activeRun===null');
  assert.strictEqual(
    persistedMain2.tower.integritySig,
    SaveContract.computeTowerIntegrityHash(persistedMain2.tower),
    'Synced main storage must hold recomputed valid integritySig'
  );
  console.log('TEST_2_5C2_FORGED_ACTIVE_RUN_ROLLBACK_NULL: PASS');

  // =========================================================================
  // 3. 5C-3 P4 Early Slip Refund Single-Transaction Atomic Persist + L1 Proof
  // =========================================================================
  const store3 = {};
  const writes3 = { main: 0, shadow: 0 };
  let closeCb3 = null;
  global.wx = makeMockWx(store3, {
    onWrite(k) {
      if (k === ReleaseConfig.LOCAL_SAVE_KEY) writes3.main += 1;
      if (k === ReleaseConfig.SHADOW_SAVE_KEY) writes3.shadow += 1;
    },
    onBindClose(cb) { closeCb3 = cb; }
  });
  AdManager.resetInstanceForTest();

  const p4Save = SaveContract.createDefaultSave();
  p4Save.gold = 500;
  p4Save.essence = 30;
  p4Save.statsRecord.act1Stage3FirstCleared = true;
  p4Save.tower = SaveContract.createDefaultTowerState(baseNow + 10000);
  p4Save.tower.dailyUsed = 1;
  SaveContract.persistSave(p4Save);

  // 3a. Non-preview <4500ms skip must reject with 0 writes and 0 deduction
  writes3.main = 0;
  writes3.shadow = 0;
  let clock3 = 100000;
  let fastRes = null;
  TowerController.claimP4EarlySlipRefund(
    p4Save,
    { floorReached: 2, earlySlipRefundClaimed: false, canEarlySlipRefundP4: true, earlySlipGoldAdded: 100, earlySlipEssenceAdded: 9 },
    { isPreviewMode: false, nowFn: () => clock3 },
    (r) => { fastRes = r; }
  );
  clock3 += 2000;
  closeCb3({ isEnded: true });
  assert.strictEqual(fastRes.ok, false, '<4500ms non-preview P4 must be blocked');
  assert.strictEqual(fastRes.reason, 'too_fast_skip');
  assert.strictEqual(p4Save.gold, 500, 'Gold untouched on <4500ms reject');
  assert.strictEqual(p4Save.essence, 30, 'Essence untouched on <4500ms reject');
  assert.strictEqual(writes3.main, 0, 'Zero main writes on rejected P4');
  assert.strictEqual(writes3.shadow, 0, 'Zero shadow writes on rejected P4');

  // 3b. Valid P4 (>=4500ms) must complete in strictly 1 main write & 1 shadow write
  let okRes = null;
  const p4Settle = { floorReached: 3, earlySlipRefundClaimed: false, canEarlySlipRefundP4: true, earlySlipGoldAdded: 120, earlySlipEssenceAdded: 10 };
  TowerController.claimP4EarlySlipRefund(
    p4Save,
    p4Settle,
    { isPreviewMode: false, nowFn: () => clock3 },
    (r) => { okRes = r; }
  );
  clock3 += 4800;
  closeCb3({ isEnded: true });
  assert.strictEqual(okRes.ok, true, 'Valid >=4500ms P4 refund must succeed');
  assert.strictEqual(p4Save.tower.dailyUsed, 0, 'dailyUsed refunded from 1 to 0');
  assert.strictEqual(p4Save.tower.p4DailyUsed, 1, 'p4DailyUsed incremented to 1');
  assert.strictEqual(p4Save.gold, 380, 'Gold deducted atomically');
  assert.strictEqual(p4Save.essence, 20, 'Essence deducted atomically');
  assert.strictEqual(p4Save.tower.activeRun, null, 'activeRun cleared to null');
  assert.strictEqual(writes3.main, 1, `Expected strictly 1 main write, got ${writes3.main}`);
  assert.strictEqual(writes3.shadow, 1, `Expected strictly 1 shadow write, got ${writes3.shadow}`);

  // 3c. Replaying same nonce directly against SaveContract must reject
  const p4ReplaySave = SaveContract.createDefaultSave();
  p4ReplaySave.gold = 200;
  p4ReplaySave.tower = SaveContract.createDefaultTowerState(baseNow + 15000);
  p4ReplaySave.tower.dailyUsed = 1;
  SaveContract.persistSave(p4ReplaySave);
  AdManager.registerIssuedAdProof({ rewarded: true, nonce: 'fixed_nonce_test_1', placementId: 'tower_early_slip_refund', mode: 'rewarded_video', elapsedMs: 5000 });
  const directFirst = SaveContract.applyTowerEarlySlipRefund(p4ReplaySave, 2, {
    nowMs: baseNow + 15100,
    goldToDeduct: 50,
    essenceToDeduct: 0,
    adProof: { rewarded: true, nonce: 'fixed_nonce_test_1', mode: 'rewarded_video', isPreview: false, elapsedMs: 5000 },
    requireAdProof: true
  });
  assert.strictEqual(directFirst.ok, true);
  p4ReplaySave.tower.dailyAdCounts.tower_early_slip_refund = 0;
  p4ReplaySave.tower.p4DailyUsed = 0;
  p4ReplaySave.tower.dailyUsed = 1;
  SaveContract.persistSave(p4ReplaySave);
  const directReplay = SaveContract.applyTowerEarlySlipRefund(p4ReplaySave, 2, {
    nowMs: baseNow + 15200,
    goldToDeduct: 50,
    essenceToDeduct: 0,
    adProof: { rewarded: true, nonce: 'fixed_nonce_test_1', mode: 'rewarded_video', isPreview: false, elapsedMs: 5000 },
    requireAdProof: true
  });
  assert.strictEqual(directReplay.ok, false, 'Replayed nonce must be rejected');
  assert.strictEqual(directReplay.code, 'nonce_replayed');
  assert.strictEqual(p4ReplaySave.gold, 150, 'Gold must not be deducted again on replayed nonce');

  // 3d. Direct call without adProof or with bogus non-video mode must be unconditionally rejected
  const noProofRes = SaveContract.applyTowerEarlySlipRefund(p4ReplaySave, 2, {
    nowMs: baseNow + 15300,
    goldToDeduct: 50,
    essenceToDeduct: 0
  });
  assert.strictEqual(noProofRes.ok, false, 'Direct call without adProof must reject');
  assert.strictEqual(noProofRes.code, 'ad_not_rewarded');
  const bogusModeRes = SaveContract.applyTowerEarlySlipRefund(p4ReplaySave, 2, {
    nowMs: baseNow + 15350,
    goldToDeduct: 50,
    essenceToDeduct: 0,
    adProof: { rewarded: true, nonce: 'bogus_mode_nonce_1', mode: 'bogus_bypass', isPreview: false, elapsedMs: 10 }
  });
  assert.strictEqual(bogusModeRes.ok, false, 'Bogus non-video mode in non-preview must reject');
  assert.strictEqual(bogusModeRes.code, 'unverified_ad_proof');

  // 3e. P4 via 1004 share fallback must succeed atomically in 1 main + 1 shadow write with zero false rollback
  const store3e = {};
  const writes3e = { main: 0, shadow: 0 };
  let errCb3e = null;
  let share3e = 0;
  global.wx = makeMockWx(store3e, {
    onWrite(k) {
      if (k === ReleaseConfig.LOCAL_SAVE_KEY) writes3e.main += 1;
      if (k === ReleaseConfig.SHADOW_SAVE_KEY) writes3e.shadow += 1;
    },
    onBindError(cb) { errCb3e = cb; },
    onShare() { share3e += 1; }
  });
  AdManager.resetInstanceForTest();
  const p4ShareSave = SaveContract.createDefaultSave();
  p4ShareSave.gold = 300;
  p4ShareSave.essence = 18;
  p4ShareSave.tower = SaveContract.createDefaultTowerState(baseNow + 16000);
  p4ShareSave.tower.dailyUsed = 1;
  SaveContract.persistSave(p4ShareSave);
  writes3e.main = 0;
  writes3e.shadow = 0;
  let p4ShareRes = null;
  TowerController.claimP4EarlySlipRefund(
    p4ShareSave,
    { floorReached: 2, earlySlipRefundClaimed: false, canEarlySlipRefundP4: true, earlySlipGoldAdded: 70, earlySlipEssenceAdded: 5 },
    { isPreviewMode: false, nowEpochMs: baseNow + 16000 },
    (r) => { p4ShareRes = r; }
  );
  errCb3e({ errCode: 1004, errMsg: 'no ad 1004' });
  assert.strictEqual(p4ShareRes && p4ShareRes.ok, true, 'P4 via 1004 share fallback must succeed cleanly');
  assert.strictEqual(share3e, 1, '1004 share fallback must invoke shareAppMessage once');
  assert.strictEqual(p4ShareSave.tower.shareFallbackUsed, 1, 'shareFallbackUsed must persist as 1');
  assert.strictEqual(p4ShareSave.tower.dailyUsed, 0, 'dailyUsed refunded via 1004 fallback');
  assert.strictEqual(p4ShareSave.tower.p4DailyUsed, 1, 'p4DailyUsed incremented via 1004 fallback');
  assert.strictEqual(p4ShareSave.gold, 230, 'Gold deducted atomically via 1004 fallback');
  assert.strictEqual(p4ShareSave.essence, 13, 'Essence deducted atomically via 1004 fallback');
  assert.strictEqual(writes3e.main, 1, `P4 1004 fallback must perform strictly 1 main write, got ${writes3e.main}`);
  assert.strictEqual(writes3e.shadow, 1, `P4 1004 fallback must perform strictly 1 shadow write, got ${writes3e.shadow}`);

  // 3f. Persist failure during P4 must roll back memory state & keep shadow consistent without consuming nonce
  const store3f = {};
  let failMainWrite = false;
  global.wx = {
    __isPreviewShim: true,
    getStorageSync(k) { return Object.prototype.hasOwnProperty.call(store3f, k) ? JSON.parse(JSON.stringify(store3f[k])) : ''; },
    setStorageSync(k, v) {
      if (failMainWrite && k === ReleaseConfig.LOCAL_SAVE_KEY) {
        throw new Error('ENOSPC: storage full');
      }
      store3f[k] = JSON.parse(JSON.stringify(v));
    }
  };
  const p4FailSave = SaveContract.createDefaultSave();
  p4FailSave.gold = 400;
  p4FailSave.essence = 25;
  p4FailSave.tower = SaveContract.createDefaultTowerState(baseNow + 17000);
  p4FailSave.tower.dailyUsed = 1;
  SaveContract.persistSave(p4FailSave);
  const sigBeforeFail = store3f[ReleaseConfig.SHADOW_SAVE_KEY].integritySig;
  failMainWrite = true;
  AdManager.registerIssuedAdProof({ rewarded: true, nonce: 'persist_fail_nonce_1', placementId: 'tower_early_slip_refund', mode: 'rewarded_video', elapsedMs: 5100 });
  const persistFailRes = SaveContract.applyTowerEarlySlipRefund(p4FailSave, 2, {
    nowMs: baseNow + 17100,
    goldToDeduct: 80,
    essenceToDeduct: 6,
    adProof: { rewarded: true, nonce: 'persist_fail_nonce_1', mode: 'rewarded_video', isPreview: false, elapsedMs: 5100 }
  });
  assert.strictEqual(persistFailRes.ok, false, 'Storage write failure must return ok: false');
  assert.strictEqual(persistFailRes.code, 'persist_failed');
  assert.strictEqual(p4FailSave.gold, 400, 'Gold must roll back on storage failure');
  assert.strictEqual(p4FailSave.essence, 25, 'Essence must roll back on storage failure');
  assert.strictEqual(p4FailSave.tower.dailyUsed, 1, 'dailyUsed must roll back on storage failure');
  assert.strictEqual(p4FailSave.tower.p4DailyUsed, 0, 'p4DailyUsed must roll back on storage failure');
  assert.strictEqual(store3f[ReleaseConfig.SHADOW_SAVE_KEY].integritySig, sigBeforeFail, 'Shadow must remain unchanged on main write failure');
  failMainWrite = false;
  const retryAfterFailRes = SaveContract.applyTowerEarlySlipRefund(p4FailSave, 2, {
    nowMs: baseNow + 17200,
    goldToDeduct: 80,
    essenceToDeduct: 6,
    adProof: { rewarded: true, nonce: 'persist_fail_nonce_1', mode: 'rewarded_video', isPreview: false, elapsedMs: 5100 }
  });
  assert.strictEqual(retryAfterFailRes.ok, true, 'Unconsumed nonce must succeed once storage recovers');
  console.log('TEST_3_5C3_P4_SINGLE_ATOMIC_PERSIST_AND_NONCE: PASS');

  // =========================================================================
  // 4. L1-L5 Five-Layer Anti-Cheat Full Proof
  // =========================================================================
  const store4 = {};
  let closeCb4 = null;
  let errCb4 = null;
  let shareCount4 = 0;
  global.wx = makeMockWx(store4, {
    onBindClose(cb) { closeCb4 = cb; },
    onBindError(cb) { errCb4 = cb; },
    onShare() { shareCount4 += 1; }
  });
  AdManager.resetInstanceForTest();

  const acSave = SaveContract.createDefaultSave();
  acSave.statsRecord.act1Stage3FirstCleared = true;
  acSave.tower = SaveContract.createDefaultTowerState(baseNow + 20000);
  SaveContract.persistSave(acSave);

  // L1: Early close = 0 reward + Double close fires once
  let earlyRes = null;
  AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: acSave, isPreviewMode: false, nowFn: () => 10000 }, (r) => { earlyRes = r; });
  closeCb4({ isEnded: false });
  assert.strictEqual(earlyRes.rewarded, false);
  assert.strictEqual(earlyRes.reason, 'closed_early');

  let doubleCount = 0;
  let clk4 = 10000;
  let lastProof = null;
  AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: acSave, isPreviewMode: false, nowFn: () => clk4 }, (r) => {
    if (r.rewarded) { doubleCount += 1; lastProof = r; }
  });
  clk4 += 5000;
  closeCb4({ isEnded: true });
  closeCb4({ isEnded: true });
  assert.strictEqual(doubleCount, 1, 'L1 double close must fire strictly once');
  assert(lastProof && lastProof.nonce && lastProof.ssvPayload, 'L1/L5 proof must include nonce and ssvPayload');

  // L2: 1004 no-fill share fallback capped at 2/day
  let f1 = null;
  let f2 = null;
  let f3 = null;
  AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: acSave, isPreviewMode: false, nowEpochMs: baseNow + 20000 }, (r) => { f1 = r; });
  errCb4({ errCode: 1004, errMsg: 'no ad 1004' });
  AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: acSave, isPreviewMode: false, nowEpochMs: baseNow + 21000 }, (r) => { f2 = r; });
  errCb4({ errCode: 1004, errMsg: 'no ad 1004' });
  AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: acSave, isPreviewMode: false, nowEpochMs: baseNow + 22000 }, (r) => { f3 = r; });
  errCb4({ errCode: 1004, errMsg: 'no ad 1004' });
  assert.strictEqual(f1.rewarded && f1.mode === 'share_fallback_1004', true);
  assert.strictEqual(f2.rewarded && f2.mode === 'share_fallback_1004', true);
  assert.strictEqual(f3.rewarded === false && f3.reason === 'share_fallback_exhausted', true);
  assert.strictEqual(shareCount4, 2, 'L2 1004 share fallback must cap strictly at 2/day');
  assert.strictEqual(acSave.tower.shareFallbackUsed, 2);

  // L3: Entry deducts ticket atomically + Mulberry32 deterministic loot (incl. instanceId) + resume keeps runSeed
  const enter1 = SaveContract.beginTowerRun(acSave, { startFloor: 1, fixedSeed: 987654321, nowMs: baseNow + 23000 });
  assert.strictEqual(enter1.ok, true);
  assert.strictEqual(enter1.dailyUsed, 1);
  const resume1 = SaveContract.beginTowerRun(acSave, { startFloor: 1, nowMs: baseNow + 23500 });
  assert.strictEqual(resume1.ok, true);
  assert.strictEqual(resume1.resumed, true);
  assert.strictEqual(resume1.run.runSeed, 987654321, 'L3 resume must preserve locked runSeed');
  assert.strictEqual(resume1.dailyUsed, 1, 'L3 resume must not double-deduct ticket');

  const loot1 = LootEngine.rollTowerSettlementLoot({ floorReached: 10, floor10Cleared: true, runSeed: 987654321, towerBossPity: 1.0, ownedLegendaryIds: [] });
  const loot2 = LootEngine.rollTowerSettlementLoot({ floorReached: 10, floor10Cleared: true, runSeed: 987654321, towerBossPity: 1.0, ownedLegendaryIds: [] });
  assert.deepStrictEqual(loot1, loot2, 'L3 Mulberry32 seeded settlement loot must match full object including instanceId');

  // L4: Monotonic clock rollback freezes tower & blocks ads
  const frozenAttempt = SaveContract.beginTowerRun(acSave, { nowMs: baseNow + 23500 - 3600 * 1000, forceNewRun: true });
  assert.strictEqual(frozenAttempt.ok, false);
  assert.strictEqual(frozenAttempt.frozen, true);
  let adFrozenRes = null;
  AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: acSave, isPreviewMode: false }, (r) => { adFrozenRes = r; });
  assert.strictEqual(adFrozenRes.rewarded, false);
  assert.strictEqual(adFrozenRes.reason, 'clock_frozen');

  // Unfreeze when clock catches up to watermark
  const unfrozenCheck = SaveContract.verifyTowerIntegrity(acSave, baseNow + 25000);
  assert.strictEqual(unfrozenCheck.ok, true);
  assert.strictEqual(unfrozenCheck.clockFrozen, false);

  // L5: SSV pre-buried verifier hook (reject + accept)
  let ssvRej = null;
  let clkSsv = 20000;
  AdManager.showRewardedPlacement(
    'tower_wave_resupply',
    {
      saveState: acSave,
      isPreviewMode: false,
      nowFn: () => clkSsv,
      ssvVerifier: () => ({ ok: false, reason: 'ssv_invalid_sig' })
    },
    (r) => { ssvRej = r; }
  );
  clkSsv += 5000;
  closeCb4({ isEnded: true });
  assert.strictEqual(ssvRej.rewarded, false);
  assert.strictEqual(ssvRej.reason, 'ssv_invalid_sig', 'L5 SSV rejection must block reward');
  console.log('TEST_4_L1_TO_L5_ANTICHEAT: PASS');

  // =========================================================================
  // 5. v1.0.2 Old Save Smooth Migration + guofeng_matrix_save_v1 Compatibility
  // =========================================================================
  const store5 = {
    [ReleaseConfig.LOCAL_SAVE_KEY]: {
      schemaVersion: '1.0.2',
      gold: 2468,
      arrows: 77,
      essence: 31,
      difficulty: 'hell',
      newbieGiftClaimed: true,
      statsRecord: {
        roundsPlayed: 20,
        bossesDefeated: 4,
        defeatedBossIds: ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'],
        act1Stage3FirstCleared: true
      }
    },
    [ReleaseConfig.MATRIX_SAVE_KEY]: [
      { itemId: 'meat_bear_paw', name: '熊掌', qty: 3, rarity: 'rare', sourceGame: 'shanhai_archery', updatedAt: '2026-11-24T00:00:00Z' }
    ]
  };
  global.wx = makeMockWx(store5);
  const migrated = SaveContract.loadSave(baseNow + 30000);
  assert.strictEqual(migrated.gold, 2468);
  assert.strictEqual(migrated.arrows, 77);
  assert.strictEqual(migrated.essence, 31);
  assert.strictEqual(migrated.tower.sigVersion, 2);
  assert.strictEqual(migrated.tower.integritySig.length, 16);
  const migVerify = SaveContract.verifyTowerIntegrity(migrated, baseNow + 31000);
  assert.strictEqual(migVerify.ok, true);
  assert.strictEqual(migVerify.tampered, false, 'v1.0.2 migration must NOT false-trigger tamper');
  assert.strictEqual(migVerify.rolledBack, false, 'v1.0.2 migration must NOT false-trigger rollback');
  const matrixRows = SaveContract.loadMatrixIceCellar();
  assert.strictEqual(matrixRows.length, 1);
  assert.strictEqual(matrixRows[0].itemId, 'meat_bear_paw');
  assert.strictEqual(matrixRows[0].sourceGame, 'shanhai_archery');
  console.log('TEST_5_V102_MIGRATION_AND_MATRIX_COMPAT: PASS');

  // =========================================================================
  // 6. Real-device no-ad-unit safety (globalPreviewMode cannot activate fake adUnitId; P4 audit_safe_assist succeeds atomically)
  // =========================================================================
  const store6 = {};
  let realDeviceCreateAdCalls = 0;
  global.wx = {
    getStorageSync(k) { return Object.prototype.hasOwnProperty.call(store6, k) ? JSON.parse(JSON.stringify(store6[k])) : ''; },
    setStorageSync(k, v) { store6[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync(k) { delete store6[k]; },
    createRewardedVideoAd() {
      realDeviceCreateAdCalls += 1;
      throw new Error('Real device without adUnitId must never invoke createRewardedVideoAd with preview id');
    }
  };
  AdManager.resetInstanceForTest();
  AdManager.setPreviewMode(true);
  assert.strictEqual(AdManager.isPreviewRewardedAdAvailable(), false, 'Real device without adUnitId must ignore setPreviewMode(true)');
  const realSave = SaveContract.createDefaultSave();
  realSave.gold = 220;
  realSave.essence = 14;
  realSave.tower = SaveContract.createDefaultTowerState(baseNow + 40000);
  realSave.tower.dailyUsed = 1;
  SaveContract.persistSave(realSave);
  let realP4Res = null;
  TowerController.claimP4EarlySlipRefund(
    realSave,
    { floorReached: 2, earlySlipRefundClaimed: false, canEarlySlipRefundP4: true, earlySlipGoldAdded: 40, earlySlipEssenceAdded: 4 },
    { nowMs: baseNow + 40500 },
    (r) => { realP4Res = r; }
  );
  assert.strictEqual(realDeviceCreateAdCalls, 0, 'Must never call wx.createRewardedVideoAd on real device without adUnitId');
  assert.strictEqual(realP4Res && realP4Res.ok, true, 'Real-device P4 audit_safe_assist must succeed cleanly without silent error');
  assert.strictEqual(realSave.tower.dailyUsed, 0);
  assert.strictEqual(realSave.tower.p4DailyUsed, 1);
  const forgedAuditRes = SaveContract.applyTowerEarlySlipRefund(realSave, 2, {
    nowMs: baseNow + 40600,
    goldToDeduct: 10,
    essenceToDeduct: 0,
    adProof: { rewarded: true, nonce: 'forged_audit_nonce_999', mode: 'audit_safe_assist', isPreview: false, elapsedMs: 0 }
  });
  assert.strictEqual(forgedAuditRes.ok, false, 'Forged audit_safe_assist proof not issued by AdManager must be rejected');
  console.log('TEST_6_REAL_DEVICE_AD_FALLBACK_AND_P4_AUDIT_SAFE: PASS');

  // =========================================================================
  // 7. Legacy >30 Level Save Smooth Downgrade (No False Wipe) + Tampered >30 Rejection
  // =========================================================================
  const legacy48Prog = {
    level: 48,
    exp: 320,
    paragonExp: 25000,
    paragonPoints: 2,
    unspentPoints: 0,
    attrs: { bili: 100, shenfa: 75, gengu: 65, shenshi: 55 }, // spent = 85+60+50+40 = 235 === (48-1)*5
    permanentQuestPoints: 0,
    permanentHpBonus: 20,
    permanentResistBonus: 10,
    permanentMfBonus: 15,
    coatingChargeBonusPct: 0.25,
    bagCapBonus: 10,
    charmStashCapBonus: 10,
    freeRespecRemaining: 1,
    unlockedRealms: { normal: true, nightmare: true, hell: true },
    titleUnlocked: true,
    titleName: '山海封圣·守山神羿',
    integritySig: ''
  };
  legacy48Prog.integritySig = CharacterProgression.computeLegacyProgressionIntegritySig(legacy48Prog);
  const legacyBow = LootEngine.generateEquipmentByRarity('legendary', 'nightmare', 'leg_houyi_sun_bow');
  const store7 = {
    [ReleaseConfig.LOCAL_SAVE_KEY]: {
      schemaVersion: '2.0.0',
      gold: 8888,
      arrows: 96,
      essence: 42,
      difficulty: 'hell',
      newbieGiftClaimed: true,
      equipped: { mainHand: legacyBow, offHand: null, armor: null, helm: null, ring: null },
      bagEquipment: [LootEngine.generateEquipmentByRarity('rare', 'nightmare')],
      statsRecord: {
        roundsPlayed: 66,
        bossesDefeated: 12,
        defeatedBossIds: ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'],
        act1Stage3FirstCleared: true
      },
      progression: legacy48Prog
    }
  };
  global.wx = makeMockWx(store7);
  const downgraded48 = SaveContract.loadSave(baseNow + 50000);
  assert.strictEqual(downgraded48.progression.level, 30, 'Legacy >30 level save must clamp smoothly to level 30');
  assert.strictEqual(downgraded48.difficulty, 'nightmare', 'Legacy sealed hell difficulty must migrate to nightmare');
  assert.strictEqual(downgraded48.progression.unspentPoints, 29 * 5, 'Excess spent attrs must safely refund to 145 unspent points');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(downgraded48).valid, true);
  assert.strictEqual(SaveContract.verifyProgressionIntegrity(downgraded48).tampered, false, 'Legacy downgrade must NOT false-trigger tamper');
  // 严格校验绝不误清档：资产、装备、背包、击杀记录全部完整保留
  assert.strictEqual(downgraded48.gold, 8888);
  assert.strictEqual(downgraded48.arrows, 96);
  assert.strictEqual(downgraded48.essence, 42);
  assert.strictEqual(downgraded48.equipped.mainHand.templateId, 'leg_houyi_sun_bow', 'Equipped legendary must NOT be wiped on downgrade');
  assert.strictEqual(downgraded48.bagEquipment.length, 1);
  assert.strictEqual(downgraded48.statsRecord.defeatedBossIds.length, 3);

  // 7B. 旧版 40 级存档若已用点 <= 145（如仅用 60 点），降级保留原属性分配并把剩余未分配点精确钳制为 85
  const legacy40Prog = {
    level: 40,
    exp: 0,
    paragonExp: 0,
    paragonPoints: 0,
    unspentPoints: 135, // 60 + 135 = 195 === (40-1)*5
    attrs: { bili: 45, shenfa: 35, gengu: 25, shenshi: 15 }, // spent = 30+20+10+0 = 60
    permanentQuestPoints: 0,
    permanentHpBonus: 0,
    permanentResistBonus: 0,
    permanentMfBonus: 0,
    coatingChargeBonusPct: 0,
    bagCapBonus: 0,
    charmStashCapBonus: 0,
    freeRespecRemaining: 0,
    unlockedRealms: { normal: true, nightmare: true, hell: true },
    titleUnlocked: false,
    titleName: '',
    integritySig: ''
  };
  legacy40Prog.integritySig = CharacterProgression.computeLegacyProgressionIntegritySig(legacy40Prog);
  const store7b = {
    [ReleaseConfig.LOCAL_SAVE_KEY]: {
      schemaVersion: '2.0.0',
      gold: 3333,
      arrows: 50,
      essence: 11,
      difficulty: 'nightmare',
      progression: legacy40Prog
    }
  };
  global.wx = makeMockWx(store7b);
  const downgraded40 = SaveContract.loadSave(baseNow + 52000);
  assert.strictEqual(downgraded40.progression.level, 30);
  assert.strictEqual(downgraded40.progression.attrs.bili, 45, 'Spent attrs <= 145 must be preserved');
  assert.strictEqual(downgraded40.progression.unspentPoints, 85, 'Remaining unspent points must be recalculated to 145 - 60 = 85');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(downgraded40).valid, true);

  // 7C. 外部伪造 level=50 且未分配点数越界篡改仍须被影子拦截回滚
  const store7c = {};
  global.wx = makeMockWx(store7c);
  const legitSave = SaveContract.createDefaultSave();
  legitSave.progression.unlockedRealms.nightmare = true;
  CharacterProgression.grantExp(legitSave, 1000, { raw: true });
  SaveContract.persistSave(legitSave);
  const legitLvl = legitSave.progression.level;
  const tamperedMain7c = JSON.parse(JSON.stringify(store7c[ReleaseConfig.LOCAL_SAVE_KEY]));
  tamperedMain7c.progression.level = 50;
  tamperedMain7c.progression.unspentPoints = 9999;
  store7c[ReleaseConfig.LOCAL_SAVE_KEY] = tamperedMain7c;
  const rolledBack7c = SaveContract.loadSave(baseNow + 55000);
  assert.strictEqual(rolledBack7c.progression.level, legitLvl, 'Tampered >30 level save must rollback from shadow');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(rolledBack7c).valid, true);
  console.log('TEST_7_LEGACY_OVER30_DOWNGRADE_NO_WIPE_AND_TAMPER_GUARD: PASS');

  // =========================================================================
  // 8. MartialArts & CampfirePatrol Shadow Anti-Tamper + Clock Rollback Freeze
  // =========================================================================
  const store8 = {};
  global.wx = makeMockWx(store8);
  const s8 = SaveContract.createDefaultSave();
  s8.progression.unlockedRealms.nightmare = true;
  let guard8 = 0;
  while (s8.progression.level < 30) {
    guard8 += 1;
    if (guard8 > 500) throw new Error('Test 8 level-up loop exceeded safety guard');
    CharacterProgression.grantExp(s8, CharacterProgression.getExpRequiredForLevel(s8.progression.level), { raw: true });
  }
  s8.statsRecord.defeatedBossIds = ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'];
  assert.strictEqual(MartialArts.upgradeMartialSkill(s8, 'fan_volley').ok, true);
  assert.strictEqual(MartialArts.upgradeMartialSkill(s8, 'gale_arrow_rain').ok, true);
  const t8Start = baseNow + 60000;
  s8.campfirePatrol = SaveContract.createDefaultCampfirePatrolState(t8Start);
  const expectedClaimMs = s8.campfirePatrol.lastClaimMs;
  s8.tower.maxObservedEpochMs = t8Start;
  SaveContract.persistSave(s8);

  // 外部篡改武艺等级（偷偷拉满至 10 重）+ 回拨篝火上次领赏时间 10 小时 -> 必须双双从影子回滚
  const raw8 = JSON.parse(JSON.stringify(store8[ReleaseConfig.LOCAL_SAVE_KEY]));
  raw8.martial.levels.fan_volley = 10;
  raw8.martial.levels.nine_heavens_thunder = 10;
  raw8.campfirePatrol.lastClaimMs = expectedClaimMs - 10 * 3600 * 1000;
  store8[ReleaseConfig.LOCAL_SAVE_KEY] = raw8;
  const loaded8 = SaveContract.loadSave(t8Start + 120000);
  assert.strictEqual(loaded8.martial.levels.fan_volley, 1, 'Tampered martial skill level must rollback from shadow');
  assert.strictEqual(loaded8.martial.levels.nine_heavens_thunder, 0, 'Tampered unlearned ultimate must rollback from shadow');
  assert.strictEqual(loaded8.campfirePatrol.lastClaimMs, expectedClaimMs, 'Rewound campfire lastClaimMs must rollback from shadow');
  assert.strictEqual(MartialArts.validateMartialInvariant(loaded8).valid, true);

  // 时钟回拨冻结篝火巡猎
  const frozenPreview = SaveContract.computeCampfirePatrolPreview(loaded8, t8Start - 300000);
  assert.strictEqual(frozenPreview.ok, false);
  assert.strictEqual(frozenPreview.clockFrozen, true, 'Clock rollback must freeze campfire patrol preview');
  console.log('TEST_8_MARTIAL_AND_CAMPFIRE_SHADOW_ANTICHEAT: PASS');

  // =========================================================================
  // 9. 双槽 .bak 原子损坏恢复（不覆盖影档） + 首通 clearedStageKeys 迁移与影档保卫
  // =========================================================================
  const store9 = {};
  global.wx = makeMockWx(store9);
  const s9 = SaveContract.createDefaultSave();
  s9.gold = 9988;
  s9.statsRecord.act1Stage3FirstCleared = true;
  s9.statsRecord.clearedStageKeys = { forest_mist_s3: true, snow_peak_s3: true };
  s9.tower = SaveContract.createDefaultTowerState(baseNow + 90000);
  s9.tower.floor10FirstCleared = true;
  assert.strictEqual(SaveContract.persistSave(s9), true, 'Dual-slot persistSave must succeed');
  assert.ok(store9[ReleaseConfig.LOCAL_SAVE_BAK_KEY], '.bak slot must be written after primary read-back');

  // 9A. 模拟主档半写损坏（非法 JSON 字符串）-> 必须从 .bak 无损恢复，绝不误建新档覆盖影档
  const shadowBeforeCorrupt = JSON.stringify(store9[ReleaseConfig.SHADOW_SAVE_KEY]);
  store9[ReleaseConfig.LOCAL_SAVE_KEY] = '{CORRUPTED_HALF_WRITE_JSON';
  const rec9a = SaveContract.loadSave(baseNow + 91000);
  assert.strictEqual(rec9a._recoveredFromBak, true, 'Corrupt primary must recover from .bak slot');
  assert.strictEqual(rec9a.gold, 9988, 'Gold must recover intact from .bak');
  assert.strictEqual(rec9a.statsRecord.clearedStageKeys.forest_mist_s3, true, 'clearedStageKeys must recover intact from .bak');
  assert.strictEqual(rec9a.statsRecord.clearedStageKeys.snow_peak_s3, true, 'snow_peak_s3 must recover intact from .bak');
  assert.strictEqual(rec9a.statsRecord.clearedStageKeys.tower_f10, true, 'floor10FirstCleared must sync tower_f10');

  // 9B. 模拟主档与 .bak 同时损坏 -> 必须阻断覆盖影档，保持原影档完好无损
  const shadowBeforeDouble = JSON.stringify(store9[ReleaseConfig.SHADOW_SAVE_KEY]);
  store9[ReleaseConfig.LOCAL_SAVE_KEY] = '{BAD_PRIMARY';
  store9[ReleaseConfig.LOCAL_SAVE_BAK_KEY] = '{BAD_BAK';
  const rec9b = SaveContract.loadSave(baseNow + 92000);
  assert.strictEqual(rec9b._corruptRecoveryBlocked, true, 'Double corruption must set _corruptRecoveryBlocked=true');
  assert.strictEqual(JSON.stringify(store9[ReleaseConfig.SHADOW_SAVE_KEY]), shadowBeforeDouble, 'Shadow must NOT be clobbered when storage is corrupt');
  assert.strictEqual(SaveContract.persistSave(rec9b), false, 'persistSave MUST block writes while _corruptRecoveryBlocked is true');
  assert.strictEqual(store9[ReleaseConfig.LOCAL_SAVE_KEY], '{BAD_PRIMARY', 'Corrupt primary must remain untouched when persistSave is blocked');
  assert.strictEqual(store9[ReleaseConfig.LOCAL_SAVE_BAK_KEY], '{BAD_BAK', 'Corrupt bak must remain untouched when persistSave is blocked');
  assert.strictEqual(JSON.stringify(store9[ReleaseConfig.SHADOW_SAVE_KEY]), shadowBeforeDouble, 'Shadow must remain untouched when persistSave is blocked');
  assert.ok(shadowBeforeCorrupt.includes('firstClearShadow'), 'Shadow must persist firstClearShadow');

  // 9C. 旧版存档迁移（无 clearedStageKeys 字段，仅有 act1Stage3FirstCleared + defeatedBossIds + floor10FirstCleared）
  const store9c = {
    [ReleaseConfig.LOCAL_SAVE_KEY]: {
      schemaVersion: '1.1.0',
      gold: 1200,
      statsRecord: {
        roundsPlayed: 6,
        defeatedBossIds: ['iron_bear_king', 'sky_eagle_king'],
        act1Stage3FirstCleared: true
      },
      tower: Object.assign(SaveContract.createDefaultTowerState(baseNow + 93000), { floor10FirstCleared: true })
    }
  };
  global.wx = makeMockWx(store9c);
  const mig9c = SaveContract.loadSave(baseNow + 94000);
  assert.strictEqual(mig9c.statsRecord.clearedStageKeys.forest_mist_s3, true, 'Legacy act1Stage3FirstCleared must migrate to forest_mist_s3');
  assert.strictEqual(mig9c.statsRecord.clearedStageKeys.snow_peak_s3, true, 'Legacy defeatedBossIds sky_eagle_king must migrate to snow_peak_s3');
  assert.strictEqual(mig9c.statsRecord.clearedStageKeys.tower_f10, true, 'Legacy floor10FirstCleared must migrate to tower_f10');
  assert.ok(store9c[ReleaseConfig.LOCAL_SAVE_BAK_KEY], 'Migrated legacy save must populate .bak slot');

  // 9D. 外部删除主档 clearedStageKeys 试图重刷首通 -> 影子 firstClearShadow 必须补回
  const raw9d = JSON.parse(JSON.stringify(store9c[ReleaseConfig.LOCAL_SAVE_KEY]));
  raw9d.statsRecord.clearedStageKeys = {};
  raw9d.statsRecord.act1Stage3FirstCleared = false;
  store9c[ReleaseConfig.LOCAL_SAVE_KEY] = raw9d;
  const loaded9d = SaveContract.loadSave(baseNow + 95000);
  assert.strictEqual(loaded9d.statsRecord.clearedStageKeys.forest_mist_s3, true, 'Shadow must restore wiped forest_mist_s3 first-clear flag');
  assert.strictEqual(loaded9d.statsRecord.act1Stage3FirstCleared, true, 'Shadow must restore wiped act1Stage3FirstCleared');
  // 9D. 数组载荷判损 + 主档读回校验失败中止 .bak/影档覆写 + .bak 写入失败显式返回 false
  const store9d = {};
  let failNextBakWrite = false;
  let corruptReadBackPrimary = false;
  global.wx = {
    getStorageSync(k) {
      if (corruptReadBackPrimary && k === ReleaseConfig.LOCAL_SAVE_KEY) return '[]';
      return Object.prototype.hasOwnProperty.call(store9d, k) ? store9d[k] : '';
    },
    setStorageSync(k, v) {
      if (failNextBakWrite && k === ReleaseConfig.LOCAL_SAVE_BAK_KEY) {
        throw new Error('storage_quota_exceeded_on_bak');
      }
      store9d[k] = typeof v === 'string' ? v : JSON.parse(JSON.stringify(v));
    }
  };
  const s9d = SaveContract.createDefaultSave();
  s9d.gold = 555;
  assert.strictEqual(SaveContract.persistSave(s9d), true, 'Baseline persistSave must pass');
  const bakBeforeFail = JSON.stringify(store9d[ReleaseConfig.LOCAL_SAVE_BAK_KEY]);
  const shadowBeforeFail = JSON.stringify(store9d[ReleaseConfig.SHADOW_SAVE_KEY]);
  corruptReadBackPrimary = true;
  s9d.gold = 777;
  assert.strictEqual(SaveContract.persistSave(s9d), false, 'Corrupt array read-back MUST abort persistSave and return false');
  assert.strictEqual(JSON.stringify(store9d[ReleaseConfig.LOCAL_SAVE_BAK_KEY]), bakBeforeFail, '.bak MUST remain untouched on primary read-back failure');
  assert.strictEqual(JSON.stringify(store9d[ReleaseConfig.SHADOW_SAVE_KEY]), shadowBeforeFail, 'Shadow MUST remain untouched on primary read-back failure');
  corruptReadBackPrimary = false;
  // 空对象 {} 语义损坏必须被识别为 malformed 并从 .bak 恢复
  store9d[ReleaseConfig.LOCAL_SAVE_KEY] = '{}';
  const recEmptyObj = SaveContract.loadSave(baseNow + 95000);
  assert.strictEqual(recEmptyObj._recoveredFromBak, true, 'Semantically empty {} primary MUST recover from .bak');
  assert.strictEqual(recEmptyObj.gold, 555, 'Gold must recover from intact .bak when primary is {}');

  failNextBakWrite = true;
  assert.strictEqual(SaveContract.persistSave(s9d), false, '.bak write failure MUST propagate false instead of claiming success');
  failNextBakWrite = false;

  console.log('TEST_9_DUAL_SLOT_BAK_AND_FIRST_CLEAR_CONTRACT: PASS');

  AdManager.resetInstanceForTest();
  delete global.wx;
  console.log('ALL_ANTICHEAT_SAVE_CONTRACT_TESTS_PASS');
}

runAllTests();
