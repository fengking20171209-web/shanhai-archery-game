// pkg_tavern 独立分包入口：按需加载后向主包 AssetLoader 注册「村口酒肆 · 听风辨骨」完整引擎与港漫视图
const AssetLoader = require('../core/AssetLoader');
const TavernSystem = require('./TavernSystem');
const TavernVoiceSpriteManager = require('./TavernVoiceSpriteManager');

TavernSystem.TavernVoiceSpriteManager = TavernVoiceSpriteManager;
TavernSystem.voiceSprite = TavernVoiceSpriteManager.getSharedTavernVoiceSprite();
AssetLoader.registerSubpackageExport('pkg_tavern', TavernSystem);

module.exports = {
  name: 'pkg_tavern',
  ready: true,
  TavernSystem,
  TavernVoiceSpriteManager,
  assets: {
    images: [
      'pkg_tavern/images/bg_tavern_table.webp',
      'pkg_tavern/images/npc_hunter_3states.webp',
      'pkg_tavern/images/npc_boss_3states.webp',
      'pkg_tavern/images/npc_lisan_3states.webp'
    ],
    audio: [
      'pkg_tavern/audio/bgm_tavern_dice.mp3',
      'pkg_tavern/audio/roar_bear.wav',
      'pkg_tavern/audio/claw_tear.wav',
      'pkg_tavern/audio/ice_shatter.wav',
      'pkg_tavern/audio/melee_light.wav',
      'pkg_tavern/audio/melee_heavy.wav',
      'pkg_tavern/audio/melee_thrust.wav',
      'pkg_tavern/audio/melee_slam.wav',
      'pkg_tavern/audio/tavern_dice_shake.wav',
      'pkg_tavern/audio/tavern_cheer.wav',
      'pkg_tavern/audio/tavern_sigh.wav'
    ]
  }
};
