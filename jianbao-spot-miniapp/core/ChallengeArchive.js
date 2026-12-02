const PlatformAdapter = require('./PlatformAdapter');
const SpotHash = require('./SpotHash');
const CHALLENGE_SAVE_KEY = 'jianbao_spot_v1_challenge';
const CHALLENGE_SAVE_BAK_KEY = 'jianbao_spot_v1_challenge_bak';
const HISTORY_MAX = 20;
const FRIENDS_MAX = 50;
function clampInt(val, min, max) {
const n = Math.floor(Number(val) || 0);
return Math.max(min, Math.min(max, n));
}
function beijingWeekKey(isoNow) {
const s = String(isoNow || PlatformAdapter.getBeijingIsoNow());
const datePart = s.slice(0, 10);
const d = new Date(`${datePart}T12:00:00+08:00`);
if (Number.isNaN(d.getTime())) return datePart;
const day = d.getDay();
const diff = (day + 6) % 7;
const monday = new Date(d.getTime() - diff * 86400000);
const pad = (n) => String(n).padStart(2, '0');
return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}
function createDefaultChallengeArchive() {
return {
schemaVersion: 1,
gameId: 'jianbao_spot_challenge',
updatedAt: PlatformAdapter.getBeijingIsoNow(),
best: {},
history: [],
weekly: { weekKey: beijingWeekKey(), best: {} },
friends: [],
sig: ''
};
}
function sortedBestArray(bestObj) {
const keys = Object.keys(bestObj || {}).sort();
const out = [];
for (let i = 0; i < keys.length; i += 1) {
const k = keys[i];
const r = bestObj[k] || {};
out.push([k, clampInt(r.score, 0, 999999), clampInt(r.stars, 0, 3), Math.max(0, Number(r.remainingSec) || 0), String(r.at || '')]);
}
return out;
}
function buildCanonicalPayload(state) {
const history = (Array.isArray(state.history) ? state.history : []).slice(0, HISTORY_MAX).map((h) => [
String(h.levelId || ''),
clampInt(h.score, 0, 999999),
clampInt(h.stars, 0, 3),
Math.max(0, Number(h.remainingSec) || 0),
String(h.at || '')
]);
const friends = (Array.isArray(state.friends) ? state.friends : []).slice().sort((a, b) => {
const an = String(a.name || '');
const bn = String(b.name || '');
if (an !== bn) return an < bn ? -1 : 1;
return String(a.at || '') < String(b.at || '') ? -1 : 1;
}).slice(0, FRIENDS_MAX).map((f) => [
String(f.name || ''),
String(f.levelId || ''),
clampInt(f.score, 0, 999999),
clampInt(f.stars, 0, 3),
String(f.at || '')
]);
const weekly = state.weekly || { weekKey: '', best: {} };
return JSON.stringify([
'challenge-v1',
sortedBestArray(state.best),
history,
[String(weekly.weekKey || ''), sortedBestArray(weekly.best)],
friends
]);
}
function computeSignature(payloadStr) {
if (SpotHash && typeof SpotHash.fnv1aMurmur3Sig === 'function') {
return SpotHash.fnv1aMurmur3Sig(payloadStr);
}
return SpotHash.fnv1aHash32(payloadStr);
}
function normalizeAndVerify(rawObj) {
if (!rawObj || typeof rawObj !== 'object' || rawObj.gameId !== 'jianbao_spot_challenge') return null;
const expectedSig = computeSignature(buildCanonicalPayload(rawObj));
if (!rawObj.sig || rawObj.sig !== expectedSig) return null;
const base = createDefaultChallengeArchive();
base.updatedAt = String(rawObj.updatedAt || base.updatedAt);
if (rawObj.best && typeof rawObj.best === 'object') {
const keys = Object.keys(rawObj.best);
for (let i = 0; i < keys.length; i += 1) {
const k = keys[i];
const src = rawObj.best[k] || {};
base.best[k] = {
score: clampInt(src.score, 0, 999999),
stars: clampInt(src.stars, 0, 3),
remainingSec: Math.max(0, Number(src.remainingSec) || 0),
at: String(src.at || '')
};
}
}
if (Array.isArray(rawObj.history)) {
base.history = rawObj.history.slice(0, HISTORY_MAX).map((h) => ({
levelId: String(h.levelId || ''),
score: clampInt(h.score, 0, 999999),
stars: clampInt(h.stars, 0, 3),
remainingSec: Math.max(0, Number(h.remainingSec) || 0),
at: String(h.at || '')
}));
}
if (rawObj.weekly && typeof rawObj.weekly === 'object') {
base.weekly.weekKey = String(rawObj.weekly.weekKey || '');
if (rawObj.weekly.best && typeof rawObj.weekly.best === 'object') {
const keys = Object.keys(rawObj.weekly.best);
for (let i = 0; i < keys.length; i += 1) {
const k = keys[i];
const src = rawObj.weekly.best[k] || {};
base.weekly.best[k] = {
score: clampInt(src.score, 0, 999999),
stars: clampInt(src.stars, 0, 3),
remainingSec: Math.max(0, Number(src.remainingSec) || 0),
at: String(src.at || '')
};
}
}
}
if (Array.isArray(rawObj.friends)) {
base.friends = rawObj.friends.slice(0, FRIENDS_MAX).map((f) => ({
name: String(f.name || ''),
levelId: String(f.levelId || ''),
score: clampInt(f.score, 0, 999999),
stars: clampInt(f.stars, 0, 3),
at: String(f.at || '')
}));
}
base.sig = computeSignature(buildCanonicalPayload(base));
return base;
}
function persistChallengeArchive(state) {
if (!state || typeof state !== 'object') return false;
state.updatedAt = PlatformAdapter.getBeijingIsoNow();
state.sig = computeSignature(buildCanonicalPayload(state));
const prevRes = PlatformAdapter.getStorageResult(CHALLENGE_SAVE_KEY);
if (prevRes.status === 'valid' && prevRes.value && prevRes.value.sig) {
const prevCheck = computeSignature(buildCanonicalPayload(prevRes.value));
if (prevCheck === prevRes.value.sig) {
PlatformAdapter.setStorage(CHALLENGE_SAVE_BAK_KEY, prevRes.value);
}
}
return PlatformAdapter.setStorage(CHALLENGE_SAVE_KEY, state);
}
function loadChallengeArchive() {
const candidates = [CHALLENGE_SAVE_KEY, CHALLENGE_SAVE_BAK_KEY];
for (let i = 0; i < candidates.length; i += 1) {
const res = PlatformAdapter.getStorageResult(candidates[i]);
if (res.status === 'valid' && res.value) {
const verified = normalizeAndVerify(res.value);
if (verified) {
if (i === 1) PlatformAdapter.setStorage(CHALLENGE_SAVE_KEY, verified);
return verified;
}
}
}
const fresh = createDefaultChallengeArchive();
persistChallengeArchive(fresh);
return fresh;
}
function recordChallengeResult(state, result) {
if (!state || !result || !result.levelId) return null;
const at = String(result.at || PlatformAdapter.getBeijingIsoNow());
const score = clampInt(result.score, 0, 999999);
const stars = clampInt(result.stars, 0, 3);
const remainingSec = Math.max(0, Number(result.remainingSec) || 0);
const levelId = String(result.levelId);
const prevBest = state.best[levelId];
const isNewBest = !prevBest || score > prevBest.score;
if (isNewBest) {
state.best[levelId] = { score, stars, remainingSec, at };
}
const entry = { levelId, score, stars, remainingSec, at };
state.history.unshift(entry);
if (state.history.length > HISTORY_MAX) state.history.length = HISTORY_MAX;
const weekKey = beijingWeekKey(at);
if (!state.weekly) state.weekly = { weekKey, best: {} };
if (state.weekly.weekKey !== weekKey) {
state.weekly.weekKey = weekKey;
state.weekly.best = {};
}
const prevWeekly = state.weekly.best[levelId];
const isNewWeeklyBest = !prevWeekly || score > prevWeekly.score;
if (isNewWeeklyBest) {
state.weekly.best[levelId] = { score, stars, remainingSec, at };
}
persistChallengeArchive(state);
return { isNewBest, isNewWeeklyBest, entry };
}
function getWeeklyBoard(state) {
const s = state || loadChallengeArchive();
const weekKey = beijingWeekKey(PlatformAdapter.getBeijingIsoNow());
const best = (s.weekly && s.weekly.weekKey === weekKey && s.weekly.best) ? s.weekly.best : {};
const keys = Object.keys(best).sort((a, b) => (best[b].score - best[a].score));
return keys.map((k) => Object.assign({ levelId: k }, best[k]));
}
function getFriendBoard(state) {
const s = state || loadChallengeArchive();
return (Array.isArray(s.friends) ? s.friends : []).slice().sort((a, b) => (b.score - a.score));
}
function addFriendResult(state, entry) {
if (!state || !entry || !entry.name || !entry.levelId) return { ok: false, reason: 'invalid_entry' };
if (!Array.isArray(state.friends)) state.friends = [];
state.friends.push({
name: String(entry.name).slice(0, 24),
levelId: String(entry.levelId),
score: clampInt(entry.score, 0, 999999),
stars: clampInt(entry.stars, 0, 3),
at: String(entry.at || PlatformAdapter.getBeijingIsoNow())
});
if (state.friends.length > FRIENDS_MAX) state.friends.length = FRIENDS_MAX;
persistChallengeArchive(state);
return { ok: true, count: state.friends.length };
}
module.exports = {
CHALLENGE_SAVE_KEY,
CHALLENGE_SAVE_BAK_KEY,
HISTORY_MAX,
FRIENDS_MAX,
beijingWeekKey,
createDefaultChallengeArchive,
buildCanonicalPayload,
computeSignature,
loadChallengeArchive,
persistChallengeArchive,
recordChallengeResult,
getWeeklyBoard,
getFriendBoard,
addFriendResult
};
