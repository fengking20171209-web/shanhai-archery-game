const DataRegistry = require('./DataRegistry');
const AssetLoader = require('./AssetLoader');

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) {
    const ex = px - x1;
    const ey = py - y1;
    return { distSq: ex * ex + ey * ey, hitX: x1, hitY: y1, t: 0 };
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return { distSq: ex * ex + ey * ey, hitX: projX, hitY: projY, t };
}

function createAimState(canvasWidth, canvasHeight) {
  return {
    isAiming: false,
    touchId: null,
    rawTouchX: canvasWidth * 0.5,
    rawTouchY: canvasHeight * 0.62,
    rawAimX: canvasWidth * 0.5,
    rawAimY: canvasHeight * 0.5,
    crosshairX: canvasWidth * 0.5,
    crosshairY: canvasHeight * 0.5,
    impactX: canvasWidth * 0.5,
    impactY: canvasHeight * 0.5,
    impactCalibrated: false,
    windDrift: 0,
    gravityDrop: 0,
    arcHeight: 20,
    flightDuration: 0.16,
    drawElapsed: 0,
    chargeRatio: 0,
    swayClock: 0,
    focusHeld: false,
    isLocked: false,
    lockedTargetId: '',
    lockedTargetType: ''
  };
}

/**
 * 统一物理偏折解算：
 * - 第1~5关（novice_1_5）：windScale=0, gravityScale=0，指哪打哪零偏折
 * - 第6~40关：计入实时横风与重力下坠，同时陆轻舟羁绊绝学降低风偏
 * - 缺省 stageTier（兼容单元测试）：按全额 1.0 计算
 */
function computeDeflection(aimY, canvasHeight, effectiveCharge, windForce, playerStats, stageTier) {
  const horizonTop = canvasHeight * 0.20;
  const nearBottom = canvasHeight * 0.78;
  const normDepth = clamp(1 - (aimY - horizonTop) / Math.max(1, nearBottom - horizonTop), 0.22, 1.0);

  const windScale = stageTier && typeof stageTier.windScale === 'number' ? stageTier.windScale : 1.0;
  const gravityScale = stageTier && typeof stageTier.gravityScale === 'number' ? stageTier.gravityScale : 1.0;
  const windResist = Math.max(0.25, 1 - Math.min(0.65, Number(playerStats && playerStats.windDriftReduction) || 0));

  const speedFactor = 0.78 + 0.48 * effectiveCharge;
  const flightDuration = clamp((0.12 + normDepth * 0.16) / speedFactor, 0.10, 0.28);
  const gravityDrop = (1.18 - 0.62 * effectiveCharge) * normDepth * 26 * gravityScale;
  const windDrift = (Number(windForce) || 0) * normDepth * 44 * (1.1 - 0.25 * effectiveCharge) * windResist * windScale;
  const arcHeight = (16 + normDepth * 28) * (1.08 - 0.28 * effectiveCharge) * (0.32 + 0.68 * gravityScale);

  return {
    normDepth,
    flightDuration,
    gravityDrop,
    windDrift,
    arcHeight
  };
}

/**
 * 直觉化「指哪瞄哪」准心更新：
 * - 零垂直盲区偏移（crosshairFingerOffsetY = 0）
 * - 第1~5关关闭风力/重力/微摆偏折；中高关卡将准心与预测线直接校准至真实弹着点
 * - 靠近怪物或首领中心时提供轻微瞄准吸附（<=14px）与高亮锁定反馈
 */
