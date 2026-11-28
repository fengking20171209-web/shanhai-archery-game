const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');
const WEATHER_THEMES = Object.freeze([
{ id: 'clear_pine', label: '青松晴岚 · 稳弦佳候', windBias: 0.0, mfBonus: 5 },
{ id: 'west_gale', label: '西岭朔风 · 劲风试箭', windBias: 0.35, mfBonus: 10 },
{ id: 'mist_moon', label: '寒潭月霭 · 灵珠潮汐', windBias: -0.20, mfBonus: 12 },
{ id: 'crimson_omen', label: '赤煞天象 · 凶渊奇宝', windBias: 0.15, mfBonus: 15 }
]);
let cachedWeeklySync = null;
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
function getUtcWeekKey(nowMs) {
const ms = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
const d = new Date(ms);
const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const dayNum = utc.getUTCDay() || 7;
utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
function computeDeterministicWeeklySeed(weekKey) {
const key = String(weekKey || getUtcWeekKey());
return murmur3Mix32(fnv1aUint32(`shanhai_weekly_seed_v2#${key}`)) || 20261126;
}
function buildLocalFallbackWeeklyConfig(nowMs) {
const weekKey = getUtcWeekKey(nowMs);
const weeklySeed = computeDeterministicWeeklySeed(weekKey);
const theme = WEATHER_THEMES[weeklySeed % WEATHER_THEMES.length];
return {
source: 'local_utc_week_fallback',
weekKey,
weeklySeed,
weatherTheme: theme,
hotConfig: {
weeklyTowerBonusMf: theme.mfBonus,
weeklyWindBias: theme.windBias
},
syncedAtMs: typeof nowMs === 'number' ? nowMs : Date.now()
};
}
function getCachedWeeklyConfig(nowMs) {
if (cachedWeeklySync && cachedWeeklySync.weekKey === getUtcWeekKey(nowMs)) {
return cachedWeeklySync;
}
cachedWeeklySync = buildLocalFallbackWeeklyConfig(nowMs);
return cachedWeeklySync;
}
function syncWeeklyConfig(options, onDone) {
const opts = options || {};
const cb = typeof onDone === 'function' ? onDone : (() => {});
const fallback = buildLocalFallbackWeeklyConfig(opts.nowMs);
const endpoint = String(opts.endpoint || ReleaseConfig.CLOUD_SEED_ENDPOINT || '').trim();
if (!endpoint || !PlatformAdapter.hasWx() || typeof wx.request !== 'function') {
cachedWeeklySync = fallback;
cb({ ok: true, fallback: true, data: fallback });
return fallback;
}
let finished = false;
const resolveOnce = (resObj) => {
if (finished) return;
finished = true;
cachedWeeklySync = resObj.data;
cb(resObj);
};
try {
wx.request({
url: endpoint,
method: 'GET',
timeout: Math.max(1500, Math.min(6000, Number(opts.timeoutMs) || 3000)),
success(resp) {
const body = resp && resp.data;
if (resp && resp.statusCode === 200 && body && typeof body === 'object' && Number(body.weeklySeed) > 0) {
const seedNum = Number(body.weeklySeed) >>> 0;
const theme = WEATHER_THEMES[seedNum % WEATHER_THEMES.length];
resolveOnce({
ok: true,
fallback: false,
data: {
source: 'remote_cloud',
weekKey: String(body.weekKey || fallback.weekKey),
weeklySeed: seedNum,
weatherTheme: theme,
hotConfig: Object.assign({}, fallback.hotConfig, body.hotConfig || {}),
syncedAtMs: Date.now()
}
});
return;
}
resolveOnce({ ok: true, fallback: true, data: fallback });
},
fail() {
resolveOnce({ ok: true, fallback: true, data: fallback });
}
});
} catch (err) {
resolveOnce({ ok: true, fallback: true, data: fallback });
}
return fallback;
}
function postOpenDataScore(saveState, weeklyBestScore) {
const prog = (saveState && saveState.progression) || {};
const tower = (saveState && saveState.tower) || {};
const stats = (saveState && saveState.statsRecord) || {};
const payload = {
maxLevel: Math.max(1, Math.floor(Number(prog.level) || 1)),
maxTowerFloor: Math.max(0, Math.floor(Number(tower.highestFloorCleared) || 0)),
maxJieDu: Math.max(0, Math.floor(Number(tower.highestJieDuCleared) || 0)),
weeklyBestScore: Math.max(
Math.floor(Number(weeklyBestScore) || 0),
Math.floor(Number(stats.highestScore) || 0)
)
};
if (PlatformAdapter.hasWx() && typeof wx.getOpenDataContext === 'function') {
try {
const ctx = wx.getOpenDataContext();
if (ctx && typeof ctx.postMessage === 'function') {
ctx.postMessage({
type: 'shanhai_weekly_rank_sync',
weekKey: getUtcWeekKey(),
payload
});
return { posted: true, payload };
}
} catch (err) {
}
}
return { posted: false, payload };
}
module.exports = {
WEATHER_THEMES,
getUtcWeekKey,
computeDeterministicWeeklySeed,
buildLocalFallbackWeeklyConfig,
getCachedWeeklyConfig,
syncWeeklyConfig,
postOpenDataScore
};
