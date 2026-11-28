const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { GameClubManager } = require('../core/GameClubManager');
const { GodBowTrialPrologue } = require('../core/GodBowTrialPrologue');
const { MeleeAttackVfxSystem } = require('../core/MeleeAttackVfxSystem');
const { QuestNarrativeDirector } = require('../core/QuestNarrativeDirector');
const { PetrifyShatterSystem, PETRIFY_PHASE_MS } = require('../core/PetrifyShatterSystem');
const LootLockerCeremony = require('../pkg_loot/LootLockerCeremony');
const SaveContract = require('../core/SaveContract');
const AdManager = require('../core/AdManager');

const report = [];
function runCase(name, fn) {
  fn();
  report.push({ name, status: 'PASS' });
}

// 1. Web 预览环境 (:18090) 无 wx 时安全降级测试
runCase('GameClubManager: Web预览无wx环境静默降级不报错', () => {
  const mgr = new GameClubManager();
  const res = mgr.showInCamp({}, null);
  assert.strictEqual(res.active, false);
  assert.strictEqual(mgr.getState().hasInstance, false);
});

// 2. 微信真机环境胶囊避让与严格单例防重影测试
runCase('GameClubManager: 微信胶囊安全区换算与进出战斗单例复用', () => {
  let createCount = 0;
  let showCount = 0;
  let hideCount = 0;
  const mockWx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, safeArea: { top: 47 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 290, right: 378 }),
    createGameClubButton: (cfg) => {
      createCount += 1;
      return {
        style: { ...cfg.style },
        show: () => { showCount += 1; },
        hide: () => { hideCount += 1; },
        destroy: () => {},
      };
    },
  };
  const mgr = new GameClubManager();
  const first = mgr.showInCamp({ size: 44, margin: 12 }, mockWx);
  assert.strictEqual(first.active, true);
  assert.strictEqual(first.rect.top, 92); // 胶囊底80 + 12px安全间距
  assert.strictEqual(first.rect.left, 334); // 390 - 44 - 12

  mgr.hideForBattleOrModal();
  assert.strictEqual(mgr.getState().visible, false);
  assert.strictEqual(hideCount, 1);

  // 再次回营地：必须复用同一实例，绝不重复创建第2个悬浮按钮！
  mgr.showInCamp({ size: 44, margin: 12 }, mockWx);
  assert.strictEqual(createCount, 1);
  assert.strictEqual(showCount, 2);
});

// 3. 游戏圈图标字节数 <= 50KB 门禁测试
runCase('GameClubAsset: 国风游戏圈按钮图标严格小于50KB', () => {
  const iconFile = path.join(__dirname, '../assets/ui/btn_game_club.png');
  const stat = fs.statSync(iconFile);
  assert.ok(stat.size > 0 && stat.size <= 50 * 1024, `图标超限: ${stat.size} bytes`);
});

// 4. 前 25 秒满级神弓首关锁血、巨熊高潮、三道暗金光柱与存档交接测试
runCase('GodBowTrialPrologue: 25秒神弓爽射、锁血保底与三道暗金光柱交接', () => {
  const trial = new GodBowTrialPrologue({ prologueCompleted: false });
  assert.strictEqual(trial.shouldTriggerOnBoot(), true);
  const buff = trial.startTrial();
  assert.strictEqual(buff.multiShotCount, 5);
  assert.strictEqual(buff.infiniteGoldenReload, true);
  // 玩家即使受到致命伤也锁在 25% 气血 (120 * 0.25 = 30)，绝不暴毙退游
  assert.strictEqual(trial.clampTrialPlayerHp(-50, 120), 30);

  let bossEvent = null;
  let beams = [];
  let donePayload = null;

  trial.update(15.0, {
    onSpawnClimaxBear: (b) => { bossEvent = b; },
  });
  assert.ok(bossEvent && bossEvent.guaranteedTripleBeam);

  trial.update(10.5, {
    onLootBeamBurst: (b) => { beams = b; },
    onTrialComplete: (p) => { donePayload = p; },
  });
  assert.strictEqual(beams.length, 3);
  assert.ok(donePayload && donePayload.prologueCompleted === true);
  assert.strictEqual(donePayload.nextStageId, 'act1_stage1');
});

// 5. 近战四段式扑击：地面巨熊 + 左上树冠猿妖俯冲 + 平射不锁死 + Canvas 爪痕渲染测试
runCase('MeleeAttackVfxSystem: 地面巨熊与树冠猿妖扑击扣血、防平射锁死与Canvas爪痕', () => {
  const sys = new MeleeAttackVfxSystem({ width: 375, height: 667 });
  sys.registerMonster({ id: 'bear_ground', name: '重甲巨熊', mountType: 'ground', x: 188, y: 420, initialCooldownSec: 0.2, damage: 22 });
  sys.registerMonster({ id: 'ape_canopy', name: '树冠猿妖', mountType: 'canopy', x: 92, y: 95, initialCooldownSec: 0.2, damage: 15 });

  let playerHp = 120;
  const hitLogs = [];
  let totalCanvasCalls = 0;
  const mockCtx = {
    save() {},
    restore() {},
    fillRect() {},
    beginPath() {},
    moveTo() {},
    quadraticCurveTo() {},
    stroke() {},
    lineTo() {},
    arc() {},
  };

  // 模拟 4.5 秒战斗：期间玩家每 0.2 秒疯狂普通平射巨熊，验证绝不会把巨熊硬直锁死在原地！
  for (let step = 0; step < 90; step++) {
    if (step % 4 === 0) {
      const res = sys.onPlayerArrowHit('bear_ground', { isWeakspotHit: false, armorJustBroken: false });
      assert.strictEqual(res.interrupted, false);
    }
    sys.update(0.05, (dmgEvt) => {
      playerHp -= dmgEvt.damage;
      assert.strictEqual(dmgEvt.timePenaltySec, 0); // 确认无双罚扣时间
      hitLogs.push(dmgEvt);
    });
    totalCanvasCalls += sys.renderMeleeOverlay(mockCtx);
  }

  assert.ok(playerHp < 120, `期望玩家被近战扑击扣血，实际气血仍为 ${playerHp}`);
  assert.ok(hitLogs.some(x => x.monsterId === 'bear_ground'), '地面巨熊必须成功打出近战伤害');
  assert.ok(hitLogs.some(x => x.monsterId === 'ape_canopy'), '树冠猿妖必须完成抛物线俯冲并打出伤害');
  assert.ok(totalCanvasCalls >= 8, `期望Canvas裂屏爪痕正常绘制，实际调用数 ${totalCanvasCalls}`);
});

// 6. 破招红圈精准打断测试
runCase('MeleeAttackVfxSystem: 蓄力期射中破招红圈成功打断进入硬直', () => {
  const sys = new MeleeAttackVfxSystem({ width: 375, height: 667 });
  sys.registerMonster({ id: 'bear_2', name: '重甲巨熊', mountType: 'ground', x: 188, y: 420, initialCooldownSec: 0.05, damage: 20 });
  sys.update(0.1, () => {});
  const m = sys.monsters.get('bear_2');
  assert.strictEqual(m.phase, 'WINDUP');
  const parry = sys.onPlayerArrowHit('bear_2', { isWeakspotHit: true, armorJustBroken: false });
  assert.strictEqual(parry.interrupted, true);
  assert.strictEqual(m.phase, 'STUNNED');
});

