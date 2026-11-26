const DataRegistry = require('./DataRegistry');
const SaveContract = require('./SaveContract');
const LootEngine = require('./LootEngine');
const BossAI = require('./BossAI');
const AudioManager = require('./AudioManager');
const AdManager = require('./AdManager');
const QuestEngine = require('./QuestEngine');
const CharacterProgression = require('./CharacterProgression');
const OnlineSeedSync = require('./OnlineSeedSync');

function computeTowerJieDu(contracts) {
  if (!contracts || typeof contracts !== 'object') return 0;
  let total = 0;
  if (contracts.wind_turbulence) total += 3;
  if (contracts.phantom_mirror) total += 4;
  if (contracts.iron_shell) total += 3;
  return Math.max(0, Math.min(10, total));
}

function isJieDuUnlocked(saveState) {
  if (!saveState) return false;
  if (saveState.tower && saveState.tower.floor10FirstCleared) return true;
  if (QuestEngine.isFeatureUnlocked(saveState, 'tower_jiedu')) return true;
  return CharacterProgression.isDifficultyUnlocked(saveState, 'hell');
}

/**
 * 《山海猎魂录》v1.1.0 通天塔·不周试炼（1-10 层 & 第 10 层毁灭王座·巴尔战）状态机控制器
 * 纯 CommonJS / 零浏览器关键字 / 100% 确定性种子驱动
 */

function getTowerCfg() {
  return DataRegistry.getTowerConfig();
}

function getFloorCfg(floorNum) {
  const cfg = getTowerCfg();
  const floors = (cfg && cfg.floors) || [];
  const f = Math.max(1, Math.min(10, Math.floor(Number(floorNum) || 1)));
  return floors.find((x) => x.floor === f) || floors[0];
}

function collectOwnedLegendaryIds(saveState) {
  const owned = new Set();
  if (!saveState) return owned;
  const slots = SaveContract.EQUIPMENT_SLOTS || ['mainHand', 'offHand', 'armor', 'helm', 'ring'];
  for (let i = 0; i < slots.length; i += 1) {
    const it = saveState.equipped && saveState.equipped[slots[i]];
    if (it && LootEngine.isLegendaryRarity(it.rarity) && it.templateId) {
      owned.add(it.templateId);
    }
  }
  const bag = Array.isArray(saveState.bagEquipment) ? saveState.bagEquipment : [];
  for (let i = 0; i < bag.length; i += 1) {
    const it = bag[i];
    if (it && LootEngine.isLegendaryRarity(it.rarity) && it.templateId) {
      owned.add(it.templateId);
    }
  }
  return Array.from(owned);
}

/**
 * 初始化通天塔试炼上下文（点击入塔第 1 秒原子扣次与锁种）
 */
