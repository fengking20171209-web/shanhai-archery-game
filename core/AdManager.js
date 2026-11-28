const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');

const PREVIEW_AD_UNIT_ID = 'adunit-shanhai-boss-supply-preview';
const MIN_WATCH_MS_PRODUCTION = 4500;
const MIN_WATCH_MS_PREVIEW = 0;
const SHARE_FALLBACK_DAILY_MAX = Number(ReleaseConfig.SHARE_FALLBACK_DAILY_MAX) || 2;
const REAL_AD_ERROR_DAILY_MAX = Number(ReleaseConfig.REAL_AD_ERROR_DAILY_FALLBACK_MAX) || 1;
const MAX_TRACKED_NONCES = 256;
let bootStartedAtMs = Date.now();

const BOSS_SUPPLY_REWARDS = Object.freeze({
  armorPierceArrows: 15,
  ironArrows: 20,
  hpHealRatio: 0.5,
  reviveInvulnSec: 1.5,
  heroBuffDurationSec: 15.0,
  heroBuffDmgBonus: 0.30,
  heroBuffDrawSpeedBonus: 0.25
});

const TOWER_AD_PLACEMENTS = Object.freeze({
  tower_wave_resupply: {
    id: 'tower_wave_resupply',
    code: 'P1',
    label: '神坛紧急整备',
    perRunLimit: 1,
    dailyLimit: 6
  },
  tower_last_stand_revive: {
    id: 'tower_last_stand_revive',
    code: 'P2',
    label: '塔内聚魂续战',
    perRunLimit: 1,
    dailyLimit: 6
  },
  tower_double_appraisal: {
    id: 'tower_double_appraisal',
    code: 'P3',
    label: '太虚双倍鉴定匣',
    perRunLimit: 1,
    dailyLimit: 2
  },
  tower_early_slip_refund: {
    id: 'tower_early_slip_refund',
    code: 'P4',
    label: '早夭折戟护符',
    perRunLimit: 1,
    dailyLimit: 1
  },
  prof_fishing_golden_hook: {
    id: 'prof_fishing_golden_hook',
    code: 'F1',
    label: '龙涎金钩',
    perRunLimit: 0,
    dailyLimit: 6
  },
  prof_mining_mountain_pick: {
    id: 'prof_mining_mountain_pick',
    code: 'M1',
    label: '开山神镐',
    perRunLimit: 0,
    dailyLimit: 2
  },
  prof_cooking_royal_aid: {
    id: 'prof_cooking_royal_aid',
    code: 'C1',
    label: '御厨神助',
    perRunLimit: 0,
    dailyLimit: 6
  },
  prof_alchemy_purple_fire: {
    id: 'prof_alchemy_purple_fire',
    code: 'A1',
    label: '太乙紫火',
    perRunLimit: 0,
    dailyLimit: 6
  },
  prof_willow_extra_arrows: {
    id: 'prof_willow_extra_arrows',
    code: 'W1',
    label: '射柳追风箭',
    perRunLimit: 0,
    dailyLimit: 3
  },
  tavern_refill_ticket: { id: 'tavern_refill_ticket', code: 'T1', label: '请掌柜添酒', perRunLimit: 0, dailyLimit: 2 }
});

// 微信激励视频全局单例句柄与 L1/L5 防刷状态
let sharedRewardedAdInstance = null;
let activeCleanupFn = null;
let globalPreviewMode = false;
let adNonceSeq = 0;
const consumedAdNonces = new Set();
const issuedAdProofs = new Map();
let customSsvVerifier = null;

function registerIssuedAdProof(payload) {
  if (!payload || payload.rewarded !== true || !payload.nonce) return;
  const key = String(payload.nonce);
  if (issuedAdProofs.size >= MAX_TRACKED_NONCES) {
    const oldest = issuedAdProofs.keys().next().value;
    if (oldest !== undefined) issuedAdProofs.delete(oldest);
  }
  issuedAdProofs.set(key, {
    nonce: key,
    placementId: String(payload.placementId || ''),
    mode: String(payload.mode || 'rewarded_video'),
    errCode: payload.errCode !== undefined ? Number(payload.errCode) : undefined,
    isPreview: Boolean(payload.isPreview),
    elapsedMs: Math.max(0, Number(payload.elapsedMs) || 0),
    shareFallbackDateKey: payload.shareFallbackDateKey ? String(payload.shareFallbackDateKey) : '',
    pendingShareFallbackDelta: Math.max(0, Math.floor(Number(payload.pendingShareFallbackDelta) || 0)),
    consumed: false
  });
}