// 7. HuntController 正式接线验证：25秒射日神弓首关五连散射、25%锁血、14s披甲巨熊、25s三道暗金光柱并无缝切入第1关
runCase('HuntController: 25秒神弓序章五连散射、25%锁血、三道暗金光柱与无缝切入第1关', () => {
  const memStore = {};
  global.wx = {
    getStorageSync: (k) => memStore[k],
    setStorageSync: (k, v) => { memStore[k] = v; },
    removeStorageSync: (k) => { delete memStore[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 47, bottom: 810, height: 763 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 290, right: 378, width: 88, height: 32 }),
    vibrateShort: () => {},
    showToast: () => {},
  };
  const SaveContract = require('../core/SaveContract');
  const DataRegistry = require('../core/DataRegistry');
  const HuntController = require('../core/HuntController');

  const save = SaveContract.createDefaultSave();
  assert.strictEqual(save.prologueCompleted, false);
  const hc = HuntController.createHuntController({
    getSave: () => save,
    getAllData: () => DataRegistry.getAllData(),
    getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: () => {},
  });

  const startRes = hc.startAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: true, isGodBowPrologue: true });
  assert.strictEqual(startRes.ok, true);
  const st = hc.combat;
  assert.strictEqual(st.isGodBowPrologue, true);
  assert.strictEqual(st.trialBuff.multiShotCount, 5);
  assert.strictEqual(st.trialBuff.infiniteGoldenReload, true);

  // 开火验证五连散射
  st.aim.isAiming = true;
  st.aim.crosshairX = 195;
  st.aim.crosshairY = 320;
  st.aim.impactX = 195;
  st.aim.impactY = 320;
  st.aim.chargeRatio = 1.0;
  assert.strictEqual(hc.fireCurrentArrow(st, false), true);
  assert.strictEqual(st.pools.arrowPool.activeCount(), 5, '射日神弓体验期必须射出 5 支散射神箭');

  // 致命伤锁血保底验证（25% = 30）
  st.playerInvulnTimer = 0;
  hc.applyPlayerDamage(st, 9999, 0, { sourceName: '测试重击', isBossFullUltimate: true });
  assert.strictEqual(st.playerHp, Math.ceil(st.playerMaxHp * 0.25), '前 25 秒必须锁血在 25% 气血');

  // 推进 14.5 秒验证披甲巨熊刷出
  for (let i = 0; i < 290; i += 1) hc.update(0.05);
  assert.ok(st.monsters.some((m) => m && m.uid === 'prologue_armored_bear'), '14 秒必须刷出披甲裂山熊');

  // 推进至 25 秒后验证三道暗金光柱与「射日神弓残片·壹」存档交接
  for (let i = 0; i < 220; i += 1) hc.update(0.05);
  assert.strictEqual(save.prologueCompleted, true, '25 秒结束必须写入 prologueCompleted = true');
  assert.ok((save.materials.relic_sunbow_shard_1 || 0) >= 1, '必须获赠射日神弓残片·壹');
  assert.ok(st.prologueBeamsSpawned === 3 || st.pools.skyBeamPool.activeCount() >= 3, '25 秒必须爆出三道暗金光柱');

  // 推进 2 秒过渡期验证无缝切入正式第 1 关
  for (let i = 0; i < 45; i += 1) hc.update(0.05);
  assert.strictEqual(hc.combat.isGodBowPrologue, false, '过渡期后必须无缝切入第 1 关');
  assert.strictEqual(hc.combat.stageLevel, 1);
  delete global.wx;
});

// 8. HuntController 正式接线验证：第 1 关地面巨熊与树冠猿妖四段扑击、平射不锁死与顶层爪痕绘制
runCase('HuntController: 第1关地面巨熊与左上树冠猿妖近战扑击扣血、防平射锁死与Canvas爪痕', () => {
  const memStore = {};
  global.wx = {
    getStorageSync: (k) => memStore[k],
    setStorageSync: (k, v) => { memStore[k] = v; },
    removeStorageSync: (k) => { delete memStore[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 47, bottom: 810, height: 763 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 290, right: 378, width: 88, height: 32 }),
    vibrateShort: () => {},
    showToast: () => {},
  };
  const SaveContract = require('../core/SaveContract');
  const DataRegistry = require('../core/DataRegistry');
  const HuntController = require('../core/HuntController');

  const save = SaveContract.createDefaultSave();
  save.prologueCompleted = true;
  const hc = HuntController.createHuntController({
    getSave: () => save,
    getAllData: () => DataRegistry.getAllData(),
    getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: () => {},
  });
  assert.strictEqual(hc.startAct('forest_mist', { stageLevel: 1 }).ok, true);
  const st = hc.combat;
  st.spawnTimer = 999;
  const groundMob = st.monsters.find((m) => m.mountType === 'ground');
  const canopyMob = st.monsters.find((m) => m.mountType === 'canopy');
  assert.ok(groundMob, '第 1 关开场必须存在地面近战巨熊');
  assert.ok(canopyMob, '第 1 关开场必须存在左上角树冠猿妖');
  groundMob.hp = 9999;
  groundMob.maxHp = 9999;
  groundMob.armorHp = 999;
  groundMob.armorMaxHp = 999;
  canopyMob.hp = 9999;
  canopyMob.maxHp = 9999;

  const mockCtx = {
    save() {}, restore() {}, fillRect() {}, beginPath() {}, moveTo() {}, quadraticCurveTo() {}, stroke() {},
    lineTo() {}, arc() {},
  };
  const seenGroundPhases = new Set();
  const seenCanopyPhases = new Set();
  let sawHitStatus = false;
  let clawDrawCalls = 0;

  // 模拟 6 秒战斗：每 0.25 秒向巨熊躯干（非红圈）高频普通平射，验证绝不打断蓄力，地面与树冠双怪均完成四段扑击并造成伤害
  for (let step = 0; step < 120; step += 1) {
    if (step % 5 === 0) {
      hc.handleSingleArrowImpact(st, {
        prevX: groundMob.x,
        prevY: groundMob.y + 80,
        x: groundMob.x + 24,
        y: groundMob.y + 18,
        chargeRatio: 0.7,
        isArmorPierce: false,
      });
    }
    hc.update(0.05);
    seenGroundPhases.add(groundMob.meleePhase);
    seenCanopyPhases.add(canopyMob.meleePhase);
    if (st.meleeStatusLabel === '受创！') sawHitStatus = true;
    clawDrawCalls += hc.renderMeleeOverlay(mockCtx);
  }

  assert.ok(st.playerHp < st.playerMaxHp, `期望 6 秒内玩家气血下降，实际仍为 ${st.playerHp}/${st.playerMaxHp}`);
  assert.ok(seenGroundPhases.has('WINDUP') && seenGroundPhases.has('LUNGE') && seenGroundPhases.has('RECOVERY'), `地面巨熊未完整经历四段近战: ${Array.from(seenGroundPhases)}`);
  assert.ok(seenCanopyPhases.has('WINDUP') && seenCanopyPhases.has('LUNGE') && seenCanopyPhases.has('RECOVERY'), `树冠猿妖未完整经历四段俯冲: ${Array.from(seenCanopyPhases)}`);
  assert.strictEqual(sawHitStatus, true, '受击时状态栏必须切换为受创提示');
  assert.ok(clawDrawCalls >= 8, `顶层 Canvas 爪痕必须正常绘制，实际调用 ${clawDrawCalls}`);
  delete global.wx;
});