function createTowerSession(saveState, options) {
  const opts = options || {};
  const beginRes = SaveContract.beginTowerRun(saveState, {
    startFloor: opts.startFloor || 1,
    fixedSeed: opts.fixedSeed,
    nowMs: opts.nowMs,
    bypassUnlock: opts.bypassUnlock,
    forceNewRun: opts.forceNewRun
  });
  if (!beginRes.ok) {
    return beginRes;
  }

  const run = beginRes.run;
  const towerCfg = getTowerCfg();
  const floor = Math.max(1, Math.min(10, Math.floor(Number(opts.startFloor || run.currentFloor || 1))));
  run.currentFloor = floor;
  const floorCfg = getFloorCfg(floor);

  const isFloor10 = floor === 10;
  const initialPhase = isFloor10
    ? (opts.startPhase === 'floor10_phase2' ? 'floor10_phase2' : 'floor10_phase1')
    : 'climb';

  const rng = SaveContract.createMulberry32(run.runSeed);

  const contracts = (opts.contracts && typeof opts.contracts === 'object')
    ? {
      wind_turbulence: Boolean(opts.contracts.wind_turbulence),
      phantom_mirror: Boolean(opts.contracts.phantom_mirror),
      iron_shell: Boolean(opts.contracts.iron_shell)
    }
    : ((saveState.tower && saveState.tower.selectedJieDuContracts) || {
      wind_turbulence: false,
      phantom_mirror: false,
      iron_shell: false
    });
  const jieDu = isJieDuUnlocked(saveState) ? computeTowerJieDu(contracts) : 0;

  const session = {
    isTowerMode: true,
    runId: run.runId,
    runSeed: run.runSeed,
    rng,
    jieDu,
    contracts: jieDu > 0 ? contracts : { wind_turbulence: false, phantom_mirror: false, iron_shell: false },
    windTurbulenceTimer: 3.5,
    floor,
    floorName: floorCfg ? floorCfg.name : `第${floor}层`,
    theme: (floorCfg && floorCfg.theme) || (isFloor10 ? 'tower_throne' : 'forest_mist'),
    phase: initialPhase, // climb | floor10_phase1 | floor10_phase2 | cleared
    infiniteBaseArrows: true,
    baseArrowsLabel: '无限',
    startingArmorPierceArrows: (towerCfg && towerCfg.startingArmorPierceArrows) || 12,

    // 1-9 层爬塔计数
    floorKills: 0,
    floorTargetKills: (floorCfg && floorCfg.targetKills) || 6,
    highestFloorClearedThisRun: Math.max(0, floor - 1),
    floor10Cleared: false,

    // 第 10 层阶段一：万妖王座·五凶车轮战
    gauntletWave: 1,
    gauntletTotalWaves: 5,
    waveIntermissionTimer: 0,
    pendingNextWave: false,
    chaosArrayCooldown: 8.5,

    // 第 10 层阶段二：太虚裂隙·真假魔神决战
    cloneTriggered80: false,
    cloneTriggered75: false,
    cloneTriggered55: false,
    cloneTriggered40: false,
    cloneTriggered30: false,
    cloneCooldown: 22.0,
    cloneSummonCount: 0,
    cloneBoss: null,
    iceNovaCooldown: 10.0,
    tentacleCooldown: 9.0,
    enemyFireCooldown: 3.8,

    // 异常与增益
    chillSlowTimer: 0,
    chillSlowRatio: 0.30,
    chaosSlowActive: false,
    jinwuBuffTimer: 0,
    jinwuCritBonus: 0.35,
    jinwuChillImmuneCharges: 0,

    // 四大无损激励视频状态
    p1Banner: {
      visible: false,
      timer: 0,
      used: Boolean(run.adUsed && run.adUsed.tower_wave_resupply)
    },
    p2ReviveUsed: Boolean(run.adUsed && run.adUsed.tower_last_stand_revive),
    p3DoubleAppraisalUsed: Boolean(run.adUsed && run.adUsed.tower_double_appraisal),
    p4EarlyRefundUsed: Boolean(run.adUsed && run.adUsed.tower_early_slip_refund),

    // 累计本局已得基础战利品（撤离 100% 带走，绝不扣押）
    accumulatedGold: 0,
    accumulatedEssence: 0,
    accumulatedEquipments: []
  };

  return {
    ok: true,
    resumed: beginRes.resumed,
    dailyUsed: beginRes.dailyUsed,
    remaining: beginRes.remaining,
    session,
    message: beginRes.message
  };
}

/**
 * 构建第 10 层阶段一指定波次首领（①狂化熊王 ②蚀骨蛊雕 ③雷纹白虎 ④赤炎祸斗含180盾 ⑤刑天残魂）
 */
