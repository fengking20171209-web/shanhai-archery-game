const DataRegistry = require('./DataRegistry');

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function createAimState(canvasWidth, canvasHeight) {
  return {
    isAiming: false,
    touchId: null,
    rawTouchX: canvasWidth * 0.5,
    rawTouchY: canvasHeight * 0.62,
    crosshairX: canvasWidth * 0.5,
    crosshairY: canvasHeight * 0.5,
    drawElapsed: 0,
    chargeRatio: 0,
    swayClock: 0,
    focusHeld: false
  };
}

/**
 * 更新拉弓蓄力、手指上方 56px 防遮挡偏移、以及 8 字呼吸微摆（凝神屏息时锁稳归零）
 */
function updateAimState(aim, dtReal, canvasWidth, canvasHeight, playerStats, safeTop) {
  const rules = DataRegistry.getScenes().rules;
  const fullDrawSec = rules.fullDrawSec || 0.34;
  const fingerOffset = rules.crosshairFingerOffsetY || 56;

  aim.swayClock += dtReal;

  if (!aim.isAiming) {
    aim.drawElapsed = 0;
    aim.chargeRatio = 0;
    return;
  }

  aim.drawElapsed += dtReal;
  aim.chargeRatio = clamp(aim.drawElapsed / fullDrawSec, 0, 1);

  let swayX = 0;
  let swayY = 0;
  if (!aim.focusHeld) {
    const swayMult = playerStats.swayMult !== undefined ? playerStats.swayMult : 1.0;
    // 过久拉满弓弦微颤略增，鼓励找准时机松弦或开启凝神屏息
    const fatigue = aim.drawElapsed > 2.2 ? 1.35 : 1.0;
    const ampX = 9.5 * swayMult * fatigue;
    const ampY = 6.2 * swayMult * fatigue;
    swayX = Math.sin(aim.swayClock * 2.35) * ampX;
    swayY = Math.sin(aim.swayClock * 4.70) * ampY;
  }

  const minY = (safeTop || 56) + 38;
  const maxY = canvasHeight - 135;
  aim.crosshairX = clamp(aim.rawTouchX + swayX, 24, canvasWidth - 24);
  aim.crosshairY = clamp(aim.rawTouchY - fingerOffset + swayY, minY, maxY);
}

/**
 * 松手发射 3D 透视飞箭：
 * - 快速轻点（< 0.14s）直接按 0.65 基础平射张力利落出箭
 * - 0.34s 满蓄力获得最高箭速、最小重力下坠
 * - 远景目标飞行时间更长，受重力下坠与实时横风偏移影响更大
 */
function spawnArrowShot(arrowPool, aim, canvasWidth, canvasHeight, windForce, playerStats) {
  const arrow = arrowPool.acquire();
  const effectiveCharge = aim.drawElapsed < 0.14 ? Math.max(0.65, aim.chargeRatio) : Math.max(0.45, aim.chargeRatio);

  const bowOriginX = canvasWidth * 0.5;
  const bowOriginY = canvasHeight - 66;

  // 根据准心纵向位置推算猎场景深（越靠屏幕上方越远，depth 0.25 ~ 1.0）
  const horizonTop = canvasHeight * 0.20;
  const nearBottom = canvasHeight * 0.78;
  const normDepth = clamp(1 - (aim.crosshairY - horizonTop) / Math.max(1, nearBottom - horizonTop), 0.22, 1.0);

  const speedFactor = 0.72 + 0.46 * effectiveCharge;
  const flightDuration = clamp((0.17 + normDepth * 0.27) / speedFactor, 0.15, 0.48);

  // 重力下坠与横风水平偏移提前量（陆轻舟羁绊绝学可大幅降低实时横风偏折）
  const windResist = Math.max(0.25, 1 - Math.min(0.65, Number(playerStats && playerStats.windDriftReduction) || 0));
  const gravityDrop = (1.18 - 0.62 * effectiveCharge) * normDepth * 26;
  const windDrift = (Number(windForce) || 0) * normDepth * 44 * (1.1 - 0.25 * effectiveCharge) * windResist;

  arrow.startX = bowOriginX;
  arrow.startY = bowOriginY;
  arrow.targetX = aim.crosshairX + windDrift;
  arrow.targetY = aim.crosshairY + gravityDrop;
  arrow.curX = bowOriginX;
  arrow.curY = bowOriginY;
  arrow.prevX = bowOriginX;
  arrow.prevY = bowOriginY;
  arrow.elapsed = 0;
  arrow.duration = flightDuration;
  arrow.chargeRatio = effectiveCharge;
  arrow.arcHeight = (30 + normDepth * 48) * (1.12 - 0.3 * effectiveCharge);
  arrow.gravityDrop = gravityDrop;
  arrow.windDrift = windDrift;
  arrow.scale = 1.0;
  arrow.angle = -Math.PI / 2;
  arrow.resolved = false;
  return arrow;
}

