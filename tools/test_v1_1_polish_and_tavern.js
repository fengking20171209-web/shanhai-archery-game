'use strict';

/**
 * 《山海猎魂录》V1.1 四大体验升级 + 村口酒肆·听风辨骨 专项自动化测试
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SaveContract = require('../core/SaveContract');
const DataRegistry = require('../core/DataRegistry');
const AutoEquipSystem = require('../core/AutoEquipSystem');
const BossAI = require('../core/BossAI');
const HuntController = require('../core/HuntController');
const AudioManager = require('../core/AudioManager');
const AdManager = require('../core/AdManager');
const AssetLoader = require('../core/AssetLoader');
const { MeleeAttackVfxSystem } = require('../core/MeleeAttackVfxSystem');
const { GameClubManager } = require('../core/GameClubManager');
const TavernSystem = require('../pkg_tavern/TavernSystem');

const results = [];

function runCase(name, fn) {
  fn();
  results.push({ name, status: 'PASS' });
}

function makeMockWx(store, hooks) {
  const h = hooks || {};
  const audioInstances = [];
  return {
    __audioInstances: audioInstances,
    getStorageSync(k) {
      return Object.prototype.hasOwnProperty.call(store, k) ? JSON.parse(JSON.stringify(store[k])) : '';
    },
    setStorageSync(k, v) {
      store[k] = JSON.parse(JSON.stringify(v));
    },
    removeStorageSync(k) {
      delete store[k];
    },
    getWindowInfo() {
      return { windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 47, bottom: 810, height: 763 } };
    },
    getSystemInfoSync() {
      return { windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 47, bottom: 810, height: 763 } };
    },
    getMenuButtonBoundingClientRect() {
      return { top: 51, bottom: 83, left: 296, right: 383, width: 87, height: 32 };
    },
    createInnerAudioContext() {
      const inst = {
        src: '', loop: false, volume: 1, playing: false,
        play() { this.playing = true; },
        stop() { this.playing = false; },
        destroy() { this.playing = false; },
        onEnded() {}, onError() {}
      };
      audioInstances.push(inst);
      return inst;
    },
    createGameClubButton(cfg) {
      if (typeof h.onCreateClub === 'function') h.onCreateClub(cfg);
      const btn = {
        visible: true,
        show() { this.visible = true; if (h.onShowClub) h.onShowClub(); },
        hide() { this.visible = false; if (h.onHideClub) h.onHideClub(); },
        destroy() { this.visible = false; }
      };
      return btn;
    },
    setInnerAudioOption() {},
    onShow() {}, onHide() {},
    onAudioInterruptionBegin() {}, onAudioInterruptionEnd() {},
    vibrateShort() {},
    showToast() {}
  };
}

function makeMockCtx() {
  const ops = { fillRect: 0, stroke: 0, arc: 0, ellipse: 0, drawImage: 0, fillText: 0 };
  return {
    ops,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arcTo() {},
    setLineDash() {},
    arc() { ops.arc += 1; },
    ellipse() { ops.ellipse += 1; },
    fill() {},
    stroke() { ops.stroke += 1; },
    fillRect() { ops.fillRect += 1; },
    strokeRect() {},
    fillText() { ops.fillText += 1; },
    strokeText() {},
    drawImage() { ops.drawImage += 1; },
    createLinearGradient() { return { addColorStop() {} }; },
    measureText(s) { return { width: String(s || '').length * 8 }; }
  };
}

try {
  // =========================================================================
  // 用例 1：一键最佳披挂（空主手识别远程流 / 近战主手屏蔽远程词条 / 封印不误穿 / 旧装不丢失）
  // =========================================================================
  runCase('Case1: 一键最佳披挂动态流派匹配、封印防误穿与旧装零丢失', () => {
    const store = {};
    global.wx = makeMockWx(store);
    const save = SaveContract.createDefaultSave();
    save.difficulty = 'nightmare';
    save.progression.unlockedRealms.nightmare = true;
    save.progression.level = 16;
    save.progression.attrs = { bili: 40, shenfa: 35, gengu: 30, shenshi: 30 };

    // 主手空置，包内有高伤重弩、珍品箭囊、普通白箭囊、未达力道解封的封印重弩、以及带加锁的旧身甲
    save.equipped.mainHand = null;
    save.equipped.offHand = {
      instanceId: 'old_white_quiver',
      name: '旧白柳箭囊',
      slot: 'offHand',
      subType: 'quiver',
      rarity: 'white',
      locked: true,
      stats: { atk: 4, extraArrows: 2 }
    };
    save.equipped.chest = null;
    save.bagEquipment = [
      {
        instanceId: 'bag_xbow_high',
        name: '玄铁重弩·穿云',
        slot: 'mainHand',
        subType: 'heavy_crossbow',
        rarity: 'rare',
        stats: { atk: 96, armorPen: 12, critBonus: 0.16, bossDmgBonus: 0.18, allMartialLevel: 1 }
      },
      {
        instanceId: 'bag_quiver_rare',
        name: '惊鸿珍品箭囊',
        slot: 'offHand',
        subType: 'quiver',
        rarity: 'rare',
        stats: { atk: 18, extraArrows: 8, drawSpeedBonus: 0.14, bossTimeSave: 1.2, freeFireCrowChance: 0.15 }
      },
      {
        instanceId: 'bag_sealed_xbow',
        name: '力道封印神弩',
        slot: 'mainHand',
        subType: 'heavy_crossbow',
        rarity: 'rare',
        requirements: { bili: 99 },
        stats: { atk: 999, armorPen: 80 }
      },
      {
        instanceId: 'bag_armor_ranged',
        name: '游侠疾风猎衣',
        slot: 'chest',
        subType: 'chest',
        rarity: 'rare',
        stats: { atk: 14, drawSpeedBonus: 0.15, extraArrows: 5, physReduction: 4 }
      },
      {
        instanceId: 'bag_armor_melee',
        name: '玄铁重甲护心衣',
        slot: 'chest',
        subType: 'chest',
        rarity: 'rare',
        stats: { atk: 12, armorPen: 14, physReduction: 18, allResist: 12, maxHp: 120, bossDmgBonus: 0.15 }
      }
    ];
    save.charms.stash = [
      { charmId: 'sc_test_1', charmType: 'small_charm', name: '山海小符', mf: 7, bonusAtk: 3 }
    ];

    // 远程流自动换装
    const rRes = AutoEquipSystem.applyAutoBestEquip(save);
    assert.strictEqual(rRes.ok, true);
    assert.strictEqual(rRes.changed, true);
    assert.strictEqual(rRes.archetype, 'ranged', '主手空置但包内有高伤重弩必须识别为远程流');
    assert.strictEqual(save.equipped.mainHand.instanceId, 'bag_xbow_high', '必须穿上可穿戴最高伤重弩，严禁穿封印装备');
    assert.strictEqual(save.equipped.offHand.instanceId, 'bag_quiver_rare', '远程流必须换上珍品箭囊');
    assert.strictEqual(save.charms.smallEquipped.length, 1, '非封印状态下必须自动装入护身符专袋');
    const returnedOld = save.bagEquipment.find((x) => x.instanceId === 'old_white_quiver');
    assert.ok(returnedOld && returnedOld.locked === true, '换下旧装备必须安全退回行囊并保留加锁标记');
    assert.ok(save.bagEquipment.some((x) => x.instanceId === 'bag_sealed_xbow'), '未解封装备必须留在行囊中不得误穿');
    assert.ok(rRes.summaryText.includes('披挂精进'), `必须返回纯中文提升飘字: ${rRes.summaryText}`);

    // 再次点击：全身已是最佳，禁止同分来回顶替
    const repeatRes = AutoEquipSystem.applyAutoBestEquip(save);
    assert.strictEqual(repeatRes.changed, false);
    assert.strictEqual(repeatRes.message, '当前已是最佳披挂');

    // 切换为近战主手兵器：自动屏蔽纯远程词条，选出高护体/破甲/气血重甲
    save.equipped.mainHand = {
      instanceId: 'melee_blade_1',
      name: '玄铁斩岳重刀',
      slot: 'mainHand',
      subType: 'heavy_blade',
      combatStyle: 'melee',
      rarity: 'rare',
      stats: { atk: 110, armorPen: 16 }
    };
    save.equipped.chest = save.bagEquipment.find((x) => x.instanceId === 'bag_armor_ranged') || save.equipped.chest;
    save.bagEquipment = save.bagEquipment.filter((x) => x.instanceId !== 'bag_armor_ranged');
    if (!save.bagEquipment.some((x) => x.instanceId === 'bag_armor_melee')) {
      save.bagEquipment.push({
        instanceId: 'bag_armor_melee',
        name: '玄铁重甲护心衣',
        slot: 'chest',
        subType: 'chest',
        rarity: 'rare',
        stats: { atk: 12, armorPen: 14, physReduction: 18, allResist: 12, maxHp: 120, bossDmgBonus: 0.15 }
      });
    }
    const mRes = AutoEquipSystem.applyAutoBestEquip(save);
    assert.strictEqual(mRes.archetype, 'melee', '穿戴近战重刀必须自动判定近战流');
    assert.strictEqual(save.equipped.chest.instanceId, 'bag_armor_melee', '近战流必须屏蔽纯远程箭容/疾弦词条并选出高护体破甲重甲');

    // 凡境下支持穿戴满足等级门槛的珍品兵器（严禁误穿超属性封印神器）
    save.difficulty = 'normal';
    save.equipped.mainHand = null;
    save.bagEquipment.push({
      instanceId: 'white_bow_ok',
      name: '普通青松弓',
      slot: 'mainHand',
      subType: 'two_hand_bow',
      rarity: 'white',
      stats: { atk: 20 }
    });
    const normRes = AutoEquipSystem.applyAutoBestEquip(save);
    assert.notStrictEqual(save.equipped.mainHand.instanceId, 'bag_sealed_xbow', '凡境下仍严禁强穿超属性封印装备');
    assert.strictEqual(normRes.ok, true);
  });

  // =========================================================================
  // 用例 2：第 2 关首领冰球平衡性（普通2枚/狂怒3枚/0.65s预警/1.8倍走廊/-22%速度/1HP击碎回气）
  // =========================================================================
  runCase('Case2: 第2关首领2/3枚冰球、0.65秒预警、1.8倍安全走廊、-22%初速与1点击碎回凝神', () => {
    const store = {};
    global.wx = makeMockWx(store);
    const save = SaveContract.createDefaultSave();
    save.prologueCompleted = true;
    const hc = HuntController.createHuntController({
      getSave: () => save,
      getAllData: () => DataRegistry.getAllData(),
      getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
      getCanvas: () => null,
      showToast: () => {},
      onConcluded: () => {}
    });
    assert.strictEqual(hc.startAct('forest_mist', { stageLevel: 2, directBoss: true }).ok, true);
    const st = hc.combat;
    assert.ok(st.boss && st.boss.aiPattern === 'frost_orb_barrage', '第1幕第2关首领必须启用寒霜冰球弹幕AI');
    st.monsters = [];
    st.spawnTimer = 999;

    // 推进至 patrol -> frost_telegraph (0.65s)
    st.boss.phase = 'patrol';
    st.boss.projCooldown = 0.04;
    st.boss.skillCooldown = 10;
    hc.update(0.05);
    assert.strictEqual(st.boss.phase, 'frost_telegraph', '释放冰球前必须进入 0.65 秒地面寒霜预警阶段');
    assert.strictEqual(st.boss.frostTelegraphDuration, 0.65);
    assert.strictEqual(st.frostTelegraphs.length, 2, '普通态预警弹道必须为 2 枚交错冰球');
    assert.strictEqual(st.enemyProjectiles.length, 0, '预警期间冰球尚未脱手');

    // 推进满 0.65s 释放 2 枚冰球
    for (let i = 0; i < 14 && st.boss.phase === 'frost_telegraph'; i += 1) {
      hc.update(0.05);
    }
    const normalOrbs = st.enemyProjectiles.filter((p) => p.type === 'frost_orb' && p.active);
    assert.strictEqual(normalOrbs.length, 2, '普通态必须发射恰好 2 枚寒霜冰球');
    const gapNormal = Math.abs(normalOrbs[1].targetX - normalOrbs[0].targetX) - (normalOrbs[0].radius + normalOrbs[1].radius);
    assert.ok(gapNormal >= st.playerHitbox.w * 1.8, `普通态双冰球净距(${gapNormal})必须 >= 1.8倍玩家宽(${st.playerHitbox.w * 1.8})`);
    assert.ok(Math.abs(normalOrbs[0].speedScale - 0.78) < 0.01, '冰球初速必须下调约 22% (speedScale=0.78)');

    // 1 点可破坏受击：箭矢击碎冰球回复凝神值
    st.qi = 40;
    const orb0 = normalOrbs[0];
    assert.strictEqual(orb0.hp, 1);
    hc.handleSingleArrowImpact(st, { prevX: orb0.x, prevY: orb0.y + 40, x: orb0.x, y: orb0.y, chargeRatio: 0.9 });
    assert.strictEqual(orb0.active, false, '玩家箭矢 1 击必须凌空击碎冰球');
    assert.ok(st.qi >= 52, `击碎冰球必须回复凝神值 (qi=${st.qi})`);

    // 移动圈横移闪避测试
    const origX = st.playerPosX;
    const moveRes = hc.triggerPlayerSidestep(108);
    assert.strictEqual(moveRes.ok, true);
    for (let i = 0; i < 5; i += 1) hc.update(0.05);
    assert.ok(Math.abs(st.playerPosX - 108) < 3 && st.playerPosX !== origX, '点按移动圈必须平滑横移身位');

    // 半血狂怒态：释放 3 枚宽扇形冰球（~52°）且保持 >= 1.8 倍安全走廊，并验证近战劈碎 1-HP 冰球
    st.enemyProjectiles = [];
    st.boss.hp = Math.floor(st.boss.maxHp * 0.40);
    st.boss.phase = 'patrol';
    st.boss.projCooldown = 0.04;
    st.boss.skillCooldown = 10;
    hc.update(0.05);
    assert.strictEqual(st.boss.enraged, true, '半血以下必须进入狂怒姿态');
    assert.strictEqual(st.boss.phase, 'frost_telegraph');
    assert.strictEqual(st.frostTelegraphs.length, 3, '半血狂怒态预警弹道必须为 3 枚宽扇冰球');
    for (let i = 0; i < 14 && st.boss.phase === 'frost_telegraph'; i += 1) {
      hc.update(0.05);
    }
    const enragedOrbs = st.enemyProjectiles.filter((p) => p.type === 'frost_orb' && p.active);
    assert.strictEqual(enragedOrbs.length, 3, '半血狂怒态必须发射恰好 3 枚寒霜冰球');
    const sortedXs = enragedOrbs.map((o) => o.targetX).sort((a, b) => a - b);
    const gapL = (sortedXs[1] - sortedXs[0]) - 24;
    const gapR = (sortedXs[2] - sortedXs[1]) - 24;
    assert.ok(gapL >= st.playerHitbox.w * 1.8 && gapR >= st.playerHitbox.w * 1.8, `狂怒态三冰球相邻净距(${gapL}, ${gapR})必须 >= 1.8倍玩家宽`);

    // 近战攻击同样可 1 击劈碎冰球并回复凝神值
    st.qi = 30;
    const mOrb = enragedOrbs[1];
    const mSwing = hc.triggerPlayerMeleeAttack('heavy', mOrb.x, mOrb.y);
    assert.ok(mSwing.shatteredOrbs >= 1 && !mOrb.active, '近战挥砍必须可 1 击劈碎飞行中冰球');
    assert.ok(st.qi >= 42, '近战劈碎冰球必须回复凝神值');
  });

  // =========================================================================
  // 用例 3：巨熊蓄力 roar_bear + 命中 claw_tear + L1 瞬态闪避（0.28 -> 0.10）+ 四层爪痕 + 近战顿帧
  // =========================================================================
  runCase('Case3: 巨熊嘶吼与重爪L1瞬态闪避、四层高反差爪痕碎石与近战重击顿帧', () => {
    const store = {};
    global.wx = makeMockWx(store);
    AudioManager.init(false);
    AudioManager.playBgm('camp', null, true);
    const beforeDuck = AudioManager.getDebugStatus().ducking.triggerCount;

    const sys = new MeleeAttackVfxSystem({ width: 390, height: 844 }, { audioManager: AudioManager });
    sys.registerMonster({ id: 'bear_roar_test', name: '裂山大黑熊', mountType: 'ground', x: 195, y: 460, initialCooldownSec: 0.05, damage: 22 });

    // 推进进入 WINDUP -> 立即触发 roar_bear + L1 瞬态闪避（0.28 -> 0.10）
    sys.update(0.06, () => {});
    const dbgAfterRoar = AudioManager.getDebugStatus();
    assert.strictEqual(sys.roarTriggerCount, 1, '巨熊蓄力初帧必须触发 roar_bear');
    assert.strictEqual(dbgAfterRoar.lastSfxId, 'roar_bear', '最近触发 SFX 必须刷新为 roar_bear');
    assert.strictEqual(dbgAfterRoar.ducking.triggerCount, beforeDuck + 1, 'roar_bear 必须递增 L1 瞬态闪避计数');
    assert.ok(dbgAfterRoar.bgmVolume <= 0.11, `BGM 音量应从 0.28 瞬时压低至 0.10，实际 ${dbgAfterRoar.bgmVolume}`);

    // 继续推进至 LUNGE 命中 -> 触发 claw_tear + 四层高反差爪痕 + 8-12 颗碎石粒子
    for (let i = 0; i < 18; i += 1) {
      sys.update(0.05, () => {});
    }
    assert.ok(sys.clawTearTriggerCount >= 1, '扑击命中帧必须触发 claw_tear');
    assert.ok(sys.activeClawFx.length >= 1, '必须生成四层高反差爪痕特效');
    const fx = sys.activeClawFx[sys.activeClawFx.length - 1];
    assert.strictEqual(fx.layers, 4);
    assert.strictEqual(fx.duration, 0.45, '底层焦黑地裂残痕必须停留 0.45 秒渐隐');
    assert.ok(fx.shards.length >= 8 && fx.shards.length <= 25, `落点必须迸发 8-25 颗高光碎石，实际 ${fx.shards.length}`);
    const mockCtx = makeMockCtx();
    const draws = sys.renderMeleeOverlay(mockCtx);
    assert.ok(draws >= 25, `四层爪痕+碎石叠绘调用数过低 (${draws})`);

    // 近战角色重劈/破军震地命中注入 45-65ms 顿帧 + 3-4px 纵向微震 + 怪物白闪
    const save = SaveContract.createDefaultSave();
    save.prologueCompleted = true;
    const hc = HuntController.createHuntController({
      getSave: () => save,
      getAllData: () => DataRegistry.getAllData(),
      getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
      getCanvas: () => null,
      showToast: () => {},
      onConcluded: () => {}
    });
    hc.startAct('forest_mist', { stageLevel: 1 });
    const st = hc.combat;
    const targetM = st.monsters[0];
    targetM.hp = 500;
    const heavyRes = hc.triggerPlayerMeleeAttack('heavy', targetM.x, targetM.y);
    assert.ok(heavyRes.hitCount >= 1, '近战重劈必须命中目标');
    assert.ok(st.hitStopTimer >= 0.045 && st.hitStopTimer <= 0.065, `重劈顿帧应在 45-65ms 之间，实际 ${st.hitStopTimer}`);
    assert.ok(st.verticalShakeAmp >= 3.0 && st.verticalShakeAmp <= 4.0, `纵向微震应在 3-4px，实际 ${st.verticalShakeAmp}`);
    assert.ok(targetM.hitFlashTimer > 0, '受击怪物必须触发白闪');
    const slamRes = hc.triggerPlayerMeleeAttack('slam', targetM.x, targetM.y);
    assert.strictEqual(slamRes.hitStopMs, 65, '破军震地绝技必须注入 65ms 顿帧');
    AudioManager.stopBgm();
  });

  // =========================================================================
  // 用例 4：村口酒肆五重闯关、每日3竹牌、免广告续牌、鼓励奖零扣金、头彩唯一锁、铁匠铺百炼与游戏圈隐藏
  // =========================================================================
  runCase('Case4: 村口酒肆五重概率、零扣金鼓励奖、第5重唯一锁、铁匠铺图纸百炼与游戏圈隔离', () => {
    const store = {};
    let clubVisible = false;
    global.wx = makeMockWx(store, {
      onShowClub() { clubVisible = true; },
      onHideClub() { clubVisible = false; }
    });
    AdManager.resetInstanceForTest();
    const save = SaveContract.createDefaultSave();
    const day1Ms = Date.now();
    const day2Ms = day1Ms + 24 * 3600 * 1000;
    const tState = SaveContract.ensureTavernState(save, day1Ms);
    assert.strictEqual(tState.tickets, 3, '新号每日默认赠送 3 枚酒肆竹牌');

    // 1) 五重确定性判定校验
    assert.strictEqual(TavernSystem.evaluateStageOutcome(1, 'big', [4, 4, 4]).win, true, '第1重三骨同点(12点)选大势亦算过关');
    assert.strictEqual(TavernSystem.evaluateStageOutcome(2, 'big', [4, 4, 4]).win, false, '第2重三骨同音必须算掌柜守擂成功');
    assert.strictEqual(TavernSystem.evaluateStageOutcome(2, 'big', [4, 4, 4]).houseDefended, true);
    assert.strictEqual(TavernSystem.evaluateStageOutcome(3, 'odd', [1, 2, 2]).win, false, '第3重总点5小于7必须判负');
    assert.strictEqual(TavernSystem.evaluateStageOutcome(3, 'odd', [3, 4, 4]).win, true, '第3重总点11单数且>=7必须过关');
    assert.strictEqual(TavernSystem.evaluateStageOutcome(4, 'mid', [3, 4, 4]).win, true, '第4重中音(9-12)11点必须过关');
    assert.strictEqual(TavernSystem.evaluateStageOutcome(4, 'mid', [4, 4, 4]).win, false, '第4重三骨同音必须避开判负');
    assert.strictEqual(TavernSystem.evaluateStageOutcome(5, 'qi_left', [3, 4, 5], () => 0.71).win, true, '第5重 <0.72 判定过关');
    assert.strictEqual(TavernSystem.evaluateStageOutcome(5, 'qi_left', [3, 4, 5], () => 0.73).win, false, '第5重 >=0.72 判定失手');

    // 2) 零虚拟币投入 + 失手鼓励奖绝不倒扣猎金
    const goldBefore = save.gold;
    const sess = TavernSystem.createTavernSession(save, { nowMs: day1Ms });
    const startRes = TavernSystem.startTavernRun(save, sess, { instantShake: true, fixedDice: [1, 2, 2], nowMs: day1Ms });
    assert.strictEqual(startRes.ok, true);
    assert.strictEqual(save.gold, goldBefore, '开盅仅耗 1 枚竹牌，绝不扣除玩家猎金');
    assert.strictEqual(save.tavern.tickets, 2);
    const lossRes = TavernSystem.submitStageChoice(save, sess, 'big', { fixedDice: [1, 2, 2], instantReveal: true });
    assert.strictEqual(lossRes.result.win, false);
    assert.strictEqual(save.gold, goldBefore + 15, '第1重失手必须发放 15 猎金鼓励奖且零扣原资产');
    assert.strictEqual(save.materials.meat_roast_feast, 1, '第1重失手必须发放山珍烤肉×1');

    // 3) 第 5 重当日头彩唯一锁 + 绝不含暗金装备
    const bagLenBefore = save.bagEquipment.length;
    TavernSystem.startTavernRun(save, sess, { startStage: 5, instantShake: true, nowMs: day1Ms });
    const goldBeforeS5 = save.gold;
    const s5First = TavernSystem.submitStageChoice(save, sess, 'qi_left', { instantReveal: true, rngFn: () => 0.1 });
    assert.strictEqual(s5First.result.win, true);
    assert.strictEqual(s5First.result.grandPrizeFirstToday, true);
    assert.strictEqual(save.tavern.dailyGrandPrizeClaimed, true, '领取头彩后当日唯一锁必须置 true');
    assert.strictEqual(save.gold, goldBeforeS5 + 2200);
    assert.strictEqual(save.materials.bp_tavern_rare_master, 1);
    assert.strictEqual(save.materials.forge_quench_essence, 10);
    assert.strictEqual(save.bagEquipment.length, bagLenBefore, '酒肆第5重绝不直接掉落暗金装备');

    // 同日第二次通关第 5 重：折算为 900 猎金 + 40 精铁 + 5 淬火精华，绝不重复发宗师整图
    TavernSystem.startTavernRun(save, sess, { startStage: 5, instantShake: true, nowMs: day1Ms });
    const goldBeforeS5Repeat = save.gold;
    const s5Repeat = TavernSystem.submitStageChoice(save, sess, 'qi_right', { instantReveal: true, rngFn: () => 0.1 });
    assert.strictEqual(s5Repeat.result.grandPrizeFirstToday, false);
    assert.strictEqual(save.gold, goldBeforeS5Repeat + 900);
    assert.strictEqual(save.materials.bp_tavern_rare_master, 1, '同日二次通关不得重复领取宗师珍品整图');

    // 4) 竹牌耗尽 -> 激励视频 noAdFallbackMode 续牌（每日限 2 次）+ 跨天重置 3 枚竹牌
    assert.strictEqual(save.tavern.tickets, 0);
    let ad1 = null;
    SaveContract.refillTavernTicketViaAd(save, { noAdFallbackMode: true, nowMs: day1Ms }, (r) => { ad1 = r; });
    assert.strictEqual(ad1 && ad1.ok, true);
    assert.strictEqual(ad1.noAdFallbackMode, true);
    assert.strictEqual(save.tavern.tickets, 1);
    let ad2 = null;
    SaveContract.refillTavernTicketViaAd(save, { noAdFallbackMode: true, nowMs: day1Ms }, (r) => { ad2 = r; });
    assert.strictEqual(ad2 && ad2.ok, true);
    let ad3 = null;
    SaveContract.refillTavernTicketViaAd(save, { noAdFallbackMode: true, nowMs: day1Ms }, (r) => { ad3 = r; });
    assert.strictEqual(ad3 && ad3.ok, false, '请掌柜添酒每日上限必须严格限制为 2 次');

    // 跨天重置 3 枚竹牌与头彩锁
    save.tavern.tickets = 0;
    const nextDayState = SaveContract.ensureTavernState(save, day2Ms);
    assert.strictEqual(nextDayState.tickets, 3, '跨天必须自动免费补足 3 枚酒肆竹牌');
    assert.strictEqual(nextDayState.dailyAdRefills, 0);
    assert.strictEqual(nextDayState.dailyGrandPrizeClaimed, false);

    // 5) V2 铁匠铺已全面废除锻造图纸，改为神炉注灵点化凡品底材为高四级亮金黄装（严禁产出暗金）
    const PureBlacksmithV2 = require('../pkg_loot/PureBlacksmithV2');
    const forgeDisabled = SaveContract.craftFromTavernBlueprint(save, 'tavern_forge_rare_master');
    assert.strictEqual(forgeDisabled.ok, false, 'V2 必须彻底废除旧锻造图纸接口');
    save.progression.imbueChargesByRealm = { normal: 1, nightmare: 1, hell: 1 };
    save.bagEquipment.push({ instanceId: 'white_imbue_bow', uid: 'white_imbue_bow', name: '青松长弓', slot: 'mainHand', subType: 'two_hand_bow', rarity: 'white', stats: { atk: 14 } });
    const imbueOut = PureBlacksmithV2.imbueWhiteEquipmentToRare(save, 'white_imbue_bow');
    assert.strictEqual(imbueOut.ok, true, `神炉注灵必须成功点化白色底材: ${imbueOut.message}`);
    assert.strictEqual(imbueOut.item.rarity, 'rare', '神炉注灵必须产出亮金黄装且不得产出暗金');

    // 6) 酒肆分包渲染（含无 WebP 兜底）+ GameClubManager 打开隐藏/关闭恢复闭环
    const clubMgr = new GameClubManager();
    clubMgr.showInCamp({ icon: 'assets/ui/btn_game_club.png' });
    assert.strictEqual(clubVisible, true, '营地界面应显示游戏圈按钮');
    clubMgr.hideForBattleOrModal();
    assert.strictEqual(clubVisible, false, '打开村口酒肆时必须隐藏微信游戏圈按钮');
    const tCtx = makeMockCtx();
    TavernSystem.renderTavernOverlay(tCtx, null, {
      windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34,
      menuRect: { top: 51, bottom: 83, left: 296, right: 383, width: 87, height: 32 }
    }, save, sess, {
      drawButton() {},
      registerHit() {},
      onClose() {}, onStartRun() {}, onShakeAgain() {}, onChoose() {}, onCashOut() {}, onAdvance() {}, onRefillTicket() {}
    });
    assert.ok(tCtx.ops.fillText >= 4, '酒肆港漫兜底渲染必须正常绘制纯中文界面');
    clubMgr.showInCamp({ icon: 'assets/ui/btn_game_club.png' });
    assert.strictEqual(clubVisible, true, '关闭酒肆回营必须恢复游戏圈显示');

    // 7) 核验分包音频与 WebP 资产落位 pkg_tavern/
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'pkg_tavern', 'images', 'bg_tavern_table.webp')));
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'pkg_tavern', 'audio', 'roar_bear.wav')));
    assert.ok(fs.statSync(path.join(__dirname, '..', 'pkg_tavern', 'audio', 'roar_bear.wav')).size <= 35 * 1024);
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'pkg_tavern', 'audio', 'claw_tear.wav')));
    assert.ok(fs.statSync(path.join(__dirname, '..', 'pkg_tavern', 'audio', 'claw_tear.wav')).size <= 35 * 1024);
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'pkg_tavern', 'audio', 'bgm_tavern_dice.mp3')));
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'pkg_tavern', 'audio', 'tavern_dice_hit.wav')));
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'pkg_tavern', 'audio', 'tavern_cup_slam.wav')));
  });

  // =========================================================================
  // 用例 5：AudioManager 按ID独立冷却与槽位抢占复用 + 酒肆 0.60s 摇盅多段声画时序与弹跳
  // =========================================================================
  runCase('Case5: AudioManager按ID独立冷却与通道抢占、酒肆0.60s摇盅三拍落案与物理弹跳', () => {
    const store = {};
    const playedLog = [];
    const stoppedLog = [];
    const wxMock = makeMockWx(store);
    wxMock.createInnerAudioContext = function createLoggedAudio() {
      const inst = {
        src: '', loop: false, volume: 1, playing: false,
        play() { this.playing = true; playedLog.push(this.src); },
        stop() { if (this.playing) stoppedLog.push(this.src); this.playing = false; },
        seek() {},
        destroy() { this.playing = false; },
        onEnded() {}, onError() {}
      };
      wxMock.__audioInstances.push(inst);
      return inst;
    };
    global.wx = wxMock;
    AudioManager.destroyAllForTest();
    AudioManager.init(false);
    AudioManager.setSubpackageReady('pkg_tavern', true);

    // 1) 跨 ID 连续在同毫秒内触发：100% 全部放行并真实调用 ctx.play()
    const baseMs = 50000;
    const playedBefore = playedLog.length;
    assert.strictEqual(AudioManager.play('roar_bear', { nowMs: baseMs }), true, 'roar_bear 首次必须返回 true');
    assert.strictEqual(AudioManager.play('claw_tear', { nowMs: baseMs }), true, '跨 ID claw_tear 同毫秒必须返回 true');
    assert.strictEqual(AudioManager.play('hit_crit', { nowMs: baseMs }), true, '跨 ID hit_crit 同毫秒必须返回 true');
    assert.strictEqual(playedLog.length - playedBefore, 3, '连续 3 个不同 ID 音效必须 100% 触发真实播放回调');

    // 2) 同 ID 冷却期内拦截且绝不误触发 BGM 闪避；越过 650ms 冷却后放行并优先复用同 ID 槽位
    const duckBeforeBlock = AudioManager.getDebugStatus().ducking.triggerCount;
    assert.strictEqual(AudioManager.play('roar_bear', { nowMs: baseMs + 120 }), false, 'roar_bear 650ms 内重复必须被独立冷却拦截');
    assert.strictEqual(AudioManager.play('roar_bear', { nowMs: baseMs + 500 }), false, 'roar_bear 500ms 仍处 650ms 冷却期内必须拦截');
    assert.strictEqual(AudioManager.getDebugStatus().ducking.triggerCount, duckBeforeBlock, '被冷却拦截的音效严禁触发 BGM 闪避');
    assert.strictEqual(playedLog.length - playedBefore, 3, '被冷却拦截严禁触发真实播放回调');
    assert.strictEqual(AudioManager.play('roar_bear', { nowMs: baseMs + 670 }), true, '越过 650ms 冷却后 roar_bear 必须恢复播放');
    assert.ok(AudioManager.getDebugStatus().sameIdReuseCount >= 1, '同 ID 再次播放必须复用既有槽位');

    // 3) 并发槽位全部占满时，低优先级普通音效槽位必须被高优先级关键音效抢占，绝不静默丢弃
    for (let k = 0; k < 7; k += 1) {
      AudioManager.play(k % 2 === 0 ? 'arrow_shot' : 'bow_draw', { nowMs: baseMs + 700 + k });
    }
    const beforePreempt = AudioManager.getDebugStatus().preemptCount;
    assert.strictEqual(AudioManager.play('cup_shake', { nowMs: baseMs + 800 }), true, '满池时关键酒肆音效必须抢占成功');
    assert.strictEqual(AudioManager.play('claw_tear', { nowMs: baseMs + 1100 }), true, '满池时高优战斗音效必须抢占成功');
    assert.ok(AudioManager.getDebugStatus().preemptCount > beforePreempt, '槽位打满必须真实执行低优/同类槽位抢占');
    assert.ok(AudioManager.getActiveInstanceCount() <= AudioManager.MAX_AUDIO_INSTANCES, '并发实例数严格不超过 10 路');

    // 4) Task 1 & Task 2：酒肆 0.60s 摇盅时长、0.00/0.18/0.36 撞壁 + 0.55 落案音效时序 + 二阶弹跳挤压
    assert.ok(TavernSystem.TAVERN_SHAKE_DURATION >= 0.55 && TavernSystem.TAVERN_SHAKE_DURATION === 0.60, `摇盅时长必须锁定 0.60s (>=0.55s)，实际 ${TavernSystem.TAVERN_SHAKE_DURATION}`);
    const save = SaveContract.createDefaultSave();
    const sess = TavernSystem.createTavernSession(save);
    playedLog.length = 0;
    const stStart = TavernSystem.startTavernRun(save, sess, { instantShake: false, fixedDice: [4, 5, 5] });
    assert.strictEqual(stStart.ok, true);
    assert.strictEqual(sess.phase, 'shaking');
    assert.strictEqual(sess.shakeCuesFired.hit0, true, '0.00s 必须立即触发首拍骰骨撞壁声');

    TavernSystem.stepTavernSession(save, sess, 0.20);
    assert.strictEqual(sess.shakeCuesFired.hit1, true, '0.18s 必须触发第二拍骰骨撞壁声');
    TavernSystem.stepTavernSession(save, sess, 0.18);
    assert.strictEqual(sess.shakeCuesFired.hit2, true, '0.36s 必须触发第三拍骰骨撞壁声');
    TavernSystem.stepTavernSession(save, sess, 0.14); // 0.52s -> 处于 0.48~0.60s 砸落二阶阻尼弹跳区间
    const slamTf = TavernSystem.computeCupSlamTransform(sess);
    assert.ok(Math.abs(slamTf.dy) > 0.2 && slamTf.sx !== 1 && slamTf.sy !== 1, `0.48~0.60s 必须呈现二阶阻尼弹跳与挤压回弹: ${JSON.stringify(slamTf)}`);
    TavernSystem.stepTavernSession(save, sess, 0.05); // 0.57s -> 越过 0.55s 重扣落案
    assert.strictEqual(sess.shakeCuesFired.slam, true, '0.55s 必须触发铜盅重扣落案音效');
    assert.ok(playedLog.some((s) => s.includes('tavern_cup_slam')), `必须真实播放铜盅重扣音效，实际 ${JSON.stringify(playedLog)}`);
    TavernSystem.stepTavernSession(save, sess, 0.05); // 0.62s -> 结束摇盅进入择音
    assert.strictEqual(sess.phase, 'choose', '满 0.60s 后必须自然转入择音阶段');
  });

  console.log(JSON.stringify({
    total: results.length,
    passed: results.filter((r) => r.status === 'PASS').length,
    cases: results
  }, null, 2));
} finally {
  delete global.wx;
}