// 9. game.js 启动与游戏圈生命周期真实接线验证（营地 showInCamp -> 弹窗/出猎 hideForBattleOrModal -> 回营单例复用）
runCase('game.js: 首发直入神弓序章与营地游戏圈单例显隐闭环', () => {
  const memStore = {};
  let clubCreateCount = 0;
  let clubShowCount = 0;
  let clubHideCount = 0;
  let clubIconUsed = '';
  const noop = () => {};
  const stubCtx = {
    save: noop, restore: noop, setTransform: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, quadraticCurveTo: noop,
    arc: noop, ellipse: noop, rect: noop, clip: noop, fill: noop, stroke: noop,
    fillRect: noop, strokeRect: noop, clearRect: noop, drawImage: noop, fillText: noop, strokeText: noop,
    setLineDash: noop,
    measureText: (t) => ({ width: String(t || '').length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  };
  global.wx = {
    getStorageSync: (k) => memStore[k],
    setStorageSync: (k, v) => { memStore[k] = v; },
    removeStorageSync: (k) => { delete memStore[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 47, bottom: 810, height: 763 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 290, right: 378, width: 88, height: 32 }),
    createCanvas: () => ({ width: 390, height: 844, getContext: () => stubCtx, requestAnimationFrame: () => 1, cancelAnimationFrame: noop }),
    createOffscreenCanvas: () => ({ width: 64, height: 64, getContext: () => stubCtx }),
    createGameClubButton: (cfg) => {
      clubCreateCount += 1;
      clubIconUsed = cfg.image;
      return {
        style: Object.assign({}, cfg.style),
        show: () => { clubShowCount += 1; },
        hide: () => { clubHideCount += 1; },
        destroy: noop,
      };
    },
    vibrateShort: noop,
    showToast: noop,
    onTouchStart: noop, onTouchMove: noop, onTouchEnd: noop, onTouchCancel: noop,
    onWindowResize: noop, onHide: noop, onShow: noop,
    setNavigationBarColor: noop, setStatusBarStyle: noop,
  };

  delete require.cache[require.resolve('../game.js')];
  const app = require('../game.js');
  try {
    const bootSnap = app.getStateSnapshot();
    assert.strictEqual(bootSnap.viewMode, 'hunt', '新号启动必须跳过礼包直入神弓序章战斗');
    assert.strictEqual(bootSnap.modalType, '', '新号启动绝不弹开屏 5 道具礼包');
    assert.strictEqual(bootSnap.combat.isGodBowPrologue, true, '新号必须启动 GodBowTrialPrologue');
    assert.strictEqual(app.getGameClubState().visible, false, '战斗中游戏圈按钮必须保持隐藏');

    // 结束序章并关闭结算弹窗回到营地 -> 首次创建并展示游戏圈按钮
    app.concludeHuntIfActive();
    app.closeModal();
    assert.strictEqual(app.getStateSnapshot().viewMode, 'camp');
    assert.strictEqual(app.getGameClubState().visible, true, '回到营地主界面必须展示游戏圈按钮');
    assert.strictEqual(clubCreateCount, 1);
    assert.strictEqual(clubIconUsed, 'assets/ui/btn_game_club.png');

    // 打开铁匠铺与药圃弹窗 -> 必须隐藏游戏圈按钮
    app.openModal('smith');
    assert.strictEqual(app.getGameClubState().visible, false, '打开铁匠铺弹窗必须隐藏游戏圈按钮');
    app.closeModal();
    assert.strictEqual(app.getGameClubState().visible, true, '关闭铁匠铺后必须恢复显示游戏圈按钮');
    app.openModal('herbarium');
    assert.strictEqual(app.getGameClubState().visible, false, '打开药圃弹窗必须隐藏游戏圈按钮');
    app.closeModal();
    assert.strictEqual(app.getGameClubState().visible, true);
    assert.strictEqual(clubCreateCount, 1, '反复进出弹窗绝不重复创建第 2 个游戏圈实例');

    // 点击出猎进入战斗 -> 必须隐藏游戏圈按钮
    app.startHuntAct('forest_mist', { stageLevel: 1 });
    assert.strictEqual(app.getGameClubState().visible, false, '点击出猎进入战斗必须隐藏游戏圈按钮');
    assert.ok(clubShowCount >= 3 && clubHideCount >= 3);
  } finally {
    app.destroy();
    delete require.cache[require.resolve('../game.js')];
    delete global.wx;
  }
});

// 10. 共享主线传音导演（胶囊避让 + 呼吸眨眼头像 + 打字机 2.4s 自动收起 + 章节节点）
runCase('QuestNarrativeDirector: 胶囊安全区避让、打字机传音2.4秒自动收起与章节节点', () => {
  const dir = new QuestNarrativeDirector();
  const metrics = { windowWidth: 390, windowHeight: 844, safeTop: 54, menuRect: { top: 51, bottom: 83, left: 296, width: 87, height: 32 } };
  assert.ok(dir.computeSafeTopY(metrics) >= metrics.menuRect.bottom + 10, '传音条必须严格位于微信胶囊底部下移至少10像素');
  dir.triggerWhisper({ speakerName: '沈清茗', roleTitle: '青松密传', text: '荒神将醒，速射破招红圈！' });
  dir.triggerChapterNode({ chapterTag: '第一卷', chapterTitle: '迷雾深林 · 初试锋芒', subtitle: '寻访苍梧遗踪' });
  const drawnTexts = [];
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, translate: noop, scale: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arcTo: noop, arc: noop, fill: noop, stroke: noop, fillRect: noop,
    fillText(t) { drawnTexts.push(String(t)); }
  };
  dir.update(0.35);
  const draws = dir.render(ctx, metrics);
  assert.ok(draws >= 8, `传音条与章节节点必须正常绘制 (${draws})`);
  assert.ok(drawnTexts.every((t) => !/[A-Za-z]/.test(t)), `传音画布严禁英文泄漏: ${JSON.stringify(drawnTexts)}`);
  dir.update(2.2);
  assert.strictEqual(dir.getState().whisperActive, false, '轻态传音条必须在 2.4 秒后自动收起不挡准星');
});

// 11. 共享石化爆裂系统（0~180ms冷灰去色 -> 180~400ms 12道熔金裂纹+微颤 -> 400~820ms 12片clip碎石单次反弹归还ObjectPool）
runCase('PetrifyShatterSystem: 三段式石化爆裂、12道熔金裂纹、ctx.clip碎石单次反弹与对象池归还', () => {
  const sys = new PetrifyShatterSystem();
  const fx = sys.triggerKillPetrify({ x: 195, y: 360, radius: 52, hitX: 195, hitY: 350, groundY: 430, isBoss: true });
  assert.strictEqual(fx.cracks.length, 12, '必须生成 12 道径向熔金折线裂纹');
  let clipCount = 0;
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, translate: noop, rotate: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, fill: noop, stroke: noop, fillRect: noop, drawImage: noop,
    clip() { clipCount += 1; }
  };

  // Phase 1: 0~180ms 玄石冷灰锁帧
  sys.update(0.10);
  assert.strictEqual(fx.phase, 'freeze');
  assert.strictEqual(PETRIFY_PHASE_MS.STONE_COLOR, '#595f69');
  sys.render(ctx);

  // Phase 2: 180~400ms 12 道熔金裂纹蔓延 + ±3px 高频微颤
  sys.update(0.16); // 260ms
  assert.strictEqual(fx.phase, 'crack');
  assert.ok(Math.abs(fx.tremorX) <= 3.01 && Math.abs(fx.tremorY) <= 3.01 && (Math.abs(fx.tremorX) + Math.abs(fx.tremorY)) > 0.1);
  sys.render(ctx);

  // Phase 3: 400~820ms 12 片凸多边形 ctx.clip() 碎石飞溅、自转、单次重力反弹
  sys.update(0.18); // 440ms -> 刚触发爆裂
  assert.strictEqual(fx.phase, 'shatter');
  assert.strictEqual(sys.getPoolStats().activeShards, 12, '爆裂瞬间必须从 ObjectPool 借出恰好 12 片凸多边形碎石');
  sys.render(ctx);
  assert.ok(clipCount >= 12, `必须对 12 片凸多边形碎石真实调用 ctx.clip()，实际 ${clipCount}`);

  // 推进至落地单次反弹
  for (let i = 0; i < 16; i += 1) {
    sys.update(0.02);
    sys.render(ctx);
  }
  assert.ok(sys.getPoolStats().bouncesObserved >= 1, '坠地碎石必须完成单次重力反弹');

  // 超过 820ms：所有碎石必须 100% 归还 ObjectPool
  sys.update(0.20);
  assert.strictEqual(sys.getPoolStats().activeEffects, 0);
  assert.strictEqual(sys.getPoolStats().activeShards, 0, '820ms 结束后 12 片碎石必须 100% 归还 ObjectPool');
});