function buildGauntletWaveBoss(waveNum, canvasWidth, canvasHeight) {
  const f10 = getFloorCfg(10);
  const waves = (f10 && f10.phase1 && f10.phase1.waves) || [];
  const idx = Math.max(0, Math.min(waves.length - 1, Math.floor(Number(waveNum) || 1) - 1));
  const wCfg = waves[idx];
  if (!wCfg) return null;

  const boss = BossAI.createBossInstance({
    id: wCfg.bossId,
    artKey: wCfg.artKey || wCfg.bossId,
    name: wCfg.name,
    title: `万妖王座第${wCfg.wave}波`,
    rankLabel: `五凶之${wCfg.wave}`,
    aiPattern: wCfg.aiPattern || 'bear_zigzag_charge',
    hp: wCfg.hp,
    armor: wCfg.armor || 12,
    shieldHp: wCfg.shieldHp || 0,
    speed: 78 + wCfg.wave * 4,
    bodyRadius: 56,
    weakspotRadius: 19,
    score: 160 + wCfg.wave * 20
  }, 'normal', canvasWidth, canvasHeight);

  boss.maxHp = wCfg.hp;
  boss.hp = wCfg.hp;
  boss.shieldMaxHp = wCfg.shieldHp || 0;
  boss.shieldHp = wCfg.shieldHp || 0;
  boss.phase = 'patrol';
  boss.gauntletWave = wCfg.wave;
  boss.guardIds = Array.isArray(wCfg.guards) ? wCfg.guards.slice() : [];
  return boss;
}

/**
 * 召唤【吞天饕餮·太虚幻身】（0.88 透明度、#9B6BFF 幽紫描边、220% 易伤、场上上限 1 具、分身不可再招分身）
 * 触发瞬间零延迟硬切终章高潮配乐 tower_baal (0.38)
 */
function summonBaalClone(towerSession, trueBoss, canvasWidth, canvasHeight) {
  if (!towerSession || !trueBoss || !trueBoss.active) return null;
  if (trueBoss.isClone || !trueBoss.canSummonClone) return null;
  if (towerSession.cloneBoss && towerSession.cloneBoss.active) return null;

  const clone = BossAI.createTowerTaotiePairBoss(true, canvasWidth, canvasHeight, getTowerCfg());
  clone.x = trueBoss.x < canvasWidth * 0.5 ? canvasWidth * 0.74 : canvasWidth * 0.26;
  clone.y = canvasHeight * 0.42;
  towerSession.cloneBoss = clone;
  towerSession.cloneSummonCount += 1;
  towerSession.cloneCooldown = 22.0;

  // 召唤幻身瞬间零延迟硬切终章高潮配乐（0.38）
  AudioManager.playBgm('tower_baal', null, { hardCut: true });
  AudioManager.play('boss_roar');
  return clone;
}

/**
 * 检查并自动触发真身 75% / 40% 血量阈值与 22.0s 冷却分身召唤
 */
function checkBaalCloneTrigger(towerSession, trueBoss, dt, canvasWidth, canvasHeight) {
  if (!towerSession || towerSession.phase !== 'floor10_phase2') return null;
  if (!trueBoss || !trueBoss.active || trueBoss.isClone) return null;
  if (towerSession.cloneBoss && towerSession.cloneBoss.active) return null;

  const hpRatio = trueBoss.hp / Math.max(1, trueBoss.maxHp);
  const useThreeStage = Boolean(towerSession.contracts && towerSession.contracts.phantom_mirror);
  if (useThreeStage) {
    if (!towerSession.cloneTriggered80 && hpRatio <= 0.80) {
      towerSession.cloneTriggered80 = true;
      towerSession.cloneTriggered75 = true;
      return summonBaalClone(towerSession, trueBoss, canvasWidth, canvasHeight);
    }
    if (!towerSession.cloneTriggered55 && hpRatio <= 0.55) {
      towerSession.cloneTriggered55 = true;
      return summonBaalClone(towerSession, trueBoss, canvasWidth, canvasHeight);
    }
    if (!towerSession.cloneTriggered30 && hpRatio <= 0.30) {
      towerSession.cloneTriggered30 = true;
      towerSession.cloneTriggered40 = true;
      return summonBaalClone(towerSession, trueBoss, canvasWidth, canvasHeight);
    }
  } else {
    if (!towerSession.cloneTriggered75 && hpRatio <= 0.75) {
      towerSession.cloneTriggered75 = true;
      return summonBaalClone(towerSession, trueBoss, canvasWidth, canvasHeight);
    }
    if (!towerSession.cloneTriggered40 && hpRatio <= 0.40) {
      towerSession.cloneTriggered40 = true;
      return summonBaalClone(towerSession, trueBoss, canvasWidth, canvasHeight);
    }
  }
  if (towerSession.cloneTriggered75 || towerSession.cloneTriggered80) {
    towerSession.cloneCooldown = Math.max(0, towerSession.cloneCooldown - (Number(dt) || 0));
    if (towerSession.cloneCooldown <= 0) {
      return summonBaalClone(towerSession, trueBoss, canvasWidth, canvasHeight);
    }
  }
  return null;
}

