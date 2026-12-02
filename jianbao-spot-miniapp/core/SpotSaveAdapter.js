const PlatformAdapter = require('./PlatformAdapter');
const SpotHash = require('./SpotHash');
const ReleaseConfig = require('./ReleaseConfig');
const DataRegistry = require('./DataRegistry');
const SAVE_KEY_V1 = ReleaseConfig.SPOT_SAVE_KEY || 'jianbao_spot_v1';
const SAVE_BAK_KEY_V1 = ReleaseConfig.SPOT_SAVE_BAK_KEY || 'jianbao_spot_v1_bak';
const V2_KEYS = Object.freeze({
meta: ReleaseConfig.SPOT_SAVE_V2_META_KEY || 'jianbao_spot_v2_meta',
progress: ReleaseConfig.SPOT_SAVE_V2_PROGRESS_KEY || 'jianbao_spot_v2_progress',
loot: ReleaseConfig.SPOT_SAVE_V2_LOOT_KEY || 'jianbao_spot_v2_loot',
cacheLru: ReleaseConfig.SPOT_SAVE_V2_CACHE_LRU_KEY || 'jianbao_spot_v2_cache_lru'
});
const V2_CACHE_MAX_BYTES = 40 * 1024 * 1024;
function clampInt(val, min, max) {
const n = Math.floor(Number(val) || 0);
return Math.max(min, Math.min(max, n));
}
function getAllLevelIds() {
const pkg = DataRegistry.getPorcelainLevels();
const list = (pkg && Array.isArray(pkg.levels)) ? pkg.levels : [];
return list.map((lv) => lv.id);
}
function createDefaultSpotSave() {
const levelIds = getAllLevelIds();
const levels = {};
for (let i = 0; i < levelIds.length; i += 1) {
levels[levelIds[i]] = {
unlocked: i === 0,
bestStars: 0,
bestScore: 0,
clearCount: 0,
first3StarClaimed: false,
cardMask: 0
};
}
return {
schemaVersion: 1,
gameId: 'jianbao_spot',
saveKey: SAVE_KEY_V1,
updatedAt: PlatformAdapter.getBeijingIsoNow(),
gold: 0,
passTokens: 0,
rescueVouchers: ReleaseConfig.INITIAL_FREE_RESCUE_VOUCHERS || 1,
favRewardClaimed: false,
emergencyAdDateKey: '',
emergencyAdUsed: 0,
lastEmergencyTs: 0,
unlockedMaxIndex: 1,
levels,
collectedCards: [],
lootVault: [],
settings: {
muted: false,
bgmMuted: false,
sfxMuted: false,
loupeEnabledDefault: false,
playMode: 'story'
},
sig: ''
};
}
function buildCanonicalPayloadV1(state) {
if (!state || typeof state !== 'object') return '';
const lvKeys = Object.keys(state.levels || {}).sort();
const lvSegs = [];
for (let i = 0; i < lvKeys.length; i += 1) {
const k = lvKeys[i];
const r = state.levels[k] || {};
lvSegs.push([
k,
r.unlocked ? 1 : 0,
clampInt(r.bestStars, 0, 3),
clampInt(r.bestScore, 0, 999999),
clampInt(r.clearCount, 0, 999999),
r.first3StarClaimed ? 1 : 0,
clampInt(r.cardMask, 0, 31)
].join(':'));
}
const cards = Array.isArray(state.collectedCards) ? state.collectedCards.slice().sort().join(',') : '';
const vault = Array.isArray(state.lootVault)
? state.lootVault.map((it) => `${it.templateId || it.id || ''}:${it.rarity || 'common'}:${clampInt(it.count || 1, 1, 9999)}`).sort().join(',')
: '';
return [
'v1',
clampInt(state.gold, 0, 99999999),
clampInt(state.passTokens, 0, 99999),
clampInt(state.rescueVouchers !== undefined ? state.rescueVouchers : 1, 0, 999),
state.favRewardClaimed ? 1 : 0,
clampInt(state.unlockedMaxIndex, 1, 216),
lvSegs.join('|'),
cards,
vault
].join('#');
}
function computeSignature(payloadStr) {
if (SpotHash && typeof SpotHash.fnv1aMurmur3Sig === 'function') {
return SpotHash.fnv1aMurmur3Sig(payloadStr);
}
return SpotHash.fnv1aHash32(payloadStr);
}
function normalizeAndVerifyV1(rawObj) {
if (!rawObj || typeof rawObj !== 'object' || rawObj.gameId !== 'jianbao_spot') return null;
const expectedSig = computeSignature(buildCanonicalPayloadV1(rawObj));
if (!rawObj.sig || rawObj.sig !== expectedSig) return null;
const base = createDefaultSpotSave();
base.gold = clampInt(rawObj.gold, 0, 99999999);
base.passTokens = clampInt(rawObj.passTokens, 0, 99999);
base.rescueVouchers = clampInt(rawObj.rescueVouchers !== undefined ? rawObj.rescueVouchers : 1, 0, 999);
base.favRewardClaimed = Boolean(rawObj.favRewardClaimed);
base.emergencyAdDateKey = String(rawObj.emergencyAdDateKey || '');
base.emergencyAdUsed = clampInt(rawObj.emergencyAdUsed, 0, 10);
base.lastEmergencyTs = Math.max(0, Math.floor(Number(rawObj.lastEmergencyTs) || 0));
base.unlockedMaxIndex = clampInt(rawObj.unlockedMaxIndex || 1, 1, 216);
base.updatedAt = String(rawObj.updatedAt || base.updatedAt);
if (rawObj.levels && typeof rawObj.levels === 'object') {
const keys = Object.keys(rawObj.levels);
for (let i = 0; i < keys.length; i += 1) {
const k = keys[i];
const src = rawObj.levels[k] || {};
base.levels[k] = {
unlocked: Boolean(src.unlocked),
bestStars: clampInt(src.bestStars, 0, 3),
bestScore: clampInt(src.bestScore, 0, 999999),
clearCount: clampInt(src.clearCount, 0, 999999),
first3StarClaimed: Boolean(src.first3StarClaimed),
cardMask: clampInt(src.cardMask, 0, 31)
};
}
}
const levelIds = getAllLevelIds();
if (levelIds.length > 0 && base.levels[levelIds[0]]) base.levels[levelIds[0]].unlocked = true;
base.collectedCards = Array.isArray(rawObj.collectedCards) ? rawObj.collectedCards.slice() : [];
base.lootVault = Array.isArray(rawObj.lootVault) ? rawObj.lootVault.slice() : [];
if (rawObj.settings && typeof rawObj.settings === 'object') {
base.settings.muted = Boolean(rawObj.settings.muted);
base.settings.bgmMuted = Boolean(rawObj.settings.bgmMuted);
base.settings.sfxMuted = Boolean(rawObj.settings.sfxMuted);
base.settings.loupeEnabledDefault = Boolean(rawObj.settings.loupeEnabledDefault);
base.settings.playMode = rawObj.settings.playMode === 'challenge' ? 'challenge' : 'story';
}
base.sig = computeSignature(buildCanonicalPayloadV1(base));
return base;
}
function persistSpotSave(state) {
if (!state || typeof state !== 'object') return false;
state.updatedAt = PlatformAdapter.getBeijingIsoNow();
state.sig = computeSignature(buildCanonicalPayloadV1(state));
const prevRes = PlatformAdapter.getStorageResult(SAVE_KEY_V1);
if (prevRes.status === 'valid' && prevRes.value && prevRes.value.sig) {
const prevCheck = computeSignature(buildCanonicalPayloadV1(prevRes.value));
if (prevCheck === prevRes.value.sig) {
PlatformAdapter.setStorage(SAVE_BAK_KEY_V1, prevRes.value);
}
}
return PlatformAdapter.setStorage(SAVE_KEY_V1, state);
}
function loadSpotSave() {
const candidates = [SAVE_KEY_V1, SAVE_BAK_KEY_V1];
for (let i = 0; i < candidates.length; i += 1) {
const res = PlatformAdapter.getStorageResult(candidates[i]);
if (res.status === 'valid' && res.value) {
const verified = normalizeAndVerifyV1(res.value);
if (verified) {
if (i === 1) PlatformAdapter.setStorage(SAVE_KEY_V1, verified);
return verified;
}
}
}
const fresh = createDefaultSpotSave();
persistSpotSave(fresh);
return fresh;
}
function recordCardDiscovered(state, levelId, diffId) {
if (!state || !levelId) return false;
const idx = clampInt(diffId, 0, 4);
const cardKey = `${levelId}#${idx}`;
if (!state.levels[levelId]) {
state.levels[levelId] = { unlocked: true, bestStars: 0, bestScore: 0, clearCount: 0, first3StarClaimed: false, cardMask: 0 };
}
const bit = 1 << idx;
const isNewBit = (state.levels[levelId].cardMask & bit) === 0;
state.levels[levelId].cardMask |= bit;
if (!state.collectedCards.includes(cardKey)) state.collectedCards.push(cardKey);
if (isNewBit) persistSpotSave(state);
return isNewBit;
}
function addLootItemsToVault(state, items) {
if (!state || !Array.isArray(items)) return;
if (!Array.isArray(state.lootVault)) state.lootVault = [];
for (let i = 0; i < items.length; i += 1) {
const item = items[i];
if (!item) continue;
const tplId = item.templateId || item.uniqueId || item.id || item.name;
const existing = state.lootVault.find((x) => x.templateId === tplId && x.rarity === item.rarity);
if (existing) {
existing.count = clampInt((existing.count || 1) + 1, 1, 9999);
existing.obtainedAt = PlatformAdapter.getBeijingIsoNow();
} else {
state.lootVault.push({
uid: item.uid || item.instanceId || `vault_${Date.now()}_${i}`,
templateId: tplId,
name: item.name || '古瓷雅器',
slot: item.slot || 'amulet',
slotLabel: item.slotLabel || '藏宝雅器',
rarity: item.rarity || 'magic',
qualityLabel: item.qualityLabel || '珍品',
lore: item.lore || item.legendaryEffectDesc || '',
affixes: Array.isArray(item.affixes) ? item.affixes.slice(0, 4) : [],
count: 1,
obtainedAt: PlatformAdapter.getBeijingIsoNow()
});
}
}
}
function recordRoundClear(state, payload) {
if (!state || !payload || !payload.levelId) return null;
const { levelId, nextLevelId, nextLevelIndex, stars, totalScore, goldGain, lootItems, claimFirst3Star } = payload;
if (!state.levels[levelId]) {
state.levels[levelId] = { unlocked: true, bestStars: 0, bestScore: 0, clearCount: 0, first3StarClaimed: false, cardMask: 31 };
}
const rec = state.levels[levelId];
const prevBestStars = rec.bestStars;
const prevBestScore = rec.bestScore;
rec.unlocked = true;
rec.clearCount = clampInt(rec.clearCount + 1, 1, 999999);
rec.cardMask = 31;
for (let d = 0; d < 5; d += 1) {
const ck = `${levelId}#${d}`;
if (!state.collectedCards.includes(ck)) state.collectedCards.push(ck);
}
if (stars > rec.bestStars) rec.bestStars = clampInt(stars, 1, 3);
if (totalScore > rec.bestScore) rec.bestScore = clampInt(totalScore, 0, 999999);
if (claimFirst3Star && stars === 3) rec.first3StarClaimed = true;
let newlyUnlockedLevelId = '';
if (nextLevelId) {
if (!state.levels[nextLevelId]) {
state.levels[nextLevelId] = { unlocked: true, bestStars: 0, bestScore: 0, clearCount: 0, first3StarClaimed: false, cardMask: 0 };
newlyUnlockedLevelId = nextLevelId;
} else if (!state.levels[nextLevelId].unlocked) {
state.levels[nextLevelId].unlocked = true;
newlyUnlockedLevelId = nextLevelId;
}
if (nextLevelIndex && nextLevelIndex > state.unlockedMaxIndex) {
state.unlockedMaxIndex = clampInt(nextLevelIndex, 1, 216);
}
}
state.gold = clampInt(state.gold + Math.max(0, Number(goldGain) || 0), 0, 99999999);
addLootItemsToVault(state, lootItems);
persistSpotSave(state);
return { isNewStarRecord: stars > prevBestStars, isNewScoreRecord: totalScore > prevBestScore, newlyUnlockedLevelId };
}
function claimFavoriteMiniGameGift(state) {
if (!state || typeof state !== 'object') return { ok: false, alreadyClaimed: false };
if (state.favRewardClaimed) return { ok: false, alreadyClaimed: true };
state.favRewardClaimed = true;
state.gold = clampInt((state.gold || 0) + 180, 0, 99999999);
state.rescueVouchers = clampInt((state.rescueVouchers || 0) + 1, 0, 999);
persistSpotSave(state);
return { ok: true, alreadyClaimed: false, goldGain: 180, voucherGain: 1 };
}
function migrateV1ToV2Shards(v1State) {
const src = v1State || loadSpotSave();
const progressMap = {};
const lvKeys = Object.keys(src.levels || {});
for (let i = 0; i < lvKeys.length; i += 1) {
const id = lvKeys[i];
const r = src.levels[id];
if (r && (r.bestStars > 0 || r.cardMask > 0 || r.unlocked)) {
progressMap[id] = [clampInt(r.bestStars, 0, 3), clampInt(r.bestScore, 0, 999999), clampInt(r.cardMask, 0, 31)];
}
}
const metaBody = {
schemaVersion: 2,
migratedFrom: SAVE_KEY_V1,
gold: src.gold,
passTokens: src.passTokens || 0,
rescueVouchers: src.rescueVouchers || 0,
favRewardClaimed: Boolean(src.favRewardClaimed),
unlockedCollections: ['col_porc_01'],
dailyStreak: 0,
lastDailyDate: '',
equippedSets: [],
settings: Object.assign({}, src.settings)
};
const metaSig = computeSignature(JSON.stringify(metaBody));
const progSig = computeSignature(JSON.stringify(progressMap));
const lootBody = Array.isArray(src.lootVault) ? src.lootVault : [];
const lootSig = computeSignature(JSON.stringify(lootBody));
const lruBody = { maxBytes: V2_CACHE_MAX_BYTES, usedBytes: 0, packs: {} };
PlatformAdapter.setStorage(V2_KEYS.meta, { body: metaBody, sig: metaSig });
PlatformAdapter.setStorage(V2_KEYS.progress, { body: progressMap, sig: progSig });
PlatformAdapter.setStorage(V2_KEYS.loot, { body: lootBody, sig: lootSig });
PlatformAdapter.setStorage(V2_KEYS.cacheLru, lruBody);
return { meta: metaBody, progress: progressMap, lootCount: lootBody.length, cacheLru: lruBody };
}
function getSummaryStats(state) {
const s = state || loadSpotSave();
const lvKeys = Object.keys(s.levels || {});
let totalStars = 0;
let clearedLevels = 0;
for (let i = 0; i < lvKeys.length; i += 1) {
const r = s.levels[lvKeys[i]];
if (r) {
totalStars += clampInt(r.bestStars, 0, 3);
if (r.bestStars >= 1) clearedLevels += 1;
}
}
return {
gold: s.gold || 0,
rescueVouchers: s.rescueVouchers || 0,
favRewardClaimed: Boolean(s.favRewardClaimed),
totalStars,
maxStars: lvKeys.length * 3,
clearedLevels,
totalLevels: lvKeys.length,
collectedCardCount: Array.isArray(s.collectedCards) ? s.collectedCards.length : 0,
totalCards: lvKeys.length * 5,
vaultCount: Array.isArray(s.lootVault) ? s.lootVault.length : 0
};
}
module.exports = {
SAVE_KEY_V1,
SAVE_BAK_KEY_V1,
V2_KEYS,
V2_CACHE_MAX_BYTES,
createDefaultSpotSave,
buildCanonicalPayloadV1,
computeSignature,
loadSpotSave,
persistSpotSave,
recordCardDiscovered,
recordRoundClear,
addLootItemsToVault,
claimFavoriteMiniGameGift,
migrateV1ToV2Shards,
getSummaryStats
};