// 12. 通关宝箱战利品结算重做：3张分包美术资产<=160KB、25张真实缩略图直连、零双倍按钮、唯一居中【尽数收入行囊】、胶囊避让与首通/已领标识
runCase('LootLockerCeremony: 商周青铜巨箱底图、25张真实图集绑定、唯一主按钮、胶囊避让与首通状态', () => {
  const bgWebp = path.join(__dirname, '../pkg_loot/images/bg_loot_chest_victory.webp');
  const eqWebp = path.join(__dirname, '../pkg_loot/images/atlas_loot_equip_4x4.webp');
  const matWebp = path.join(__dirname, '../pkg_loot/images/atlas_loot_materials_3x3.webp');
  const oldChestWebp = path.join(__dirname, '../pkg_loot/images/chest_diablo_relic.webp');
  assert.ok(fs.existsSync(bgWebp), '分包 pkg_loot/images/bg_loot_chest_victory.webp 必须存在');
  assert.ok(fs.existsSync(eqWebp), '分包 pkg_loot/images/atlas_loot_equip_4x4.webp 必须存在');
  assert.ok(fs.existsSync(matWebp), '分包 pkg_loot/images/atlas_loot_materials_3x3.webp 必须存在');
  assert.strictEqual(fs.existsSync(oldChestWebp), false, '废弃旧底图 chest_diablo_relic.webp 必须清除');

  const bgSz = fs.statSync(bgWebp).size;
  const eqSz = fs.statSync(eqWebp).size;
  const matSz = fs.statSync(matWebp).size;
  assert.ok(bgSz > 0 && bgSz <= 55 * 1024, `结算底图必须 <= 55 KB，实际 ${bgSz} bytes`);
  assert.ok(eqSz > 0 && eqSz <= 55 * 1024, `装备4x4图集必须 <= 55 KB，实际 ${eqSz} bytes`);
  assert.ok(matSz > 0 && matSz <= 35 * 1024, `材料3x3图集必须 <= 35 KB，实际 ${matSz} bytes`);
  assert.ok((bgSz + eqSz + matSz) <= 160 * 1024, `pkg_loot 总美术增量必须 <= 160 KB，实际 ${bgSz + eqSz + matSz} bytes`);

  // 彻底物理清除双倍视频领取逻辑
  assert.strictEqual(LootLockerCeremony.requestDoubleLockerClaim, undefined, '双倍视频领奖接口必须已物理清除');
  assert.ok(LootLockerCeremony.easeOutBack(0.75, 1.55) > 1.0, 'easeOutBack 弹簧曲线保持真实过冲');

  // 精准验证关键物品 ID -> 真实切分缩略图映射
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ id: 'leg_qingqiu_nine_tail_pendant', name: '青丘九尾佩' }), 'eq_pendant_jade');
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ id: 'small_charm', name: '山海小符', kind: 'charm' }), 'eq_ring_talisman');
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ id: 'bp_twin_star_hxbow', name: '《双星连珠轻弩图》', kind: 'blueprint' }), 'eq_blueprint_bamboo');
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ id: 'bestiary_scroll_wild_hare', name: '林间野兔残卷', kind: 'scroll' }), 'eq_scroll_vermilion');
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ materialId: 'herb_snake_gall', name: '蛇胆', kind: 'material' }), 'mat_snake_gall');
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ materialId: 'meat_boar', name: '山猪肉', kind: 'material' }), 'mat_meat_boar');
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ materialId: 'meat_boss_prime', name: '首领异兽肉', kind: 'material' }), 'mat_meat_boss');
  assert.strictEqual(LootLockerCeremony.resolveLootIconId({ materialId: 'relic_sunbow_shard_1', name: '射日神弓残片·壹', kind: 'material' }), 'eq_sunbow_shard');

  const store = {};
  global.wx = {
    getStorageSync: (k) => store[k],
    setStorageSync: (k, v) => { store[k] = v; },
    removeStorageSync: (k) => { delete store[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, safeArea: { top: 47, bottom: 810 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83, left: 296, right: 383, width: 87, height: 32 }),
    vibrateShort: () => {},
    showToast: () => {}
  };
  const save = SaveContract.createDefaultSave();
  const demo8 = [
    { id: 'leg_houyi_sun_bow', uniqueId: 'leg_houyi_sun_bow', name: '后羿落日弓', qty: 1, rarity: 'unique', kind: 'gear', firstClearStatus: 'first_clear' },
    { id: 'leg_qingqiu_nine_tail_pendant', uniqueId: 'leg_qingqiu_nine_tail_pendant', name: '青丘九尾佩', qty: 1, rarity: 'unique', kind: 'gear' },
    { id: 'bp_twin_star_hxbow', blueprintId: 'bp_twin_star_hxbow', name: '《双星连珠轻弩图》', qty: 1, rarity: 'rare', kind: 'blueprint' },
    { id: 'small_charm', charmId: 'small_charm', name: '山海小符', qty: 1, rarity: 'epic', kind: 'charm' },
    { id: 'herb_snake_gall', materialId: 'herb_snake_gall', name: '蛇胆', qty: 3, rarity: 'magic', kind: 'material' },
    { id: 'meat_boss_prime', materialId: 'meat_boss_prime', name: '首领异兽肉', qty: 2, rarity: 'rare', kind: 'material' },
    { id: 'meat_boar', materialId: 'meat_boar', name: '山猪肉', qty: 6, rarity: 'magic', kind: 'material' },
    { id: 'u_kuafu_armor', uniqueId: 'u_kuafu_armor', name: '夸父逐日猎装', qty: 1, rarity: 'unique', kind: 'gear', firstClearStatus: 'already_claimed', alreadyClaimed: true }
  ];
  const sess = LootLockerCeremony.createLockerSession({ score: 520, bossDefeated: true }, { cols: 4, items: demo8 });
  assert.strictEqual(sess.cols, 4);
  assert.strictEqual(sess.totalCount, 8);
  assert.strictEqual(sess.items[2].name, '《双星连珠轻弩图》', '9字书名号装备图纸严禁截断右书名号');
  LootLockerCeremony.stepLockerSession(sess, 0.75);

  const drawnTexts = [];
  const fontByText = {};
  const registeredHits = [];
  const noop = () => {};
  const mockCtx = {
    font: 'bold 12px sans-serif',
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arcTo: noop,
    quadraticCurveTo: noop, arc: noop, ellipse: noop, fill: noop, stroke: noop,
    fillRect: noop, strokeRect: noop, drawImage: noop,
    measureText: (t) => {
      const m = /(\d+(?:\.\d+)?)px/.exec(mockCtx.font);
      const px = m ? parseFloat(m[1]) : 12;
      return { width: String(t || '').length * px };
    },
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    fillText(t) {
      const str = String(t);
      drawnTexts.push(str);
      fontByText[str] = mockCtx.font;
    }
  };
  const metrics = { windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34, menuRect: { top: 51, bottom: 83, left: 296, width: 87, height: 32 } };
  const draws = LootLockerCeremony.renderLootLockerCeremony(
    mockCtx, null, metrics, save, sess,
    {
      drawButton() { throw new Error('严禁再调用旧版双按钮 drawButton'); },
      registerHit(id, x, y, w, h) { registeredHits.push({ id, x, y, w, h }); }
    }
  );
  assert.ok(draws >= 30, `结算界面绘制数不足 (${draws})`);
  assert.strictEqual(sess.cellRects.length, 8);
  assert.ok(sess.lastLayout.panelY >= Math.max(metrics.safeTop + 52, metrics.menuRect.bottom + 20), `容器顶部必须下移避让胶囊: ${JSON.stringify(sess.lastLayout)}`);
  assert.ok(sess.lastLayout.chestShowcaseRatio >= 0.38 && sess.lastLayout.chestShowcaseRatio <= 0.42, `下半屏青铜巨箱展示空间必须在38%~42%: ${JSON.stringify(sess.lastLayout)}`);
  assert.ok(drawnTexts.some((t) => t.includes('共8件')), `标题必须动态显示真实8件计数: ${JSON.stringify(drawnTexts)}`);
  assert.ok(drawnTexts.every((t) => !t.includes('内含2件') && !t.includes('另含2件') && !t.includes('看视频') && !t.includes('双倍')), `严禁出现错数或双倍视频文案: ${JSON.stringify(drawnTexts)}`);
  assert.ok(drawnTexts.includes('尽数收入行囊'), '底部必须呈现唯一主按钮【尽数收入行囊】');
  assert.ok(drawnTexts.includes('首通必得'), '必须绘制【首通必得】金标');
  assert.ok(drawnTexts.includes('首通已领'), '二刷重复通关项必须绘制【首通已领】朱砂印签');
  assert.ok(drawnTexts.includes('《双星连珠轻弩图》'), '长图纸名称书名号必须完整绘制');
  const bpFontMatch = /(\d+(?:\.\d+)?)px/.exec(fontByText['《双星连珠轻弩图》'] || '');
  assert.ok(bpFontMatch && parseFloat(bpFontMatch[1]) <= 11, `>6字物品名必须自适应缩至<=11px，实际 ${fontByText['《双星连珠轻弩图》']}`);
  assert.ok(drawnTexts.every((t) => !/[A-Za-z]/.test(t)), `画布严禁拉丁字符: ${JSON.stringify(drawnTexts)}`);
  assert.strictEqual(registeredHits.some((h) => h.id === 'loot_locker_double_btn'), false, '绝不可注册双倍按钮热区');
  assert.strictEqual(registeredHits.some((h) => h.id === 'loot_locker_claim_btn'), true, '必须注册唯一主按钮热区');

  const gallBefore = Number(save.materials.herb_snake_gall) || 0;
  const bossMeatBefore = Number(save.materials.meat_boss_prime) || 0;
  const boarBefore = Number(save.materials.meat_boar) || 0;
  const claimRes = LootLockerCeremony.claimLockerRewards(save, sess, { directGrantFull: true });
  assert.strictEqual(claimRes.ok, true);
  assert.strictEqual(claimRes.orbCount, 7, '已领首通置灰项不重复发飞球，仅7件有效战利品飞入行囊');
  assert.strictEqual(save.materials.herb_snake_gall, gallBefore + 3);
  assert.strictEqual(save.materials.meat_boss_prime, bossMeatBefore + 2);
  assert.strictEqual(save.materials.meat_boar, boarBefore + 6);
  delete global.wx;
});

