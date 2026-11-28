'use strict';

/**
 * 《山海猎魂录》V1.0 核心养成、武艺心法、立体攻防、养肝减负与五幕剧本专项自动化单测
 * 覆盖 9 大硬断言组：
 * 断言 1：1-30 级（凡尘境 1-15 / 凶兽境 16-30）升级潜能、四维加点、穿装门槛、洗髓守恒与影子防篡改
 * 断言 2：V1.0 双境抗性惩罚（凡尘 0% / 凶兽 -25%，封存荒神境）、护体减伤与玄元全抗 60% 硬上限及正向元素克制
 * 断言 3：四大副业（垂钓灵珠入护身符+写矩阵、挖矿产陨铁重铸、烹饪御膳三局抗性+首尝永久加血幂等、炼金涂矢膏与洗髓丹）、射柳戏、今日山海三签与切后台计时挂起
 * 断言 4：五幕 15 主线任务全流转（30 级封顶无死锁门槛）、全部台词与九杰证言 <= 32 字、零英文零敏感词、永久奖励防重领
 * 断言 5：v1.1.0 旧档无缝迁移、通天塔不周劫数契约（三段分身/玄甲护体）与联机周种子静默回退
 * 断言 6：乾坤大箱 120 格存取/直接披挂/加锁防误拆/自动理箱持久化 + 通天塔 15 级解锁
 * 断言 7：武艺心法（三宗九招、满级 32 点守恒、单技 10 重上限、猎金洗髓重置、20 级大招槽解锁）
 * 断言 8：立体飞行弹幕拦截与蓄力红圈「破招！」、探囊换箭 65%–85% 金区【妙手连珠】
 * 断言 9：养肝三件套（首领通关解锁巡山托管、凡品自动熔炉、篝火巡猎离线 12 小时封顶与幂等领取）
 */

