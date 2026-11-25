const DataRegistry = require('./DataRegistry');

const THREE_ACT_BOSS_IDS = ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'];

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

    // 状态机：entering -> patrol -> telegraph -> staggered
    phase: 'entering',
    phaseTimer: 1.0,
    phaseDuration: 1.0,
    skillCooldown: 2.6,

    // 破招追踪
    telegraphDurationSec: bossCfg.telegraphDurationSec || 3.5,
    breakHitsRequired: bossCfg.breakHitsRequired || 2,
    currentBreakHits: 0,
    staggerDurationSec: bossCfg.staggerDurationSec || 2.8,
    weakOffsetX: 0,
    weakOffsetY: isEagle ? 6 : -14,
    weakspotBonusMult: 1.0,
    secondWeakActive: false,
    secondWeakX: 0,
    secondWeakY: -34,
    warningLabel: '',

    // 苍穹金雕王变线俯冲参数
    diveStartX: canvasWidth * 0.5,
    diveTargetX: canvasWidth * 0.5,
    diveFeintFlipped: false,

    // 赤焰巨野人准心锁定 0.9s 侧滚躲箭 + 举石投掷参数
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

    // 第40重终极首领吞天饕餮三阶段状态（壹阶噬风 / 贰阶旋涡吸箭 / 叁阶狂暴连袭）
    worldBossStage: 1,
    vortexActive: false,
    vortexOffsetX: 36,
    vortexOffsetY: 18,
    vortexPullStrength: 1.0,
    vortexPhase: 0
  };
}

/**
 * 每帧推进三大镇关王差异化 AI 与破招机制
 * 返回事件对象：{ counterAttackTriggered, timePenaltySec, windImpulse, eventBanner, evadeTriggered }
 */
