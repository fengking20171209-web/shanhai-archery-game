'use strict';

/**
 * pkg_tavern/TavernVoiceSpriteManager.js
 * 《山海猎魂录》村口酒肆·单实例语音与氛围雪碧图管理器（0 KB 主包占用）
 * 严格遵循微信小游戏 10 声道硬上限锁：
 * - 全局最多复用唯一 1 路酒肆语音/喝彩通道（绝不创建第 2 路实例）
 * - 所有播放委托 AudioManager 统一受控池配额，严防穿透 10 路上限
 * - 100% 简体中文提示台词映射
 */

const AudioManager = require('../core/AudioManager');

const TAVERN_VOICE_CLIPS = Object.freeze({
  boss_open: { id: 'boss_open', cueSfx: 'tavern_cup_slam', startSec: 0.0, durationSec: 0.58, line: '掌柜落盅：听风辨骨，买定离手！' },
  hunter_taunt: { id: 'hunter_taunt', cueSfx: 'tavern_dice_shake', startSec: 0.0, durationSec: 0.60, line: '刀疤猎客：老子料这把必出豹子！' },
  lisan_whisper: { id: 'lisan_whisper', cueSfx: 'tavern_dice_hit', startSec: 0.0, durationSec: 0.42, line: '酒鬼李三：嘘……盅底骨音偏沉！' },
  win_cheer: { id: 'win_cheer', cueSfx: 'tavern_cheer', startSec: 0.0, durationSec: 0.75, line: '满堂喝彩：好耳力！彩头归少侠！' },
  lose_sigh: { id: 'lose_sigh', cueSfx: 'tavern_sigh', startSec: 0.0, durationSec: 0.68, line: '众人叹惋：差之毫厘，且饮杯酒再战！' }
});

let singletonInstance = null;

class TavernVoiceSpriteManager {
  constructor() {
    this.maxInstances = 1;
    this.activeClipId = '';
    this.lastPlayedMs = 0;
    this.playCount = 0;
  }

  playClip(clipKey, nowMs) {
    const clip = TAVERN_VOICE_CLIPS[clipKey];
    if (!clip) return { ok: false, reason: 'unknown_clip' };
    const ts = typeof nowMs === 'number' ? nowMs : Date.now();
    if (ts - this.lastPlayedMs < 140 && this.activeClipId === clip.id) {
      return { ok: false, reason: 'cooldown', clipId: clip.id };
    }
    this.activeClipId = clip.id;
    this.lastPlayedMs = ts;
    this.playCount += 1;
    // 严格复用 AudioManager 受控 SFX 池（绝不私自 wx.createInnerAudioContext 穿透 10 路硬顶）
    AudioManager.play(clip.cueSfx);
    return {
      ok: true,
      clipId: clip.id,
      line: clip.line,
      channelBudgetUsed: 1,
      playCount: this.playCount
    };
  }

  stop() {
    this.activeClipId = '';
  }

  getStatus() {
    return {
      maxInstances: 1,
      activeClipId: this.activeClipId,
      playCount: this.playCount
    };
  }
}

function getSharedTavernVoiceSprite() {
  if (!singletonInstance) {
    singletonInstance = new TavernVoiceSpriteManager();
  }
  return singletonInstance;
}

module.exports = {
  TAVERN_VOICE_CLIPS,
  TavernVoiceSpriteManager,
  getSharedTavernVoiceSprite
};