/**
 * 击碎【吞天饕餮·太虚幻身】结算：
 * 1. 100% 必掉 1 个【玄灵箭袋】
 * 2. 回复玩家 15% 气血
 * 3. 令真身陷入 2.5 秒「幻身破碎·真身反噬僵直」弱点全开
 */
function resolveCloneShattered(towerSession, combatState) {
  if (!towerSession || !combatState) return null;
  const clone = towerSession.cloneBoss;
  const dropX = clone ? clone.x : combatState.width * 0.5;
  const dropY = clone ? clone.y + 36 : combatState.height * 0.52;
  towerSession.cloneBoss = null;
  towerSession.cloneCooldown = 22.0;

  // 回复 15% 气血
  const maxHp = combatState.playerMaxHp || 100;
  const healAmt = Math.max(1, Math.round(maxHp * 0.15));
  combatState.playerHp = Math.min(maxHp, (combatState.playerHp || 0) + healAmt);

  // 真身陷入 2.5 秒反噬僵直
  if (combatState.boss && combatState.boss.active) {
    combatState.boss.backlashStaggerTimer = 2.5;
    combatState.boss.phase = 'staggered';
    combatState.boss.weakspotBonusMult = 1.45;
    combatState.boss.warningLabel = '幻身破碎·真身反噬僵直 2.5秒';
  }

  // 100% 必掉 1 个【玄灵箭袋】
  const quiverDrop = {
    id: `qv_clone_${Date.now().toString(36)}`,
    kind: 'spirit',
    name: '玄灵箭袋',
    x: dropX,
    y: dropY,
    age: 0,
    lifetime: 7.5,
    magnetDelay: 1.2,
    armorPierceGain: 6,
    tripleVolleyDurationSec: 5.0,
    collected: false
  };
  if (!Array.isArray(combatState.quiverDrops)) {
    combatState.quiverDrops = [];
  }
  combatState.quiverDrops.push(quiverDrop);

  AudioManager.play('clone_shatter');
  return {
    healAmt,
    backlashStaggerSec: 2.5,
    quiverDrop
  };
}

/**
 * 触发 P1 神坛紧急整备资格判定（第 5 层驿站或第 10 层第 4 波后，气血 < 75% 或破甲箭 < 12，亮起 8 秒）
 */
function maybeActivateP1ResupplyBanner(towerSession, combatState) {
  if (!towerSession || !combatState || !towerSession.p1Banner) return false;
  if (towerSession.p1Banner.used) return false;
  const hpRatio = (combatState.playerHp || 0) / Math.max(1, combatState.playerMaxHp || 100);
  const apCount = Number(combatState.armorPierceArrows) || 0;
  if (hpRatio < 0.75 || apCount < 12) {
    towerSession.p1Banner.visible = true;
    towerSession.p1Banner.timer = 8.0;
    return true;
  }
  return false;
}

/**
 * 执行 P1 神坛紧急整备奖励（满血 + 破甲箭 +18 + 12秒金乌贯弓暴伤+35%且免疫1次寒潮减速）
 */
