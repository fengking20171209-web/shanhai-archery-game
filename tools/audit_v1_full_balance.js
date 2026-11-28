'use strict';

/**
 * 《山海猎魂录》v1.0 终极数值平衡审计（蒙特卡洛仿真）
 * 覆盖：1-30级四维、双防御60%硬上限、三宗九招32点守恒与通天塔首通保底
 */
const assert = require('assert');
const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const LootEngine = require('../core/LootEngine');
const MartialArts = require('../core/MartialArts');

function auditBalance() {
  console.log('--- 开始全维平衡仿真审计 ---');
  const SIM_ITERATIONS = 200;

  // 1. 属性与武艺守恒校验（MAX_LEVEL = 30，显式安全迭代护栏 <= 500）
  for (let i = 0; i < SIM_ITERATIONS; i += 1) {
    const save = SaveContract.createDefaultSave();
    save.progression.unlockedRealms.nightmare = true;
    const targetLvl = CharacterProgression.MAX_LEVEL;
    let guard = 0;
    while (save.progression.level < targetLvl) {
      guard += 1;
      if (guard > 500) {
        throw new Error(`Level-up loop exceeded safety guard (${guard}) at level ${save.progression.level}`);
      }
      CharacterProgression.grantExp(
        save,
        CharacterProgression.getExpRequiredForLevel(save.progression.level),
        { raw: true }
      );
    }
    assert.strictEqual(save.progression.level, 30);
    assert.strictEqual(CharacterProgression.validatePotentialInvariant(save).valid, true);
    const stats = SaveContract.computeEffectiveStats(save);
    assert(stats.maxHp > 0 && stats.atk > 0, '属性虚标检测失败');
    assert(stats.physReductionPct <= CharacterProgression.DEFENSE_HARD_CAP, '护体减伤超60%硬上限');
    assert(stats.elemResistPct <= CharacterProgression.DEFENSE_HARD_CAP, '玄元全抗超60%硬上限');

    save.statsRecord.defeatedBossIds = ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'];
    assert.strictEqual(MartialArts.computeTotalMartialPoints(save), MartialArts.MAX_MARTIAL_POINTS);
    assert.strictEqual(MartialArts.validateMartialInvariant(save).valid, true);
  }
  console.log('属性与武艺面板仿真校验: PASS');

  // 2. 通天塔首通暗金保底校验
  let legendaryGuarantees = 0;
  for (let i = 0; i < SIM_ITERATIONS; i += 1) {
    const drops = LootEngine.rollTowerSettlementLoot({
      floor10Cleared: true,
      floor10FirstCleared: false,
      floorReached: 10,
      runSeed: 1000 + i
    });
    if (Array.isArray(drops.equipments) && drops.equipments.some((e) => e.rarity === 'legendary')) {
      legendaryGuarantees += 1;
    }
  }
  assert.strictEqual(legendaryGuarantees, SIM_ITERATIONS, '首通暗金保底触发率异常');
  console.log('首通保底仿真校验: PASS');

  console.log('--- 所有平衡审计门禁已绿灯 ---');
}

try {
  auditBalance();
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