function peekIssuedAdProof(nonce, expectedPlacementId) {
  const key = typeof nonce === 'string' ? nonce.trim() : '';
  if (!key || !issuedAdProofs.has(key)) return null;
  const rec = issuedAdProofs.get(key);
  if (expectedPlacementId && rec.placementId !== expectedPlacementId) return null;
  return Object.assign({}, rec);
}

function consumeIssuedAdProof(nonce, expectedPlacementId) {
  const key = typeof nonce === 'string' ? nonce.trim() : '';
  if (!key || !issuedAdProofs.has(key)) return false;
  const rec = issuedAdProofs.get(key);
  if (expectedPlacementId && rec.placementId !== expectedPlacementId) return false;
  if (rec.consumed) return false;
  rec.consumed = true;
  recordConsumedNonce(key);
  return true;
}

function getMonotonicNowMs() {
  if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
    return performance.now();
  }
  if (PlatformAdapter.hasWx() && typeof wx.getPerformance === 'function') {
    try {
      const perf = wx.getPerformance();
      if (perf && typeof perf.now === 'function') {
        const v = perf.now();
        return v > 1e12 ? v / 1000 : v;
      }
    } catch (e) {
      // Fallback to Date.now
    }
  }
  return Date.now();
}

function generateAdNonce(placementId) {
  adNonceSeq += 1;
  const rnd = Math.floor(Math.random() * 0xFFFFFF).toString(36);
  return `adn_${String(placementId || 'gen')}_${adNonceSeq.toString(36)}_${Date.now().toString(36)}_${rnd}`;
}

function recordConsumedNonce(nonce) {
  if (!nonce) return;
  if (consumedAdNonces.size >= MAX_TRACKED_NONCES) {
    const oldest = consumedAdNonces.values().next().value;
    if (oldest !== undefined) consumedAdNonces.delete(oldest);
  }
  consumedAdNonces.add(String(nonce));
}

function verifyAndConsumeAdProof(proof, options) {
  const opts = options || {};
  if (!proof || proof.rewarded !== true) {
    return { ok: false, reason: 'not_rewarded', message: '激励驿报未完成观影' };
  }
  const nonce = typeof proof.nonce === 'string' ? proof.nonce.trim() : '';
  if (!nonce) {
    return { ok: false, reason: 'missing_nonce', message: '缺少激励驿报一次性核验凭证' };
  }
  if (consumedAdNonces.has(nonce)) {
    return { ok: false, reason: 'nonce_replayed', message: '激励驿报凭证已核销，禁止重复领取' };
  }
  const enforceMinWatch = opts.isPreview === undefined ? !proof.isPreview : !opts.isPreview;
  if (enforceMinWatch && proof.mode === 'rewarded_video') {
    const elapsed = Number(proof.elapsedMs);
    if (!Number.isFinite(elapsed) || elapsed < MIN_WATCH_MS_PRODUCTION) {
      return { ok: false, reason: 'too_fast_skip', message: '激励视频有效播放时长不足，未发放奖励' };
    }
  }
  recordConsumedNonce(nonce);
  return { ok: true, nonce };
}

function isAdNoFillError1004(err) {
  if (!err) return false;
  if (Number(err.errCode) === 1004 || Number(err.code) === 1004) return true;
  const msg = String(err.errMsg || err.message || '');
  return /\b1004\b/.test(msg);
}