function updateAimState(aim, dtReal, canvasWidth, canvasHeight, playerStats, safeTop, context) {
  const rules = DataRegistry.getScenes().rules || {};
  const baseFullDrawSec = rules.fullDrawSec || 0.34;
  const equipDrawBonus = Number(playerStats && playerStats.drawSpeedBonus) || 0;
  const heroBuffDrawBonus = Number(context && context.heroBuffDrawSpeedBonus) || 0;
  const fullDrawSec = Math.max(0.14, baseFullDrawSec / (1 + equipDrawBonus + heroBuffDrawBonus));
  const fingerOffset = rules.crosshairFingerOffsetY !== undefined ? Number(rules.crosshairFingerOffsetY) : 0;

  aim.swayClock += dtReal;

  if (!aim.isAiming) {
    aim.drawElapsed = 0;
    aim.chargeRatio = 0;
    aim.isLocked = false;
    aim.lockedTargetId = '';
    aim.lockedTargetType = '';
    aim.impactCalibrated = false;
    return;
  }

  aim.drawElapsed += dtReal;
  aim.chargeRatio = clamp(aim.drawElapsed / fullDrawSec, 0, 1);

  const stageTier = context && context.stageTier ? context.stageTier : null;
  const swayScale = stageTier && typeof stageTier.swayScale === 'number' ? stageTier.swayScale : 1.0;

  let swayX = 0;
  let swayY = 0;
  if (!aim.focusHeld && swayScale > 0.001) {
    const swayMult = playerStats && playerStats.swayMult !== undefined ? playerStats.swayMult : 1.0;
    const fatigue = aim.drawElapsed > 2.4 ? 1.25 : 1.0;
    const ampX = 7.2 * swayMult * swayScale * fatigue;
    const ampY = 4.6 * swayMult * swayScale * fatigue;
    swayX = Math.sin(aim.swayClock * 2.35) * ampX;
    swayY = Math.sin(aim.swayClock * 4.70) * ampY;
  }

  const minY = (safeTop || 56) + 24;
  const maxY = canvasHeight - 96;
  const baseRawX = clamp(aim.rawTouchX + swayX, 16, canvasWidth - 16);
  const baseRawY = clamp(aim.rawTouchY - fingerOffset + swayY, minY, maxY);

  const effectiveCharge = aim.drawElapsed < 0.14 ? Math.max(0.65, aim.chargeRatio) : Math.max(0.45, aim.chargeRatio);
  const windForce = context && typeof context.windForce === 'number' ? context.windForce : 0;
  const def = computeDeflection(baseRawY, canvasHeight, effectiveCharge, windForce, playerStats, stageTier);

  // 将准心直接校准至计入风力与重力后的真实弹着点
  let calX = clamp(baseRawX + def.windDrift, 16, canvasWidth - 16);
  let calY = clamp(baseRawY + def.gravityDrop, minY, maxY);

  // 轻微瞄准吸附与怪物/首领锁定高亮（单次吸附上限 14px，保持自然手感）
  let bestCand = null;
  const monsters = context && Array.isArray(context.monsters) ? context.monsters : null;
  if (monsters) {
    for (let i = 0; i < monsters.length; i += 1) {
      const m = monsters[i];
      if (!m || !m.alive) continue;
      const mScale = m.perspectiveScale || 0.8;
      const bodyR = (m.bodyRadius || 26) * mScale * 1.15 + 4;
      const snapR = Math.max(48, bodyR + 22);
      const dx = m.x - calX;
      const dy = m.y - calY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= snapR && (!bestCand || dist < bestCand.dist)) {
        bestCand = {
          id: m.uid || m.id,
          type: 'monster',
          tx: m.x,
          ty: m.y,
          dist,
          snapR
        };
      }
    }
  }

  const boss = context && context.boss && context.boss.active && context.boss.invulnTimer <= 0 ? context.boss : null;
  if (boss) {
    const bScale = boss.perspectiveScale || 1.0;
    const bBodyR = (boss.bodyRadius || 52) * bScale * 1.12;
    const bSnapR = bBodyR + 16;
    const bwx = boss.x + (boss.weakOffsetX || 0) * bScale;
    const bwy = boss.y + (boss.weakOffsetY || 0) * bScale;
    const dWeak = Math.sqrt((bwx - calX) * (bwx - calX) + (bwy - calY) * (bwy - calY));
    const dCenter = Math.sqrt((boss.x - calX) * (boss.x - calX) + (boss.y - calY) * (boss.y - calY));
    const pickWeak = dWeak <= (boss.weakspotRadius || 18) * bScale * 1.6;
    const tx = pickWeak ? bwx : boss.x;
    const ty = pickWeak ? bwy : boss.y;
    const dist = pickWeak ? dWeak : dCenter;
    if (dist <= bSnapR && (!bestCand || dist < bestCand.dist)) {
      bestCand = {
        id: boss.id,
        type: 'boss',
        tx,
        ty,
        dist,
        snapR: bSnapR
      };
    }
  }

  if (bestCand) {
    aim.isLocked = true;
    aim.lockedTargetId = bestCand.id;
    aim.lockedTargetType = bestCand.type;
    if (bestCand.dist > 1) {
      const pullFrac = clamp(1 - bestCand.dist / bestCand.snapR, 0.18, 0.55);
      const pullPx = Math.min(14, bestCand.dist * pullFrac);
      calX = clamp(calX + ((bestCand.tx - calX) / bestCand.dist) * pullPx, 16, canvasWidth - 16);
      calY = clamp(calY + ((bestCand.ty - calY) / bestCand.dist) * pullPx, minY, maxY);
    }
  } else {
    aim.isLocked = false;
    aim.lockedTargetId = '';
    aim.lockedTargetType = '';
  }

  aim.windDrift = def.windDrift;
  aim.gravityDrop = def.gravityDrop;
  aim.arcHeight = def.arcHeight;
  aim.flightDuration = def.flightDuration;
  aim.impactX = calX;
  aim.impactY = calY;
  aim.rawAimX = calX - def.windDrift;
  aim.rawAimY = calY - def.gravityDrop;
  aim.crosshairX = calX;
  aim.crosshairY = calY;
  aim.impactCalibrated = true;
}

