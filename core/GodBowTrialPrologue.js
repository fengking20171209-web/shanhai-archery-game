/**
 * GodBowTrialPrologue.js
 * 《山海猎魂录》前 25 秒「上古神弓·满级爽射」买量承接首关控制器
 * 作用：
 *   - 取代枯燥的开屏 5 道具弹窗，让买量视频里的“满屏箭雨 + 破招碎甲 + 连爆三道暗金光柱”100% 变成前 25 秒真玩法
 *   - 全程锁血保底（气血最低锁在 25%，绝不让新手在前 25 秒挫败暴毙）
 *   - 丝滑衔接第 1 境正式狩猎，把新用户首局时长稳稳推过微信官方「累计 3 分钟 = 40% 广告金配赠」生死线
 */

const PROLOGUE_DURATION_SEC = 25.0;
const CLIMAX_BOSS_SPAWN_SEC = 14.0;

class GodBowTrialPrologue {
  constructor(saveData = {}) {
    this.completed = Boolean(saveData.prologueCompleted);
    this.active = false;
    this.elapsedSec = 0;
    this.bossSpawned = false;
    this.lootBurstTriggered = false;
    this.bannerText = '';
  }

  shouldTriggerOnBoot() {
    return !this.completed;
  }

  startTrial() {
    this.active = true;
    this.elapsedSec = 0;
    this.bossSpawned = false;
    this.lootBurstTriggered = false;
    this.bannerText = '【上古残魂附体】滑动拉弓，体验射日神弓满级万箭齐发！';
    return this.getTrialBuffSnapshot();
  }

  /**
   * 试用期赋予玩家的满级爽感数值（五连散射 + 无限妙手连珠 + 暴击破招放大）
   */
  getTrialBuffSnapshot() {
    if (!this.active) {
      return {
        isTrial: false,
        multiShotCount: 1,
        damageMultiplier: 1.0,
        infiniteGoldenReload: false,
        minHpFloorRatio: 0,
      };
    }
    return {
      isTrial: true,
      weaponTitle: '上古射日神弓·体验（30级神品）',
      multiShotCount: 5,
      damageMultiplier: 4.5,
      infiniteGoldenReload: true,
      minHpFloorRatio: 0.25,
    };
  }

  /**
   * 锁血保护：前 25 秒挨揍有受击反馈，但绝不掉到 25% 气血以下
   */
  clampTrialPlayerHp(nextHp, maxHp) {
    if (!this.active) return Math.max(0, nextHp);
    const floorHp = Math.ceil(maxHp * 0.25);
    return Math.max(floorHp, nextHp);
  }

  /**
   * 每帧推进首关高潮节点
   */
  update(dtSec, callbacks = {}) {
    if (!this.active) return null;
    this.elapsedSec += Math.max(0, dtSec);

    // 14s 召唤披甲巨熊进入破招高潮
    if (!this.bossSpawned && this.elapsedSec >= CLIMAX_BOSS_SPAWN_SEC) {
      this.bossSpawned = true;
      this.bannerText = '【凶兽压境】瞄准巨熊胸口红圈，一箭破甲爆神装！';
      if (typeof callbacks.onSpawnClimaxBear === 'function') {
        callbacks.onSpawnClimaxBear({
          monsterId: 'prologue_armored_bear',
          name: '披甲裂山熊',
          guaranteedTripleBeam: true,
        });
      }
    }

    // 25s 灵力耗尽，爆出三道暗金光柱并过渡回 1 级凡尘境主线
    if (this.elapsedSec >= PROLOGUE_DURATION_SEC) {
      return this.finishTrial(callbacks);
    }
    return { phase: 'running', elapsedSec: this.elapsedSec, bannerText: this.bannerText };
  }

  triggerClimaxLootBeams(callbacks = {}) {
    if (this.lootBurstTriggered) return [];
    this.lootBurstTriggered = true;
    const beams = [
      { id: 'beam_1', rarity: '暗金', label: '射日神弓残片·壹' },
      { id: 'beam_2', rarity: '暗金', label: '玄铁破甲箭囊' },
      { id: 'beam_3', rarity: '绝品', label: '百兽淬体丹' },
    ];
    if (typeof callbacks.onLootBeamBurst === 'function') {
      callbacks.onLootBeamBurst(beams);
    }
    return beams;
  }

  finishTrial(callbacks = {}) {
    const beams = this.triggerClimaxLootBeams(callbacks);
    this.active = false;
    this.completed = true;
    this.bannerText = '神弓灵力散尽化作凡弓——集齐山海兽魂，重铸射日神威！';

    const handoffPayload = {
      prologueCompleted: true,
      starterReward: {
        itemId: 'relic_sunbow_shard_1',
        name: '射日神弓残片·壹',
        qty: 1,
        rarity: '暗金',
        sourceGame: 'shanhai_archery',
      },
      beamsSpawned: beams.length,
      nextStageId: 'act1_stage1',
      transitionText: this.bannerText,
    };

    if (typeof callbacks.onTrialComplete === 'function') {
      callbacks.onTrialComplete(handoffPayload);
    }
    return handoffPayload;
  }
}

module.exports = { GodBowTrialPrologue, PROLOGUE_DURATION_SEC };
