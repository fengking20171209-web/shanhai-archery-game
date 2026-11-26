'use strict';

/**
 * 《山海猎魂录》v2.0 暗黑三周目养成 × 四大副业闭环 × 五幕宿命剧本 专项自动化单测
 * 覆盖 5 大硬断言组：
 * 断言 1：1-60 重升级潜能发放、四维自由加点衍生面板、古宝穿戴门槛拦截与洗髓易筋丹 100% 守恒退点 + 影子防篡改
 * 断言 2：三周目（凡尘 0% / 凶兽 -25% / 荒神 -50%）净抗性放大/减免计算、难度门禁锁与荒神境躯干玄甲元素涂矢破防比对
 * 断言 3：四大副业（垂钓灵珠入护身符+写矩阵、挖矿产陨铁重铸、烹饪御膳三局抗性+首尝永久加血幂等、炼金涂矢膏与洗髓丹）、射柳戏、今日山海三签与切后台计时挂起
 * 断言 4：五幕 15 主线任务全流转、全部台词与九杰证言 <= 32 字、零英文零敏感词、永久潜能/气血/全抗严防重复领取
 * 断言 5：v1.1.0 旧档无缝迁移至 v2.0、通天塔不周劫数契约（三段分身/玄甲护体）与联机周种子静默回退
 */

const assert = require('assert');
const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const CampProfessions = require('../core/CampProfessions');
const QuestEngine = require('../core/QuestEngine');
const Ballistics = require('../core/Ballistics');
const LootEngine = require('../core/LootEngine');
const TowerController = require('../core/TowerController');
const OnlineSeedSync = require('../core/OnlineSeedSync');
const DataRegistry = require('../core/DataRegistry');
const ReleaseConfig = require('../core/ReleaseConfig');

function makeMockWx(store) {
  return {
    __isPreviewShim: true,
    getStorageSync(key) {
      if (!Object.prototype.hasOwnProperty.call(store, key)) return '';
      return JSON.parse(JSON.stringify(store[key]));
    },
    setStorageSync(key, val) {
      store[key] = JSON.parse(JSON.stringify(val));
    },
    removeStorageSync(key) {
      delete store[key];
    },
    getOpenDataContext() {
      return {
        postMessage(msg) {
          store.__lastOpenDataMsg = msg;
        }
      };
    }
  };
}

