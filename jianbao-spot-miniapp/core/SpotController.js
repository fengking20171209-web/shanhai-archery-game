const PlatformAdapter = require('./PlatformAdapter');
const AudioManager = require('./AudioManager');
const DataRegistry = require('./DataRegistry');
const LootEngine = require('./LootEngine');
const SpotHash = require('./SpotHash');
const AdManager = require('./AdManager');
const SpotSaveAdapter = require('./SpotSaveAdapter');
const ChallengeArchive = require('./ChallengeArchive');
const CollectionLoader = require('./CollectionLoader');
const STATES = Object.freeze({
LEVEL_SELECT: 'LEVEL_SELECT',
ROUND_READY: 'ROUND_READY',
PLAYING: 'PLAYING',
CARD_MODAL: 'CARD_MODAL',
ROUND_CLEAR: 'ROUND_CLEAR',
ROUND_TIMEOUT: 'ROUND_TIMEOUT',
CHEST_REWARD: 'CHEST_REWARD'
});
const PLAY_MODES = Object.freeze({
STORY: 'story',
CHALLENGE: 'challenge'
});
const ROUND_DURATION_SEC = 60.0;
const REVIVE_BONUS_SEC = 20.0;
const READY_UNFURL_SEC = 0.8;
const WRONG_TAP_PENALTY_SEC = 5.0;
const WRONG_TAP_COOLDOWN_MS = 450;
const CARD_MODAL_LOCK_MS = 400;
const COMBO_RATES = [1.00, 1.06, 1.12, 1.18, 1.25];
const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤'];
const CHEST_ODDS_TABLE = Object.freeze({
star1Slot1: [
{ rarity: 'magic', label: '魔法蓝装', weight: 75 },
{ rarity: 'rare', label: '亮金黄装', weight: 25 }
],
star2Slot2: [
{ rarity: 'magic', label: '魔法蓝装', weight: 60 },
{ rarity: 'rare', label: '亮金黄装', weight: 30 },
{ rarity: 'set', label: '翠绿套装', weight: 10 }
],
star3RepeatLead: [
{ rarity: 'set', label: '翠绿套装', weight: 75 },
{ rarity: 'legendary', label: '暗金传奇', weight: 25 }
],
star3Slot3: [
{ rarity: 'magic', label: '魔法蓝装', weight: 50 },
{ rarity: 'rare', label: '亮金黄装', weight: 35 },
{ rarity: 'set', label: '翠绿套装', weight: 15 }
],
doubleAppraisal: [
{ rarity: 'rare', label: '亮金黄装', weight: 68 },
{ rarity: 'set', label: '翠绿套装', weight: 22 },
{ rarity: 'legendary', label: '暗金传奇', weight: 10 }
]
});
function deriveSubSeed(runSeed, tag) {
return SpotHash.fnv1aUint32(`${runSeed}|${tag}`);
}
function pickWeightedRarity(weights, rngFn) {
const rand = typeof rngFn === 'function' ? rngFn : Math.random;
let total = 0;
for (let i = 0; i < weights.length; i += 1) total += weights[i].weight;
let roll = rand() * total;
for (let i = 0; i < weights.length; i += 1) {
roll -= weights[i].weight;
if (roll <= 0) return weights[i].rarity;
}
return weights[weights.length - 1].rarity;
}
function buildPorcelainSetItem(rngFn) {
const rand = typeof rngFn === 'function' ? rngFn : Math.random;
const seed = DataRegistry.getEquipmentSeed() || {};
const list = Array.isArray(seed.setItems) && seed.setItems.length > 0
? seed.setItems
: [{ uniqueId: 'set_yuyao_1', name: '御窑火眼·青花司南佩', slot: 'amulet', slotLabel: '御窑套装', lore: '御窑掌眼套装部件。' }];
const chosen = list[Math.floor(rand() * list.length)];
const uid = `eq_set_${Date.now().toString(36)}_${Math.floor(rand() * 9999)}`;
return {
instanceId: uid,
uid,
templateId: chosen.uniqueId,
name: chosen.name,
slot: chosen.slot || 'amulet',
slotLabel: chosen.slotLabel || '御窑套装',
rarity: 'set',
rarityTier: 'set',
qualityLabel: '翠绿套装',
affixes: [{ key: 'mf', label: '寻珍气运', value: 15, text: '寻珍气运+15%' }],
lore: chosen.lore || ''
};
}
function rollItemByTier(rarity, preferredLegendaryId, rngFn) {
if (rarity === 'set') return buildPorcelainSetItem(rngFn);
if (rarity === 'legendary') return LootEngine.generateEquipmentByRarity('legendary', 'hell', preferredLegendaryId || null, rngFn);
if (rarity === 'rare') return LootEngine.generateRareWithMinAffixes(3, 'nightmare', rngFn);
return LootEngine.generateEquipmentByRarity('magic', 'normal', null, rngFn);
}
class SpotController {
constructor(options) {
const opts = options || {};
this.canvas = opts.canvas || null;
this.vfx = opts.vfx || null;
this.saveState = opts.saveState || SpotSaveAdapter.loadSpotSave();
this.playMode = (this.saveState.settings && this.saveState.settings.playMode === 'challenge') ? 'challenge' : 'story';
this.challengeArchive = ChallengeArchive.loadChallengeArchive();
this.state = STATES.LEVEL_SELECT;
this.overlayModal = null; // null | 'ALBUM' | 'VAULT' | 'ODDS' | 'SETTINGS'
this.albumPage = 0;
this.currentLevel = null;
this.runSeed = 1001;
this.readyTimerSec = 0;
this.remainingSec = ROUND_DURATION_SEC;
this.combo = 0;
this.maxCombo = 0;
this.wrongTaps = 0;
this.lastWrongTapAtMs = -9999;
this.baseScore = 0;
this.comboScore = 0;
this.foundMask = 0;
this.foundOrder = [];
this.hintsRemaining = 1;
this.extraHintUsed = false;
this.reviveUsed = false;
this.activeHintDiffId = -1;
this.warnedFinal10s = false;
this.activeCardDiff = null;
this.cardUnlockAtMs = 0;
this.settlement = null;
this.activeSkyBeams = [];
this.toastText = '';
this.toastExpireAtMs = 0;
this.floatingFeedbacks = [];
this.loupeEnabled = Boolean(this.saveState.settings && this.saveState.settings.loupeEnabledDefault);
this.syncAudioSettingsFromSave();
}
syncAudioSettingsFromSave() {
const st = (this.saveState && this.saveState.settings) || {};
AudioManager.setMuted(Boolean(st.muted));
AudioManager.setUserBgmVolume(st.bgmMuted ? 0 : 1);
AudioManager.setUserSfxVolume(st.sfxMuted ? 0 : 1);
}
setPlayMode(mode, nowMs) {
const next = mode === 'challenge' ? 'challenge' : 'story';
if (next === this.playMode) return next;
this.playMode = next;
if (!this.saveState.settings) this.saveState.settings = {};
this.saveState.settings.playMode = next;
SpotSaveAdapter.persistSpotSave(this.saveState);
AudioManager.play('ui_click');
this.showToast(next === 'challenge' ? '已切换：限时挑战 · 60秒' : '已切换：主线掌眼 · 不限时', nowMs);
return next;
}
getLevels() {
const col = CollectionLoader.getLoadedCollection('col_porc_01');
if (col && Array.isArray(col.levels) && col.levels[0] && col.levels[0].diffs && col.levels[0].diffs.length > 0) {
return col.levels;
}
const pkg = DataRegistry.getPorcelainLevels();
return (pkg && Array.isArray(pkg.levels)) ? pkg.levels : [];
}
getLevelById(levelId) {
const list = this.getLevels();
for (let i = 0; i < list.length; i += 1) {
if (list[i].id === levelId) return list[i];
}
return null;
}
isLevelUnlocked(levelId) {
const lv = this.getLevelById(levelId);
if (!lv) return false;
if (lv.index === 1) return true;
const rec = this.saveState.levels && this.saveState.levels[levelId];
return Boolean(rec && rec.unlocked);
}
showToast(msg, nowMs, durationMs) {
const t = typeof nowMs === 'number' ? nowMs : Date.now();
this.toastText = String(msg || '');
this.toastExpireAtMs = t + (durationMs || 1600);
}
openOverlayModal(modalName) {
if (this.state !== STATES.LEVEL_SELECT && modalName !== 'ODDS' && modalName !== 'SETTINGS') return false;
AudioManager.play('ui_click');
this.overlayModal = modalName;
this.albumPage = 0;
return true;
}
closeOverlayModal() {
if (!this.overlayModal) return false;
AudioManager.play('ui_click');
this.overlayModal = null;
return true;
}
toggleMute() {
const nextMuted = AudioManager.toggleMute();
if (!this.saveState.settings) this.saveState.settings = {};
this.saveState.settings.muted = nextMuted;
SpotSaveAdapter.persistSpotSave(this.saveState);
if (!nextMuted && !this.saveState.settings.bgmMuted) AudioManager.playBgm('camp');
return nextMuted;
}
toggleBgmSetting() {
if (!this.saveState.settings) this.saveState.settings = {};
this.saveState.settings.bgmMuted = !this.saveState.settings.bgmMuted;
if (!this.saveState.settings.bgmMuted && this.saveState.settings.muted) {
this.saveState.settings.muted = false;
}
this.syncAudioSettingsFromSave();
if (!this.saveState.settings.bgmMuted && !this.saveState.settings.muted) AudioManager.playBgm('camp');
SpotSaveAdapter.persistSpotSave(this.saveState);
AudioManager.play('ui_click');
return this.saveState.settings.bgmMuted;
}
toggleSfxSetting() {
if (!this.saveState.settings) this.saveState.settings = {};
this.saveState.settings.sfxMuted = !this.saveState.settings.sfxMuted;
if (!this.saveState.settings.sfxMuted && this.saveState.settings.muted) {
this.saveState.settings.muted = false;
}
this.syncAudioSettingsFromSave();
SpotSaveAdapter.persistSpotSave(this.saveState);
if (!this.saveState.settings.sfxMuted) AudioManager.play('ui_click');
return this.saveState.settings.sfxMuted;
}
toggleLoupe() {
this.loupeEnabled = !this.loupeEnabled;
if (!this.saveState.settings) this.saveState.settings = {};
this.saveState.settings.loupeEnabledDefault = this.loupeEnabled;
SpotSaveAdapter.persistSpotSave(this.saveState);
AudioManager.play('ui_click');
return this.loupeEnabled;
}
claimFavoriteGift(nowMs) {
const res = SpotSaveAdapter.claimFavoriteMiniGameGift(this.saveState);
if (!res.ok) {
this.showToast('收藏厚礼已领取过啦', nowMs);
return res;
}
AudioManager.play('hit_crit', { volumeScale: 0.8 });
PlatformAdapter.vibrateShort('light');
this.showToast('获赠铜钱 +180文 · 掌眼救援券 +1张！', nowMs, 2200);
return res;
}
startLevel(levelId, nowMs, mode) {
if (mode === 'challenge' || mode === 'story') this.playMode = mode;
if (!this.isLevelUnlocked(levelId)) {
this.showToast('请先通关前一处名窑解锁', nowMs);
PlatformAdapter.vibrateShort('light');
return { ok: false, reason: 'locked' };
}
const lv = this.getLevelById(levelId);
if (!lv) return { ok: false, reason: 'not_found' };
this.overlayModal = null;
this.currentLevel = lv;
this.runSeed = SpotHash.fnv1aUint32(`${lv.id}|${nowMs || Date.now()}`);
this.state = STATES.ROUND_READY;
this.readyTimerSec = 0;
this.remainingSec = ROUND_DURATION_SEC;
this.combo = 0;
this.maxCombo = 0;
this.wrongTaps = 0;
this.lastWrongTapAtMs = -9999;
this.baseScore = 0;
this.comboScore = 0;
this.foundMask = 0;
this.foundOrder = [];
this.hintsRemaining = 1;
this.extraHintUsed = false;
this.reviveUsed = false;
this.activeHintDiffId = -1;
this.warnedFinal10s = false;
this.activeCardDiff = null;
this.settlement = null;
this.activeSkyBeams = [];
this.floatingFeedbacks = [];
AudioManager.play('bow_draw', { volumeScale: 0.72 });
CollectionLoader.prepareLevelAssets(this.canvas, lv, () => {
const refreshed = this.getLevelById(lv.id);
if (refreshed) this.currentLevel = refreshed;
});
return { ok: true, levelId: lv.id };
}
returnToLevelSelect() {
AudioManager.play('ui_click');
this.overlayModal = null;
this.currentLevel = null;
this.activeCardDiff = null;
this.settlement = null;
this.activeSkyBeams = [];
this.floatingFeedbacks = [];
this.state = STATES.LEVEL_SELECT;
CollectionLoader.releaseActiveLevelTextures();
}
restartCurrentLevel(nowMs) {
if (!this.currentLevel) return { ok: false };
return this.startLevel(this.currentLevel.id, nowMs);
}
goToNextLevel(nowMs) {
if (!this.currentLevel) return { ok: false };
const list = this.getLevels();
const nextLv = list.find((x) => x.index === this.currentLevel.index + 1);
if (!nextLv) {
this.returnToLevelSelect();
this.showToast('六大名窑已尽数鉴毕！', nowMs, 2200);
return { ok: true, finishedAll: true };
}
return this.startLevel(nextLv.id, nowMs);
}
update(dtSec, nowMs) {
const rawDt = Math.max(0, Number(dtSec) || 0);
const dt = Math.min(0.25, rawDt);
const now = typeof nowMs === 'number' ? nowMs : Date.now();
for (let i = this.floatingFeedbacks.length - 1; i >= 0; i -= 1) {
const fb = this.floatingFeedbacks[i];
fb.age += dt;
if (fb.age >= fb.maxAge) this.floatingFeedbacks.splice(i, 1);
}
if (this.toastText && now >= this.toastExpireAtMs) this.toastText = '';
if (this.state === STATES.ROUND_READY) {
this.readyTimerSec += Math.min(1.2, rawDt);
if (this.readyTimerSec >= READY_UNFURL_SEC) {
const refreshed = this.currentLevel ? this.getLevelById(this.currentLevel.id) : null;
if (refreshed) this.currentLevel = refreshed;
this.state = STATES.PLAYING;
}
return;
}
if (this.state === STATES.PLAYING) {
if (this.playMode === 'challenge') {
this.remainingSec = Math.max(0, Math.round((this.remainingSec - dt) * 10000) / 10000);
}
if (this.playMode === 'challenge' && !this.warnedFinal10s && this.remainingSec > 0 && this.remainingSec <= 10.0) {
this.warnedFinal10s = true;
AudioManager.play('boss_roar', { volumeScale: 0.50, playbackRate: 0.92 });
}
if (this.playMode === 'challenge' && this.remainingSec <= 0) {
this.remainingSec = 0;
this.state = STATES.ROUND_TIMEOUT;
AudioManager.play('boss_roar', { volumeScale: 0.50, playbackRate: 0.85 });
PlatformAdapter.vibrateShort('heavy');
}
}
}
_activateNextUnfoundHint(nowMs) {
const diffs = (this.currentLevel && this.currentLevel.diffs) || [];
let target = null;
for (let i = 0; i < diffs.length; i += 1) {
if ((this.foundMask & (1 << diffs[i].diffId)) === 0) {
target = diffs[i];
break;
}
}
if (!target) return { ok: false, reason: 'all_found' };
this.activeHintDiffId = target.diffId;
AudioManager.play('porcelain_chime', { playbackRate: 1.12, volumeScale: 0.82 });
PlatformAdapter.vibrateShort('light');
this.showToast(`掌眼提示：留意【${target.type}】细节`, nowMs, 2000);
return { ok: true, diffId: target.diffId, hintsRemaining: this.hintsRemaining };
}
usePalmEyeHint(nowMs, allowAdAssist) {
if (this.state !== STATES.PLAYING || !this.currentLevel) return { ok: false, reason: 'invalid_state' };
if (this.activeHintDiffId >= 0 && (this.foundMask & (1 << this.activeHintDiffId)) === 0) {
this.showToast('金光已标出破绽方位，请点击鉴明', nowMs);
return { ok: false, reason: 'hint_already_active', diffId: this.activeHintDiffId };
}
if (this.hintsRemaining > 0) {
this.hintsRemaining -= 1;
return this._activateNextUnfoundHint(nowMs);
}
if (!allowAdAssist) {
this.showToast('本局免费掌眼提示已用尽', nowMs);
PlatformAdapter.vibrateShort('light');
return { ok: false, reason: 'no_hints_left' };
}
if (this.extraHintUsed) {
this.showToast('本局额外掌眼援助已用完', nowMs);
return { ok: false, reason: 'extra_hint_exhausted' };
}
let out = { ok: false, reason: 'pending_ad' };
AdManager.requestRewardedAssist({
saveState: this.saveState,
persistFn: SpotSaveAdapter.persistSpotSave,
nowMs,
onSuccess: (info) => {
this.extraHintUsed = true;
out = this._activateNextUnfoundHint(nowMs);
if (info && info.message) this.showToast(info.message, nowMs, 1800);
},
onFail: (err) => {
this.showToast((err && err.message) || '掌眼援助暂不可用', nowMs);
out = { ok: false, reason: (err && err.reason) || 'ad_failed' };
}
});
return out;
}
requestTimeoutRevive(nowMs) {
if (this.state !== STATES.ROUND_TIMEOUT || !this.currentLevel) return { ok: false, reason: 'not_timeout' };
if (this.reviveUsed) {
this.showToast('每局最多续香延寿 1 次', nowMs);
return { ok: false, reason: 'revive_already_used' };
}
let out = { ok: false, reason: 'pending_ad' };
AdManager.requestRewardedAssist({
saveState: this.saveState,
persistFn: SpotSaveAdapter.persistSpotSave,
nowMs,
onSuccess: () => {
this.reviveUsed = true;
this.remainingSec = REVIVE_BONUS_SEC;
this.warnedFinal10s = false;
this.state = STATES.PLAYING;
AudioManager.play('porcelain_chime', { playbackRate: 1.18 });
this.showToast('续香成功！已延寿 20 秒继续掌眼', nowMs, 2000);
out = { ok: true, remainingSec: this.remainingSec };
},
onFail: (err) => {
this.showToast((err && err.message) || '续香援助未完成', nowMs);
out = { ok: false, reason: (err && err.reason) || 'ad_failed' };
}
});
return out;
}
requestDoubleChestAppraisal(nowMs) {
if (this.state !== STATES.CHEST_REWARD || !this.settlement) return { ok: false, reason: 'not_chest_reward' };
if (this.settlement.doubleAppraised) {
this.showToast('本匣已完成双倍复鉴', nowMs);
return { ok: false, reason: 'already_double_appraised' };
}
let out = { ok: false, reason: 'pending_ad' };
AdManager.requestRewardedAssist({
saveState: this.saveState,
persistFn: SpotSaveAdapter.persistSpotSave,
nowMs,
onSuccess: () => {
const subSeed = deriveSubSeed(this.runSeed, 'double_appraisal');
const rng = SpotHash.createMulberry32(subSeed);
const extraRarity = pickWeightedRarity(CHEST_ODDS_TABLE.doubleAppraisal, rng);
const extraItem = rollItemByTier(extraRarity, this.currentLevel ? this.currentLevel.first3StarLootId : null, rng);
const bonusGold = this.settlement.goldGain;
this.settlement.doubleAppraised = true;
this.settlement.goldGain += bonusGold;
this.settlement.lootItems.push(extraItem);
this.saveState.gold = Math.min(99999999, (this.saveState.gold || 0) + bonusGold);
SpotSaveAdapter.addLootItemsToVault(this.saveState, [extraItem]);
SpotSaveAdapter.persistSpotSave(this.saveState);
if (LootEngine.isLegendaryRarity(extraItem.rarity)) {
this.settlement.hasLegendary = true;
this.activeSkyBeams.push({ x: 188, y: 340, label: extraItem.name, collected: false });
}
AudioManager.playLayeredSfx('chest_epic_open', { immediate: false });
this.showToast(`双倍复鉴成功！额外获【${extraItem.name}】与铜钱+${bonusGold}文`, nowMs, 2200);
out = { ok: true, extraItem, bonusGold };
},
onFail: (err) => {
this.showToast((err && err.message) || '复鉴未完成', nowMs);
out = { ok: false, reason: (err && err.reason) || 'ad_failed' };
}
});
return out;
}
handleBoardTap(side, u, v, nowMs) {
if (this.state !== STATES.PLAYING || !this.currentLevel) return { outcome: 'ignored' };
const now = typeof nowMs === 'number' ? nowMs : Date.now();
const normU = Math.max(0, Math.min(1, Number(u) || 0));
const normV = Math.max(0, Math.min(1, Number(v) || 0));
const diffs = this.currentLevel.diffs || [];
let bestHit = null;
let bestDist = 999;
for (let i = 0; i < diffs.length; i += 1) {
const d = diffs[i];
const dist = Math.hypot(normU - d.cx, (normV - d.cy) * 1.5);
const hitR = Math.max(d.r * 1.18, 0.066);
if (dist <= hitR && dist < bestDist) {
bestDist = dist;
bestHit = d;
}
}
if (bestHit) {
const bit = 1 << bestHit.diffId;
if ((this.foundMask & bit) !== 0) {
PlatformAdapter.vibrateShort('light');
this.showToast('此破绽已鉴明', now, 1100);
return { outcome: 'already_found', diffId: bestHit.diffId };
}
this.foundMask |= bit;
this.foundOrder.push(bestHit.diffId);
if (this.activeHintDiffId === bestHit.diffId) this.activeHintDiffId = -1;
this.combo += 1;
if (this.combo > this.maxCombo) this.maxCombo = this.combo;
const baseAdd = 200;
const comboAdd = (this.combo - 1) * 50;
this.baseScore += baseAdd;
this.comboScore += comboAdd;
const seqLabel = CIRCLED_NUMS[this.foundOrder.length - 1] || '⑤';
this.floatingFeedbacks.push({
side: 'both',
u: bestHit.cx,
v: bestHit.cy,
kind: 'hit',
label: `+${baseAdd + comboAdd}`,
seqLabel,
age: 0,
maxAge: 0.95
});
const rateIdx = Math.min(COMBO_RATES.length - 1, Math.max(0, this.combo - 1));
AudioManager.play('porcelain_chime', { playbackRate: COMBO_RATES[rateIdx] });
if (this.combo >= 3) AudioManager.play('hit_crit', { volumeScale: 0.72, playbackRate: 1.04 });
PlatformAdapter.vibrateShort('light');
const isNewCard = SpotSaveAdapter.recordCardDiscovered(this.saveState, this.currentLevel.id, bestHit.diffId);
this.activeCardDiff = Object.assign({}, bestHit, {
seqNum: this.foundOrder.length,
seqLabel,
isNewCard,
gainedScore: baseAdd + comboAdd
});
this.cardUnlockAtMs = now + CARD_MODAL_LOCK_MS;
this.state = STATES.CARD_MODAL;
AudioManager.play('bow_draw', { volumeScale: 0.55, playbackRate: 1.08 });
return { outcome: 'hit', diffId: bestHit.diffId, combo: this.combo, gainedScore: baseAdd + comboAdd, foundCount: this.foundOrder.length };
}
if (now - this.lastWrongTapAtMs < WRONG_TAP_COOLDOWN_MS) return { outcome: 'debounced' };
this.lastWrongTapAtMs = now;
this.wrongTaps += 1;
this.combo = 0;
if (this.playMode === 'challenge') {
this.remainingSec = Math.max(0, Math.round((this.remainingSec - WRONG_TAP_PENALTY_SEC) * 10000) / 10000);
}
this.floatingFeedbacks.push({
side: side === 'right' ? 'right' : 'left',
u: normU,
v: normV,
kind: 'wrong',
label: this.playMode === 'challenge' ? '-5秒' : '误点',
age: 0,
maxAge: 0.85
});
AudioManager.play('hit_meat', { playbackRate: 0.82, volumeScale: 0.90 });
PlatformAdapter.vibrateShort('heavy');
if (this.vfx && typeof this.vfx.addTrauma === 'function') this.vfx.addTrauma(0.26);
if (this.playMode === 'challenge' && this.remainingSec <= 0) {
this.remainingSec = 0;
this.state = STATES.ROUND_TIMEOUT;
AudioManager.play('boss_roar', { volumeScale: 0.50, playbackRate: 0.85 });
return { outcome: 'wrong_timeout', remainingSec: 0 };
}
if (this.playMode === 'challenge' && !this.warnedFinal10s && this.remainingSec <= 10.0) {
this.warnedFinal10s = true;
AudioManager.play('boss_roar', { volumeScale: 0.50, playbackRate: 0.92 });
}
return { outcome: 'wrong', remainingSec: this.remainingSec, wrongTaps: this.wrongTaps };
}
dismissCardModal(nowMs) {
if (this.state !== STATES.CARD_MODAL) return { ok: false, reason: 'not_in_modal' };
const now = typeof nowMs === 'number' ? nowMs : Date.now();
if (now < this.cardUnlockAtMs) return { ok: false, reason: 'locked_400ms' };
AudioManager.play('ui_click');
this.activeCardDiff = null;
if (this.foundOrder.length >= 5) return this._finalizeRoundClear(now);
this.state = STATES.PLAYING;
return { ok: true, nextState: STATES.PLAYING };
}
_finalizeRoundClear(nowMs) {
const lv = this.currentLevel;
const timeBonus = this.playMode === 'challenge' ? Math.floor((this.remainingSec + 1e-6) * 20) : 0;
const perfectBonus = this.wrongTaps === 0 ? 200 : 0;
const totalScore = this.baseScore + this.comboScore + timeBonus + perfectBonus;
let stars = 1;
let rankTitle = '初窥门径';
if (totalScore >= 2000) { stars = 3; rankTitle = '御窑大掌眼'; }
else if (totalScore >= 1500) { stars = 2; rankTitle = '慧眼识珍'; }
const lvRec = (this.saveState.levels && this.saveState.levels[lv.id]) || {};
const isFirst3Star = (stars === 3 && !lvRec.first3StarClaimed);
const lootRng = SpotHash.createMulberry32(deriveSubSeed(this.runSeed, 'chest_main'));
let goldGain = 120;
const lootItems = [];
if (stars === 1) {
goldGain = 120;
lootItems.push(rollItemByTier(pickWeightedRarity(CHEST_ODDS_TABLE.star1Slot1, lootRng), null, lootRng));
} else if (stars === 2) {
goldGain = 260;
lootItems.push(rollItemByTier('rare', null, lootRng));
lootItems.push(rollItemByTier(pickWeightedRarity(CHEST_ODDS_TABLE.star2Slot2, lootRng), null, lootRng));
} else {
goldGain = 420;
if (isFirst3Star) {
lootItems.push(rollItemByTier('legendary', lv.first3StarLootId, lootRng));
} else {
lootItems.push(rollItemByTier(pickWeightedRarity(CHEST_ODDS_TABLE.star3RepeatLead, lootRng), lv.first3StarLootId, lootRng));
}
lootItems.push(rollItemByTier('rare', null, lootRng));
lootItems.push(rollItemByTier(pickWeightedRarity(CHEST_ODDS_TABLE.star3Slot3, lootRng), null, lootRng));
}
const hasLegendary = lootItems.some((it) => LootEngine.isLegendaryRarity(it.rarity));
const allLevels = this.getLevels();
const nextLv = allLevels.find((x) => x.index === lv.index + 1) || null;
const saveRes = SpotSaveAdapter.recordRoundClear(this.saveState, {
levelId: lv.id,
nextLevelId: nextLv ? nextLv.id : '',
nextLevelIndex: nextLv ? nextLv.index : lv.index,
stars,
totalScore,
goldGain,
lootItems,
claimFirst3Star: isFirst3Star
});
let challengeRecord = null;
if (this.playMode === 'challenge') {
challengeRecord = ChallengeArchive.recordChallengeResult(this.challengeArchive, {
levelId: lv.id,
score: totalScore,
stars,
remainingSec: Math.round(this.remainingSec * 10) / 10
});
this.challengeArchive = ChallengeArchive.loadChallengeArchive();
}
this.settlement = {
levelId: lv.id,
kiln: lv.kiln,
mode: this.playMode,
stars,
rankTitle,
baseScore: this.baseScore,
comboScore: this.comboScore,
timeBonus,
perfectBonus,
totalScore,
remainingSec: Math.round(this.remainingSec * 10) / 10,
wrongTaps: this.wrongTaps,
maxCombo: this.maxCombo,
goldGain,
lootItems,
isFirst3Star,
hasLegendary,
chestOpened: false,
doubleAppraised: false,
enteredAtMs: typeof nowMs === 'number' ? nowMs : Date.now(),
isNewStarRecord: Boolean(saveRes && saveRes.isNewStarRecord),
isNewScoreRecord: Boolean(saveRes && saveRes.isNewScoreRecord),
isNewChallengeBest: Boolean(challengeRecord && challengeRecord.isNewBest),
isNewWeeklyBest: Boolean(challengeRecord && challengeRecord.isNewWeeklyBest),
hasNextLevel: Boolean(nextLv)
};
this.state = STATES.ROUND_CLEAR;
AudioManager.play('hit_crit', { volumeScale: 0.85, playbackRate: 1.08 });
return { ok: true, nextState: STATES.ROUND_CLEAR, settlement: this.settlement };
}
openTreasureChest(chestX, chestY) {
if (this.state !== STATES.ROUND_CLEAR || !this.settlement) return { ok: false };
this.settlement.chestOpened = true;
this.settlement.openedAtMs = Date.now();
this.state = STATES.CHEST_REWARD;
AudioManager.playLayeredSfx('chest_epic_open', { immediate: false });
PlatformAdapter.vibrateShort('medium');
this.activeSkyBeams = [];
if (this.settlement.hasLegendary) {
const legItem = this.settlement.lootItems.find((it) => LootEngine.isLegendaryRarity(it.rarity));
this.activeSkyBeams.push({
x: Number(chestX) || 188,
y: Number(chestY) || 320,
label: legItem ? legItem.name : '镇窑重器',
collected: false
});
}
return { ok: true, settlement: this.settlement };
}
getRunningScore() {
return this.baseScore + this.comboScore;
}
}
module.exports = {
STATES,
PLAY_MODES,
ROUND_DURATION_SEC,
REVIVE_BONUS_SEC,
READY_UNFURL_SEC,
WRONG_TAP_PENALTY_SEC,
WRONG_TAP_COOLDOWN_MS,
CARD_MODAL_LOCK_MS,
COMBO_RATES,
CIRCLED_NUMS,
CHEST_ODDS_TABLE,
SpotController
};
