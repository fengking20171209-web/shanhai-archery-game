const DataRegistry = require('./DataRegistry');

const THREE_ACT_BOSS_IDS = ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'];
const STAGE2_FROST_TELEGRAPH_SEC = 0.65;
const STAGE2_FROST_SPEED_SCALE = 0.78;

function planStage2FrostOrbSalvo(b, cw, ch, pW) {
  const w = Math.max(300, Number(cw) || 390), h = Math.max(500, Number(ch) || 844), enr = Boolean(b && (b.enraged || b.hp <= b.maxHp * (b.enrageThreshold || 0.5)));
  const cnt = enr ? 3 : 2, fan = enr ? 52 : 28, angs = enr ? [-26, 0, 26] : [-14, 14], gap = Math.ceil(Math.max(44, Math.min(64, Number(pW) || 56)) * 1.8 + 24);
  const sx = b ? b.x : w * 0.5, sy = b ? b.y + 10 : h * 0.34, ty = Math.round(h * 0.72), dy = Math.max(140, ty - sy), cx = clamp(w * 0.5, 110, w - 110);
  const hs = Math.max(Math.round(gap * 0.54), Math.round(dy * Math.tan(14 * Math.PI / 180))), st = Math.max(gap, Math.min(Math.floor((w - 72) * 0.5), Math.round(dy * Math.tan(26 * Math.PI / 180))));
  const txs = cnt === 2 ? [clamp(cx - hs, 36, cx - Math.round(gap * 0.5)), clamp(cx + hs, cx + Math.round(gap * 0.5), w - 36)] : [clamp(cx - st, 32, w - 32), cx, clamp(cx + st, 32, w - 32)];
  return angs.map((deg, i) => ({ type: 'frost_orb', startX: sx + (i - (cnt - 1) * 0.5) * 18, startY: sy + (cnt === 2 && i === 1 ? 10 : 0), targetX: Math.round(txs[i]), targetY: ty, angleDeg: deg, fanDeg: fan, speedScale: STAGE2_FROST_SPEED_SCALE, hp: 1, maxHp: 1, destructible: true, qiReward: 12, minCorridorPx: gap, progress: 0, duration: STAGE2_FROST_TELEGRAPH_SEC, sourceName: (b && b.name) || '寒林霜熊妖将' }));
}
function createStage2FrostBoss(diff, w, h) {
  const i = createBossInstance({ id: 'stage2_frost_boss', artKey: 'iron_bear_king', name: '寒林霜熊妖将', title: '寒霜守关首领', aiPattern: 'frost_orb_barrage', hp: 260, armor: 8, speed: 68, score: 180, bodyRadius: 54, weakspotRadius: 19, enrageThreshold: 0.5, telegraphDurationSec: 3.4, breakHitsRequired: 2, staggerDurationSec: 2.8, color: '#2b4d66', accentColor: '#7de8ff', guaranteedDrops: [{ itemId: 'meat_boss_paw', name: '熊掌', qty: 1 }] }, diff || 'normal', w, h);
  i.projCooldown = 1.6; i.frostTelegraphTimer = 0; i.frostTelegraphDuration = STAGE2_FROST_TELEGRAPH_SEC; i.pendingFrostTrajectories = []; return i;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function hasDefeatedThreeKings(defeatedBossIds, bossesDefeatedCount) {
  if (Array.isArray(defeatedBossIds)) {
    const allMet = THREE_ACT_BOSS_IDS.every((id) => defeatedBossIds.includes(id));
    if (allMet) return true;
  }
  return (Number(bossesDefeatedCount) || 0) >= 3;
}

function shouldTriggerTaotie(params) {
  if (!params) return false;
  const { actId, difficulty, score, defeatedBossIds, bossesDefeatedCount } = params;
  if (actId !== 'shennong_gorge') return false;
  if (difficulty !== 'nightmare' && difficulty !== 'hell') return false;
  const rules = DataRegistry.getScenes().rules || {};
  const highScoreThreshold = rules.worldBossSpawnScore || 280;
  const bossSpawnScore = rules.bossSpawnScore || 150;
  if ((Number(score) || 0) >= highScoreThreshold) {
    return true;
  }
  if (hasDefeatedThreeKings(defeatedBossIds, bossesDefeatedCount) && (Number(score) || 0) >= bossSpawnScore) {
    return true;
  }
  return false;
}

function createBossInstance(bossCfg, difficulty, canvasWidth, canvasHeight) {
  const diffHpMult = difficulty === 'hell' ? 1.55 : (difficulty === 'nightmare' ? 1.25 : 1.0);
  const diffArmorAdd = difficulty === 'hell' ? 5 : (difficulty === 'nightmare' ? 2 : 0);

  const maxHp = Math.round(bossCfg.hp * diffHpMult);
  const isEagle = bossCfg.aiPattern === 'eagle_wind_dive';
  const initDepth = isEagle ? 0.72 : 0.65;
  const baseY = isEagle ? canvasHeight * 0.30 : canvasHeight * 0.44;

  return {
    id: bossCfg.id,
    name: bossCfg.name,
    title: bossCfg.title,
    rankLabel: bossCfg.rankLabel || '',
    aiPattern: bossCfg.aiPattern,
    preferredUniqueId: bossCfg.preferredUniqueId,
    bonusBossMF: bossCfg.bonusBossMF || 0,
    guaranteedDrops: bossCfg.guaranteedDrops || [],
    color: bossCfg.color,
    accentColor: bossCfg.accentColor,
    score: bossCfg.score || 200,
    active: true,
    maxHp,
    hp: maxHp,
    armor: (bossCfg.armor || 10) + diffArmorAdd,
    baseSpeed: bossCfg.speed || 80,
    bodyRadius: bossCfg.bodyRadius || 54,
    weakspotRadius: bossCfg.weakspotRadius || 18,
    enrageThreshold: bossCfg.enrageThreshold || 0.5,
    enraged: false,

    x: canvasWidth * 0.5,
    y: baseY,
    depth: initDepth,
    perspectiveScale: 0.92,
    dir: 1,
    animPhase: 0,

    phase: 'entering',
    phaseTimer: 1.0,
    phaseDuration: 1.0,
    skillCooldown: 2.6,

    telegraphDurationSec: bossCfg.telegraphDurationSec || 3.5,
    breakHitsRequired: bossCfg.breakHitsRequired || 2,
    currentBreakHits: 0,
    staggerDurationSec: bossCfg.staggerDurationSec || 2.8,
    projCooldown: isEagle ? 2.1 : 3.0,
    stepShakeClock: 0,
    weakOffsetX: 0,
    weakOffsetY: isEagle ? 6 : -14,
    weakspotBonusMult: 1.0,
    secondWeakActive: false,
    secondWeakX: 0,
    secondWeakY: -34,
    warningLabel: '',

    diveStartX: canvasWidth * 0.5,
    diveTargetX: canvasWidth * 0.5,
    diveFeintFlipped: false,

    aimLockTimer: 0,
    aimLockThreshold: bossCfg.aimLockEvadeSec || 0.9,
    evadeCooldown: 0,
    evadeCooldownMax: bossCfg.evadeCooldownSec || 2.4,
    invulnTimer: 0,
    rollAnimTimer: 0,
    boulder: {
      active: false,
      x: 0,
      y: 0,
      startX: 0,
      startY: 0,
      targetX: 0,
      targetY: 0,
      elapsed: 0,
      duration: bossCfg.boulderFlightSec || 2.8,
      radius: 22,
      scale: 0.45,
      rot: 0
    },

    worldBossStage: 1,
    vortexActive: false,
    vortexOffsetX: 36,
    vortexOffsetY: 18,
    vortexPullStrength: 1.0,
    vortexPhase: 0,

    frostSlowTimer: 0,
    frostSlowFactor: 0.65,
    burnTimer: 0,
    burnTickTimer: 0,
    burnTickDmg: 0,

    frostTelegraphTimer: 0,
    frostTelegraphDuration: STAGE2_FROST_TELEGRAPH_SEC,
    pendingFrostTrajectories: [],

    artKey: bossCfg.artKey || bossCfg.id,
    hitFlashTimer: 0,
    hitSquashTimer: 0,
    hitSquashDuration: 0.16,
    breathOmega: 2.4,
    breathPhase: 0,
    shieldMaxHp: Math.max(0, Number(bossCfg.shieldHp) || 0),
    shieldHp: Math.max(0, Number(bossCfg.shieldHp) || 0),
    isClone: Boolean(bossCfg.isClone),
    damageTakenMult: typeof bossCfg.damageTakenMult === 'number' ? bossCfg.damageTakenMult : 1.0,
    canSummonClone: bossCfg.isClone ? false : Boolean(bossCfg.canSummonClone),
    backlashStaggerTimer: 0
  };
}

function updateBossAI(boss, rawDt, context) {
  const result = {
    counterAttackTriggered: false,
    timePenaltySec: 0,
    windImpulse: null,
    eventBanner: '',
    evadeTriggered: false,
    spawnProjectiles: [],
    hitFxType: 'rock_crack',
    stepShake: false,
    isFullUltimate: false
  };
  if (!boss || !boss.active) return result;

  if (boss.hitFlashTimer > 0) {
    boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - rawDt);
  }
  if (boss.hitSquashTimer > 0) {
    boss.hitSquashTimer = Math.max(0, boss.hitSquashTimer - rawDt);
  }
  if (boss.backlashStaggerTimer > 0) {
    boss.backlashStaggerTimer = Math.max(0, boss.backlashStaggerTimer - rawDt);
    boss.phase = 'staggered';
    boss.weakspotBonusMult = 1.45;
    boss.warningLabel = `幻身破碎·真身反噬僵直 ${boss.backlashStaggerTimer.toFixed(1)}秒`;
    if (boss.backlashStaggerTimer <= 0) {
      boss.phase = 'patrol';
      boss.weakspotBonusMult = 1.0;
      boss.warningLabel = '';
    }
    return result;
  }

  let dt = rawDt;
  if (boss.frostSlowTimer > 0) {
    boss.frostSlowTimer = Math.max(0, boss.frostSlowTimer - rawDt);
    const factor = typeof boss.frostSlowFactor === 'number' ? boss.frostSlowFactor : 0.65;
    dt = rawDt * factor;
  }

  const { canvasWidth, canvasHeight, aimState, playerStats } = context;
  const rules = DataRegistry.getScenes().rules;
  const basePenalty = Math.max(1.2, (rules.bossCounterTimePenaltySec || 4.0) - (Number(playerStats.bossTimeSave) || 0));

  if (!boss.enraged && boss.hp <= boss.maxHp * boss.enrageThreshold) {
    boss.enraged = true;
    result.eventBanner = `【${boss.name}】气血过半，进入狂暴姿态！`;
  }

  const speedMult = boss.enraged ? 1.32 : 1.0;
  boss.animPhase += dt * (boss.enraged ? 8.5 : 6.0);
  if (boss.invulnTimer > 0) boss.invulnTimer = Math.max(0, boss.invulnTimer - dt);
  if (boss.rollAnimTimer > 0) boss.rollAnimTimer = Math.max(0, boss.rollAnimTimer - dt);
  if (boss.evadeCooldown > 0) boss.evadeCooldown = Math.max(0, boss.evadeCooldown - dt);

  if (boss.phase === 'entering') {
    boss.phaseTimer -= dt;
    boss.warningLabel = `${boss.name} 降临！`;
    if (boss.phaseTimer <= 0) {
      boss.phase = 'patrol';
      boss.skillCooldown = 2.0;
      boss.warningLabel = '';
    }
    return result;
  }

  if (boss.phase === 'staggered') {
    boss.phaseTimer -= dt;
    boss.weakspotBonusMult = 1.35;
    boss.secondWeakActive = false;
    boss.warningLabel = '破绽硬直！全力射击红圈！';
    if (boss.phaseTimer <= 0) {
      boss.phase = 'patrol';
      boss.weakspotBonusMult = 1.0;
      boss.skillCooldown = boss.aiPattern === 'taotie_tri_phase' && boss.hp <= boss.maxHp * 0.33
        ? 1.2
        : (boss.enraged ? 2.2 : 3.1);
      boss.warningLabel = '';
      if (boss.aiPattern === 'eagle_wind_dive') {
        boss.y = canvasHeight * 0.29;
        boss.depth = 0.72;
        boss.perspectiveScale = 0.88;
      } else {
        boss.depth = 0.62;
        boss.perspectiveScale = 0.95;
      }
    }
    return result;
  }

  if (boss.aiPattern === 'frost_orb_barrage') {
    const pW = (context && context.playerHitboxWidth) || 56;
    if (boss.phase === 'frost_telegraph') {
      boss.frostTelegraphTimer = Math.max(0, (boss.frostTelegraphTimer || 0) - dt);
      const p = clamp(1 - boss.frostTelegraphTimer / Math.max(0.05, boss.frostTelegraphDuration || STAGE2_FROST_TELEGRAPH_SEC), 0, 1);
      boss.warningLabel = `寒霜预警 ${boss.frostTelegraphTimer.toFixed(2)}秒`;
      (boss.pendingFrostTrajectories || []).forEach((tg) => { tg.progress = p; });
      if (boss.frostTelegraphTimer <= 0) {
        const sv = (boss.pendingFrostTrajectories && boss.pendingFrostTrajectories.length) ? boss.pendingFrostTrajectories : planStage2FrostOrbSalvo(boss, canvasWidth, canvasHeight, pW);
        sv.forEach((sp) => result.spawnProjectiles.push(Object.assign({}, sp)));
        boss.pendingFrostTrajectories = []; boss.phase = 'patrol'; boss.warningLabel = ''; boss.projCooldown = boss.enraged ? 2.8 : 3.4;
        result.eventBanner = boss.enraged ? '霜熊狂怒三冰球！横移或击碎！' : '霜熊双冰球！横移或击碎！';
      }
      return result;
    }
    if (boss.phase === 'patrol') {
      boss.x = clamp(boss.x + boss.dir * boss.baseSpeed * speedMult * dt, 72, canvasWidth - 72);
      if (boss.x <= 72) boss.dir = 1; else if (boss.x >= canvasWidth - 72) boss.dir = -1;
      boss.depth = 0.62; boss.perspectiveScale = 0.94; boss.y = canvasHeight * 0.36 + Math.sin(boss.animPhase * 0.5) * 10; boss.weakOffsetX = 0; boss.weakOffsetY = -10;
      boss.projCooldown = (boss.projCooldown !== undefined ? boss.projCooldown : 1.6) - dt;
      if (boss.projCooldown <= 0) {
        boss.phase = 'frost_telegraph'; boss.frostTelegraphDuration = boss.frostTelegraphTimer = STAGE2_FROST_TELEGRAPH_SEC;
        boss.pendingFrostTrajectories = planStage2FrostOrbSalvo(boss, canvasWidth, canvasHeight, pW);
        boss.warningLabel = `寒霜预警 ${STAGE2_FROST_TELEGRAPH_SEC.toFixed(2)}秒`;
        result.eventBanner = '寒霜预警！横移闪避或击碎冰球！';
        return result;
      }
      if ((boss.skillCooldown -= dt) <= 0) {
        boss.phase = 'telegraph'; boss.phaseDuration = boss.phaseTimer = boss.enraged ? boss.telegraphDurationSec * 0.88 : boss.telegraphDurationSec;
        boss.currentBreakHits = 0; boss.weakOffsetX = 0; boss.weakOffsetY = 2;
        result.eventBanner = '霜熊蓄力！射红圈破招！';
      }
    } else if (boss.phase === 'telegraph') {
      boss.phaseTimer -= dt; boss.weakspotBonusMult = 1.24;
      boss.warningLabel = `破招 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒 (${Math.floor(boss.currentBreakHits)}/${boss.breakHitsRequired})`;
      if (boss.phaseTimer <= 0) {
        boss.phase = 'patrol'; boss.weakspotBonusMult = 1; boss.skillCooldown = boss.enraged ? 3.2 : 4.2; boss.warningLabel = '';
        result.counterAttackTriggered = true; result.hitFxType = 'frost_crack'; result.isFullUltimate = true; result.timePenaltySec = 0;
        result.eventBanner = '遭霜熊寒掌重击！气血受损！';
      }
    }
    return result;
  }

  if (boss.aiPattern === 'bear_zigzag_pounce') {
    if (boss.phase === 'patrol') {
      boss.x += boss.dir * boss.baseSpeed * speedMult * dt;
      boss.depth = clamp(boss.depth - 0.055 * speedMult * dt, 0.28, 0.72);
      boss.perspectiveScale = 1.28 - boss.depth * 0.55;
      boss.y = canvasHeight * (0.58 - boss.depth * 0.24);
      boss.weakOffsetX = 0;
      boss.weakOffsetY = -10;

      if (boss.x < 68) {
        boss.x = 68;
        boss.dir = 1;
      } else if (boss.x > canvasWidth - 68) {
        boss.x = canvasWidth - 68;
        boss.dir = -1;
      }

      boss.skillCooldown -= dt;
      boss.stepShakeClock = (boss.stepShakeClock || 0) + dt;
      if (boss.depth < 0.45 && boss.stepShakeClock >= 0.72) {
        boss.stepShakeClock = 0;
        result.stepShake = true;
      }
      boss.projCooldown = (boss.projCooldown !== undefined ? boss.projCooldown : 3.2) - dt;
      if (boss.projCooldown <= 0 && boss.depth > 0.36) {
        boss.projCooldown = boss.enraged ? 2.6 : 3.6;
        result.spawnProjectiles.push({
          type: 'flying_stone',
          startX: boss.x,
          startY: boss.y - 24,
          targetX: canvasWidth * (0.24 + Math.random() * 0.52),
          targetY: canvasHeight * 0.72,
          sourceName: boss.name
        });
      }
      if (boss.skillCooldown <= 0 || boss.depth <= 0.32) {
        boss.phase = 'telegraph';
        boss.phaseDuration = boss.enraged ? boss.telegraphDurationSec * 0.84 : boss.telegraphDurationSec;
        boss.phaseTimer = boss.phaseDuration;
        boss.currentBreakHits = 0;
        boss.depth = 0.28;
        boss.perspectiveScale = 1.22;
        boss.y = canvasHeight * 0.49;
        boss.weakOffsetX = 0;
        boss.weakOffsetY = 4; // 胸口白月牙要害
        boss.secondWeakActive = true;
        boss.secondWeakX = 0;
        boss.secondWeakY = -34; // 头部眉心要害
        result.eventBanner = '黑熊王人立扑击！速射胸口/头部红圈破招！';
      }
    } else if (boss.phase === 'telegraph') {
      boss.phaseTimer -= dt;
      boss.weakspotBonusMult = 1.22;
      boss.warningLabel = `破招倒计时 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒 (${Math.floor(boss.currentBreakHits)}/${boss.breakHitsRequired})`;

      if (boss.phaseTimer <= 0) {
        boss.phase = 'patrol';
        boss.secondWeakActive = false;
        boss.weakspotBonusMult = 1.0;
        boss.depth = 0.64;
        boss.perspectiveScale = 0.92;
        boss.y = canvasHeight * 0.43;
        boss.skillCooldown = boss.enraged ? 2.5 : 3.4;
        boss.warningLabel = '';
        result.counterAttackTriggered = true;
        result.hitFxType = 'bear_claw';
        result.isFullUltimate = true;
        result.timePenaltySec = 0;
        result.eventBanner = '遭黑熊王巨掌重击！气血受损，连珠增益被打断！';
      }
    }
    return result;
  }

  if (boss.aiPattern === 'eagle_wind_dive') {
    if (boss.phase === 'patrol') {
      boss.x += boss.dir * boss.baseSpeed * speedMult * dt;
      boss.y = canvasHeight * 0.28 + Math.sin(boss.animPhase * 0.6) * 18;
      boss.depth = 0.74;
      boss.perspectiveScale = 0.88;
      boss.weakOffsetX = 6 * boss.dir;
      boss.weakOffsetY = 6;

      if (boss.x < 64) {
        boss.x = 64;
        boss.dir = 1;
      } else if (boss.x > canvasWidth - 64) {
        boss.x = canvasWidth - 64;
        boss.dir = -1;
      }

      boss.projCooldown = (boss.projCooldown !== undefined ? boss.projCooldown : 2.1) - dt;
      if (boss.projCooldown <= 0) {
        boss.projCooldown = boss.enraged ? 3.2 : 4.2;
        const spreadCount = 5;
        for (let k = 0; k < spreadCount; k += 1) {
          const frac = (k - 2) / 2;
          result.spawnProjectiles.push({
            type: 'ice_feather',
            startX: boss.x + frac * 34,
            startY: boss.y + 12,
            targetX: clamp(canvasWidth * (0.5 + frac * 0.34), 38, canvasWidth - 38),
            targetY: canvasHeight * 0.74,
            sourceName: boss.name
          });
        }
        result.eventBanner = '金雕王高空齐射五枚【暴风冰羽刺】！速射凌空拦截！';
      }

      boss.skillCooldown -= dt;
      if (boss.skillCooldown <= 0) {
        boss.phase = 'telegraph';
        boss.phaseDuration = boss.enraged ? boss.telegraphDurationSec * 0.85 : boss.telegraphDurationSec;
        boss.phaseTimer = boss.phaseDuration;
        boss.currentBreakHits = 0;
        boss.diveStartX = boss.x;
        boss.diveTargetX = clamp(canvasWidth * (0.25 + Math.random() * 0.5), 70, canvasWidth - 70);
        boss.diveFeintFlipped = false;
        result.windImpulse = (Math.random() < 0.5 ? -1 : 1) * (0.95 + Math.random() * 0.5);
        result.eventBanner = '金雕王移动红圈变线俯冲！算准风偏射胸腹红圈破招！';
      }
    } else if (boss.phase === 'telegraph') {
      boss.phaseTimer -= dt;
      const prog = clamp(1 - boss.phaseTimer / boss.phaseDuration, 0, 1);

      if (!boss.diveFeintFlipped && prog >= 0.45) {
        boss.diveFeintFlipped = true;
        const shift = (boss.diveTargetX > canvasWidth * 0.5 ? -1 : 1) * 86;
        boss.diveTargetX = clamp(boss.diveTargetX + shift, 64, canvasWidth - 64);
      }

      boss.x += (boss.diveTargetX - boss.x) * Math.min(1, dt * 4.6);
      boss.depth = clamp(0.74 - prog * 0.48, 0.26, 0.74);
      boss.perspectiveScale = 0.88 + prog * 0.36;
      boss.y = canvasHeight * (0.28 + prog * 0.26);
      boss.weakOffsetX = 0;
      boss.weakOffsetY = 8;
      boss.weakspotBonusMult = 1.25;
      boss.warningLabel = `俯冲破招 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒`;

      if (boss.phaseTimer <= 0) {
        boss.phase = 'patrol';
        boss.weakspotBonusMult = 1.0;
        boss.depth = 0.74;
        boss.perspectiveScale = 0.88;
        boss.y = canvasHeight * 0.28;
        boss.skillCooldown = boss.enraged ? 2.4 : 3.3;
        boss.warningLabel = '';
        result.counterAttackTriggered = true;
        result.hitFxType = 'frost_crack';
        result.isFullUltimate = true;
        result.timePenaltySec = 0;
        result.eventBanner = '金雕王利爪掠阵！气血受损，连珠增益被打断！';
      }
    }
    return result;
  }

  if (boss.aiPattern === 'yeti_evade_boulder') {
    if (boss.boulder.active) {
      const b = boss.boulder;
      b.elapsed += dt;
      b.rot += dt * 5.2;
      const bp = clamp(b.elapsed / b.duration, 0, 1);
      b.x = b.startX + (b.targetX - b.startX) * bp;
      b.y = b.startY + (b.targetY - b.startY) * bp - Math.sin(bp * Math.PI) * 58;
      b.scale = 0.45 + bp * 0.95;
      boss.warningLabel = `击碎空中飞石！ ${Math.max(0, b.duration - b.elapsed).toFixed(1)}秒`;

      if (bp >= 1) {
        b.active = false;
        boss.phase = 'patrol';
        boss.warningLabel = '';
        boss.skillCooldown = boss.enraged ? 2.3 : 3.2;
        result.counterAttackTriggered = true;
        result.hitFxType = 'rock_crack';
        result.isFullUltimate = true;
        result.timePenaltySec = 0;
        result.eventBanner = '巨石轰击震屏！气血受损，连珠增益被打断！';
        return result;
      }
    }

    if (boss.phase === 'patrol') {
      boss.projCooldown = (boss.projCooldown !== undefined ? boss.projCooldown : 2.8) - dt;
      if (boss.projCooldown <= 0 && !boss.boulder.active) {
        boss.projCooldown = boss.enraged ? 2.6 : 3.4;
        result.spawnProjectiles.push({
          type: Math.random() < 0.5 ? 'nether_fireball' : 'poison_sac',
          startX: boss.x,
          startY: boss.y - 20,
          targetX: canvasWidth * (0.34 + Math.random() * 0.32),
          targetY: canvasHeight * 0.72,
          sourceName: boss.name
        });
      }
      if (aimState && aimState.isAiming && boss.evadeCooldown <= 0) {
        const dx = aimState.crosshairX - boss.x;
        const dy = aimState.crosshairY - boss.y;
        const lockRad = boss.bodyRadius * boss.perspectiveScale * 1.25;
        if (dx * dx + dy * dy <= lockRad * lockRad) {
          boss.aimLockTimer += dt;
          if (boss.aimLockTimer >= boss.aimLockThreshold) {
            boss.aimLockTimer = 0;
            boss.evadeCooldown = boss.enraged ? boss.evadeCooldownMax * 0.78 : boss.evadeCooldownMax;
            boss.invulnTimer = 0.32;
            boss.rollAnimTimer = 0.42;
            const rollDir = boss.x > canvasWidth * 0.5 ? -1 : 1;
            boss.x = clamp(boss.x + rollDir * 108, 68, canvasWidth - 68);
            boss.dir = -rollDir;
            result.evadeTriggered = true;
          }
        } else {
          boss.aimLockTimer = Math.max(0, boss.aimLockTimer - dt * 1.6);
        }
      } else {
        boss.aimLockTimer = 0;
      }

      boss.x += boss.dir * boss.baseSpeed * speedMult * dt;
      boss.depth = 0.52;
      boss.perspectiveScale = 1.0;
      boss.y = canvasHeight * 0.45;
      boss.weakOffsetX = 0;
      boss.weakOffsetY = -28; // 头部红圈要害

      if (boss.x < 68) {
        boss.x = 68;
        boss.dir = 1;
      } else if (boss.x > canvasWidth - 68) {
        boss.x = canvasWidth - 68;
        boss.dir = -1;
      }

      boss.skillCooldown -= dt;
      if (boss.skillCooldown <= 0 && !boss.boulder.active) {
        boss.phase = 'telegraph';
        boss.boulder.active = true;
        boss.boulder.startX = boss.x;
        boss.boulder.startY = boss.y - 38;
        boss.boulder.targetX = canvasWidth * 0.5;
        boss.boulder.targetY = canvasHeight * 0.68;
        boss.boulder.x = boss.boulder.startX;
        boss.boulder.y = boss.boulder.startY;
        boss.boulder.elapsed = 0;
        boss.boulder.duration = boss.enraged ? 2.35 : 2.85;
        boss.boulder.scale = 0.45;
        result.eventBanner = '赤焰雪怪王掷出飞石！速射碎飞石令其露破绽！';
      }
    }
    return result;
  }

  if (boss.aiPattern === 'taotie_tri_phase') {
    const hpRatio = boss.hp / Math.max(1, boss.maxHp);
    boss.vortexPhase += dt * 5.4;

    if (hpRatio <= 0.33 && boss.worldBossStage < 3) {
      boss.worldBossStage = 3;
      boss.enraged = true;
      boss.vortexActive = false;
      boss.skillCooldown = Math.min(boss.skillCooldown, 1.2);
      result.eventBanner = '【第40重·吞天饕餮】踏入叁阶狂暴！连环凶煞压迫，全力破招决胜！';
    } else if (hpRatio > 0.33 && hpRatio <= 0.66 && boss.worldBossStage < 2) {
      boss.worldBossStage = 2;
      boss.vortexActive = true;
      boss.vortexPullStrength = 1.0;
      boss.skillCooldown = Math.min(boss.skillCooldown, 1.8);
      result.eventBanner = '【第40重·吞天饕餮】踏入贰阶噬灵旋涡！飞箭受旋涡吸扯偏折，速射咽喉逆鳞红圈破招！';
    }

    boss.projCooldown = (boss.projCooldown !== undefined ? boss.projCooldown : 2.5) - dt;
    if (boss.projCooldown <= 0 && boss.phase === 'patrol') {
      boss.projCooldown = boss.worldBossStage >= 3 ? 2.2 : 3.0;
      const pCount = boss.worldBossStage >= 3 ? 3 : 2;
      for (let pi = 0; pi < pCount; pi += 1) {
        const frac = pCount === 3 ? (pi - 1) : (pi === 0 ? -0.5 : 0.5);
        result.spawnProjectiles.push({
          type: pi % 2 === 0 ? 'nether_fireball' : 'frost_orb',
          startX: boss.x + frac * 42,
          startY: boss.y + 8,
          targetX: clamp(canvasWidth * (0.5 + frac * 0.28), 44, canvasWidth - 44),
          targetY: canvasHeight * 0.72,
          sourceName: boss.name
        });
      }
    }

    if (boss.worldBossStage === 1) {
      boss.vortexActive = false;
      if (boss.phase === 'patrol') {
        boss.x += boss.dir * boss.baseSpeed * 1.22 * dt;
        boss.depth = 0.54;
        boss.perspectiveScale = 0.98;
        boss.y = canvasHeight * 0.43;
        boss.weakOffsetX = 0;
        boss.weakOffsetY = -20;

        if (boss.x < 70) {
          boss.x = 70;
          boss.dir = 1;
          result.windImpulse = 0.92;
        } else if (boss.x > canvasWidth - 70) {
          boss.x = canvasWidth - 70;
          boss.dir = -1;
          result.windImpulse = -0.92;
        }

        boss.skillCooldown -= dt;
        if (boss.skillCooldown <= 0) {
          boss.phase = 'telegraph';
          boss.phaseDuration = boss.telegraphDurationSec;
          boss.phaseTimer = boss.phaseDuration;
          boss.currentBreakHits = 0;
          boss.depth = 0.32;
          boss.perspectiveScale = 1.14;
          boss.y = canvasHeight * 0.48;
          boss.weakOffsetX = 0;
          boss.weakOffsetY = -20;
          result.windImpulse = (boss.dir >= 0 ? 1 : -1) * 1.18;
          result.eventBanner = '饕餮壹阶·横冲噬风！狂风扰箭，速射眉心红圈破招！';
        }
      } else if (boss.phase === 'telegraph') {
        boss.phaseTimer -= dt;
        boss.x = clamp(boss.x + boss.dir * boss.baseSpeed * 0.55 * dt, 70, canvasWidth - 70);
        boss.weakspotBonusMult = 1.25;
        boss.warningLabel = `壹阶噬风冲锋 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒 (${boss.currentBreakHits}/${boss.breakHitsRequired})`;

        if (boss.phaseTimer <= 0) {
          boss.phase = 'patrol';
          boss.weakspotBonusMult = 1.0;
          boss.depth = 0.54;
          boss.perspectiveScale = 0.98;
          boss.skillCooldown = 2.4;
          boss.warningLabel = '';
          result.counterAttackTriggered = true;
          result.timePenaltySec = 0;
          result.eventBanner = '遭吞天饕餮噬风震退！气血受损，连珠增益被打断！';
        }
      }
      return result;
    }

    if (boss.worldBossStage === 2) {
      boss.vortexActive = true;
      boss.vortexOffsetX = 36 * boss.dir;
      boss.vortexOffsetY = 18;
      boss.weakOffsetX = 0;
      boss.weakOffsetY = -24;

      if (boss.phase === 'patrol') {
        boss.x += boss.dir * boss.baseSpeed * 0.92 * dt;
        boss.depth = 0.48;
        boss.perspectiveScale = 1.04;
        boss.y = canvasHeight * 0.44;
        boss.vortexPullStrength = 1.0;

        if (boss.x < 72) {
          boss.x = 72;
          boss.dir = 1;
        } else if (boss.x > canvasWidth - 72) {
          boss.x = canvasWidth - 72;
          boss.dir = -1;
        }

        boss.skillCooldown -= dt;
        if (boss.skillCooldown <= 0) {
          boss.phase = 'telegraph';
          boss.phaseDuration = boss.telegraphDurationSec * 0.92;
          boss.phaseTimer = boss.phaseDuration;
          boss.currentBreakHits = 0;
          boss.vortexPullStrength = 1.38;
          boss.depth = 0.30;
          boss.perspectiveScale = 1.18;
          boss.y = canvasHeight * 0.48;
          result.eventBanner = '饕餮贰阶·旋涡吸箭！预判吸力偏移，直射咽喉逆鳞红圈破招！';
        }
      } else if (boss.phase === 'telegraph') {
        boss.phaseTimer -= dt;
        boss.weakspotBonusMult = 1.30;
        boss.warningLabel = `贰阶逆鳞破招 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒 (${boss.currentBreakHits}/${boss.breakHitsRequired})`;

        if (boss.phaseTimer <= 0) {
          boss.phase = 'patrol';
          boss.vortexPullStrength = 1.0;
          boss.weakspotBonusMult = 1.0;
          boss.depth = 0.48;
          boss.perspectiveScale = 1.04;
          boss.skillCooldown = 2.2;
          boss.warningLabel = '';
          result.counterAttackTriggered = true;
          result.timePenaltySec = 0;
          result.eventBanner = '噬灵旋涡轰击震退！气血受损，连珠增益被打断！';
        }
      }
      return result;
    }

    boss.enraged = true;
    boss.vortexActive = false;
    if (boss.phase === 'patrol') {
      boss.x += boss.dir * boss.baseSpeed * 1.48 * dt;
      boss.depth = clamp(boss.depth - 0.08 * dt, 0.30, 0.56);
      boss.perspectiveScale = 1.26 - boss.depth * 0.45;
      boss.y = canvasHeight * (0.56 - boss.depth * 0.22);
      boss.weakOffsetX = 0;
      boss.weakOffsetY = -22;

      if (boss.x < 68) {
        boss.x = 68;
        boss.dir = 1;
      } else if (boss.x > canvasWidth - 68) {
        boss.x = canvasWidth - 68;
        boss.dir = -1;
      }

      boss.skillCooldown = Math.min(boss.skillCooldown, 1.35) - dt;
      if (boss.skillCooldown <= 0) {
        boss.phase = 'telegraph';
        boss.phaseDuration = boss.telegraphDurationSec * 0.72;
        boss.phaseTimer = boss.phaseDuration;
        boss.currentBreakHits = 0;
        boss.depth = 0.26;
        boss.perspectiveScale = 1.22;
        boss.y = canvasHeight * 0.50;
        boss.weakOffsetX = 0;
        boss.weakOffsetY = -22;
        boss.secondWeakActive = true;
        boss.secondWeakX = 0;
        boss.secondWeakY = -42;
        result.windImpulse = (Math.random() < 0.5 ? -1 : 1) * 1.32;
        result.eventBanner = '饕餮叁阶·狂暴连袭！速射逆鳞或凶角双红圈震退！';
      }
    } else if (boss.phase === 'telegraph') {
      boss.phaseTimer -= dt;
      boss.weakspotBonusMult = 1.32;
      boss.warningLabel = `叁阶狂暴连袭 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒 (${boss.currentBreakHits}/${boss.breakHitsRequired})`;

      if (boss.phaseTimer <= 0) {
        boss.phase = 'patrol';
        boss.secondWeakActive = false;
        boss.weakspotBonusMult = 1.0;
        boss.depth = 0.48;
        boss.perspectiveScale = 1.05;
        boss.skillCooldown = 1.2;
        boss.warningLabel = '';
        result.counterAttackTriggered = true;
        result.timePenaltySec = 0;
        result.eventBanner = '饕餮狂暴凶威震退！气血受损，连珠增益被打断！';
      }
    }
    return result;
  }

  return result;
}

