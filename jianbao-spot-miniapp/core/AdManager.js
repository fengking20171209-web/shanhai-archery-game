const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');
let rewardedAdInstance = null;
let boundAdCloseHandler = null;
let boundAdErrorHandler = null;
function isLiveAdConfigured() {
return Boolean(ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID && String(ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID).trim().length > 0);
}
function getButtonTag(saveState) {
const vouchers = (saveState && Number(saveState.rescueVouchers)) || 0;
if (vouchers > 0) return `券×${vouchers}`;
if (!isLiveAdConfigured()) return '限免';
return '视频';
}
function tryConsumeEmergencyOrDeny(saveState, persistFn, nowMs, onSuccess, onFail) {
const now = typeof nowMs === 'number' ? nowMs : Date.now();
const todayKey = PlatformAdapter.getBeijingDateKey(now);
const lastTs = Number(saveState && saveState.lastEmergencyTs) || 0;
if (now + 60000 < lastTs) {
if (typeof onFail === 'function') onFail({ reason: 'clock_rollback_blocked', message: '系统时间异常，请稍后再试' });
return false;
}
if (saveState && saveState.emergencyAdDateKey !== todayKey) {
saveState.emergencyAdDateKey = todayKey;
saveState.emergencyAdUsed = 0;
}
if (saveState && (saveState.emergencyAdUsed || 0) < 1) {
saveState.emergencyAdUsed = (saveState.emergencyAdUsed || 0) + 1;
saveState.lastEmergencyTs = Math.max(lastTs, now);
if (typeof persistFn === 'function') persistFn(saveState);
if (typeof onSuccess === 'function') onSuccess({ mode: 'emergency_daily_once', message: '广告暂未就绪，已启用今日应急援助' });
return true;
}
if (typeof onFail === 'function') {
onFail({ reason: 'ad_unavailable_quota_exhausted', message: '激励视频加载失败，今日应急援助已用完' });
}
return false;
}
function requestRewardedAssist(options) {
const opts = options || {};
const saveState = opts.saveState || null;
const persistFn = opts.persistFn || null;
const nowMs = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
const onSuccess = opts.onSuccess;
const onFail = opts.onFail;
if (saveState && Number(saveState.rescueVouchers) > 0) {
saveState.rescueVouchers = Math.max(0, Math.floor(Number(saveState.rescueVouchers) - 1));
if (typeof persistFn === 'function') persistFn(saveState);
if (typeof onSuccess === 'function') {
onSuccess({ mode: 'voucher', message: '已使用 1 张掌眼救援券' });
}
return { mode: 'voucher' };
}
if (!isLiveAdConfigured()) {
if (typeof onSuccess === 'function') {
onSuccess({ mode: 'pre_launch_free', message: '新游限时免费掌眼援助已生效' });
}
return { mode: 'pre_launch_free' };
}
if (!PlatformAdapter.hasWx() || typeof wx.createRewardedVideoAd !== 'function') {
tryConsumeEmergencyOrDeny(saveState, persistFn, nowMs, onSuccess, onFail);
return { mode: 'fallback_check' };
}
try {
if (!rewardedAdInstance) {
rewardedAdInstance = wx.createRewardedVideoAd({
adUnitId: String(ReleaseConfig.REWARDED_VIDEO_AD_UNIT_ID).trim()
});
}
if (boundAdCloseHandler && typeof rewardedAdInstance.offClose === 'function') {
rewardedAdInstance.offClose(boundAdCloseHandler);
}
if (boundAdErrorHandler && typeof rewardedAdInstance.offError === 'function') {
rewardedAdInstance.offError(boundAdErrorHandler);
}
let settled = false;
boundAdCloseHandler = (res) => {
if (settled) return;
settled = true;
const ended = !res || res.isEnded === true;
if (ended) {
if (typeof onSuccess === 'function') onSuccess({ mode: 'rewarded_ad', message: '感谢观影支持，掌眼援助已生效' });
} else if (typeof onFail === 'function') {
onFail({ reason: 'closed_early', message: '完整观看视频方可获得掌眼援助' });
}
};
boundAdErrorHandler = () => {
if (settled) return;
settled = true;
tryConsumeEmergencyOrDeny(saveState, persistFn, nowMs, onSuccess, onFail);
};
if (typeof rewardedAdInstance.onClose === 'function') rewardedAdInstance.onClose(boundAdCloseHandler);
if (typeof rewardedAdInstance.onError === 'function') rewardedAdInstance.onError(boundAdErrorHandler);
const showPromise = rewardedAdInstance.show();
if (showPromise && typeof showPromise.catch === 'function') {
showPromise.catch(() => {
if (typeof rewardedAdInstance.load === 'function') {
const loadP = rewardedAdInstance.load();
if (loadP && typeof loadP.then === 'function') {
loadP.then(() => rewardedAdInstance.show()).catch(() => {
if (!settled) {
settled = true;
tryConsumeEmergencyOrDeny(saveState, persistFn, nowMs, onSuccess, onFail);
}
});
return;
}
}
if (!settled) {
settled = true;
tryConsumeEmergencyOrDeny(saveState, persistFn, nowMs, onSuccess, onFail);
}
});
}
return { mode: 'showing_ad' };
} catch (err) {
tryConsumeEmergencyOrDeny(saveState, persistFn, nowMs, onSuccess, onFail);
return { mode: 'ad_exception_fallback' };
}
}
function resetAdManagerForTest() {
rewardedAdInstance = null;
boundAdCloseHandler = null;
boundAdErrorHandler = null;
}
module.exports = {
isAdAvailable: isLiveAdConfigured,
getButtonTag,
requestRewardedAssist,
showRewardedVideoAd(onSuccess, onFail, opts) {
return requestRewardedAssist(Object.assign({}, opts, { onSuccess, onFail }));
},
resetAdManagerForTest
};
