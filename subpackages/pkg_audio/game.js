// subpackages/pkg_audio 入口桩：导出纯弹拨打击古风中后期与通天塔配乐及仪式过场短曲元数据
const PKG_AUDIO_MANIFEST = {
  "act2": {
    "path": "subpackages/pkg_audio/bgm_act2.mp3",
    "source": "Glacier Ridge Swordplay.wav",
    "durationSec": 26.0,
    "bitrateKbps": 48,
    "bytes": 156576,
    "volume": 0.33,
    "kind": "bgm"
  },
  "act3": {
    "path": "subpackages/pkg_audio/bgm_act3.mp3",
    "source": "Ancient Canyon Battle.wav",
    "durationSec": 26.0,
    "bitrateKbps": 48,
    "bytes": 156576,
    "volume": 0.34,
    "kind": "bgm"
  },
  "boss": {
    "path": "subpackages/pkg_audio/bgm_boss.mp3",
    "source": "Awakening of the Ancient Guardian.wav",
    "durationSec": 26.0,
    "bitrateKbps": 48,
    "bytes": 156576,
    "volume": 0.36,
    "kind": "bgm"
  },
  "tower_climb": {
    "path": "subpackages/pkg_audio/bgm_tower_climb.mp3",
    "source": "Clash at the Misty Pass.wav",
    "durationSec": 26.0,
    "bitrateKbps": 48,
    "bytes": 156576,
    "volume": 0.34,
    "kind": "bgm"
  },
  "tower_gauntlet": {
    "path": "subpackages/pkg_audio/bgm_tower_gauntlet.mp3",
    "source": "Arrival of the Ancient Sovereign.wav",
    "durationSec": 26.0,
    "bitrateKbps": 48,
    "bytes": 156576,
    "volume": 0.36,
    "kind": "bgm"
  },
  "tower_baal": {
    "path": "subpackages/pkg_audio/bgm_tower_baal.mp3",
    "source": "Frenzy of the Dragon God.wav",
    "durationSec": 28.0,
    "bitrateKbps": 56,
    "bytes": 196584,
    "volume": 0.38,
    "kind": "bgm"
  },
  "stinger_boss_drum": {
    "path": "subpackages/pkg_audio/stinger_boss_drum.mp3",
    "source": "TR_02_row23_35s.wav",
    "durationSec": 3.6,
    "bitrateKbps": 48,
    "bytes": 22080,
    "volume": 0.62,
    "kind": "stinger"
  },
  "stinger_tower_clear": {
    "path": "subpackages/pkg_audio/stinger_tower_clear.mp3",
    "source": "TR_04_row27_62s.wav",
    "durationSec": 3.6,
    "bitrateKbps": 48,
    "bytes": 22080,
    "volume": 0.62,
    "kind": "stinger"
  },
  "stinger_settlement": {
    "path": "subpackages/pkg_audio/stinger_settlement.mp3",
    "source": "TR_05_row28_61s.wav",
    "durationSec": 3.6,
    "bitrateKbps": 48,
    "bytes": 22080,
    "volume": 0.62,
    "kind": "stinger"
  },
  "sfx_levelup_bangqing": {
    "path": "subpackages/pkg_audio/sfx_levelup_bangqing.wav",
    "source": "synthesized_180hz_bang_2100hz_qing",
    "durationSec": 0.4,
    "bitrateKbps": 128,
    "bytes": 6444,
    "volume": 0.94,
    "kind": "sfx"
  }
};

module.exports = {
  name: 'pkg_audio',
  ready: true,
  tracks: PKG_AUDIO_MANIFEST
};
