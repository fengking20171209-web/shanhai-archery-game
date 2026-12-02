const PlatformAdapter = require('./core/PlatformAdapter');
const AssetLoader = require('./core/AssetLoader');
const AudioManager = require('./core/AudioManager');
const ShanhaiWeChatVfxKernel = require('./core/ShanhaiWeChatVfxKernel');
const SpotSaveAdapter = require('./core/SpotSaveAdapter');
const CollectionLoader = require('./core/CollectionLoader');
const { SpotController } = require('./core/SpotController');
const { SpotRenderer } = require('./core/SpotRenderer');
function bootstrapMiniGame() {
PlatformAdapter.enforceStatusBarStyle();
const root = PlatformAdapter.createGameRootCanvas();
if (!root || !root.canvas || !root.ctx) return null;
const { canvas, ctx, metrics } = root;
const saveState = SpotSaveAdapter.loadSpotSave();
AudioManager.init(Boolean(saveState.settings && saveState.settings.muted));
const vfx = ShanhaiWeChatVfxKernel.getShared({ width: metrics.windowWidth, height: metrics.windowHeight });
AssetLoader.prewarmMainAssets(canvas);
CollectionLoader.loadCollection('col_porc_01', canvas);
const controller = new SpotController({ canvas, vfx, saveState });
if (!saveState.settings || (!saveState.settings.muted && !saveState.settings.bgmMuted)) {
AudioManager.playBgm('camp');
}
const renderer = new SpotRenderer({ canvas, ctx, metrics, controller, vfx });
PlatformAdapter.bindWeChatLaunchComplianceHooks(() => {
const lv = controller.currentLevel;
const mode = controller.playMode;
return {
title: lv ? (mode === 'challenge' ? `我正在鉴赏【${lv.kiln}】，60秒能找出5处破绽吗？` : `我正在鉴赏【${lv.kiln}】，你能找出5处破绽吗？`) : '六十秒掌眼六大名窑，你能看出几处古瓷破绽？'
};
});
const frameCostRing = new Float32Array(120);
let framePtr = 0;
let frameFilled = 0;
const computeFrameP95Ms = () => {
if (frameFilled === 0) return 0;
const arr = Array.from(frameCostRing.subarray(0, frameFilled)).sort((a, b) => a - b);
return Math.round(arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))] * 100) / 100;
};
if (PlatformAdapter.hasWx()) {
let lastStartMs = 0;
let lastEndMs = 0;
const extractPt = (e) => {
const list = (e && e.touches && e.touches.length > 0)
? e.touches
: ((e && e.changedTouches && e.changedTouches.length > 0) ? e.changedTouches : null);
if (!list || !list[0]) return null;
const t = list[0];
return {
x: Number(typeof t.clientX === 'number' ? t.clientX : t.pageX) || 0,
y: Number(typeof t.clientY === 'number' ? t.clientY : t.pageY) || 0
};
};
if (typeof wx.onTouchStart === 'function') {
wx.onTouchStart((e) => {
const now = Date.now();
if (now - lastStartMs < 14) return;
lastStartMs = now;
const pt = extractPt(e);
if (pt) renderer.handleTouchStart(pt.x, pt.y, now);
});
}
if (typeof wx.onTouchMove === 'function') {
wx.onTouchMove((e) => {
const pt = extractPt(e);
if (pt) renderer.handleTouchMove(pt.x, pt.y);
});
}
if (typeof wx.onTouchEnd === 'function') {
wx.onTouchEnd((e) => {
const now = Date.now();
if (now - lastEndMs < 14) return;
lastEndMs = now;
const pt = extractPt(e);
if (pt) renderer.handleTouchEnd(pt.x, pt.y, now);
});
}
if (typeof wx.onTouchCancel === 'function') {
wx.onTouchCancel(() => {
renderer.pointer.down = false;
renderer.pointer.inBoard = false;
renderer.pointer.holdLoupeActive = false;
if (!controller.loupeEnabled) renderer.loupeFocus.active = false;
});
}
if (typeof wx.onHide === 'function') {
wx.onHide(() => SpotSaveAdapter.persistSpotSave(controller.saveState));
}
if (typeof wx.onShow === 'function') {
wx.onShow(() => {
const freshMetrics = PlatformAdapter.getSystemMetrics();
PlatformAdapter.setupCanvas2D(canvas, freshMetrics.windowWidth, freshMetrics.windowHeight, freshMetrics.dpr);
renderer.updateMetrics(freshMetrics);
vfx.resize(freshMetrics.windowWidth, freshMetrics.windowHeight);
if (!AudioManager.isMuted() && !(controller.saveState.settings && controller.saveState.settings.bgmMuted)) {
AudioManager.resumeBgm();
}
});
}
if (typeof wx.onAudioInterruptionEnd === 'function') {
wx.onAudioInterruptionEnd(() => {
if (!AudioManager.isMuted() && !(controller.saveState.settings && controller.saveState.settings.bgmMuted)) {
AudioManager.resumeBgm();
}
});
}
}
if (PlatformAdapter.getEnvVersion() !== 'release') {
const g = typeof globalThis !== 'undefined' ? globalThis : global;
g.__gameState = () => ({
state: controller.state,
overlayModal: controller.overlayModal,
levelId: controller.currentLevel ? controller.currentLevel.id : '',
remainingSec: controller.remainingSec,
foundCount: controller.foundOrder.length,
combo: controller.combo,
frameP95Ms: computeFrameP95Ms(),
audioInstances: AudioManager.getActiveInstanceCount()
});
g.__autoplay = (levelId) => {
const target = levelId || 'porc_01_qinghua';
const now = Date.now();
controller.startLevel(target, now);
controller.update(0.9, now + 900);
const lv = controller.currentLevel;
if (!lv || !lv.diffs) return false;
let t = now + 1000;
for (let i = 0; i < lv.diffs.length; i += 1) {
controller.handleBoardTap('left', lv.diffs[i].cx, lv.diffs[i].cy, t);
t += 450;
controller.dismissCardModal(t);
}
return controller.state;
};
}
let lastFrameMs = Date.now();
const frameStep = () => {
const t0 = Date.now();
const dtSec = Math.max(0.001, Math.min(0.1, (t0 - lastFrameMs) * 0.001));
lastFrameMs = t0;
controller.update(dtSec, t0);
AudioManager.tickMix(t0);
renderer.render(dtSec, t0);
const cost = Date.now() - t0;
frameCostRing[framePtr] = cost;
framePtr = (framePtr + 1) % 120;
if (frameFilled < 120) frameFilled += 1;
PlatformAdapter.requestFrame(canvas, frameStep);
};
PlatformAdapter.requestFrame(canvas, frameStep);
return { canvas, ctx, controller, renderer, saveState, computeFrameP95Ms };
}
const runtimeInstance = bootstrapMiniGame();
module.exports = { bootstrapMiniGame, runtimeInstance };