/**
 * 采样 5~8 个渐隐弹道预测点（零 GC 复用数组），与实际飞箭轨迹方程严格一致
 */
function sampleTrajectoryPoints(aim, canvasWidth, canvasHeight, outPoints, count) {
  const n = clamp(Number(count) || 7, 5, 8);
  const startX = canvasWidth * 0.5;
  const startY = (aim && typeof aim.bowOriginY === 'number' && aim.bowOriginY > 0)
    ? aim.bowOriginY
    : (canvasHeight - 92);
  const targetX = aim.impactCalibrated ? aim.impactX : (aim.crosshairX + (aim.windDrift || 0));
  const targetY = aim.impactCalibrated ? aim.impactY : (aim.crosshairY + (aim.gravityDrop || 0));
  const windDrift = aim.windDrift || 0;
  const gravityDrop = aim.gravityDrop || 0;
  const rawEndX = targetX - windDrift;
  const rawEndY = targetY - gravityDrop;
  const arcH = aim.arcHeight || 18;

  for (let i = 0; i < n; i += 1) {
    const t = (i + 1) / (n + 1);
    const x = startX + (rawEndX - startX) * t + windDrift * t * t;
    const y = startY + (rawEndY - startY) * t + gravityDrop * t * t - 4 * arcH * t * (1 - t);
    const alpha = 0.88 - 0.44 * t;
    const radius = 3.8 - 1.4 * t;
    if (!outPoints[i]) {
      outPoints[i] = { x, y, t, alpha, radius };
    } else {
      outPoints[i].x = x;
      outPoints[i].y = y;
      outPoints[i].t = t;
      outPoints[i].alpha = alpha;
      outPoints[i].radius = radius;
    }
  }
  outPoints.length = n;
  return outPoints;
}

/**
 * 松手发射 3D 透视飞箭：
 * - 若 aim 已经由 updateAimState 校准至真实弹着点，则飞箭按预测线精准落于 (crosshairX, crosshairY)
 * - 若由单元测试直接构造 aim 调用，则按实时风力与重力计算偏折（完整兼容陆轻舟风偏抗性单测）
 */
function spawnArrowShot(arrowPool, aim, canvasWidth, canvasHeight, windForce, playerStats, stageTier) {
  const arrow = arrowPool.acquire();
  const effectiveCharge = aim.drawElapsed < 0.14 ? Math.max(0.65, aim.chargeRatio) : Math.max(0.45, aim.chargeRatio);

  const bowOriginX = canvasWidth * 0.5;
  const bowOriginY = (aim && typeof aim.bowOriginY === 'number' && aim.bowOriginY > 0)
    ? aim.bowOriginY
    : (canvasHeight - 92);

  let targetX = 0;
  let targetY = 0;
  let rawTargetX = 0;
  let rawTargetY = 0;
  let windDrift = 0;
  let gravityDrop = 0;
  let arcHeight = 20;
  let flightDuration = 0.18;

  if (aim && aim.impactCalibrated) {
    targetX = aim.impactX;
    targetY = aim.impactY;
    windDrift = aim.windDrift || 0;
    gravityDrop = aim.gravityDrop || 0;
    rawTargetX = targetX - windDrift;
    rawTargetY = targetY - gravityDrop;
    arcHeight = aim.arcHeight || 18;
    flightDuration = aim.flightDuration || 0.16;
  } else {
    const def = computeDeflection(aim.crosshairY, canvasHeight, effectiveCharge, windForce, playerStats, stageTier);
    windDrift = def.windDrift;
    gravityDrop = def.gravityDrop;
    arcHeight = def.arcHeight;
    flightDuration = def.flightDuration;
    rawTargetX = aim.crosshairX;
    rawTargetY = aim.crosshairY;
    targetX = aim.crosshairX + windDrift;
    targetY = aim.crosshairY + gravityDrop;
  }

  arrow.startX = bowOriginX;
  arrow.startY = bowOriginY;
  arrow.rawTargetX = rawTargetX;
  arrow.rawTargetY = rawTargetY;
  arrow.targetX = targetX;
  arrow.targetY = targetY;
  arrow.curX = bowOriginX;
  arrow.curY = bowOriginY;
  arrow.prevX = bowOriginX;
  arrow.prevY = bowOriginY;
  arrow.elapsed = 0;
  arrow.duration = flightDuration;
  arrow.chargeRatio = effectiveCharge;
  arrow.arcHeight = arcHeight;
  arrow.gravityDrop = gravityDrop;
  arrow.windDrift = windDrift;
  arrow.scale = 1.0;
  arrow.angle = Math.atan2(targetY - bowOriginY, targetX - bowOriginX);
  arrow.resolved = false;
  return arrow;
}