// 13. 真实 HuntController 结算集成验证（普通首通 vs 二刷重复通关 + 不周塔）：首通必得 / 首通已领置灰标、账目零虚构且不重复入账
runCase('LootLockerCeremony: 真实首通必得与二刷首通已领状态、超8格不漏计且单次领奖零重复入账', () => {
  const HuntController = require('../core/HuntController');
  const DataRegistry = require('../core/DataRegistry');
  const LootEngine = require('../core/LootEngine');
  const store = {};
  global.wx = {
    getStorageSync: (k) => store[k],
    setStorageSync: (k, v) => { store[k] = v; },
    removeStorageSync: (k) => { delete store[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, safeArea: { top: 47, bottom: 810 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83, left: 296, right: 383, width: 87, height: 32 }),
    vibrateShort: () => {},
    showToast: () => {}
  };
  const allData = DataRegistry.getAllData();
  const matPool = Object.keys(allData.equipment.lootPrices || {}).slice(0, 9);

  // 13A. 首通第一境第3关：标记 isFirstClear=true 与首通必得金标
  const save = SaveContract.createDefaultSave();
  save.prologueCompleted = true;
  let concluded1 = null;
  const hc = HuntController.createHuntController({
    getSave: () => save,
    getAllData: () => allData,
    getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: (res) => { concluded1 = res; }
  });
  assert.strictEqual(hc.startAct('forest_mist', { stageLevel: 3 }).ok, true);
  hc.combat.score = 260;
  hc.combat.bossDefeated = true;
  hc.combat.lootBag.materials = {};
  matPool.forEach((k, idx) => { hc.combat.lootBag.materials[k] = idx + 1; });
  hc.combat.lootBag.equipments = [LootEngine.generateEquipmentByRarity('rare', 'normal')];
  const goldBefore = save.gold;
  hc.concludeRound();
  assert.ok(concluded1 && concluded1.settlement && concluded1.settlement.isFirstClear === true);
  const sess1 = LootLockerCeremony.createLockerSession(concluded1.settlement);
  assert.strictEqual(sess1.totalCount, 10, '必须如实统计全部 10 件掉落');
  assert.ok(sess1.allItems.some((it) => it.firstClearStatus === 'first_clear'), '首通结算必须附带【首通必得】标记');
  assert.strictEqual(sess1.allItems.some((x) => x.id === 'relic_gold'), false, '绝不凭空虚构猎金');
  const matsAfterSettle = Object.assign({}, save.materials);
  const c1 = LootLockerCeremony.claimLockerRewards(save, sess1, { directGrantFull: false });
  assert.strictEqual(c1.ok, true);
  assert.strictEqual(save.gold, goldBefore);
  matPool.forEach((k) => {
    assert.strictEqual(save.materials[k], matsAfterSettle[k], `领奖按钮绝不重复增发已入账基础材料 ${k}`);
  });

  // 13B. 二刷第一境第3关：标记 isRepeatClear=true 并附带【首通已领】置灰交叉项
  let concluded2 = null;
  const hc2 = HuntController.createHuntController({
    getSave: () => save,
    getAllData: () => allData,
    getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
    getCanvas: () => null,
    showToast: () => {},
    onConcluded: (res) => { concluded2 = res; }
  });
  assert.strictEqual(hc2.startAct('forest_mist', { stageLevel: 3 }).ok, true);
  hc2.combat.score = 260;
  hc2.combat.bossDefeated = true;
  hc2.combat.lootBag.materials = { meat_boar: 2, herb_snake_gall: 1 };
  hc2.concludeRound();
  assert.ok(concluded2 && concluded2.settlement && concluded2.settlement.isRepeatClear === true);
  const sess2 = LootLockerCeremony.createLockerSession(concluded2.settlement);
  const repeatItem = sess2.allItems.find((it) => it.firstClearStatus === 'already_claimed');
  assert.ok(repeatItem && repeatItem.alreadyClaimed === true, '二刷通关必须展示【首通已领】置灰交叉项');
  assert.strictEqual(repeatItem.name, '《双星连珠轻弩图谱》', '长图谱名必须保留完整书名号');
  delete global.wx;
});

// 14. 真实要害暴击拓得兽谱残卷：按目标身份独立建格并映射至朱砂封印羊皮残卷真实图标
runCase('LootLockerCeremony: 真实要害拓得兽谱残卷保留目标身份并绑定羊皮残卷缩略图', () => {
  const HuntController = require('../core/HuntController');
  const DataRegistry = require('../core/DataRegistry');
  const AssetLoader = require('../core/AssetLoader');
  const store = {};
  global.wx = {
    getStorageSync: (k) => store[k],
    setStorageSync: (k, v) => { store[k] = v; },
    removeStorageSync: (k) => { delete store[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, safeArea: { top: 47, bottom: 810 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83, left: 296, right: 383, width: 87, height: 32 }),
    vibrateShort: () => {},
    showToast: () => {}
  };
  const allData = DataRegistry.getAllData();
  function computeMonsterWeakspot(m) {
    const mScale = m.perspectiveScale || 0.8;
    const calibM = AssetLoader.computeCalibratedHitboxes(m.artKey || m.id, m.bodyRadius, m.weakspotRadius, mScale, false);
    const dirSign = m.dir < 0 ? -1 : 1;
    const hasCalibWeak = Boolean(calibM && calibM.weakspotRect);
    const footY = hasCalibWeak ? (m.y + calibM.drawH * (calibM.anchorY - 0.5)) : m.y;
    return {
      x: hasCalibWeak ? (m.x + calibM.weakspotRect.offsetX * dirSign) : (m.x + m.weakOffsetX * mScale * dirSign),
      y: hasCalibWeak ? (footY + calibM.weakspotRect.offsetY) : (m.y + m.weakOffsetY * mScale)
    };
  }
  const origRand = Math.random;
  Math.random = () => 0.01;
  try {
    const save = SaveContract.createDefaultSave();
    save.prologueCompleted = true;
    save.bestiary = { scrolls: {}, unlocked: {} };
    let concluded = null;
    const hc = HuntController.createHuntController({
      getSave: () => save,
      getAllData: () => allData,
      getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34 }),
      getCanvas: () => null,
      showToast: () => {},
      onConcluded: (res) => { concluded = res; }
    });
    assert.strictEqual(hc.startAct('forest_mist', { stageLevel: 1 }).ok, true);
    const st = hc.combat;
    const hare = {
      uid: 'test_hare_1', id: 'wild_hare', artKey: 'wild_hare', name: '林间野兔',
      x: 140, y: 360, dir: 1, hp: 9999, maxHp: 9999, armor: 0, armorHp: 0,
      bodyRadius: 36, weakspotRadius: 24, weakOffsetX: 0, weakOffsetY: -6,
      perspectiveScale: 1.0, depthZ: 0.6, alive: true, speed: 40
    };
    st.monsters = [hare];
    st.boss = null;
    st.lootBag = { materials: {}, equipments: [], charms: [], blueprints: [] };
    const harePt = computeMonsterWeakspot(hare);
    hc.handleSingleArrowImpact(st, { prevX: harePt.x, prevY: harePt.y, x: harePt.x, y: harePt.y, chargeRatio: 1.0 });
    hc.handleSingleArrowImpact(st, { prevX: harePt.x, prevY: harePt.y, x: harePt.x, y: harePt.y, chargeRatio: 1.0 });
    hc.concludeRound();
    const sess = LootLockerCeremony.createLockerSession(concluded.settlement);
    assert.strictEqual(sess.allItems.length, 1);
    assert.strictEqual(sess.allItems[0].targetId, 'wild_hare');
    assert.strictEqual(sess.allItems[0].qty, 2);
    assert.strictEqual(sess.allItems[0].iconId, 'eq_scroll_vermilion');
    const cRes = LootLockerCeremony.claimLockerRewards(save, sess, { directGrantFull: false });
    assert.strictEqual(cRes.ok, true);
    assert.strictEqual(save.bestiary.scrolls.wild_hare, 2, '单次领奖绝不重复增发残卷');
  } finally {
    Math.random = origRand;
    delete global.wx;
  }
});

