const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');

let videoAdInstance = null;
let pendingCallback = null;

function getTodayDateKey() {
  return PlatformAdapter.getBeijingIsoNow().slice(0, 10);
}

function ensureDailyAssistState(saveState) {
  const today = getTodayDateKey();
  if (!saveState.dailyAssist || saveState.dailyAssist.dateKey !== today) {
    saveState.dailyAssist = {
      dateKey: today,
      usedCount: 0,
      maxCount: ReleaseConfig.DAILY_FREE_ASSIST_MAX
    };
  }
  return saveState.dailyAssist;
}

function isUsingFreeHeroAssist() {
  return Boolean(ReleaseConfig.AUDIT_SAFE_MODE || !ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID);
}

function getRemainingFreeAssists(saveState) {
  const state = ensureDailyAssistState(saveState);
  return Math.max(0, state.maxCount - state.usedCount);
}

/**
 * 触发激励奖励（复活补箭 / 陆轻舟侠客赏金）
 * 1. AUDIT_SAFE_MODE 或未配置真实广告位时：平滑降级为“每日免费侠客援助 3 次”，杜绝空广告报错
 * 2. 配置真实广告位后：强制校验 res && res.isEnded === true 方可发奖
 */
function requestRewardedAction(saveState, reasonLabel, onGranted, onRejected) {
  if (isUsingFreeHeroAssist()) {
    const assist = ensureDailyAssistState(saveState);
    if (assist.usedCount >= assist.maxCount) {
      if (typeof onRejected === 'function') {
        onRejected(`今日免费侠客援助（${assist.maxCount}次）已用完，明日寅时重置。`);
      }
      return;
    }
    assist.usedCount += 1;
    const remain = Math.max(0, assist.maxCount - assist.usedCount);
    if (typeof onGranted === 'function') {
      onGranted({
        mode: 'free_hero_assist',
        remaining: remain,
        message: `侠客仗义援手（${reasonLabel}）！今日剩余免费援助 ${remain}/${assist.maxCount} 次`
      });
    }
    return;
  }

  if (!PlatformAdapter.hasWx() || typeof wx.createRewardedVideoAd !== 'function') {
    if (typeof onRejected === 'function') {
      onRejected('当前环境暂不支持激励视频组件。');
    }
    return;
  }

  try {
    if (!videoAdInstance) {
      videoAdInstance = wx.createRewardedVideoAd({
        adUnitId: ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID
      });
      videoAdInstance.onClose((res) => {
        const cb = pendingCallback;
        pendingCallback = null;
        if (!cb) return;
        if (res && res.isEnded === true) {
          cb.onGranted({
            mode: 'rewarded_video',
            remaining: null,
            message: `${cb.reasonLabel}奖励已发放！`
          });
        } else if (typeof cb.onRejected === 'function') {
          cb.onRejected('需完整观看激励视频方可领取侠客援助奖励。');
        }
      });
      videoAdInstance.onError(() => {
        const cb = pendingCallback;
        pendingCallback = null;
        if (cb && typeof cb.onRejected === 'function') {
          cb.onRejected('广告暂时繁忙，请稍后再试。');
        }
      });
    }

    pendingCallback = { reasonLabel, onGranted, onRejected };
    videoAdInstance.show().catch(() => {
      videoAdInstance
        .load()
        .then(() => videoAdInstance.show())
        .catch(() => {
          pendingCallback = null;
          if (typeof onRejected === 'function') {
            onRejected('暂无可展示的激励视频，请稍后再试。');
          }
        });
    });
  } catch (err) {
    pendingCallback = null;
    if (typeof onRejected === 'function') {
      onRejected('激励组件初始化异常。');
    }
  }
}

module.exports = {
  isUsingFreeHeroAssist,
  getRemainingFreeAssists,
  ensureDailyAssistState,
  requestRewardedAction
};