function applyBossHit(boss, damage, isCrit, options) {
  if (!boss || !boss.active) {
    return { defeated: false, brokeSkill: false, shieldBroken: false, finalDamage: 0 };
  }
  const opts = options || {};
  let dmg = Math.max(1, Number(damage) || 1);

  if (boss.isClone) {
    dmg = Math.round(dmg * (boss.damageTakenMult || 2.20));
  }

  if (opts.hasXingtianBow && (boss.isClone || boss.shieldHp > 0)) {
    dmg = Math.round(dmg * 2.0);
  }

  boss.hitFlashTimer = 0.075;
  boss.hitSquashTimer = boss.hitSquashDuration || 0.16;

  let shieldBroken = false;
  if (boss.shieldHp > 0) {
    const absorb = Math.min(boss.shieldHp, dmg);
    boss.shieldHp = Math.max(0, boss.shieldHp - absorb);
    const overflow = Math.max(0, dmg - absorb);
    if (boss.shieldHp <= 0) {
      shieldBroken = true;
      boss.phase = 'staggered';
      boss.phaseTimer = Math.max(boss.phaseTimer || 0, 2.2);
      boss.warningLabel = '烈焰护盾破碎！破甲重击！';
    }
    if (overflow > 0) {
      boss.hp = Math.max(0, boss.hp - overflow);
    }
  } else {
    boss.hp = Math.max(0, boss.hp - dmg);
  }

  let brokeSkill = false;
  const breakPower = Math.max(0.5, Number(opts.breakPower) || 1.0);
  if (boss.hp > 0 && boss.phase === 'telegraph' && boss.aiPattern !== 'yeti_evade_boulder') {
    const breakGain = isCrit ? breakPower : (breakPower >= 2.5 ? 1.5 : 0.45);
    boss.currentBreakHits += breakGain;
    if (boss.currentBreakHits >= boss.breakHitsRequired) {
      boss.phase = 'staggered';
      boss.phaseTimer = boss.staggerDurationSec;
      boss.depth = clamp((boss.depth || 0.4) + 0.20, 0.28, 0.78);
      boss.secondWeakActive = false;
      boss.boulder.active = false;
      boss.vortexActive = false;
      boss.vortexPullStrength = 1.0;
      brokeSkill = true;
    }
  }

  if (boss.hp <= 0) {
    boss.active = false;
    boss.boulder.active = false;
    boss.vortexActive = false;
    return { defeated: true, brokeSkill, shieldBroken, finalDamage: dmg };
  }

  return { defeated: false, brokeSkill, shieldBroken, finalDamage: dmg };
}

