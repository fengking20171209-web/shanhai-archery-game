const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');
const DataRegistry = require('./DataRegistry');

// 严格遵守微信小游戏 Android 10 路并发上限：2 (BGM A/B) + 1 (Stinger) + 7 (SFX Pool) = 10
const MAX_AUDIO_INSTANCES = 10;
const SFX_POOL_CAPACITY = 7;
const BGM_CROSSFADE_MS = 400;
const DUCK_HOLD_MS = 250;
const DUCK_RECOVERY_MS = 600;
const DUCK_RATIO_L1 = 0.60;
const DUCK_RATIO_L3 = 0.72;
const STINGER_MAX_DUCK_MS = 6000;

const BUS_VOLUMES = Object.freeze({
  L1: 0.95,
  L2: 0.85,
  L3: 0.62,
  L4_DEFAULT: 0.32
});

const DEFAULT_BGM_VOLUME = 0.28;
const DEFAULT_SFX_VOLUME = BUS_VOLUMES.L2;

// 7 路主包基础短音效源文件与 L1/L2 事件映射
const SFX_CONFIG = {
  // L1 核心打击音效（基准 0.95，触发 250ms 瞬态闪避 + 600ms 线性回升）
  hit_crit: { src: 'assets_main/sfx/hit_crit.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true },
  shield_break: { src: 'assets_main/sfx/hit_crit.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true },
  sky_beam: { src: 'assets_main/sfx/sky_beam.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true },
  clone_shatter: { src: 'assets_main/sfx/hit_crit.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true },

  // L2 常规战斗交互音效（基准 0.85，±6% 随机增益防机械感）
  bow_draw: { src: 'assets_main/sfx/bow_draw.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false },
  arrow_shot: { src: 'assets_main/sfx/arrow_shot.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false },
  hit_meat: { src: 'assets_main/sfx/hit_meat.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false },
  quiver_pickup: { src: 'assets_main/sfx/quiver_pickup.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false },
  smith_hammer: { src: 'assets_main/sfx/hit_meat.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false },
  ui_click: { src: 'assets_main/sfx/quiver_pickup.wav', bus: 'L2', volume: 0.72, duckBgm: false },
  boss_roar: { src: 'assets_main/sfx/boss_roar.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false }
};

// L3 仪式过场短曲（1 路独立非循环通道，基准 0.62，分包未就绪回退主包短音效）
const STINGER_CONFIG = {
  stinger_boss_drum: {
    id: 'stinger_boss_drum',
    src: 'subpackages/pkg_audio/stinger_boss_drum.mp3',
    fallbackSrc: 'assets_main/sfx/boss_roar.wav',
    subpackage: 'pkg_audio',
    volume: BUS_VOLUMES.L3
  },
  stinger_tower_clear: {
    id: 'stinger_tower_clear',
    src: 'subpackages/pkg_audio/stinger_tower_clear.mp3',
    fallbackSrc: 'assets_main/sfx/sky_beam.wav',
    subpackage: 'pkg_audio',
    volume: BUS_VOLUMES.L3
  },
  stinger_settlement: {
    id: 'stinger_settlement',
    src: 'subpackages/pkg_audio/stinger_settlement.mp3',
    fallbackSrc: 'assets_main/sfx/quiver_pickup.wav',
    subpackage: 'pkg_audio',
    volume: BUS_VOLUMES.L3
  }
};

// L4 八大场景动态配乐（2 路流式 A/B 双缓冲，分包未就绪平滑回退主包）
const BGM_CONFIG = {
  camp: { id: 'camp', src: 'assets_main/bgm/bgm_camp.mp3', fallbackSrc: 'assets_main/bgm/bgm_camp.mp3', subpackage: '', volume: 0.28 },
  act1: { id: 'act1', src: 'assets_main/bgm/bgm_act1.mp3', fallbackSrc: 'assets_main/bgm/bgm_act1.mp3', subpackage: '', volume: 0.32 },
  act2: { id: 'act2', src: 'subpackages/pkg_audio/bgm_act2.mp3', fallbackSrc: 'assets_main/bgm/bgm_act1.mp3', subpackage: 'pkg_audio', volume: 0.33 },
  act3: { id: 'act3', src: 'subpackages/pkg_audio/bgm_act3.mp3', fallbackSrc: 'assets_main/bgm/bgm_act1.mp3', subpackage: 'pkg_audio', volume: 0.34 },
  boss: { id: 'boss', src: 'subpackages/pkg_audio/bgm_boss.mp3', fallbackSrc: 'assets_main/bgm/bgm_act1.mp3', subpackage: 'pkg_audio', volume: 0.36 },
  tower_climb: { id: 'tower_climb', src: 'subpackages/pkg_audio/bgm_tower_climb.mp3', fallbackSrc: 'assets_main/bgm/bgm_act1.mp3', subpackage: 'pkg_audio', volume: 0.34 },
  tower_gauntlet: { id: 'tower_gauntlet', src: 'subpackages/pkg_audio/bgm_tower_gauntlet.mp3', fallbackSrc: 'assets_main/bgm/bgm_act1.mp3', subpackage: 'pkg_audio', volume: 0.36 },
  tower_baal: { id: 'tower_baal', src: 'subpackages/pkg_audio/bgm_tower_baal.mp3', fallbackSrc: 'assets_main/bgm/bgm_act1.mp3', subpackage: 'pkg_audio', volume: 0.38 }
};

const ACT_BGM_MAP = {
  camp: 'camp',
  teahouse: 'camp',
  roster: 'camp',
  hunt: 'act1',
  act1: 'act1',
  forest_mist: 'act1',
  act2: 'act2',
  snow_peak: 'act2',
  act3: 'act3',
  shennong_gorge: 'act3',
  act1_boss: 'boss',
  act2_boss: 'boss',
  act3_boss: 'boss',
  iron_bear_king: 'boss',
  sky_eagle_king: 'boss',
  flame_yeti_king: 'boss',
  boss: 'boss',
  taotie: 'boss',
  taotie_world_boss: 'boss',
  stage40: 'boss',
  tower_climb: 'tower_climb',
  tower_1_9: 'tower_climb',
  tower_gauntlet: 'tower_gauntlet',
  tower_floor10_phase1: 'tower_gauntlet',
  tower_baal: 'tower_baal',
  tower_floor10_phase2: 'tower_baal'
};

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function round3(v) {
  return Math.round((Number(v) || 0) * 1000) / 1000;
}

function resolveBgmTrackKey(sceneOrTrackKey) {
  const raw = String(sceneOrTrackKey || '').trim().toLowerCase();
  if (!raw) return 'camp';
  if (ACT_BGM_MAP[raw]) return ACT_BGM_MAP[raw];
  return BGM_CONFIG[raw] ? raw : 'camp';
}

function resolveVoiceHookKey(keyOrCharId) {
  if (!keyOrCharId) return '';
  const raw = String(keyOrCharId).trim().replace(/^\/+/, '');
  if (!raw) return '';
  if (raw.indexOf('/') !== -1 || raw.indexOf('.') !== -1) {
    return raw;
  }
  try {
    const charBundle = DataRegistry.getCharacters();
    const list = (charBundle && charBundle.characters) || [];
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].id === raw && list[i].voiceHookKey) {
        return String(list[i].voiceHookKey).trim().replace(/^\/+/, '');
      }
    }
  } catch (err) {
    // Fallback
  }
  return `voices/${raw}_3s.mp3`;
}

function buildVoiceCandidates(relKey) {
  if (!relKey) return [];
  if (relKey.indexOf('assets_main/') === 0 || relKey.indexOf('assets/') === 0) {
    return [relKey];
  }
  return [`assets_main/${relKey}`, `assets/${relKey}`, relKey];
}

function createAudioInstance(opts) {
  if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') {
    return null;
  }
  try {
    return wx.createInnerAudioContext(opts || {});
  } catch (err) {
    try {
      return wx.createInnerAudioContext();
    } catch (innerErr) {
      return null;
    }
  }
}

function safeDestroyInstance(ctx) {
  if (!ctx) return;
  try {
    if (typeof ctx.stop === 'function') ctx.stop();
  } catch (e) {
    // Ignore
  }
  try {
    if (typeof ctx.destroy === 'function') ctx.destroy();
  } catch (e) {
    // Ignore
  }
}

const AudioManager = {
  MAX_AUDIO_INSTANCES,
  SFX_POOL_CAPACITY,
  BGM_CROSSFADE_MS,
  DUCK_HOLD_MS,
  DUCK_RECOVERY_MS,
  DUCK_RATIO_L1,
  DUCK_RATIO_L3,
  BUS_VOLUMES,
  DEFAULT_BGM_VOLUME,
  DEFAULT_SFX_VOLUME,
  BGM_CONFIG,
  SFX_CONFIG,
  STINGER_CONFIG,
  ACT_BGM_MAP,

  _initialized: false,
  _lifecycleBound: false,
  _muted: false,
  _subpackagesReady: { pkg_audio: false },

  // 7 路环形短音效池（L1 + L2 共享）
  _sfxPool: [],
  _sfxCursor: 0,

  // 1 路常驻非循环过场短曲/配音复用通道（L3）
  _stingerCtx: null,
  _stingerPlaying: false,
  _stingerDucking: false,
  _stingerKey: '',

  // 2 路流式 BGM A/B 双缓冲通道（L4）
  _bgmSlots: [
    { ctx: null, key: '', src: '', baseVolume: 0.28, gain: 0, active: false },
    { ctx: null, key: '', src: '', baseVolume: 0.28, gain: 0, active: false }
  ],
  _activeBgmSlotIndex: 0,
  _bgmVolume: DEFAULT_BGM_VOLUME,
  _bgmTargetBaseVolume: DEFAULT_BGM_VOLUME,
  _sfxVolume: DEFAULT_SFX_VOLUME,
  _currentSceneTrack: '',
  _currentBgmKey: '',
  _currentBgmSrc: '',
  _activeBgmSrc: '',
  _bgmStopped: true,

  // 交叉淡入淡出 & 瞬态闪避状态机
  _mixTimer: null,
  _crossfadeState: null,
  _duckState: {
    active: false,
    phase: 'idle', // idle | hold | recover
    startedAtMs: 0,
    holdMs: DUCK_HOLD_MS,
    recoverMs: DUCK_RECOVERY_MS,
    minFactor: DUCK_RATIO_L1,
    factor: 1.0,
    triggerCount: 0,
    lastTriggerId: '',
    lastMinVolume: DEFAULT_BGM_VOLUME
  },

  // 调试与并发遥测
  _peakActiveInstances: 0,
  _lastSfxId: '',
  _lastSfxAt: 0,
  _sfxTriggerCount: 0,
  _sfxHistory: [],
  _activeVoiceKey: '',
  _voicePlaySeq: 0,
  _voiceAvailabilityCache: {},

  init(initialMuted) {
    this._muted = Boolean(initialMuted);
    if (!this._initialized) {
      this._initialized = true;
      this._initPlatformOptions();
      this._ensureSfxPool();
      this._bindLifecycleHooks();
    }
    this._recordInstancePeak();
  },

  _initPlatformOptions() {
    if (!PlatformAdapter.hasWx()) return;
    try {
      if (typeof wx.setInnerAudioOption === 'function') {
        wx.setInnerAudioOption({
          mixWithOther: true,
          obeyMuteSwitch: false
        });
      }
    } catch (err) {
      // Ignore
    }
  },

  _bindLifecycleHooks() {
    if (this._lifecycleBound || !PlatformAdapter.hasWx()) return;
    this._lifecycleBound = true;
    const restore = () => {
      if (!this._muted && this._currentBgmKey && !this._bgmStopped) {
        this._resumeActiveBgmSlot();
        if (this._crossfadeState || this._duckState.active || this._stingerDucking) {
          this._ensureMixLoop();
        }
      }
    };
    try {
      if (typeof wx.onShow === 'function') {
        wx.onShow(restore);
      }
    } catch (err) {
      // Ignore
    }
    try {
      if (typeof wx.onHide === 'function') {
        wx.onHide(() => {
          this._stingerPlaying = false;
          this._stingerDucking = false;
          this._stingerStartedAtMs = 0;
          if (this._mixTimer) {
            clearInterval(this._mixTimer);
            this._mixTimer = null;
          }
        });
      }
    } catch (err) {
      // Ignore
    }
    try {
      if (typeof wx.onAudioInterruptionBegin === 'function') {
        wx.onAudioInterruptionBegin(() => {
          this._stingerPlaying = false;
          this._stingerDucking = false;
          this._stingerStartedAtMs = 0;
          if (this._mixTimer) {
            clearInterval(this._mixTimer);
            this._mixTimer = null;
          }
        });
      }
    } catch (err) {
      // Ignore
    }
    try {
      if (typeof wx.onAudioInterruptionEnd === 'function') {
        wx.onAudioInterruptionEnd(restore);
      }
    } catch (err) {
      // Ignore
    }
  },

  _ensureSfxPool() {
    if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') {
      return;
    }
    while (this._sfxPool.length < SFX_POOL_CAPACITY) {
      const ctx = createAudioInstance({ useWebAudioImplement: true });
      if (!ctx) break;
      this._sfxPool.push({
        ctx,
        lastSrc: '',
        lastUsedAt: 0
      });
    }
    // 淘汰多余实例保证池严格 <= 7
    while (this._sfxPool.length > SFX_POOL_CAPACITY) {
      const evicted = this._sfxPool.pop();
      safeDestroyInstance(evicted && evicted.ctx);
    }
    this._recordInstancePeak();
  },

  getActiveInstanceCount() {
    let count = 0;
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      if (this._bgmSlots[i] && this._bgmSlots[i].ctx) count += 1;
    }
    if (this._stingerCtx) count += 1;
    for (let i = 0; i < this._sfxPool.length; i += 1) {
      if (this._sfxPool[i] && this._sfxPool[i].ctx) count += 1;
    }
    return count;
  },

  _recordInstancePeak() {
    const cur = this.getActiveInstanceCount();
    if (cur > this._peakActiveInstances) {
      this._peakActiveInstances = cur;
    }
    return cur;
  },

  setSubpackageReady(pkgName, ready) {
    if (!pkgName) return;
    this._subpackagesReady[String(pkgName)] = Boolean(ready);
  },

  isSubpackageReady(pkgName) {
    if (!pkgName) return true;
    return Boolean(this._subpackagesReady[String(pkgName)]);
  },

  _resolveEffectiveBgmSrc(cfg, cdnUrl) {
    if (ReleaseConfig.ENABLE_CLOUD_CDN && cdnUrl) {
      return cdnUrl;
    }
    if (cfg.subpackage && !this.isSubpackageReady(cfg.subpackage)) {
      return cfg.fallbackSrc || BGM_CONFIG.act1.src;
    }
    return cfg.src;
  },

  isMuted() {
    return this._muted;
  },

  setMuted(muted) {
    this._muted = Boolean(muted);
    if (this._muted) {
      this._duckState.active = false;
      this._duckState.phase = 'idle';
      this._duckState.factor = 1.0;
      this.stopBgm();
      this.stopStinger();
      for (let i = 0; i < this._sfxPool.length; i += 1) {
        try {
          if (this._sfxPool[i].ctx) this._sfxPool[i].ctx.stop();
        } catch (e) {
          // Ignore
        }
      }
      if (this._mixTimer) {
        clearInterval(this._mixTimer);
        this._mixTimer = null;
      }
      return;
    }
    if (this._currentBgmKey) {
      this.playBgm(this._currentBgmKey, null, true);
    }
  },

  toggleMute() {
    this.setMuted(!this._muted);
    return this._muted;
  },

  _ensureMixLoop() {
    if (this._mixTimer || this._bgmStopped || this._muted) return;
    const activeSlot = this._bgmSlots[this._activeBgmSlotIndex];
    if (!activeSlot || !activeSlot.ctx) return;
    this._mixTimer = setInterval(() => {
      this._stepAudioMix(Date.now());
    }, 30);
  },

  _stopMixLoopIfIdle() {
    if (!this._crossfadeState && !this._duckState.active && !this._stingerDucking) {
      if (this._mixTimer) {
        clearInterval(this._mixTimer);
        this._mixTimer = null;
      }
    }
  },

  _applySlotEffectiveVolumes(explicitNowMs) {
    const now = typeof explicitNowMs === 'number' ? explicitNowMs : Date.now();
    const duckFactor = this._computeCurrentDuckFactor(now);
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      const slot = this._bgmSlots[i];
      if (!slot || !slot.ctx) continue;
      const targetVol = round3(clamp01(slot.baseVolume * slot.gain * duckFactor));
      try {
        slot.ctx.volume = targetVol;
      } catch (e) {
        // Ignore
      }
    }
    const activeSlot = this._bgmSlots[this._activeBgmSlotIndex];
    if (activeSlot && activeSlot.active) {
      this._bgmVolume = round3(clamp01(activeSlot.baseVolume * activeSlot.gain * duckFactor));
    } else {
      this._bgmVolume = round3(clamp01(this._bgmTargetBaseVolume * duckFactor));
    }
  },

  _computeCurrentDuckFactor(nowMs) {
    let factor = 1.0;
    const ds = this._duckState;
    if (ds.active) {
      const elapsed = Math.max(0, nowMs - ds.startedAtMs);
      if (elapsed <= ds.holdMs) {
        ds.phase = 'hold';
        factor = ds.minFactor;
      } else if (elapsed < ds.holdMs + ds.recoverMs) {
        ds.phase = 'recover';
        const p = (elapsed - ds.holdMs) / Math.max(1, ds.recoverMs);
        factor = ds.minFactor + (1.0 - ds.minFactor) * p;
      } else {
        ds.active = false;
        ds.phase = 'idle';
        factor = 1.0;
      }
      ds.factor = round3(factor);
    }
    if (this._stingerDucking) {
      if (this._stingerStartedAtMs && (nowMs - this._stingerStartedAtMs) >= STINGER_MAX_DUCK_MS) {
        this._stingerPlaying = false;
        this._stingerDucking = false;
        this._stingerStartedAtMs = 0;
      } else {
        factor = Math.min(factor, DUCK_RATIO_L3);
      }
    }
    return factor;
  },

  _stepAudioMix(nowMs) {
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    if (this._crossfadeState) {
      const cf = this._crossfadeState;
      const progress = clamp01((now - cf.startedAtMs) / Math.max(1, cf.durationMs));
      const inSlot = this._bgmSlots[cf.inIdx];
      const outSlot = this._bgmSlots[cf.outIdx];
      const inStart = typeof cf.inStartGain === 'number' && !Number.isNaN(cf.inStartGain) ? clamp01(cf.inStartGain) : 0;
      const outStart = typeof cf.outStartGain === 'number' && !Number.isNaN(cf.outStartGain) ? clamp01(cf.outStartGain) : 1.0;
      if (inSlot) inSlot.gain = inStart + (1.0 - inStart) * progress;
      if (outSlot) outSlot.gain = outStart * (1.0 - progress);

      if (progress >= 1.0) {
        if (outSlot) {
          outSlot.active = false;
          outSlot.gain = 0;
          if (outSlot.ctx) {
            try { outSlot.ctx.stop(); } catch (e) {}
          }
        }
        if (inSlot) {
          inSlot.gain = 1.0;
          inSlot.active = true;
        }
        this._crossfadeState = null;
      }
    }

    this._applySlotEffectiveVolumes(now);
    this._stopMixLoopIfIdle();
  },

  /**
   * L1 核心打击音效触发瞬态闪避：250ms 乘 0.60 压低 + 600ms 线性回升
   */
  triggerTransientDuck(sourceId) {
    const now = Date.now();
    this._duckState.active = true;
    this._duckState.phase = 'hold';
    this._duckState.startedAtMs = now;
    this._duckState.holdMs = DUCK_HOLD_MS;
    this._duckState.recoverMs = DUCK_RECOVERY_MS;
    this._duckState.minFactor = DUCK_RATIO_L1;
    this._duckState.factor = DUCK_RATIO_L1;
    this._duckState.triggerCount += 1;
    this._duckState.lastTriggerId = String(sourceId || 'hit_crit');
    this._duckState.lastMinVolume = round3(this._bgmTargetBaseVolume * DUCK_RATIO_L1);
    this._applySlotEffectiveVolumes();
    this._ensureMixLoop();
  },

  /**
   * 播放 L1/L2 短音效（严格共享 7 路环形复用池）
   */
  play(sfxId) {
    const id = String(sfxId || '').trim();
    const cfg = SFX_CONFIG[id] || SFX_CONFIG.ui_click;
    this._lastSfxId = id || 'ui_click';
    this._lastSfxAt = Date.now();
    this._sfxTriggerCount += 1;
    this._sfxHistory.push({
      id: this._lastSfxId,
      bus: cfg.bus,
      at: this._lastSfxAt
    });
    if (this._sfxHistory.length > 16) {
      this._sfxHistory.shift();
    }

    if (cfg.duckBgm && !this._muted) {
      this.triggerTransientDuck(this._lastSfxId);
    }

    if (this._muted) return false;
    if (!this._initialized) {
      this.init(false);
    }
    this._ensureSfxPool();
    if (this._sfxPool.length === 0) {
      return false;
    }

    const slot = this._sfxPool[this._sfxCursor % this._sfxPool.length];
    this._sfxCursor = (this._sfxCursor + 1) % this._sfxPool.length;
    const ctx = slot && slot.ctx;
    if (!ctx) return false;

    // L2 启用 ±6% 微小随机增益防机械感；L1 保持稳定高冲击力
    let vol = cfg.volume;
    if (cfg.bus === 'L2') {
      const jitter = 0.94 + Math.random() * 0.12;
      vol = clamp01(cfg.volume * jitter);
    }

    try {
      ctx.stop();
    } catch (e) {
      // Ignore
    }
    try {
      if (slot.lastSrc !== cfg.src) {
        ctx.src = cfg.src;
        slot.lastSrc = cfg.src;
      }
      ctx.volume = round3(vol);
      ctx.play();
      slot.lastUsedAt = this._lastSfxAt;
      this._recordInstancePeak();
      return true;
    } catch (err) {
      return false;
    }
  },

  _ensureStingerCtx() {
    if (!this._stingerCtx) {
      this._stingerCtx = createAudioInstance({ loop: false });
      if (!this._stingerCtx) return null;
      const releaseDuck = () => {
        this._stingerPlaying = false;
        this._stingerDucking = false;
        this._applySlotEffectiveVolumes();
      };
      try {
        if (typeof this._stingerCtx.onEnded === 'function') this._stingerCtx.onEnded(releaseDuck);
        if (typeof this._stingerCtx.onError === 'function') this._stingerCtx.onError(releaseDuck);
      } catch (e) {
        // Ignore
      }
    }
    return this._stingerCtx;
  },

  /**
   * L3 仪式过场短曲（1 路独立非循环通道，基准音量 0.62，期间轻度压低 BGM）
   */
  playStinger(stingerKey) {
    const cfg = STINGER_CONFIG[stingerKey] || STINGER_CONFIG.stinger_boss_drum;
    this._stingerKey = cfg.id;
    if (this._muted) return false;
    if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') {
      return false;
    }
    const targetSrc = (cfg.subpackage && !this.isSubpackageReady(cfg.subpackage))
      ? cfg.fallbackSrc
      : cfg.src;

    if (!this._ensureStingerCtx()) {
      return false;
    }

    try {
      this._stingerCtx.stop();
    } catch (e) {
      // Ignore
    }
    try {
      this._stingerCtx.loop = false;
      this._stingerCtx.volume = cfg.volume;
      this._stingerCtx.src = targetSrc;
      this._stingerCtx.play();
      this._stingerPlaying = true;
      this._stingerDucking = true;
      this._stingerStartedAtMs = Date.now();
      this._applySlotEffectiveVolumes();
      this._ensureMixLoop();
      this._recordInstancePeak();
      return true;
    } catch (err) {
      this._stingerPlaying = false;
      this._stingerDucking = false;
      this._stingerStartedAtMs = 0;
      this._applySlotEffectiveVolumes();
      return false;
    }
  },

  stopStinger() {
    this._stingerPlaying = false;
    this._stingerDucking = false;
    this._stingerStartedAtMs = 0;
    if (this._stingerCtx) {
      try {
        this._stingerCtx.stop();
      } catch (e) {
        // Ignore
      }
    }
    this._applySlotEffectiveVolumes();
  },

  // 兼容旧版配音调用：复用 L3 单一非循环通道，绝不突破 10 路并发上限
  resetVoiceCache() {
    this._voiceAvailabilityCache = {};
    this._activeVoiceKey = '';
    safeDestroyInstance(this._stingerCtx);
    this._stingerCtx = null;
    this._stingerPlaying = false;
    this._stingerDucking = false;
  },

  stopVoice() {
    this._activeVoiceKey = '';
    this.stopStinger();
  },

  playVoice(keyOrCharId) {
    if (this._muted) return false;
    const relKey = resolveVoiceHookKey(keyOrCharId);
    if (!relKey) return false;
    if (!PlatformAdapter.hasWx() || typeof wx.getFileSystemManager !== 'function') {
      return false;
    }
    const candidates = buildVoiceCandidates(relKey);
    let foundPath = '';
    for (let i = 0; i < candidates.length; i += 1) {
      const c = candidates[i];
      if (this._voiceAvailabilityCache[c] === true) {
        foundPath = c;
        break;
      }
      if (this._voiceAvailabilityCache[c] === false) continue;
      try {
        wx.getFileSystemManager().accessSync(c);
        this._voiceAvailabilityCache[c] = true;
        foundPath = c;
        break;
      } catch (err) {
        this._voiceAvailabilityCache[c] = false;
      }
    }
    if (!foundPath) return false;

    if (!this._ensureStingerCtx()) {
      return false;
    }
    try {
      this._stingerCtx.stop();
      this._stingerCtx.loop = false;
      this._stingerCtx.volume = 0.85;
      this._stingerCtx.src = foundPath;
      this._stingerCtx.play();
      this._activeVoiceKey = foundPath;
      this._voicePlaySeq += 1;
      this._recordInstancePeak();
      return true;
    } catch (err) {
      return false;
    }
  },

  stopBgm() {
    this._crossfadeState = null;
    this._bgmStopped = true;
    this._activeBgmSrc = '';
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      const slot = this._bgmSlots[i];
      slot.active = false;
      slot.gain = 0;
      if (slot.ctx) {
        try {
          slot.ctx.stop();
        } catch (e) {
          // Ignore
        }
      }
    }
    this._stopMixLoopIfIdle();
  },

  _ensureBgmSlotCtx(idx) {
    const slot = this._bgmSlots[idx];
    if (!slot.ctx) {
      slot.ctx = createAudioInstance({ loop: true });
      if (slot.ctx) {
        slot.ctx.loop = true;
      }
    }
    this._recordInstancePeak();
    return slot;
  },

  _resumeActiveBgmSlot() {
    const slot = this._bgmSlots[this._activeBgmSlotIndex];
    if (!slot || !slot.ctx || !slot.src) return false;
    try {
      slot.ctx.loop = true;
      slot.ctx.play();
      this._applySlotEffectiveVolumes();
      return true;
    } catch (e) {
      return false;
    }
  },

  /**
   * L4 场景动态配乐切换（A/B 双缓冲 400ms 交叉淡入淡出，或 hardCut: true 零延迟硬切）
   * options 可为布尔值 forceRestart（兼容 v1.0.2）或对象 { forceRestart, hardCut }
   */
  playBgm(sceneOrTrackKey, cdnUrl, optionsOrForce) {
    const key = resolveBgmTrackKey(sceneOrTrackKey);
    const cfg = BGM_CONFIG[key] || BGM_CONFIG.camp;
    const opts = typeof optionsOrForce === 'object' && optionsOrForce !== null
      ? optionsOrForce
      : { forceRestart: Boolean(optionsOrForce), hardCut: false };
    const forceRestart = Boolean(opts.forceRestart);
    const hardCut = Boolean(opts.hardCut);
    const targetSrc = this._resolveEffectiveBgmSrc(cfg, cdnUrl);
    const targetBaseVol = cfg.volume;

    const prevSceneTrack = this._currentSceneTrack;
    const prevBgmKey = this._currentBgmKey;
    const prevBgmSrc = this._currentBgmSrc;
    const prevTargetBaseVol = this._bgmTargetBaseVolume;
    const prevBgmVol = this._bgmVolume;

    this._currentSceneTrack = key;
    this._currentBgmKey = key;
    this._currentBgmSrc = targetSrc;
    this._bgmTargetBaseVolume = targetBaseVol;
    this._bgmVolume = round3(targetBaseVol * this._computeCurrentDuckFactor(Date.now()));

    if (this._muted) {
      this.stopBgm();
      return false;
    }
    if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') {
      return false;
    }

    const curIdx = this._activeBgmSlotIndex;
    const curSlot = this._bgmSlots[curIdx];
    if (!forceRestart && !hardCut && curSlot && curSlot.active && curSlot.src === targetSrc && !this._bgmStopped) {
      curSlot.baseVolume = targetBaseVol;
      curSlot.key = key;
      this._applySlotEffectiveVolumes();
      return true;
    }

    // 若正在进行上一次交叉淡入淡出又连续触发切曲，先干净停掉旧淡出槽位杜绝竞态
    if (this._crossfadeState) {
      const prevOut = this._bgmSlots[this._crossfadeState.outIdx];
      if (prevOut) {
        prevOut.active = false;
        prevOut.gain = 0;
        if (prevOut.ctx) {
          try { prevOut.ctx.stop(); } catch (e) {}
        }
      }
      this._crossfadeState = null;
    }

    // 硬切（如第 10 层饕餮召唤分身瞬间）或首次启动：零延迟停止旧轨并立即全音量切入新轨
    const shouldCrossfade = Boolean(!hardCut && curSlot && curSlot.active && curSlot.ctx && !this._bgmStopped);
    if (!shouldCrossfade) {
      this.stopBgm();
      const slot = this._ensureBgmSlotCtx(0);
      if (!slot.ctx) return false;
      this._activeBgmSlotIndex = 0;
      slot.key = key;
      slot.src = targetSrc;
      slot.baseVolume = targetBaseVol;
      slot.gain = 1.0;
      slot.active = true;
      this._activeBgmSrc = targetSrc;
      this._bgmStopped = false;
      try {
        slot.ctx.loop = true;
        slot.ctx.src = targetSrc;
        this._applySlotEffectiveVolumes();
        slot.ctx.play();
        if (this._duckState.active) {
          this._ensureMixLoop();
        }
        this._recordInstancePeak();
        return true;
      } catch (err) {
        this.stopBgm();
        return false;
      }
    }

    // 400ms A/B 双缓冲交叉淡入淡出
    const nextIdx = curIdx === 0 ? 1 : 0;
    const nextSlot = this._ensureBgmSlotCtx(nextIdx);
    if (!nextSlot.ctx) return false;

    const outStartGain = clamp01(typeof curSlot.gain === 'number' && !Number.isNaN(curSlot.gain) ? curSlot.gain : 1.0);
    const inStartGain = 0.05;
    nextSlot.key = key;
    nextSlot.src = targetSrc;
    nextSlot.baseVolume = targetBaseVol;
    nextSlot.gain = inStartGain;
    nextSlot.active = true;
    this._activeBgmSlotIndex = nextIdx;
    this._activeBgmSrc = targetSrc;
    this._bgmStopped = false;

    try {
      nextSlot.ctx.stop();
    } catch (e) {
      // Ignore
    }
    try {
      nextSlot.ctx.loop = true;
      nextSlot.ctx.src = targetSrc;
      this._crossfadeState = {
        inIdx: nextIdx,
        outIdx: curIdx,
        inStartGain,
        outStartGain,
        startedAtMs: Date.now(),
        durationMs: BGM_CROSSFADE_MS
      };
      this._applySlotEffectiveVolumes();
      nextSlot.ctx.play();
      this._ensureMixLoop();
      this._recordInstancePeak();
      return true;
    } catch (err) {
      nextSlot.active = false;
      nextSlot.gain = 0;
      this._activeBgmSlotIndex = curIdx;
      this._activeBgmSrc = curSlot.src || '';
      this._currentSceneTrack = prevSceneTrack;
      this._currentBgmKey = prevBgmKey;
      this._currentBgmSrc = prevBgmSrc;
      this._bgmTargetBaseVolume = prevTargetBaseVol;
      this._bgmVolume = prevBgmVol;
      this._crossfadeState = null;
      this._applySlotEffectiveVolumes();
      return false;
    }
  },

  /**
   * 同步推进混音状态（供单测或帧循环无定时器精确步进）
   */
  tickMix(nowMs) {
    this._stepAudioMix(typeof nowMs === 'number' ? nowMs : Date.now());
  },

  getBgmVolume() {
    return this._bgmVolume;
  },

  getTargetBaseBgmVolume() {
    return this._bgmTargetBaseVolume;
  },

  getSfxVolume() {
    return this._sfxVolume;
  },

  setBgmVolume(vol) {
    const clamped = clamp01(vol);
    this._bgmTargetBaseVolume = round3(clamped);
    const activeSlot = this._bgmSlots[this._activeBgmSlotIndex];
    if (activeSlot) {
      activeSlot.baseVolume = this._bgmTargetBaseVolume;
    }
    this._applySlotEffectiveVolumes();
    return this._bgmVolume;
  },

  resumeBgm() {
    if (this._muted) return false;
    const key = this._currentBgmKey || 'camp';
    return this.playBgm(key, null, { forceRestart: true, hardCut: true });
  },

  switchSceneMusic(sceneKey, cdnUrl, options) {
    return this.playBgm(sceneKey, cdnUrl, options || false);
  },

  setBossDrumStemActive(active) {
    if (active) {
      this.playStinger('stinger_boss_drum');
    } else {
      this.stopStinger();
    }
  },

  getDebugStatus() {
    const activeSlot = this._bgmSlots[this._activeBgmSlotIndex];
    const ctx = activeSlot ? activeSlot.ctx : null;
    const paused = ctx && typeof ctx.paused === 'boolean' ? ctx.paused : this._bgmStopped;
    return {
      muted: this._muted,
      bgmVolume: this.getBgmVolume(),
      bgmTargetBaseVolume: this._bgmTargetBaseVolume,
      sfxVolume: this.getSfxVolume(),
      defaultBgmVolume: DEFAULT_BGM_VOLUME,
      defaultSfxVolume: DEFAULT_SFX_VOLUME,
      currentBgmKey: this._currentBgmKey || '',
      currentBgmSrc: this._currentBgmSrc || '',
      activeBgmSrc: this._activeBgmSrc || '',
      bgmPlaying: Boolean(ctx && !this._bgmStopped && !this._muted && !paused),
      crossfading: Boolean(this._crossfadeState),
      stingerPlaying: Boolean(this._stingerPlaying),
      stingerKey: this._stingerKey || '',
      ducking: {
        active: Boolean(this._duckState.active),
        phase: this._duckState.phase,
        factor: this._duckState.factor,
        holdMs: this._duckState.holdMs,
        recoverMs: this._duckState.recoverMs,
        triggerCount: this._duckState.triggerCount,
        lastTriggerId: this._duckState.lastTriggerId,
        lastMinVolume: this._duckState.lastMinVolume
      },
      activeInstanceCount: this.getActiveInstanceCount(),
      peakActiveInstances: this._peakActiveInstances,
      maxAudioInstances: MAX_AUDIO_INSTANCES,
      subpackagesReady: Object.assign({}, this._subpackagesReady),
      lastSfxId: this._lastSfxId || '',
      lastSfxAt: this._lastSfxAt || 0,
      sfxTriggerCount: this._sfxTriggerCount || 0,
      recentSfx: this._sfxHistory.slice(-6).map((x) => x.id),
      recentSfxDetails: this._sfxHistory.slice(-6)
    };
  },

  stopAll() {
    this._duckState.active = false;
    this._duckState.phase = 'idle';
    this._duckState.factor = 1.0;
    this.stopBgm();
    this.stopStinger();
    if (this._mixTimer) {
      clearInterval(this._mixTimer);
      this._mixTimer = null;
    }
    for (let i = 0; i < this._sfxPool.length; i += 1) {
      try {
        if (this._sfxPool[i] && this._sfxPool[i].ctx) {
          this._sfxPool[i].ctx.stop();
        }
      } catch (e) {
        // Ignore
      }
    }
  },

  destroyAllForTest() {
    this.stopAll();
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      safeDestroyInstance(this._bgmSlots[i].ctx);
      this._bgmSlots[i].ctx = null;
      this._bgmSlots[i].src = '';
      this._bgmSlots[i].active = false;
    }
    safeDestroyInstance(this._stingerCtx);
    this._stingerCtx = null;
    while (this._sfxPool.length > 0) {
      const item = this._sfxPool.pop();
      safeDestroyInstance(item && item.ctx);
    }
    this._initialized = false;
    this._lifecycleBound = false;
    this._peakActiveInstances = 0;
  }
};

module.exports = AudioManager;