function claimP1WaveResupply(saveState, towerSession, combatState, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  if (!towerSession || !combatState || towerSession.p1Banner.used) {
    cb({ ok: false, message: '本局神坛紧急整备已触发过' });
    return false;
  }
  const opts = Object.assign({ saveState, reasonLabel: '神坛紧急整备' }, options || {});
  return AdManager.showRewardedPlacement('tower_wave_resupply', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, reason: res && res.reason, message: (res && res.message) || '未完成观影' });
      return;
    }
    towerSession.p1Banner.used = true;
    towerSession.p1Banner.visible = false;
    if (saveState && saveState.tower) {
      if (saveState.tower.activeRun && saveState.tower.activeRun.adUsed) {
        saveState.tower.activeRun.adUsed.tower_wave_resupply = true;
      }
      if (!saveState.tower.dailyAdCounts) {
        saveState.tower.dailyAdCounts = { dateKey: saveState.tower.dateKey || '' };
      }
      saveState.tower.dailyAdCounts.tower_wave_resupply = (Number(saveState.tower.dailyAdCounts.tower_wave_resupply) || 0) + 1;
    }
    combatState.playerHp = combatState.playerMaxHp || 100;
    combatState.armorPierceArrows = (combatState.armorPierceArrows || 0) + 18;
    towerSession.jinwuBuffTimer = 12.0;
    towerSession.jinwuCritBonus = 0.35;
    towerSession.jinwuChillImmuneCharges = 1;
    SaveContract.syncTowerRunSnapshot(saveState, towerSession, combatState);
    SaveContract.persistSave(saveState);
    AudioManager.play('sky_beam');
    cb({
      ok: true,
      armorPierceGain: 18,
      buffName: '金乌贯弓',
      buffDurationSec: 12.0,
      message: '神坛整备完成！气血回满、破甲灵箭加十八、金乌贯弓生效十二秒！'
    });
  });
}

/**
 * 执行 P2 塔内聚魂续战（每局限 1 次：回 60% 血 + 2.0s 无敌 + 清弹幕震碎触须 + 破甲箭 +10）
 */
function claimP2LastStandRevive(saveState, towerSession, combatState, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  if (!towerSession || !combatState || towerSession.p2ReviveUsed) {
    cb({ ok: false, message: '本局塔内聚魂续战仅限一次' });
    return false;
  }
  const opts = Object.assign({ saveState, reasonLabel: '塔内聚魂续战' }, options || {});
  return AdManager.showRewardedPlacement('tower_last_stand_revive', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, reason: res && res.reason, message: (res && res.message) || '未完成观影' });
      return;
    }
    towerSession.p2ReviveUsed = true;
    if (saveState && saveState.tower) {
      if (saveState.tower.activeRun && saveState.tower.activeRun.adUsed) {
        saveState.tower.activeRun.adUsed.tower_last_stand_revive = true;
      }
      if (!saveState.tower.dailyAdCounts) {
        saveState.tower.dailyAdCounts = { dateKey: saveState.tower.dateKey || '' };
      }
      saveState.tower.dailyAdCounts.tower_last_stand_revive = (Number(saveState.tower.dailyAdCounts.tower_last_stand_revive) || 0) + 1;
    }
    const maxHp = combatState.playerMaxHp || 100;
    combatState.playerHp = Math.max(1, Math.round(maxHp * 0.60));
    combatState.playerInvulnTimer = 2.0;
    combatState.armorPierceArrows = (combatState.armorPierceArrows || 0) + 10;
    combatState.enemyProjectiles = [];
    combatState.tentacles = [];
    combatState.iceNova = null;
    combatState.desperateModal = { visible: false, reason: '' };
    combatState.paused = false;
    SaveContract.syncTowerRunSnapshot(saveState, towerSession, combatState);
    SaveContract.persistSave(saveState);
    AudioManager.play('sky_beam');
    cb({
      ok: true,
      playerHp: combatState.playerHp,
      invulnSec: 2.0,
      armorPierceGain: 10,
      message: '聚魂续战成功！气血恢复六成、两秒金身无敌并震碎全部触须弹幕！'
    });
  });
}

/**
 * 结算通天塔常规奖励（按 runSeed 确定性掉落，撤离 100% 带走已得战利品，绝不扣押）
 */