/**
 * 推进飞箭 3D 透视抛物轨迹（若场上吞天饕餮开启二阶段噬灵旋涡，飞箭将受旋涡吸扯偏折）
 */
function stepArrows(arrowPool, dtWorld, landedOutList, activeBoss) {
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
        a.targetX += (dxV / distV) * pullStep;
        a.targetY += (dyV / distV) * pullStep * 0.65;
      }
    }

    a.prevX = a.curX;
    a.prevY = a.curY;
    a.elapsed += dtWorld;
    const t = clamp(a.elapsed / a.duration, 0, 1);

    const linX = a.startX + (a.targetX - a.startX) * t;
    const linY = a.startY + (a.targetY - a.startY) * t;
    const parabolaLift = 4 * a.arcHeight * t * (1 - t);

    a.curX = linX;
    a.curY = linY - parabolaLift;
    a.scale = 1.0 - 0.66 * t;

    const dx = a.curX - a.prevX;
    const dy = a.curY - a.prevY;
    if (Math.abs(dx) + Math.abs(dy) > 0.01) {
      a.angle = Math.atan2(dy, dx);
    }

    if (t >= 1 && !a.resolved) {
      a.resolved = true;
      landedOutList.push({
        x: a.targetX,
        y: a.targetY,
        chargeRatio: a.chargeRatio
      });
      arrowPool.releaseAt(i);
    }
  }
}

/**
 * 暗黑式护甲减伤与解剖要害 2.2x 暴击计算
 * 公式：Math.max(1, weaponTotalAtk - Math.max(0, targetArmor - armorPen))
 */
function computeHitDamage(playerStats, targetArmor, chargeRatio, isCrit) {
  const rules = DataRegistry.getScenes().rules;
  const chargeScale = 0.78 + 0.28 * clamp(chargeRatio, 0.4, 1.0);
  const scaledAtk = Math.round(playerStats.atk * chargeScale);
  const effectiveArmor = Math.max(0, (Number(targetArmor) || 0) - (Number(playerStats.armorPen) || 0));
  const rawAfterArmor = Math.max(1, scaledAtk - effectiveArmor);

  if (isCrit) {
    const critMult = (rules.critMultiplier || 2.2) + (Number(playerStats.critBonus) || 0);
    return Math.max(2, Math.round(rawAfterArmor * critMult));
  }
  return rawAfterArmor;
}

/**
 * 检验单支落地飞箭与空中飞石、镇关王、场上精怪的碰撞判定
 */