function getTodayBeijingKey(nowMs) {
  const ms = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const bj = new Date(ms + 8 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${bj.getUTCFullYear()}-${pad(bj.getUTCMonth() + 1)}-${pad(bj.getUTCDate())}`;
}

function buildSsvPayload(info) {
  const src = info || {};
  const run = src.saveState && src.saveState.tower && src.saveState.tower.activeRun;
  return {
    version: ReleaseConfig.VERSION,
    placementId: String(src.placementId || ''),
    nonce: String(src.nonce || ''),
    mode: String(src.mode || 'rewarded_video'),
    elapsedMs: Math.max(0, Math.round(Number(src.elapsedMs) || 0)),
    runId: run && run.runId ? String(run.runId) : '',
    runSeed: run && run.runSeed ? (Number(run.runSeed) >>> 0) : 0,
    clientEpochMs: Math.floor(Date.now()),
    ssvEnabled: Boolean(ReleaseConfig.ENABLE_AD_SSV)
  };
}

function setSsvVerifier(fn) {
  customSsvVerifier = typeof fn === 'function' ? fn : null;
}

function setPreviewMode(enabled) {
  globalPreviewMode = Boolean(enabled) && Boolean(PlatformAdapter.hasWx() && wx.__isPreviewShim === true);
}

function resolveIsPreviewMode(opts) {
  if (opts && typeof opts.isPreviewMode === 'boolean') {
    return opts.isPreviewMode;
  }
  const hasPreviewShim = Boolean(PlatformAdapter.hasWx() && wx.__isPreviewShim === true);
  if (globalPreviewMode && hasPreviewShim) return true;
  if (hasPreviewShim) return true;
  return false;
}

function isPreviewRewardedAdAvailable() {
  return Boolean(
    PlatformAdapter.hasWx() &&
    typeof wx.createRewardedVideoAd === 'function' &&
    (Boolean(ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID) || wx.__isPreviewShim === true)
  );
}

function hasConfiguredRealAdUnitId(opts) {
  const customId = opts && typeof opts.realAdUnitId === 'string' ? opts.realAdUnitId.trim() : '';
  const cfgId = String(ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID || '').trim();
  const eff = customId || cfgId;
  return Boolean(eff && eff !== PREVIEW_AD_UNIT_ID);
}

function getNoAdFallbackMode(opts) {
  if (hasConfiguredRealAdUnitId(opts)) return 'strict';
  if (opts && typeof opts.noAdFallbackMode === 'string') return opts.noAdFallbackMode;
  return ReleaseConfig.NO_AD_FALLBACK_MODE || 'free';
}

function canShowSplashOrInterstitial(context) {
  const ctx = context || {};
  const nowMs = typeof ctx.nowMs === 'number' ? ctx.nowMs : Date.now();
  const elapsedSec = typeof ctx.bootElapsedSec === 'number'
    ? ctx.bootElapsedSec
    : Math.max(0, (nowMs - bootStartedAtMs) / 1000);
  const stageLevel = Math.max(1, Math.floor(Number(ctx.stageLevel || ctx.highestStageCleared || 1)));
  if (elapsedSec < (Number(ReleaseConfig.ZERO_SPLASH_INTERSTITIAL_BEFORE_SEC) || 60)) {
    return { allowed: false, reason: 'under_60s_protection', elapsedSec, stageLevel };
  }
  if (stageLevel <= (Number(ReleaseConfig.ZERO_SPLASH_INTERSTITIAL_BEFORE_STAGE) || 15)) {
    return { allowed: false, reason: 'under_15_stages_protection', elapsedSec, stageLevel };
  }
  return { allowed: false, reason: 'iaa_rewarded_only_zero_interstitial', elapsedSec, stageLevel };
}

function isNoAdFallbackMode(o) {
  if (hasConfiguredRealAdUnitId(o)) return false;
  if (o && typeof o.noAdFallbackMode === 'boolean') return o.noAdFallbackMode;
  if (o && o.noAdFallbackMode === 'free') return true;
  return Boolean(ReleaseConfig.AUDIT_SAFE_MODE || !ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID);
}

function getBossSupplyLimit(bossOrStage) {
  if (typeof bossOrStage === 'number') {
    return bossOrStage >= 30 ? 3 : 2;
  }
  if (bossOrStage && typeof bossOrStage === 'object') {
    if (bossOrStage.id === 'taotie_world_boss' || bossOrStage.aiPattern === 'taotie_tri_phase') {
      return 3;
    }
    if ((Number(bossOrStage.unlockLevel) || 0) >= 30) {
      return 3;
    }
  }
  return 2;
}

function getEffectiveAdUnitId(opts) {
  if (opts && typeof opts.realAdUnitId === 'string' && opts.realAdUnitId.trim()) {
    return opts.realAdUnitId.trim();
  }
  if (ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID) {
    return String(ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID);
  }
  return PREVIEW_AD_UNIT_ID;
}

/**
 * 统一无损激励视频调度器（全局单例、幂等锁防双击重复发奖、提前关闭 0 发奖不扣余次、真机 4500ms 防秒跳）
 */
function showRewardedPlacement(placementId, options, onResult) {
  const opts = options || {};
  const callback = typeof onResult === 'function' ? onResult : (() => {});
  const placement = TOWER_AD_PLACEMENTS[placementId] || null;
  const reasonLabel = opts.reasonLabel || (placement ? placement.label : '侠客急援·军需补给');
  const isPreview = resolveIsPreviewMode(opts);
  const minWatchMs = isPreview ? MIN_WATCH_MS_PREVIEW : MIN_WATCH_MS_PRODUCTION;
  const nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : getMonotonicNowMs;
  const nonce = generateAdNonce(placementId);

  // 时钟异常冻结态禁止发奖
  if (opts.saveState && opts.saveState.tower && opts.saveState.tower.clockFrozen) {
    callback({
      rewarded: false,
      placementId: placementId || '',
      mode: 'blocked',
      reason: 'clock_frozen',
      message: '天机时序异常，驿报领奖已暂时冻结'
    });
    return false;
  }

  // 统一检查 P1-P4 每日限额与每局限额（提前关闭绝不扣减，仅前置校验与领奖成功时扣减）
  if (placement && opts.saveState && opts.saveState.tower) {
    const t = opts.saveState.tower;
    let dailyUsedForPlacement = (t.dailyAdCounts && Number(t.dailyAdCounts[placementId])) || 0;
    if (placementId === 'tower_double_appraisal') {
      dailyUsedForPlacement = Math.max(dailyUsedForPlacement, Number(t.p3DailyUsed) || 0);
    } else if (placementId === 'tower_early_slip_refund') {
      dailyUsedForPlacement = Math.max(dailyUsedForPlacement, Number(t.p4DailyUsed) || 0);
    }
    if (typeof placement.dailyLimit === 'number' && dailyUsedForPlacement >= placement.dailyLimit) {
      const limitMsg = placementId === 'tower_early_slip_refund'
        ? '今日早夭折戟护符已使用，明日重置'
        : `今日${placement.label || reasonLabel}次数已达上限（${placement.dailyLimit}/${placement.dailyLimit}）`;
      callback({
        rewarded: false,
        placementId,
        mode: 'quota_blocked',
        reason: 'daily_quota_exhausted',
        message: limitMsg
      });
      return false;
    }
    if (t.activeRun && t.activeRun.adUsed && t.activeRun.adUsed[placementId]) {
      callback({
        rewarded: false,
        placementId,
        mode: 'quota_blocked',
        reason: 'run_quota_exhausted',
        message: `本局${reasonLabel}仅限触发一次`
      });
      return false;
    }
  }

  const allowPioneerFallback = placementId === 'tavern_refill_ticket';
  if (opts.noAdFallbackMode === true || (allowPioneerFallback && (!PlatformAdapter.hasWx() || typeof wx.createRewardedVideoAd !== 'function' || (!isPreviewRewardedAdAvailable() && !hasConfiguredRealAdUnitId(opts))))) {
    const fb = { rewarded: true, placementId: placementId || '', mode: 'audit_safe_assist', reason: 'no_ad_fallback_mode', noAdFallbackMode: true, nonce, isPreview, elapsedMs: minWatchMs, ssvPayload: buildSsvPayload({ placementId, nonce, mode: 'audit_safe_assist', elapsedMs: minWatchMs, saveState: opts.saveState }), message: `${reasonLabel}先锋双倍兜底生效！` };
    registerIssuedAdProof(fb); callback(fb); return true;
  }

  if (!PlatformAdapter.hasWx() || typeof wx.createRewardedVideoAd !== 'function') {
    callback({
      rewarded: false,
      placementId: placementId || '',
      mode: 'unavailable',
      reason: 'ad_api_missing',
      message: '当前运行环境暂未就绪激励驿报接口'
    });
    return false;
  }

  if (!isPreviewRewardedAdAvailable() && !hasConfiguredRealAdUnitId(opts)) {
    const ssvPayload = buildSsvPayload({
      placementId,
      nonce,
      mode: 'audit_safe_assist',
      elapsedMs: minWatchMs,
      saveState: opts.saveState
    });
    const auditPayload = {
      rewarded: true,
      placementId: placementId || '',
      mode: 'audit_safe_assist',
      reason: 'audit_fallback',
      nonce,
      isPreview,
      elapsedMs: minWatchMs,
      ssvPayload,
      message: `${reasonLabel}已送达，补给立刻生效！`
    };
    registerIssuedAdProof(auditPayload);
    callback(auditPayload);
    return true;
  }

  let settled = false;
  let ad = null;
  let handleClose = null;
  let handleError = null;
  const startedAtMs = nowFn();

  const cleanup = () => {
    if (activeCleanupFn === abortPending) {
      activeCleanupFn = null;
    }
    if (!ad) return;
    try {
      if (handleClose && typeof ad.offClose === 'function') {
        ad.offClose(handleClose);
      }
    } catch (e) {
      // Ignore
    }
    try {
      if (handleError && typeof ad.offError === 'function') {
        ad.offError(handleError);
      }
    } catch (e) {
      // Ignore
    }
    handleClose = null;
    handleError = null;
  };

  const abortPending = () => {
    settled = true;
    cleanup();
  };

  const finish = (payload) => {
    if (settled) return;
    settled = true;
    cleanup();
    if (payload && payload.rewarded === true && payload.nonce) {
      registerIssuedAdProof(payload);
    }
    callback(payload);
  };

  const finalizeRewardedWithSsv = (rewardPayload) => {
    const ssvPayload = buildSsvPayload({
      placementId,
      nonce,
      mode: rewardPayload.mode,
      elapsedMs: rewardPayload.elapsedMs,
      saveState: opts.saveState
    });
    const fullPayload = Object.assign({}, rewardPayload, {
      nonce,
      isPreview,
      ssvPayload
    });
    const verifier = typeof opts.ssvVerifier === 'function'
      ? opts.ssvVerifier
      : (ReleaseConfig.ENABLE_AD_SSV ? customSsvVerifier : null);
    if (typeof verifier === 'function') {
      try {
        const ret = verifier(ssvPayload);
        if (ret && typeof ret.then === 'function') {
          ret.then((vRes) => {
            if (vRes && vRes.ok === true) {
              finish(Object.assign(fullPayload, { ssvVerified: true }));
            } else {
              finish({
                rewarded: false,
                placementId: placementId || '',
                mode: rewardPayload.mode,
                reason: (vRes && vRes.reason) || 'ssv_rejected',
                nonce,
                ssvPayload,
                message: (vRes && vRes.message) || '服务端激励核验未通过，未发放奖励'
              });
            }
          }).catch(() => {
            finish({
              rewarded: false,
              placementId: placementId || '',
              mode: rewardPayload.mode,
              reason: 'ssv_error',
              nonce,
              ssvPayload,
              message: '服务端激励核验暂不可用，请稍后再试'
            });
          });
          return;
        }
        if (ret && ret.ok === false) {
          finish({
            rewarded: false,
            placementId: placementId || '',
            mode: rewardPayload.mode,
            reason: ret.reason || 'ssv_rejected',
            nonce,
            ssvPayload,
            message: ret.message || '服务端激励核验未通过，未发放奖励'
          });
          return;
        }
        finish(Object.assign(fullPayload, { ssvVerified: true }));
        return;
      } catch (err) {
        finish({
          rewarded: false,
          placementId: placementId || '',
          mode: rewardPayload.mode,
          reason: 'ssv_error',
          nonce,
          ssvPayload,
          message: '服务端激励核验异常，未发放奖励'
        });
        return;
      }
    }
    finish(fullPayload);
  };

  const tryShareFallbackOn1004 = (err) => {
    if (!isAdNoFillError1004(err)) return false;
    const t = opts.saveState && opts.saveState.tower;
    const todayKey = getTodayBeijingKey(opts.nowEpochMs);
    if (t) {
      const used = t.shareFallbackDateKey === todayKey
        ? Math.max(0, Math.floor(Number(t.shareFallbackUsed) || 0))
        : 0;
      if (used >= SHARE_FALLBACK_DAILY_MAX) {
        finish({
          rewarded: false,
          placementId: placementId || '',
          mode: 'share_fallback_1004',
          reason: 'share_fallback_exhausted',
          errCode: 1004,
          shareFallbackUsed: used,
          shareFallbackMax: SHARE_FALLBACK_DAILY_MAX,
          message: `今日无广告分享兜底次数已用尽（${used}/${SHARE_FALLBACK_DAILY_MAX}）`
        });
        return true;
      }
      if (!PlatformAdapter.hasWx() || typeof wx.shareAppMessage !== 'function') {
        finish({
          rewarded: false,
          placementId: placementId || '',
          mode: 'share_fallback_1004',
          reason: 'share_api_missing',
          errCode: 1004,
          message: '当前环境无广告填充且不支持分享兜底'
        });
        return true;
      }
      try {
        wx.shareAppMessage({
          title: '《山海猎魂录》不周试炼侠客求援',
          query: `placement=${encodeURIComponent(String(placementId || ''))}&nonce=${encodeURIComponent(nonce)}`
        });
      } catch (shareErr) {
        finish({
          rewarded: false,
          placementId: placementId || '',
          mode: 'share_fallback_1004',
          reason: 'share_fallback_failed',
          errCode: 1004,
          message: '分享兜底调起失败，未发放奖励'
        });
        return true;
      }
      const nextUsed = used + 1;
      if (!opts.deferSharePersist) {
        t.shareFallbackDateKey = todayKey;
        t.shareFallbackUsed = nextUsed;
        try {
          const SaveContractRef = require('./SaveContract');
          if (SaveContractRef && typeof SaveContractRef.persistSave === 'function') {
            SaveContractRef.persistSave(opts.saveState);
          }
        } catch (persistErr) {
          // Caller persists state if needed
        }
      }
      finalizeRewardedWithSsv({
        rewarded: true,
        placementId: placementId || '',
        mode: 'share_fallback_1004',
        reason: 'share_fallback_1004',
        errCode: 1004,
        elapsedMs: Math.max(0, nowFn() - startedAtMs),
        shareFallbackDateKey: todayKey,
        pendingShareFallbackDelta: opts.deferSharePersist ? 1 : 0,
        shareFallbackUsed: nextUsed,
        shareFallbackRemaining: Math.max(0, SHARE_FALLBACK_DAILY_MAX - nextUsed),
        message: `驿报暂缺，已通过同门分享兜底送达${reasonLabel}（今日分享兜底 ${nextUsed}/${SHARE_FALLBACK_DAILY_MAX}）`
      });
      return true;
    }
    return false;
  };

  try {
    if (typeof activeCleanupFn === 'function') {
      activeCleanupFn();
    }
    if (!sharedRewardedAdInstance) {
      sharedRewardedAdInstance = wx.createRewardedVideoAd({
        adUnitId: getEffectiveAdUnitId(opts)
      });
    }
    ad = sharedRewardedAdInstance;
    if (!ad || typeof ad.show !== 'function') {
      sharedRewardedAdInstance = null;
      finish({
        rewarded: false,
        placementId: placementId || '',
        mode: 'rewarded_video',
        reason: 'ad_init_failed',
        message: '驿报拉起失败，未扣减余次'
      });
      return false;
    }

    handleClose = (res) => {
      if (settled) return;
      const elapsedMs = Math.max(0, nowFn() - startedAtMs);
      if (res && res.isEnded === true) {
        if (!isPreview && elapsedMs < minWatchMs) {
          finish({
            rewarded: false,
            placementId: placementId || '',
            mode: 'rewarded_video',
            reason: 'too_fast_skip',
            elapsedMs,
            minWatchMs,
            nonce,
            message: '检测到激励视频播放时长异常，本次未发放奖励且未扣减余次'
          });
          return;
        }
        finalizeRewardedWithSsv({
          rewarded: true,
          placementId: placementId || '',
          mode: 'rewarded_video',
          reason: 'completed',
          elapsedMs,
          message: `驿报观毕！${reasonLabel}奖励已送达！`
        });
      } else {
        finish({
          rewarded: false,
          placementId: placementId || '',
          mode: 'rewarded_video',
          reason: 'closed_early',
          elapsedMs,
          nonce,
          message: '提前关闭驿报，未发放奖励且未扣减余次'
        });
      }
    };

    handleError = (err) => {
      if (settled) return;
      if (hasConfiguredRealAdUnitId(opts)) {
        const sv = opts.saveState;
        const todayKey = getTodayBeijingKey(opts.nowEpochMs);
        const rh = (sv && sv.recallHooks && typeof sv.recallHooks === 'object') ? sv.recallHooks : null;
        const usedErr = rh && rh.realAdErrorDateKey === todayKey ? Math.max(0, Math.floor(Number(rh.realAdErrorUsed) || 0)) : 0;
        if (rh && usedErr < REAL_AD_ERROR_DAILY_MAX) {
          rh.realAdErrorDateKey = todayKey;
          rh.realAdErrorUsed = usedErr + 1;
          try {
            const SC = require('./SaveContract');
            if (SC && typeof SC.persistSave === 'function') SC.persistSave(sv);
          } catch (e) {}
          finalizeRewardedWithSsv({
            rewarded: true,
            placementId: placementId || '',
            mode: 'real_ad_error_daily_once',
            reason: 'real_ad_error_daily_once',
            errCode: err && (err.errCode || err.code) ? Number(err.errCode || err.code) : undefined,
            elapsedMs: Math.max(0, nowFn() - startedAtMs),
            realAdErrorUsed: usedErr + 1,
            realAdErrorMax: REAL_AD_ERROR_DAILY_MAX,
            message: `驿报信号受阻，已启用今日唯一应急兜底（${usedErr + 1}/${REAL_AD_ERROR_DAILY_MAX}）`
          });
          return;
        }
        if (sv && sv.rescueVoucher && Number(sv.rescueVoucher.remaining) > 0 && opts.allowVoucherOnAdError !== false) {
          try {
            const SC = require('./SaveContract');
            if (SC && typeof SC.consumeRescueVoucher === 'function') {
              const vr = SC.consumeRescueVoucher(sv);
              if (vr && vr.ok) {
                finalizeRewardedWithSsv({
                  rewarded: true,
                  placementId: placementId || '',
                  mode: 'voucher_error_fallback',
                  reason: 'voucher_consumed_on_ad_error',
                  elapsedMs: Math.max(0, nowFn() - startedAtMs),
                  voucherRemaining: vr.remaining,
                  message: '驿报网络异常，已核销免费救急券完成救援！'
                });
                return;
              }
            }
          } catch (e) {}
        }
        finish({
          rewarded: false,
          placementId: placementId || '',
          mode: 'strict_ad_error_blocked',
          reason: 'real_ad_error_cap_exceeded',
          errCode: err && (err.errCode || err.code) ? Number(err.errCode || err.code) : undefined,
          realAdErrorUsed: usedErr,
          realAdErrorMax: REAL_AD_ERROR_DAILY_MAX,
          message: '今日离线异常救援兜底已达上限（1/1），请恢复网络后再试'
        });
        return;
      }
      if (tryShareFallbackOn1004(err)) return;
      finish({
        rewarded: false,
        placementId: placementId || '',
        mode: 'rewarded_video',
        reason: 'ad_error',
        errCode: err && (err.errCode || err.code) ? Number(err.errCode || err.code) : undefined,
        message: '驿报加载受阻，未扣减余次'
      });
    };

    if (typeof ad.onClose === 'function') {
      ad.onClose(handleClose);
    }
    if (typeof ad.onError === 'function') {
      ad.onError(handleError);
    }
    activeCleanupFn = abortPending;

    const showRet = ad.show();
    if (showRet && typeof showRet.catch === 'function') {
      showRet.catch((showErr) => {
        if (settled) return;
        if (tryShareFallbackOn1004(showErr)) return;
        if (!ad || typeof ad.load !== 'function') {
          finish({
            rewarded: false,
            placementId: placementId || '',
            mode: 'rewarded_video',
            reason: 'ad_show_failed',
            message: '驿报暂未就绪，未扣减余次'
          });
          return;
        }
        try {
          const loadRet = ad.load();
          if (!loadRet || typeof loadRet.then !== 'function') {
            finish({
              rewarded: false,
              placementId: placementId || '',
              mode: 'rewarded_video',
              reason: 'ad_load_failed',
              message: '驿报暂未就绪，未扣减余次'
            });
            return;
          }
          loadRet
            .then(() => {
              if (settled) return;
              const retryRet = ad.show();
              if (retryRet && typeof retryRet.catch === 'function') {
                retryRet.catch((retryErr) => {
                  if (settled) return;
                  if (tryShareFallbackOn1004(retryErr)) return;
                  finish({
                    rewarded: false,
                    placementId: placementId || '',
                    mode: 'rewarded_video',
                    reason: 'ad_retry_failed',
                    message: '驿报拉起失败，未扣减余次'
                  });
                });
              }
            })
            .catch((loadErr) => {
              if (settled) return;
              if (tryShareFallbackOn1004(loadErr)) return;
              finish({
                rewarded: false,
                placementId: placementId || '',
                mode: 'rewarded_video',
                reason: 'ad_load_rejected',
                message: '驿报加载失败，未扣减余次'
              });
            });
        } catch (err) {
          finish({
            rewarded: false,
            placementId: placementId || '',
            mode: 'rewarded_video',
            reason: 'ad_exception',
            message: '驿报调起异常，未扣减余次'
          });
        }
      });
    }
    return true;
  } catch (err) {
    sharedRewardedAdInstance = null;
    finish({
      rewarded: false,
      placementId: placementId || '',
      mode: 'rewarded_video',
      reason: 'ad_exception',
      message: '驿报调起异常，未扣减余次'
    });
    return false;
  }
}

function showBossSupplyAd(options, onResult) {
  return showRewardedPlacement('boss_supply', options, onResult);
}

function showRewardedVideo(options, onResult) {
  const o = options || {};
  return showRewardedPlacement(o.placementId || 'tavern_refill_ticket', o, onResult);
}

function resetInstanceForTest() {
  if (typeof activeCleanupFn === 'function') {
    activeCleanupFn();
  }
  sharedRewardedAdInstance = null;
  globalPreviewMode = false;
  customSsvVerifier = null;
  consumedAdNonces.clear();
  issuedAdProofs.clear();
}

module.exports = {
  MIN_WATCH_MS_PRODUCTION,
  MIN_WATCH_MS_PREVIEW,
  SHARE_FALLBACK_DAILY_MAX,
  BOSS_SUPPLY_REWARDS,
  TOWER_AD_PLACEMENTS,
  getMonotonicNowMs,
  verifyAndConsumeAdProof,
  peekIssuedAdProof,
  consumeIssuedAdProof,
  registerIssuedAdProof,
  buildSsvPayload,
  setSsvVerifier,
  setPreviewMode,
  getBossSupplyLimit,
  hasConfiguredRealAdUnitId,
  getNoAdFallbackMode,
  canShowSplashOrInterstitial,
  isNoAdFallbackMode,
  isPreviewRewardedAdAvailable,
  showRewardedPlacement,
  showRewardedVideo,
  showBossSupplyAd,
  resetInstanceForTest
};