function settleTowerRun(saveState, towerSession) {
  if (!saveState || !towerSession) return null;
  const t = saveState.tower || SaveContract.createDefaultTowerState();
  const floorReached = Math.max(1, Math.min(10, towerSession.floor || 1));
  const floor10Cleared = Boolean(towerSession.floor10Cleared);
  const ownedLegIds = collectOwnedLegendaryIds(saveState);

  const rolled = LootEngine.rollTowerSettlementLoot({
    floorReached,
    floor10Cleared,
    runSeed: towerSession.runSeed,
    jieDu: towerSession.jieDu || 0,
    isDoubleAppraisal: false,
    towerBossPity: t.towerBossPity || 0,
    floor10FirstCleared: Boolean(t.floor10FirstCleared),
    ownedLegendaryIds: ownedLegIds
  });

  const totalGold = rolled.goldGain + (towerSession.accumulatedGold || 0);
  const totalEssence = rolled.essenceGain + (towerSession.accumulatedEssence || 0);
  saveState.gold = (Number(saveState.gold) || 0) + totalGold;
  saveState.essence = (Number(saveState.essence) || 0) + totalEssence;

  const allGears = (towerSession.accumulatedEquipments || []).concat(rolled.equipments || []);
  for (let i = 0; i < allGears.length; i += 1) {
    SaveContract.addEquipmentToBag(saveState, allGears[i]);
  }

  if (floor10Cleared && (towerSession.jieDu || 0) > (Number(saveState.tower.highestJieDuCleared) || 0)) {
    saveState.tower.highestJieDuCleared = towerSession.jieDu || 0;
  }

  // 发放通天塔修行历练并推进第五幕主线与开放数据域上报
  const expGain = Math.round(floorReached * 85 + (floor10Cleared ? 520 : 0) + (towerSession.jieDu || 0) * 60);
  const expRes = CharacterProgression.grantExp(saveState, expGain);
  QuestEngine.recordQuestEvent(saveState, 'tower_floor_cleared', {
    floor: floorReached,
    cleared: floor10Cleared,
    jieDu: towerSession.jieDu || 0
  });

  SaveContract.finishTowerRun(saveState, {
    clearedFloor: floor10Cleared ? 10 : Math.max(towerSession.highestFloorClearedThisRun || 0, floorReached - 1),
    floor10Cleared,
    pityDelta: rolled.pityDelta,
    resetPity: rolled.pityReset
  });
  OnlineSeedSync.postOpenDataScore(saveState, totalGold);

  AudioManager.playStinger(floor10Cleared ? 'stinger_tower_clear' : 'stinger_settlement');

  const canP3 = floorReached >= 6 &&
    !towerSession.p3DoubleAppraisalUsed &&
    ((saveState.tower.dailyAdCounts && saveState.tower.dailyAdCounts.tower_double_appraisal) || 0) < 2;
  const canP4 = !floor10Cleared &&
    floorReached >= 1 &&
    floorReached <= 3 &&
    ((saveState.tower.dailyAdCounts && saveState.tower.dailyAdCounts.tower_early_slip_refund) || 0) < 1;

  return {
    isTowerSettlement: true,
    runSeed: towerSession.runSeed,
    jieDu: towerSession.jieDu || 0,
    expGained: expRes ? expRes.gained : 0,
    levelsGained: expRes ? expRes.levelsGained : 0,
    floorReached,
    floor10Cleared,
    goldGain: totalGold,
    essenceGain: totalEssence,
    equipments: allGears,
    guaranteedReason: rolled.guaranteedReason,
    towerBossPity: saveState.tower.towerBossPity,
    canDoubleAppraisalP3: canP3,
    doubleAppraisalClaimed: false,
    canEarlySlipRefundP4: canP4,
    earlySlipRefundClaimed: false,
    earlySlipGoldAdded: totalGold,
    earlySlipEssenceAdded: totalEssence
  };
}

/**
 * 执行 P3 太虚双倍鉴定匣（第 6 层+结算页，每局限 1 次、每日限 2 次，独立子种子重抽）
 */