/**
 * 推进飞箭 3D 透视抛物轨迹 + 连续线段扫掠碰撞检测（杜绝高速穿模跳过目标）
 */
function stepArrows(arrowPool, dtWorld, landedOutList, activeBoss, stateForSweep) {
  landedOutList.length = 0;
  const active = arrowPool.getActiveList();
  const hasVortex = Boolean(activeBoss && activeBoss.active && activeBoss.vortexActive);
  let vortexX = 0;
  let vortexY = 0;
  let pullRate = 0;
  if (hasVortex) {
    const bScale = activeBoss.perspectiveScale || 1.0;
    vortexX = activeBoss.x + (activeBoss.vortexOffsetX || 36) * bScale;
    vortexY = activeBoss.y + (activeBoss.vortexOffsetY || 18) * bScale;
    pullRate = (activeBoss.vortexPullStrength || 1.0) * 148;
  }

  for (let i = active.length - 1; i >= 0; i -= 1) {
    const a = active[i];
    if (hasVortex) {
      const dxV = vortexX - a.targetX;
      const dyV = vortexY - a.targetY;
      const distV = Math.sqrt(dxV * dxV + dyV * dyV) || 1;
      if (distV > 4 && distV < 290) {
        const pullStep = Math.min(distV * 0.55, pullRate * dtWorld);
        const shiftX = (dxV / distV) * pullStep;
        const shiftY = (dyV / distV) * pullStep * 0.65;
        a.targetX += shiftX;
        a.targetY += shiftY;
        if (a.rawTargetX !== undefined) a.rawTargetX += shiftX;
        if (a.rawTargetY !== undefined) a.rawTargetY += shiftY;
      }
    }

    a.prevX = a.curX;
    a.prevY = a.curY;
    a.elapsed += dtWorld;
    const t = clamp(a.elapsed / Math.max(0.01, a.duration), 0, 1);

    const rawX = a.rawTargetX !== undefined ? a.rawTargetX : (a.targetX - (a.windDrift || 0));
    const rawY = a.rawTargetY !== undefined ? a.rawTargetY : (a.targetY - (a.gravityDrop || 0));
    const wx = (a.windDrift || 0) * t * t;
    const gy = (a.gravityDrop || 0) * t * t;
    const parabolaLift = 4 * a.arcHeight * t * (1 - t);

    a.curX = a.startX + (rawX - a.startX) * t + wx;
    a.curY = a.startY + (rawY - a.startY) * t + gy - parabolaLift;
    a.scale = 1.0 - 0.66 * t;

    const dx = a.curX - a.prevX;
    const dy = a.curY - a.prevY;
    if (Math.abs(dx) + Math.abs(dy) > 0.01) {
      a.angle = Math.atan2(dy, dx);
    }

    // 在飞箭飞行途中提前检测敌方弹幕拦截（1.35倍宽松碰撞盒），在接近目标平面（t >= 0.70）后启用怪物/首领连续线段扫掠判定
    if (stateForSweep && t >= 0.22 && t < 1 && !a.resolved) {
      const sweepHit = resolveArrowImpact(
        {
          prevX: a.prevX,
          prevY: a.prevY,
          x: a.curX,
          y: a.curY,
          chargeRatio: a.chargeRatio,
          isArmorPierce: Boolean(a.isArmorPierce),
          isMeteorPierce: Boolean(a.isMeteorPierce),
          elementalType: a.elementalType || '',
          skillId: a.skillId || '',
          volleyId: a.volleyId || 0,
          perfectReload: Boolean(a.perfectReload),
          skillDmgMult: a.skillDmgMult || 1.0,
          projectilesOnly: t < 0.70
        },
        stateForSweep,
        stateForSweep.playerStats
      );
      if (sweepHit && sweepHit.hitType !== 'miss') {
        a.resolved = true;
        landedOutList.push({
          prevX: a.prevX,
          prevY: a.prevY,
          x: sweepHit.x,
          y: sweepHit.y,
          chargeRatio: a.chargeRatio,
          isArmorPierce: Boolean(a.isArmorPierce),
          isMeteorPierce: Boolean(a.isMeteorPierce),
          elementalType: a.elementalType || '',
          isSplitArrow: Boolean(a.isSplitArrow),
          skillId: a.skillId || '',
          volleyId: a.volleyId || 0,
          perfectReload: Boolean(a.perfectReload),
          skillDmgMult: a.skillDmgMult || 1.0,
          pierceChance: a.pierceChance || 0,
          preResolved: sweepHit
        });
        arrowPool.releaseAt(i);
        continue;
      }
    }

    if (t >= 1 && !a.resolved) {
      a.resolved = true;
      landedOutList.push({
        prevX: a.prevX,
        prevY: a.prevY,
        x: a.targetX,
        y: a.targetY,
        chargeRatio: a.chargeRatio,
        isArmorPierce: Boolean(a.isArmorPierce),
        isMeteorPierce: Boolean(a.isMeteorPierce),
        elementalType: a.elementalType || '',
        isSplitArrow: Boolean(a.isSplitArrow),
        skillId: a.skillId || '',
        volleyId: a.volleyId || 0,
        perfectReload: Boolean(a.perfectReload),
        skillDmgMult: a.skillDmgMult || 1.0,
        pierceChance: a.pierceChance || 0
      });
      arrowPool.releaseAt(i);
    }
  }
}

