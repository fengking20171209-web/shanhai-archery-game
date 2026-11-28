const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');
const DataRegistry = require('./DataRegistry');

// 严格遵守微信小游戏 Android 10 路并发上限：2 (BGM A/B) + 1 (Stinger) + 6 (按需懒分配 SFX 池，严格 <= 6) <= 9/10，永为 BGM 留足独立安全通道
const MAX_AUDIO_INSTANCES = 10;
const SFX_POOL_CAPACITY = 6;
const BGM_CROSSFADE_MS = 400;
const DUCK_HOLD_MS = 250;
const DUCK_RECOVERY_MS = 600;
const DUCK_RATIO_L1 = 0.60;
const DUCK_RATIO_L3 = 0.72;
const DUCK_EPIC_ATTACK_MS = 60;
const DUCK_EPIC_RATIO = 0.35;
const DUCK_EPIC_HOLD_MS = 450;
const DUCK_EPIC_RECOVER_MS = 600;
const STINGER_MAX_DUCK_MS = 6000;
const SFX_COOLDOWNS = {
  arrow_hit: 90,
  hit_meat: 90,
  ice_shatter: 90,
  hit_crit: 100,
  claw_tear: 400,
  roar_bear: 650,
  chest_open: 500,
  seal_stamp: 500,
  cutin_whoosh: 500
};