function runAllV2Tests() {
  const store = {};
  global.wx = makeMockWx(store);
  const baseNow = 1795650000000;

  // =========================================================================
  // 断言 1：1-60 重升级潜能点发放、自由加点衍生面板、古宝穿戴门槛拦截、洗髓易筋丹 100% 守恒退点
  // =========================================================================
  const save = SaveContract.createDefaultSave();
  SaveContract.persistSave(save);

  // 解锁荒神境上限测试全 1-60 重平滑升级与封圣巅峰印记
  save.progression.unlockedRealms.nightmare = true;
  save.progression.unlockedRealms.hell = true;
  SaveContract.setDifficulty(save, 'hell');

  const baseStats = SaveContract.computeEffectiveStats(save);
  assert.strictEqual(baseStats.level, 1);
  assert.strictEqual(save.progression.unspentPoints, 0);

  // 检验三段经验曲线单调递增
  const expL1 = CharacterProgression.getExpRequiredForLevel(1);
  const expL20 = CharacterProgression.getExpRequiredForLevel(20);
  const expL21 = CharacterProgression.getExpRequiredForLevel(21);
  const expL41 = CharacterProgression.getExpRequiredForLevel(41);
  assert(expL1 > 0 && expL20 > expL1 && expL21 > expL20 && expL41 > expL21, 'Exp curve must be strictly increasing across 3 realms');

  // 升至 20 重（+19 * 5 = 95 点自由潜能）
  let safetyLoop = 0;
  while (save.progression.level < 20 && safetyLoop < 50) {
    const req = CharacterProgression.getExpRequiredForLevel(save.progression.level);
    CharacterProgression.grantExp(save, req, { raw: true });
    safetyLoop += 1;
  }
  assert.strictEqual(save.progression.level, 20);
  assert.strictEqual(save.progression.unspentPoints, 95, 'Level 20 must grant exactly 19 * 5 = 95 unspent points');

  // 尝试未达臂力 85 门槛时披挂【后羿落日弓】必须拦截
  const houyi = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_houyi_sun_bow');
  const kunlun = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_kunlun_frost_xbow');
  const baibu = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_baibu_quiver');
  const qingqiu = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_qingqiu_nine_tail_pendant');
  assert.strictEqual(houyi.requirements.bili, 85);
  assert.strictEqual(kunlun.requirements.shenshi, 80);
  assert.strictEqual(baibu.requirements.shenfa, 90);
  assert.strictEqual(qingqiu.requirements.shenshi, 75);

  save.bagEquipment.push(houyi);
  const blockedEquip = SaveContract.equipFromBag(save, houyi.instanceId, false);
  assert.strictEqual(blockedEquip.ok, false, 'Must block equipping Houyi Sun Bow when bili < 85');
  assert.strictEqual(blockedEquip.requirementUnmet, true);

  // 分配 70 点臂力（15 -> 85）、10 点身法（15 -> 25）、10 点根骨（15 -> 25）、5 点神识（15 -> 20）
  assert.strictEqual(CharacterProgression.allocateAttribute(save, 'bili', 70).ok, true);
  assert.strictEqual(CharacterProgression.allocateAttribute(save, 'shenfa', 10).ok, true);
  assert.strictEqual(CharacterProgression.allocateAttribute(save, 'gengu', 10).ok, true);
  assert.strictEqual(CharacterProgression.allocateAttribute(save, 'shenshi', 5).ok, true);
  assert.strictEqual(save.progression.unspentPoints, 0);
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(save).valid, true, 'Potential invariant must hold after allocation');

  // 达标后可成功披挂【后羿落日弓】
  const okEquip = SaveContract.equipFromBag(save, houyi.instanceId, false);
  assert.strictEqual(okEquip.ok, true, 'Should equip Houyi Sun Bow once bili reaches 85');
  const allocatedStats = SaveContract.computeEffectiveStats(save);
  assert(allocatedStats.atk > baseStats.atk + 100, 'Bili +70 and Houyi bow must significantly raise atk');
  assert(allocatedStats.drawSpeedBonus > baseStats.drawSpeedBonus, 'Shenfa must boost draw speed');
  assert(allocatedStats.weakspotScale > baseStats.weakspotScale, 'Shenfa must expand weakspot scale');
  assert(allocatedStats.maxHp >= baseStats.maxHp + 60, 'Gengu +10 must add +60 maxHp');
  assert(allocatedStats.qiCap >= baseStats.qiCap + 20, 'Shenshi +5 must add +20 qiCap');
  assert(allocatedStats.elemDmgBonus >= 0.059, 'Shenshi +5 must add +6% elemental damage');
  assert.strictEqual(allocatedStats.slotStates.mainHand.attrSealed, false);

  // 洗髓易筋丹 100% 无损退点 + 已穿戴古宝标红暂封（绝不强制吞装备）
  save.materials.item_xisui_pill = 1;
  const respecRes = CharacterProgression.respecAttributes(save);
  assert.strictEqual(respecRes.ok, true);
  assert.strictEqual(respecRes.refundedPoints, 95);
  assert.strictEqual(save.progression.unspentPoints, 95, 'Respec must return 100% of spent points');
  assert.strictEqual(save.progression.attrs.bili, 15);
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(save).valid, true);
  assert.strictEqual(save.equipped.mainHand.templateId, 'leg_houyi_sun_bow', 'Respec must NOT remove or swallow equipped legendary');
  const postRespecStats = SaveContract.computeEffectiveStats(save);
  assert.strictEqual(postRespecStats.slotStates.mainHand.attrSealed, true, 'Equipped legendary must be marked attrSealed after respec');
  assert(postRespecStats.slotStates.mainHand.sealReason.includes('臂力不足'), 'Seal reason must indicate insufficient attribute');
  assert.strictEqual(Boolean(postRespecStats.legendaryEffects.houyi_sun_burn_pierce), false, 'Attr-sealed legendary effect must be temporarily disabled');

  // 升至 60 重封顶后溢出历练转化为封圣巅峰印记（每 10000 +1% MF，上限 +30%）
  while (save.progression.level < 60) {
    const req = CharacterProgression.getExpRequiredForLevel(save.progression.level);
    CharacterProgression.grantExp(save, req, { raw: true });
  }
  assert.strictEqual(save.progression.level, 60);
  assert.strictEqual(save.progression.unspentPoints, 59 * 5, 'Level 60 must have 295 base points');
  CharacterProgression.grantExp(save, 350000, { raw: true });
  assert.strictEqual(save.progression.paragonPoints, 30, 'Paragon MF must cap at +30%');
  SaveContract.persistSave(save);

  // 防作弊：外部篡改未分配潜能点破坏守恒 -> 影子自动回滚
  const rawMainTamper = JSON.parse(JSON.stringify(store[ReleaseConfig.LOCAL_SAVE_KEY]));
  rawMainTamper.progression.unspentPoints = 9999;
  store[ReleaseConfig.LOCAL_SAVE_KEY] = rawMainTamper;
  const reloadedTamper = SaveContract.loadSave(baseNow + 2000);
  assert.strictEqual(reloadedTamper.progression.unspentPoints, 295, 'Tampered unspentPoints must rollback from shanhai_save_shadow_v1');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(reloadedTamper).valid, true);
  console.log('ASSERTION_1_PROGRESSION_ATTRS_GATE_RESPEC_ANTICHEAT: PASS');

  // =========================================================================
  // 断言 2：三周目净抗性计算、难度门禁与荒神境躯干玄甲元素涂矢破防比对
  // =========================================================================
  const resSave = SaveContract.createDefaultSave();
  // 默认 1 重未解锁凶兽境与荒神境
  assert.strictEqual(CharacterProgression.trySwitchDifficulty(resSave, 'nightmare').ok, false, 'Level 1 must not enter nightmare');
  assert.strictEqual(CharacterProgression.trySwitchDifficulty(resSave, 'hell').ok, false, 'Level 1 must not enter hell');

  // 凡尘 0% 惩罚：15 根骨 -> 自然抗性 3%
  const stNorm = SaveContract.computeEffectiveStats(resSave);
  assert.strictEqual(stNorm.resistPenalty, 0);
  assert.strictEqual(stNorm.netResist, 3);

  // 凶兽 -25% 惩罚：3 - 25 = -22% -> 受伤放大 1.22x
  resSave.progression.unlockedRealms.nightmare = true;
  SaveContract.setDifficulty(resSave, 'nightmare');
  const stNight = SaveContract.computeEffectiveStats(resSave);
  assert.strictEqual(stNight.resistPenalty, -25);
  assert.strictEqual(stNight.netResist, -22);
  assert(stNight.resistDamageMult > 1.20 && stNight.resistDamageMult <= 1.50, 'Negative resist must amplify damage taken');

  // 荒神 -50% 惩罚：3 - 50 = -47% -> 受伤放大 1.47x；堆叠御膳+永久+装备抗性可转正减伤（最高上限 +75%）
  resSave.progression.unlockedRealms.hell = true;
  SaveContract.setDifficulty(resSave, 'hell');
  const stHellNeg = SaveContract.computeEffectiveStats(resSave);
  assert.strictEqual(stHellNeg.resistPenalty, -50);
  assert.strictEqual(stHellNeg.netResist, -47);
  assert(stHellNeg.resistDamageMult >= 1.45);

  resSave.progression.permanentResistBonus = 10;
  SaveContract.applyNextRoundBuff(resSave, { teaId: 'dish_frost_turtle_broth', teaName: '寒潭玄龟汤', resistBonus: 45, tempMaxHpBonus: 40, remainingRounds: 3 });
  const stHellBuffed = SaveContract.computeEffectiveStats(resSave);
  assert.strictEqual(stHellBuffed.netResist, 8, '3 natural + 10 perm + 45 dish - 50 hell = +8% net resist');
  assert(stHellBuffed.resistDamageMult < 1.0, 'Positive net resist must mitigate incoming damage');

  // 荒神境躯干玄甲（torsoPhysImmune）在有无元素涂矢膏下的伤害比对
  const combatStats = { atk: 100, armorPen: 20, critBonus: 0, weakCritBonus: 0, bossDmgBonus: 0, elemDmgBonus: 0.24, legendaryEffects: {} };
  const dmgPhysTorso = Ballistics.computeHitDamage(combatStats, 10, 1.0, false, { torsoPhysImmune: true, hasElementalCoating: false });
  const dmgElemTorso = Ballistics.computeHitDamage(combatStats, 10, 1.0, false, { torsoPhysImmune: true, hasElementalCoating: true, elementalType: 'fire' });
  const dmgWeakspotPhys = Ballistics.computeHitDamage(combatStats, 10, 1.0, true, { torsoPhysImmune: true, hasElementalCoating: false });
  assert(dmgElemTorso >= dmgPhysTorso * 5, `Elemental coating (${dmgElemTorso}) must fully pierce 80% torso reduction (${dmgPhysTorso})`);
  assert(dmgWeakspotPhys > dmgPhysTorso * 8, 'Weakspot crit must bypass torso physical reduction');
  console.log('ASSERTION_2_THREE_REALMS_RESIST_AND_TORSO_IMMUNE: PASS');

  // =========================================================================
  // 断言 3：四大副业闭环、解锁门槛对齐、射柳戏、今日山海三签与切后台计时安全挂起
  // =========================================================================
  // 3.0 严验四大副业在未完成对应主线前均被拦截（act1_q1 挖矿 / act2_q1 垂钓 / act2_q2 烹饪 / act3_q1 炼金）
  const lockedProfSave = SaveContract.createDefaultSave();
  lockedProfSave.gold = 600;
  lockedProfSave.materials.meat_deer = 4;
  lockedProfSave.materials.fish_red_bream = 4;
  lockedProfSave.materials.herb_snake_gall = 4;
  assert.strictEqual(CampProfessions.isProfessionUnlocked(lockedProfSave, 'mining'), false);
  assert.strictEqual(CampProfessions.isProfessionUnlocked(lockedProfSave, 'fishing'), false);
  assert.strictEqual(CampProfessions.isProfessionUnlocked(lockedProfSave, 'cooking'), false);
  assert.strictEqual(CampProfessions.isProfessionUnlocked(lockedProfSave, 'alchemy'), false);
  assert.strictEqual(CampProfessions.createMiningSession(lockedProfSave, { nowMs: baseNow }).locked, true);
  assert.strictEqual(CampProfessions.createFishingSession(lockedProfSave, { nowMs: baseNow }).locked, true);
  assert.strictEqual(CampProfessions.createCookingSession(lockedProfSave, 'dish_roasted_venison', { nowMs: baseNow }).locked, true);
  assert.strictEqual(CampProfessions.createAlchemySession(lockedProfSave, 'coat_crimson_flame', { nowMs: baseNow }).locked, true);

  const profSave = SaveContract.createDefaultSave();
  profSave.gold = 600;
  profSave.progression.unlockedRealms.nightmare = true;
  profSave.progression.unlockedRealms.hell = true;
  CharacterProgression.prepareProgressionSignature(profSave);
  SaveContract.setDifficulty(profSave, 'hell');

  // 3A. 古渡垂钓：绿区保持 2.5 秒起竿 + 伴生灵珠入护身符专袋 + 写入 guofeng_matrix_save_v1
  const fishSess = CampProfessions.createFishingSession(profSave, { nowMs: baseNow });
  assert.strictEqual(fishSess.ok, true);
  fishSess.bobberPos = fishSess.zoneCenter;
  // 测试 onHide / onShow 挂起不流失剩余时间（含回拨时钟防负时间异常保护）
  CampProfessions.pauseSessionForHide(fishSess, baseNow + 1000);
  CampProfessions.resumeSessionFromShow(fishSess, baseNow + 61000);
  assert.strictEqual(fishSess.timeLeftSec, 35, 'onHide/onShow pause must not drain profession timer');
  CampProfessions.pauseSessionForHide(fishSess, baseNow + 61500);
  CampProfessions.resumeSessionFromShow(fishSess, baseNow + 50000);
  CampProfessions.stepFishingSession(fishSess, baseNow + 49000);
  assert(fishSess.timeLeftSec >= 0 && fishSess.timeLeftSec <= 35, 'Backward clock jump must never cause negative timer');
  for (let i = 0; i < 30; i += 1) {
    fishSess.holding = fishSess.bobberPos < fishSess.zoneCenter;
    CampProfessions.stepFishingSession(fishSess, baseNow + 61000 + i * 100, 0.1);
    if (fishSess.phase === 'caught') break;
  }
  assert.strictEqual(fishSess.phase, 'caught', 'Holding in green zone for >= 2.5s must catch fish');
  const catchRes = CampProfessions.resolveFishingCatch(profSave, fishSess, () => 0.1, baseNow + 65000);
  assert.strictEqual(catchRes.ok, true);
  assert(catchRes.pearl !== null, 'Fishing must award companion spirit pearl');
  assert(profSave.charms.smallEquipped.some((c) => c.charmId === catchRes.pearl.charmId), 'Spirit pearl must enter charm bag directly');
  const matrixNow = SaveContract.loadMatrixIceCellar();
  assert(matrixNow.some((r) => r.itemId === catchRes.fish.id && r.sourceGame === 'shanhai_archery'), 'Caught fish must write to guofeng_matrix_save_v1');
  assert(matrixNow.some((r) => r.itemId === 'bait_musk_liver' && r.sourceGame === 'shanhai_archery'), 'Musk bait must write to guofeng_matrix_save_v1');

  // 3B. 灵脉挖矿：光圈暴击 + 震山石鼠扣 3 秒 + 阶梯锻弓 + 破甲陨铁箭簇 + 不周陨铁重铸词条
  const mineSess = CampProfessions.createMiningSession(profSave, { nowMs: baseNow });
  mineSess.cells[0] = { idx: 0, kind: 'ore', oreId: 'ore_buzhou_meteor', oreName: '不周陨铁', color: '#bd93f9', ringRatio: 0.25, ttlSec: 0.6 };
  mineSess.cells[1] = { idx: 1, kind: 'mole', oreId: 'rock_mole', oreName: '震山石鼠', color: '#ff6b6b', ringRatio: 0.5, ttlSec: 1.0 };
  const critOreTap = CampProfessions.tapMiningCell(mineSess, 0);
  assert.strictEqual(critOreTap.isCrit, true);
  assert.strictEqual(critOreTap.qty, 2, 'Sweet ring tap must yield double ore');
  const timeBeforeMole = mineSess.timeLeftSec;
  const moleTap = CampProfessions.tapMiningCell(mineSess, 1);
  assert.strictEqual(moleTap.kind, 'mole');
  assert.strictEqual(mineSess.timeLeftSec, timeBeforeMole - 3, 'Mole tap must deduct 3 seconds');
  CampProfessions.finishMiningSession(profSave, mineSess);
  assert(profSave.materials.ore_buzhou_meteor >= 2);

  profSave.materials.ore_cold_iron = 8;
  profSave.materials.ore_crimson_copper = 4;
  const bow20 = CampProfessions.forgeSteppedBow(profSave, 'bow_step_20');
  assert.strictEqual(bow20.ok, true);
  const meteorArr = CampProfessions.craftMeteorPierceArrows(profSave, 1);
  assert.strictEqual(meteorArr.ok, true);
  assert(profSave.materials.arrow_meteor_pierce >= 12);

  const rareToReforge = LootEngine.generateEquipmentByRarity('rare', 'hell');
  profSave.bagEquipment.push(rareToReforge);
  const reforgeRes = CampProfessions.reforgeEquipmentAffixes(profSave, rareToReforge.instanceId, () => 0.42);
  assert.strictEqual(reforgeRes.ok, true);
  assert.strictEqual(rareToReforge.reforgeCount, 1);

  // 校验古宝多次重铸不无限叠加基础属性
  const legToReforge = LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_houyi_sun_bow');
  const origLegAtk = legToReforge.stats.atk;
  profSave.bagEquipment.push(legToReforge);
  profSave.materials.ore_buzhou_meteor = 5;
  CampProfessions.reforgeEquipmentAffixes(profSave, legToReforge.instanceId, () => 0.15);
  CampProfessions.reforgeEquipmentAffixes(profSave, legToReforge.instanceId, () => 0.15);
  CampProfessions.reforgeEquipmentAffixes(profSave, legToReforge.instanceId, () => 0.15);
  assert(legToReforge.stats.atk <= origLegAtk + 40, 'Repeated legendary reforge must derive from immutable baseStats and never infinitely inflate');

  // 3C. 御膳烹饪：跨局抗性 + 首尝极品名菜永久 +10 气血严格幂等防刷
  profSave.materials.meat_deer = 4;
  profSave.materials.fish_red_bream = 4;
  const hpBeforeCook = profSave.progression.permanentHpBonus;
  const cook1 = CampProfessions.createCookingSession(profSave, 'dish_roasted_venison');
  const cookOut1 = CampProfessions.finishCookingSession(profSave, cook1, { forceMaster: true });
  assert.strictEqual(cookOut1.ok, true);
  assert.strictEqual(cookOut1.firstTasteHpAdded, 10, 'First master taste must add +10 permanent maxHp');
  assert.strictEqual(profSave.progression.permanentHpBonus, hpBeforeCook + 10);

  // 重复做出同一道极品名菜绝不二次增加永久气血
  const cook2 = CampProfessions.createCookingSession(profSave, 'dish_roasted_venison');
  const cookOut2 = CampProfessions.finishCookingSession(profSave, cook2, { forceMaster: true });
  assert.strictEqual(cookOut2.ok, true);
  assert.strictEqual(cookOut2.firstTasteHpAdded, 0, 'Repeated master taste of same dish must be idempotent (0 extra permanent HP)');
  assert.strictEqual(profSave.progression.permanentHpBonus, hpBeforeCook + 10);

  const eatRes = CampProfessions.consumeCookedDish(profSave, 'dish_roasted_venison', SaveContract.applyNextRoundBuff);
  assert.strictEqual(eatRes.ok, true);
  assert.strictEqual(profSave.nextRoundBuff.remainingRounds, 3);
  assert.strictEqual(profSave.nextRoundBuff.resistBonus, 25);

  // 3D. 本草炼金：八卦丹炉寒热四转凝丹 -> 赤焰涂矢膏 & 洗髓易筋丹
  profSave.materials.herb_snake_gall = 2;
  profSave.materials.herb_bear_gall = 2;
  const alcSess = CampProfessions.createAlchemySession(profSave, 'coat_crimson_flame');
  assert.strictEqual(alcSess.ok, true);
  assert.strictEqual(CampProfessions.actAlchemyCauldron(alcSess, 'fan').matched, true);
  assert.strictEqual(CampProfessions.actAlchemyCauldron(alcSess, 'dew').matched, true);
  assert.strictEqual(CampProfessions.actAlchemyCauldron(alcSess, 'fan').matched, true);
  assert.strictEqual(CampProfessions.actAlchemyCauldron(alcSess, 'dew').completed, true);
  const alcOut = CampProfessions.finishAlchemySession(profSave, alcSess);
  assert.strictEqual(alcOut.ok, true);
  assert(profSave.materials.coat_crimson_flame >= 1);

  const coatRes = CampProfessions.applyElementalCoating(profSave, 'coat_crimson_flame');
  assert.strictEqual(coatRes.ok, true);
  assert.strictEqual(coatRes.activeCoating.charges, 12);

  // 炼制洗髓易筋丹
  const xisuiSess = CampProfessions.createAlchemySession(profSave, 'item_xisui_pill');
  const xisuiOut = CampProfessions.finishAlchemySession(profSave, xisuiSess);
  assert.strictEqual(xisuiOut.ok, true);
  assert(profSave.materials.item_xisui_pill >= 1);

  // 3E. 每日 90 秒射柳戏 + 今日山海三签幂等领赏
  const willow = CampProfessions.createWillowArcherySession(profSave, baseNow);
  assert.strictEqual(willow.arrowsLeft, 5);
  assert.strictEqual(CampProfessions.shootWillowTarget(profSave, willow, 0, { forceHit: true, nowMs: baseNow }).hit, true);
  assert.strictEqual(CampProfessions.shootWillowTarget(profSave, willow, 1, { forceHit: true, nowMs: baseNow }).hit, true);
  const wClear = CampProfessions.shootWillowTarget(profSave, willow, 2, { forceHit: true, nowMs: baseNow });
  assert.strictEqual(wClear.cleared, true);

  CampProfessions.recordDailyLotProgress(profSave, 'lot_weakspot', 8, baseNow);
  const lotClaim1 = CampProfessions.claimDailyThreeLotsReward(profSave, baseNow);
  assert.strictEqual(lotClaim1.ok, true, 'Daily three lots must claim once all 3 goals complete');
  const lotClaim2 = CampProfessions.claimDailyThreeLotsReward(profSave, baseNow);
  assert.strictEqual(lotClaim2.ok, false, 'Daily three lots must prevent double claim');
  console.log('ASSERTION_3_FOUR_PROFESSIONS_WILLOW_DAILY_LOTS: PASS');

  // =========================================================================
  // 断言 4：五幕 15 主线任务流转、162 条台词 <= 32 字、零英文零敏感词、9 名士全覆盖、双段对白与永久奖励幂等
  // =========================================================================
  const qData = DataRegistry.getQuests();
  assert.strictEqual(qData.acts.length, 5, 'Must have exactly 5 acts');
  assert.strictEqual(qData.quests.length, 15, 'Must have exactly 15 mainline quests');

  const sensitiveWords = [
    '鲜' + '血淋漓', '碎' + '尸', '断' + '肢', '杀' + '戮', '邪' + '教', '活人' + '献祭', '鬼魂' + '索命',
    '恶' + '魔', '地' + '狱', '屠' + '户', '流' + '血', '扣' + '血', '血' + '量', '飙' + '血', '斩' + '首', '血' + '浆', '虐' + '杀',
    '阁' + '下', '击' + '杀'
  ];
  let checkedLineCount = 0;
  const checkCleanLine = (str, label) => {
    assert(typeof str === 'string' && str.length > 0, `Empty line at ${label}`);
    assert(!/[A-Za-z]/.test(str), `English letter found in Chinese line at ${label}: ${str}`);
    for (const sw of sensitiveWords) {
      assert(!str.includes(sw), `Forbidden word '${sw}' found at ${label}: ${str}`);
    }
    assert(str.length <= 32, `Dialogue line exceeds 32 chars (${str.length}) at ${label}: ${str}`);
    checkedLineCount += 1;
  };

  const mainQuestNpcSet = new Set();
  for (const q of qData.quests) {
    mainQuestNpcSet.add(q.npcId);
    assert(!q.objectiveText.includes('击' + '杀') && !q.objectiveText.includes('阁' + '下'), `Quest ${q.id} objectiveText non-compliant`);
    assert(Array.isArray(q.introLines) && q.introLines.length === 3, `Quest ${q.id} must have exactly 3 introLines`);
    assert(Array.isArray(q.choices) && q.choices.length === 2, `Quest ${q.id} must have exactly 2 choices`);
    assert(Array.isArray(q.outroLines) && q.outroLines.length === 2, `Quest ${q.id} must have exactly 2 outroLines`);
    assert(q.dialogue && Array.isArray(q.dialogue.lines) && q.dialogue.lines.length === 3, `Quest ${q.id} must keep backward-compatible dialogue.lines`);
    q.introLines.forEach((ln, idx) => checkCleanLine(ln, `${q.id}.introLines[${idx}]`));
    q.choices.forEach((ch, idx) => {
      assert(typeof ch.tag === 'string' && ch.tag.length > 0, `Quest ${q.id}.choices[${idx}] missing tag`);
      checkCleanLine(ch.text, `${q.id}.choices[${idx}].text`);
      checkCleanLine(ch.reply, `${q.id}.choices[${idx}].reply`);
    });
    q.outroLines.forEach((ln, idx) => checkCleanLine(ln, `${q.id}.outroLines[${idx}]`));
  }

  // 验证 9 位驻守名士 100% 覆盖主线 + 3 阶段证言（共 27 句，合计 162 句）
  const expectedNineNpcs = [
    'su_yueniang', 'tieshou_laohu', 'bai_zhi', 'shen_qingming', 'river_fisher',
    'zheng_paoding', 'lu_qingzhou', 'xiao_hanyi', 'qingqiu_fox'
  ];
  for (const nid of expectedNineNpcs) {
    assert(mainQuestNpcSet.has(nid), `NPC ${nid} must appear as main quest giver`);
    const entry = qData.npcTestimonies[nid];
    assert(entry, `Missing npcTestimonies for ${nid}`);
    for (const stg of ['stage1_arrival', 'stage2_truth', 'stage3_endgame']) {
      assert(Array.isArray(entry[stg]) && entry[stg].length === 1,
        `NPC ${nid}.${stg} must have 1 finalized testimony line`);
      entry[stg].forEach((ln, idx) => checkCleanLine(ln, `npcTestimonies.${nid}.${stg}[${idx}]`));
    }
  }
  assert.strictEqual(checkedLineCount, 162, `Must verify all 162 finalized narrative lines (got ${checkedLineCount})`);

  // 核对关键纠偏任务绑定：act2_q2 郑庖丁【庖丁寻珍】、act5_q2 青丘灵狐【九尾窥天】(50重)
  const qAct2Q2 = QuestEngine.getQuestById('act2_q2');
  assert.strictEqual(qAct2Q2.npcId, 'zheng_paoding');
  assert.strictEqual(qAct2Q2.title, '庖丁寻珍');
  assert.strictEqual(qAct2Q2.rewards.materials.dish_warm_cold_soup, 2);
  const qAct5Q2 = QuestEngine.getQuestById('act5_q2');
  assert.strictEqual(qAct5Q2.npcId, 'qingqiu_fox');
  assert.strictEqual(qAct5Q2.title, '九尾窥天');
  assert.strictEqual(qAct5Q2.requiredLevel, 50);

  // 全流程通关 15 个主线任务：校验双段触发（接取 introSeen -> 领奖 outroLines）、白芷免费洗髓特权、四大副业依次解锁与永久奖励严防重复领取
  const qSave = SaveContract.createDefaultSave();
  qSave.progression.level = 60;
  qSave.progression.unspentPoints = 59 * 5;
  CharacterProgression.prepareProgressionSignature(qSave);

  for (const q of qData.quests) {
    const introDlg = QuestEngine.getQuestIntroDialog(qSave, q.id);
    assert.strictEqual(introDlg.introLines.length, 3);
    const seenRes = QuestEngine.markQuestIntroSeen(qSave, q.id, 0);
    assert.strictEqual(seenRes.ok, true);
    assert.strictEqual(seenRes.introSeen, true);

    const claimRes = QuestEngine.claimQuestReward(qSave, q.id, 0, { forceComplete: true });
    assert.strictEqual(claimRes.ok, true, `Quest ${q.id} claim must succeed`);
    assert(Array.isArray(claimRes.outroLines) && claimRes.outroLines.length === 2, `Quest ${q.id} claim must return 2 outroLines`);

    if (q.id === 'act1_q1') assert.strictEqual(CampProfessions.isProfessionUnlocked(qSave, 'mining'), true);
    if (q.id === 'act2_q1') assert.strictEqual(CampProfessions.isProfessionUnlocked(qSave, 'fishing'), true);
    if (q.id === 'act2_q2') {
      assert.strictEqual(CampProfessions.isProfessionUnlocked(qSave, 'cooking'), true);
      assert.strictEqual(qSave.materials.dish_warm_cold_soup, 2);
      const eatWarm = CampProfessions.consumeCookedDish(qSave, 'dish_warm_cold_soup', SaveContract.applyNextRoundBuff);
      assert.strictEqual(eatWarm.ok, true);
    }
    if (q.id === 'act3_q1') assert.strictEqual(CampProfessions.isProfessionUnlocked(qSave, 'alchemy'), true);

    const dupRes = QuestEngine.claimQuestReward(qSave, q.id, 0, { forceComplete: true });
    assert.strictEqual(dupRes.ok, false, `Quest ${q.id} duplicate claim MUST be blocked`);
    assert.strictEqual(dupRes.code, 'already_claimed');
  }

  // 验证白芷免费洗髓特权（来自 act1_q2）守恒退点且不消耗洗髓丹，用完后再退才消耗洗髓丹
  assert.strictEqual(qSave.progression.freeRespecRemaining, 1, 'act1_q2 must grant exactly 1 Bai Zhi free respec privilege');
  const allocBeforeFree = CharacterProgression.allocateAttribute(qSave, 'bili', 20);
  assert.strictEqual(allocBeforeFree.ok, true);
  const pillsBeforeFree = qSave.materials.item_xisui_pill || 0;
  const freeRespecOut = CharacterProgression.respecAttributes(qSave);
  assert.strictEqual(freeRespecOut.ok, true);
  assert.strictEqual(freeRespecOut.usedFreeRespec, true);
  assert.strictEqual(qSave.progression.freeRespecRemaining, 0);
  assert.strictEqual(qSave.materials.item_xisui_pill || 0, pillsBeforeFree, 'Free respec must NOT consume xisui pill');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(qSave).valid, true);
  assert.strictEqual(qSave.progression.unspentPoints, 59 * 5 + 15);

  assert.strictEqual(qSave.progression.permanentQuestPoints, 15, 'Total permanent quest potential points must equal exactly +15');
  assert.strictEqual(qSave.progression.unspentPoints, 59 * 5 + 15, 'Level 60 + 15 quests must equal 310 max potential points');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(qSave).valid, true);
  assert.strictEqual(qSave.progression.permanentHpBonus, 20, 'Act2 Q3 must grant exactly +20 permanent maxHp');
  assert.strictEqual(qSave.progression.permanentResistBonus, 10, 'Act3 Q2 must grant exactly +10% permanent allResist');
  assert.strictEqual(qSave.progression.permanentMfBonus, 15, 'Act5 Q2 must grant +15% permanent MF');
  assert.strictEqual(qSave.progression.coatingChargeBonusPct, 0.25, 'Act5 Q1 must grant +25% coating charges');
  assert.strictEqual(qSave.progression.titleUnlocked, true);
  assert.strictEqual(qSave.progression.titleName, '山海封圣·守山神羿');
  assert.strictEqual(qSave.quests.storyStage, 'stage3_endgame');

  // 验证 act5_q1 完成后涂矢膏可用箭数 +25%（12 -> 15）
  qSave.materials.coat_crimson_flame = 1;
  const boostedCoat = CampProfessions.applyElementalCoating(qSave, 'coat_crimson_flame');
  assert.strictEqual(boostedCoat.activeCoating.charges, 15, 'After act5_q1, elemental coating charges must boost +25% (12 -> 15)');
  console.log('ASSERTION_4_FIVE_ACTS_15_QUESTS_COPY_AND_IDEMPOTENT_REWARDS: PASS');

  // =========================================================================
  // 断言 5：v1.1.0 旧档无缝迁移、通天塔不周劫数（三段分身）与联机周种子静默兜底
  // =========================================================================
  const legacyStore = {
    [ReleaseConfig.LOCAL_SAVE_KEY]: {
      schemaVersion: '1.0.0',
      heroId: 'heroine_archer',
      difficulty: 'nightmare',
      gold: 1357,
      arrows: 64,
      essence: 18,
      newbieGiftClaimed: true,
      statsRecord: {
        roundsPlayed: 12,
        bossesDefeated: 3,
        defeatedBossIds: ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'],
        act1Stage3FirstCleared: true
      }
    }
  };
  global.wx = makeMockWx(legacyStore);
  const v2Migrated = SaveContract.loadSave(baseNow + 90000);
  assert.strictEqual(v2Migrated.schemaVersion, '2.0.0');
  assert.strictEqual(v2Migrated.gold, 1357);
  assert.strictEqual(v2Migrated.arrows, 64);
  assert.strictEqual(v2Migrated.progression.level, 1);
  assert.strictEqual(v2Migrated.progression.unlockedRealms.nightmare, true, 'Legacy nightmare save must keep nightmare unlocked');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(v2Migrated).valid, true);
  const reVerifyProg = SaveContract.verifyProgressionIntegrity(v2Migrated);
  assert.strictEqual(reVerifyProg.tampered, false, 'v1.1.0 -> v2.0 migration must NOT false-trigger tamper');

  // 通天塔「不周劫数」10 劫契约（朔风乱流 3 + 幻影迷踪 4 + 玄甲护体 3 = 10 劫）与三段分身（80% / 55% / 30%）
  v2Migrated.tower.floor10FirstCleared = true;
  SaveContract.persistSave(v2Migrated);
  const fullContracts = { wind_turbulence: true, phantom_mirror: true, iron_shell: true };
  assert.strictEqual(TowerController.computeTowerJieDu(fullContracts), 10);
  const tSessRes = TowerController.createTowerSession(v2Migrated, {
    startFloor: 10,
    startPhase: 'floor10_phase2',
    contracts: fullContracts,
    nowMs: baseNow + 91000
  });
  assert.strictEqual(tSessRes.ok, true);
  assert.strictEqual(tSessRes.session.jieDu, 10);
  const fakeTrueBoss = { active: true, isClone: false, canSummonClone: true, maxHp: 2680, hp: Math.floor(2680 * 0.79), x: 120, y: 300 };
  const c80 = TowerController.checkBaalCloneTrigger(tSessRes.session, fakeTrueBoss, 0.1, 390, 844);
  assert(c80 && c80.isClone, 'Phantom mirror contract must trigger 1st clone at <= 80% HP');
  tSessRes.session.cloneBoss = null;
  fakeTrueBoss.hp = Math.floor(2680 * 0.54);
  const c55 = TowerController.checkBaalCloneTrigger(tSessRes.session, fakeTrueBoss, 0.1, 390, 844);
  assert(c55 && c55.isClone, 'Phantom mirror contract must trigger 2nd clone at <= 55% HP');
  tSessRes.session.cloneBoss = null;
  fakeTrueBoss.hp = Math.floor(2680 * 0.29);
  const c30 = TowerController.checkBaalCloneTrigger(tSessRes.session, fakeTrueBoss, 0.1, 390, 844);
  assert(c30 && c30.isClone, 'Phantom mirror contract must trigger 3rd clone at <= 30% HP');

  // 轻联机周种子静默回退与开放数据域仅报匿名数值
  let syncRes = null;
  OnlineSeedSync.syncWeeklyConfig({ nowMs: baseNow }, (r) => { syncRes = r; });
  assert.strictEqual(syncRes.ok, true);
  assert.strictEqual(syncRes.fallback, true);
  assert(syncRes.data.weeklySeed > 0);
  const odRes = OnlineSeedSync.postOpenDataScore(v2Migrated, 420);
  assert.strictEqual(odRes.posted, true);
  assert.deepStrictEqual(Object.keys(odRes.payload).sort(), ['maxJieDu', 'maxLevel', 'maxTowerFloor', 'weeklyBestScore']);
  console.log('ASSERTION_5_V110_MIGRATION_TOWER_JIEDU_ONLINE_SEED: PASS');

  delete global.wx;
  console.log('ALL_V2_DIABLO_SYSTEMS_TESTS_PASS');
}

runAllV2Tests();