/**
 * 正向元素弱点克制（彻底废除100%元素免疫）：
 * - 火系对雪山怪/寒霜怪伤害 +30%
 * - 冰系对深林怪/蓄力破招怪破招效率 +30%
 * - 物理穿甲对幽谷毒虫伤害 +25%
 */
function computeElementalCounter(opts) {
  const o = opts || {};
  const elem = o.elementalType || '';
  const actId = o.actId || '';
  let dmgMult = 1.0;
  let breakMult = 1.0;
  let tag = '';

  if (elem === 'fire' && (actId === 'snow_peak' || o.elementAffinity === 'ice')) {
    dmgMult *= 1.30;
    tag = '烈火克寒+30%';
  }
  if (elem === 'ice' && (actId === 'forest_mist' || o.isTelegraphing)) {
    breakMult *= 1.30;
    tag = tag || '玄冰破招+30%';
  }
  const hasPierce = Boolean(o.isArmorPierce || o.isMeteorPierce || (Number(o.totalArmorPen) || 0) >= 10);
  if (hasPierce && (o.isPoisonBug || actId === 'shennong_gorge')) {
    dmgMult *= 1.25;
    tag = tag || '穿甲克毒+25%';
  }
  return {
    dmgMult: Math.round(dmgMult * 1000) / 1000,
    breakMult: Math.round(breakMult * 1000) / 1000,
    tag
  };
}

/**
 * 清爽护甲与正向元素克制伤害计算（废除100%元素免疫，支持妙手连珠+25%与技能倍率）
 */