function createTowerTaotiePairBoss(isClone, canvasWidth, canvasHeight, towerCfg) {
  const f10 = towerCfg && Array.isArray(towerCfg.floors)
    ? towerCfg.floors.find((f) => f.floor === 10)
    : null;
  const p2 = (f10 && f10.phase2) || {};
  const trueCfg = p2.trueBoss || { id: 'tower_taotie_true', artKey: 'boss_taotie', name: '吞天饕餮·太虚真身', hp: 2680, armor: 20, bodyRadius: 62, weakspotRadius: 20 };
  const cloneCfg = p2.clone || { id: 'tower_taotie_clone', artKey: 'boss_taotie', name: '吞天饕餮·太虚幻身', hpRatio: 0.24, minHp: 480, damageTakenMult: 2.20 };

  const baseHp = isClone
    ? Math.max(cloneCfg.minHp || 480, Math.round((trueCfg.hp || 2680) * (cloneCfg.hpRatio || 0.24)))
    : (trueCfg.hp || 2680);

  const inst = createBossInstance({
    id: isClone ? (cloneCfg.id || 'tower_taotie_clone') : (trueCfg.id || 'tower_taotie_true'),
    artKey: 'boss_taotie',
    name: isClone ? (cloneCfg.name || '吞天饕餮·太虚幻身') : (trueCfg.name || '吞天饕餮·太虚真身'),
    title: isClone ? '太虚幻影' : '太虚真身',
    rankLabel: isClone ? '幻身' : '不周魔神',
    aiPattern: 'taotie_tri_phase',
    hp: baseHp,
    armor: isClone ? 8 : (trueCfg.armor || 20),
    speed: isClone ? 86 : 74,
    bodyRadius: isClone ? 54 : (trueCfg.bodyRadius || 62),
    weakspotRadius: isClone ? 22 : (trueCfg.weakspotRadius || 20),
    isClone,
    damageTakenMult: isClone ? (cloneCfg.damageTakenMult || 2.20) : 1.0,
    canSummonClone: !isClone,
    score: isClone ? 180 : 600
  }, 'normal', canvasWidth, canvasHeight);

  inst.maxHp = baseHp;
  inst.hp = baseHp;
  inst.phase = 'patrol';
  inst.x = isClone ? canvasWidth * 0.72 : canvasWidth * 0.34;
  inst.y = canvasHeight * (isClone ? 0.42 : 0.40);
  inst.dir = isClone ? -1 : 1;
  inst.alpha = isClone ? 0.88 : 1.0;
  inst.outlineColor = isClone ? '#9B6BFF' : '';
  return inst;
}

function shatterBossBoulder(boss) {
  if (!boss || !boss.boulder || !boss.boulder.active) return false;
  boss.boulder.active = false;
  boss.phase = 'staggered';
  boss.phaseTimer = boss.staggerDurationSec;
  boss.aimLockTimer = 0;
  boss.invulnTimer = 0;
  boss.weakOffsetX = 0;
  boss.weakOffsetY = -26;
  return true;
}

module.exports = {
  THREE_ACT_BOSS_IDS,
  STAGE2_FROST_TELEGRAPH_SEC,
  STAGE2_FROST_SPEED_SCALE,
  hasDefeatedThreeKings,
  shouldTriggerTaotie,
  planStage2FrostOrbSalvo,
  createStage2FrostBoss,
  createBossInstance,
  createTowerTaotiePairBoss,
  updateBossAI,
  applyBossHit,
  shatterBossBoulder
};