const SFX_PRIORITY_DEFAULT = {
  L1: 3,
  L2: 2
};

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
  // L1 核心打击与史诗仪式音效（优先级 4=绝杀/开箱/破招/特写/盖章，3=技能重击）
  hit_crit: { src: 'assets_main/sfx/hit_crit.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true, priority: 3 },
  shield_break: { src: 'assets_main/sfx/hit_crit.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true, duckAttackMs: DUCK_EPIC_ATTACK_MS, duckRatio: DUCK_EPIC_RATIO, duckHoldMs: DUCK_EPIC_HOLD_MS, duckRecoverMs: DUCK_EPIC_RECOVER_MS, priority: 4 },
  sky_beam: { src: 'assets_main/sfx/sky_beam.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true, duckAttackMs: DUCK_EPIC_ATTACK_MS, duckRatio: DUCK_EPIC_RATIO, duckHoldMs: DUCK_EPIC_HOLD_MS, duckRecoverMs: DUCK_EPIC_RECOVER_MS, priority: 4 },
  clone_shatter: { src: 'assets_main/sfx/hit_crit.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true, priority: 4 },
  petrify_shatter: { src: 'assets_main/sfx/hit_crit.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true, priority: 4 },
  chest_open: { src: 'assets_main/sfx/sky_beam.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true, duckAttackMs: DUCK_EPIC_ATTACK_MS, duckRatio: DUCK_EPIC_RATIO, duckHoldMs: DUCK_EPIC_HOLD_MS, duckRecoverMs: DUCK_EPIC_RECOVER_MS, priority: 4 },
  seal_stamp: { src: 'assets_main/sfx/hit_meat.wav', bus: 'L1', volume: 0.92, duckBgm: true, duckAttackMs: DUCK_EPIC_ATTACK_MS, duckRatio: DUCK_EPIC_RATIO, duckHoldMs: DUCK_EPIC_HOLD_MS, duckRecoverMs: DUCK_EPIC_RECOVER_MS, priority: 4 },
  cutin_whoosh: { src: 'assets_main/sfx/bow_draw.wav', bus: 'L1', volume: 0.92, duckBgm: true, duckAttackMs: DUCK_EPIC_ATTACK_MS, duckRatio: DUCK_EPIC_RATIO, duckHoldMs: DUCK_EPIC_HOLD_MS, duckRecoverMs: DUCK_EPIC_RECOVER_MS, priority: 4 },
  boss_finisher: { src: 'assets_main/sfx/sky_beam.wav', bus: 'L1', volume: BUS_VOLUMES.L1, duckBgm: true, duckAttackMs: DUCK_EPIC_ATTACK_MS, duckRatio: DUCK_EPIC_RATIO, duckHoldMs: DUCK_EPIC_HOLD_MS, duckRecoverMs: DUCK_EPIC_RECOVER_MS, priority: 4 },

  // L2 常规交互与普攻命中音效（优先级 2=普攻命中，1=常规 UI/环境）
  bow_draw: { src: 'assets_main/sfx/bow_draw.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false, priority: 2 },
  arrow_shot: { src: 'assets_main/sfx/arrow_shot.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false, priority: 2 },
  arrow_hit: { src: 'assets_main/sfx/hit_meat.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false, priority: 2 },
  hit_meat: { src: 'assets_main/sfx/hit_meat.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false, priority: 2 },
  quiver_pickup: { src: 'assets_main/sfx/quiver_pickup.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false, priority: 1 },
  smith_hammer: { src: 'assets_main/sfx/hit_meat.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false, priority: 1 },
  ui_click: { src: 'assets_main/sfx/quiver_pickup.wav', bus: 'L2', volume: 0.72, duckBgm: false, priority: 1 },
  boss_roar: { src: 'assets_main/sfx/boss_roar.wav', bus: 'L2', volume: BUS_VOLUMES.L2, duckBgm: false, priority: 2 },
  petrify_crack: { src: 'assets_main/sfx/hit_meat.wav', bus: 'L2', volume: 0.88, duckBgm: false, priority: 2 }
};

// 炉石级三层复合打击音效预设表（0ms / 20~35ms / 45~60ms 错峰调度 + playbackRate 微扰）
const LAYERED_SFX_PRESETS = Object.freeze({
  break_shatter: {
    duck: { attackMs: DUCK_EPIC_ATTACK_MS, minFactor: DUCK_EPIC_RATIO, holdMs: DUCK_EPIC_HOLD_MS, recoverMs: DUCK_EPIC_RECOVER_MS },
    layers: [
      { delayMs: 0, sfxId: 'melee_slam', rate: 0.90, volumeScale: 0.96 },
      { delayMs: 20, sfxId: 'shield_break', rate: 1.06, volumeScale: 1.0 },
      { delayMs: 45, sfxId: 'boss_roar', rate: 1.04, volumeScale: 0.82 }
    ]
  },
  chest_epic_open: {
    duck: { attackMs: DUCK_EPIC_ATTACK_MS, minFactor: DUCK_EPIC_RATIO, holdMs: DUCK_EPIC_HOLD_MS, recoverMs: DUCK_EPIC_RECOVER_MS },
    layers: [
      { delayMs: 0, sfxId: 'tavern_cup_slam', rate: 0.88, volumeScale: 0.92 },
      { delayMs: 35, sfxId: 'chest_open', rate: 1.04, volumeScale: 1.0 }
    ]
  },
  hero_cutin: {
    duck: { attackMs: DUCK_EPIC_ATTACK_MS, minFactor: DUCK_EPIC_RATIO, holdMs: DUCK_EPIC_HOLD_MS, recoverMs: DUCK_EPIC_RECOVER_MS },
    layers: [
      { delayMs: 0, sfxId: 'cutin_whoosh', rate: 1.06, volumeScale: 0.94 },
      { delayMs: 30, sfxId: 'sky_beam', rate: 1.05, volumeScale: 0.92 }
    ]
  },
  tavern_reveal: {
    silenceMs: 120,
    layers: [
      { delayMs: 0, sfxId: 'tavern_cup_slam', rate: 0.94, volumeScale: 0.96 },
      { delayMs: 130, sfxId: 'tavern_dice_hit', rate: 0.95, volumeScale: 0.88 },
      { delayMs: 175, sfxId: 'tavern_dice_hit', rate: 1.02, volumeScale: 0.92 },
      { delayMs: 225, sfxId: 'tavern_dice_hit', rate: 1.07, volumeScale: 0.96 }
    ]
  },
  seal_stamp: {
    duck: { attackMs: DUCK_EPIC_ATTACK_MS, minFactor: DUCK_EPIC_RATIO, holdMs: DUCK_EPIC_HOLD_MS, recoverMs: DUCK_EPIC_RECOVER_MS },
    layers: [
      { delayMs: 0, sfxId: 'seal_stamp', rate: 0.88, volumeScale: 0.96 },
      { delayMs: 25, sfxId: 'quiver_pickup', rate: 1.06, volumeScale: 0.90 }
    ]
  },
  herb_heal: {
    layers: [
      { delayMs: 0, sfxId: 'quiver_pickup', rate: 1.12, volumeScale: 0.85 },
      { delayMs: 55, sfxId: 'sky_beam', rate: 1.18, volumeScale: 0.72 }
    ]
  }
});
[['roar_bear','boss_roar','L1',0.357,60,280,3],['claw_tear','hit_crit','L1',0.357,60,280,3],['melee_heavy','hit_crit','L1',0.45,60,260,3],['melee_slam','boss_roar','L1',0.357,80,280,3],['ice_shatter','hit_crit','L2',undefined,undefined,undefined,2],['melee_light','arrow_shot','L2',undefined,undefined,undefined,1],['melee_thrust','arrow_shot','L2',undefined,undefined,undefined,1],['tavern_dice_shake','quiver_pickup','L2',undefined,undefined,undefined,2],['cup_shake','quiver_pickup','L2',undefined,undefined,undefined,2,'tavern_dice_shake'],['tavern_dice_hit','quiver_pickup','L2',undefined,undefined,undefined,2],['tavern_cup_slam','hit_meat','L2',undefined,undefined,undefined,2],['tavern_cheer','sky_beam','L2',undefined,undefined,undefined,2],['tavern_sigh','hit_meat','L2',undefined,undefined,undefined,2]].forEach(([id,fb,bus,dr,dh,drec,prio,fileBase]) => {
  const wavName = fileBase || id;
  SFX_CONFIG[id] = { src: `pkg_tavern/audio/${wavName}.wav`, fallbackSrc: `assets_main/sfx/${fb}.wav`, subpackage: 'pkg_tavern', bus, priority: prio || SFX_PRIORITY_DEFAULT[bus] || 1, volume: id === 'tavern_sigh' ? 0.78 : (id === 'tavern_cup_slam' ? 0.90 : BUS_VOLUMES[bus]), duckBgm: bus === 'L1', duckRatio: dr, duckHoldMs: dh, duckRecoverMs: drec };
});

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
  tavern: { id: 'tavern', src: 'pkg_tavern/audio/bgm_tavern_dice.mp3', fallbackSrc: 'assets_main/bgm/bgm_camp.mp3', subpackage: 'pkg_tavern', volume: 0.28 },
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
  tavern: 'tavern',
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

/**
 * 感知音量平方映射：仅用于用户音量滑杆到输出增益边界（gain = clamp01(v)^2），不重复平方素材校准值与闪避系数
 */
function toPerceptualGain(v) {
  const c = clamp01(v);
  return round3(c * c);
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
  SFX_COOLDOWNS,
  LAYERED_SFX_PRESETS,
  STINGER_CONFIG,
  ACT_BGM_MAP,

  _initialized: false,
  _lifecycleBound: false,
  _boundWx: null,
  _muted: false,
  _subpackagesReady: { pkg_audio: false, pkg_tavern: false },
  _revealSilenceUntilMs: 0,
  _layeredTimers: new Set(),
  _layeredTriggerCount: 0,

  // 6 路可抢占复用短音效池（L1 + L2 共享；与 2 路 BGM + 1 路过场合计 <= 9 <= 10 微信硬上限）
  _sfxPool: [],
  _sfxCursor: 0,
  _lastPlayedAtById: new Map(),
  _preemptCount: 0,
  _sameIdReuseCount: 0,
  _cooldownBlockedCount: 0,
  _droppedLowPriorityCount: 0,
  _userBgmLevel: 1.0,
  _userSfxLevel: 1.0,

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
    phase: 'idle', // idle | attack | hold | recover
    startedAtMs: 0,
    attackMs: 0,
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
  _sfxTriggerCountById: new Map(),
  _sfxHistory: [],
  _activeVoiceKey: '',
  _voicePlaySeq: 0,
  _voiceAvailabilityCache: {},

  init(initialMuted) {
    this._muted = Boolean(initialMuted);
    if (PlatformAdapter.hasWx() && this._boundWx && this._boundWx !== wx) {
      this._resetRuntimeBinding();
    }
    if (!this._initialized) {
      this._initialized = true;
      this._boundWx = PlatformAdapter.hasWx() ? wx : null;
      this._initPlatformOptions();
      this._ensureSfxPool();
      this._bindLifecycleHooks();
    } else {
      this._ensureSfxPool();
    }
    this._recordInstancePeak();
  },

  _resetRuntimeBinding() {
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      safeDestroyInstance(this._bgmSlots[i].ctx);
      this._bgmSlots[i].ctx = null;
      this._bgmSlots[i].src = '';
      this._bgmSlots[i].active = false;
    }
    safeDestroyInstance(this._stingerCtx);
    this._stingerCtx = null;
    while (this._sfxPool.length > 0) {
      const evicted = this._sfxPool.pop();
      safeDestroyInstance(evicted && evicted.ctx);
    }
    this._initialized = false;
    this._lifecycleBound = false;
    this._boundWx = null;
    this._lastPlayedAtById.clear();
    this._sfxTriggerCountById.clear();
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
        if (this._crossfadeState) {
          const outSlot = this._bgmSlots[this._crossfadeState.outIdx];
          if (outSlot) {
            outSlot.active = false;
            outSlot.gain = 0;
            try { if (outSlot.ctx) outSlot.ctx.stop(); } catch (e) {}
          }
          const inSlot = this._bgmSlots[this._crossfadeState.inIdx];
          if (inSlot) inSlot.gain = 1.0;
          this._crossfadeState = null;
        }
        this._resumeActiveBgmSlot();
        if (this._duckState.active || this._stingerDucking) {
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
    if (this._boundWx && this._boundWx !== wx) {
      this._resetRuntimeBinding();
      this._initialized = true;
      this._boundWx = wx;
    } else if (!this._boundWx) {
      this._boundWx = wx;
    }
    // 淘汰多余实例保证池严格 <= SFX_POOL_CAPACITY (<= 6)
    while (this._sfxPool.length > SFX_POOL_CAPACITY) {
      const evicted = this._sfxPool.pop();
      safeDestroyInstance(evicted && evicted.ctx);
    }
    this._recordInstancePeak();
  },

  _canAllocateManagedInstance() {
    return this.getActiveInstanceCount() < MAX_AUDIO_INSTANCES;
  },

  _allocateOneSfxSlot() {
    if (!PlatformAdapter.hasWx() || typeof wx.createInnerAudioContext !== 'function') return null;
    if (this._sfxPool.length >= SFX_POOL_CAPACITY) return null;
    if (!this._canAllocateManagedInstance()) return null;
    const ctx = createAudioInstance({ useWebAudioImplement: true });
    if (!ctx) return null;
    const slot = {
      ctx,
      lastSrc: '',
      lastSfxId: '',
      bus: 'L2',
      priority: 1,
      playing: false,
      lastUsedAt: 0
    };
    const markIdle = () => { slot.playing = false; };
    try {
      if (typeof ctx.onEnded === 'function') ctx.onEnded(markIdle);
      if (typeof ctx.onError === 'function') ctx.onError(markIdle);
    } catch (e) {
      // Ignore
    }
    this._sfxPool.push(slot);
    this._recordInstancePeak();
    return slot;
  },

  _acquireSfxSlot(sfxId, priority) {
    const pool = this._sfxPool;
    const incomingPrio = Number(priority) || 1;

    // 1. 同类 SFX 强制单实例复用重播：查找正在播放或最近绑定同一 sfxId 的槽位
    let samePlaying = null;
    let sameIdle = null;
    for (let i = 0; i < pool.length; i += 1) {
      const s = pool[i];
      if (!s || !s.ctx || s.lastSfxId !== sfxId) continue;
      if (s.playing) {
        if (!samePlaying || s.lastUsedAt < samePlaying.lastUsedAt) samePlaying = s;
      } else if (!sameIdle || s.lastUsedAt < sameIdle.lastUsedAt) {
        sameIdle = s;
      }
    }
    if (samePlaying) {
      if ((samePlaying.priority || 1) > incomingPrio) {
        this._droppedLowPriorityCount += 1;
        return null;
      }
      this._sameIdReuseCount += 1;
      this._preemptCount += 1;
      return samePlaying;
    }
    if (sameIdle) {
      this._sameIdReuseCount += 1;
      return sameIdle;
    }

    // 2. 优先复用已分配的空闲槽位（最久未使用）
    let idleSlot = null;
    for (let i = 0; i < pool.length; i += 1) {
      const s = pool[i];
      if (!s || !s.ctx || s.playing) continue;
      if (!idleSlot || s.lastUsedAt < idleSlot.lastUsedAt) idleSlot = s;
    }
    if (idleSlot) return idleSlot;

    // 3. 未达 SFX 水位上限（<= 6）且全局总实例数 < 10 时按需懒分配 1 路新实例
    if (pool.length < SFX_POOL_CAPACITY) {
      const fresh = this._allocateOneSfxSlot();
      if (fresh) return fresh;
    }
    if (pool.length === 0) return null;

    // 4. 水位打满：仅当最低优先级最旧槽位优先级 <= 当前请求优先级时才抢占，严禁低优音打断高优音
    let victim = pool[0];
    for (let i = 1; i < pool.length; i += 1) {
      const s = pool[i];
      if (!s || !s.ctx) continue;
      const vPrio = victim.priority || 1;
      const sPrio = s.priority || 1;
      if (sPrio < vPrio || (sPrio === vPrio && s.lastUsedAt < victim.lastUsedAt)) {
        victim = s;
      }
    }
    if ((victim.priority || 1) > incomingPrio) {
      this._droppedLowPriorityCount += 1;
      return null;
    }
    this._preemptCount += 1;
    return victim;
  },

  getChannelBreakdown() {
    let bgmAllocated = 0;
    let bgmPlaying = 0;
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      const b = this._bgmSlots[i];
      if (b && b.ctx) {
        bgmAllocated += 1;
        if (b.active && !this._bgmStopped && !this._muted && b.ctx.paused !== true) {
          bgmPlaying += 1;
        }
      }
    }
    const stingerAllocated = this._stingerCtx ? 1 : 0;
    const stingerPlaying = (this._stingerCtx && this._stingerPlaying) ? 1 : 0;
    let sfxAllocated = 0;
    let sfxPlaying = 0;
    for (let i = 0; i < this._sfxPool.length; i += 1) {
      const s = this._sfxPool[i];
      if (s && s.ctx) {
        sfxAllocated += 1;
        if (s.playing && s.ctx.paused !== true) sfxPlaying += 1;
      }
    }
    return {
      bgmAllocated,
      bgmPlaying,
      stingerAllocated,
      stingerPlaying,
      sfxAllocated,
      sfxPlaying,
      sfxCapacity: SFX_POOL_CAPACITY,
      totalAllocated: bgmAllocated + stingerAllocated + sfxAllocated,
      totalPlaying: bgmPlaying + stingerPlaying + sfxPlaying,
      maxInstances: MAX_AUDIO_INSTANCES
    };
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

  getPlayingInstanceCount() {
    let count = 0;
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      const b = this._bgmSlots[i];
      if (b && b.ctx && b.active && !this._bgmStopped && !this._muted && b.ctx.paused !== true) count += 1;
    }
    if (this._stingerCtx && this._stingerPlaying) count += 1;
    for (let i = 0; i < this._sfxPool.length; i += 1) {
      const s = this._sfxPool[i];
      if (!s || !s.ctx || !s.playing || s.ctx.paused === true) continue;
      count += 1;
    }
    return count;
  },

  getSfxPlayCount(sfxId) {
    const id = String(sfxId || '').trim();
    if (!id) return 0;
    return this._sfxTriggerCountById.get(id) || 0;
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
    const previewDirect = Boolean(cfg.subpackage === 'pkg_tavern' && PlatformAdapter.hasWx() && wx.__isPreviewShim === true);
    if (cfg.subpackage && !this.isSubpackageReady(cfg.subpackage) && !previewDirect) {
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
    if (this._mixTimer && typeof this._mixTimer.unref === 'function') this._mixTimer.unref();
  },

  _stopMixLoopIfIdle() {
    const silenceActive = this._revealSilenceUntilMs > Date.now();
    if (!this._crossfadeState && !this._duckState.active && !this._stingerDucking && !silenceActive) {
      if (this._mixTimer) {
        clearInterval(this._mixTimer);
        this._mixTimer = null;
      }
    }
  },

  _applySlotEffectiveVolumes(explicitNowMs) {
    const now = typeof explicitNowMs === 'number' ? explicitNowMs : Date.now();
    const duckFactor = this._computeCurrentDuckFactor(now);
    const userGain = toPerceptualGain(this._userBgmLevel);
    for (let i = 0; i < this._bgmSlots.length; i += 1) {
      const slot = this._bgmSlots[i];
      if (!slot || !slot.ctx) continue;
      const targetVol = round3(clamp01(slot.baseVolume * slot.gain * duckFactor * userGain));
      try {
        slot.ctx.volume = targetVol;
      } catch (e) {
        // Ignore
      }
    }
    const activeSlot = this._bgmSlots[this._activeBgmSlotIndex];
    if (activeSlot && activeSlot.active) {
      this._bgmVolume = round3(clamp01(activeSlot.baseVolume * activeSlot.gain * duckFactor * userGain));
    } else {
      this._bgmVolume = round3(clamp01(this._bgmTargetBaseVolume * duckFactor * userGain));
    }
  },

  _computeCurrentDuckFactor(nowMs) {
    let factor = 1.0;
    const ds = this._duckState;
    if (ds.active) {
      const elapsed = Math.max(0, nowMs - ds.startedAtMs);
      const atkMs = Math.max(0, Number(ds.attackMs) || 0);
      if (atkMs > 0 && elapsed < atkMs) {
        ds.phase = 'attack';
        const ap = elapsed / atkMs;
        factor = 1.0 - (1.0 - ds.minFactor) * ap;
      } else if (elapsed <= atkMs + ds.holdMs) {
        ds.phase = 'hold';
        factor = ds.minFactor;
      } else if (elapsed < atkMs + ds.holdMs + ds.recoverMs) {
        ds.phase = 'recover';
        const p = (elapsed - atkMs - ds.holdMs) / Math.max(1, ds.recoverMs);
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
    if (this._revealSilenceUntilMs > nowMs) return 0;
    if (this._revealSilenceUntilMs > 0) this._revealSilenceUntilMs = 0;
    return factor;
  },
  playTavernRevealSilence(ms) {
    this._revealSilenceUntilMs = Date.now() + Math.max(80, Math.min(800, Number(ms) || 250));
    this._applySlotEffectiveVolumes(); this._ensureMixLoop();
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
   * L1 核心打击音效触发瞬态闪避（支持自定义压低倍率与回升时长，兽吼与重爪由 0.28 压至 0.10 约 0.28 秒回升）
   */
  triggerTransientDuck(sourceId, duckOpts) {
    const now = Date.now();
    const o = duckOpts || {};
    const ratio = (typeof o.minFactor === 'number' && o.minFactor > 0 && o.minFactor <= 1) ? o.minFactor : DUCK_RATIO_L1;
    const attackMs = (typeof o.attackMs === 'number' && o.attackMs >= 0) ? o.attackMs : 0;
    const holdMs = (typeof o.holdMs === 'number' && o.holdMs >= 0) ? o.holdMs : DUCK_HOLD_MS;
    const recoverMs = (typeof o.recoverMs === 'number' && o.recoverMs > 0) ? o.recoverMs : DUCK_RECOVERY_MS;
    this._duckState.active = true;
    this._duckState.phase = attackMs > 0 ? 'attack' : 'hold';
    this._duckState.startedAtMs = now;
    this._duckState.attackMs = attackMs;
    this._duckState.holdMs = holdMs;
    this._duckState.recoverMs = recoverMs;
    this._duckState.minFactor = ratio;
    this._duckState.factor = attackMs > 0 ? round3(1.0 - (1.0 - ratio) * 0.25) : ratio;
    this._duckState.triggerCount += 1;
    this._duckState.lastTriggerId = String(sourceId || 'hit_crit');
    this._duckState.lastMinVolume = round3(this._bgmTargetBaseVolume * ratio);
    this._applySlotEffectiveVolumes();
    this._ensureMixLoop();
  },

  /**
   * 播放 L1/L2 短音效（按 sfxId 独立冷却 + 7 路池同类/低优先级槽位抢占复用）
   */
  play(sfxId, opts) {
    const id = String(sfxId || '').trim() || 'ui_click';
    const cfg = SFX_CONFIG[id] || SFX_CONFIG.ui_click;
    const now = (opts && typeof opts.nowMs === 'number') ? opts.nowMs : Date.now();

    if (PlatformAdapter.hasWx() && this._boundWx && this._boundWx !== wx) {
      this._resetRuntimeBinding();
    }

    // 1. 按 sfxId 隔离冷却：先读后判，命中冷却直接拦截（绝不污染时间戳与闪避状态）
    const cooldownMs = SFX_COOLDOWNS[id] || 0;
    const prev = this._lastPlayedAtById.has(id) ? this._lastPlayedAtById.get(id) : -Infinity;
    if (cooldownMs > 0 && (now - prev) < cooldownMs) {
      this._cooldownBlockedCount += 1;
      return false;
    }

    if (this._muted) return false;
    if (!this._initialized) {
      this.init(false);
    }
    this._ensureSfxPool();
    const canCreateAudio = Boolean(PlatformAdapter.hasWx() && typeof wx.createInnerAudioContext === 'function');
    if (!canCreateAudio) {
      // 无音频上下文的纯逻辑无头环境仅记录放行元数据（不返回 true 误报真播放）
      this._lastPlayedAtById.set(id, now);
      this._lastSfxId = id;
      this._lastSfxAt = now;
      this._sfxTriggerCount += 1;
      this._sfxTriggerCountById.set(id, (this._sfxTriggerCountById.get(id) || 0) + 1);
      this._sfxHistory.push({ id, bus: cfg.bus, at: now });
      if (this._sfxHistory.length > 16) this._sfxHistory.shift();
      if (cfg.duckBgm) {
        this.triggerTransientDuck(id, {
          attackMs: cfg.duckAttackMs,
          minFactor: cfg.duckRatio,
          holdMs: cfg.duckHoldMs,
          recoverMs: cfg.duckRecoverMs
        });
      }
      return false;
    }

    const prio = (opts && typeof opts.priority === 'number' && Number.isFinite(opts.priority))
      ? opts.priority
      : (cfg.priority || SFX_PRIORITY_DEFAULT[cfg.bus] || 1);
    const slot = this._acquireSfxSlot(id, prio);
    const ctx = slot && slot.ctx;
    if (!ctx) return false;

    const previewDirect = Boolean(cfg.subpackage === 'pkg_tavern' && PlatformAdapter.hasWx() && wx.__isPreviewShim === true);
    const effectiveSrc = (cfg.subpackage && !this.isSubpackageReady(cfg.subpackage) && !previewDirect)
      ? (cfg.fallbackSrc || cfg.src)
      : cfg.src;

    // L2 启用 ±6% 微小随机增益与 playbackRate(0.92~1.08) 防听觉疲劳；L1 保持高冲击力；边界乘以用户感知平方增益
    const sfxUserGain = toPerceptualGain(this._userSfxLevel);
    let vol = cfg.volume * sfxUserGain * (opts && typeof opts.volumeScale === 'number' ? opts.volumeScale : 1);
    if (cfg.bus === 'L2') {
      const jitter = 0.94 + Math.random() * 0.12;
      vol = clamp01(vol * jitter);
    } else {
      vol = clamp01(vol);
    }
    const baseRate = (opts && typeof opts.playbackRate === 'number')
      ? opts.playbackRate
      : (0.92 + Math.random() * 0.16);
    const clampedRate = Math.round(Math.max(0.82, Math.min(1.18, baseRate)) * 100) / 100;

    try {
      ctx.stop();
      if (typeof ctx.seek === 'function') ctx.seek(0);
    } catch (e) {
      // Ignore
    }
    try {
      if (slot.lastSrc !== effectiveSrc) {
        ctx.src = effectiveSrc;
        slot.lastSrc = effectiveSrc;
      }
      try { ctx.playbackRate = clampedRate; } catch (re) { /* older wx SDK */ }
      ctx.volume = round3(vol);
      ctx.play();

      // 仅在判定通过并实际触发播放后写入该 sfxId 冷却时间戳与遥测、L1 瞬态闪避
      this._lastPlayedAtById.set(id, now);
      this._lastSfxId = id;
      this._lastSfxAt = now;
      this._sfxTriggerCount += 1;
      this._sfxTriggerCountById.set(id, (this._sfxTriggerCountById.get(id) || 0) + 1);
      this._sfxHistory.push({
        id,
        bus: cfg.bus,
        at: now,
        rate: clampedRate
      });
      if (this._sfxHistory.length > 16) {
        this._sfxHistory.shift();
      }
      slot.lastSfxId = id;
      slot.bus = cfg.bus;
      slot.priority = prio;
      slot.playing = true;
      slot.lastUsedAt = now;
      if (cfg.duckBgm && !(opts && opts.skipDuck)) {
        this.triggerTransientDuck(id, {
          attackMs: cfg.duckAttackMs,
          minFactor: cfg.duckRatio,
          holdMs: cfg.duckHoldMs,
          recoverMs: cfg.duckRecoverMs
        });
      }
      this._recordInstancePeak();
      return true;
    } catch (err) {
      slot.playing = false;
      return false;
    }
  },

  /**
   * 炉石级三层复合打击音效调度器（0ms / 20~35ms / 45~60ms 错峰组合 + playbackRate 微扰 + L1 闪避）
   */
  playLayeredSfx(presetName, opts) {
    const key = String(presetName || '').trim();
    const preset = LAYERED_SFX_PRESETS[key];
    if (!preset || this._muted) return { ok: false, preset: key, scheduled: 0 };
    const o = opts || {};
    if (preset.silenceMs) {
      this.playTavernRevealSilence(preset.silenceMs);
    }
    if (preset.duck) {
      this.triggerTransientDuck(`layered_${key}`, preset.duck);
    }
    this._layeredTriggerCount += 1;
    let scheduled = 0;
    const layers = preset.layers || [];
    for (let i = 0; i < layers.length; i += 1) {
      const lyr = layers[i];
      const jitter = (Math.random() - 0.5) * 0.06;
      const playOpts = {
        playbackRate: Math.max(0.84, Math.min(1.16, (lyr.rate || 1.0) + jitter)),
        volumeScale: lyr.volumeScale || 1.0,
        skipDuck: true
      };
      if (lyr.delayMs <= 0 || o.immediate) {
        this.play(lyr.sfxId, playOpts);
        scheduled += 1;
      } else {
        const tid = setTimeout(() => {
          this._layeredTimers.delete(tid);
          if (!this._muted) this.play(lyr.sfxId, playOpts);
        }, lyr.delayMs);
        if (tid && typeof tid.unref === 'function') tid.unref();
        this._layeredTimers.add(tid);
        scheduled += 1;
      }
    }
    return { ok: true, preset: key, scheduled };
  },

  _ensureStingerCtx() {
    if (!this._stingerCtx) {
      if (!this._canAllocateManagedInstance()) return null;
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
      if (!this._canAllocateManagedInstance()) return slot;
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

  toPerceptualGain,

  setUserBgmVolume(level) {
    this._userBgmLevel = round3(clamp01(level));
    this._applySlotEffectiveVolumes();
    return toPerceptualGain(this._userBgmLevel);
  },

  setUserSfxVolume(level) {
    this._userSfxLevel = round3(clamp01(level));
    this._sfxVolume = round3(DEFAULT_SFX_VOLUME * toPerceptualGain(this._userSfxLevel));
    return toPerceptualGain(this._userSfxLevel);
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
      playingInstanceCount: this.getPlayingInstanceCount(),
      channelBreakdown: this.getChannelBreakdown(),
      peakActiveInstances: this._peakActiveInstances,
      maxAudioInstances: MAX_AUDIO_INSTANCES,
      userBgmLevel: this._userBgmLevel,
      userSfxLevel: this._userSfxLevel,
      droppedLowPriorityCount: this._droppedLowPriorityCount || 0,
      subpackagesReady: Object.assign({}, this._subpackagesReady),
      lastSfxId: this._lastSfxId || '',
      lastSfxAt: this._lastSfxAt || 0,
      lastSfxTriggerCount: this._lastSfxId ? (this._sfxTriggerCountById.get(this._lastSfxId) || 0) : 0,
      chestOpenCount: this._sfxTriggerCountById.get('chest_open') || 0,
      layeredTriggerCount: this._layeredTriggerCount || 0,
      sfxTriggerCount: this._sfxTriggerCount || 0,
      preemptCount: this._preemptCount || 0,
      sameIdReuseCount: this._sameIdReuseCount || 0,
      cooldownBlockedCount: this._cooldownBlockedCount || 0,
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
    if (this._layeredTimers && this._layeredTimers.size > 0) {
      this._layeredTimers.forEach((tid) => clearTimeout(tid));
      this._layeredTimers.clear();
    }
    for (let i = 0; i < this._sfxPool.length; i += 1) {
      try {
        if (this._sfxPool[i] && this._sfxPool[i].ctx) {
          this._sfxPool[i].ctx.stop();
          this._sfxPool[i].playing = false;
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
    this._boundWx = null;
    this._lastPlayedAtById.clear();
    this._sfxTriggerCountById.clear();
    this._sfxTriggerCount = 0;
    this._lastSfxId = '';
    this._lastSfxAt = 0;
    this._sfxHistory = [];
    this._layeredTriggerCount = 0;
    this._preemptCount = 0;
    this._sameIdReuseCount = 0;
    this._cooldownBlockedCount = 0;
    this._peakActiveInstances = 0;
  }
};

module.exports = AudioManager;