const assert = require('assert');
const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const MartialArts = require('../core/MartialArts');
const CampProfessions = require('../core/CampProfessions');
const QuestEngine = require('../core/QuestEngine');
const Ballistics = require('../core/Ballistics');
const BossAI = require('../core/BossAI');
const HuntController = require('../core/HuntController');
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
  const baseNow = Date.now();

  // =========================================================================
  // 断言 1：1-30 级升级潜能点发放、自由加点衍生面板、古宝穿戴门槛拦截、洗髓易筋丹 100% 守恒退点
  // =========================================================================
  assert.strictEqual(CharacterProgression.MAX_LEVEL, 30, 'V1.0 MAX_LEVEL must be 30');
  assert.strictEqual(CharacterProgression.DEFENSE_HARD_CAP, 60, 'V1.0 defense hard cap must be 60%');
  assert.strictEqual(CharacterProgression.DIFFICULTY_PROFILES.normal.levelMax, 15, 'Normal realm max level must be 15');
  assert.strictEqual(CharacterProgression.DIFFICULTY_PROFILES.nightmare.levelMin, 16, 'Nightmare realm min level must be 16');
  assert.strictEqual(CharacterProgression.DIFFICULTY_PROFILES.nightmare.levelMax, 30, 'Nightmare realm max level must be 30');

  const save = SaveContract.createDefaultSave();
  SaveContract.persistSave(save);

  // 解锁凶兽境上限测试全 1-30 级平滑升级与封圣巅峰印记
  save.progression.unlockedRealms.nightmare = true;
  SaveContract.setDifficulty(save, 'nightmare');

  const baseStats = SaveContract.computeEffectiveStats(save);
  assert.strictEqual(baseStats.level, 1);
  assert.strictEqual(save.progression.unspentPoints, 0);

  // 检验 V1.0 1-30 级两段经验曲线单调递增
  const expL1 = CharacterProgression.getExpRequiredForLevel(1);
  const expL15 = CharacterProgression.getExpRequiredForLevel(15);
  const expL16 = CharacterProgression.getExpRequiredForLevel(16);
  const expL29 = CharacterProgression.getExpRequiredForLevel(29);
  assert(expL1 > 0 && expL15 > expL1 && expL16 > expL15 && expL29 > expL16, 'Exp curve must be strictly increasing across 1-30');

  // 升至 20 级（+19 * 5 = 95 点自由潜能），带显式安全迭代护栏（>500 直接抛错快速失败）
  let guard20 = 0;
  while (save.progression.level < 20) {
    guard20 += 1;
    if (guard20 > 500) throw new Error('Level 20 loop exceeded safety guard');
    const req = CharacterProgression.getExpRequiredForLevel(save.progression.level);
    CharacterProgression.grantExp(save, req, { raw: true });
  }
  assert.strictEqual(save.progression.level, 20);
  assert.strictEqual(save.progression.unspentPoints, 95, 'Level 20 must grant exactly 19 * 5 = 95 unspent points');

  // 尝试未达臂力 85 门槛时披挂【后羿落日弓】必须拦截
  const houyi = LootEngine.generateEquipmentByRarity('legendary', 'nightmare', 'leg_houyi_sun_bow');
  const kunlun = LootEngine.generateEquipmentByRarity('legendary', 'nightmare', 'leg_kunlun_frost_xbow');
  const baibu = LootEngine.generateEquipmentByRarity('legendary', 'nightmare', 'leg_baibu_quiver');
  const qingqiu = LootEngine.generateEquipmentByRarity('legendary', 'nightmare', 'leg_qingqiu_nine_tail_pendant');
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

  // 升至 30 级封顶后溢出历练转化为封圣巅峰印记（每 10000 +1% MF，上限 +30%）
  let guard30 = 0;
  while (save.progression.level < CharacterProgression.MAX_LEVEL) {
    guard30 += 1;
    if (guard30 > 500) throw new Error('Level 30 loop exceeded safety guard');
    const req = CharacterProgression.getExpRequiredForLevel(save.progression.level);
    CharacterProgression.grantExp(save, req, { raw: true });
  }
  assert.strictEqual(save.progression.level, 30);
  assert.strictEqual(save.progression.unspentPoints, 29 * 5, 'Level 30 must have 145 base points');
  CharacterProgression.grantExp(save, 350000, { raw: true });
  assert.strictEqual(save.progression.paragonPoints, 30, 'Paragon MF must cap at +30%');
  SaveContract.persistSave(save);

  // 防作弊：外部篡改未分配潜能点破坏守恒 -> 影子自动回滚
  const rawMainTamper = JSON.parse(JSON.stringify(store[ReleaseConfig.LOCAL_SAVE_KEY]));
  rawMainTamper.progression.unspentPoints = 9999;
  store[ReleaseConfig.LOCAL_SAVE_KEY] = rawMainTamper;
  const reloadedTamper = SaveContract.loadSave(baseNow + 2000);
  assert.strictEqual(reloadedTamper.progression.unspentPoints, 145, 'Tampered unspentPoints must rollback from shanhai_save_shadow_v1');
  assert.strictEqual(CharacterProgression.validatePotentialInvariant(reloadedTamper).valid, true);
  console.log('ASSERTION_1_PROGRESSION_ATTRS_GATE_RESPEC_ANTICHEAT: PASS');

  // =========================================================================
  // 断言 2：V1.0 双境（凡尘 1-15 / 凶兽 16-30，封存第三境）、双防御 60% 硬上限与正向元素克制
  // =========================================================================
  const resSave = SaveContract.createDefaultSave();
  // 默认 1 级未解锁凶兽境；V1.0 首发封存第三境（hiddenInV1）
  assert.strictEqual(CharacterProgression.isDifficultyVisibleInV1('normal'), true);
  assert.strictEqual(CharacterProgression.isDifficultyVisibleInV1('nightmare'), true);
  assert.strictEqual(CharacterProgression.isDifficultyVisibleInV1('hell'), false, 'Third realm must be sealed/hidden in V1.0');
  assert.strictEqual(CharacterProgression.trySwitchDifficulty(resSave, 'nightmare').ok, false, 'Level 1 must not enter nightmare');
  assert.strictEqual(CharacterProgression.trySwitchDifficulty(resSave, 'hell').ok, false, 'Sealed realm must stay locked in V1.0');

  // 凡尘 0% 惩罚：15 根骨 -> 自然抗性 3%
  const stNorm = SaveContract.computeEffectiveStats(resSave);
  assert.strictEqual(stNorm.resistPenalty, 0);
  assert.strictEqual(stNorm.netResist, 3);
  assert.strictEqual(stNorm.elemResistPct, 3);

  // 凶兽 -25% 惩罚：3 - 25 = -22% -> 受伤放大 1.22x
  resSave.progression.unlockedRealms.nightmare = true;
  SaveContract.setDifficulty(resSave, 'nightmare');
  const stNight = SaveContract.computeEffectiveStats(resSave);
  assert.strictEqual(stNight.resistPenalty, -25);
  assert.strictEqual(stNight.netResist, -22);
  assert(stNight.resistDamageMult > 1.20 && stNight.resistDamageMult <= 1.50, 'Negative resist must amplify damage taken');

  // 堆叠高根骨 + 装备护体/抗性 + 御膳 + 永久抗性：验证【护体减伤】与【玄元全抗】均严格 60% 硬封顶（受伤倍率 >= 0.40）
  resSave.progression.permanentResistBonus = 40;
  SaveContract.applyNextRoundBuff(resSave, { teaId: 'dish_frost_turtle_broth', teaName: '寒潭玄龟汤', resistBonus: 45, tempMaxHpBonus: 40, remainingRounds: 3 });
  const cappedDerived = CharacterProgression.computeDerivedFromProgression(resSave, {
    equipResist: 90,
    equipPhysReduction: 95,
    buffResist: 45,
    buffPhysReduction: 40
  });
  assert.strictEqual(cappedDerived.physReductionPct, 60, 'Physical reduction must hard-cap at 60%');
  assert.strictEqual(cappedDerived.elemResistPct, 60, 'Elemental resist must hard-cap at 60%');
  assert.strictEqual(cappedDerived.physDamageMult, 0.40, 'Physical damage mult must floor at 0.40');
  assert.strictEqual(cappedDerived.resistDamageMult, 0.40, 'Elemental resist damage mult must floor at 0.40');

  // 正向元素与穿甲克制 + 破除石肤/前排物抗（彻底废除 100% 免疫）
  const combatStats = { atk: 100, armorPen: 12, critBonus: 0, weakCritBonus: 0, bossDmgBonus: 0, elemDmgBonus: 0.24, legendaryEffects: {} };
  const fireVsSnow = Ballistics.computeElementalCounter({ elementalType: 'fire', actId: 'snow_peak', elementAffinity: 'ice' });
  const iceVsTelegraph = Ballistics.computeElementalCounter({ elementalType: 'ice', actId: 'forest_mist', isTelegraphing: true });
  const pierceVsPoison = Ballistics.computeElementalCounter({ isArmorPierce: true, actId: 'shennong_gorge', isPoisonBug: true });
  assert.strictEqual(fireVsSnow.dmgMult, 1.3, 'Fire must deal +30% vs snow/ice');
  assert.strictEqual(iceVsTelegraph.breakMult, 1.3, 'Ice must grant +30% break efficiency vs forest/telegraph');
  assert.strictEqual(pierceVsPoison.dmgMult, 1.25, 'Armor pierce must deal +25% vs poison/gorge');

  const dmgPhysStone = Ballistics.computeHitDamage(combatStats, 10, 1.0, false, { hasStoneSkin: true, targetPhysResistPct: 35 });
  const dmgFireSnowStone = Ballistics.computeHitDamage(combatStats, 10, 1.0, false, { hasStoneSkin: true, targetPhysResistPct: 35, elementalType: 'fire', actId: 'snow_peak' });
  const dmgWeakspot = Ballistics.computeHitDamage(combatStats, 10, 1.0, true, { hasStoneSkin: true });
  assert(dmgPhysStone > 0, 'Physical attack must never be 100% immune');
  assert(dmgFireSnowStone > dmgPhysStone * 2, `Elemental counter (${dmgFireSnowStone}) must vastly outperform resisted physical hit (${dmgPhysStone})`);
  assert(dmgWeakspot > dmgPhysStone * 2, 'Weakspot crit must significantly beat resisted body hit');
  console.log('ASSERTION_2_V1_REALMS_60PCT_DEFENSE_CAP_AND_ELEMENTAL_COUNTER: PASS');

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
  CharacterProgression.prepareProgressionSignature(profSave);
  SaveContract.setDifficulty(profSave, 'nightmare');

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

  const rareToReforge = LootEngine.generateEquipmentByRarity('rare', 'nightmare');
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

  // 核对关键任务绑定与 V1.0 无 >30 级死锁门槛（任务表/关卡表/阶梯宝弓全核查）
  const qAct2Q2 = QuestEngine.getQuestById('act2_q2');
  assert.strictEqual(qAct2Q2.npcId, 'zheng_paoding');
  assert.strictEqual(qAct2Q2.title, '庖丁寻珍');
  assert.strictEqual(qAct2Q2.rewards.materials.dish_warm_cold_soup, 2);
  const qAct5Q2 = QuestEngine.getQuestById('act5_q2');
  assert.strictEqual(qAct5Q2.npcId, 'qingqiu_fox');
  assert.strictEqual(qAct5Q2.title, '九尾窥天');
  assert(qAct5Q2.requiredLevel <= CharacterProgression.MAX_LEVEL, `act5_q2 requiredLevel (${qAct5Q2.requiredLevel}) must be <= 30`);

  for (const q of qData.quests) {
    assert(
      Number(q.requiredLevel) >= 1 && Number(q.requiredLevel) <= CharacterProgression.MAX_LEVEL,
      `V1.0 quest ${q.id} has >30 deadlock requiredLevel=${q.requiredLevel}`
    );
  }
  const scenesData = DataRegistry.getScenes();
  for (const act of scenesData.acts || []) {
    const byDiff = act.stageByDifficulty || {};
    assert((byDiff.normal || 1) <= 15, `Act ${act.id} normal stage (${byDiff.normal}) exceeds 15`);
    assert((byDiff.nightmare || 1) <= 30, `Act ${act.id} nightmare stage (${byDiff.nightmare}) exceeds 30`);
  }
  for (const b of scenesData.bosses || []) {
    if (b.unlockLevel !== undefined) {
      assert(b.unlockLevel <= CharacterProgression.MAX_LEVEL, `Boss ${b.id} unlockLevel (${b.unlockLevel}) exceeds 30`);
    }
  }
  const profData = DataRegistry.getProfessions();
  for (const sb of (profData.mining && profData.mining.steppedBows) || []) {
    assert(sb.tierLevel <= CharacterProgression.MAX_LEVEL, `Stepped bow ${sb.recipeId} tierLevel (${sb.tierLevel}) exceeds 30`);
  }

  // 全流程通关 15 个主线任务（30 级满级无死锁）：校验双段触发（接取 introSeen -> 领奖 outroLines）、白芷免费洗髓特权、四大副业依次解锁与永久奖励严防重复领取
  const qSave = SaveContract.createDefaultSave();
  qSave.progression.level = CharacterProgression.MAX_LEVEL;
  qSave.progression.unspentPoints = (CharacterProgression.MAX_LEVEL - 1) * CharacterProgression.POINTS_PER_LEVEL;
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
  assert.strictEqual(qSave.progression.unspentPoints, 29 * 5 + 15);

  assert.strictEqual(qSave.progression.permanentQuestPoints, 15, 'Total permanent quest potential points must equal exactly +15');
  assert.strictEqual(qSave.progression.unspentPoints, 29 * 5 + 15, 'Level 30 + 15 quests must equal 160 max potential points');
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

  // =========================================================================
  // 断言 6：乾坤大箱 120 格存取/直接披挂/加锁防误拆/自动理箱持久化 + 通天塔 15 级解锁
  // =========================================================================
  const stashStore = {};
  global.wx = makeMockWx(stashStore);
  const stSave = SaveContract.createDefaultSave();
  SaveContract.persistSave(stSave);

  assert.strictEqual(SaveContract.isTowerUnlocked(stSave), false, 'Lv1 fresh save must NOT unlock Tower');
  const stSummary0 = SaveContract.getQiankunStashSummary(stSave);
  assert.strictEqual(stSummary0.capacity, 240);
  assert.strictEqual(stSummary0.used, 0);

  const cItem = LootEngine.generateEquipmentByRarity('common', 'normal');
  const mItemLocked = LootEngine.generateEquipmentByRarity('magic', 'nightmare');
  const mItemUnlocked = LootEngine.generateEquipmentByRarity('magic', 'nightmare');
  const rItem = LootEngine.generateEquipmentByRarity('rare', 'normal');
  rItem.requirements = null;
  const legItem = LootEngine.generateEquipmentByRarity('legendary', 'nightmare', 'leg_houyi_sun_bow');
  stSave.bagEquipment.push(cItem, mItemLocked, mItemUnlocked, rItem, legItem);

  // 加锁保护：加锁蓝装与暗金装，验证手动熔炼拦截、一键熔炼强制跳过
  assert.strictEqual(SaveContract.toggleItemLock(stSave, mItemLocked.instanceId).locked, true);
  assert.strictEqual(SaveContract.toggleItemLock(stSave, legItem.instanceId).locked, true);
  const blockedSalvage = SaveContract.salvageBagEquipment(stSave, mItemLocked.instanceId);
  assert.strictEqual(blockedSalvage.ok, false);
  assert.strictEqual(blockedSalvage.locked, true, 'Manual salvage must block locked equipment');

  const bulkRes = SaveContract.bulkSalvageCommonAndMagic(stSave);
  assert.strictEqual(bulkRes.ok, true);
  assert.strictEqual(bulkRes.salvagedCount, 2, 'Bulk salvage must smelt only unlocked common + unlocked magic');
  assert.strictEqual(bulkRes.skippedLockedCount, 1, 'Bulk salvage must report 1 skipped locked item');
  assert(stSave.bagEquipment.some((it) => it.instanceId === mItemLocked.instanceId), 'Locked magic item must survive bulk salvage');

  // 存入乾坤大箱（常规归神兵甲胄，暗金归传世秘宝，灵材归灵材山珍）
  const depM = SaveContract.depositEquipmentToStash(stSave, mItemLocked.instanceId);
  const depR = SaveContract.depositEquipmentToStash(stSave, rItem.instanceId);
  const depL = SaveContract.depositEquipmentToStash(stSave, legItem.instanceId);
  const depMat = SaveContract.depositMaterialToStash(stSave, 'meat_hare');
  assert.strictEqual(depM.ok, true);
  assert.strictEqual(depM.tab, 'equipment');
  assert.strictEqual(depR.ok, true);
  assert.strictEqual(depR.tab, 'equipment');
  assert.strictEqual(depL.ok, true);
  assert.strictEqual(depL.tab, 'treasures');
  assert.strictEqual(depMat.ok, true);
  assert.strictEqual(SaveContract.getQiankunStashSummary(stSave).used, 4);

  // 自动理箱：按品质降序排列（珍品 rare 必须排在灵品 magic 之前）
  const sortRes = SaveContract.sortQiankunStash(stSave);
  assert.strictEqual(sortRes.ok, true);
  assert.strictEqual(stSave.qiankunStash.equipment[0].rarity, 'rare', 'Auto-sort must place rare ahead of magic');
  assert.strictEqual(stSave.qiankunStash.equipment[1].rarity, 'magic');

  // 持久化重载后乾坤大箱与加锁状态必须完整保留
  const reloadedStashSave = SaveContract.loadSave(baseNow + 95000);
  assert.strictEqual(SaveContract.getQiankunStashSummary(reloadedStashSave).used, 4);
  assert.strictEqual(reloadedStashSave.qiankunStash.treasures[0].locked, true, 'Locked flag must persist across reload');

  // 直接披挂大箱内装备 + 取出灵材
  const directEq = SaveContract.equipFromQiankunStash(reloadedStashSave, rItem.instanceId, false);
  assert.strictEqual(directEq.ok, true, 'Should directly equip rare item from Qiankun Stash');
  assert.strictEqual(reloadedStashSave.equipped[rItem.slot].instanceId, rItem.instanceId);
  const wdMat = SaveContract.withdrawMaterialFromStash(reloadedStashSave, 'meat_hare');
  assert.strictEqual(wdMat.ok, true);
  assert.strictEqual(reloadedStashSave.materials.meat_hare, 2);

  // 达到 15 级解锁通天塔
  reloadedStashSave.progression.level = 15;
  assert.strictEqual(SaveContract.isTowerUnlocked(reloadedStashSave), true, 'Level 15 must unlock Tower even without Act 1 boss clear');
  console.log('ASSERTION_6_QIANKUN_STASH_LOCK_SORT_AND_TOWER_LV15: PASS');

  // =========================================================================
  // 断言 7：武艺心法（三宗九招、满级 32 点守恒、单技 10 重上限、猎金洗髓重置、20 级大招槽解锁）
  // =========================================================================
  assert.strictEqual(MartialArts.MARTIAL_SCHOOLS.length, 3, 'Must have exactly 3 martial schools');
  assert.strictEqual(MartialArts.MARTIAL_SKILLS.length, 9, 'Must have exactly 9 martial skills');
  assert.strictEqual(MartialArts.MAX_MARTIAL_POINTS, 32, 'Max martial points must be 32');
  assert.strictEqual(MartialArts.MAX_SKILL_LEVEL, 10, 'Max single skill level must be 10');

  const mStore = {};
  global.wx = makeMockWx(mStore);
  const mSave = SaveContract.createDefaultSave();
  mSave.progression.unlockedRealms.nightmare = true;
  mSave.gold = 50; // 低于 120 猎金，用于验证不足拦截

  // 升至 19 级：20 级大招槽必须锁定不可参悟
  let guard19 = 0;
  while (mSave.progression.level < 19) {
    guard19 += 1;
    if (guard19 > 500) throw new Error('Martial level 19 loop exceeded safety guard');
    CharacterProgression.grantExp(mSave, CharacterProgression.getExpRequiredForLevel(mSave.progression.level), { raw: true });
  }
  assert.strictEqual(mSave.progression.level, 19);
  assert.strictEqual(MartialArts.upgradeMartialSkill(mSave, 'gale_arrow_rain').ok, false, 'Lv19 must NOT unlock Lv20 ultimate');
  assert.strictEqual(MartialArts.upgradeMartialSkill(mSave, 'shanhai_war_soul').ok, false, 'Lv19 must NOT unlock Lv20 War Soul');
  assert.strictEqual(MartialArts.upgradeMartialSkill(mSave, 'nine_heavens_thunder').ok, false, 'Lv19 must NOT unlock Lv20 Thunder');

  // 升至 20 级：大招槽立即解锁并可参悟装配
  CharacterProgression.grantExp(mSave, CharacterProgression.getExpRequiredForLevel(19), { raw: true });
  assert.strictEqual(mSave.progression.level, 20);
  const unlockUlt = MartialArts.upgradeMartialSkill(mSave, 'gale_arrow_rain');
  assert.strictEqual(unlockUlt.ok, true, 'Lv20 must unlock ultimate skill');
  assert.strictEqual(mSave.martial.ultSlot, 'gale_arrow_rain', 'Learning first ultimate must auto-equip ultSlot');

  // 升至 30 级 + 三境首领首通 => 29 + 3 = 32 点封顶守恒
  let guardM30 = 0;
  while (mSave.progression.level < 30) {
    guardM30 += 1;
    if (guardM30 > 500) throw new Error('Martial level 30 loop exceeded safety guard');
    CharacterProgression.grantExp(mSave, CharacterProgression.getExpRequiredForLevel(mSave.progression.level), { raw: true });
  }
  mSave.statsRecord.defeatedBossIds = ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'];
  assert.strictEqual(MartialArts.computeTotalMartialPoints(mSave), 32, 'Lv30 + 3 Act bosses must yield exactly 32 martial points');

  // 单技 10 重上限测试（扇影连珠 1 -> 10，第 11 次必须拦截）
  for (let lv = 1; lv <= 10; lv += 1) {
    const up = MartialArts.upgradeMartialSkill(mSave, 'fan_volley');
    assert.strictEqual(up.ok, true, `fan_volley upgrade ${lv} must succeed`);
  }
  assert.strictEqual(mSave.martial.levels.fan_volley, 10);
  assert.strictEqual(MartialArts.upgradeMartialSkill(mSave, 'fan_volley').ok, false, 'Single skill must cap strictly at 10');
  assert.strictEqual(MartialArts.upgradeMartialSkill(mSave, 'explosive_fire_crow').ok, true);
  assert.strictEqual(mSave.martial.activeSlots[0], 'fan_volley');
  assert.strictEqual(mSave.martial.activeSlots[1], 'explosive_fire_crow');
  assert.strictEqual(MartialArts.getSpentMartialPoints(mSave), 12);
  assert.strictEqual(MartialArts.getAvailableMartialPoints(mSave), 20);
  assert.strictEqual(MartialArts.validateMartialInvariant(mSave).valid, true);

  // 猎金洗髓重置：猎金不足拦截 -> 补足 200 两后扣 120 两并 100% 退还全部 12 点且清空槽位
  const poorRespec = MartialArts.respecMartialSkills(mSave);
  assert.strictEqual(poorRespec.ok, false, 'Martial respec must reject when gold < 120');
  mSave.gold = 200;
  const okRespec = MartialArts.respecMartialSkills(mSave);
  assert.strictEqual(okRespec.ok, true);
  assert.strictEqual(okRespec.refundedPoints, 12);
  assert.strictEqual(okRespec.goldCost, MartialArts.RESPEC_GOLD_COST);
  assert.strictEqual(mSave.gold, 80);
  assert.strictEqual(MartialArts.getSpentMartialPoints(mSave), 0);
  assert.strictEqual(MartialArts.getAvailableMartialPoints(mSave), 32);
  assert.deepStrictEqual(mSave.martial.activeSlots, ['', '']);
  assert.strictEqual(mSave.martial.ultSlot, '');
  console.log('ASSERTION_7_MARTIAL_ARTS_3SCHOOLS_9SKILLS_32PTS_RESPEC_ULT: PASS');

  // =========================================================================
  // 断言 8：立体飞行弹幕拦截、蓄力红圈「破招！」与探囊换箭 65%–85% 金区【妙手连珠】
  // =========================================================================
  const cStore = {};
  global.wx = makeMockWx(cStore);
  const cSave = SaveContract.createDefaultSave();
  cSave.arrows = 60;
  cSave.statsRecord.defeatedBossIds = ['iron_bear_king'];
  SaveContract.persistSave(cSave);

  const hc = HuntController.createHuntController({
    getSave: () => cSave,
    getAllData: () => DataRegistry.getAllData(),
    getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 20 }),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: () => {}
  });
  const startOut = hc.startAct('forest_mist', { stageLevel: 1 });
  assert.strictEqual(startOut.ok, true);
  const cst = hc.combat;
  assert(cst && cst.magMax >= 6);

  // 8A. 立体飞行弹幕拦截（普通弹幕拦截 + 剧毒囊泡配火鸦双倍连爆）
  cst.monsters = [{
    uid: 'near_mob',
    id: 'wild_hare',
    name: '林间野兔',
    alive: true,
    x: 215,
    y: 350,
    hp: 300,
    maxHp: 300,
    armor: 0,
    armorHp: 0,
    depthZ: 0.65,
    perspectiveScale: 0.9,
    dir: 1,
    bodyRadius: 32,
    weakspotRadius: 14,
    weakOffsetX: 0,
    weakOffsetY: -10,
    attackPhase: 'patrol'
  }];
  cst.enemyProjectiles = [
    { active: true, type: 'bone_arrow', x: 180, y: 340, radius: 14, scale: 1.0 },
    { active: true, type: 'poison_sac', x: 210, y: 345, radius: 16, scale: 1.0 }
  ];
  const interceptRes = Ballistics.resolveArrowImpact({ prevX: 180, prevY: 420, x: 180, y: 330, chargeRatio: 1.0 }, cst, cst.playerStats);
  assert.strictEqual(interceptRes.hitType, 'projectile_intercept', 'Must prioritize intercepting stereo projectile');
  hc.handleSingleArrowImpact(cst, { prevX: 180, prevY: 420, x: 180, y: 330, chargeRatio: 1.0 });
  assert.strictEqual(cst.enemyProjectiles[0].active, false, 'Intercepted projectile must deactivate');
  assert.strictEqual(cst.telemetry.projectilesIntercepted, 1);

  const mobHpBeforePoisonBlast = cst.monsters[0].hp;
  hc.handleSingleArrowImpact(cst, { prevX: 210, prevY: 420, x: 210, y: 340, chargeRatio: 1.0, skillId: 'explosive_fire_crow', elementalType: 'fire' });
  assert.strictEqual(cst.enemyProjectiles[1].active, false, 'Poison sac must explode on fire crow intercept');
  assert.strictEqual(cst.telemetry.projectilesIntercepted, 2);
  assert(cst.monsters[0].hp < mobHpBeforePoisonBlast, 'Fire crow + poison sac double chain blast must damage nearby monster');

  // 8B. 蓄力红圈「破招！」（普通怪破招退回 depthZ-0.20 + 首领破招进入硬直）
  const teleMob = {
    uid: 'tele_mob',
    id: 'crag_black_bear',
    name: '岩脊黑熊',
    alive: true,
    x: 195,
    y: 360,
    hp: 900,
    maxHp: 900,
    armor: 5,
    armorHp: 0,
    depthZ: 0.78,
    depth: 0.22,
    perspectiveScale: 1.0,
    dir: 1,
    bodyRadius: 42,
    weakspotRadius: 18,
    weakOffsetX: 0,
    weakOffsetY: -12,
    attackPhase: 'telegraph',
    breakProgress: 0,
    breakRequired: 1
  };
  cst.monsters = [teleMob];
  cst.enemyProjectiles = [];
  hc.handleSingleArrowImpact(cst, { prevX: 195, prevY: 420, x: 195, y: 348, chargeRatio: 1.0 });
  assert.strictEqual(teleMob.attackPhase, 'staggered', 'Breaking telegraphing monster must stagger it');
  assert(teleMob.depthZ <= 0.60, `Broken monster must knock back depthZ (${teleMob.depthZ})`);
  assert.strictEqual(cst.telemetry.breaksCount, 1);

  const bearCfg = DataRegistry.getScenes().bosses.find((b) => b.id === 'iron_bear_king');
  cst.boss = BossAI.createBossInstance(bearCfg, 'normal', 390, 844);
  cst.boss.phase = 'telegraph';
  cst.boss.currentBreakHits = cst.boss.breakHitsRequired - 1;
  cst.boss.x = 195;
  cst.boss.y = 320;
  cst.monsters = [];
  const bOut = BossAI.applyBossHit(cst.boss, 60, true, { breakPower: 1.0 });
  assert.strictEqual(bOut.brokeSkill, true, 'Crit on telegraphing boss must trigger break');
  assert.strictEqual(cst.boss.phase, 'staggered');

  // 8C. 探囊换箭 65%–85% 金区【妙手连珠】
  cst.magAmmo = 2;
  const relStart1 = hc.triggerManualReload();
  assert.strictEqual(relStart1.ok, true);
  assert.strictEqual(cst.reloading, true);
  // 金区外（0.40）轻点失误并锁定本次不可再触发
  cst.reloadProgress = 0.40;
  const missTap = hc.tryActiveReloadTap();
  assert.strictEqual(missTap.triggered, false);
  assert.strictEqual(missTap.missed, true);
  cst.reloadProgress = 0.75;
  const lockedTap = hc.tryActiveReloadTap();
  assert.strictEqual(lockedTap.triggered, false, 'Missed reload tap must lock golden zone for current reload');

  // 重新换箭并在 65%–85% 金区（0.75）轻点触发【妙手连珠】
  cst.reloading = false;
  cst.magAmmo = 1;
  assert.strictEqual(hc.triggerManualReload().ok, true);
  cst.reloadProgress = 0.75;
  const goldTap = hc.tryActiveReloadTap();
  assert.strictEqual(goldTap.ok, true);
  assert.strictEqual(goldTap.triggered, true);
  assert.strictEqual(goldTap.perfectReloadBuffShots, 3);
  assert.strictEqual(cst.reloading, false);
  assert.strictEqual(cst.magAmmo, cst.magMax, 'Perfect reload must instantly refill quiver');
  assert.strictEqual(cst.perfectReloadBuffShots, 3);
  assert.strictEqual(cst.telemetry.perfectReloads, 1);

  const normalShotDmg = Ballistics.computeHitDamage(combatStats, 10, 1.0, false, { perfectReload: false });
  const perfectShotDmg = Ballistics.computeHitDamage(combatStats, 10, 1.0, false, { perfectReload: true });
  assert.strictEqual(perfectShotDmg, Math.round(normalShotDmg * 1.25), 'Perfect reload must grant exact +25% damage');
  console.log('ASSERTION_8_STEREO_INTERCEPT_BREAK_AND_PERFECT_RELOAD: PASS');

  // =========================================================================
  // 断言 9：养肝三件套（首领通关解锁巡山托管、凡品自动熔炉、篝火巡猎 12h 封顶与幂等领取）
  // =========================================================================
  const qolStore = {};
  global.wx = makeMockWx(qolStore);
  const qolSave = SaveContract.createDefaultSave();
  SaveContract.persistSave(qolSave);

  // 9A. 巡山托管：未通关首领前严禁解锁，通关对应幕次首领/塔层后解锁
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'forest_mist', false, 0), false);
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'snow_peak', false, 0), false);
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'shennong_gorge', false, 0), false);
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'forest_mist', true, 3), false);

  qolSave.statsRecord.defeatedBossIds = ['iron_bear_king', 'sky_eagle_king'];
  qolSave.tower.highestFloorCleared = 4;
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'forest_mist', false, 0), true);
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'snow_peak', false, 0), true);
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'shennong_gorge', false, 0), false);
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'forest_mist', true, 4), true);
  assert.strictEqual(HuntController.isStageAutoPatrolUnlocked(qolSave, 'forest_mist', true, 5), false);

  // 9B. 凡品自动熔炉：开关持久化 + 仅熔未锁凡品，绝不误熔加锁凡品或灵品/珍品/暗金
  assert.strictEqual(qolSave.settings.autoSmeltCommon, false);
  assert.strictEqual(SaveContract.toggleAutoSmeltCommon(qolSave), true);
  const essBeforeSmelt = qolSave.essence;
  const ironBeforeSmelt = qolSave.materials.refined_iron || 0;
  const unlockedCommon = LootEngine.generateEquipmentByRarity('common', 'normal');
  const lockedCommon = Object.assign(LootEngine.generateEquipmentByRarity('common', 'normal'), { locked: true });
  const magicEq = LootEngine.generateEquipmentByRarity('magic', 'nightmare');
  const rareEq = LootEngine.generateEquipmentByRarity('rare', 'nightmare');
  assert.strictEqual(SaveContract.smeltCommonEquipmentToEssence(qolSave, unlockedCommon).smelted, true);
  assert.strictEqual(SaveContract.smeltCommonEquipmentToEssence(qolSave, lockedCommon).smelted, false, 'Locked common item must NOT be auto-smelted');
  assert.strictEqual(SaveContract.smeltCommonEquipmentToEssence(qolSave, magicEq).smelted, false, 'Magic item must NOT be auto-smelted');
  assert.strictEqual(SaveContract.smeltCommonEquipmentToEssence(qolSave, rareEq).smelted, false, 'Rare item must NOT be auto-smelted');
  assert.strictEqual(qolSave.essence, essBeforeSmelt + 1);
  assert.strictEqual(qolSave.materials.refined_iron, ironBeforeSmelt + 1);

  // 9C. 篝火巡猎：离线 24 小时严格封顶 12 小时（720 分钟）+ 幂等领取 + 时钟回拨冻结
  const t0 = baseNow + 200000;
  qolSave.campfirePatrol = SaveContract.createDefaultCampfirePatrolState(t0);
  qolSave.tower.maxObservedEpochMs = t0;
  SaveContract.persistSave(qolSave);

  const t24h = t0 + 24 * 60 * 60 * 1000;
  const preview24h = SaveContract.computeCampfirePatrolPreview(qolSave, t24h);
  assert.strictEqual(preview24h.ok, true);
  assert.strictEqual(preview24h.minutes, SaveContract.CAMPFIRE_PATROL_MAX_MINUTES, 'Offline patrol must cap strictly at 720 minutes (12h)');
  assert(preview24h.goldPending > 0 && preview24h.essencePending > 0);

  const goldBeforeClaim = qolSave.gold;
  const essBeforeClaim = qolSave.essence;
  const claim1 = SaveContract.claimCampfirePatrolRewards(qolSave, t24h);
  assert.strictEqual(claim1.ok, true);
  assert.strictEqual(claim1.minutes, 720);
  assert.strictEqual(qolSave.gold, goldBeforeClaim + claim1.goldGain);
  assert.strictEqual(qolSave.essence, essBeforeClaim + claim1.essenceGain);

  // 同时间戳二次领取必须幂等拒绝（0 增量）
  const claim2 = SaveContract.claimCampfirePatrolRewards(qolSave, t24h);
  assert.strictEqual(claim2.ok, false, 'Immediate duplicate campfire claim must be rejected idempotently');
  assert.strictEqual(qolSave.gold, goldBeforeClaim + claim1.goldGain);

  // 时钟回拨检测必须冻结篝火巡猎收益
  const backRes = SaveContract.claimCampfirePatrolRewards(qolSave, t24h - 5 * 60 * 1000);
  assert.strictEqual(backRes.ok, false);
  assert.strictEqual(backRes.clockFrozen, true, 'Clock rollback must freeze campfire patrol rewards');
  console.log('ASSERTION_9_QOL_PATROL_AUTOSMELT_CAMPFIRE_12H_CAP: PASS');

  // =========================================================================
  // 断言 10：立体弹幕受击盒、Boss反击无敌帧与去扣时双罚、全状态机与MVP方案2渐进解锁
  // =========================================================================
  const fixStore = {};
  global.wx = makeMockWx(fixStore);
  const fixSave = SaveContract.createDefaultSave();
  fixSave.arrows = 80;
  fixSave.statsRecord.defeatedBossIds = ['iron_bear_king'];
  SaveContract.persistSave(fixSave);

  const fixHc = HuntController.createHuntController({
    getSave: () => fixSave,
    getAllData: () => DataRegistry.getAllData(),
    getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: () => {}
  });
  assert.strictEqual(fixHc.startAct('forest_mist', { stageLevel: 3 }).ok, true);
  const fst = fixHc.combat;
  assert(fst.playerHitbox && fst.playerHitbox.w > 0 && fst.playerHitbox.h > 0, 'playerHitbox must be initialized');

  // 10A. 立体弹幕到期受击盒校验：未命中受击区的飞石与冰羽按擦身未命中处理，命中则扣血并遵守无敌帧
  fst.monsters = [];
  fst.spawnTimer = 999;
  const hp0 = fst.playerHp;
  fixHc.spawnEnemyProjectile(fst, {
    type: 'flying_stone',
    startX: 40,
    startY: 320,
    targetX: 30,
    targetY: 610,
    duration: 0.7,
    damage: 25,
    sourceName: '玄铁黑熊王'
  });
  fixHc.spawnEnemyProjectile(fst, {
    type: 'ice_feather',
    startX: 350,
    startY: 300,
    targetX: 360,
    targetY: 625,
    duration: 0.7,
    damage: 20,
    sourceName: '苍穹金雕王'
  });
  for (let s = 0; s < 20; s += 1) {
    fixHc.update(0.05);
  }
  assert.strictEqual(fst.playerHp, hp0, 'Off-hitbox flying_stone & ice_feather must graze-miss with 0 damage');
  assert.strictEqual(fst.sluggishTimer, 0, 'Graze-miss flying_stone must not apply sluggish');
  assert.strictEqual(fst.chillSlowTimer, 0, 'Graze-miss ice_feather must not apply chill');
  assert(fst.telemetry.projectilesDodged >= 2, 'Graze-missed projectiles must increment projectilesDodged');

  // 命中受击区且无无敌帧 -> 正常扣血并附带异常
  fixHc.spawnEnemyProjectile(fst, {
    type: 'flying_stone',
    startX: 195,
    startY: 320,
    targetX: 195,
    targetY: 615,
    duration: 0.7,
    damage: 24,
    sourceName: '玄铁黑熊王'
  });
  for (let s = 0; s < 20; s += 1) {
    fixHc.update(0.05);
  }
  assert(fst.playerHp < hp0, 'On-hitbox flying_stone must deal HP damage');
  assert(fst.sluggishTimer > 0, 'On-hitbox flying_stone must apply sluggish');

  // 命中受击区但处于无敌帧 -> 免疫伤害
  const hpBeforeInvulnProj = fst.playerHp;
  fst.playerInvulnTimer = 1.5;
  fixHc.spawnEnemyProjectile(fst, {
    type: 'ice_feather',
    startX: 195,
    startY: 300,
    targetX: 195,
    targetY: 625,
    duration: 0.7,
    damage: 24,
    sourceName: '苍穹金雕王'
  });
  for (let s = 0; s < 20; s += 1) {
    fixHc.update(0.05);
  }
  assert.strictEqual(fst.playerHp, hpBeforeInvulnProj, 'Invulnerability frame must block on-hitbox projectile damage');

  // 10B. Boss 反击无敌帧保护 & 移除扣时间处罚（仅扣血 + 打断连珠增益）
  const allBossCfgs = DataRegistry.getScenes().bosses;
  for (let bi = 0; bi < allBossCfgs.length; bi += 1) {
    const bCfg = allBossCfgs[bi];
    const bInst = BossAI.createBossInstance(bCfg, 'normal', 390, 844);
    bInst.phase = 'telegraph';
    bInst.phaseTimer = 0.05;
    if (bInst.aiPattern === 'yeti_evade_boulder') {
      bInst.boulder.active = true;
      bInst.boulder.duration = 1.0;
      bInst.boulder.elapsed = 0.98;
    }
    const ev = BossAI.updateBossAI(bInst, 0.1, {
      canvasWidth: 390,
      canvasHeight: 844,
      aimState: { isAiming: false },
      playerStats: fst.playerStats
    });
    assert.strictEqual(ev.counterAttackTriggered, true, `${bCfg.id} must trigger counterAttack on telegraph timeout`);
    assert.strictEqual(ev.timePenaltySec, 0, `${bCfg.id} counterAttack must NOT inflict time penalty`);
  }

  // Boss 反击在无敌帧期间：不扣血、不扣时、不打断连珠增益
  const bearCfg10 = allBossCfgs.find((b) => b.id === 'iron_bear_king');
  fst.boss = BossAI.createBossInstance(bearCfg10, 'normal', 390, 844);
  fst.boss.phase = 'telegraph';
  fst.boss.phaseTimer = 0.04;
  fst.playerInvulnTimer = 1.2;
  fst.perfectReloadBuffShots = 3;
  fst.timeLeft = 45;
  const hpInvulnBoss = fst.playerHp;
  fixHc.update(0.05);
  assert.strictEqual(fst.playerHp, hpInvulnBoss, 'Boss counterAttack must respect playerInvulnTimer');
  assert.strictEqual(fst.perfectReloadBuffShots, 3, 'Invulnerable player must keep streak buff');
  assert(fst.timeLeft >= 44.9, `Boss counterAttack must not subtract extra time during invuln (${fst.timeLeft})`);

  // Boss 反击无无敌帧：扣血 + 打断连珠增益，但不扣额外时间
  fst.boss.phase = 'telegraph';
  fst.boss.phaseTimer = 0.04;
  fst.playerInvulnTimer = 0;
  fst.perfectReloadBuffShots = 3;
  fst.timeLeft = 45;
  const hpVulnerableBoss = fst.playerHp;
  fixHc.update(0.05);
  assert(fst.playerHp < hpVulnerableBoss, 'Boss counterAttack must deal HP damage when vulnerable');
  assert.strictEqual(fst.perfectReloadBuffShots, 0, 'Boss counterAttack must interrupt streak buff');
  assert(fst.timeLeft >= 44.9, `Boss counterAttack must NOT deduct extra time (${fst.timeLeft})`);

  // 10C. 普通怪冲锋（rusher/heavy/ranged）、熊王飞石、鹰王冰羽全状态机验证
  fst.boss = null;
  fst.enemyProjectiles = [];
  fst.monsters = [];
  fst.playerHp = fst.playerMaxHp;
  fst.playerInvulnTimer = 0;

  // 10C-1: rusher 突袭怪 advance -> telegraph -> attack -> advance & break -> staggered -> advance
  const rusherMob = {
    uid: 'sm_rusher',
    id: 'azure_wolf',
    name: '山林苍狼',
    combatTier: 'rusher',
    alive: true,
    x: 195,
    y: 420,
    hp: 300,
    maxHp: 300,
    armor: 0,
    armorHp: 0,
    speed: 60,
    speedScale: 0.8,
    depthZ: 0.74,
    depth: 0.26,
    perspectiveScale: 1.0,
    dir: 1,
    elapsed: 0,
    maxStaySec: 30,
    animPhase: 0,
    entryPauseLeft: 0,
    bodyRadius: 36,
    weakspotRadius: 16,
    weakOffsetX: 0,
    weakOffsetY: -10,
    attackPhase: 'advance',
    attackCooldown: 0,
    attackTimer: 0,
    hitFxType: 'wolf_fang'
  };
  fst.monsters = [rusherMob];
  fixHc.update(0.08);
  assert.strictEqual(rusherMob.attackPhase, 'telegraph', 'Rusher advancing to depthZ>=0.75 must enter telegraph');
  fixHc.update(0.05);
  assert(rusherMob.visualScaleY < 1.0, 'Rusher telegraph must crouch visualScaleY < 1');
  const hpBeforeRusherHit = fst.playerHp;
  for (let s = 0; s < 35 && rusherMob.attackPhase === 'telegraph'; s += 1) {
    fixHc.update(0.05);
  }
  assert.strictEqual(rusherMob.attackPhase, 'advance', 'Rusher after melee bite must return to advance');
  assert(fst.playerHp < hpBeforeRusherHit, 'Unbroken rusher bite must damage player');

  // 10C-2: heavy 重装怪 advance(depthZ>0.65 step micro-shake) -> telegraph -> break -> staggered -> advance
  const heavyMob = {
    uid: 'sm_heavy',
    id: 'crag_black_bear',
    name: '岩脊黑熊',
    combatTier: 'heavy',
    alive: true,
    x: 195,
    y: 460,
    hp: 600,
    maxHp: 600,
    armor: 6,
    armorHp: 40,
    speed: 35,
    speedScale: 0.6,
    depthZ: 0.855,
    depth: 0.145,
    perspectiveScale: 1.18,
    dir: 1,
    elapsed: 0,
    maxStaySec: 30,
    animPhase: 0,
    entryPauseLeft: 0,
    stepShakeClock: 0.70,
    bodyRadius: 44,
    weakspotRadius: 18,
    weakOffsetX: 0,
    weakOffsetY: -12,
    attackPhase: 'advance',
    attackCooldown: 0,
    attackTimer: 0,
    cfgBreakHits: 1,
    hitFxType: 'bear_claw'
  };
  fst.monsters = [heavyMob];
  fixHc.update(0.06);
  assert.strictEqual(heavyMob.attackPhase, 'telegraph', 'Heavy monster at depthZ>=0.86 must enter telegraph');
  assert(fst.microShakeTimer > 0, 'Heavy monster step at depthZ>0.65 must trigger microShakeTimer');
  fixHc.handleSingleArrowImpact(fst, { prevX: 195, prevY: 520, x: 195, y: heavyMob.y - 12, chargeRatio: 1.0 });
  assert.strictEqual(heavyMob.attackPhase, 'staggered', 'Breaking heavy telegraph must transition to staggered');
  for (let s = 0; s < 50 && heavyMob.attackPhase === 'staggered'; s += 1) {
    fixHc.update(0.05);
  }
  assert.strictEqual(heavyMob.attackPhase, 'advance', 'Staggered heavy must recover to advance');

  // 10C-3: ranged 远排弹幕怪 advance -> charge -> spawn stereo projectile + recoil -> advance
  const rangedMob = {
    uid: 'sm_ranged',
    id: 'mist_bone_archer',
    name: '瘴林骨弓妖',
    combatTier: 'ranged',
    projectileType: 'bone_arrow',
    alive: true,
    x: 180,
    y: 260,
    hp: 260,
    maxHp: 260,
    armor: 0,
    armorHp: 0,
    speed: 45,
    depthZ: 0.30,
    targetDepthZ: 0.30,
    depth: 0.70,
    perspectiveScale: 0.7,
    dir: 1,
    elapsed: 0,
    maxStaySec: 30,
    animPhase: 0,
    entryPauseLeft: 0,
    bodyRadius: 32,
    weakspotRadius: 14,
    attackPhase: 'advance',
    attackCooldown: 0.01,
    attackTimer: 0
  };
  fst.monsters = [rangedMob];
  fst.enemyProjectiles = [];
  fixHc.update(0.05);
  assert.strictEqual(rangedMob.attackPhase, 'charge', 'Ranged mob must enter charge phase');
  for (let s = 0; s < 15 && rangedMob.attackPhase === 'charge'; s += 1) {
    fixHc.update(0.05);
  }
  assert.strictEqual(rangedMob.attackPhase, 'recoil', 'Ranged mob after firing must enter recoil');
  assert.strictEqual(fst.enemyProjectiles.length, 1, 'Ranged mob must spawn 1 stereo projectile');
  for (let s = 0; s < 10 && rangedMob.attackPhase === 'recoil'; s += 1) {
    fixHc.update(0.05);
  }
  assert.strictEqual(rangedMob.attackPhase, 'advance', 'Ranged mob after recoil must return to advance');

  // 10C-4: 熊王飞石全状态机（entering -> patrol -> 投掷 flying_stone -> telegraph -> staggered -> patrol）
  const bearSm = BossAI.createBossInstance(bearCfg10, 'normal', 390, 844);
  assert.strictEqual(bearSm.phase, 'entering');
  for (let s = 0; s < 12 && bearSm.phase === 'entering'; s += 1) {
    BossAI.updateBossAI(bearSm, 0.1, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  }
  assert.strictEqual(bearSm.phase, 'patrol', 'Bear must transition entering -> patrol');
  bearSm.projCooldown = 0.05;
  bearSm.skillCooldown = 5.0;
  bearSm.depth = 0.55;
  const bearStoneEv = BossAI.updateBossAI(bearSm, 0.1, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  assert.strictEqual(bearStoneEv.spawnProjectiles.length, 1, 'Bear patrol must throw flying_stone');
  assert.strictEqual(bearStoneEv.spawnProjectiles[0].type, 'flying_stone');
  bearSm.skillCooldown = 0.05;
  BossAI.updateBossAI(bearSm, 0.1, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  assert.strictEqual(bearSm.phase, 'telegraph', 'Bear must enter telegraph');
  assert.strictEqual(bearSm.secondWeakActive, true, 'Bear telegraph exposes dual weakspots');
  bearSm.currentBreakHits = bearSm.breakHitsRequired - 1;
  assert.strictEqual(BossAI.applyBossHit(bearSm, 50, true).brokeSkill, true);
  assert.strictEqual(bearSm.phase, 'staggered', 'Broken bear must enter staggered');
  bearSm.phaseTimer = 0.05;
  BossAI.updateBossAI(bearSm, 0.1, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  assert.strictEqual(bearSm.phase, 'patrol', 'Staggered bear must recover to patrol');

  // 10C-5: 鹰王冰羽全状态机（entering -> patrol -> 5 枚 ice_feather 且外侧 2 枚擦身未中/内侧 3 枚命中受击区 -> telegraph 变线俯冲）
  const eagleCfg10 = allBossCfgs.find((b) => b.id === 'sky_eagle_king');
  const eagleSm = BossAI.createBossInstance(eagleCfg10, 'normal', 390, 844);
  for (let s = 0; s < 12 && eagleSm.phase === 'entering'; s += 1) {
    BossAI.updateBossAI(eagleSm, 0.1, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  }
  assert.strictEqual(eagleSm.phase, 'patrol', 'Eagle must transition entering -> patrol');
  eagleSm.projCooldown = 0.05;
  eagleSm.skillCooldown = 5.0;
  const eagleFeatherEv = BossAI.updateBossAI(eagleSm, 0.1, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  assert.strictEqual(eagleFeatherEv.spawnProjectiles.length, 5, 'Eagle patrol must fire 5 ice_feather projectiles');
  assert(eagleFeatherEv.spawnProjectiles.every((p) => p.type === 'ice_feather'), 'All eagle projectiles must be ice_feather');
  const featherHits = eagleFeatherEv.spawnProjectiles.map((fp) =>
    HuntController.isProjectileInPlayerHitbox(fst, { x: fp.targetX, y: fp.targetY, radius: 13, scale: 1.57 })
  );
  assert.strictEqual(featherHits[0], false, 'Outermost left ice_feather must graze-miss playerHitbox');
  assert.strictEqual(featherHits[4], false, 'Outermost right ice_feather must graze-miss playerHitbox');
  assert.strictEqual(featherHits[2], true, 'Center ice_feather must hit playerHitbox');
  eagleSm.skillCooldown = 0.05;
  const eagleDiveEv = BossAI.updateBossAI(eagleSm, 0.1, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  assert.strictEqual(eagleSm.phase, 'telegraph', 'Eagle must enter telegraph dive');
  assert(eagleDiveEv.windImpulse !== null, 'Eagle dive must trigger windImpulse');
  eagleSm.phaseTimer = eagleSm.phaseDuration * 0.50;
  BossAI.updateBossAI(eagleSm, 0.05, { canvasWidth: 390, canvasHeight: 844, aimState: { isAiming: false }, playerStats: fst.playerStats });
  assert.strictEqual(eagleSm.diveFeintFlipped, true, 'Eagle dive must execute mid-air feint flip');

  // 10D. MVP 方案 2 封存开关 & 前 3 关渐进解锁验证
  assert.strictEqual(ReleaseConfig.MVP_MODE, true);
  assert.strictEqual(ReleaseConfig.isFeatureEnabled('SKIP_NEWBIE_GIFT_POPUP'), true);
  assert.strictEqual(ReleaseConfig.isFeatureEnabled('FIRST_SHOT_TUTORIAL'), true);
  assert.strictEqual(ReleaseConfig.isFeatureEnabled('PROGRESSIVE_COMBAT_UNLOCK'), true);
  for (const sealedKey of ['ENABLE_QIANKUN_STASH', 'ENABLE_MANUAL_ATTRS', 'ENABLE_MARTIAL_TREE', 'ENABLE_QUEST_SCROLL', 'ENABLE_TOWER', 'ENABLE_MINING', 'ENABLE_ALCHEMY', 'ENABLE_WILLOW', 'ENABLE_DAILY_LOTS']) {
    assert.strictEqual(ReleaseConfig.isFeatureEnabled(sealedKey), false, `MVP mode must seal ${sealedKey}`);
  }

  const freshSave10 = SaveContract.createDefaultSave();
  SaveContract.persistSave(freshSave10);
  const freshHc = HuntController.createHuntController({
    getSave: () => freshSave10,
    getAllData: () => DataRegistry.getAllData(),
    getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: () => {}
  });
  // 第 1 关（30 秒首射引导）：仅拉弓凝神，关闭破招/换箭/箭技
  assert.strictEqual(freshHc.startAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: true }).ok, true);
  assert.strictEqual(freshHc.combat.isTutorial, true);
  assert.strictEqual(freshHc.combat.timeLeft, 30);
  assert.strictEqual(freshHc.combat.combatUnlocks.aimAndFocus, true);
  assert.strictEqual(freshHc.combat.combatUnlocks.counterBreak, false);
  assert.strictEqual(freshHc.combat.combatUnlocks.activeReload, false);
  assert.strictEqual(freshHc.combat.combatUnlocks.arrowSkills, false);
  assert.strictEqual(freshHc.triggerManualReload().ok, false, 'Stage 1 must keep active reload locked');

  // 第 2 关：解锁破招，仍未解锁换箭与箭技
  assert.strictEqual(freshHc.startAct('forest_mist', { stageLevel: 2 }).ok, true);
  assert.strictEqual(freshHc.combat.combatUnlocks.counterBreak, true);
  assert.strictEqual(freshHc.combat.combatUnlocks.activeReload, false);
  assert.strictEqual(freshHc.combat.combatUnlocks.arrowSkills, false);

  // 第 3 关：解锁探囊换箭与主动箭技（MVP 模式自动内置入门箭技 fan_volley）
  assert.strictEqual(freshHc.startAct('forest_mist', { stageLevel: 3 }).ok, true);
  assert.strictEqual(freshHc.combat.combatUnlocks.counterBreak, true);
  assert.strictEqual(freshHc.combat.combatUnlocks.activeReload, true);
  assert.strictEqual(freshHc.combat.combatUnlocks.arrowSkills, true);
  assert.strictEqual(freshHc.combat.playerStats.martialProfile.activeSlots[0], 'fan_volley', 'MVP stage 3 must provide starter fan_volley arrow skill');
  assert.strictEqual(freshHc.selectArrowSkill('fan_volley').ok, true, 'MVP stage 3 must allow selecting starter fan_volley');
  console.log('ASSERTION_10_HITBOX_BOSS_COUNTER_STATEMACHINES_AND_MVP_UNLOCKS: PASS');

  // =========================================================================
  // 断言 11：暗黑2十槽无损迁移、21级百点潜能追溯、双戒唯一 uid、红十字解锁暗金、五抗煞压与双屏石板几何
  // =========================================================================
  const d2Store = {};
  global.wx = makeMockWx(d2Store);

  // 11A. 老档 5->10 槽无损迁移 + 21级老档自动追溯补足 100 点潜能
  const legacy5Save = {
    schemaVersion: '1.1.0',
    difficulty: 'nightmare',
    gold: 500,
    arrows: 30,
    progression: {
      level: 21,
      exp: 120,
      unspentPoints: 0,
      attrs: { bili: 15, shenfa: 15, gengu: 15, shenshi: 15 },
      unlockedRealms: { normal: true, nightmare: true, hell: false }
    },
    equipped: {
      weapon: { instanceId: 'old_w1', templateId: 'u_chuanyun_bow', name: '穿云弓', slot: 'weapon', subType: 'two_hand_bow', rarity: 'unique', stats: { atk: 215 } },
      offHand: { instanceId: 'old_q1', templateId: 'u_qiongqi_quiver', name: '穷奇羽箭囊', slot: 'offHand', subType: 'quiver', rarity: 'unique', stats: { atk: 24, extraArrows: 12 } },
      chest: { instanceId: 'old_c1', templateId: 'u_kuafu_armor', name: '夸父逐日猎装', slot: 'chest', subType: 'armor', rarity: 'unique', stats: { maxHp: 45 } },
      head: { instanceId: 'old_h1', templateId: 'u_yingzhao_helm', name: '英招巡天束冠', slot: 'head', subType: 'helm', rarity: 'unique', stats: { atk: 15 } },
      ring: { instanceId: 'old_p1', templateId: 'leg_qingqiu_nine_tail_pendant', name: '青丘九尾佩', slot: 'ring', subType: 'talisman', rarity: 'legendary', stats: { allResist: 16 } }
    },
    bagEquipment: [
      { instanceId: 'old_dup_name', name: '百炼·百炼·破霭穿甲弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'rare', stats: { atk: 85 } }
    ]
  };
  d2Store[ReleaseConfig.LOCAL_SAVE_KEY] = legacy5Save;
  const migrated10 = SaveContract.loadSave(baseNow + 200000);
  assert.strictEqual(SaveContract.EQUIPMENT_SLOTS.length, 10, 'Must have 10 canonical equipment slots');
  assert.strictEqual(migrated10.equipped.mainHand.instanceId, 'old_w1', 'Legacy weapon must migrate to mainHand');
  assert.strictEqual(migrated10.equipped.armor.instanceId, 'old_c1', 'Legacy chest must migrate to armor');
  assert.strictEqual(migrated10.equipped.helm.instanceId, 'old_h1', 'Legacy head must migrate to helm');
  assert.strictEqual(migrated10.equipped.amulet.instanceId, 'old_p1', 'Legacy talisman in ring slot must migrate to amulet');
  assert.strictEqual(migrated10.equipped.ring, undefined, 'Legacy ring property must be cleanly migrated away');
  assert.strictEqual(migrated10.progression.unspentPoints, 100, 'Lv21 legacy save with 0 spent must backfill (21-1)*5 = 100 points');
  assert.strictEqual(migrated10.bagEquipment[0].name, '百炼·破霭穿甲弓', 'Duplicate 百炼·百炼 prefix must be sanitized');

  // 11B. 左右双戒唯一 uid 防同件双穿 + 显式换左戒/换右戒
  const ringA = LootEngine.generateEquipmentByRarity('unique', 'nightmare', 'u_shennong_ring');
  ringA.instanceId = 'ring_inst_a';
  ringA.uid = 'uid_unique_ring_same';
  const ringADup = Object.assign({}, ringA, { instanceId: 'ring_inst_a_clone', uid: 'uid_unique_ring_same' });
  const ringB = LootEngine.generateEquipmentByRarity('unique', 'nightmare', 'u_qingqiu_ring');
  ringB.instanceId = 'ring_inst_b';
  ringB.uid = 'uid_unique_ring_b';
  const ringC = LootEngine.generateEquipmentByRarity('rare', 'nightmare');
  ringC.slot = 'ringLeft';
  ringC.subType = 'ring';
  ringC.requirements = undefined;
  ringC.instanceId = 'ring_inst_c';
  ringC.uid = 'uid_unique_ring_c';

  migrated10.bagEquipment.push(ringA, ringADup, ringB, ringC);
  assert.strictEqual(SaveContract.equipFromBag(migrated10, 'ring_inst_a').slot, 'ringLeft');
  const dupAttempt = SaveContract.equipFromBag(migrated10, 'ring_inst_a_clone', 'ringRight');
  assert.strictEqual(dupAttempt.ok, false, 'Same uid ring must be blocked from dual-wearing');
  assert.strictEqual(dupAttempt.duplicateRingUid, true);
  assert.strictEqual(SaveContract.equipFromBag(migrated10, 'ring_inst_b').slot, 'ringRight');
  const swapRight = SaveContract.equipFromBag(migrated10, 'ring_inst_c', 'ringRight');
  assert.strictEqual(swapRight.ok, true);
  assert.strictEqual(migrated10.equipped.ringLeft.instanceId, 'ring_inst_a');
  assert.strictEqual(migrated10.equipped.ringRight.instanceId, 'ring_inst_c');

  // 11C. Source-ID 汇总 canEquip 解锁暗金后羿弓 + 加根骨等比例锁血
  // ringA (u_shennong_ring) 自带 biliBonus: 8 -> 当前有效臂力 = 15 + 8 = 23 < 85
  const houyiD2 = LootEngine.generateEquipmentByRarity('legendary', 'nightmare', 'leg_houyi_sun_bow');
  assert(houyiD2.reqLevel <= 28, 'All legendary reqLevel must stay <= 28');
  migrated10.bagEquipment.push(houyiD2);
  const preCan = CharacterProgression.canEquip(migrated10, houyiD2, { excludeSlot: 'mainHand' });
  assert.strictEqual(preCan.met, false);
  assert.strictEqual(preCan.effectiveAttrs.bili, 23, 'canEquip must aggregate biliBonus +8 from ringLeft via sourceId');
  // 红十字投入 62 点臂力 -> 23 + 62 = 85 恰好解锁后羿落日弓！
  assert.strictEqual(CharacterProgression.allocateAttribute(migrated10, 'bili', 62).ok, true);
  assert.strictEqual(SaveContract.equipFromBag(migrated10, houyiD2.instanceId).ok, true, 'Houyi Sun Bow must unlock at effective bili 85');

  // 设残血 40%，投入 20 点根骨验证等比例锁血 Math.round((hp / oldMaxHp) * newMaxHp)
  const maxBeforeGengu = SaveContract.computeEffectiveStats(migrated10).maxHp;
  const hpBeforeGengu = Math.round(maxBeforeGengu * 0.4);
  migrated10.campHealth = { hp: hpBeforeGengu, wounded: true, lastRegenAtMs: Date.now() };
  assert.strictEqual(CharacterProgression.allocateAttribute(migrated10, 'gengu', 11).ok, true);
  const maxAfterGengu = SaveContract.computeEffectiveStats(migrated10).maxHp;
  assert(maxAfterGengu > maxBeforeGengu);
  assert.strictEqual(migrated10.campHealth.hp, Math.round((hpBeforeGengu / maxBeforeGengu) * maxAfterGengu), 'Attribute allocation changing maxHp must proportionally lock HP');

  // 11D. 五抗 + 煞压透明算式（75% 满抗亮金 / 正数米白 / 跌破 0% 血红）
  const bootsFire = LootEngine.generateEquipmentByRarity('unique', 'nightmare', 'u_zhuque_boots');
  bootsFire.stats.fireResist = 115; // 确保扣减煞压后仍触顶 75%
  migrated10.bagEquipment.push(bootsFire);
  assert.strictEqual(CharacterProgression.allocateAttribute(migrated10, 'shenfa', 27).ok, true);
  migrated10.equipped.amulet = null; // 卸下全抗项链使雷/煞抗跌入负值检验血红警示
  migrated10.activeShaPressurePct = 35;
  assert.strictEqual(SaveContract.equipFromBag(migrated10, bootsFire.instanceId).ok, true);
  const eff5 = SaveContract.computeEffectiveStats(migrated10);
  assert.strictEqual(eff5.fiveResists.fire.effective, 75, 'Fire resist must cap at 75%');
  assert.strictEqual(eff5.fiveResists.fire.capped, true);
  assert.strictEqual(eff5.fiveResists.sha.negative, true, 'Unbuffered sha resist under -35% sha pressure must be negative (<0%)');
  assert(eff5.fiveResists.fire.formulaText.includes('披挂总抗') && eff5.fiveResists.fire.formulaText.includes('当前煞压'), 'Five-resist must output transparent formula');

  // 11E. DiabloSlateSystem 双分辨率几何门禁（375x667 u=31 / 390x844 u=33 / panelY>=94 / 10槽零重叠）
  const DiabloSlate = require('../pkg_loot/DiabloSlateSystem');
  const lay375 = DiabloSlate.computeSlateLayout({ windowWidth: 375, windowHeight: 667, safeTop: 20, safeBottom: 0, menuRect: { top: 51, bottom: 83, left: 291, width: 87, height: 32 } });
  const lay390 = DiabloSlate.computeSlateLayout({ windowWidth: 390, windowHeight: 844, safeTop: 47, safeBottom: 34, menuRect: { top: 51, bottom: 83, left: 291, width: 87, height: 32 } });
  assert.strictEqual(lay375.u, 31, '375x667 must resolve u = 31px');
  assert.strictEqual(lay390.u, 33, '390x844 must resolve u = 33px');
  assert(lay375.panelY >= 94 && lay375.panelBottom <= 667 && lay375.fitsSingleScreen, '375x667 slate must fit single screen below capsule');
  assert(lay390.panelY >= 94 && lay390.panelBottom <= 844 && lay390.fitsSingleScreen, '390x844 slate must fit single screen below capsule');
  const geom = DiabloSlate.TEN_SLOT_GEOMETRY;
  assert.strictEqual(geom.length, 10);
  for (let i = 0; i < geom.length; i += 1) {
    for (let j = i + 1; j < geom.length; j += 1) {
      const a = geom[i];
      const b = geom[j];
      const overlapX = Math.min(a.colEnd, b.colEnd) - Math.max(a.colStart, b.colStart);
      const overlapY = Math.min(a.rowEnd, b.rowEnd) - Math.max(a.rowStart, b.rowStart);
      assert(!(overlapX > 0 && overlapY > 0), `10-slot overlap between ${a.slot} and ${b.slot}`);
    }
  }
  // 11F. 链式属性达标不动点收敛 + 满包换双手防爆仓拦截
  const chainSave = SaveContract.createDefaultSave();
  chainSave.difficulty = 'nightmare';
  chainSave.progression.unlockedRealms.nightmare = true;
  chainSave.progression.level = 25;
  chainSave.progression.attrs = { bili: 30, shenfa: 15, gengu: 15, shenshi: 15 };
  chainSave.equipped.ringLeft = { instanceId: 'ch_r1', uid: 'ch_r1', name: '巨灵戒', slot: 'ringLeft', subType: 'ring', rarity: 'rare', stats: { biliBonus: 12 } };
  chainSave.equipped.belt = { instanceId: 'ch_b1', uid: 'ch_b1', name: '盘龙带', slot: 'belt', subType: 'belt', rarity: 'rare', requirements: { bili: 40 }, stats: { biliBonus: 10 } };
  const chainTarget = { instanceId: 'ch_w1', uid: 'ch_w1', name: '裂山弩', slot: 'mainHand', subType: 'heavy_crossbow', rarity: 'rare', reqLevel: 20, requirements: { bili: 50 }, stats: { atk: 120 } };
  const chainCheck = CharacterProgression.canEquip(chainSave, chainTarget, { excludeSlot: 'mainHand' });
  assert.strictEqual(chainCheck.met, true, 'Chained ring (+12) -> belt (req 40, +10) must satisfy bili 50 requirement');

  const fullBagSave = SaveContract.createDefaultSave();
  fullBagSave.equipped.mainHand = { instanceId: 'fb_hx1', uid: 'fb_hx1', name: '手弩甲', slot: 'mainHand', subType: 'hand_crossbow', rarity: 'white', stats: { atk: 12 } };
  fullBagSave.equipped.offHand = { instanceId: 'fb_hx2', uid: 'fb_hx2', name: '手弩乙', slot: 'offHand', subType: 'hand_crossbow', rarity: 'white', stats: { atk: 12 } };
  fullBagSave.bagEquipment = [{ instanceId: 'fb_xbow2h', uid: 'fb_xbow2h', name: '玄铁重弩', slot: 'mainHand', subType: 'heavy_crossbow', rarity: 'white', stats: { atk: 24 } }];
  while (fullBagSave.bagEquipment.length < SaveContract.MAX_BAG_EQUIPMENT) {
    const k = fullBagSave.bagEquipment.length;
    fullBagSave.bagEquipment.push({ instanceId: 'fb_pad_' + k, uid: 'fb_pad_' + k, name: '青松长弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'white', stats: { atk: 10 } });
  }
  const overSwap = SaveContract.equipFromBag(fullBagSave, 'fb_xbow2h', false);
  assert.strictEqual(overSwap.ok, false, 'Full bag must block 2-item return swap rather than overflowing MAX_BAG_EQUIPMENT');
  assert.strictEqual(fullBagSave.bagEquipment.length, SaveContract.MAX_BAG_EQUIPMENT);

  // 11G. 二次复核闭环：扩容包上限生效、逆序 6 跳属性链 10 轮收敛、不兼容副手属性前置排除、满包+满箱 240 格防吞装
  fullBagSave.progression.bagCapBonus = 2;
  const expandedSwap = SaveContract.equipFromBag(fullBagSave, 'fb_xbow2h', false);
  assert.strictEqual(expandedSwap.ok, true, 'Expanded bagCapBonus (+2 -> cap 42) must allow 40->41 swap');
  assert.strictEqual(fullBagSave.bagEquipment.length, 41);

  // 逆着 TEN_EQUIP_SLOTS 顺序构造 6 跳依赖链：boots -> legs -> ringRight -> belt -> amulet -> helm -> mainHand
  const revSave = SaveContract.createDefaultSave();
  revSave.difficulty = 'nightmare';
  revSave.progression.unlockedRealms.nightmare = true;
  revSave.progression.level = 25;
  revSave.progression.attrs = { bili: 20, shenfa: 15, gengu: 15, shenshi: 15 };
  revSave.equipped.boots = { instanceId: 'rv_6', uid: 'rv_6', name: '靴', slot: 'boots', subType: 'boots', rarity: 'rare', stats: { biliBonus: 5 } };
  revSave.equipped.legs = { instanceId: 'rv_5', uid: 'rv_5', name: '胫', slot: 'legs', subType: 'legs', rarity: 'rare', requirements: { bili: 25 }, stats: { biliBonus: 5 } };
  revSave.equipped.ringRight = { instanceId: 'rv_4', uid: 'rv_4', name: '右戒', slot: 'ringRight', subType: 'ring', rarity: 'rare', requirements: { bili: 30 }, stats: { biliBonus: 5 } };
  revSave.equipped.belt = { instanceId: 'rv_3', uid: 'rv_3', name: '带', slot: 'belt', subType: 'belt', rarity: 'rare', requirements: { bili: 35 }, stats: { biliBonus: 5 } };
  revSave.equipped.amulet = { instanceId: 'rv_2', uid: 'rv_2', name: '佩', slot: 'amulet', subType: 'amulet', rarity: 'rare', requirements: { bili: 40 }, stats: { biliBonus: 5 } };
  revSave.equipped.helm = { instanceId: 'rv_1', uid: 'rv_1', name: '冠', slot: 'helm', subType: 'helm', rarity: 'rare', requirements: { bili: 45 }, stats: { biliBonus: 5 } };
  const revBow = { instanceId: 'rv_0', uid: 'rv_0', name: '重弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'rare', requirements: { bili: 50 }, stats: { atk: 100 } };
  revSave.equipped.mainHand = revBow;
  const revEff = SaveContract.computeEffectiveStats(revSave);
  assert.strictEqual(revEff.slotStates.mainHand.sealed, false, '6-hop reverse-slot-order chain must converge in 10-pass fixed point');

  // 不兼容副手手弩提供 +20 臂力时，换双手重弩必须前置排除 offHand，严禁穿入后立刻自封
  const dropOffSave = SaveContract.createDefaultSave();
  dropOffSave.difficulty = 'nightmare';
  dropOffSave.progression.unlockedRealms.nightmare = true;
  dropOffSave.progression.level = 20;
  dropOffSave.progression.attrs = { bili: 35, shenfa: 15, gengu: 15, shenshi: 15 };
  dropOffSave.equipped.mainHand = { instanceId: 'do_hx1', uid: 'do_hx1', name: '手弩甲', slot: 'mainHand', subType: 'hand_crossbow', rarity: 'rare', stats: { atk: 20 } };
  dropOffSave.equipped.offHand = { instanceId: 'do_hx2', uid: 'do_hx2', name: '巨力副手弩', slot: 'offHand', subType: 'hand_crossbow', rarity: 'rare', stats: { atk: 20, biliBonus: 20 } };
  const need50Xbow = { instanceId: 'do_2h', uid: 'do_2h', name: '镇岳重弩', slot: 'mainHand', subType: 'heavy_crossbow', rarity: 'rare', requirements: { bili: 50 }, stats: { atk: 120 } };
  dropOffSave.bagEquipment = [need50Xbow];
  assert.strictEqual(SaveContract.equipFromBag(dropOffSave, 'do_2h', false).ok, false, 'Must exclude incompatible offHand bonus when checking 2H weapon requirements');

  // 40 格满行囊 + 240 格满大箱时，从大箱披挂双手重弩顶替双持手弩必须原子拒绝，绝不吞掉第 241 件
  const fullBoth = SaveContract.createDefaultSave();
  fullBoth.equipped.mainHand = { instanceId: 'fbo_1', uid: 'fbo_1', name: '手弩甲', slot: 'mainHand', subType: 'hand_crossbow', rarity: 'white', stats: { atk: 10 } };
  fullBoth.equipped.offHand = { instanceId: 'fbo_2', uid: 'fbo_2', name: '手弩乙', slot: 'offHand', subType: 'hand_crossbow', rarity: 'white', stats: { atk: 10 } };
  fullBoth.bagEquipment = [];
  for (let bi = 0; bi < SaveContract.MAX_BAG_EQUIPMENT; bi += 1) {
    fullBoth.bagEquipment.push({ instanceId: 'fbo_b_' + bi, uid: 'fbo_b_' + bi, name: '长弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'white', stats: { atk: 10 } });
  }
  const fboSt = SaveContract.ensureQiankunStashState(fullBoth);
  fboSt.equipment = [{ instanceId: 'fbo_st_2h', uid: 'fbo_st_2h', name: '玄铁重弩', slot: 'mainHand', subType: 'heavy_crossbow', rarity: 'white', stats: { atk: 25 } }];
  for (let si = 1; si < SaveContract.MAX_QIANKUN_STASH; si += 1) {
    fboSt.equipment.push({ instanceId: 'fbo_st_' + si, uid: 'fbo_st_' + si, name: '藏弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'white', stats: { atk: 10 } });
  }
  const blockedStashEq = SaveContract.equipFromQiankunStash(fullBoth, 'fbo_st_2h', false);
  assert.strictEqual(blockedStashEq.ok, false, 'Full bag + full 240 stash must block 2-item displacement without item loss');
  assert.strictEqual(SaveContract.getQiankunStashSummary(fullBoth).used, 240);

  console.log('ASSERTION_11_DIABLO2_10SLOT_MIGRATION_DUALRING_5RESISTS_SLATE: PASS');

  delete global.wx;
  console.log('ALL_V2_DIABLO_SYSTEMS_TESTS_PASS');
}

runAllV2Tests();