// 15. game.js 应用级验证：打开结算界面 chest_open 严格仅播放 1 次（120帧循环零重放）、音频通道不打满、唯一主按钮正常回收
runCase('game.js: 结算开启 chest_open 仅单次播放不循环刷屏且唯一居中按钮完整闭环', () => {
  const AudioManager = require('../core/AudioManager');
  const memStore = {};
  let touchStartCb = null;
  let touchEndCb = null;
  let chestPlayRealCalls = 0;
  const noop = () => {};
  const stubCtx = {
    font: 'bold 12px sans-serif',
    save: noop, restore: noop, setTransform: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arcTo: noop, quadraticCurveTo: noop,
    arc: noop, ellipse: noop, rect: noop, clip: noop, fill: noop, stroke: noop,
    fillRect: noop, strokeRect: noop, clearRect: noop, drawImage: noop, fillText: noop, strokeText: noop,
    setLineDash: noop,
    measureText: (t) => ({ width: String(t || '').length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  };
  global.wx = {
    getStorageSync: (k) => memStore[k],
    setStorageSync: (k, v) => { memStore[k] = v; },
    removeStorageSync: (k) => { delete memStore[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 47, bottom: 810, height: 763 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83, left: 296, right: 383, width: 87, height: 32 }),
    createCanvas: () => ({ width: 390, height: 844, getContext: () => stubCtx, requestAnimationFrame: () => 1, cancelAnimationFrame: noop }),
    createOffscreenCanvas: () => ({ width: 64, height: 64, getContext: () => stubCtx }),
    createGameClubButton: (cfg) => ({ style: Object.assign({}, cfg.style), show: noop, hide: noop, destroy: noop }),
    loadSubpackage: (opts) => {
      if (opts && opts.name === 'pkg_loot') require('../pkg_loot/game.js');
      if (opts && opts.name === 'pkg_tavern') require('../pkg_tavern/game.js');
      if (opts && typeof opts.success === 'function') opts.success({ errMsg: 'loadSubpackage:ok', name: opts.name });
      return { onProgressUpdate: noop };
    },
    createInnerAudioContext: () => {
      let curSrc = '';
      const endedCbs = [];
      return {
        get src() { return curSrc; },
        set src(v) { curSrc = String(v || ''); },
        volume: 1,
        loop: false,
        paused: true,
        play() {
          this.paused = false;
          if (curSrc.includes('sky_beam')) chestPlayRealCalls += 1;
        },
        pause() { this.paused = true; },
        stop() { this.paused = true; },
        seek: noop,
        destroy: noop,
        onEnded(fn) { endedCbs.push(fn); },
        onError: noop,
        _fireEnded() { endedCbs.forEach((f) => f()); }
      };
    },
    vibrateShort: noop,
    showToast: noop,
    onTouchStart: (fn) => { touchStartCb = fn; },
    onTouchMove: noop,
    onTouchEnd: (fn) => { touchEndCb = fn; },
    onTouchCancel: noop,
    onWindowResize: noop, onHide: noop, onShow: noop,
    setNavigationBarColor: noop, setStatusBarStyle: noop,
  };
  AudioManager.destroyAllForTest();
  delete require.cache[require.resolve('../game.js')];
  const app = require('../game.js');
  try {
    // 跳过序章回到营地，并重置开箱冷却计时以测试新一次独立开启
    app.concludeHuntIfActive();
    app.closeModal();
    AudioManager._lastPlayedAtById.delete('chest_open');

    const beforeCount = app.getAudioDebugStatus().chestOpenCount;
    chestPlayRealCalls = 0;
    const openRes = app.openShanhaiChestLockerForPreview({ cols: 4 });
    assert.strictEqual(openRes.ok, true);
    assert.strictEqual(openRes.itemCount, 8);

    // 模拟 24 帧持续渲染结算页，验证 chest_open 绝不在 render/update 中重复触发！
    for (let f = 0; f < 24; f += 1) {
      app.resizeViewport();
    }
    const audAfter = app.getAudioDebugStatus();
    assert.strictEqual(audAfter.chestOpenCount - beforeCount, 1, `结算打开并持续24帧后 chest_open 必须严格仅触发1次，实际 ${audAfter.chestOpenCount - beforeCount}`);
    assert.strictEqual(chestPlayRealCalls, 1, `真实 sky_beam.wav play() 必须严格仅调用1次，实际 ${chestPlayRealCalls}`);
    assert.ok(audAfter.playingInstanceCount < 10, `活跃播放通道绝不可占满 10/10，实际 ${audAfter.playingInstanceCount}`);

    // 确认无双倍按钮、有唯一主按钮【尽数收入行囊】，点击后顺利回收回营地
    const snap = app.getStateSnapshot();
    const hits = snap.hitTargets || [];
    assert.strictEqual(hits.some((t) => t.id === 'loot_locker_double_btn'), false, '绝不可存在双倍视频按钮');
    const claimHit = hits.find((t) => t.id === 'loot_locker_claim_btn');
    assert.ok(claimHit, '必须存在唯一居中主按钮 loot_locker_claim_btn');
    const cx = claimHit.x + claimHit.w * 0.5;
    const cy = claimHit.y + claimHit.h * 0.5;
    touchStartCb({ changedTouches: [{ identifier: 1, clientX: cx, clientY: cy }] });
    touchEndCb({ changedTouches: [{ identifier: 1, clientX: cx, clientY: cy }] });
    assert.strictEqual(app.getStateSnapshot().modalType, '', '点击【尽数收入行囊】后必须关闭结算并返回营地');
  } finally {
    app.destroy();
    AudioManager.destroyAllForTest();
    delete require.cache[require.resolve('../game.js')];
    delete global.wx;
  }
});

// 16. 零穿帮整图情景立绘、状态边框光效联动、1.5s 司巫破招传音与 0.85s 实战眼神破框 Cut-in 横幅
runCase('HearthstonePortraitSystem: 6张整图状态切换、零贴片无测试弹窗、情景联动与1.5s破招传音', () => {
  const {
    HearthstonePortraitSystem,
    CUTIN_DURATION_SEC,
    CUTIN_GLIDE_PX,
    GUIDE_WHISPER_DURATION_SEC,
    computeBreathingMotion
  } = require('../pkg_loot/HearthstonePortraitSystem');
  const AudioManager = require('../core/AudioManager');

  // 16A. 分包 6 张整图立绘必须落盘（0 KB 主包增量），且旧版矩形面部贴片必须物理清除
  const assetFiles = [
    '../pkg_loot/images/portraits/hero_qin_master.webp',
    '../pkg_loot/images/portraits/hero_qin_focus.webp',
    '../pkg_loot/images/portraits/hero_qin_grit.webp',
    '../pkg_loot/images/portraits/hero_cutin_eyes.webp',
    '../pkg_loot/images/portraits/guide_shen_master.webp',
    '../pkg_loot/images/portraits/guide_shen_solemn.webp'
  ];
  let totalPortraitBytes = 0;
  assetFiles.forEach((rel) => {
    const abs = path.join(__dirname, rel);
    assert.ok(fs.existsSync(abs), `分包整图立绘资产必须存在: ${rel}`);
    const sz = fs.statSync(abs).size;
    assert.ok(sz > 1000, `立绘资产不得为空: ${rel}`);
    totalPortraitBytes += sz;
  });
  assert.ok(totalPortraitBytes <= 115 * 1024, `分包整图立绘合集必须 <= 115 KB，实际 ${totalPortraitBytes} bytes`);
  assert.strictEqual(fs.existsSync(path.join(__dirname, '../pkg_loot/images/portraits/hero_qin_patches_4x1.webp')), false, '旧版主角矩形贴片必须清除');
  assert.strictEqual(fs.existsSync(path.join(__dirname, '../pkg_loot/images/portraits/guide_shen_patches_3x1.webp')), false, '旧版司巫矩形贴片必须清除');

  // 16B. 整图柔和呼吸微动核验（ScaleY 1.000~1.012）
  let minScale = 9, maxScale = 0;
  for (let i = 0; i < 64; i += 1) {
    const b = computeBreathingMotion(i * 0.05, 0);
    minScale = Math.min(minScale, b.torsoScaleY);
    maxScale = Math.max(maxScale, b.torsoScaleY);
  }
  assert.ok(minScale >= 0.9999 && maxScale <= 1.0121 && (maxScale - minScale) >= 0.011, `躯干呼吸 ScaleY 必须在 1.000~1.012，实际 [${minScale}, ${maxScale}]`);

  // 16C. 测试用预览弹窗必须移除 + 秦烈/司巫战斗情景状态切换与 1.5s 传音条
  const sys = new HearthstonePortraitSystem();
  assert.strictEqual(sys.renderShowcaseOverlay, undefined, '脱离玩法的测试用表情预览弹窗必须已移除');
  assert.strictEqual(sys.syncCombatHeroState({ playerHp: 100, playerMaxHp: 120, aim: { isAiming: false, focusHeld: false } }), 'idle');
  assert.strictEqual(sys.syncCombatHeroState({ playerHp: 100, playerMaxHp: 120, aim: { isAiming: true, chargeRatio: 0.95, focusHeld: false } }), 'focus');
  assert.strictEqual(sys.syncCombatHeroState({ playerHp: 30, playerMaxHp: 120, aim: { isAiming: false, focusHeld: false } }), 'grit');
  assert.strictEqual(sys.triggerHeroWarcry('重甲粉碎！', 1.2), 'warcry');
  assert.strictEqual(sys.setGuideState('solemn', 0), 'solemn');
  assert.strictEqual(sys.setGuideState('idle', 0), 'idle');

  const gWh = sys.triggerGuideCombatWhisper('boss_telegraph', '【玄铁黑熊王】蓄力大招！速射红圈破招！', 1.5);
  assert.strictEqual(gWh.active, true);
  assert.strictEqual(gWh.duration, GUIDE_WHISPER_DURATION_SEC);

  // 16D. 0.85s 实战眼神破框 Cut-in 三段缓动轨迹 + 100% 纯中文
  AudioManager.destroyAllForTest();
  const trig = sys.triggerCombatCutin('focus', '凝神破敌');
  assert.strictEqual(trig.active, true);
  assert.strictEqual(trig.duration, CUTIN_DURATION_SEC);
  sys.update(0.16);
  const kStart = sys.computeCutinKinematics(390, 260);
  sys.update(0.45);
  const kEnd = sys.computeCutinKinematics(390, 260);
  assert.strictEqual(kStart.phase, 'glide');
  assert.ok((kEnd.x - kStart.x) >= CUTIN_GLIDE_PX - 2 && (kEnd.x - kStart.x) <= CUTIN_GLIDE_PX + 1, `中心阻尼滑行位移须约为 18px，实际 ${kEnd.x - kStart.x}`);
  const drawnTexts = [];
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, translate: noop, scale: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arcTo: noop, quadraticCurveTo: noop, arc: noop, ellipse: noop, clip: noop,
    fill: noop, stroke: noop, fillRect: noop, drawImage: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    fillText(t) { drawnTexts.push(String(t)); }
  };
  const metrics = { windowWidth: 390, windowHeight: 844, safeTop: 54, menuRect: { top: 51, bottom: 83, left: 296, width: 87, height: 32 } };
  assert.ok(sys.renderHeroCombatPortrait(ctx, null, { x: 10, y: 728, w: 60, h: 68 }, { playerHp: 90, playerMaxHp: 120, aim: { isAiming: false } }) >= 6);
  assert.ok(sys.renderGuidePortraitCard(ctx, null, { x: 20, y: 120, w: 86, h: 112 }) >= 6);
  assert.ok(sys.renderGuideCombatWhisper(ctx, null, metrics) >= 4);
  assert.ok(sys.renderCombatCutin(ctx, null, metrics) >= 4);
  assert.ok(drawnTexts.every((t) => !/[A-Za-z]/.test(t)), `立绘与Cut-in画布严禁拉丁字符: ${JSON.stringify(drawnTexts)}`);
  sys.update(1.0); // > 1.5s 传音与 0.85s Cut-in 自动退场
  assert.strictEqual(sys.getState().cutin.active, false, 'Cut-in 横幅必须在 0.85s 后自动收起零阻断');
  assert.strictEqual(sys.getState().guideWhisper.active, false, '司巫 1.5s 破招传音条必须自动收起');
  AudioManager.destroyAllForTest();
});

// 17. AudioManager 底层根治压测：30 次连续轰炸活跃路数恒 <= 7/10、BGM 不中断、独立冷却与 60ms->35% 史诗闪避、三层复合音效
runCase('AudioManager: 30次连续测试稳定<=7/10通道、BGM零中断、独立冷却与三层复合打击音效', () => {
  const AudioManager = require('../core/AudioManager');
  const ratesObserved = [];
  const noop = () => {};
  global.wx = {
    createInnerAudioContext: (opts) => {
      let _src = '';
      let _rate = 1;
      const ended = [];
      return {
        get src() { return _src; },
        set src(v) { _src = String(v || ''); },
        get playbackRate() { return _rate; },
        set playbackRate(v) { _rate = Number(v) || 1; ratesObserved.push(_rate); },
        volume: 1,
        loop: Boolean(opts && opts.loop),
        paused: true,
        play() { this.paused = false; },
        pause() { this.paused = true; },
        stop() { this.paused = true; },
        seek: noop,
        destroy: noop,
        onEnded(fn) { ended.push(fn); },
        onError: noop
      };
    },
    setInnerAudioOption: noop,
    onShow: noop, onHide: noop, onAudioInterruptionBegin: noop, onAudioInterruptionEnd: noop
  };
  AudioManager.destroyAllForTest();
  try {
    AudioManager.init(false);
    AudioManager.setSubpackageReady('pkg_tavern', true);
    assert.strictEqual(AudioManager.playBgm('act1', null, { forceRestart: true, hardCut: true }), true);

    // 独立时间戳冷却精确核验
    const t0 = 100000;
    assert.strictEqual(AudioManager.play('arrow_hit', { nowMs: t0 }), true);
    assert.strictEqual(AudioManager.play('arrow_hit', { nowMs: t0 + 50 }), false, 'arrow_hit <90ms 必须拦截');
    assert.strictEqual(AudioManager.play('arrow_hit', { nowMs: t0 + 95 }), true, 'arrow_hit >=90ms 必须放行');
    assert.strictEqual(AudioManager.play('ice_shatter', { nowMs: t0 }), true);
    assert.strictEqual(AudioManager.play('ice_shatter', { nowMs: t0 + 60 }), false, 'ice_shatter <90ms 必须拦截');
    assert.strictEqual(AudioManager.play('roar_bear', { nowMs: t0 }), true);
    assert.strictEqual(AudioManager.play('roar_bear', { nowMs: t0 + 600 }), false, 'roar_bear <650ms 必须拦截');
    assert.strictEqual(AudioManager.play('roar_bear', { nowMs: t0 + 660 }), true, 'roar_bear >=650ms 必须放行');
    assert.strictEqual(AudioManager.play('chest_open', { nowMs: t0 }), true);
    assert.strictEqual(AudioManager.play('chest_open', { nowMs: t0 + 450 }), false, 'chest_open <500ms 必须拦截');
    assert.strictEqual(AudioManager.play('seal_stamp', { nowMs: t0 }), true);
    assert.strictEqual(AudioManager.play('seal_stamp', { nowMs: t0 + 450 }), false, 'seal_stamp <500ms 必须拦截');

    // L1 史诗瞬态闪避（60ms 平滑压低至 35%，保持 450ms，600ms 线性恢复）
    const layRes = AudioManager.playLayeredSfx('break_shatter', { immediate: true });
    assert.strictEqual(layRes.ok, true);
    assert.strictEqual(layRes.scheduled, 3);
    const dStart = AudioManager._duckState.startedAtMs;
    AudioManager.tickMix(dStart + 30);
    assert.strictEqual(AudioManager.getDebugStatus().ducking.phase, 'attack', '30ms 时必须处于 60ms 平滑压低阶段');
    AudioManager.tickMix(dStart + 200);
    assert.strictEqual(AudioManager.getDebugStatus().ducking.phase, 'hold');
    assert.strictEqual(AudioManager.getDebugStatus().ducking.factor, 0.35, '史诗闪避保持段必须压至基准 35%');
    AudioManager.tickMix(dStart + 800);
    assert.strictEqual(AudioManager.getDebugStatus().ducking.phase, 'recover');
    AudioManager.tickMix(dStart + 1200);
    assert.strictEqual(AudioManager.getDebugStatus().ducking.active, false);

    // 连续 30 次混合测试按钮轰炸：活跃路数恒 <= 7 / 10，BGM 全程正常播放不中断
    const poolIds = ['roar_bear', 'claw_tear', 'ice_shatter', 'arrow_shot', 'bow_draw', 'hit_meat', 'hit_crit', 'boss_roar', 'sky_beam', 'quiver_pickup'];
    for (let k = 0; k < 30; k += 1) {
      if (k % 6 === 0) {
        AudioManager.playLayeredSfx(k % 12 === 0 ? 'hero_cutin' : 'chest_epic_open', { immediate: true });
      } else {
        AudioManager.play(poolIds[k % poolIds.length], { nowMs: t0 + 2000 + k * 40 });
      }
      const stNow = AudioManager.getDebugStatus();
      assert.ok(stNow.activeInstanceCount <= 7, `第 ${k + 1} 次连点后总实例数须 <= 7/10，实际 ${stNow.activeInstanceCount}`);
      assert.ok(stNow.playingInstanceCount <= 7, `第 ${k + 1} 次连点后播放中路数须 <= 7/10，实际 ${stNow.playingInstanceCount}`);
      assert.strictEqual(stNow.bgmPlaying, true, `第 ${k + 1} 次连点期间 BGM 严禁被中断停止`);
    }
    assert.ok(ratesObserved.some((r) => r >= 0.82 && r <= 1.18), '必须应用 playbackRate 微扰防听觉疲劳');
  } finally {
    AudioManager.destroyAllForTest();
    delete global.wx;
  }
});

// 18. 音频全局 <= 10 硬闸门、高优先级保护防低优抢占、感知音量平方映射 (v^2) 与通道明细账本
runCase('AudioManager: 全局<=10硬闸门、高优音防低优抢占、感知音量平方映射与分总线明细', () => {
  const AudioManager = require('../core/AudioManager');
  let createdCtxCount = 0;
  const volLog = [];
  global.wx = {
    setInnerAudioOption: () => {},
    onShow: () => {},
    onHide: () => {},
    onAudioInterruptionBegin: () => {},
    onAudioInterruptionEnd: () => {},
    createInnerAudioContext: () => {
      createdCtxCount += 1;
      return {
        src: '',
        _vol: 1,
        get volume() { return this._vol; },
        set volume(v) { this._vol = v; volLog.push(v); },
        loop: false,
        paused: true,
        play() { this.paused = false; },
        pause() { this.paused = true; },
        stop() { this.paused = true; },
        seek() {},
        destroy() {},
        onEnded() {},
        onError() {}
      };
    }
  };
  try {
    AudioManager.destroyAllForTest();
    AudioManager.init(false);
    AudioManager.playBgm('camp');
    // 感知音量平方映射核验：0.5 -> 0.25，1.0 -> 1.0，0 -> 0
    assert.strictEqual(AudioManager.toPerceptualGain(0.5), 0.25);
    assert.strictEqual(AudioManager.toPerceptualGain(1.0), 1);
    assert.strictEqual(AudioManager.toPerceptualGain(0), 0);
    const baseBgmVol = AudioManager.getBgmVolume();
    AudioManager.setUserBgmVolume(0.5);
    assert.ok(Math.abs(AudioManager.getBgmVolume() - baseBgmVol * 0.25) < 0.005, '用户音量 0.5 必须映射为平方增益 0.25');
    AudioManager.setUserBgmVolume(1.0);
    AudioManager.setUserSfxVolume(0.5);
    assert.strictEqual(AudioManager.getSfxVolume(), Math.round(0.85 * 0.25 * 1000) / 1000);
    AudioManager.setUserSfxVolume(1.0);

    // 占满全部 6 路高优先级 L1 音效（priority = 4），再触发低优先级 ui_click（priority = 1）绝不可抢占
    const highIds = ['boss_roar', 'chest_open', 'seal_stamp', 'cutin_whoosh', 'sky_beam', 'roar_bear'];
    const t0 = 500000;
    highIds.forEach((id, i) => {
      assert.strictEqual(AudioManager.play(id, { nowMs: t0 + i * 20 }), true, `高优音 ${id} 必须占用槽位`);
    });
    const lowRes = AudioManager.play('ui_click', { nowMs: t0 + 400 });
    assert.strictEqual(lowRes, false, '6路高优音全占时低优 ui_click 必须被拦截拒绝，不可抢占高优槽位');
    const sameIdLowRes = AudioManager.play('boss_roar', { nowMs: t0 + 900, priority: 1 });
    assert.strictEqual(sameIdLowRes, false, '同 ID 正在高优播放时，更低 priority 请求严禁打断高优槽位');
    const st = AudioManager.getDebugStatus();
    assert.ok(st.droppedLowPriorityCount >= 1, '必须记录低优先级拒播计数');
    assert.strictEqual(st.channelBreakdown.sfxAllocated, 6);
    assert.strictEqual(st.channelBreakdown.bgmPlaying, 1);
    assert.strictEqual(st.channelBreakdown.totalPlaying, st.playingInstanceCount);
    assert.ok(createdCtxCount <= 9 && st.activeInstanceCount <= 10, `硬闸门总实例不得超过 10，实际 ${createdCtxCount}`);
  } finally {
    AudioManager.destroyAllForTest();
    delete global.wx;
  }
});

// 19. 667px 矮屏（iPhone SE safeTop=20 & 刘海 safeTop=47）+ 12 件掉落分页与零挤压验收
runCase('LootLockerCeremony: 667px矮屏零挤压与12件战利品分页全部可见+一键全领', () => {
  const noop = () => {};
  const makeCtx = () => ({
    save: noop, restore: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    arcTo: noop, arc: noop, rect: noop, clip: noop, fill: noop, stroke: noop, fillRect: noop,
    fillText: noop, drawImage: noop, translate: noop, scale: noop,
    measureText: (s) => ({ width: String(s || '').length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop })
  });
  const items12 = [];
  for (let i = 0; i < 12; i += 1) {
    items12.push({
      id: `mat_item_${i}`,
      materialId: i % 2 === 0 ? 'meat_boar' : 'refined_iron',
      name: i === 0 ? '《双星连珠轻弩图谱》' : `山海珍材第${i + 1}号`,
      qty: 2,
      rarity: i < 2 ? 'unique' : 'rare',
      kind: 'material'
    });
  }
  const sess = LootLockerCeremony.createLockerSession({ score: 660, bossDefeated: true }, { cols: 4, items: items12 });
  assert.strictEqual(sess.totalCount, 12);
  assert.strictEqual(sess.pageCount, 2, '12件战利品必须分为2页');
  assert.strictEqual(sess.items.length, 8, '第1页展示前8件');
  LootLockerCeremony.stepLockerSession(sess, 0.85);

  const cases667 = [
    { safeTop: 20, menuRect: { top: 24, bottom: 56, left: 281, right: 368, width: 87, height: 32 } },
    { safeTop: 47, menuRect: { top: 51, bottom: 83, left: 281, right: 368, width: 87, height: 32 } }
  ];
  cases667.forEach((mc) => {
    const buttons = [];
    const hits = [];
    LootLockerCeremony.renderLootLockerCeremony(makeCtx(), {}, {
      windowWidth: 375, windowHeight: 667, safeTop: mc.safeTop, menuRect: mc.menuRect
    }, SaveContract.createDefaultSave(), sess, {
      drawButton: (id, x, y, w, h, label, cfg) => buttons.push({ id, x, y, w, h, label, cfg }),
      registerHit: (id, x, y, w, h) => hits.push({ id, x, y, w, h }),
      onSingleClaim: noop
    });
    const ly = sess.lastLayout;
    assert.ok(ly.gridBottom < ly.btnY && ly.gridBtnGap >= 6, `667px(safeTop=${mc.safeTop}) 网格底边(${ly.gridBottom})绝不可压挡主按钮(${ly.btnY})，间隙=${ly.gridBtnGap}`);
    assert.ok(ly.btnBottom <= 667, `底部按钮底边(${ly.btnBottom})不得超出 667px 可视区`);
    assert.ok(ly.chestShowcaseRatio >= 0.38, `下半屏宝箱展示留白(${ly.chestShowcaseRatio})须 >= 38%`);
    assert.ok(buttons.some((b) => b.id === 'loot_locker_page_btn'), '超8件时标题栏必须提供分页翻页按钮');
    assert.strictEqual(hits.filter((b) => b.id === 'loot_locker_claim_btn').length, 1, '底部仅允许唯一一枚【尽数收入行囊】按钮');
    assert.strictEqual(hits.some((b) => b.id.includes('double')), false, '绝不可存在双倍视频按钮');
  });

  // 翻到第2页校验剩余4件全部可见，再一键领取校验12件全量入账
  assert.strictEqual(LootLockerCeremony.cycleLockerPage(sess), 1);
  assert.strictEqual(sess.items.length, 4, '第2页必须展示剩余4件');
  const testSave = SaveContract.createDefaultSave();
  const claimRes = LootLockerCeremony.claimLockerRewards(testSave, sess, { directGrantFull: true, instantFinish: true });
  assert.strictEqual(claimRes.ok, true);
  assert.strictEqual(testSave.materials.meat_boar, 12, '6份×2 山猪肉必须全部入账（不因分页丢件）');
  assert.strictEqual(testSave.materials.refined_iron, 12, '6份×2 精铁必须全部入账（不因分页丢件）');
});

// 20. 炉石人物分包导出、60fps 稳态 0 渐变分配缓存与 iOS WebP 解码失败程序化兜底
runCase('HearthstonePortraitSystem: pkg_loot分包导出、稳态0渐变分配与WebP失败程序化兜底', () => {
  const AssetLoader = require('../core/AssetLoader');
  const lootPkg = require('../pkg_loot/game.js');
  assert.strictEqual(lootPkg.ready, true);
  assert.strictEqual(AssetLoader.getSubpackageExport('pkg_loot'), lootPkg, 'pkg_loot/game.js 必须注册到 AssetLoader');
  const HPS = lootPkg.HearthstonePortraitSystem;
  assert.ok(HPS && typeof HPS.HearthstonePortraitSystem === 'function');

  // 模拟 iOS WebP onerror 失败：仍须走程序化破框人物兜底且稳态第2帧零渐变新建
  let gradCreates = 0;
  let drawOps = 0;
  const noop = () => {};
  const mockCtx = {
    save: noop, restore: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, arcTo: noop, arc: () => { drawOps += 1; }, ellipse: () => { drawOps += 1; },
    rect: noop, clip: noop, fill: () => { drawOps += 1; }, stroke: () => { drawOps += 1; },
    fillRect: noop, fillText: noop, drawImage: noop, translate: noop, scale: noop,
    createLinearGradient: () => { gradCreates += 1; return { addColorStop: noop }; },
    createRadialGradient: () => { gradCreates += 1; return { addColorStop: noop }; }
  };
  global.wx = {
    createImage: () => {
      const im = { width: 0, height: 0, naturalWidth: 0, naturalHeight: 0 };
      Object.defineProperty(im, 'src', {
        set() {
          if (typeof im.onerror === 'function') im.onerror(new Error('ios_webp_decode_fail'));
        }
      });
      return im;
    }
  };
  try {
    HPS.resetFailedSprites();
    const sys = new HPS.HearthstonePortraitSystem();
    const rect = { x: 20, y: 120, w: 168, h: 198 };
    const draws1 = HPS.renderHearthstonePortraitFrame(mockCtx, {}, sys.hero, rect);
    assert.ok(draws1 >= 7 && drawOps > 0, 'WebP 解码失败时必须渲染商周程序化破框兜底人物');
    assert.strictEqual(HPS.getSpriteStatus(HPS.PORTRAIT_SPECS.hero_qin.masterPath), 'failed');
    const gradsAfterFrame1 = gradCreates;
    sys.update(0.016);
    HPS.renderHearthstonePortraitFrame(mockCtx, {}, sys.hero, rect);
    assert.strictEqual(gradCreates, gradsAfterFrame1, `60fps 稳态第2帧必须复用缓存渐变（0 新建），实际新增 ${gradCreates - gradsAfterFrame1}`);
    HPS.resetFailedSprites();
    assert.strictEqual(HPS.getSpriteStatus(HPS.PORTRAIT_SPECS.hero_qin.masterPath), 'idle', '分包就绪重置后应允许重新加载立绘');
  } finally {
    delete global.wx;
  }
});

console.log(JSON.stringify({ total: report.length, passed: report.length, cases: report }, null, 2));