function claimP3DoubleAppraisal(saveState, settlementObj, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  if (!saveState || !settlementObj || settlementObj.doubleAppraisalClaimed) {
    cb({ ok: false, message: '本局太虚双倍鉴定匣已开启' });
    return false;
  }
  if ((settlementObj.floorReached || 0) < 6) {
    cb({ ok: false, message: '需抵达第六层及以上方可开启太虚双倍鉴定匣' });
    return false;
  }
  const opts = Object.assign({ saveState, reasonLabel: '太虚双倍鉴定匣' }, options || {});
  return AdManager.showRewardedPlacement('tower_double_appraisal', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, reason: res && res.reason, message: (res && res.message) || '未完成观影' });
      return;
    }
    const t = saveState.tower;
    const ownedLegIds = collectOwnedLegendaryIds(saveState);
    const extra = LootEngine.rollTowerSettlementLoot({
      floorReached: settlementObj.floorReached,
      floor10Cleared: settlementObj.floor10Cleared,
      runSeed: settlementObj.runSeed,
      isDoubleAppraisal: true,
      towerBossPity: t.towerBossPity || 0,
      floor10FirstCleared: Boolean(t.floor10FirstCleared),
      ownedLegendaryIds: ownedLegIds
    });

    t.dailyAdCounts.tower_double_appraisal = (Number(t.dailyAdCounts.tower_double_appraisal) || 0) + 1;
    t.p3DailyUsed = t.dailyAdCounts.tower_double_appraisal;
    if (extra.pityReset) {
      t.towerBossPity = 0;
    } else {
      t.towerBossPity = Math.round(((Number(t.towerBossPity) || 0) + 0.5) * 100) / 100;
    }
    saveState.essence = (Number(saveState.essence) || 0) + extra.essenceGain;
    for (let i = 0; i < extra.equipments.length; i += 1) {
      SaveContract.addEquipmentToBag(saveState, extra.equipments[i]);
    }
    SaveContract.persistSave(saveState);

    settlementObj.doubleAppraisalClaimed = true;
    settlementObj.canDoubleAppraisalP3 = false;
    settlementObj.extraAppraisal = extra;
    settlementObj.towerBossPity = t.towerBossPity;

    AudioManager.play('sky_beam');
    cb({
      ok: true,
      extra,
      towerBossPity: t.towerBossPity,
      dailyUsedP3: t.dailyAdCounts.tower_double_appraisal,
      message: `太虚双倍鉴定匣开启！获得双倍玄铁精粹加${extra.essenceGain}与保底四词条珍品！`
    });
  });
}

/**
 * 执行 P4 早夭折戟护符（仅第 1-3 层失败且今日未用过，每日限 1 次，返还 1 次登塔令并清空前 3 层碎料）
 */
function claimP4EarlySlipRefund(saveState, settlementObj, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  if (!saveState || !settlementObj || settlementObj.earlySlipRefundClaimed || !settlementObj.canEarlySlipRefundP4) {
    cb({ ok: false, message: '不满足早夭折戟护符触发条件' });
    return false;
  }
  const opts = Object.assign({ saveState, reasonLabel: '早夭折戟护符', deferSharePersist: true }, options || {});
  return AdManager.showRewardedPlacement('tower_early_slip_refund', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, reason: res && res.reason, message: (res && res.message) || '未完成观影' });
      return;
    }
    // 5C-3 单事务原子退票：由 SaveContract.applyTowerEarlySlipRefund 在同一次内存变更中校验 L1 凭证、退票、扣回前 3 层暂存资源、置空 activeRun 并仅落盘一次
    const refundRes = SaveContract.applyTowerEarlySlipRefund(saveState, settlementObj.floorReached, {
      goldToDeduct: settlementObj.earlySlipGoldAdded || 0,
      essenceToDeduct: settlementObj.earlySlipEssenceAdded || 0,
      adProof: res,
      requireAdProof: true
    });
    if (!refundRes.ok) {
      cb(refundRes);
      return;
    }
    settlementObj.earlySlipRefundClaimed = true;
    settlementObj.canEarlySlipRefundP4 = false;
    cb(refundRes);
  });
}

module.exports = {
  getTowerCfg,
  getFloorCfg,
  computeTowerJieDu,
  isJieDuUnlocked,
  collectOwnedLegendaryIds,
  createTowerSession,
  buildGauntletWaveBoss,
  summonBaalClone,
  checkBaalCloneTrigger,
  resolveCloneShattered,
  maybeActivateP1ResupplyBanner,
  claimP1WaveResupply,
  claimP2LastStandRevive,
  settleTowerRun,
  claimP3DoubleAppraisal,
  claimP4EarlySlipRefund
};
