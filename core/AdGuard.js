const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');

let videoAdInstance = null;
let activeCleanup = null;

function getTodayDateKey() {
  return PlatformAdapter.getBeijingIsoNow().slice(0, 10);
}

function ensureDailyAssistState(saveState) {
  const target = saveState || {};
  const today = getTodayDateKey();
  if (!target.dailyAssist || target.dailyAssist.dateKey !== today) {
    target.dailyAssist = {
      dateKey: today,
      usedCount: 0,
      maxCount: ReleaseConfig.DAILY_FREE_ASSIST_MAX
    };
  }
  return target.dailyAssist;
}

function isUsingFreeHeroAssist() {
  return Boolean(ReleaseConfig.AUDIT_SAFE_MODE || !ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID);
}

function getRemainingFreeAssists(saveState) {
  const state = ensureDailyAssistState(saveState);
  return Math.max(0, state.maxCount - state.usedCount);
}

function grantFreeHeroAssistFallback(saveState, reasonLabel, onGranted, onRejected, isFallback) {
  const assist = ensureDailyAssistState(saveState);
  if (assist.usedCount >= assist.maxCount) {
    if (typeof onRejected === 'function') {
      onRejected(`今日免费侠客援助（${assist.maxCount}次）已用完，明日寅时重置。`, 'quota_exhausted');
    }
    return;
  }
  assist.usedCount += 1;
  const remain = Math.max(0, assist.maxCount - assist.usedCount);
  if (typeof onGranted === 'function') {
    onGranted({
      mode: 'free_hero_assist',
      fallback: Boolean(isFallback),
      remaining: remain,
      message: `侠客仗义援手（${reasonLabel}）！今日剩余免费援助 ${remain}/${assist.maxCount} 次`
    });
  }
}

/**
 * 触发激励奖励（复活补箭 / 陆轻舟侠客赏金）
 * 1. AUDIT_SAFE_MODE 或未配置真实广告位时：平滑降级为“每日免费侠客援助 3 次”，杜绝空广告报错
 * 2. 配置真实广告位后：强制校验 res && res.isEnded === true 方可发奖；组件缺失/加载或展示失败时静默降级至免费侠客援助，且通过 settled 幂等锁与 offClose/offError 清理杜绝重复结算或双扣额度
 */
function requestRewardedAction(saveState, reasonLabel, onGranted, onRejected) {
  if (isUsingFreeHeroAssist()) {
    grantFreeHeroAssistFallback(saveState, reasonLabel, onGranted, onRejected, false);
    return;
  }

  if (!PlatformAdapter.hasWx() || typeof wx.createRewardedVideoAd !== 'function') {
    grantFreeHeroAssistFallback(saveState, reasonLabel, onGranted, onRejected, true);
    return;
  }

  let settled = false;
  let ad = null;
  let handleClose = null;
  let handleError = null;

  const cleanup = () => {
    if (activeCleanup === abortPending) {
      activeCleanup = null;
    }
    if (!ad) return;
    try {
      if (handleClose && typeof ad.offClose === 'function') {
        ad.offClose(handleClose);
      }
    } catch (e) {
      // Ignore listener teardown error
    }
    try {
      if (handleError && typeof ad.offError === 'function') {
        ad.offError(handleError);
      }
    } catch (e) {
      // Ignore listener teardown error
    }
    handleClose = null;
    handleError = null;
  };

  const abortPending = () => {
    settled = true;
    cleanup();
  };

  const settleWithFallback = () => {
    if (settled) return;
    settled = true;
    cleanup();
    grantFreeHeroAssistFallback(saveState, reasonLabel, onGranted, onRejected, true);
  };

  try {
    if (typeof activeCleanup === 'function') {
      activeCleanup();
    }
    if (!videoAdInstance) {
      videoAdInstance = wx.createRewardedVideoAd({
        adUnitId: ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID
      });
    }
    ad = videoAdInstance;
    if (!ad || typeof ad.show !== 'function') {
      videoAdInstance = null;
      ad = null;
      settleWithFallback();
      return;
    }

    handleClose = (res) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (res && res.isEnded === true) {
        if (typeof onGranted === 'function') {
          onGranted({
            mode: 'rewarded_video',
            fallback: false,
            remaining: null,
            message: `${reasonLabel}奖励已发放！`
          });
        }
      } else if (typeof onRejected === 'function') {
        onRejected('需完整观看激励视频方可领取侠客援助奖励。', 'user_cancelled');
      }
    };

    handleError = () => {
      settleWithFallback();
    };

    if (typeof ad.onClose === 'function') {
      ad.onClose(handleClose);
    }
    if (typeof ad.onError === 'function') {
      ad.onError(handleError);
    }
    activeCleanup = abortPending;

    const showRet = ad.show();
    if (!showRet || typeof showRet.catch !== 'function') {
      settleWithFallback();
      return;
    }
    showRet.catch(() => {
      if (settled) return;
      if (!ad || typeof ad.load !== 'function') {
        settleWithFallback();
        return;
      }
      try {
        const loadRet = ad.load();
        if (!loadRet || typeof loadRet.then !== 'function') {
          settleWithFallback();
          return;
        }
        loadRet
          .then(() => {
            if (settled) return;
            const retryRet = ad.show();
            if (!retryRet || typeof retryRet.catch !== 'function') {
              settleWithFallback();
              return;
            }
            retryRet.catch(() => {
              settleWithFallback();
            });
          })
          .catch(() => {
            settleWithFallback();
          });
      } catch (loadErr) {
        settleWithFallback();
      }
    });
  } catch (err) {
    settleWithFallback();
    videoAdInstance = null;
  }
}

module.exports = {
  isUsingFreeHeroAssist,
  getRemainingFreeAssists,
  ensureDailyAssistState,
  requestRewardedAction
};
