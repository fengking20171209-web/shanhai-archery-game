const PlatformAdapter = require('./PlatformAdapter');
const AssetLoader = require('./AssetLoader');
const AssetManifest = require('./AssetManifest');
const AudioManager = require('./AudioManager');
const LootEngine = require('./LootEngine');
const AdManager = require('./AdManager');
const GameClubBridge = require('./GameClubBridge');
const SpotSaveAdapter = require('./SpotSaveAdapter');
const ChallengeArchive = require('./ChallengeArchive');
const CollectionLoader = require('./CollectionLoader');
const { STATES, CIRCLED_NUMS, CHEST_ODDS_TABLE } = require('./SpotController');
const THEME = Object.freeze({
bgTop: '#0B1519',
bgMid: '#10232A',
bgBottom: '#091115',
paperBg: '#F4EFE6',
paperWarm: '#EAE0CE',
inkDark: '#1E1A16',
inkMuted: '#5C5245',
gold: '#D4AF37',
goldBright: '#F3D26B',
goldDim: 'rgba(212, 175, 55, 0.36)',
textLight: '#F4EFE6',
textSub: '#A7BFC6',
crimson: '#C83E32'
});
function drawRoundRectPath(ctx, x, y, w, h, r) {
const rad = Math.max(0, Math.min(r || 0, Math.min(w, h) * 0.5));
ctx.beginPath();
ctx.moveTo(x + rad, y);
ctx.lineTo(x + w - rad, y);
ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
ctx.lineTo(x + w, y + h - rad);
ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
ctx.lineTo(x + rad, y + h);
ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
ctx.lineTo(x, y + rad);
ctx.quadraticCurveTo(x, y, x + rad, y);
ctx.closePath();
}
function fillStrokeRoundRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
drawRoundRectPath(ctx, x, y, w, h, r);
if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
if (strokeStyle) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth || 1; ctx.stroke(); }
}
function wrapChineseLines(ctx, text, maxWidth) {
const s = String(text || '');
const lines = [];
let line = '';
for (let i = 0; i < s.length; i += 1) {
const ch = s[i];
const test = line + ch;
if (ctx.measureText(test).width > maxWidth && line.length > 0) {
lines.push(line);
line = ch;
} else {
line = test;
}
}
if (line) lines.push(line);
return lines;
}
class SpotRenderer {
constructor(options) {
const opts = options || {};
this.canvas = opts.canvas;
this.ctx = opts.ctx;
this.metrics = opts.metrics || PlatformAdapter.getSystemMetrics();
this.controller = opts.controller;
this.vfx = opts.vfx || null;
this.hitRegions = [];
this.boardLayout = null;
this.pointer = {
down: false,
inBoard: false,
side: 'left',
startX: 0,
startY: 0,
curX: 0,
curY: 0,
u: 0.5,
v: 0.5,
downAtMs: 0,
dragged: false,
holdLoupeActive: false
};
this.loupeFocus = { active: false, u: 0.5, v: 0.5 };
}
updateMetrics(metrics) {
if (metrics) this.metrics = metrics;
}
_clearHitRegions() {
this.hitRegions.length = 0;
}
_registerHit(id, x, y, w, h, payload) {
this.hitRegions.push({ id, x, y, w, h, payload: payload || null });
}
handleTouchStart(x, y, nowMs) {
const now = typeof nowMs === 'number' ? nowMs : Date.now();
this.pointer.down = true;
this.pointer.startX = x;
this.pointer.startY = y;
this.pointer.curX = x;
this.pointer.curY = y;
this.pointer.downAtMs = now;
this.pointer.dragged = false;
this.pointer.holdLoupeActive = false;
this.pointer.inBoard = false;
if (this.controller.state === STATES.PLAYING && !this.controller.overlayModal && this.boardLayout) {
const hitBoard = this._locateBoardUV(x, y);
if (hitBoard) {
this.pointer.inBoard = true;
this.pointer.side = hitBoard.side;
this.pointer.u = hitBoard.u;
this.pointer.v = hitBoard.v;
this.loupeFocus.u = hitBoard.u;
this.loupeFocus.v = hitBoard.v;
this.loupeFocus.active = Boolean(this.controller.loupeEnabled);
}
}
}
handleTouchMove(x, y) {
if (!this.pointer.down) return;
this.pointer.curX = x;
this.pointer.curY = y;
if (Math.hypot(x - this.pointer.startX, y - this.pointer.startY) > 9) {
this.pointer.dragged = true;
}
if (this.pointer.inBoard && this.boardLayout) {
const targetRect = this.pointer.side === 'right' ? this.boardLayout.rightRect : this.boardLayout.leftRect;
const u = Math.max(0.03, Math.min(0.97, (x - targetRect.x) / Math.max(1, targetRect.w)));
const v = Math.max(0.03, Math.min(0.97, (y - targetRect.y) / Math.max(1, targetRect.h)));
this.pointer.u = u;
this.pointer.v = v;
this.loupeFocus.u = u;
this.loupeFocus.v = v;
if (this.pointer.dragged || this.controller.loupeEnabled) {
this.pointer.holdLoupeActive = true;
this.loupeFocus.active = true;
}
}
}
handleTouchEnd(x, y, nowMs) {
const now = typeof nowMs === 'number' ? nowMs : Date.now();
const wasDown = this.pointer.down;
const wasDragged = this.pointer.dragged;
const wasHoldLoupe = this.pointer.holdLoupeActive;
const wasInBoard = this.pointer.inBoard;
const holdDuration = now - this.pointer.downAtMs;
this.pointer.down = false;
this.pointer.inBoard = false;
this.pointer.holdLoupeActive = false;
if (!this.controller.loupeEnabled) this.loupeFocus.active = false;
if (!wasDown) return;
if (wasInBoard && (wasDragged || wasHoldLoupe || holdDuration >= 280)) return;
for (let i = this.hitRegions.length - 1; i >= 0; i -= 1) {
const r = this.hitRegions[i];
if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
this._dispatchHitRegion(r, x, y, now);
return;
}
}
if (wasInBoard && this.controller.state === STATES.PLAYING && !this.controller.overlayModal) {
const hitBoard = this._locateBoardUV(x, y);
if (hitBoard) {
this.loupeFocus.u = hitBoard.u;
this.loupeFocus.v = hitBoard.v;
const res = this.controller.handleBoardTap(hitBoard.side, hitBoard.u, hitBoard.v, now);
if (res.outcome === 'hit' && this.vfx && this.boardLayout) {
this._spawnDualHitSparks(hitBoard.u, hitBoard.v);
}
}
}
}
_locateBoardUV(x, y) {
if (!this.boardLayout) return null;
const { leftRect, rightRect } = this.boardLayout;
if (x >= leftRect.x && x <= leftRect.x + leftRect.w && y >= leftRect.y && y <= leftRect.y + leftRect.h) {
return { side: 'left', u: (x - leftRect.x) / leftRect.w, v: (y - leftRect.y) / leftRect.h };
}
if (x >= rightRect.x && x <= rightRect.x + rightRect.w && y >= rightRect.y && y <= rightRect.y + rightRect.h) {
return { side: 'right', u: (x - rightRect.x) / rightRect.w, v: (y - rightRect.y) / rightRect.h };
}
return null;
}
_spawnDualHitSparks(u, v) {
if (!this.vfx || !this.boardLayout || typeof this.vfx.spawnSparkBurst !== 'function') return;
const { leftRect, rightRect } = this.boardLayout;
this.vfx.spawnSparkBurst(leftRect.x + u * leftRect.w, leftRect.y + v * leftRect.h, 12, 0);
this.vfx.spawnSparkBurst(rightRect.x + u * rightRect.w, rightRect.y + v * rightRect.h, 12, 0);
}
_dispatchHitRegion(region, x, y, nowMs) {
const c = this.controller;
switch (region.id) {
case 'MODAL_BLOCKER': break;
case 'CLOSE_OVERLAY': c.closeOverlayModal(); break;
case 'OPEN_ALBUM': c.openOverlayModal('ALBUM'); break;
case 'OPEN_VAULT': c.openOverlayModal('VAULT'); break;
case 'OPEN_ODDS': c.openOverlayModal('ODDS'); break;
case 'OPEN_SETTINGS': c.openOverlayModal('SETTINGS'); break;
case 'SET_PLAY_MODE': c.setPlayMode(region.payload && region.payload.mode, nowMs); break;
case 'OPEN_LEADERBOARD': c.openOverlayModal('LEADERBOARD'); break;
case 'TOGGLE_BGM_SETTING': c.toggleBgmSetting(); break;
case 'TOGGLE_SFX_SETTING': c.toggleSfxSetting(); break;
case 'CLAIM_FAV_GIFT': c.claimFavoriteGift(nowMs); break;
case 'ALBUM_PREV': AudioManager.play('ui_click'); c.albumPage = Math.max(0, c.albumPage - 1); break;
case 'ALBUM_NEXT': AudioManager.play('ui_click'); c.albumPage = Math.min(5, c.albumPage + 1); break;
case 'TOGGLE_MUTE': c.toggleMute(); break;
case 'SELECT_LEVEL': c.startLevel(region.payload.levelId, nowMs); break;
case 'NAV_BACK': c.returnToLevelSelect(); break;
case 'TOGGLE_LOUPE': c.toggleLoupe(); this.loupeFocus.active = c.loupeEnabled; break;
case 'USE_HINT': c.usePalmEyeHint(nowMs, false); break;
case 'USE_EXTRA_HINT': c.usePalmEyeHint(nowMs, true); break;
case 'REVIVE_TIMEOUT': c.requestTimeoutRevive(nowMs); break;
case 'DOUBLE_CHEST': c.requestDoubleChestAppraisal(nowMs); break;
case 'DISMISS_CARD': c.dismissCardModal(nowMs); break;
case 'OPEN_CHEST': c.openTreasureChest(region.x + region.w * 0.5, region.y + region.h * 0.55); break;
case 'COLLECT_BEAM':
LootEngine.tryCollectSkyBeamAt(c.activeSkyBeams, x, y);
AudioManager.play('quiver_pickup', { playbackRate: 1.15 });
break;
case 'RETRY_LEVEL': c.restartCurrentLevel(nowMs); break;
case 'NEXT_LEVEL': c.goToNextLevel(nowMs); break;
default: break;
}
}
render(dtSec, nowMs) {
const ctx = this.ctx;
if (!ctx) return;
const W = this.metrics.windowWidth || 375;
const H = this.metrics.windowHeight || 812;
const now = typeof nowMs === 'number' ? nowMs : Date.now();
const nowSec = now * 0.001;
const st = this.controller.state;
GameClubBridge.syncGameClubButton(this.metrics, st === STATES.LEVEL_SELECT && !this.controller.overlayModal);
if (this.pointer.down && this.pointer.inBoard && !this.pointer.holdLoupeActive && now - this.pointer.downAtMs >= 240) {
this.pointer.holdLoupeActive = true;
this.loupeFocus.active = true;
PlatformAdapter.vibrateShort('light');
}
this._clearHitRegions();
ctx.save();
const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
bgGrad.addColorStop(0, THEME.bgTop);
bgGrad.addColorStop(0.52, THEME.bgMid);
bgGrad.addColorStop(1, THEME.bgBottom);
ctx.fillStyle = bgGrad;
ctx.fillRect(0, 0, W, H);
this._renderSubtleInkBackdrop(ctx, W, H, nowSec);
const shakeX = (this.vfx && this.vfx.shakeX) ? this.vfx.shakeX : 0;
const shakeY = (this.vfx && this.vfx.shakeY) ? this.vfx.shakeY : 0;
ctx.save();
if (shakeX || shakeY) ctx.translate(shakeX, shakeY);
if (st === STATES.LEVEL_SELECT) this._renderLevelSelect(ctx, W, H, nowSec);
else this._renderRoundScreen(ctx, W, H, now, nowSec);
ctx.restore();
if (this.vfx && typeof this.vfx.updateAndRender === 'function') {
this.vfx.updateAndRender(ctx, dtSec, 0, false);
}
if (st === STATES.CARD_MODAL && this.controller.activeCardDiff) {
this._renderCardModal(ctx, W, H, now);
} else if (this.controller.overlayModal === 'ALBUM') {
this._renderAlbumModal(ctx, W, H);
} else if (this.controller.overlayModal === 'VAULT') {
this._renderVaultModal(ctx, W, H);
} else if (this.controller.overlayModal === 'ODDS') {
this._renderOddsModal(ctx, W, H);
} else if (this.controller.overlayModal === 'SETTINGS') {
this._renderSettingsModal(ctx, W, H);
} else if (this.controller.overlayModal === 'LEADERBOARD') {
this._renderLeaderboardModal(ctx, W, H);
}
if (this.controller.toastText) this._renderToast(ctx, W);
ctx.restore();
}
_renderSubtleInkBackdrop(ctx, W, H, nowSec) {
ctx.save();
ctx.strokeStyle = 'rgba(212, 175, 55, 0.08)';
ctx.lineWidth = 1;
for (let i = 0; i < 3; i += 1) {
const yBase = H * (0.22 + i * 0.28) + Math.sin(nowSec * 0.6 + i) * 6;
ctx.beginPath();
ctx.moveTo(0, yBase);
ctx.bezierCurveTo(W * 0.32, yBase - 18, W * 0.68, yBase + 18, W, yBase - 6);
ctx.stroke();
}
ctx.restore();
}
_getHeaderGeometry(W) {
const menu = this.metrics.menuRect || { top: 48, bottom: 80, left: W - 94, height: 32 };
const navCenterY = (menu.top + menu.bottom) * 0.5;
const rightSafeX = W - Math.max(96, this.metrics.capsuleRightReserve || 98);
const contentTop = Math.max(94, this.metrics.safeTop || (menu.bottom + 10));
return { navCenterY, rightSafeX, contentTop };
}
_renderTopNav(ctx, W, titleText, showBack) {
const { navCenterY, rightSafeX } = this._getHeaderGeometry(W);
const btnH = 30;
const btnY = Math.round(navCenterY - btnH * 0.5);
if (showBack) {
const backW = 56;
fillStrokeRoundRect(ctx, 12, btnY, backW, btnH, 15, 'rgba(12, 28, 34, 0.88)', THEME.goldDim, 1);
ctx.fillStyle = THEME.textLight;
ctx.font = 'bold 13px sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('‹ 选窑', 12 + backW * 0.5, navCenterY + 0.5);
this._registerHit('NAV_BACK', 8, btnY - 4, backW + 8, btnH + 8);
}
const muteSize = 30;
const muteX = rightSafeX - muteSize - 2;
fillStrokeRoundRect(ctx, muteX, btnY, muteSize, btnH, 15, 'rgba(12, 28, 34, 0.88)', THEME.goldDim, 1);
const muted = AudioManager.isMuted();
ctx.fillStyle = muted ? '#8A999E' : THEME.goldBright;
ctx.font = 'bold 12px sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(muted ? '静' : '音', muteX + muteSize * 0.5, navCenterY + 0.5);
this._registerHit('TOGGLE_MUTE', muteX - 2, btnY - 4, muteSize + 4, btnH + 8);
const cfgX = muteX - muteSize - 5;
fillStrokeRoundRect(ctx, cfgX, btnY, muteSize, btnH, 15, 'rgba(12, 28, 34, 0.88)', THEME.goldDim, 1);
ctx.fillStyle = THEME.textSub;
ctx.fillText('设', cfgX + muteSize * 0.5, navCenterY + 0.5);
this._registerHit('OPEN_SETTINGS', cfgX - 2, btnY - 4, muteSize + 4, btnH + 8);
const leftBound = showBack ? 72 : 14;
const availCenter = (leftBound + cfgX - 6) * 0.5;
ctx.fillStyle = THEME.textLight;
ctx.font = 'bold 15px serif';
ctx.fillText(titleText, availCenter, navCenterY + 0.5);
}
_renderLevelSelect(ctx, W, H, nowSec) {
this._renderTopNav(ctx, W, '鉴宝找茬 · 六大名窑', false);
const { contentTop } = this._getHeaderGeometry(W);
const summary = SpotSaveAdapter.getSummaryStats(this.controller.saveState);
const safeBottom = this.metrics.safeBottom || 0;
const bannerY = contentTop;
const bannerH = 64;
fillStrokeRoundRect(ctx, 14, bannerY, W - 28, bannerH, 10, 'rgba(16, 38, 46, 0.92)', THEME.gold, 1.2);
AssetManifest.drawGuofengSealBadge(ctx, 38, bannerY + bannerH * 0.5, 16, '掌眼', THEME.gold);
ctx.textAlign = 'left';
ctx.textBaseline = 'middle';
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 14px serif';
ctx.fillText(`名窑总星：★ ${summary.totalStars}/${summary.maxStars}  ·  救援券 ${summary.rescueVouchers}张`, 62, bannerY + 22);
ctx.fillStyle = THEME.textSub;
ctx.font = '12px sans-serif';
ctx.fillText(`铜钱 ${PlatformAdapter.formatChineseNumber(summary.gold)} 文  ·  知识卡 ${summary.collectedCardCount}/${summary.totalCards}`, 62, bannerY + 44);
const levels = this.controller.getLevels();
const modeY = bannerY + bannerH + 8;
const modeH = 30;
const modeBtnW = Math.floor((W - 38) * 0.5);
const isChallenge = this.controller.playMode === 'challenge';
fillStrokeRoundRect(ctx, 14, modeY, modeBtnW, modeH, 15, isChallenge ? 'rgba(15, 36, 44, 0.94)' : 'rgba(212, 175, 55, 0.28)', isChallenge ? THEME.goldDim : THEME.goldBright, isChallenge ? 1.0 : 1.6);
ctx.fillStyle = isChallenge ? THEME.textSub : THEME.goldBright;
ctx.font = 'bold 13px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('主线掌眼 · 不限时', 14 + modeBtnW * 0.5, modeY + modeH * 0.5 + 0.5);
this._registerHit('SET_PLAY_MODE', 14, modeY, modeBtnW, modeH, { mode: 'story' });
const modeX2 = 24 + modeBtnW;
fillStrokeRoundRect(ctx, modeX2, modeY, modeBtnW, modeH, 15, isChallenge ? 'rgba(212, 175, 55, 0.28)' : 'rgba(15, 36, 44, 0.94)', isChallenge ? THEME.goldBright : THEME.goldDim, isChallenge ? 1.6 : 1.0);
ctx.fillStyle = isChallenge ? THEME.goldBright : THEME.textSub;
ctx.fillText('限时挑战 · 60秒', modeX2 + modeBtnW * 0.5, modeY + modeH * 0.5 + 0.5);
this._registerHit('SET_PLAY_MODE', modeX2, modeY, modeBtnW, modeH, { mode: 'challenge' });
const gridTop = modeY + modeH + 10;
const bottomDockH = 104;
const gridAvailH = H - safeBottom - bottomDockH - gridTop - 16;
const gapX = 10;
const gapY = 10;
const cardW = Math.floor((W - 28 - gapX) * 0.5);
const cardH = Math.max(120, Math.min(168, Math.floor((gridAvailH - gapY * 2) / 3)));
for (let i = 0; i < levels.length; i += 1) {
const lv = levels[i];
const col = i % 2;
const row = Math.floor(i / 2);
const cx = 14 + col * (cardW + gapX);
const cy = gridTop + row * (cardH + gapY);
const unlocked = this.controller.isLevelUnlocked(lv.id);
const rec = (this.controller.saveState.levels && this.controller.saveState.levels[lv.id]) || {};
const stars = rec.bestStars || 0;
const cardCount = this._countBits(rec.cardMask || 0);
fillStrokeRoundRect(
ctx,
cx,
cy,
cardW,
cardH,
10,
unlocked ? 'rgba(15, 35, 42, 0.94)' : 'rgba(10, 20, 24, 0.82)',
unlocked ? (stars === 3 ? THEME.goldBright : 'rgba(212, 175, 55, 0.55)') : 'rgba(120, 145, 152, 0.25)',
stars === 3 ? 1.6 : 1.0
);
fillStrokeRoundRect(ctx, cx + 10, cy + 10, 26, 26, 13, unlocked ? 'rgba(156, 42, 32, 0.9)' : 'rgba(60, 72, 76, 0.7)', THEME.goldDim, 1);
ctx.fillStyle = '#FFF3DC';
ctx.font = 'bold 13px serif';
ctx.textAlign = 'center';
ctx.fillText(lv.numeral, cx + 23, cy + 23.5);
ctx.textAlign = 'left';
ctx.fillStyle = unlocked ? THEME.textLight : '#73888F';
ctx.font = 'bold 16px serif';
ctx.fillText(lv.kiln, cx + 44, cy + 22);
ctx.fillStyle = unlocked ? THEME.textSub : '#586B72';
ctx.font = '11px sans-serif';
ctx.fillText(lv.subtitle, cx + 12, cy + 50);
ctx.fillStyle = unlocked ? '#8FB2BA' : '#4E6066';
ctx.fillText(`瓷史卡 ${cardCount}/5`, cx + 12, cy + 70);
if (unlocked) {
let starStr = '';
for (let s = 1; s <= 3; s += 1) starStr += (s <= stars ? '★' : '☆');
ctx.fillStyle = stars > 0 ? THEME.goldBright : '#6E858C';
ctx.font = '15px sans-serif';
ctx.fillText(starStr, cx + 12, cy + cardH - 34);
const chBest = (this.controller.challengeArchive && this.controller.challengeArchive.best) ? this.controller.challengeArchive.best[lv.id] : null;
if (chBest && chBest.score > 0) {
ctx.fillStyle = '#8FB2BA';
ctx.font = '11px sans-serif';
ctx.textAlign = 'right';
ctx.fillText(`挑战最佳 ${chBest.score}分`, cx + cardW - 10, cy + cardH - 34);
ctx.textAlign = 'left';
}
const btnLabel = stars > 0 ? `最高 ${rec.bestScore}分` : '入斋掌眼 ›';
fillStrokeRoundRect(ctx, cx + 10, cy + cardH - 24, cardW - 20, 18, 9, stars > 0 ? 'rgba(212, 175, 55, 0.14)' : 'rgba(212, 175, 55, 0.24)', THEME.goldDim, 0.8);
ctx.fillStyle = THEME.goldBright;
ctx.font = '11px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(btnLabel, cx + cardW * 0.5, cy + cardH - 14.5);
} else {
ctx.fillStyle = '#687C82';
ctx.font = '12px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('🔒 通关前窑解锁', cx + cardW * 0.5, cy + cardH - 24);
}
if (unlocked && stars === 0 && i === summary.clearedLevels) {
const glowA = 0.25 + 0.2 * Math.sin(nowSec * 3.5);
fillStrokeRoundRect(ctx, cx - 1, cy - 1, cardW + 2, cardH + 2, 11, null, `rgba(243, 210, 107, ${glowA})`, 1.8);
}
this._registerHit('SELECT_LEVEL', cx, cy, cardW, cardH, { levelId: lv.id });
}
const dockY = H - safeBottom - bottomDockH - 6;
const dockBtnW = Math.floor((W - 38) * 0.5);
fillStrokeRoundRect(ctx, 14, dockY, dockBtnW, 44, 10, 'rgba(18, 42, 50, 0.95)', THEME.gold, 1.1);
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 14px serif';
ctx.textAlign = 'center';
ctx.fillText(`📜 瓷器志 (${summary.collectedCardCount}/30)`, 14 + dockBtnW * 0.5, dockY + 22);
this._registerHit('OPEN_ALBUM', 14, dockY, dockBtnW, 44);
const vaultX = 24 + dockBtnW;
fillStrokeRoundRect(ctx, vaultX, dockY, dockBtnW, 44, 10, 'rgba(18, 42, 50, 0.95)', THEME.gold, 1.1);
ctx.fillStyle = THEME.goldBright;
ctx.fillText(`🏺 藏宝阁 (${summary.vaultCount}件)`, vaultX + dockBtnW * 0.5, dockY + 22);
this._registerHit('OPEN_VAULT', vaultX, dockY, dockBtnW, 44);
const lbY = dockY + 50;
fillStrokeRoundRect(ctx, 14, lbY, W - 28, 44, 10, 'rgba(18, 42, 50, 0.95)', THEME.gold, 1.1);
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 14px serif';
ctx.textAlign = 'center';
ctx.fillText('🏆 限时挑战榜单 · 周榜 / 好友榜', W * 0.5, lbY + 22);
this._registerHit('OPEN_LEADERBOARD', 14, lbY, W - 28, 44);
}
_renderRoundScreen(ctx, W, H, nowMs, nowSec) {
const c = this.controller;
const lv = c.currentLevel;
if (!lv) return;
this._renderTopNav(ctx, W, `${lv.numeral} · ${lv.kiln}`, true);
const { contentTop } = this._getHeaderGeometry(W);
const safeBottom = this.metrics.safeBottom || 0;
if (c.state === STATES.ROUND_READY) {
this._renderRoundReadyScroll(ctx, W, H, lv);
return;
}
if (c.state === STATES.ROUND_CLEAR || c.state === STATES.CHEST_REWARD) {
this._renderSettlementAndChest(ctx, W, H, contentTop, safeBottom, nowSec);
return;
}
if (c.state === STATES.ROUND_TIMEOUT) {
this._renderTimeoutScreen(ctx, W, H);
return;
}
const hudY = contentTop;
const barX = 14;
const barW = W - 134;
const barH = 22;
if (c.playMode === 'story') {
fillStrokeRoundRect(ctx, barX, hudY + 4, barW, barH, 11, 'rgba(8, 18, 22, 0.9)', THEME.goldDim, 1);
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 12px sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('主线掌眼 · 不限时', barX + barW * 0.5, hudY + 15.5);
} else {
const secCeil = Math.ceil(c.remainingSec);
const ratio = Math.max(0, Math.min(1, c.remainingSec / 60.0));
const isUrgent = c.remainingSec <= 10.0;
const urgentPulse = isUrgent ? (0.72 + 0.28 * Math.sin(nowSec * 9.0)) : 1.0;
fillStrokeRoundRect(ctx, barX, hudY + 4, barW, barH, 11, 'rgba(8, 18, 22, 0.9)', isUrgent ? THEME.crimson : THEME.goldDim, isUrgent ? 1.5 : 1);
if (ratio > 0) {
const fillW = Math.max(12, Math.round(barW * ratio));
fillStrokeRoundRect(ctx, barX + 1, hudY + 5, fillW - 2, barH - 2, 10, isUrgent ? `rgba(216, 66, 52, ${urgentPulse})` : '#2F8F83', null, 0);
}
ctx.fillStyle = isUrgent ? '#FFE5DF' : THEME.textLight;
ctx.font = 'bold 12px sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(c.state === STATES.CARD_MODAL ? `⏸ ${secCeil}秒 (冻时)` : `剩余 ${secCeil} 秒`, barX + barW * 0.5, hudY + 15.5);
}
ctx.textAlign = 'right';
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 14px sans-serif';
ctx.fillText(`${c.getRunningScore()}分`, W - 14, hudY + 11);
ctx.fillStyle = c.combo >= 2 ? '#FF9F43' : THEME.textSub;
ctx.font = '11px sans-serif';
ctx.fillText(c.combo >= 2 ? `连鉴 ×${c.combo}` : '稳准掌眼', W - 14, hudY + 26);
const beadRowY = hudY + 36;
const beadStartX = W * 0.5 - 76;
for (let i = 0; i < 5; i += 1) {
const bx = beadStartX + i * 32;
const found = i < c.foundOrder.length;
ctx.beginPath();
ctx.arc(bx, beadRowY + 10, 10, 0, Math.PI * 2);
ctx.fillStyle = found ? THEME.gold : 'rgba(18, 38, 46, 0.9)';
ctx.fill();
ctx.strokeStyle = found ? '#FFF2C6' : THEME.goldDim;
ctx.lineWidth = 1.2;
ctx.stroke();
ctx.fillStyle = found ? '#1F1608' : '#739099';
ctx.font = 'bold 11px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(found ? CIRCLED_NUMS[i] : '○', bx, beadRowY + 10.5);
}
ctx.textAlign = 'left';
ctx.fillStyle = THEME.textSub;
ctx.font = '12px sans-serif';
ctx.fillText(`${c.foundOrder.length}/5`, beadStartX + 162, beadRowY + 10.5);
const boardTop = beadRowY + 28;
const footerReserve = 92 + safeBottom;
const maxBoardH = Math.max(210, H - boardTop - footerReserve);
let drawW = Math.floor((W - 22) * 0.5);
let drawH = Math.round(drawW * 1.5);
if (drawH > maxBoardH) {
drawH = maxBoardH;
drawW = Math.round(drawH / 1.5);
}
const startX = Math.round((W - (drawW * 2 + 6)) * 0.5);
const verticalCenterY = boardTop + Math.max(0, Math.floor((maxBoardH - drawH - 22) * 0.5));
const imgY = verticalCenterY + 20;
const leftRect = { x: startX, y: imgY, w: drawW, h: drawH };
const rightRect = { x: startX + drawW + 6, y: imgY, w: drawW, h: drawH };
this.boardLayout = { leftRect, rightRect };
ctx.font = '11px serif';
ctx.textAlign = 'center';
ctx.fillStyle = THEME.goldBright;
ctx.fillText('【正本真品】', leftRect.x + drawW * 0.5, verticalCenterY + 10);
ctx.fillStyle = '#E8A87C';
ctx.fillText('【仿品寻瑕】', rightRect.x + drawW * 0.5, verticalCenterY + 10);
const pair = CollectionLoader.resolveLevelPair(this.canvas, lv);
this._drawFramedPorcelainImage(ctx, pair.left, leftRect);
this._drawFramedPorcelainImage(ctx, pair.right, rightRect);
ctx.fillStyle = THEME.gold;
ctx.fillRect(leftRect.x + drawW + 1.5, imgY, 3, drawH);
this._renderBoardOverlays(ctx, lv, leftRect, rightRect, nowSec);
const ctrlY = H - safeBottom - 80;
const btnW = Math.floor((W - 38) * 0.5);
const btnH = 42;
fillStrokeRoundRect(ctx, 14, ctrlY, btnW, btnH, 10, c.loupeEnabled ? 'rgba(212, 175, 55, 0.28)' : 'rgba(15, 36, 44, 0.94)', c.loupeEnabled ? THEME.goldBright : THEME.goldDim, c.loupeEnabled ? 1.6 : 1.0);
ctx.fillStyle = c.loupeEnabled ? THEME.goldBright : THEME.textLight;
ctx.font = 'bold 13px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(c.loupeEnabled ? '🔍 放大镜已开 1.8×' : '🔍 按住/开启 1.8×', 14 + btnW * 0.5, ctrlY + btnH * 0.5);
this._registerHit('TOGGLE_LOUPE', 14, ctrlY, btnW, btnH);
const hintX = 24 + btnW;
const hasFreeHint = c.hintsRemaining > 0;
const canRescueHint = !hasFreeHint && !c.extraHintUsed;
const tag = AdManager.getButtonTag(c.saveState);
fillStrokeRoundRect(
ctx,
hintX,
ctrlY,
btnW,
btnH,
10,
hasFreeHint ? 'rgba(32, 68, 64, 0.94)' : (canRescueHint ? 'rgba(58, 46, 22, 0.94)' : 'rgba(16, 28, 32, 0.8)'),
(hasFreeHint || canRescueHint) ? THEME.gold : 'rgba(120, 140, 145, 0.3)',
1.1
);
ctx.fillStyle = (hasFreeHint || canRescueHint) ? THEME.goldBright : '#6E858C';
ctx.fillText(
hasFreeHint ? `💡 掌眼提示 (${c.hintsRemaining})` : (canRescueHint ? `💡 再请掌眼 (${tag})` : '💡 提示已用完'),
hintX + btnW * 0.5,
ctrlY + btnH * 0.5
);
this._registerHit(hasFreeHint ? 'USE_HINT' : 'USE_EXTRA_HINT', hintX, ctrlY, btnW, btnH);
ctx.fillStyle = THEME.textSub;
ctx.font = '11px sans-serif';
ctx.fillText(c.playMode === 'challenge' ? '点左右任一图破绽处均可命中 · 长按拖动细赏 · 误点扣 5 秒' : '点左右任一图破绽处均可命中 · 长按拖动细赏 · 主线不限时', W * 0.5, ctrlY + btnH + 18);
if (this.loupeFocus.active && c.state === STATES.PLAYING && pair.left && pair.right) {
this._renderDualSyncLoupe(ctx, pair.left, pair.right, leftRect, rightRect);
}
}
_drawFramedPorcelainImage(ctx, sprite, rect) {
fillStrokeRoundRect(ctx, rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2, 6, '#09161B', THEME.goldDim, 1.2);
if (sprite) {
ctx.save();
drawRoundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 5);
ctx.clip();
try { ctx.drawImage(sprite, rect.x, rect.y, rect.w, rect.h); } catch (e) {}
ctx.restore();
}
}
_renderBoardOverlays(ctx, lv, leftRect, rightRect, nowSec) {
const c = this.controller;
const diffs = lv.diffs || [];
if (c.activeHintDiffId >= 0) {
const hd = diffs.find((d) => d.diffId === c.activeHintDiffId);
if (hd && (c.foundMask & (1 << hd.diffId)) === 0) {
const radPx = Math.max(14, hd.r * leftRect.w * 1.25) * (1.0 + 0.16 * Math.sin(nowSec * 6.5));
const rects = [leftRect, rightRect];
for (let s = 0; s < 2; s += 1) {
ctx.save();
ctx.strokeStyle = 'rgba(255, 224, 115, 0.95)';
ctx.lineWidth = 2.2;
ctx.setLineDash([5, 3]);
ctx.beginPath();
ctx.arc(rects[s].x + hd.cx * rects[s].w, rects[s].y + hd.cy * rects[s].h, radPx, 0, Math.PI * 2);
ctx.stroke();
ctx.restore();
}
}
}
for (let idx = 0; idx < c.foundOrder.length; idx += 1) {
const d = diffs.find((x) => x.diffId === c.foundOrder[idx]);
if (!d) continue;
const radPx = Math.max(12, d.r * leftRect.w * 1.08);
const badge = CIRCLED_NUMS[idx] || '⑤';
const rects = [leftRect, rightRect];
for (let s = 0; s < 2; s += 1) {
const cx = rects[s].x + d.cx * rects[s].w;
const cy = rects[s].y + d.cy * rects[s].h;
ctx.save();
ctx.strokeStyle = THEME.goldBright;
ctx.lineWidth = 2.2;
ctx.beginPath();
ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
ctx.stroke();
ctx.fillStyle = 'rgba(154, 38, 28, 0.92)';
ctx.beginPath();
ctx.arc(cx + radPx * 0.72, cy - radPx * 0.72, 9, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = '#FFF4DC';
ctx.font = 'bold 10px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(badge, cx + radPx * 0.72, cy - radPx * 0.72 + 0.5);
ctx.restore();
}
}
for (let i = 0; i < c.floatingFeedbacks.length; i += 1) {
const fb = c.floatingFeedbacks[i];
const p = Math.min(1, fb.age / fb.maxAge);
const targets = fb.side === 'both' ? [leftRect, rightRect] : [fb.side === 'right' ? rightRect : leftRect];
for (let t = 0; t < targets.length; t += 1) {
const rect = targets[t];
const px = rect.x + fb.u * rect.w;
const py = rect.y + fb.v * rect.h;
ctx.save();
ctx.globalAlpha = 1 - p;
if (fb.kind === 'wrong') {
ctx.strokeStyle = '#FF5247';
ctx.lineWidth = 2.6;
ctx.beginPath();
ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8);
ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8);
ctx.stroke();
ctx.fillStyle = '#FF6B61';
} else {
ctx.fillStyle = THEME.goldBright;
}
ctx.font = 'bold 13px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(fb.label, px, py - 14 - p * 22);
ctx.restore();
}
}
}
_renderDualSyncLoupe(ctx, leftSprite, rightSprite, leftRect, rightRect) {
const zoom = 1.8;
const radius = 52;
const diam = radius * 2;
const u = this.loupeFocus.u;
const v = this.loupeFocus.v;
const focusScreenY = leftRect.y + v * leftRect.h;
const loupeCenterY = v < 0.38
? Math.min(leftRect.y + leftRect.h - radius - 6, focusScreenY + 96)
: Math.max(leftRect.y + radius + 6, focusScreenY - 96);
const specs = [
{ sprite: leftSprite, cx: leftRect.x + leftRect.w * 0.5, cy: loupeCenterY, tag: '正本 1.8×' },
{ sprite: rightSprite, cx: rightRect.x + rightRect.w * 0.5, cy: loupeCenterY, tag: '仿品 1.8×' }
];
for (let i = 0; i < specs.length; i += 1) {
const sp = specs[i];
const srcW = sp.sprite.naturalWidth || sp.sprite.width || 768;
const srcH = sp.sprite.naturalHeight || sp.sprite.height || 1152;
const cropW = (diam / leftRect.w) * srcW / zoom;
const cropH = (diam / leftRect.h) * srcH / zoom;
const sx = Math.max(0, Math.min(srcW - cropW, u * srcW - cropW * 0.5));
const sy = Math.max(0, Math.min(srcH - cropH, v * srcH - cropH * 0.5));
ctx.save();
ctx.beginPath();
ctx.arc(sp.cx, sp.cy, radius, 0, Math.PI * 2);
ctx.fillStyle = '#091418';
ctx.fill();
ctx.clip();
try { ctx.drawImage(sp.sprite, sx, sy, cropW, cropH, sp.cx - radius, sp.cy - radius, diam, diam); } catch (e) {}
ctx.strokeStyle = 'rgba(243, 210, 107, 0.42)';
ctx.lineWidth = 1;
ctx.beginPath();
ctx.moveTo(sp.cx - 10, sp.cy); ctx.lineTo(sp.cx + 10, sp.cy);
ctx.moveTo(sp.cx, sp.cy - 10); ctx.lineTo(sp.cx, sp.cy + 10);
ctx.stroke();
ctx.restore();
ctx.save();
ctx.strokeStyle = THEME.goldBright;
ctx.lineWidth = 2.4;
ctx.beginPath();
ctx.arc(sp.cx, sp.cy, radius, 0, Math.PI * 2);
ctx.stroke();
fillStrokeRoundRect(ctx, sp.cx - 32, sp.cy + radius - 14, 64, 16, 8, 'rgba(12, 24, 28, 0.92)', THEME.goldDim, 1);
ctx.fillStyle = THEME.goldBright;
ctx.font = '10px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(sp.tag, sp.cx, sp.cy + radius - 6);
ctx.restore();
}
}
_renderRoundReadyScroll(ctx, W, H, lv) {
const p = Math.min(1, this.controller.readyTimerSec / 0.8);
const ease = 1 - Math.pow(1 - p, 3);
const boxW = Math.round((W - 48) * (0.35 + 0.65 * ease));
const boxH = 166;
const bx = Math.round((W - boxW) * 0.5);
const by = Math.round(H * 0.40 - boxH * 0.5);
fillStrokeRoundRect(ctx, bx, by, boxW, boxH, 12, 'rgba(16, 38, 46, 0.95)', THEME.goldBright, 1.8);
if (ease > 0.45) {
ctx.save();
ctx.globalAlpha = (ease - 0.45) / 0.55;
ctx.textAlign = 'center';
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 22px serif';
ctx.fillText(`第${lv.numeral}窑 · ${lv.kiln}`, W * 0.5, by + 48);
ctx.fillStyle = THEME.textLight;
ctx.font = '14px serif';
ctx.fillText(lv.heroTitle, W * 0.5, by + 88);
ctx.fillStyle = THEME.textSub;
ctx.font = '12px sans-serif';
ctx.fillText(this.controller.playMode === 'challenge' ? '限时 60 秒 · 请找出 5 处古瓷破绽' : '主线不限时 · 请找出 5 处古瓷破绽', W * 0.5, by + 124);
ctx.restore();
}
}
_renderCardModal(ctx, W, H, nowMs) {
const card = this.controller.activeCardDiff;
if (!card) return;
ctx.fillStyle = 'rgba(4, 10, 13, 0.76)';
ctx.fillRect(0, 0, W, H);
this._registerHit('MODAL_BLOCKER', 0, 0, W, H);
const cardW = Math.round(W * 0.86);
const cardH = 312;
const cx = Math.round((W - cardW) * 0.5);
const cy = Math.round((H - cardH) * 0.5);
const panelSprite = AssetLoader.resolveSprite(this.canvas, 'ui_panel_9slice');
fillStrokeRoundRect(ctx, cx, cy, cardW, cardH, 14, THEME.paperBg, THEME.gold, 2.2);
if (panelSprite) {
ctx.save();
ctx.globalAlpha = 0.25;
try { ctx.drawImage(panelSprite, cx, cy, cardW, cardH); } catch (e) {}
ctx.restore();
}
fillStrokeRoundRect(ctx, cx + 7, cy + 7, cardW - 14, cardH - 14, 10, null, 'rgba(168, 132, 46, 0.55)', 1);
fillStrokeRoundRect(ctx, cx + cardW - 114, cy + 14, 98, 22, 11, 'rgba(26, 62, 58, 0.9)', null, 0);
ctx.fillStyle = '#E8F8F5';
ctx.font = '11px sans-serif';
ctx.textAlign = 'center';
ctx.fillText(this.controller.playMode === 'challenge' ? '⏸ 倒计时已冻结' : '主线掌眼 · 不限时', cx + cardW - 65, cy + 25);
AssetManifest.drawGuofengSealBadge(ctx, cx + 32, cy + 36, 17, card.type, THEME.goldBright);
ctx.textAlign = 'left';
ctx.fillStyle = THEME.crimson;
ctx.font = 'bold 17px serif';
ctx.fillText(`【${card.type}】${card.title}`, cx + 56, cy + 36);
fillStrokeRoundRect(ctx, cx + 18, cy + 64, cardW - 36, 44, 8, THEME.paperWarm, 'rgba(180, 145, 72, 0.45)', 1);
ctx.fillStyle = '#3B2E1E';
ctx.font = 'bold 12px sans-serif';
const cmpLines = wrapChineseLines(ctx, `破绽：${card.compare}`, cardW - 56);
for (let i = 0; i < Math.min(2, cmpLines.length); i += 1) {
ctx.fillText(cmpLines[i], cx + 28, cy + 78 + i * 16);
}
ctx.fillStyle = THEME.inkDark;
ctx.font = '14px serif';
const factLines = wrapChineseLines(ctx, card.fact, cardW - 40);
for (let i = 0; i < factLines.length; i += 1) {
ctx.fillText(factLines[i], cx + 20, cy + 130 + i * 22);
}
ctx.fillStyle = THEME.inkMuted;
ctx.font = '11px sans-serif';
ctx.fillText(`信源：${card.sourceRef}`, cx + 20, cy + cardH - 72);
const locked = nowMs < this.controller.cardUnlockAtMs;
const btnW = cardW - 56;
const bx = cx + 28;
const by = cy + cardH - 54;
fillStrokeRoundRect(ctx, bx, by, btnW, 42, 21, locked ? 'rgba(120, 112, 98, 0.55)' : '#15343D', THEME.gold, 1.5);
ctx.fillStyle = locked ? '#EAE4D8' : THEME.goldBright;
ctx.font = 'bold 15px serif';
ctx.textAlign = 'center';
ctx.fillText(this.controller.foundOrder.length >= 5 ? '五处尽明 · 开启秘匣 ›' : '收鉴继续', bx + btnW * 0.5, by + 21.5);
if (!locked) this._registerHit('DISMISS_CARD', cx, cy, cardW, cardH);
}
_renderSettlementAndChest(ctx, W, H, contentTop, safeBottom, nowSec) {
const s = this.controller.settlement;
if (!s) return;
const cardX = 16;
const cardW = W - 32;
const topY = contentTop + 4;
fillStrokeRoundRect(ctx, cardX, topY, cardW, 174, 12, 'rgba(14, 34, 41, 0.94)', THEME.gold, 1.4);
if (s.isNewChallengeBest) {
fillStrokeRoundRect(ctx, cardX + cardW - 88, topY + 8, 80, 20, 10, 'rgba(20, 80, 60, 0.95)', '#5AE0A8', 1);
ctx.fillStyle = '#5AE0A8';
ctx.font = 'bold 11px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('★ 挑战新纪录', cardX + cardW - 48, topY + 18.5);
}
ctx.textAlign = 'center';
let starRow = '';
for (let i = 1; i <= 3; i += 1) starRow += (i <= s.stars ? '★ ' : '☆ ');
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 25px sans-serif';
ctx.fillText(starRow.trim(), W * 0.5, topY + 26);
ctx.fillStyle = THEME.textLight;
ctx.font = 'bold 16px serif';
ctx.fillText(`${s.kiln}鉴毕 · ${s.rankTitle}（${s.totalScore}分）`, W * 0.5, topY + 54);
const rows = [
['基础鉴赏分（5处）', `+${s.baseScore}`],
[`连鉴加成（最高 ${s.maxCombo} 连）`, `+${s.comboScore}`],
[s.mode === 'challenge' ? `余时折算（余 ${Math.floor(s.remainingSec)} 秒）` : '主线不限时 · 无余时折算', `+${s.timeBonus}`],
[s.wrongTaps === 0 ? '火眼金睛奖（零误点）' : `误点记录（${s.wrongTaps} 次）`, `+${s.perfectBonus}`]
];
ctx.font = '12px sans-serif';
for (let r = 0; r < rows.length; r += 1) {
const ry = topY + 82 + r * 20;
ctx.textAlign = 'left';
ctx.fillStyle = THEME.textSub;
ctx.fillText(rows[r][0], cardX + 20, ry);
ctx.textAlign = 'right';
ctx.fillStyle = r === 3 && s.perfectBonus > 0 ? '#5AE0A8' : THEME.goldBright;
ctx.fillText(rows[r][1], cardX + cardW - 20, ry);
}
const chestZoneY = topY + 184;
const footerY = H - safeBottom - 56;
const chestZoneH = Math.max(180, footerY - chestZoneY - 10);
fillStrokeRoundRect(ctx, cardX, chestZoneY, cardW, chestZoneH, 12, 'rgba(11, 26, 32, 0.92)', THEME.goldDim, 1.1);
const oddsX = cardX + cardW - 76;
const oddsY = chestZoneY + 10;
fillStrokeRoundRect(ctx, oddsX, oddsY, 66, 22, 11, 'rgba(24, 52, 60, 0.92)', THEME.goldDim, 1);
ctx.fillStyle = THEME.textSub;
ctx.font = '11px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('? 秘匣概率', oddsX + 33, oddsY + 11.5);
this._registerHit('OPEN_ODDS', oddsX - 4, oddsY - 4, 74, 30);
if (!s.chestOpened) {
const cx = W * 0.5;
const cy = chestZoneY + chestZoneH * 0.50;
const bob = Math.sin(nowSec * 3.8) * 4;
fillStrokeRoundRect(ctx, cx - 64, cy - 42 + bob, 128, 84, 12, '#3B2314', THEME.goldBright, 2.2);
ctx.fillStyle = THEME.gold;
ctx.fillRect(cx - 64, cy - 6 + bob, 128, 10);
AssetManifest.drawGuofengSealBadge(ctx, cx, cy - 1 + bob, 16, '秘匣', THEME.goldBright);
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 14px serif';
ctx.fillText(`点击开启 · ${s.stars}星镇窑秘匣`, cx, cy + 64);
ctx.fillStyle = THEME.textSub;
ctx.font = '11px sans-serif';
ctx.fillText(`内含铜钱 ${s.goldGain} 文与 ${s.lootItems.length} 件古瓷雅器`, cx, cy + 84);
this._registerHit('OPEN_CHEST', cx - 90, cy - 58, 180, 150);
} else {
if (this.controller.activeSkyBeams.length > 0) {
LootEngine.renderSkyBeams(ctx, this.controller.activeSkyBeams, nowSec);
const b = this.controller.activeSkyBeams[0];
if (b && !b.collected) this._registerHit('COLLECT_BEAM', b.x - 60, b.y - 96, 120, 124);
}
ctx.textAlign = 'left';
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 13px serif';
ctx.fillText(`秘匣收获：铜钱 +${s.goldGain} 文`, cardX + 16, chestZoneY + 22);
const items = s.lootItems || [];
const dblReserve = s.doubleAppraised ? 0 : 40;
const rowStartY = chestZoneY + 40;
const itemH = Math.max(36, Math.min(48, Math.floor((chestZoneH - 48 - dblReserve) / Math.max(1, items.length)) - 4));
for (let i = 0; i < items.length; i += 1) {
const it = items[i];
const rMeta = LootEngine.getRarityMeta(it.rarity);
const iy = rowStartY + i * (itemH + 5);
fillStrokeRoundRect(ctx, cardX + 14, iy, cardW - 28, itemH, 8, 'rgba(18, 38, 46, 0.95)', rMeta.borderColor, 1.3);
ctx.fillStyle = rMeta.color;
ctx.font = 'bold 12px serif';
ctx.textAlign = 'left';
ctx.fillText(`【${rMeta.label}】${it.name}`, cardX + 22, iy + itemH * 0.38);
ctx.fillStyle = THEME.textSub;
ctx.font = '10px sans-serif';
const subDesc = (it.affixes && it.affixes[0] && it.affixes[0].text) || it.lore || '已收入本地藏宝阁';
ctx.fillText(subDesc.length > 23 ? `${subDesc.slice(0, 23)}…` : subDesc, cardX + 24, iy + itemH * 0.74);
}
if (!s.doubleAppraised) {
const tag = AdManager.getButtonTag(this.controller.saveState);
const dy = chestZoneY + chestZoneH - 38;
fillStrokeRoundRect(ctx, cardX + 28, dy, cardW - 56, 30, 15, 'rgba(138, 52, 24, 0.92)', THEME.goldBright, 1.2);
ctx.textAlign = 'center';
ctx.fillStyle = '#FFF3DC';
ctx.font = 'bold 12px sans-serif';
ctx.fillText(`✨ 双倍复鉴秘匣（额外获珍器+双倍铜钱 · ${tag}）`, W * 0.5, dy + 15.5);
this._registerHit('DOUBLE_CHEST', cardX + 24, dy - 2, cardW - 48, 34);
}
}
const btnW = Math.floor((W - 42) * 0.5);
fillStrokeRoundRect(ctx, 16, footerY, btnW, 42, 10, 'rgba(16, 38, 46, 0.95)', THEME.goldDim, 1.1);
ctx.fillStyle = THEME.textLight;
ctx.font = 'bold 14px serif';
ctx.textAlign = 'center';
ctx.fillText('重鉴本窑', 16 + btnW * 0.5, footerY + 21.5);
this._registerHit('RETRY_LEVEL', 16, footerY, btnW, 42);
const nextX = 26 + btnW;
fillStrokeRoundRect(ctx, nextX, footerY, btnW, 42, 10, '#1B4954', THEME.goldBright, 1.4);
ctx.fillStyle = THEME.goldBright;
ctx.fillText(s.hasNextLevel ? '下一名窑 ›' : '返回六窑卷', nextX + btnW * 0.5, footerY + 21.5);
this._registerHit('NEXT_LEVEL', nextX, footerY, btnW, 42);
}
_renderTimeoutScreen(ctx, W, H) {
const c = this.controller;
const lv = c.currentLevel;
const boxW = W - 40;
const boxH = c.reviveUsed ? 228 : 276;
const bx = 20;
const by = Math.round((H - boxH) * 0.46);
fillStrokeRoundRect(ctx, bx, by, boxW, boxH, 14, 'rgba(18, 30, 36, 0.96)', THEME.crimson, 1.6);
ctx.textAlign = 'center';
ctx.fillStyle = '#FF8A7A';
ctx.font = 'bold 20px serif';
ctx.fillText('香尽时满 · 尚有遗珠', W * 0.5, by + 40);
ctx.fillStyle = THEME.textLight;
ctx.font = '14px sans-serif';
ctx.fillText(`本局已鉴明 ${c.foundOrder.length} / 5 处${lv ? lv.kiln : ''}破绽`, W * 0.5, by + 80);
ctx.fillStyle = THEME.textSub;
ctx.font = '12px sans-serif';
ctx.fillText('善用「1.8× 同步放大镜」与「掌眼提示」可轻松破局', W * 0.5, by + 108);
if (!c.reviveUsed) {
const tag = AdManager.getButtonTag(c.saveState);
const revY = by + 136;
fillStrokeRoundRect(ctx, bx + 20, revY, boxW - 40, 44, 22, 'rgba(154, 48, 30, 0.95)', THEME.goldBright, 1.5);
ctx.fillStyle = '#FFF3DC';
ctx.font = 'bold 14px serif';
ctx.fillText(`🔥 续香延寿 +20秒继续掌眼 (${tag})`, W * 0.5, revY + 22.5);
this._registerHit('REVIVE_TIMEOUT', bx + 20, revY, boxW - 40, 44);
}
const btnW = Math.floor((boxW - 36) * 0.5);
const btnY = by + boxH - 60;
fillStrokeRoundRect(ctx, bx + 12, btnY, btnW, 42, 10, 'rgba(14, 34, 42, 0.95)', THEME.goldDim, 1);
ctx.fillStyle = THEME.textLight;
ctx.font = 'bold 14px serif';
ctx.fillText('返回选关', bx + 12 + btnW * 0.5, btnY + 21);
this._registerHit('NAV_BACK', bx + 12, btnY, btnW, 42);
const rx = bx + 24 + btnW;
fillStrokeRoundRect(ctx, rx, btnY, btnW, 42, 10, '#1D4D58', THEME.goldBright, 1.4);
ctx.fillStyle = THEME.goldBright;
ctx.fillText('再鉴本窑', rx + btnW * 0.5, btnY + 21);
this._registerHit('RETRY_LEVEL', rx, btnY, btnW, 42);
}
_getArchiveModals() {
const exp = AssetLoader.getSubpackageExport('pkg_porcelain');
return (exp && exp.SpotArchiveModals) ? exp.SpotArchiveModals : null;
}
_renderLoadingModalFallback(ctx, W, H, label) {
ctx.fillStyle = 'rgba(5, 12, 15, 0.82)';
ctx.fillRect(0, 0, W, H);
this._registerHit('CLOSE_OVERLAY', 0, 0, W, H);
fillStrokeRoundRect(ctx, 36, H * 0.42, W - 72, 110, 12, 'rgba(14, 34, 41, 0.96)', THEME.gold, 1.4);
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 15px serif';
ctx.textAlign = 'center';
ctx.fillText(`${label}展卷加载中…`, W * 0.5, H * 0.42 + 55);
}
_renderAlbumModal(ctx, W, H) {
const m = this._getArchiveModals();
if (m) m.renderAlbumModal(this, ctx, W, H, THEME);
else this._renderLoadingModalFallback(ctx, W, H, '瓷器志');
}
_renderVaultModal(ctx, W, H) {
const m = this._getArchiveModals();
if (m) m.renderVaultModal(this, ctx, W, H, THEME);
else this._renderLoadingModalFallback(ctx, W, H, '藏宝阁');
}
_renderOddsModal(ctx, W, H) {
const m = this._getArchiveModals();
if (m) m.renderOddsModal(this, ctx, W, H, THEME, CHEST_ODDS_TABLE);
else this._renderLoadingModalFallback(ctx, W, H, '概率公示');
}
_renderSettingsModal(ctx, W, H) {
const m = this._getArchiveModals();
if (m && typeof m.renderSettingsModal === 'function') m.renderSettingsModal(this, ctx, W, H, THEME);
else this._renderLoadingModalFallback(ctx, W, H, '斋房设置');
}
_renderLeaderboardModal(ctx, W, H) {
ctx.fillStyle = 'rgba(4, 10, 13, 0.76)';
ctx.fillRect(0, 0, W, H);
this._registerHit('MODAL_BLOCKER', 0, 0, W, H);
const arch = this.controller.challengeArchive;
const weekKey = ChallengeArchive.beijingWeekKey();
const weekly = ChallengeArchive.getWeeklyBoard(arch);
const friends = ChallengeArchive.getFriendBoard(arch);
const history = (arch && Array.isArray(arch.history)) ? arch.history.slice(0, 4) : [];
const weeklyRows = weekly.length === 0 ? 1 : Math.min(6, weekly.length);
const friendRows = friends.length === 0 ? 2 : Math.min(3, friends.length);
const historyRows = history.length === 0 ? 1 : history.length;
const panelH = 190 + 22 * (weeklyRows + friendRows + historyRows);
const panelW = W - 32;
const px = 16;
const py = Math.max(60, Math.round((H - panelH) * 0.5));
fillStrokeRoundRect(ctx, px, py, panelW, panelH, 14, 'rgba(14, 34, 41, 0.96)', THEME.gold, 1.6);
ctx.textAlign = 'center';
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 17px serif';
ctx.fillText('🏆 限时挑战榜单', W * 0.5, py + 30);
ctx.fillStyle = THEME.textSub;
ctx.font = '11px sans-serif';
ctx.fillText(`本周（自 ${weekKey} 起）· 异步榜 · 无需同时在线`, W * 0.5, py + 52);
let y = py + 78;
ctx.textAlign = 'left';
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 13px serif';
ctx.fillText('本周榜 · 各窑最佳', px + 16, y);
y += 8;
ctx.font = '12px sans-serif';
if (weekly.length === 0) {
ctx.fillStyle = THEME.textSub;
ctx.fillText('本周暂无挑战成绩，去打一局限时挑战吧', px + 16, y + 16);
y += 22;
} else {
for (let i = 0; i < Math.min(6, weekly.length); i += 1) {
const e = weekly[i];
const lv = this.controller.getLevelById(e.levelId);
const kiln = lv ? lv.kiln : e.levelId;
ctx.fillStyle = THEME.textLight;
ctx.fillText(`${i + 1}. ${kiln}`, px + 16, y + 16);
ctx.textAlign = 'right';
ctx.fillStyle = THEME.goldBright;
ctx.fillText(`${e.score}分 · ${'★'.repeat(e.stars)}${'☆'.repeat(Math.max(0, 3 - e.stars))} · 余${Math.floor(e.remainingSec)}秒`, px + panelW - 16, y + 16);
ctx.textAlign = 'left';
y += 22;
}
}
y += 12;
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 13px serif';
ctx.fillText('好友榜 · 异步排名', px + 16, y);
y += 8;
ctx.font = '12px sans-serif';
if (friends.length === 0) {
ctx.fillStyle = THEME.textSub;
ctx.fillText('好友榜暂无成绩 — 传成绩功能待服务端上线', px + 16, y + 16);
ctx.fillText('届时凭分享码导入好友成绩', px + 16, y + 38);
y += 44;
} else {
for (let i = 0; i < Math.min(3, friends.length); i += 1) {
const f = friends[i];
ctx.fillStyle = THEME.textLight;
ctx.fillText(`${i + 1}. ${f.name}`, px + 16, y + 16);
ctx.textAlign = 'right';
ctx.fillStyle = THEME.goldBright;
ctx.fillText(`${f.score}分`, px + panelW - 16, y + 16);
ctx.textAlign = 'left';
y += 22;
}
}
y += 12;
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 13px serif';
ctx.fillText('挑战战绩 · 最近 4 场', px + 16, y);
y += 8;
ctx.font = '12px sans-serif';
if (history.length === 0) {
ctx.fillStyle = THEME.textSub;
ctx.fillText('暂无挑战记录', px + 16, y + 16);
y += 22;
} else {
for (let i = 0; i < history.length; i += 1) {
const h = history[i];
const lv = this.controller.getLevelById(h.levelId);
const kiln = lv ? lv.kiln : h.levelId;
ctx.fillStyle = THEME.textLight;
ctx.fillText(`${kiln} ${h.score}分`, px + 16, y + 16);
ctx.textAlign = 'right';
ctx.fillStyle = THEME.textSub;
ctx.fillText(String(h.at || '').slice(0, 10), px + panelW - 16, y + 16);
ctx.textAlign = 'left';
y += 22;
}
}
const btnW = 120;
const btnX = Math.round((W - btnW) * 0.5);
const btnY = py + panelH - 42;
fillStrokeRoundRect(ctx, btnX, btnY, btnW, 32, 16, '#15343D', THEME.gold, 1.5);
ctx.fillStyle = THEME.goldBright;
ctx.font = 'bold 14px serif';
ctx.textAlign = 'center';
ctx.fillText('关闭', W * 0.5, btnY + 16.5);
this._registerHit('CLOSE_OVERLAY', btnX - 6, btnY - 4, btnW + 12, 40);
}
_renderToast(ctx, W) {
const msg = this.controller.toastText;
if (!msg) return;
ctx.save();
ctx.font = '12px sans-serif';
const tw = Math.min(W - 36, Math.max(140, ctx.measureText(msg).width + 32));
const tx = (W - tw) * 0.5;
const ty = Math.max(98, (this.metrics.safeTop || 88) + 8);
fillStrokeRoundRect(ctx, tx, ty, tw, 30, 15, 'rgba(10, 22, 26, 0.94)', THEME.gold, 1);
ctx.fillStyle = THEME.goldBright;
ctx.textAlign = 'center';
ctx.fillText(msg, W * 0.5, ty + 15.5);
ctx.restore();
}
_countBits(mask) {
let n = mask & 31;
let c = 0;
while (n > 0) { c += (n & 1); n >>= 1; }
return c;
}
}
module.exports = { THEME, SpotRenderer };