function resolveArrowImpact(impactPoint, state, playerStats) {
  const ix = impactPoint.x;
  const iy = impactPoint.y;
  const weakScale = 1 + (Number(playerStats.weakspotScale) || 0);

  // 1. 优先检测赤焰巨野人投掷的空中飞石拦截
  if (state.boss && state.boss.active && state.boss.boulder && state.boss.boulder.active) {
    const b = state.boss.boulder;
    const bRadius = b.radius * b.scale + 12;
    const distSq = (ix - b.x) * (ix - b.x) + (iy - b.y) * (iy - b.y);
    if (distSq <= bRadius * bRadius) {
      return {
        hitType: 'boulder_shatter',
        x: b.x,
        y: b.y
      };
    }
  }

  // 2. 检测镇关王要害红圈与躯干（巨野人侧滚翻短暂闪避帧除外）
  const bestiaryMap = (playerStats && playerStats.bestiaryUnlockedMap) || {};
  if (state.boss && state.boss.active && state.boss.invulnTimer <= 0) {
    const boss = state.boss;
    const bossInsight = Boolean(bestiaryMap[boss.id]);
    const bInsightWeak = bossInsight ? 1.10 : 1.0;
    const bInsightDmg = bossInsight ? 1.08 : 1.0;
    const pScale = boss.perspectiveScale || 1.0;
    const wx = boss.x + boss.weakOffsetX * pScale;
    const wy = boss.y + boss.weakOffsetY * pScale;
    const wRad = boss.weakspotRadius * pScale * weakScale * (boss.weakspotBonusMult || 1.0) * bInsightWeak;

    const dWeakSq = (ix - wx) * (ix - wx) + (iy - wy) * (iy - wy);
    if (dWeakSq <= wRad * wRad) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, boss.armor, impactPoint.chargeRatio, true) * bInsightDmg));
      return {
        hitType: 'boss',
        isCrit: true,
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
      const dSecSq = (ix - swx) * (ix - swx) + (iy - swy) * (iy - swy);
      if (dSecSq <= wRad * wRad) {
        const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, boss.armor, impactPoint.chargeRatio, true) * bInsightDmg));
        return {
          hitType: 'boss',
          isCrit: true,
          damage: dmg,
          x: swx,
          y: swy,
          target: boss
        };
      }
    }

    const bRad = boss.bodyRadius * pScale;
    const dBodySq = (ix - boss.x) * (ix - boss.x) + (iy - boss.y) * (iy - boss.y);
    if (dBodySq <= bRad * bRad) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, boss.armor, impactPoint.chargeRatio, false) * bInsightDmg));
      return {
        hitType: 'boss',
        isCrit: false,
        damage: dmg,
        x: ix,
        y: iy,
        target: boss
      };
    }
  }

  // 3. 检测场上山海猎物与精怪（按从近到远排序优先命中前景目标）
  const monsters = state.monsters || [];
  let bestHit = null;
  for (let i = 0; i < monsters.length; i += 1) {
    const m = monsters[i];
    if (!m.alive) continue;
    const mInsight = Boolean(bestiaryMap[m.id]);
    const mInsightWeak = mInsight ? 1.10 : 1.0;
    const mInsightDmg = mInsight ? 1.08 : 1.0;
    const mScale = m.perspectiveScale || 0.8;
    const wx = m.x + m.weakOffsetX * mScale * m.dir;
    const wy = m.y + m.weakOffsetY * mScale;
    const wRad = (m.weakspotRadius * mScale * weakScale * mInsightWeak) + 3;
    const bRad = (m.bodyRadius * mScale) + 4;

    const dWeakSq = (ix - wx) * (ix - wx) + (iy - wy) * (iy - wy);
    if (dWeakSq <= wRad * wRad) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, m.armor, impactPoint.chargeRatio, true) * mInsightDmg));
      if (!bestHit || m.depth < bestHit.target.depth) {
        bestHit = {
          hitType: 'monster',
          isCrit: true,
          damage: dmg,
          x: wx,
          y: wy,
          target: m
        };
      }
      continue;
    }

    const dBodySq = (ix - m.x) * (ix - m.x) + (iy - m.y) * (iy - m.y);
    if (dBodySq <= bRad * bRad) {
      const dmg = Math.max(1, Math.round(computeHitDamage(playerStats, m.armor, impactPoint.chargeRatio, false) * mInsightDmg));
      if (!bestHit || (!bestHit.isCrit && m.depth < bestHit.target.depth)) {
        bestHit = {
          hitType: 'monster',
          isCrit: false,
          damage: dmg,
          x: ix,
          y: iy,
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
  createAimState,
  updateAimState,
  spawnArrowShot,
  stepArrows,
  computeHitDamage,
  resolveArrowImpact
};