function computeHitDamage(playerStats, targetArmor, chargeRatio, isCrit, combatOpts) {
  const rules = DataRegistry.getScenes().rules;
  const opts = combatOpts || {};
  const isBossTarget = Boolean(opts.isBoss);
  const charge = clamp(chargeRatio, 0.4, 1.0);
  const chargeScale = 0.78 + 0.28 * charge;
  const scaledAtk = Math.round(playerStats.atk * chargeScale);

  const legendaryEffects = (playerStats && playerStats.legendaryEffects) || {};
  const houyiFullCharge = Boolean(legendaryEffects.houyi_sun_burn_pierce && charge >= 0.95);
  const meteorArmorPen = opts.isMeteorPierce ? 18 : 0;
  const biliBreakPen = isBossTarget ? (Number(playerStats && playerStats.staggerBreak) || 0) : 0;
  const extraArmorPen = (Number(opts.extraArmorPen) || 0) + (houyiFullCharge ? 15 : 0) + meteorArmorPen + biliBreakPen;
  const totalArmorPen = (Number(playerStats.armorPen) || 0) + extraArmorPen;
  const effectiveArmor = Math.max(0, (Number(targetArmor) || 0) - totalArmorPen);
  let rawAfterArmor = Math.max(1, scaledAtk - effectiveArmor);

  if (isBossTarget && Number(playerStats.bossDmgBonus) > 0) {
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * (1 + Number(playerStats.bossDmgBonus))));
  }

  // 军需补给「侠气贯弓」全伤害 +30%
  if (Number(opts.heroBuffDmgBonus) > 0) {
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * (1 + Number(opts.heroBuffDmgBonus))));
  }

  // 妙手连珠金芒增伤 +25%
  if (opts.perfectReload) {
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * 1.25));
  }

  // 技能倍率
  if (Number(opts.skillDmgMult) > 0 && opts.skillDmgMult !== 1) {
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * Number(opts.skillDmgMult)));
  }

  const hasElemental = Boolean(opts.hasElementalCoating || opts.elementalType);
  // 精英石肤或前排重装护甲减伤（绝不免疫，穿甲或元素均可削弱）
  if (opts.hasStoneSkin && !opts.isMeteorPierce && !hasElemental) {
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * 0.75));
  }
  if (Number(opts.targetPhysResistPct) > 0 && !hasElemental && !opts.isArmorPierce) {
    const red = Math.min(0.40, Number(opts.targetPhysResistPct) / 100);
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * (1 - red)));
  }

  // 正向元素与穿甲克制增伤
  const counter = computeElementalCounter({
    elementalType: opts.elementalType || '',
    actId: opts.actId || '',
    elementAffinity: opts.elementAffinity || '',
    isPoisonBug: Boolean(opts.isPoisonBug),
    isTelegraphing: Boolean(opts.isTelegraphing),
    isArmorPierce: Boolean(opts.isArmorPierce),
    isMeteorPierce: Boolean(opts.isMeteorPierce),
    totalArmorPen
  });
  if (counter.dmgMult !== 1.0) {
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * counter.dmgMult));
  }

  // 炼金元素涂矢或玄术技能额外伤害加成（受神识属性每点 +1.2% 放大）
  if (hasElemental) {
    const elemMult = 1.15 + (Number(playerStats && playerStats.elemDmgBonus) || 0);
    rawAfterArmor = Math.max(1, Math.round(rawAfterArmor * elemMult));
  }

  if (isCrit) {
    const critMult = (rules.critMultiplier || 2.2)
      + (Number(playerStats.critBonus) || 0)
      + (Number(playerStats.weakCritBonus) || 0);
    let critDmg = Math.max(2, Math.round(rawAfterArmor * critMult));
    // 【后羿落日弓】：满蓄力对首领要害伤害 +45%
    if (houyiFullCharge && isBossTarget) {
      critDmg = Math.round(critDmg * 1.45);
    }
    return critDmg;
  }
  return rawAfterArmor;
}

/**
 * 连续线段扫掠碰撞判定（Swept Segment Intersection）：
 * - 当 impactPoint 携带 prevX/prevY 时对整条飞行线段 (prev -> cur) 做最短距离相交检验
 * - 怪物受击判定框按视觉贴图外扩 15%（要害圈外扩 12%），保证准心压怪松手 100% 命中
 */