function updateBossAI(boss, dt, context) {
  const result = {
    counterAttackTriggered: false,
    timePenaltySec: 0,
    windImpulse: null,
    eventBanner: '',
    evadeTriggered: false
  };
  if (!boss || !boss.active) return result;

  const { canvasWidth, canvasHeight, aimState, playerStats } = context;
  const rules = DataRegistry.getScenes().rules;
  const basePenalty = Math.max(1.2, (rules.bossCounterTimePenaltySec || 4.0) - (Number(playerStats.bossTimeSave) || 0));

  // 气血低于狂暴阈值时进入狂暴姿态
  if (!boss.enraged && boss.hp <= boss.maxHp * boss.enrageThreshold) {
    boss.enraged = true;
    result.eventBanner = `【${boss.name}】气血过半，进入狂暴姿态！`;
  }

  const speedMult = boss.enraged ? 1.32 : 1.0;
  boss.animPhase += dt * (boss.enraged ? 8.5 : 6.0);
  if (boss.invulnTimer > 0) boss.invulnTimer = Math.max(0, boss.invulnTimer - dt);
  if (boss.rollAnimTimer > 0) boss.rollAnimTimer = Math.max(0, boss.rollAnimTimer - dt);
  if (boss.evadeCooldown > 0) boss.evadeCooldown = Math.max(0, boss.evadeCooldown - dt);

  // 入场震慑演出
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

  // 被玩家成功破招后的硬直大破绽窗口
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

  // 分支一：迷雾深林 · 玄铁黑熊王（Z字压迫冲锋 + 倒计时扑脸拍击破招）
  if (boss.aiPattern === 'bear_zigzag_pounce') {
    if (boss.phase === 'patrol') {
      boss.x += boss.dir * boss.baseSpeed * speedMult * dt;
      // Z 字折线向镜头压近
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
      if (boss.skillCooldown <= 0 || boss.depth <= 0.32) {
        boss.phase = 'telegraph';
        boss.phaseDuration = boss.enraged ? boss.telegraphDurationSec * 0.84 : boss.telegraphDurationSec;
        boss.phaseTimer = boss.phaseDuration;
        boss.currentBreakHits = 0;
        boss.depth = 0.28;
        boss.perspectiveScale = 1.18;
        boss.y = canvasHeight * 0.49;
        boss.weakOffsetX = 0;
        boss.weakOffsetY = 4; // 胸口白月牙要害
        boss.secondWeakActive = true;
        boss.secondWeakX = 0;
        boss.secondWeakY = -34; // 头部眉心要害
        result.eventBanner = '黑熊王人立扑击！速射胸口/头部红圈打断！';
      }
    } else if (boss.phase === 'telegraph') {
      boss.phaseTimer -= dt;
      boss.weakspotBonusMult = 1.22;
      boss.warningLabel = `扑击倒计时 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒 (${boss.currentBreakHits}/${boss.breakHitsRequired})`;

      if (boss.phaseTimer <= 0) {
        // 倒计时耗尽未破招 -> 扑脸拍击震屏打断拉弓并扣减 4 秒（受减免词缀影响）
        boss.phase = 'patrol';
        boss.secondWeakActive = false;
        boss.weakspotBonusMult = 1.0;
        boss.depth = 0.64;
        boss.perspectiveScale = 0.92;
        boss.y = canvasHeight * 0.43;
        boss.skillCooldown = boss.enraged ? 2.5 : 3.4;
        boss.warningLabel = '';
        result.counterAttackTriggered = true;
        result.timePenaltySec = basePenalty;
        result.eventBanner = `遭黑熊王扑击震退！打断拉弓并损耗 ${basePenalty.toFixed(1)} 秒！`;
      }
    }
    return result;
  }

  // 分支二：绝顶雪山 · 苍穹金雕王（高空横风搅动 + 急速变线俯冲破招）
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

      boss.skillCooldown -= dt;
      if (boss.skillCooldown <= 0) {
        boss.phase = 'telegraph';
        boss.phaseDuration = boss.enraged ? boss.telegraphDurationSec * 0.85 : boss.telegraphDurationSec;
        boss.phaseTimer = boss.phaseDuration;
        boss.currentBreakHits = 0;
        boss.diveStartX = boss.x;
        boss.diveTargetX = clamp(canvasWidth * (0.25 + Math.random() * 0.5), 70, canvasWidth - 70);
        boss.diveFeintFlipped = false;
        // 振翅掀起雪山强横风突变
        result.windImpulse = (Math.random() < 0.5 ? -1 : 1) * (0.95 + Math.random() * 0.5);
        result.eventBanner = '金雕王掀起狂风变线俯冲！算准风偏射胸腹红圈！';
      }
    } else if (boss.phase === 'telegraph') {
      boss.phaseTimer -= dt;
      const prog = clamp(1 - boss.phaseTimer / boss.phaseDuration, 0, 1);

      // 俯冲至 45% 赛程时触发一次急速横向折线变向！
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
      boss.warningLabel = `变线俯冲 ${Math.max(0, boss.phaseTimer).toFixed(1)}秒`;

      if (boss.phaseTimer <= 0) {
        boss.phase = 'patrol';
        boss.weakspotBonusMult = 1.0;
        boss.depth = 0.74;
        boss.perspectiveScale = 0.88;
        boss.y = canvasHeight * 0.28;
        boss.skillCooldown = boss.enraged ? 2.4 : 3.3;
        boss.warningLabel = '';
        result.counterAttackTriggered = true;
        result.timePenaltySec = basePenalty;
        result.eventBanner = `金雕王利爪掠阵！打断拉弓并损耗 ${basePenalty.toFixed(1)} 秒！`;
      }
    }
    return result;
  }

  // 分支三：神农幽谷 · 赤焰巨野人（被准心锁定超 0.9s 立即侧滚躲箭 + 举石投掷碎石喘息）
  if (boss.aiPattern === 'yeti_evade_boulder') {
    // 推进空中飞石飞行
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
        result.timePenaltySec = basePenalty;
        result.eventBanner = `巨石轰击震屏！打断拉弓并损耗 ${basePenalty.toFixed(1)} 秒！`;
        return result;
      }
    }

    if (boss.phase === 'patrol') {
      // 高 AI 闪避检测：当玩家正在拉弓且准心持续锁定巨野人身躯周围满 0.9s 时，立即侧滚翻闪开！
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
        result.eventBanner = '赤焰巨野人掷出飞石！速射碎飞石令其露破绽！';
      }
    }
    return result;
  }

  // 分支四：神农幽谷 · 第40重终极首领【吞天饕餮】（三阶段：横冲噬风 -> 旋涡吸箭逆鳞破招 -> 狂暴连发压迫）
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

    // 一阶段（气血 > 66%）：横冲噬风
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
          result.timePenaltySec = basePenalty;
          result.eventBanner = `遭吞天饕餮噬风震退！打断拉弓并损耗 ${basePenalty.toFixed(1)} 秒！`;
        }
      }
      return result;
    }

    // 二阶段（33% < 气血 <= 66%）：旋涡吸箭偏折，需射咽喉逆鳞红圈破招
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
          result.timePenaltySec = basePenalty;
          result.eventBanner = `噬灵旋涡轰击震退！打断拉弓并损耗 ${basePenalty.toFixed(1)} 秒！`;
        }
      }
      return result;
    }

    // 三阶段（气血 <= 33%）：狂暴连发压迫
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
        result.timePenaltySec = basePenalty;
        result.eventBanner = `饕餮狂暴凶威震退！打断拉弓并损耗 ${basePenalty.toFixed(1)} 秒！`;
      }
    }
    return result;
  }

  return result;
}

/**
 * 处理镇关王受击与破招硬直转换
 */
function applyBossHit(boss, damage, isCrit) {
  if (!boss || !boss.active) return { defeated: false, brokeSkill: false };
  boss.hp = Math.max(0, boss.hp - damage);

  let brokeSkill = false;
  if (boss.hp > 0 && isCrit && boss.phase === 'telegraph' && boss.aiPattern !== 'yeti_evade_boulder') {
    boss.currentBreakHits += 1;
    if (boss.currentBreakHits >= boss.breakHitsRequired) {
      boss.phase = 'staggered';
      boss.phaseTimer = boss.staggerDurationSec;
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
    return { defeated: true, brokeSkill };
  }

  return { defeated: false, brokeSkill };
}

/**
 * 玩家一箭射碎赤焰巨野人的空中飞石 -> 巨野人落地喘息硬直暴露头部要害！
 */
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
  hasDefeatedThreeKings,
  shouldTriggerTaotie,
  createBossInstance,
  updateBossAI,
  applyBossHit,
  shatterBossBoulder
};
