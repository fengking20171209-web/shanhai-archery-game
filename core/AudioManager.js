const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');

const SFX_CONFIG = {
  bow_draw: { src: '/assets_main/sfx/bow_draw.wav', poolSize: 1, volume: 0.72 },
  arrow_shot: { src: '/assets_main/sfx/arrow_shot.wav', poolSize: 3, volume: 0.85 },
  hit_meat: { src: '/assets_main/sfx/hit_meat.wav', poolSize: 3, volume: 0.80 },
  hit_crit: { src: '/assets_main/sfx/hit_crit.wav', poolSize: 2, volume: 0.92 },
  boss_roar: { src: '/assets_main/sfx/boss_roar.wav', poolSize: 1, volume: 0.95 },
  sky_beam: { src: '/assets_main/sfx/sky_beam.wav', poolSize: 1, volume: 1.0 }
};

const AudioManager = {
  _initialized: false,
  _muted: false,
  _pools: {},
  _cursors: {},
  _bgmCtx: null,
  _bossDrumStemCtx: null,
  _currentSceneTrack: '',

  init(initialMuted) {
    this._muted = Boolean(initialMuted);
    if (this._initialized) return;
    this._initialized = true;

    if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') {
      return;
    }

    try {
      if (typeof wx.setInnerAudioOption === 'function') {
        wx.setInnerAudioOption({
          mixWithOther: true,
          obeyMuteSwitch: false
        });
      }
    } catch (err) {
      // Ignore option error on older runtimes
    }

    const keys = Object.keys(SFX_CONFIG);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const cfg = SFX_CONFIG[key];
      const list = [];
      for (let j = 0; j < cfg.poolSize; j += 1) {
        try {
          const ctx = wx.createInnerAudioContext({ useWebAudioImplement: true });
          ctx.src = cfg.src;
          ctx.volume = cfg.volume;
          list.push(ctx);
        } catch (err) {
          try {
            const fallbackCtx = wx.createInnerAudioContext();
            fallbackCtx.src = cfg.src;
            fallbackCtx.volume = cfg.volume;
            list.push(fallbackCtx);
          } catch (innerErr) {
            // Audio unavailable in headless environment
          }
        }
      }
      this._pools[key] = list;
      this._cursors[key] = 0;
    }
  },

  isMuted() {
    return this._muted;
  },

  setMuted(muted) {
    this._muted = Boolean(muted);
    if (this._muted) {
      this.stopAll();
    }
    return this._muted;
  },

  toggleMute() {
    return this.setMuted(!this._muted);
  },

  play(sfxId) {
    if (this._muted) return;
    if (!this._initialized) {
      this.init(false);
    }
    const list = this._pools[sfxId];
    if (!list || list.length === 0) return;

    const idx = this._cursors[sfxId] % list.length;
    this._cursors[sfxId] = (idx + 1) % list.length;
    const ctx = list[idx];
    if (!ctx) return;

    try {
      ctx.stop();
      if (typeof ctx.seek === 'function') {
        ctx.seek(0);
      }
      ctx.play();
    } catch (err) {
      // Ignore transient playback overlap error
    }
  },

  /**
   * 外部 36 首 CDN 零长笛配乐与首领战鼓 Stems 热接管入口
   * 默认 ENABLE_CLOUD_CDN = false 纯本地零网络开销；开启后自动按场景流式缓存接管
   */
  switchSceneMusic(sceneKey, cdnUrl) {
    this._currentSceneTrack = sceneKey;
    if (!ReleaseConfig.ENABLE_CLOUD_CDN || !cdnUrl || this._muted) {
      return;
    }
    if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') {
      return;
    }
    try {
      if (!this._bgmCtx) {
        this._bgmCtx = wx.createInnerAudioContext();
        this._bgmCtx.loop = true;
        this._bgmCtx.volume = 0.42;
      }
      this._bgmCtx.stop();
      this._bgmCtx.src = cdnUrl;
      this._bgmCtx.play();
    } catch (err) {
      // Keep gameplay uninterrupted
    }
  },

  setBossDrumStemActive(active, stemCdnUrl) {
    if (!ReleaseConfig.ENABLE_CLOUD_CDN || !stemCdnUrl || this._muted) {
      if (this._bossDrumStemCtx) {
        try {
          this._bossDrumStemCtx.stop();
        } catch (e) {
          // Ignore
        }
      }
      return;
    }
    if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') {
      return;
    }
    try {
      if (active) {
        if (!this._bossDrumStemCtx) {
          this._bossDrumStemCtx = wx.createInnerAudioContext();
          this._bossDrumStemCtx.loop = true;
          this._bossDrumStemCtx.volume = 0.55;
          this._bossDrumStemCtx.src = stemCdnUrl;
        }
        this._bossDrumStemCtx.play();
      } else if (this._bossDrumStemCtx) {
        this._bossDrumStemCtx.stop();
      }
    } catch (err) {
      // Ignore
    }
  },

  stopAll() {
    const keys = Object.keys(this._pools);
    for (let i = 0; i < keys.length; i += 1) {
      const list = this._pools[keys[i]] || [];
      for (let j = 0; j < list.length; j += 1) {
        try {
          list[j].stop();
        } catch (e) {
          // Ignore
        }
      }
    }
    if (this._bgmCtx) {
      try {
        this._bgmCtx.stop();
      } catch (e) {
        // Ignore
      }
    }
    if (this._bossDrumStemCtx) {
      try {
        this._bossDrumStemCtx.stop();
      } catch (e) {
        // Ignore
      }
    }
  }
};

module.exports = AudioManager;
