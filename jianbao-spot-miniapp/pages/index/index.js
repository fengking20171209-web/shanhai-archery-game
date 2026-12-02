const PlatformAdapter = require('../../core/PlatformAdapter');
const SpotSaveAdapter = require('../../core/SpotSaveAdapter');
const AudioManager = require('../../core/AudioManager');
const ShanhaiWeChatVfxKernel = require('../../core/ShanhaiWeChatVfxKernel');
const { SpotController } = require('../../core/SpotController');
const { SpotRenderer } = require('../../core/SpotRenderer');

const pageSpec = {
  data: {
    title: '鉴宝找茬'
  },

  onReady() {
    if (typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function') return;
    wx.createSelectorQuery()
      .select('#spotCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const item = res && res[0];
        if (!item || !item.node) return;
        const metrics = PlatformAdapter.getSystemMetrics();
        const canvas = item.node;
        const ctx = PlatformAdapter.setupCanvas2D(canvas, metrics.windowWidth, metrics.windowHeight, metrics.dpr);
        const saveState = SpotSaveAdapter.loadSpotSave();
        AudioManager.init(Boolean(saveState.settings && saveState.settings.muted));
        AudioManager.playBgm('camp');
        const vfx = ShanhaiWeChatVfxKernel.getShared({ width: metrics.windowWidth, height: metrics.windowHeight });
        this._controller = new SpotController({ canvas, vfx, saveState });
        this._renderer = new SpotRenderer({ canvas, ctx, metrics, controller: this._controller, vfx });
        this._canvas = canvas;
        let lastMs = Date.now();
        const loop = () => {
          if (this._disposed) return;
          const now = Date.now();
          const dt = Math.max(0.001, Math.min(0.1, (now - lastMs) * 0.001));
          lastMs = now;
          this._controller.update(dt, now);
          this._renderer.render(dt, now);
          this._raf = PlatformAdapter.requestFrame(canvas, loop);
        };
        this._raf = PlatformAdapter.requestFrame(canvas, loop);
      });
  },

  onTouchStart(e) {
    if (!this._renderer || !e.touches || !e.touches[0]) return;
    this._renderer.handleTouchStart(e.touches[0].x, e.touches[0].y, Date.now());
  },

  onTouchMove(e) {
    if (!this._renderer || !e.touches || !e.touches[0]) return;
    this._renderer.handleTouchMove(e.touches[0].x, e.touches[0].y);
  },

  onTouchEnd(e) {
    if (!this._renderer || !e.changedTouches || !e.changedTouches[0]) return;
    this._renderer.handleTouchEnd(e.changedTouches[0].x, e.changedTouches[0].y, Date.now());
  },

  onUnload() {
    this._disposed = true;
    if (this._canvas && this._raf) {
      PlatformAdapter.cancelFrame(this._canvas, this._raf);
    }
    if (this._controller) {
      SpotSaveAdapter.persistSpotSave(this._controller.saveState);
    }
  }
};

if (typeof Page === 'function') {
  Page(pageSpec);
}

module.exports = pageSpec;
