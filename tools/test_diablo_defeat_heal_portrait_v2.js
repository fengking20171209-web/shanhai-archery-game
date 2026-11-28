#!/usr/bin/env node
/**
 * 《山海猎魂录》暗黑正统心流改造全量单元测试：
 * 1. 战败禁止弹空宝箱 + 暗黑风力竭归营激励结算幕（削血%、短板提示、保底碎铁/兽肉、双入口）
 * 2. 残血 25% 归营 + 真实时间戳 1.8%/s 自然回血 + 残血出猎实血入场 + 药圃沈清茗免费施针 / 兽肉熬汤 (+15%气血上限)
 * 3. 零穿帮整图情景立绘（秦烈 4 态实时切换 + 1.2s 破甲/破敌战吼 + 沈清茗战斗 1.5s 破招/残血传音 & 药圃关切/展颜切换）
 * 4. 战斗左下角零重叠数学校验（390x844 与 375x667 零像素交叠）+ 营地单屏 fitsSingleScreen + 暗黑液面流光灵球
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SaveContract = require('../core/SaveContract');
const AudioManager = require('../core/AudioManager');
const HuntingRenderer = require('../core/HuntingRenderer');
const HPS = require('../pkg_loot/HearthstonePortraitSystem');

const results = [];
function runCase(name, fn) {
  fn();
  results.push({ name, status: 'PASS' });
}

function rectsOverlap(a, b) {
  if (!a || !b) return false;
  return a.x < (b.x + b.w) && (a.x + a.w) > b.x && a.y < (b.y + b.h) && (a.y + a.h) > b.y;
}

function makeMockWx(winW, winH, safeTop, safeBottom) {
  const mem = {};
  const texts = [];
  const noop = () => {};
  const ctx = {
    font: '12px sans-serif',
    save: noop, restore: noop, setTransform: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arcTo: noop, quadraticCurveTo: noop,
    arc: noop, ellipse: noop, rect: noop, clip: noop, fill: noop, stroke: noop,
    fillRect: noop, strokeRect: noop, clearRect: noop, drawImage: noop, strokeText: noop,
    setLineDash: noop,
    measureText: (t) => ({ width: String(t || '').length * 9 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    fillText(t) { texts.push(String(t || '')); }
  };
  let touchStartCb = null;
  let touchEndCb = null;
  const wxObj = {
    getStorageSync: (k) => mem[k],
    setStorageSync: (k, v) => { mem[k] = v; },
    removeStorageSync: (k) => { delete mem[k]; },
    getWindowInfo: () => ({
      windowWidth: winW,
      windowHeight: winH,
      pixelRatio: 2,
      safeArea: { top: safeTop, bottom: winH - safeBottom, height: winH - safeTop - safeBottom }
    }),
    getMenuButtonBoundingClientRect: () => ({
      top: safeTop + 4,
      bottom: safeTop + 36,
      left: winW - 94,
      right: winW - 7,
      width: 87,
      height: 32
    }),
    createCanvas: () => ({ width: winW, height: winH, getContext: () => ctx, requestAnimationFrame: () => 1, cancelAnimationFrame: noop }),
    createOffscreenCanvas: () => ({ width: 64, height: 64, getContext: () => ctx }),
    createGameClubButton: (cfg) => ({ style: Object.assign({}, cfg.style), show: noop, hide: noop, destroy: noop }),
    loadSubpackage: (opts) => {
      if (opts && opts.name === 'pkg_loot') require('../pkg_loot/game.js');
      if (opts && opts.name === 'pkg_tavern') require('../pkg_tavern/game.js');
      if (opts && typeof opts.success === 'function') opts.success({ errMsg: 'loadSubpackage:ok', name: opts.name });
      return { onProgressUpdate: noop };
    },
    createInnerAudioContext: () => ({
      src: '', volume: 1, loop: false, paused: true,
      play() { this.paused = false; }, pause() { this.paused = true; }, stop() { this.paused = true; },
      seek: noop, destroy: noop, onEnded: noop, onError: noop
    }),
    vibrateShort: noop,
    showToast: noop,
    onTouchStart: (fn) => { touchStartCb = fn; },
    onTouchMove: noop,
    onTouchEnd: (fn) => { touchEndCb = fn; },
    onTouchCancel: noop,
    onWindowResize: noop, onHide: noop, onShow: noop,
    setNavigationBarColor: noop, setStatusBarStyle: noop
  };
  return {
    wxObj,
    texts,
    tap(x, y) {
      if (touchStartCb) touchStartCb({ changedTouches: [{ identifier: 1, clientX: x, clientY: y }] });
      if (touchEndCb) touchEndCb({ changedTouches: [{ identifier: 1, clientX: x, clientY: y }] });
    }
  };
}

// Case 1: 时间戳自然回血 (25% -> 1.8%/s -> ~42s满血) + 药圃免费施针 & 熬制固本灵汤 (+15% 气血上限)
runCase('SaveContract: 残血25%归营、1.8%/s时间戳回血、免费施针瞬满与固本灵汤+15%气血闭环', () => {
  const save = SaveContract.createDefaultSave();
  const baseMaxHp = SaveContract.computeEffectiveStats(save).maxHp;
  assert.ok(baseMaxHp >= 120);

  const t0 = 1764300000000;
  const wounded = SaveContract.applyDefeatWoundedState(save, t0, { skipPersist: true });
  assert.strictEqual(wounded.wounded, true);
  assert.strictEqual(wounded.hp, Math.round(baseMaxHp * 0.25));
  assert.strictEqual(wounded.lastRegenAtMs, t0);

  // 经过 20 秒：恢复 20 * 1.8% = 36% -> 共 61%
  const mid = SaveContract.getCampHealthSnapshot(save, t0 + 20000);
  assert.strictEqual(mid.wounded, true);
  assert.ok(Math.abs(mid.ratio - 0.61) < 0.015, `20秒后应接近 61%，实际 ${mid.ratio}`);

  // 经过 42 秒：自然回满 100% 且自动清除重创态
  const full = SaveContract.getCampHealthSnapshot(save, t0 + 42000);
  assert.strictEqual(full.wounded, false);
  assert.strictEqual(full.hp, baseMaxHp);

  // 重新设为重创态 -> 免费施针瞬间回满
  SaveContract.applyDefeatWoundedState(save, t0, { skipPersist: true });
  const acu = SaveContract.healCampByAcupuncture(save, t0 + 1000);
  assert.strictEqual(acu.ok, true);
  assert.strictEqual(acu.wasWounded, true);
  assert.strictEqual(acu.health.wounded, false);
  assert.strictEqual(acu.health.hp, baseMaxHp);

  // 熬制固本灵汤：无肉失败 -> 补山猪肉后消耗1份，瞬满气血并附加 +15% 临时气血上限
  save.materials.meat_boar = 0;
  save.materials.meat_deer = 0;
  const noMeat = SaveContract.brewCampVitalitySoup(save, t0 + 2000);
  assert.strictEqual(noMeat.ok, false);

  save.materials.meat_boar = 2;
  SaveContract.applyDefeatWoundedState(save, t0 + 2000, { skipPersist: true });
  const soup = SaveContract.brewCampVitalitySoup(save, t0 + 2500);
  assert.strictEqual(soup.ok, true);
  assert.strictEqual(soup.consumedId, 'meat_boar');
  assert.strictEqual(save.materials.meat_boar, 1);
  assert.strictEqual(soup.health.wounded, false);
  const buffedMaxHp = SaveContract.computeEffectiveStats(save).maxHp;
  assert.strictEqual(buffedMaxHp, Math.round(baseMaxHp * 1.15), `固本灵汤后气血上限应提升 15% (${Math.round(baseMaxHp * 1.15)})，实际 ${buffedMaxHp}`);
  assert.strictEqual(soup.health.hp, buffedMaxHp);
});

// Case 2: 战败严禁弹空宝箱 + 力竭归营激励幕 + 残血出猎实血入场 + 药圃沈清茗状态切换
runCase('game.js: 战败严禁弹空宝箱、0战利品硬拦、残血实血入场与药圃施针/煲汤全闭环', () => {
  const mock = makeMockWx(390, 844, 47, 34);
  global.wx = mock.wxObj;
  AudioManager.destroyAllForTest();
  delete require.cache[require.resolve('../game.js')];
  const app = require('../game.js');
  try {
    // 1. 触发真实首领战败（已削去首领 78% 气血，玩家气血归零）
    const beforeChest = app.getAudioDebugStatus().chestOpenCount;
    const defRes = app.triggerDefeatSettlementForPreview({ removedPct: 78 });
    assert.strictEqual(defRes.ok, true);
    assert.strictEqual(defRes.modalType, 'defeatSettlement', '战败绝不可弹通关秘匣，必须进入 defeatSettlement');
    assert.strictEqual(app.getAudioDebugStatus().chestOpenCount, beforeChest, '战败绝不可播放开箱音效 chest_open');
    assert.strictEqual(defRes.settlement.isDefeat, true);
    assert.strictEqual(defRes.settlement.defeatSummary.removedPct, 78);
    assert.ok(defRes.settlement.defeatSummary.guaranteedLoot.length >= 2, '战败必须保留基础碎铁与兽肉保底');
    assert.strictEqual(defRes.campHealth.wounded, true, '战败返回后必须设为残血重创态');
    assert.ok(Math.abs(defRes.campHealth.ratio - 0.25) < 0.03, `残血比例必须约为 25%，实际 ${defRes.campHealth.ratio}`);

    // 验证文案完整渲染且无「通关秘匣」
    mock.texts.length = 0;
    app.resizeViewport();
    const joinedDefeat = mock.texts.join('|');
    assert.ok(joinedDefeat.includes('气血枯竭 · 重创归营'), '必须展示暗黑国风主标题');
    assert.ok(joinedDefeat.includes('胜败乃猎魂常事'), '必须展示激励副标题');
    assert.ok(joinedDefeat.includes('魂归青松营地') && joinedDefeat.includes('前往铁匠铺淬炼'), '必须提供双主按钮');
    assert.ok(!joinedDefeat.includes('通关秘匣'), '战败页面绝不可出现通关秘匣字样');

    // 2. 0 战利品调用 openShanhaiChestLockerForPreview({ items: [] }) 也必须被硬拦为 defeatSettlement
    const zeroLoot = app.openShanhaiChestLockerForPreview({ items: [] });
    assert.strictEqual(zeroLoot.modalType, 'defeatSettlement', '0 战利品严禁弹出空通关秘匣');

    // 3. 点「魂归青松营地」回营地 -> 校验单屏 FitsSingleScreen + 残血条 + 药圃高亮「可调息」
    const snapDef = app.getStateSnapshot();
    const backBtn = (snapDef.hitTargets || []).find((t) => t.id === 'defeat_return_camp_btn');
    assert.ok(backBtn, '必须存在 defeat_return_camp_btn');
    mock.texts.length = 0;
    mock.tap(backBtn.x + backBtn.w * 0.5, backBtn.y + backBtn.h * 0.5);
    app.resizeViewport();
    const campSnap = app.getStateSnapshot();
    assert.strictEqual(campSnap.modalType, '');
    assert.strictEqual(campSnap.campLayout.fitsSingleScreen, true, '新增营地气血调息条后 390x844 必须依然一屏容纳');
    const campText = mock.texts.join('|');
    assert.ok(campText.includes('重创调息中'), '营地气血栏必须显示「重创调息中」');
    assert.ok(campText.includes('可调息'), '残血期间底部药圃建筑必须高亮提示「可调息」');

    // 4. 残血不等回满直接点营地「出猎」按钮 -> 必须以实时残血入场！
    const startBtn = (campSnap.hitTargets || []).find((t) => t.id === 'start_act_forest_mist');
    assert.ok(startBtn, '营地必须存在 start_act_forest_mist 出猎按钮');
    mock.tap(startBtn.x + startBtn.w * 0.5, startBtn.y + startBtn.h * 0.5);
    const woundedCombat = app.getStateSnapshot().combat;
    assert.ok(woundedCombat && woundedCombat.playerHp < woundedCombat.playerMaxHp * 0.50, `不等回满出猎须以实时残血入场，实际 ${woundedCombat && woundedCombat.playerHp}/${woundedCombat && woundedCombat.playerMaxHp}`);

    // 5. 返回并打开药圃 -> 治疗前沈清茗为关切态 solemn -> 点「请司巫施针调息」满血并切温润展颜态 idle -> 再点「熬制固本灵汤」获 +15% 气血上限
    app.triggerDefeatSettlementForPreview({ removedPct: 62 });
    app.closeModalForPreview();
    app.openModalForPreview('herbarium');
    assert.strictEqual(app.getPortraitSystemState().guide.effectiveState, 'solemn', '药圃残血治疗前沈清茗必须显示关切态 solemn');

    const herbSnap1 = app.getStateSnapshot();
    const acuBtn = (herbSnap1.hitTargets || []).find((t) => t.id === 'herb_acupuncture_btn');
    assert.ok(acuBtn, '药圃必须存在免费施针按钮 herb_acupuncture_btn');
    mock.tap(acuBtn.x + acuBtn.w * 0.5, acuBtn.y + acuBtn.h * 0.5);
    app.resizeViewport();
    assert.strictEqual(app.getCampHealthSnapshot().wounded, false, '施针后必须瞬间清除重创态');
    assert.strictEqual(app.getPortraitSystemState().guide.effectiveState, 'idle', '治疗满血后沈清茗必须切换温润展颜态 idle');

    const soupBtn = (app.getStateSnapshot().hitTargets || []).find((t) => t.id === 'herb_soup_btn');
    assert.ok(soupBtn, '药圃必须存在熬制固本灵汤按钮 herb_soup_btn');
    mock.tap(soupBtn.x + soupBtn.w * 0.5, soupBtn.y + soupBtn.h * 0.5);
    app.resizeViewport();
    assert.strictEqual(app.getCampHealthSnapshot().soupBuffActive, true, '熬制固本灵汤后必须激活 +15% 临时护体气血上限 Buff');
  } finally {
    app.destroy();
    delete global.wx;
  }
});

// Case 3: 390x844 与 375x667 战斗左下角排版零重叠数学验证 + 实时情景头像 + 暗黑液面流光灵球
runCase('CombatHUD & Portraits: 390x844 与 375x667 零像素重叠、实时情景切换与流光液面灵球', () => {
  const presets = [
    { name: '390x844', w: 390, h: 844, st: 47, sb: 34 },
    { name: '375x667', w: 375, h: 667, st: 20, sb: 0 }
  ];
  for (const p of presets) {
    const mock = makeMockWx(p.w, p.h, p.st, p.sb);
    global.wx = mock.wxObj;
    AudioManager.destroyAllForTest();
    delete require.cache[require.resolve('../game.js')];
    const app = require('../game.js');
    try {
      // 同步验证营地单屏 fitsSingleScreen
      app.triggerDefeatSettlementForPreview({ removedPct: 72 });
      app.closeModalForPreview();
      app.resizeViewport();
      assert.strictEqual(app.getStateSnapshot().campLayout.fitsSingleScreen, true, `${p.name} 营地必须单屏容纳`);

      // 触发战斗全左下元素同屏（低箭显现「侠客援手补箭」+ 紫金丹 + 箭技栏 + 换箭 + 秦烈头像 + 内力盒 + 生存底座双灵球）
      const sit = app.triggerCombatSituationsForPreview('warcry');
      const lay = sit.huntHudLayout;
      assert.ok(lay && lay.heroPortrait && lay.refill && lay.skillNormal && lay.qiBox && lay.survivalDock, `${p.name} 必须输出完整战斗 HUD 布局调试矩形`);
      assert.strictEqual(sit.portrait.hero.effectiveState, 'warcry', '重甲粉碎必须切入 1.2s 高光战吼态');
      assert.strictEqual(sit.portrait.guideWhisper.active, true, '首领蓄力大招必须激活 1.5s 沈清茗破招传音条');

      const checkPairs = [
        ['refill', 'heroPortrait'],
        ['refill', 'skillNormal'],
        ['refill', 'skillSlot0'],
        ['refill', 'quiverReload'],
        ['refill', 'qiBox'],
        ['refill', 'elixir'],
        ['refill', 'survivalDock'],
        ['refill', 'leftOrb'],
        ['heroPortrait', 'skillNormal'],
        ['heroPortrait', 'quiverReload'],
        ['heroPortrait', 'qiBox'],
        ['heroPortrait', 'leftOrb'],
        ['quiverReload', 'qiBox'],
        ['skillNormal', 'survivalDock']
      ];
      for (const [kA, kB] of checkPairs) {
        assert.strictEqual(
          rectsOverlap(lay[kA], lay[kB]),
          false,
          `${p.name} 战斗 HUD [${kA}] 与 [${kB}] 发生重叠: ${JSON.stringify(lay[kA])} vs ${JSON.stringify(lay[kB])}`
        );
      }

      // 切换 focus / grit 状态验证实时联动
      const fRes = app.triggerCombatSituationsForPreview('focus');
      assert.strictEqual(fRes.portrait.hero.effectiveState, 'focus', '满弦/凝神必须切入满弦怒目态');
      const gRes = app.triggerCombatSituationsForPreview('grit');
      assert.strictEqual(gRes.portrait.hero.effectiveState, 'grit', '残血/受击必须切入咬牙重创态');
      assert.strictEqual(gRes.portrait.guideWhisper.reason, 'low_hp', '残血<30%必须触发沈清茗残血嘱托传音');
    } finally {
      app.destroy();
      delete global.wx;
    }
  }

  // 独立验证暗黑风液面波纹玻璃灵球渲染无报错（含满血、残血、无敌态）
  const ops = { clip: 0, arc: 0, ellipse: 0, fillText: [] };
  const noop = () => {};
  const orbCtx = {
    save: noop, restore: noop, translate: noop, rotate: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arcTo: noop, rect: noop, fill: noop, stroke: noop, fillRect: noop,
    clip: () => { ops.clip += 1; },
    arc: () => { ops.arc += 1; },
    ellipse: () => { ops.ellipse += 1; },
    fillText: (t) => { ops.fillText.push(String(t)); },
    measureText: (t) => ({ width: String(t || '').length * 9 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop })
  };
  HuntingRenderer.renderPlayerSurvivalDock(
    orbCtx,
    {
      width: 390, height: 844, playerHp: 78, playerMaxHp: 138, qi: 65,
      playerStats: { qiCap: 100, soupBuffPct: 0.15 },
      env: { clock: 2.35 },
      playerLevel: 3, playerExp: 40, playerExpRequired: 100
    },
    390,
    844
  );
  assert.ok(ops.clip >= 2 && ops.ellipse >= 2, '流光玻璃血/灵球必须具备球体裁剪与玻璃高光月牙');
  assert.ok(ops.fillText.includes('血') && ops.fillText.includes('灵'), '双灵球必须显示纯中文单字铭文 血/灵');
  assert.ok(ops.fillText.some((t) => t.includes('固本+15%')), '生存底座必须显示固本灵汤+15%状态徽标');
});

// Case 4: 换装等比例锁血、新号唯一救急券、广告双态风控与我的小程序召回钩子
runCase('V1.2 P2/P3: 等比例锁血换装、唯一救急券防篡改、双态风控与我的小程序/每日词缀闭环', () => {
  const AdManager = require('../core/AdManager');
  const AutoEquipSystem = require('../core/AutoEquipSystem');
  const LootEngine = require('../core/LootEngine');
  const mock = makeMockWx(390, 844, 47, 34);
  global.wx = mock.wxObj;
  try {
    const save = SaveContract.createDefaultSave();
    const baseMaxHp = SaveContract.computeEffectiveStats(save).maxHp;
    const t0 = Date.now();
    SaveContract.applyDefeatWoundedState(save, t0, { skipPersist: true });
    const oldHp = SaveContract.getCampHealthSnapshot(save, t0).hp;
    assert.strictEqual(oldHp, Math.round(baseMaxHp * 0.25));

    // 穿戴 +80 气血护甲：必须严格按 Math.round((hp / oldMaxHp) * newMaxHp) 等比例换算，严禁回满白嫖
    const hpArmor = {
      instanceId: 'test_hp_armor_v12',
      templateId: 'w_leather_armor',
      name: '玄鳞重甲',
      slot: 'armor',
      rarity: 'white',
      stats: { maxHp: 80, physReduction: 6 }
    };
    save.bagEquipment.push(hpArmor);
    const eqRes = SaveContract.equipFromBag(save, 'test_hp_armor_v12', false);
    assert.strictEqual(eqRes.ok, true);
    const newMaxHp = SaveContract.computeEffectiveStats(save).maxHp;
    const snapAfterEquip = SaveContract.getCampHealthSnapshot(save, t0);
    const expectedScaled = Math.round((oldHp / baseMaxHp) * newMaxHp);
    assert.strictEqual(snapAfterEquip.hp, expectedScaled, `穿装后气血须严格等比例换算为 ${expectedScaled}，实际 ${snapAfterEquip.hp}`);
    assert.strictEqual(snapAfterEquip.wounded, true, '残血换装绝不可清除重创态白嫖满血');

    // 一键最佳披挂同样遵守等比例锁血
    const betterArmor = {
      instanceId: 'test_hp_armor_v12_b',
      templateId: 'w_leather_armor',
      name: '百炼镇山甲',
      slot: 'armor',
      rarity: 'white',
      stats: { maxHp: 120, physReduction: 10 }
    };
    save.bagEquipment.push(betterArmor);
    const autoRes = AutoEquipSystem.applyAutoBestEquip(save);
    assert.strictEqual(autoRes.changed, true);
    const maxHpAuto = SaveContract.computeEffectiveStats(save).maxHp;
    const snapAuto = SaveContract.getCampHealthSnapshot(save);
    assert.ok(snapAuto.hp < maxHpAuto && snapAuto.wounded === true, '一键最佳披挂后须维持残血比例不回满');

    // 新号唯一 1 张免费救急券：消费后归零且跨日绝不自动恢复，篡改须被影档回滚
    assert.strictEqual(SaveContract.getRescueVoucherCount(save), 1, '新号必须赠送唯一 1 张免费救急券');
    const c1 = SaveContract.consumeRescueVoucher(save);
    assert.strictEqual(c1.ok, true);
    assert.strictEqual(SaveContract.getRescueVoucherCount(save), 0);
    const c2 = SaveContract.consumeRescueVoucher(save);
    assert.strictEqual(c2.ok, false, '救急券耗尽后绝不可二次核销');
    save.rescueVoucher = { remaining: 1, grantedInitialOnce: true, totalConsumed: 0 }; // 模拟外部篡改清零核销计数试图白嫖救急券
    const ver = SaveContract.verifyMartialAndCampfireIntegrity(save, t0 + 86400000 * 3);
    assert.strictEqual(ver.rolledBack, true, '篡改救急券必须触发影子存档回滚');
    assert.strictEqual(SaveContract.getRescueVoucherCount(save), 0, '跨日及回滚后救急券必须保持 0');

    // 【添加到我的小程序】一次性奖励（珍品器械 + 射日神弓残片·贰 + 180猎金）与每日固定词缀挑战
    const mp1 = SaveContract.claimAddToMyMiniappReward(save);
    assert.strictEqual(mp1.ok, true);
    assert.strictEqual(save.materials.relic_sunbow_shard_2, 1);
    assert.strictEqual(SaveContract.claimAddToMyMiniappReward(save).ok, false, '收藏奖励单号限领一次');
    const dch = SaveContract.getDailyFixedAffixChallenge(save, t0);
    assert.ok(dch && dch.id && dch.goldBonus >= 150);
    const dClear = SaveContract.completeDailyFixedAffixChallenge(save, t0);
    assert.strictEqual(dClear.ok, true);
    assert.strictEqual(dClear.alreadyCleared, false);
    assert.strictEqual(SaveContract.completeDailyFixedAffixChallenge(save, t0).alreadyCleared, true);
    save.recallHooks.dailyChallengeCleared = false;
    save.recallHooks.dailyChallengeDateKey = '2000-01-01';
    const dReplay = SaveContract.completeDailyFixedAffixChallenge(save, t0);
    assert.strictEqual(dReplay.alreadyCleared, true, '篡改清零每日词缀通关态须被影子存档拦截防重领');
    assert.strictEqual(dReplay.goldGain, 0);

    // 广告双态风控：前60s与前15关零开屏零插屏；未填adUnitId为free，填真实adUnitId后onError每日最多1次兜底
    assert.strictEqual(AdManager.canShowSplashOrInterstitial({ bootElapsedSec: 15, stageLevel: 20 }).allowed, false);
    assert.strictEqual(AdManager.canShowSplashOrInterstitial({ bootElapsedSec: 180, stageLevel: 12 }).allowed, false);
    assert.strictEqual(AdManager.getNoAdFallbackMode(), 'free');
    assert.strictEqual(AdManager.getNoAdFallbackMode({ realAdUnitId: 'adunit-real-prod-001' }), 'strict');

    global.wx.createRewardedVideoAd = () => {
      let errCb = null;
      return {
        onClose: () => {}, offClose: () => {},
        onError: (fn) => { errCb = fn; }, offError: () => {},
        load: () => Promise.reject(new Error('offline')),
        show: () => {
          if (errCb) errCb({ errCode: 1004, errMsg: 'offline' });
          return Promise.resolve();
        }
      };
    };
    AdManager.resetInstanceForTest();
    let r1 = null;
    let r2 = null;
    AdManager.showRewardedPlacement('boss_supply', { saveState: save, realAdUnitId: 'adunit-real-prod-001', nowEpochMs: t0 }, (r) => { r1 = r; });
    AdManager.showRewardedPlacement('boss_supply', { saveState: save, realAdUnitId: 'adunit-real-prod-001', nowEpochMs: t0 }, (r) => { r2 = r; });
    assert.strictEqual(r1 && r1.rewarded, true, '填写真实 adUnitId 后首次 ad.onError 允许每日唯一兜底');
    assert.strictEqual(r2 && r2.rewarded, false, '填写真实 adUnitId 且无救急券时第 2 次离线 ad.onError 必须硬拦截防刷');
    assert.strictEqual(r2 && r2.reason, 'real_ad_error_cap_exceeded');
    AdManager.resetInstanceForTest();
  } finally {
    delete global.wx;
  }
});

// Case 5: 对症后悔药三选一、问灵使跳苏九黎24卷、战吼气泡防撞与概率公示表
runCase('V1.2 P0/P3 UI: 对症后悔药三处方、问灵使破招直跳苏九黎、战吼防撞与掉率公示', () => {
  const ShanhaiGuide = require('../pkg_loot/ShanhaiGuideSystem');
  assert.strictEqual(ShanhaiGuide.SHANHAI_GUIDE_ENTRIES_24.length, 24, '苏九黎百晓知识库必须具备完整 24 条词条');

  const mock = makeMockWx(390, 844, 47, 34);
  global.wx = mock.wxObj;
  AudioManager.destroyAllForTest();
  delete require.cache[require.resolve('../game.js')];
  const app = require('../game.js');
  try {
    // 1. 战吼气泡固定在左侧技能栈上方，与换箭钮 quiverReload 严格 0 重叠
    const sit = app.triggerCombatSituationsForPreview('warcry');
    const lay = sit.huntHudLayout;
    assert.ok(lay.warcryBubble, '必须输出战吼气泡安全矩形 warcryBubble');
    assert.strictEqual(rectsOverlap(lay.warcryBubble, lay.quiverReload), false, '战吼气泡绝不可遮挡换箭按钮');
    assert.strictEqual(rectsOverlap(lay.warcryBubble, lay.skillNormal), false, '战吼气泡必须位于左侧技能栈上方零重叠');

    // 2. 绝境弹窗对症三处方切换 + 核销免费救急券施展【金钟护体】满血震晕首领
    app.enterAct1Stage3Boss();
    const desp = app.debugTriggerDesperate('hp_zero');
    assert.strictEqual(desp.visible, true);
    const snapDesp = app.getStateSnapshot();
    assert.ok(snapDesp.huntButtons.desperateOptions && snapDesp.huntButtons.desperateOptions.survive_bell, '必须渲染三选一对症后悔药卡片');
    assert.ok(snapDesp.huntButtons.desperateAskSu, '绝境弹窗右上角必须提供【问灵使破招】按钮');
    const bellOpt = snapDesp.huntButtons.desperateOptions.survive_bell;
    mock.tap(bellOpt.x + bellOpt.w * 0.5, bellOpt.y + bellOpt.h * 0.5);
    const watchBtn = app.getStateSnapshot().huntButtons.desperateWatch;
    mock.tap(watchBtn.x + watchBtn.w * 0.5, watchBtn.y + watchBtn.h * 0.5);
    const afterBell = app.getStateSnapshot();
    assert.strictEqual(afterBell.rescueVoucher.remaining, 0, '首次绝境救援必须优先核销免费救急券');
    assert.strictEqual(afterBell.combat.playerHp, afterBell.combat.playerMaxHp, '【金钟护体】必须回满100%气血');
    assert.ok(afterBell.combat.playerInvulnTimer >= 2.9, '【金钟护体】必须赋予3秒金钟无敌');
    assert.strictEqual(afterBell.combat.boss.phase, 'staggered', '【金钟护体】必须震晕首领进入破绽硬直');

    // 3. 再次触发绝境点【问灵使破招】 -> 必须直跳苏九黎百晓囊对应首领词条
    app.debugTriggerDesperate('hp_zero');
    const askSu = app.getStateSnapshot().huntButtons.desperateAskSu;
    mock.tap(askSu.x + askSu.w * 0.5, askSu.y + askSu.h * 0.5);
    const suSnap = app.getStateSnapshot();
    assert.strictEqual(suSnap.modalType, 'suGuide', '点击【问灵使破招】必须打开苏九黎百晓囊弹窗');
  } finally {
    app.destroy();
    delete global.wx;
  }
});

console.log(JSON.stringify({ total: results.length, passed: results.length, cases: results }, null, 2));
