const assert = require('assert');
const SaveContract = require('../core/SaveContract');
const DataRegistry = require('../core/DataRegistry');
const HuntController = require('../core/HuntController');

function setupMockWx() {
  const store = {};
  global.wx = {
    getStorageSync: (k) => store[k],
    setStorageSync: (k, v) => { store[k] = v; },
    removeStorageSync: (k) => { delete store[k]; },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 47, bottom: 810, height: 763 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 290, right: 378, width: 88, height: 32 }),
    vibrateShort: () => {},
    showToast: () => {},
  };
}

function makeMockCtx() {
  return {
    save() {}, restore() {}, fillRect() {}, beginPath() {}, moveTo() {}, quadraticCurveTo() {}, stroke() {},
    lineTo() {}, arc() {},
  };
}

function runMeleeCombatVfxTests() {
  setupMockWx();
  try {
    // 场景 1：第 1 关玩家站桩不动 6 秒（不射一箭），硬断言地面巨熊与树冠猿妖均完成 4 段扑击，玩家气血 < 120 且爪痕/震屏队列非空
    {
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
      const groundBear = st.monsters.find((m) => m.mountType === 'ground');
      const canopyApe = st.monsters.find((m) => m.mountType === 'canopy');
      assert.ok(groundBear, '第 1 关必须刷出地面近战巨熊');
      assert.ok(canopyApe, '第 1 关必须刷出左上角树冠猿妖');

      const groundPhases = new Set();
      const canopyPhases = new Set();
      const ctx = makeMockCtx();
      let maxClawQueue = 0;
      let sawShake = false;
      let sawHitStatus = false;
      let overlayDraws = 0;
      let maxCanopyLungeY = canopyApe.y;

      for (let i = 0; i < 120; i += 1) {
        hc.update(0.05);
        groundPhases.add(groundBear.meleePhase);
        canopyPhases.add(canopyApe.meleePhase);
        if (canopyApe.meleePhase === 'LUNGE') {
          maxCanopyLungeY = Math.max(maxCanopyLungeY, canopyApe.y);
        }
        if (st.meleeSystem && st.meleeSystem.activeClawFx.length > maxClawQueue) {
          maxClawQueue = st.meleeSystem.activeClawFx.length;
        }
        if (st.microShakeTimer > 0 && st.microShakeAmp >= 8) sawShake = true;
        if (st.meleeStatusLabel === '受创！') sawHitStatus = true;
        overlayDraws += hc.renderMeleeOverlay(ctx);
      }

      assert.ok(st.playerHp < 120, `站桩 6 秒期望玩家气血 < 120，实际 ${st.playerHp}`);
      assert.ok(groundPhases.has('WINDUP') && groundPhases.has('LUNGE') && groundPhases.has('RECOVERY'), `地面巨熊阶段不完整: ${Array.from(groundPhases)}`);
      assert.ok(canopyPhases.has('WINDUP') && canopyPhases.has('LUNGE') && canopyPhases.has('RECOVERY'), `树冠猿妖阶段不完整: ${Array.from(canopyPhases)}`);
      assert.ok(maxCanopyLungeY > canopyApe.canopyAnchorY + 120, `树冠猿妖必须向屏幕中央抛物线俯冲 (maxY=${maxCanopyLungeY})`);
      assert.ok(maxClawQueue >= 1 && overlayDraws >= 8, `爪痕渲染队列非空且正常绘制 (queue=${maxClawQueue}, draws=${overlayDraws})`);
      assert.strictEqual(sawShake, true, '命中帧必须触发 >= 8px 震屏');
      assert.strictEqual(sawHitStatus, true, '命中帧必须将状态安宁切换为受创提示');
      console.log('MELEE_CASE_1_IDLE_6S_GROUND_AND_CANOPY_4PHASE: PASS', {
        finalHp: st.playerHp,
        maxClawQueue,
        overlayDraws,
        maxCanopyLungeY: Math.round(maxCanopyLungeY),
      });
    }

    // 场景 2：高频普通平射（未命中破招红圈、未破黄甲）绝不锁死怪物蓄力，怪物仍按时扑击扣血
    {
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
      const bear = st.monsters.find((m) => m.mountType === 'ground');
      st.monsters = [bear];
      bear.hp = 9999;
      bear.maxHp = 9999;
      bear.armorHp = 999;
      bear.armorMaxHp = 999;

      for (let i = 0; i < 90; i += 1) {
        if (i % 4 === 0) {
          hc.handleSingleArrowImpact(st, {
            prevX: bear.x,
            prevY: bear.y + 80,
            x: bear.x + 26,
            y: bear.y + 18,
            chargeRatio: 0.6,
            isArmorPierce: false,
          });
        }
        hc.update(0.05);
      }

      assert.ok(st.playerHp < 120, `高频普通平射下巨熊仍须按时近战命中，实际气血 ${st.playerHp}`);
      console.log('MELEE_CASE_2_RAPID_NORMAL_SHOTS_NO_STUNLOCK: PASS', { finalHp: st.playerHp });
    }

    // 场景 3：蓄力期射中破招红圈或击碎黄甲可精准打断进入硬直
    {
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
      const bear = st.monsters.find((m) => m.mountType === 'ground');
      st.monsters = [bear];
      bear.hp = 9999;
      bear.maxHp = 9999;
      bear.armorHp = 200;
      bear.armorMaxHp = 200;
      bear.entryPauseLeft = 0;
      bear.attackCooldown = 0;
      bear.depthZ = 0.86;
      for (let i = 0; i < 10 && bear.meleePhase !== 'WINDUP'; i += 1) {
        hc.update(0.05);
      }
      assert.strictEqual(bear.meleePhase, 'WINDUP', '巨熊必须进入 WINDUP 蓄力期');
      hc.handleSingleArrowImpact(st, {
        prevX: bear.x,
        prevY: bear.y + 60,
        x: bear.x + (bear.weakOffsetX || 0),
        y: bear.y + (bear.weakOffsetY || -12),
        chargeRatio: 1.0,
        isArmorPierce: false,
      });
      assert.strictEqual(bear.attackPhase, 'staggered', '命中破招红圈必须打断进入 staggered');
      assert.strictEqual(bear.meleePhase, 'STUNNED', 'MeleeAttackVfxSystem 必须进入 STUNNED');
      console.log('MELEE_CASE_3_WEAKSPOT_PARRY_INTERRUPT: PASS');
    }

    // 场景 4：世界主循环顿帧解耦（worldDt=0 定格怪物，rawDt 保持爪痕 60 帧丝滑）+ 3 道柳叶多边形爪痕与玻璃碎屏侧刺几何校验
    {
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
      const bear = st.monsters.find((m) => m.mountType === 'ground');
      st.monsters = [bear];
      bear.hp = 9999;
      bear.maxHp = 9999;
      bear.depthZ = 0.86;
      bear.attackCooldown = 0;

      // 推进至怪物重爪命中触发 45ms 世界顿帧
      for (let i = 0; i < 40 && st.meleeSystem.activeClawFx.length === 0; i += 1) {
        hc.advance(0.04);
      }
      assert.ok(st.meleeSystem.activeClawFx.length >= 1, '必须生成裂屏柳叶多边形爪痕');
      assert.ok(hc.hitStopMs >= 40, `怪物重爪命中必须接入 HuntController 世界顿帧 (hitStopMs=${hc.hitStopMs})`);

      // 顿帧期内单帧 16ms 步进：世界时钟与怪物 phaseTimer 严格定格，爪痕 elapsed 按 rawDt 丝滑推进
      const envBefore = st.env.clock;
      const fx0 = st.meleeSystem.activeClawFx[0];
      const clawElapsedBefore = fx0.elapsed;
      hc.advance(0.016);
      assert.strictEqual(st.env.clock, envBefore, '世界顿帧期内 worldDt 必须为 0，世界环境与怪物状态机严格定格');
      assert.ok(fx0.elapsed > clawElapsedBefore + 0.01, `顿帧期内碎屏爪痕必须吃 rawDt 保持丝滑推进 (${clawElapsedBefore} -> ${fx0.elapsed})`);

      // 校验 3 道双端收锋柳叶多边形 + 血煞 #c92a2a + 熔金 #ffd89b + 两侧折线玻璃碎屏侧刺
      assert.strictEqual(fx0.geometryKind, 'willow_leaf_polygon');
      assert.strictEqual(fx0.claws.length, 3, '裂屏爪痕必须为 3 道柳叶多边形');
      for (let ci = 0; ci < 3; ci += 1) {
        const c = fx0.claws[ci];
        assert.ok(c.outerPoly.length >= 16, `第 ${ci + 1} 道外层血煞柳叶多边形顶点数不足`);
        assert.ok(c.corePoly.length >= 12, `第 ${ci + 1} 道内核熔金柳叶多边形顶点数不足`);
        assert.ok(c.sideBarbs.length >= 4, `第 ${ci + 1} 道柳叶两侧必须附带 >= 4 条折线玻璃冰裂侧刺`);
      }

      const filledStyles = [];
      let radialGradCalls = 0;
      const richCtx = {
        fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
        save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
        quadraticCurveTo() {}, stroke() {}, fillRect() {},
        fill() { filledStyles.push(this.fillStyle); },
        createRadialGradient() { radialGradCalls += 1; return { addColorStop() {} }; }
      };
      const richDraws = hc.renderMeleeOverlay(richCtx);
      assert.ok(richDraws >= 40, `柳叶多边形+碎屏侧刺+碎石绘制数应 >= 40，实际 ${richDraws}`);
      assert.ok(filledStyles.includes('#c92a2a'), '外层柳叶必须填充赤红血煞 #c92a2a');
      assert.ok(filledStyles.includes('#ffd89b'), '内核锋刃必须填充熔金 #ffd89b');
      assert.ok(radialGradCalls >= 1, '四周受创暗红径向雾边必须使用径向渐变绘制');
      console.log('MELEE_CASE_4_WORLD_HITSTOP_AND_WILLOW_POLYGON_SHATTER: PASS', { richDraws, hitStopMs: hc.hitStopMs });
    }

    console.log('ALL_MELEE_COMBAT_VFX_TESTS_PASS');
  } finally {
    delete global.wx;
  }
}

runMeleeCombatVfxTests();