function resolveArrowImpact(impactPoint, state, playerStats) {
  if (impactPoint && impactPoint.preResolved) {
    return impactPoint.preResolved;
  }

  const ix = impactPoint.x;
  const iy = impactPoint.y;
  const px = impactPoint.prevX !== undefined ? impactPoint.prevX : ix;
  const py = impactPoint.prevY !== undefined ? impactPoint.prevY : iy;
  const weakScale = 1 + (Number(playerStats && playerStats.weakspotScale) || 0);

  // 0. 优先检测敌方立体飞行弹幕拦截（1.35倍宽松护眼碰撞盒：擦边命中即凌空射爆！）
  const projs = (state && Array.isArray(state.enemyProjectiles)) ? state.enemyProjectiles : [];
  for (let pi = 0; pi < projs.length; pi += 1) {
    const pr = projs[pi];
    if (!pr || !pr.active) continue;
    const pScale = pr.scale || 1.0;
    const pRad = Math.max(18, (pr.radius || 14) * pScale * 1.35 + 8);
    const segP = pointToSegmentDistSq(pr.x, pr.y, px, py, ix, iy);
    if (segP.distSq <= pRad * pRad) {
      return {
        hitType: 'projectile_intercept',
        x: pr.x,
        y: pr.y,
        target: pr
      };
    }
  }

  // 1. 优先检测赤焰巨野人投掷的空中飞石拦截
  if (state.boss && state.boss.active && state.boss.boulder && state.boss.boulder.active) {
    const b = state.boss.boulder;
    const bRadius = Math.max(22, b.radius * b.scale * 1.35 + 14);
    const segB = pointToSegmentDistSq(b.x, b.y, px, py, ix, iy);
    if (segB.distSq <= bRadius * bRadius) {
      return {
        hitType: 'boulder_shatter',
        x: b.x,
        y: b.y
      };
    }
  }

  if (impactPoint && impactPoint.projectilesOnly) {
    return { hitType: 'miss', x: ix, y: iy };
  }

  // 2. 检测镇关王要害红圈与躯干（巨野人侧滚翻短暂闪避帧除外）
  const bestiaryMap = (playerStats && playerStats.bestiaryUnlockedMap) || {};
  const heroBuffDmgBonus = (state && state.heroBuffTimer > 0) ? (Number(state.heroBuffDmgBonus) || 0.30) : 0;
  const extraArmorPen = (impactPoint && impactPoint.isArmorPierce) ? 14 : 0;
  const isArmorPierce = Boolean(impactPoint && impactPoint.isArmorPierce);
  const isMeteorPierce = Boolean(impactPoint && impactPoint.isMeteorPierce);
  const elementalType = (impactPoint && impactPoint.elementalType) || '';
  const perfectReload = Boolean(impactPoint && impactPoint.perfectReload);
  const skillDmgMult = (impactPoint && Number(impactPoint.skillDmgMult)) || 1.0;
  const actId = (state && state.actCfg && state.actCfg.id) || '';
  const towerIronShell = Boolean(state && state.tower && state.tower.contracts && state.tower.contracts.iron_shell);
  if (state.boss && state.boss.active && state.boss.invulnTimer <= 0) {
    const boss = state.boss;
    const bossInsight = Boolean(bestiaryMap[boss.id]);
    const bInsightWeak = bossInsight ? 1.10 : 1.0;
    const bInsightDmg = bossInsight ? 1.08 : 1.0;
    const pScale = boss.perspectiveScale || 1.0;
    const wx = boss.x + boss.weakOffsetX * pScale;
    const wy = boss.y + boss.weakOffsetY * pScale;
    const wRad = boss.weakspotRadius * pScale * weakScale * (boss.weakspotBonusMult || 1.0) * bInsightWeak;
    const bossDmgOpts = {
      isBoss: true,
      heroBuffDmgBonus,
      extraArmorPen,
      isArmorPierce,
      isMeteorPierce,
      elementalType,
      perfectReload,
      skillDmgMult,
      actId,
      isTelegraphing: boss.phase === 'telegraph',
      towerIronShell
    };

    const segWeak = pointToSegmentDistSq(wx, wy, px, py, ix, iy);
    if (segWeak.distSq <= wRad * wRad) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, boss.armor, impactPoint.chargeRatio, true, bossDmgOpts) * bInsightDmg));
      return {
        hitType: 'boss',
        isCrit: true,
        chargeRatio: impactPoint.chargeRatio || 0,
        damage: dmg,
        x: wx,
        y: wy,
        target: boss
      };
    }

    // 黑熊王扑脸预警期间额外开放头部第二要害红圈
    if (boss.secondWeakActive) {
      const swx = boss.x + boss.secondWeakX * pScale;
      const swy = boss.y + boss.secondWeakY * pScale;
      const segSec = pointToSegmentDistSq(swx, swy, px, py, ix, iy);
      if (segSec.distSq <= wRad * wRad) {
        const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, boss.armor, impactPoint.chargeRatio, true, bossDmgOpts) * bInsightDmg));
        return {
          hitType: 'boss',
          isCrit: true,
          chargeRatio: impactPoint.chargeRatio || 0,
          damage: dmg,
          x: swx,
          y: swy,
          target: boss
        };
      }
    }

    const calibBoss = AssetLoader.computeCalibratedHitboxes(boss.artKey || boss.id, boss.bodyRadius, boss.weakspotRadius, pScale, true);
    const bRad = Math.max(boss.bodyRadius * pScale * 1.12, (calibBoss && calibBoss.bodyHitbox ? calibBoss.bodyHitbox.radiusX * 0.98 : 0));
    const segBody = pointToSegmentDistSq(boss.x, boss.y, px, py, ix, iy);
    let bodyHit = segBody.distSq <= bRad * bRad;
    let bodyHitX = segBody.hitX;
    let bodyHitY = segBody.hitY;
    if (!bodyHit && calibBoss && calibBoss.bodyHitbox && calibBoss.bodyHitbox.radiusX > 1 && calibBoss.bodyHitbox.radiusY > 1) {
      const rx = calibBoss.bodyHitbox.radiusX;
      const ry = calibBoss.bodyHitbox.radiusY;
      const segNorm = pointToSegmentDistSq(0, 0, (px - boss.x) / rx, (py - boss.y) / ry, (ix - boss.x) / rx, (iy - boss.y) / ry);
      if (segNorm.distSq <= 1.0) {
        bodyHit = true;
        bodyHitX = boss.x + segNorm.hitX * rx;
        bodyHitY = boss.y + segNorm.hitY * ry;
      }
    }
    if (bodyHit) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, boss.armor, impactPoint.chargeRatio, false, bossDmgOpts) * bInsightDmg));
      return {
        hitType: 'boss',
        isCrit: false,
        chargeRatio: impactPoint.chargeRatio || 0,
        damage: dmg,
        x: bodyHitX,
        y: bodyHitY,
        target: boss
      };
    }
  }

  // 3. 检测场上山海猎物与精怪（按从近到远 depthZ 优先命中前景目标，判定框外扩确保爽快手感）
  const monsters = state.monsters || [];
  let bestHit = null;
  for (let i = 0; i < monsters.length; i += 1) {
    const m = monsters[i];
    if (!m.alive) continue;
    const monDmgOpts = {
      isBoss: false,
      heroBuffDmgBonus,
      extraArmorPen,
      isArmorPierce,
      isMeteorPierce,
      elementalType,
      perfectReload,
      skillDmgMult,
      actId,
      elementAffinity: m.elementAffinity || '',
      isPoisonBug: Boolean(m.isPoisonBug),
      isTelegraphing: m.attackPhase === 'telegraph',
      targetPhysResistPct: m.armorHp > 0 ? (m.physResistPct || 0) : 0,
      hasStoneSkin: Boolean(m.hasStoneSkin),
      towerIronShell
    };
    const mInsight = Boolean(bestiaryMap[m.id]);
    const mInsightWeak = mInsight ? 1.10 : 1.0;
    const mInsightDmg = mInsight ? 1.08 : 1.0;
    const mScale = m.perspectiveScale || 0.8;
    const calibM = AssetLoader.computeCalibratedHitboxes(m.artKey || m.id, m.bodyRadius, m.weakspotRadius, mScale, false);
    const dirSign = m.dir < 0 ? -1 : 1;
    const hasCalibWeak = Boolean(calibM && calibM.weakspotRect);
    const footY = hasCalibWeak ? (m.y + calibM.drawH * (calibM.anchorY - 0.5)) : m.y;
    const wx = hasCalibWeak ? (m.x + calibM.weakspotRect.offsetX * dirSign) : (m.x + m.weakOffsetX * mScale * dirSign);
    const wy = hasCalibWeak ? (footY + calibM.weakspotRect.offsetY) : (m.y + m.weakOffsetY * mScale);
    const breakBoost = m.attackPhase === 'telegraph' ? 1.38 : 1.0;
    const wRad = Math.max(
      ((m.weakspotRadius * mScale * weakScale * mInsightWeak * 1.15) + 4) * breakBoost,
      (calibM && calibM.weakspotRect ? calibM.weakspotRect.radius * weakScale * mInsightWeak * breakBoost : 0)
    );
    const bRad = Math.max((m.bodyRadius * mScale * 1.16) + 4, (calibM && calibM.bodyHitbox ? calibM.bodyHitbox.radiusX * 1.06 : 0));
    const mDepthZ = typeof m.depthZ === 'number' ? m.depthZ : (m.depth || 0.5);

    const segWeak = pointToSegmentDistSq(wx, wy, px, py, ix, iy);
    if (segWeak.distSq <= wRad * wRad) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, m.armor, impactPoint.chargeRatio, true, monDmgOpts) * mInsightDmg));
      const bestZ = bestHit ? (typeof bestHit.target.depthZ === 'number' ? bestHit.target.depthZ : 0.5) : -1;
      if (!bestHit || mDepthZ > bestZ) {
        bestHit = {
          hitType: 'monster',
          isCrit: true,
          chargeRatio: impactPoint.chargeRatio || 0,
          damage: dmg,
          x: wx,
          y: wy,
          target: m
        };
      }
      continue;
    }

    const segBody = pointToSegmentDistSq(m.x, m.y, px, py, ix, iy);
    if (segBody.distSq <= bRad * bRad) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, m.armor, impactPoint.chargeRatio, false, monDmgOpts) * mInsightDmg));
      const bestZ = bestHit ? (typeof bestHit.target.depthZ === 'number' ? bestHit.target.depthZ : 0.5) : -1;
      if (!bestHit || (!bestHit.isCrit && mDepthZ > bestZ)) {
        bestHit = {
          hitType: 'monster',
          isCrit: false,
          chargeRatio: impactPoint.chargeRatio || 0,
          damage: dmg,
          x: segBody.hitX,
          y: segBody.hitY,
          target: m
        };
      }
    }
  }

  if (bestHit) {
    return bestHit;
  }

  return {
    hitType: 'miss',
    x: ix,
    y: iy
  };
}

module.exports = {
  pointToSegmentDistSq,
  computeDeflection,
  computeElementalCounter,
  createAimState,
  updateAimState,
  sampleTrajectoryPoints,
  spawnArrowShot,
  stepArrows,
  computeHitDamage,
  resolveArrowImpact
};
