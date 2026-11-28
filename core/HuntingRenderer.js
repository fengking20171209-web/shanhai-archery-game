const LootEngine = require('./LootEngine');
const PlatformAdapter = require('./PlatformAdapter');
const AssetManifest = require('./AssetManifest');
const AssetLoader = require('./AssetLoader');
const Ballistics = require('./Ballistics');
const DiabloVfx = require('./DiabloWeChatVfxKernel');

const _trajectoryScratch = [];
const _parallaxCompositeCache = {
  canvas: null,
  ctx: null,
  w: 0,
  h: 0,
  themeId: '',
  bucketShift: 9999,
  layersReadyMask: 0,
  failedSizeKey: ''
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function computeLivingTransform(entity, nowSec) {
  const t = typeof nowSec === 'number' ? nowSec : ((entity && entity.animPhase) || 0);
  const omega = (entity && entity.breathOmega) || 2.8;
  const phase = (entity && entity.breathPhase) || 0;
  let scaleX = 1.0;
  let scaleY = 1.0 + 0.024 * Math.sin(t * omega + phase);

  if (entity && entity.hitSquashTimer > 0) {
    const dur = entity.hitSquashDuration || 0.16;
    const ratio = clamp(entity.hitSquashTimer / Math.max(0.01, dur), 0, 1);
    const squash = Math.sin(ratio * Math.PI * 0.5);
    scaleX *= 1.0 + 0.12 * squash;
    scaleY *= 1.0 - 0.12 * squash;
  }
  return { scaleX, scaleY };
}

function drawSafeRoundRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
  const rad = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
  ctx.beginPath();
  if (rad > 0 && typeof ctx.quadraticCurveTo === 'function') {
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  } else {
    ctx.rect(x, y, w, h);
  }
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth || 1;
    ctx.stroke();
  }
}

function renderSceneBackground(ctx, actCfg, envState, w, h, canvasNode, aimState, ambientPool) {
  const pal = (actCfg && actCfg.palette) || {
    skyTop: '#0d1b1e',
    skyBottom: '#213c38',
    farRidge: '#162c29',
    midForest: '#122421',
    nearGround: '#0b1715',
    fogColor: 'rgba(198, 226, 210, 0.12)',
    sunBeamColor: 'rgba(255, 221, 148, 0.10)',
    accent: '#8bd4a6'
  };
  const t = (envState && envState.clock) || 0;
  const themeId = (actCfg && actCfg.parallaxTheme) || (actCfg && actCfg.id) || 'forest_mist';

  let normX = 0;
  if (aimState && aimState.isAiming && w > 0) {
    normX = clamp((aimState.crosshairX - w * 0.5) / (w * 0.5), -1, 1);
  } else if (envState && typeof envState.parallaxNormX === 'number') {
    normX = clamp(envState.parallaxNormX, -1, 1);
  } else {
    normX = Math.sin(t * 0.25) * 0.10;
  }
  const maxParallaxShift = 20;
  const farShiftX = -normX * maxParallaxShift * 0.45;
  const edgeAlpha = 0.15;

  const layers = AssetLoader.resolveParallaxLayers(canvasNode, themeId);
  if (layers && layers.far) {
    const shiftBucket = Math.round(normX * 20);
    const readyMask = layers.far ? 1 : 0;
    const cw = Math.max(64, Math.round(w));
    const ch = Math.max(64, Math.round(h));
    let comp = _parallaxCompositeCache;
    const sizeKey = `${cw}x${ch}`;
    if ((!comp.canvas || comp.w !== cw || comp.h !== ch) && comp.failedSizeKey !== sizeKey) {
      const oc = PlatformAdapter.createOffscreenCanvas(cw, ch);
      const octx = oc && typeof oc.getContext === 'function' ? oc.getContext('2d') : null;
      if (oc && octx) {
        comp.canvas = oc;
        comp.ctx = octx;
        comp.w = cw;
        comp.h = ch;
        comp.themeId = '';
        comp.bucketShift = 9999;
        comp.failedSizeKey = '';
      } else {
        comp.canvas = null;
        comp.ctx = null;
        comp.w = cw;
        comp.h = ch;
        comp.failedSizeKey = sizeKey;
      }
    }

    if (comp.canvas && comp.ctx) {
      if (comp.themeId !== themeId || comp.bucketShift !== shiftBucket || comp.layersReadyMask !== readyMask) {
        const octx = comp.ctx;
        octx.clearRect(0, 0, cw, ch);
        const padFar = 16;
        octx.drawImage(layers.far, -padFar + farShiftX, 0, cw + padFar * 2, ch);
        const vig = AssetLoader.getVignetteOverlay(cw, ch, edgeAlpha);
        if (vig) {
          octx.drawImage(vig, 0, 0, cw, ch);
        }
        comp.themeId = themeId;
        comp.bucketShift = shiftBucket;
        comp.layersReadyMask = readyMask;
      }
      ctx.drawImage(comp.canvas, 0, 0, w, h);
    } else {
      const padFar = 16;
      ctx.drawImage(layers.far, -padFar + farShiftX, 0, w + padFar * 2, h);
      const vig = AssetLoader.getVignetteOverlay(w, h, edgeAlpha);
      if (vig) {
        ctx.drawImage(vig, 0, 0, w, h);
      }
    }
  } else {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(0.58, pal.skyBottom);
    skyGrad.addColorStop(1, pal.nearGround);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);
  }

  if (typeof ctx.createLinearGradient === 'function') {
    ctx.save();
    const mistRgb = (themeId === 'snow_peak' || themeId === 'act2')
      ? '210, 234, 255'
      : ((themeId === 'tower_throne' || themeId === 'tower')
        ? '226, 184, 118'
        : ((themeId === 'shennong_gorge' || themeId === 'act3')
          ? '184, 162, 224'
          : '192, 228, 210'));
    const topMist = ctx.createLinearGradient(0, 0, 0, h * 0.14);
    topMist.addColorStop(0, `rgba(${mistRgb}, 0.12)`);
    topMist.addColorStop(1, `rgba(${mistRgb}, 0)`);
    ctx.fillStyle = topMist;
    ctx.fillRect(0, 0, w, h * 0.14);

    const botMist = ctx.createLinearGradient(0, h * 0.86, 0, h);
    botMist.addColorStop(0, 'rgba(8, 12, 16, 0)');
    botMist.addColorStop(1, 'rgba(8, 12, 16, 0.16)');
    ctx.fillStyle = botMist;
    ctx.fillRect(0, h * 0.86, w, h * 0.14);
    ctx.restore();
  }

  const activeAmb = ambientPool && typeof ambientPool.getActiveList === 'function'
    ? ambientPool.getActiveList()
    : (envState && envState.weatherDots ? envState.weatherDots : []);
  if (activeAmb && activeAmb.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const limit = Math.min(24, activeAmb.length);
    for (let i = 0; i < limit; i += 1) {
      const p = activeAmb[i];
      const pulse = 0.55 + 0.45 * Math.sin(t * 3.4 + (p.phase || i * 0.9));
      const a = clamp((p.alpha || 0.25) * 0.26 * pulse, 0.05, 0.18);
      if (themeId === 'snow_peak' || themeId === 'act2') {
        ctx.strokeStyle = `rgba(215, 240, 255, ${a.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, (p.size || 2.0) * 0.6);
        const windDx = ((envState && envState.windForce) || 0.4) * 6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + windDx, p.y + 5);
        ctx.stroke();
      } else if (themeId === 'tower_throne' || themeId === 'tower' || themeId === 'shennong_gorge' || themeId === 'act3') {
        const r = Math.max(1.3, p.size || 2.2);
        ctx.fillStyle = i % 3 === 0
          ? `rgba(255, 206, 112, ${a.toFixed(3)})`
          : `rgba(255, 118, 78, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const r = Math.max(1.4, p.size || 2.2);
        ctx.fillStyle = `rgba(186, 255, 178, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  if (!(layers && layers.far && _parallaxCompositeCache.canvas)) {
    const vignette = AssetLoader.getVignetteOverlay(w, h, edgeAlpha);
    if (vignette) {
      ctx.drawImage(vignette, 0, 0, w, h);
    } else if (typeof ctx.createRadialGradient === 'function') {
      ctx.save();
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.38, w * 0.5, h * 0.48, Math.hypot(w * 0.56, h * 0.58));
      grad.addColorStop(0, 'rgba(6, 7, 10, 0)');
      grad.addColorStop(1, `rgba(4, 5, 8, ${edgeAlpha.toFixed(2)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

function renderWindVane(ctx, windForce, w, topY) {
  const cx = w * 0.5;
  const cy = topY || 56;
  const absWind = Math.abs(windForce || 0);
  const label = absWind < 0.14
    ? '静风'
    : `${windForce > 0 ? '东向横风' : '西向横风'} ${absWind.toFixed(1)}级`;

  ctx.save();
  ctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
  ctx.strokeStyle = 'rgba(230, 190, 116, 0.52)';
  ctx.lineWidth = 1.1;
  ctx.fillRect(cx - 72, cy - 12, 144, 24);
  if (typeof ctx.strokeRect === 'function') {
    ctx.strokeRect(cx - 72, cy - 12, 144, 24);
  }

  ctx.fillStyle = '#f2dec0';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy);

  if (absWind >= 0.14) {
    const dir = windForce > 0 ? 1 : -1;
    const ax = cx + dir * 56;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ax - dir * 10, cy);
    ctx.lineTo(ax, cy);
    ctx.lineTo(ax - dir * 4, cy - 3.5);
    ctx.moveTo(ax, cy);
    ctx.lineTo(ax - dir * 4, cy + 3.5);
    ctx.stroke();
  }
  ctx.restore();
}

function resolveWeakScale(weakScaleOrStats) {
  if (typeof weakScaleOrStats === 'number' && Number.isFinite(weakScaleOrStats)) {
    return weakScaleOrStats;
  }
  if (weakScaleOrStats && typeof weakScaleOrStats === 'object') {
    return 1 + (Number(weakScaleOrStats.weakspotScale) || 0);
  }
  return 1;
}

function renderMonsterEntity(ctx, m, weakScaleOrStats, canvasNode, nowSec) {
  if (!m || !m.alive) return;
  const weakScale = resolveWeakScale(weakScaleOrStats);
  const sc = m.perspectiveScale || 1;
  const artKey = m.artKey || m.id;
  const sprite = AssetLoader.resolveSprite(canvasNode, artKey);
  const calib = AssetLoader.computeCalibratedHitboxes(artKey, m.bodyRadius, m.weakspotRadius, sc, false);
  const tr = computeLivingTransform(m, nowSec);
  const footY = m.y + calib.drawH * (calib.anchorY - 0.5);

  ctx.save();
  ctx.translate(m.x, footY);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, calib.drawW * 0.36, 6 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  if (m.isElite || m.isTreasure) {
    ctx.strokeStyle = m.isTreasure ? 'rgba(255, 168, 72, 0.85)' : 'rgba(218, 174, 82, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, calib.drawW * 0.44, 9 * sc, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (m.attackPhase === 'charge') {
    const glowColor = m.projectileType === 'frost_orb'
      ? 'rgba(112, 214, 255, 0.78)'
      : (m.projectileType === 'poison_sac' ? 'rgba(82, 224, 136, 0.78)' : 'rgba(255, 176, 72, 0.80)');
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -calib.drawH * 0.45, calib.drawW * 0.46, calib.drawH * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const vsx = Number(m.visualScaleX) || 1.0;
  const vsy = Number(m.visualScaleY) || 1.0;
  const meleeScale = Number(m.meleeRenderScale) > 0 ? Number(m.meleeRenderScale) : 1.0;
  ctx.scale((m.dir < 0 ? -1 : 1) * tr.scaleX * vsx * meleeScale, tr.scaleY * vsy * meleeScale);

  const drawX = -calib.drawW * calib.anchorX;
  const drawY = -calib.drawH * calib.anchorY;
  if (sprite) {
    ctx.drawImage(sprite, drawX, drawY, calib.drawW, calib.drawH);
    if (Number(m.meleeRedFlashAlpha) > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 52, 42, ${clamp(Number(m.meleeRedFlashAlpha), 0, 0.55).toFixed(3)})`;
      ctx.strokeStyle = 'rgba(255, 102, 72, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, -calib.drawH * 0.46, calib.drawW * 0.46, calib.drawH * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (m.freezeTimer > 0) {
      const fzC = AssetLoader.getStatusVariantCanvas(artKey, 'frozen');
      if (fzC) {
        ctx.save();
        ctx.globalAlpha = 0.78;
        ctx.drawImage(fzC, drawX, drawY, calib.drawW, calib.drawH);
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = 'rgba(128, 224, 255, 0.24)';
      ctx.strokeStyle = '#9be8ff';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, -calib.drawH * 0.46, calib.drawW * 0.44, calib.drawH * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (m.poisonTimer > 0) {
      const psC = AssetLoader.getStatusVariantCanvas(artKey, 'poison');
      if (psC) {
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.drawImage(psC, drawX, drawY, calib.drawW, calib.drawH);
        ctx.restore();
      }
    }
    if (m.petrifyTimer > 0) {
      const ptC = AssetLoader.getStatusVariantCanvas(artKey, 'petrify');
      if (ptC) {
        ctx.save();
        ctx.globalAlpha = 0.86;
        ctx.drawImage(ptC, drawX, drawY, calib.drawW, calib.drawH);
        ctx.restore();
      }
    }
    if (m.hitFlashTimer > 0) {
      const whiteCanvas = AssetLoader.getWhiteFlashCanvas(artKey);
      ctx.save();
      ctx.globalAlpha = clamp((m.hitFlashTimer / 0.075) * 0.88, 0.25, 0.92);
      if (whiteCanvas) {
        ctx.drawImage(whiteCanvas, drawX, drawY, calib.drawW, calib.drawH);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(sprite, drawX, drawY, calib.drawW, calib.drawH);
      }
      ctx.restore();
    }
  } else {
    const r = m.bodyRadius * sc;
    ctx.fillStyle = m.color || '#8c6244';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.75, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    const meta = AssetManifest.getPortraitRenderMeta(artKey);
    AssetManifest.drawGuofengSealBadge(ctx, 0, -r * 0.75, Math.max(9, r * 0.42), meta.sealText, meta.sealColor);
  }
  ctx.restore();

  const wx = m.x + calib.weakspotRect.offsetX * (m.dir < 0 ? -1 : 1);
  const wy = footY + calib.weakspotRect.offsetY;
  const isTelegraph = m.attackPhase === 'telegraph';
  const wRad = calib.weakspotRect.radius * (weakScale || 1) * (isTelegraph ? 1.32 : 1.0);
  ctx.save();
  ctx.strokeStyle = isTelegraph ? '#ff3b30' : 'rgba(255, 86, 72, 0.88)';
  ctx.fillStyle = isTelegraph ? 'rgba(255, 48, 40, 0.34)' : 'rgba(255, 64, 52, 0.20)';
  ctx.lineWidth = isTelegraph ? 2.6 : 1.5;
  ctx.beginPath();
  ctx.arc(wx, wy, wRad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isTelegraph) {
    const dur = Math.max(0.2, Number(m.telegraphDuration) || 2.0);
    const remainRatio = clamp((Number(m.attackTimer) || 0) / dur, 0, 1);
    const shrinkR = wRad * (1.05 + remainRatio * 1.45);
    ctx.strokeStyle = '#ff4d42';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(wx, wy, shrinkR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(wx - wRad * 0.75, wy); ctx.lineTo(wx + wRad * 0.75, wy);
    ctx.moveTo(wx, wy - wRad * 0.75); ctx.lineTo(wx, wy + wRad * 0.75);
    ctx.stroke();

    const warnTag = (m.meleeWarningText && m.meleeWarningText !== '破招！')
      ? `${m.meleeWarningText}破招`
      : '破招！';
    const warnW = warnTag.length > 3 ? 64 : 48;
    drawSafeRoundRect(ctx, wx - warnW * 0.5, wy - wRad - 22, warnW, 16, 8, 'rgba(176, 26, 20, 0.94)', '#ffd84d', 1.2);
    ctx.fillStyle = '#fff5d0';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(warnTag, wx, wy - wRad - 14);
  }

  const showBars = m.hp < m.maxHp || m.isElite || m.isTreasure || m.armorMaxHp > 0 || m.combatTier === 'heavy';
  if (showBars) {
    const bw = Math.max(m.combatTier === 'heavy' ? 56 : 38, calib.drawW * 0.62);
    const bx = m.x - bw * 0.5;
    let by = footY - calib.drawH - 12;
    if (m.armorMaxHp > 0 && m.armorHp > 0) {
      ctx.fillStyle = 'rgba(10, 12, 16, 0.82)';
      ctx.fillRect(bx, by - 6, bw, 4);
      ctx.fillStyle = '#ffd84d';
      ctx.fillRect(bx, by - 6, bw * clamp(m.armorHp / Math.max(1, m.armorMaxHp), 0, 1), 4);
    }
    ctx.fillStyle = 'rgba(10, 12, 16, 0.80)';
    ctx.fillRect(bx, by, bw, m.combatTier === 'heavy' ? 6 : 5);
    ctx.fillStyle = m.isElite ? '#ffb703' : '#ef5350';
    ctx.fillRect(bx, by, bw * clamp(m.hp / Math.max(1, m.maxHp), 0, 1), m.combatTier === 'heavy' ? 6 : 5);
  }
  ctx.restore();
}

function renderBossEntity(ctx, boss, weakScaleOrStats, canvasNode, nowSec) {
  if (!boss || !boss.active) return;
  const weakScale = resolveWeakScale(weakScaleOrStats);
  const sc = boss.perspectiveScale || 1;
  const artKey = boss.artKey || boss.id;
  const sprite = AssetLoader.resolveSprite(canvasNode, artKey);
  const calib = AssetLoader.computeCalibratedHitboxes(artKey, boss.bodyRadius, boss.weakspotRadius, sc, true);
  const tr = computeLivingTransform(boss, nowSec);
  const isClone = Boolean(boss.isClone);
  const footY = boss.y + calib.drawH * (calib.anchorY - 0.5);

  ctx.save();
  ctx.translate(boss.x, footY);
  if (boss.rollAnimTimer > 0) {
    ctx.rotate(boss.rollAnimTimer * 14);
  }
  if (isClone) {
    ctx.globalAlpha = 0.88;
  }

  ctx.fillStyle = isClone ? 'rgba(112, 62, 198, 0.44)' : 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 4, calib.drawW * 0.42, 11 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isClone) {
    ctx.save();
    ctx.strokeStyle = '#9B6BFF';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.ellipse(0, -calib.drawH * 0.46, calib.drawW * 0.48, calib.drawH * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(155, 107, 255, 0.48)';
    ctx.lineWidth = 7.0;
    ctx.beginPath();
    ctx.ellipse(0, -calib.drawH * 0.46, calib.drawW * 0.52, calib.drawH * 0.51, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (boss.shieldHp > 0) {
    const shRatio = clamp(boss.shieldHp / Math.max(1, boss.shieldMaxHp || 180), 0, 1);
    ctx.save();
    ctx.strokeStyle = '#ff7b29';
    ctx.fillStyle = 'rgba(255, 112, 36, 0.16)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, -calib.drawH * 0.46, calib.drawW * 0.54, calib.drawH * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -calib.drawH * 0.46, Math.max(calib.drawW, calib.drawH) * 0.52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * shRatio);
    ctx.stroke();
    ctx.restore();
  }

  if (boss.backlashStaggerTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3.2;
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.ellipse(0, -calib.drawH * 0.46, calib.drawW * 0.54, calib.drawH * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.save();
  ctx.scale(tr.scaleX, tr.scaleY);
  const drawX = -calib.drawW * calib.anchorX;
  const drawY = -calib.drawH * calib.anchorY;
  if (sprite) {
    if (isClone) {
      ctx.shadowColor = '#9B6BFF';
      ctx.shadowBlur = 16;
    }
    ctx.drawImage(sprite, drawX, drawY, calib.drawW, calib.drawH);
    ctx.shadowBlur = 0;

    if (boss.frostSlowTimer > 0) {
      const bfz = AssetLoader.getStatusVariantCanvas(artKey, 'frozen');
      if (bfz) {
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.drawImage(bfz, drawX, drawY, calib.drawW, calib.drawH);
        ctx.restore();
      }
    }
    if (boss.poisonTimer > 0) {
      const bps = AssetLoader.getStatusVariantCanvas(artKey, 'poison');
      if (bps) {
        ctx.save();
        ctx.globalAlpha = 0.68;
        ctx.drawImage(bps, drawX, drawY, calib.drawW, calib.drawH);
        ctx.restore();
      }
    }
    if (boss.petrifyTimer > 0) {
      const bpt = AssetLoader.getStatusVariantCanvas(artKey, 'petrify');
      if (bpt) {
        ctx.save();
        ctx.globalAlpha = 0.84;
        ctx.drawImage(bpt, drawX, drawY, calib.drawW, calib.drawH);
        ctx.restore();
      }
    }

    if (boss.hitFlashTimer > 0) {
      const whiteCanvas = AssetLoader.getWhiteFlashCanvas(artKey);
      ctx.save();
      ctx.globalAlpha = clamp((boss.hitFlashTimer / 0.075) * 0.90, 0.28, 0.94);
      if (whiteCanvas) {
        ctx.drawImage(whiteCanvas, drawX, drawY, calib.drawW, calib.drawH);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(sprite, drawX, drawY, calib.drawW, calib.drawH);
      }
      ctx.restore();
    }
  } else {
    const r = boss.bodyRadius * sc;
    ctx.fillStyle = isClone ? '#4e2f8a' : (boss.color || '#3d241c');
    ctx.strokeStyle = isClone ? '#9B6BFF' : '#d49b38';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -r, r * 0.9, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const meta = AssetManifest.getPortraitRenderMeta(artKey);
    AssetManifest.drawGuofengSealBadge(ctx, 0, -r, 16, meta.sealText, meta.sealColor);
  }
  ctx.restore();

  if (boss.vortexActive) {
    const vx = (boss.vortexOffsetX || 36) * sc;
    const vy = -calib.drawH * 0.42 + (boss.vortexOffsetY || 12) * sc;
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(boss.vortexPhase || 0);
    for (let ring = 1; ring <= 3; ring += 1) {
      ctx.strokeStyle = ring === 1 ? 'rgba(126, 245, 221, 0.85)' : 'rgba(182, 132, 255, 0.62)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ring * 10 * sc, 0, Math.PI * 1.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();

  const wx = boss.x + (typeof boss.calibratedWeakOffsetX === 'number' ? boss.calibratedWeakOffsetX : (boss.weakOffsetX * sc));
  const wy = boss.y + (typeof boss.calibratedWeakOffsetY === 'number' ? boss.calibratedWeakOffsetY : (boss.weakOffsetY * sc));
  const wRad = boss.weakspotRadius * sc * (weakScale || 1) * (boss.weakspotBonusMult || (boss.backlashStaggerTimer > 0 ? 1.45 : 1.0));
  const isBreakPhase = boss.phase === 'telegraph' || boss.phase === 'staggered' || boss.backlashStaggerTimer > 0;

  ctx.save();
  ctx.strokeStyle = isClone ? '#c9a6ff' : (isBreakPhase ? '#ffd15c' : '#ff4747');
  ctx.fillStyle = isClone ? 'rgba(155, 107, 255, 0.28)' : (isBreakPhase ? 'rgba(255, 120, 48, 0.34)' : 'rgba(255, 56, 56, 0.22)');
  ctx.lineWidth = isBreakPhase ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.arc(wx, wy, wRad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (boss.phase === 'telegraph' && boss.phaseDuration > 0) {
    const remainRatio = clamp(boss.phaseTimer / boss.phaseDuration, 0, 1);
    const lockRingR = wRad * (1.08 + remainRatio * 1.35);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(wx, wy, lockRingR, 0, Math.PI * 2);
    ctx.stroke();

    for (let k = 0; k < 4; k += 1) {
      const ang = (Math.PI * 0.5) * k + Math.PI * 0.25;
      const x1 = wx + Math.cos(ang) * (lockRingR - 5);
      const y1 = wy + Math.sin(ang) * (lockRingR - 5);
      const x2 = wx + Math.cos(ang) * (lockRingR + 6);
      const y2 = wy + Math.sin(ang) * (lockRingR + 6);
      ctx.strokeStyle = '#ffe999';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  if (boss.secondWeakActive) {
    ctx.beginPath();
    ctx.arc(boss.x + boss.secondWeakX * sc, boss.y + boss.secondWeakY * sc, wRad * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const tagY = footY - calib.drawH - 22;
  if (isClone) {
    ctx.fillStyle = 'rgba(42, 18, 76, 0.92)';
    ctx.fillRect(boss.x - 84, tagY - 10, 168, 20);
    ctx.strokeStyle = '#9B6BFF';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(boss.x - 84, tagY - 10, 168, 20);
    ctx.fillStyle = '#e5d4ff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`太虚幻身 · 易伤两倍二 (${Math.ceil(boss.hp)}/${boss.maxHp})`, boss.x, tagY);
  } else if (boss.backlashStaggerTimer > 0) {
    ctx.fillStyle = 'rgba(64, 24, 10, 0.90)';
    ctx.fillRect(boss.x - 98, tagY - 10, 196, 20);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(boss.x - 98, tagY - 10, 196, 20);
    ctx.fillStyle = '#ffe680';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`幻身破碎·真身反噬僵直 ${boss.backlashStaggerTimer.toFixed(1)}秒`, boss.x, tagY);
  } else if (boss.warningLabel) {
    ctx.fillStyle = 'rgba(20, 10, 8, 0.86)';
    ctx.fillRect(boss.x - 96, tagY - 10, 192, 20);
    ctx.fillStyle = '#ffd470';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(boss.warningLabel, boss.x, tagY);
  }
  ctx.restore();

  if (boss.boulder && boss.boulder.active) {
    const b = boss.boulder;
    const rad = b.radius * b.scale;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.fillStyle = '#63534b';
    ctx.strokeStyle = '#ff7847';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let p = 0; p < 7; p += 1) {
      const ang = (Math.PI * 2 * p) / 7;
      const rr = rad * (p % 2 === 0 ? 1.05 : 0.82);
      if (p === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, rad + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe599';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('射碎飞石！', b.x, b.y - rad - 10);
    ctx.restore();
  }
}

function renderTowerBattleOverlays(ctx, st, canvasNode, nowSec) {
  if (!ctx || !st) return;

  if (st.towerOverseerActive) {
    const ox = st.width * 0.5;
    const oy = st.height * 0.24 + Math.sin(nowSec * 1.6) * 5;
    const sp = AssetLoader.resolveSprite(canvasNode, 'boss_taotie');
    ctx.save();
    ctx.globalAlpha = 0.42;
    if (sp) {
      ctx.drawImage(sp, ox - 56, oy - 56, 112, 112);
    }
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = 'rgba(26, 14, 34, 0.78)';
    ctx.fillRect(ox - 84, oy - 70, 168, 18);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('吞天饕餮·太虚真身 督战中', ox, oy - 61);
    ctx.restore();
  }

  if (st.chaosArrayNode && st.chaosArrayNode.active) {
    const node = st.chaosArrayNode;
    const pulse = 1 + 0.08 * Math.sin(nowSec * 6.5);
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.strokeStyle = '#ff6b9d';
    ctx.fillStyle = 'rgba(138, 28, 86, 0.36)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, node.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd6e7';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`混沌阵眼 ${Math.ceil(node.hp)}/${node.maxHp}`, 0, -node.radius - 8);
    ctx.restore();
  }

  if (st.iceNova && st.iceNova.active) {
    const ice = st.iceNova;
    ctx.save();
    ctx.strokeStyle = 'rgba(128, 224, 255, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(ice.x, ice.y, ice.waveRadius || 48, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(138, 232, 255, 0.45)';
    ctx.strokeStyle = '#e0f7ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ice.x, ice.y - ice.coreRadius);
    ctx.lineTo(ice.x + ice.coreRadius * 0.82, ice.y);
    ctx.lineTo(ice.x, ice.y + ice.coreRadius);
    ctx.lineTo(ice.x - ice.coreRadius * 0.82, ice.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e6fbff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`射爆冰晶核 ${Math.ceil(ice.hp)}/${ice.maxHp}`, ice.x, ice.y - ice.coreRadius - 8);
    ctx.restore();
  }

  const tentacles = st.tentacles || [];
  for (let i = 0; i < tentacles.length; i += 1) {
    const ten = tentacles[i];
    if (!ten || !ten.alive) continue;
    const sway = Math.sin(nowSec * 4.5 + i * 1.4) * 7;
    ctx.save();
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ten.x, ten.y + 34);
    ctx.quadraticCurveTo(ten.x + sway, ten.y + 4, ten.x - sway * 0.6, ten.y - 24);
    ctx.stroke();
    ctx.strokeStyle = '#d8b4fe';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(ten.x, ten.y - 8, ten.radius || 18, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f3e8ff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`幽冥触须 ${Math.ceil(ten.hp)}`, ten.x, ten.y - 30);
    ctx.restore();
  }

  const vfx = DiabloVfx.getShared();
  for (let i = 0, fs = st.enemyProjectiles || []; i < fs.length; i += 1) {
    const fb = fs[i]; if (!fb || !fb.active || fb.isStereo) continue;
    const sz = (fb.radius || 10) * 3.8, vr = fb.fromClone ? 1 : 0;
    vfx.spawnFlame(fb.x, fb.y, (Math.sin(nowSec * 9 + i) * 14), -34, sz, 0.20, vr);
    if (((nowSec * 24 + i) & 3) === 0) vfx.spawnSpark(fb.x, fb.y, (Math.cos(nowSec * 11 + i) * 28), -52, 8, 0.42, vr ? 2 : 0);
  }

  const quivers = st.quiverDrops || [];
  const safeBottomLimit = (typeof st.safeFloorY === 'number' && st.safeFloorY > 0) ? (st.safeFloorY - 46) : ((st.height || 844) - 96);
  const maxWidthLimit = Math.max(120, (st.width || 390) - 38);
  for (let i = 0; i < quivers.length; i += 1) {
    const q = quivers[i];
    if (!q || q.collected) continue;
    const isSpirit = q.kind === 'spirit';
    const iconKey = isSpirit ? 'icon_quiver_spirit' : 'icon_quiver_leather';
    const iconImg = AssetLoader.resolveSprite(canvasNode, iconKey);
    const bob = Math.sin(nowSec * 5.2 + i) * 4;
    const sz = 36;
    const drawQx = clamp(q.x, 38, maxWidthLimit);
    const drawQy = clamp(q.y + bob, 64, safeBottomLimit);
    ctx.save();
    ctx.translate(drawQx, drawQy);
    ctx.strokeStyle = isSpirit ? 'rgba(176, 132, 255, 0.92)' : 'rgba(240, 192, 108, 0.90)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + Math.sin(nowSec * 6 + i) * 2.5, 0, Math.PI * 2);
    ctx.stroke();

    if (iconImg) {
      ctx.drawImage(iconImg, -sz * 0.5, -sz * 0.5, sz, sz);
    } else {
      ctx.fillStyle = isSpirit ? '#6d44b8' : '#9c5a2c';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = isSpirit ? '#e9d8ff' : '#ffe4ad';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isSpirit ? '玄灵箭袋' : '兽皮箭袋', 0, -24);
    ctx.restore();
  }
}

function renderLegendarySkyBeams(ctx, activeBeams, nowSec, canvasWidth) {
  if (!ctx || !activeBeams || activeBeams.length === 0) return;
  const maxW = Number(canvasWidth) || 390;

  for (let i = 0; i < activeBeams.length; i += 1) {
    const beam = activeBeams[i];
    if (beam.collected && !beam.collecting) continue;

    const age = typeof beam.age === 'number' ? beam.age : Math.max(0.25, (nowSec || 0) - (beam.spawnTime || 0));
    const collectProg = beam.collecting ? Math.max(0, Math.min(1, Number(beam.collectAnim) || 0)) : 0;
    const widthScale = Math.max(0.02, 1 - collectProg);
    const fadeAlpha = Math.max(0, 1 - collectProg);
    if (fadeAlpha <= 0.01) continue;

    const x = beam.x;
    const y = beam.y;
    const riseProgress = Math.max(0.18, Math.min(1, age / 0.16));
    const beamTopY = Math.max(0, y * (1 - riseProgress));
    const beamHeight = Math.max(1, y - beamTopY);
    const peakIntensity = age <= 2.6
      ? (age < 0.15 ? 0.72 + (age / 0.15) * 0.28 : 1.0)
      : (0.86 + 0.10 * Math.sin((age - 2.6) * 3.2 + i));
    const totalAlpha = fadeAlpha * peakIntensity;

    ctx.save();
    const vfxLoot = DiabloVfx.getShared();
    const usedHdLoot = vfxLoot.renderLootAura(ctx, x, y, nowSec || age, widthScale, totalAlpha, Boolean(beam.isSet || beam.rarity === 'set'));
    if (!usedHdLoot) {
    if (age <= 0.24 && !beam.collecting) {
      const shockT = Math.max(0, Math.min(1, age / 0.18));
      const shockAlpha = (1 - shockT) * fadeAlpha;
      const shockR = 14 + shockT * 78;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (typeof ctx.createRadialGradient === 'function') {
        const radGrad = ctx.createRadialGradient(x, y, 2, x, y, shockR);
        radGrad.addColorStop(0, `rgba(255, 248, 220, ${0.88 * shockAlpha})`);
        radGrad.addColorStop(0.45, `rgba(245, 192, 88, ${0.52 * shockAlpha})`);
        radGrad.addColorStop(1, 'rgba(212, 155, 56, 0)');
        ctx.fillStyle = radGrad;
        ctx.beginPath();
        ctx.arc(x, y, shockR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(255, 232, 158, ${0.95 * shockAlpha})`;
      ctx.lineWidth = Math.max(1.2, 4.2 * (1 - shockT));
      ctx.beginPath();
      ctx.ellipse(x, y, shockR, shockR * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const outerW = 56 * widthScale;
    const outerHalf = outerW * 0.5;
    const bandCount = 4;
    const bandH = beamHeight / bandCount;
    for (let b = 0; b < bandCount; b += 1) {
      const segTop = beamTopY + b * bandH;
      const depthRatio = (b + 0.5) / bandCount;
      const bandOpacity = (0.06 + 0.22 * depthRatio) * totalAlpha;
      const hGrad = ctx.createLinearGradient(x - outerHalf, segTop, x + outerHalf, segTop);
      hGrad.addColorStop(0, 'rgba(212, 155, 56, 0)');
      hGrad.addColorStop(0.5, `rgba(212, 155, 56, ${bandOpacity.toFixed(3)})`);
      hGrad.addColorStop(1, 'rgba(212, 155, 56, 0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(x - outerHalf, segTop, outerW, bandH + 1);
    }

    const midPulseW = (24 + Math.sin(age * 5.2 + i) * 3) * widthScale;
    const midHalf = midPulseW * 0.5;
    const midGrad = ctx.createLinearGradient(x, y, x, beamTopY);
    midGrad.addColorStop(0, `rgba(245, 192, 88, ${(0.68 * totalAlpha).toFixed(3)})`);
    midGrad.addColorStop(0.55, `rgba(245, 192, 88, ${(0.54 * totalAlpha).toFixed(3)})`);
    midGrad.addColorStop(1, `rgba(245, 192, 88, ${(0.22 * totalAlpha).toFixed(3)})`);
    ctx.fillStyle = midGrad;
    ctx.fillRect(x - midHalf, beamTopY, midPulseW, beamHeight);

    const coreW = Math.max(1.2, 6 * widthScale);
    const coreHalf = coreW * 0.5;
    const coreGrad = ctx.createLinearGradient(x, y, x, beamTopY);
    coreGrad.addColorStop(0, `rgba(255, 248, 220, ${(0.92 * totalAlpha).toFixed(3)})`);
    coreGrad.addColorStop(0.70, `rgba(255, 248, 220, ${(0.82 * totalAlpha).toFixed(3)})`);
    coreGrad.addColorStop(1, `rgba(255, 248, 220, ${(0.42 * totalAlpha).toFixed(3)})`);
    ctx.fillStyle = coreGrad;
    ctx.fillRect(x - coreHalf, beamTopY, coreW, beamHeight);

    const ringPhase1 = (age * 0.92 + i * 0.25) % 1;
    const ringPhase2 = (ringPhase1 + 0.5) % 1;
    ctx.strokeStyle = `rgba(245, 192, 88, ${((1 - ringPhase1) * 0.86 * fadeAlpha).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(x, y, (16 + ringPhase1 * 42) * widthScale, (5.5 + ringPhase1 * 14) * widthScale, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(212, 155, 56, ${((1 - ringPhase2) * 0.78 * fadeAlpha).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(x, y, (16 + ringPhase2 * 42) * widthScale, (5.5 + ringPhase2 * 14) * widthScale, 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let s = 0; s < 16; s += 1) {
      const seed = s * 0.618 + i * 1.3;
      const climb = ((age * (68 + (s % 4) * 18) + s * 22) % Math.max(80, beamHeight));
      const sy = y - climb;
      const spiralR = (8 + (s % 5) * 3.5) * widthScale;
      const sx = x + Math.sin(age * 4.2 + seed * 5.0) * spiralR;
      const pAlpha = (1 - climb / Math.max(80, beamHeight)) * 0.92 * fadeAlpha;
      const sz = s % 3 === 0 ? 3.2 : 2.1;
      ctx.fillStyle = s % 2 === 0
        ? `rgba(255, 248, 220, ${pAlpha.toFixed(3)})`
        : `rgba(245, 192, 88, ${pAlpha.toFixed(3)})`;
      ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }
    ctx.restore();
    }

    if (!beam.collecting) {
      const tagText = `★ 古宝传奇 · ${beam.label || '暗金古宝'}`;
      ctx.font = 'bold 12px sans-serif';
      const tw = Math.max(132, Math.min(maxW - 24, ctx.measureText(tagText).width + 26));
      const boxX = clamp(x - tw * 0.5, 12, maxW - tw - 12);
      const boxY = Math.max(66, y - 48);
      ctx.fillStyle = 'rgba(20, 14, 7, 0.92)';
      ctx.fillRect(boxX, boxY, tw, 24);
      ctx.strokeStyle = '#f5c058';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(boxX, boxY, tw, 24);
      ctx.fillStyle = '#ffe599';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, boxX + tw * 0.5, boxY + 12);
    }
    ctx.restore();
  }
}

function renderForegroundCombat(ctx, poolsOrState, aimOrW, wOrH, hOrCanvas, nowSecArg, canvasNodeArg, extraCombatArg) {
  let pools;
  let aim;
  let w;
  let h;
  let nowSec;
  let canvasNode;
  let extraCombat;

  if (poolsOrState && poolsOrState.pools && poolsOrState.aim) {
    const st = poolsOrState;
    pools = st.pools;
    aim = st.aim;
    w = Number(aimOrW) || st.width || 390;
    h = Number(wOrH) || st.height || 844;
    nowSec = (st.env && st.env.clock) || 0;
    canvasNode = hOrCanvas || null;
    extraCombat = st;
  } else {
    pools = poolsOrState;
    aim = aimOrW;
    w = Number(wOrH) || 390;
    h = Number(hOrCanvas) || 844;
    nowSec = typeof nowSecArg === 'number' ? nowSecArg : 0;
    canvasNode = canvasNodeArg || null;
    extraCombat = extraCombatArg || null;
  }
  if (!pools) return;
  const beams = pools.skyBeamPool.getActiveList();
  renderLegendarySkyBeams(ctx, beams, nowSec, w);

  // 烈焰爆裂箭：3 秒灼烧火海地表光斑
  const fireZones = (extraCombat && Array.isArray(extraCombat.fireGroundZones)) ? extraCombat.fireGroundZones : [];
  for (let zi = 0; zi < fireZones.length; zi += 1) {
    const z = fireZones[zi];
    if (!z || z.timer <= 0) continue;
    const zAlpha = clamp(z.timer / Math.max(0.5, z.duration || 3.0), 0.18, 0.85);
    ctx.save();
    ctx.globalAlpha = zAlpha * 0.55;
    ctx.fillStyle = '#D94814';
    ctx.beginPath();
    ctx.ellipse(z.x, z.y + 8, z.radius * 0.92, z.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFB03A';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.restore();
  }

  // 零吃药续航：小怪与首领每掉25%气血爆出赤血珠（回15%血）与青灵珠（回20%灵力）自动磁吸
  const sustainOrbs = (extraCombat && Array.isArray(extraCombat.sustainOrbs)) ? extraCombat.sustainOrbs : [];
  for (let oi = 0; oi < sustainOrbs.length; oi += 1) {
    const orb = sustainOrbs[oi];
    if (!orb) continue;
    const isHpOrb = orb.kind === 'hp';
    const pulseR = 7.5 + 1.4 * Math.sin(nowSec * 6.5 + oi);
    ctx.save();
    ctx.fillStyle = isHpOrb ? 'rgba(255, 64, 64, 0.34)' : 'rgba(56, 224, 210, 0.34)';
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, pulseR + 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isHpOrb ? '#EE3B3B' : '#2ED8C6';
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, pulseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF9F0';
    ctx.beginPath();
    ctx.arc(orb.x - 2.2, orb.y - 2.4, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const arrows = pools.arrowPool.getActiveList();
  for (let i = 0; i < arrows.length; i += 1) {
    const a = arrows[i];
    if (a.resolved) continue;
    ctx.save();
    ctx.translate(a.curX, a.curY);
    ctx.rotate(a.angle + Math.PI / 2);
    ctx.scale(a.scale || 1, a.scale || 1);

    const isSpiritSplit = Boolean(a.isSplitArrow);
    const isAP = Boolean(a.isArmorPierce);
    const tailGrad = ctx.createLinearGradient(0, 26, 0, -14);
    tailGrad.addColorStop(0, 'rgba(255, 224, 140, 0)');
    tailGrad.addColorStop(1, isSpiritSplit ? 'rgba(176, 132, 255, 0.85)' : (isAP ? 'rgba(255, 210, 88, 0.90)' : 'rgba(245, 232, 198, 0.72)'));
    ctx.strokeStyle = tailGrad;
    ctx.lineWidth = isAP ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 24);
    ctx.lineTo(0, -14);
    ctx.stroke();

    ctx.fillStyle = isSpiritSplit ? '#c4b5fd' : (isAP ? '#ffd166' : '#e6eef5');
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(-4, -10);
    ctx.lineTo(4, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const particles = pools.particlePool.getActiveList();
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    ctx.save();
    ctx.globalAlpha = clamp(p.alpha, 0, 1);
    ctx.fillStyle = p.color || '#ffd166';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size || 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const floats = pools.floatTextPool.getActiveList();
  for (let i = 0; i < floats.length; i += 1) {
    const ft = floats[i];
    const alpha = clamp(1 - ft.life / Math.max(0.1, ft.maxLife), 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${ft.fontSize || 16}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color || '#ffffff';
    ctx.fillText(ft.text, ft.x, ft.y);
    if (ft.subText) {
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = '#ffe599';
      ctx.fillText(ft.subText, ft.x, ft.y - 16);
    }
    ctx.restore();
  }

  const bowX = w * 0.5;
  const safeFloorY = (extraCombat && typeof extraCombat.safeFloorY === 'number' && extraCombat.safeFloorY > 0)
    ? extraCombat.safeFloorY
    : (h - 16);
  const bowY = (extraCombat && typeof extraCombat.bowY === 'number' && extraCombat.bowY > 0)
    ? extraCombat.bowY
    : (safeFloorY - 76);
  const fullReady = aim && aim.isAiming && aim.chargeRatio >= 0.95;
  const breathY = 1 + 0.024 * Math.sin((nowSec || 0) * 2.6);
  const fullTiltRad = fullReady ? (-4 * Math.PI / 180) : 0;

  const hunterSprite = AssetLoader.resolveSprite(canvasNode, 'hero_hunter');
  if (hunterSprite) {
    ctx.save();
    const hx = 38;
    const hy = safeFloorY - 52;
    ctx.translate(hx, hy);
    ctx.rotate(fullTiltRad);
    ctx.scale(1, breathY);
    ctx.globalAlpha = 0.84;
    ctx.drawImage(hunterSprite, -26, -56, 52, 56);
    if (fullReady) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255, 214, 102, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -30, 28, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  const aimAngle = (aim && aim.isAiming)
    ? Math.atan2(aim.crosshairY - bowY, aim.crosshairX - bowX)
    : -Math.PI / 2;
  const pull = (aim && aim.isAiming) ? (aim.chargeRatio || 0) * 16 : 0;
  const bowSprite = AssetLoader.resolveSprite(canvasNode, 'bow_fp');

  ctx.save();
  ctx.translate(bowX, bowY);
  ctx.rotate(aimAngle + Math.PI / 2 + fullTiltRad);
  ctx.scale(1, breathY);

  if (bowSprite) {
    const bw = 62;
    const bh = 108;
    ctx.drawImage(bowSprite, -bw * 0.5, -bh * 0.54 + pull * 0.22, bw, bh);
    if (fullReady) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flowShift = ((nowSec || 0) * 110) % bh;
      const bowGlow = ctx.createLinearGradient(0, -bh * 0.52 + flowShift * 0.4, 0, bh * 0.34);
      bowGlow.addColorStop(0, 'rgba(255, 214, 102, 0)');
      bowGlow.addColorStop(0.5, 'rgba(255, 236, 152, 0.55)');
      bowGlow.addColorStop(1, 'rgba(255, 168, 62, 0)');
      ctx.strokeStyle = bowGlow;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 5 + pull * 0.20, 34, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    ctx.strokeStyle = fullReady ? '#ffd166' : '#c69352';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 10, 34, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();
  }

  ctx.strokeStyle = fullReady ? '#ffe89a' : 'rgba(240, 224, 196, 0.86)';
  ctx.lineWidth = fullReady ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.moveTo(-27, -6);
  ctx.lineTo(0, 10 + pull);
  ctx.lineTo(27, -6);
  ctx.stroke();

  if (aim && aim.isAiming) {
    const isTriple = Boolean(extraCombat && extraCombat.tripleVolleyTimer > 0);
    ctx.strokeStyle = isTriple ? '#d8b4fe' : '#f0dec0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 8 + pull);
    ctx.lineTo(0, -32 + pull * 0.32);
    ctx.stroke();

    ctx.fillStyle = fullReady ? '#ffd166' : '#d8e6f2';
    ctx.beginPath();
    ctx.moveTo(0, -39 + pull * 0.32);
    ctx.lineTo(-4.0, -29 + pull * 0.32);
    ctx.lineTo(4.0, -29 + pull * 0.32);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  if (extraCombat && typeof extraCombat.arrowsLeft === 'number') {
    const apCount = Math.max(0, Math.floor(Number(extraCombat.armorPierceArrows) || 0));
    const quiverText = extraCombat.infiniteBaseArrows
      ? (apCount > 0 ? `箭袋 无限 · 破甲${apCount}` : '箭袋 无限供应')
      : (apCount > 0 ? `箭袋 ${extraCombat.arrowsLeft} · 破甲${apCount}` : `箭袋 余${extraCombat.arrowsLeft}支`);
    ctx.save();
    ctx.font = 'bold 10px sans-serif';
    const measuredW = typeof ctx.measureText === 'function' ? ctx.measureText(quiverText).width : 92;
    const pillW = clamp(Math.ceil(measuredW + 20), 98, Math.min(156, w - 216));
    const pillH = 18;
    const pillX = bowX - pillW * 0.5;
    const pillY = safeFloorY - pillH;
    const lowArrows = !extraCombat.infiniteBaseArrows && extraCombat.arrowsLeft <= 6;
    drawSafeRoundRect(
      ctx,
      pillX,
      pillY,
      pillW,
      pillH,
      9,
      'rgba(12, 16, 22, 0.84)',
      lowArrows ? '#ff7b6b' : 'rgba(230, 190, 116, 0.62)',
      1
    );
    ctx.fillStyle = lowArrows ? '#ffb4a2' : '#f6e2b4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(quiverText, bowX, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  if (aim && aim.isAiming) {
    const cx = aim.crosshairX;
    const cy = aim.crosshairY;
    const locked = Boolean(aim.isLocked);
    const outerR = 30 - 11 * aim.chargeRatio;
    const innerR = 12 - 3 * aim.chargeRatio;
    const tickIn = Math.max(5, innerR - 2);
    const tickOut = outerR + 7;

    const pts = Ballistics.sampleTrajectoryPoints(aim, w, h, _trajectoryScratch, 7);
    ctx.save();
    for (let i = 0; i < pts.length; i += 1) {
      const pt = pts[i];
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = 'rgba(10, 12, 16, 0.75)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius + 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = locked ? '#ffe680' : (aim.focusHeld ? '#7ef5e8' : '#ffd275');
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.78)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = locked ? '#ff9f43' : (aim.focusHeld ? '#6cf0e2' : '#e6392e');
    ctx.lineWidth = locked ? 2.6 : 2.1;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = fullReady || locked ? '#ffe066' : '#ff6b4a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * aim.chargeRatio);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(8, 10, 14, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = locked ? '#fff2a6' : (aim.focusHeld ? '#8ef8ec' : '#ffd479');
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(8, 10, 14, 0.78)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(cx - tickOut, cy);
    ctx.lineTo(cx - tickIn, cy);
    ctx.moveTo(cx + tickIn, cy);
    ctx.lineTo(cx + tickOut, cy);
    ctx.moveTo(cx, cy - tickOut);
    ctx.lineTo(cx, cy - tickIn);
    ctx.moveTo(cx, cy + tickIn);
    ctx.lineTo(cx, cy + tickOut);
    ctx.stroke();

    ctx.strokeStyle = locked ? '#ffe87c' : (aim.focusHeld ? '#6cf0e2' : '#f6d178');
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - tickOut, cy);
    ctx.lineTo(cx - tickIn, cy);
    ctx.moveTo(cx + tickIn, cy);
    ctx.lineTo(cx + tickOut, cy);
    ctx.moveTo(cx, cy - tickOut);
    ctx.lineTo(cx, cy - tickIn);
    ctx.moveTo(cx, cy + tickIn);
    ctx.lineTo(cx, cy + tickOut);
    ctx.stroke();

    if (locked) {
      const br = outerR + 5;
      const leg = 6;
      ctx.strokeStyle = '#ffe87c';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - br, cy - br + leg);
      ctx.lineTo(cx - br, cy - br);
      ctx.lineTo(cx - br + leg, cy - br);
      ctx.moveTo(cx + br - leg, cy - br);
      ctx.lineTo(cx + br, cy - br);
      ctx.lineTo(cx + br, cy - br + leg);
      ctx.moveTo(cx - br, cy + br - leg);
      ctx.lineTo(cx - br, cy + br);
      ctx.lineTo(cx - br + leg, cy + br);
      ctx.moveTo(cx + br - leg, cy + br);
      ctx.lineTo(cx + br, cy + br);
      ctx.lineTo(cx + br, cy + br - leg);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(8, 10, 14, 0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = locked || fullReady ? '#ffe66d' : '#ff4d42';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function renderPlayerSurvivalDock(ctx, st, w, h, hudLayout) {
  if (!ctx || !st) return;
  const width = Number(w) || st.width || 390;
  const height = Number(h) || st.height || 844;
  const safeFloorY = (hudLayout && hudLayout.safeFloorY > 0)
    ? hudLayout.safeFloorY
    : ((typeof st.safeFloorY === 'number' && st.safeFloorY > 0) ? st.safeFloorY : (height - 16));
  const bowY = (hudLayout && hudLayout.bowY > 0)
    ? hudLayout.bowY
    : ((typeof st.bowY === 'number' && st.bowY > 0) ? st.bowY : (safeFloorY - 76));

  const dockW = Math.min(220, Math.max(186, width - 130));
  const dockH = (hudLayout && hudLayout.survivalDockH) || 58;
  const dockX = (width - dockW) * 0.5;
  const dockY = (hudLayout && hudLayout.survivalDockY > 0)
    ? hudLayout.survivalDockY
    : Math.max(112, bowY - 62 - dockH);

  const hpMax = Math.max(1, Math.round(Number(st.playerMaxHp) || 100));
  const hpCur = clamp(Math.round(Number(st.playerHp) || 0), 0, hpMax);
  const hpRatio = clamp(hpCur / hpMax, 0, 1);
  const isInvuln = Number(st.playerInvulnTimer) > 0;
  const isLowHp = hpRatio <= 0.35;

  const level = Math.max(1, Math.floor(Number(st.playerLevel) || 1));
  const expReq = Math.max(1, Math.floor(Number(st.playerExpRequired) || 60));
  const expCur = clamp(Math.floor(Number(st.playerExp) || 0), 0, expReq);
  const expRatio = clamp(expCur / expReq, 0, 1);
  const isParagon = Boolean(st.playerIsParagon);

  const statuses = [];
  if (st.meleeStatusLabel && st.meleeStatusLabel !== '状态安宁') {
    statuses.push({ icon: '创', text: st.meleeStatusLabel, bg: 'rgba(164, 24, 24, 0.96)', fg: '#ffe4dc', border: '#ff5252' });
  }
  if (st.isGodBowPrologue && st.trialBuff && st.trialBuff.isTrial) {
    statuses.push({ icon: '神', text: '射日神弓', bg: 'rgba(146, 98, 22, 0.94)', fg: '#fff4cc', border: '#ffd84d' });
  }
  if (st.tower && Number(st.tower.chillSlowTimer) > 0) {
    statuses.push({ icon: '寒', text: `寒潮${Math.ceil(st.tower.chillSlowTimer)}秒`, bg: 'rgba(30, 86, 132, 0.92)', fg: '#d6f4ff', border: '#7dd3fc' });
  }
  if (st.chaosArrayNode && st.chaosArrayNode.active) {
    statuses.push({ icon: '滞', text: '混沌迟缓', bg: 'rgba(116, 28, 84, 0.92)', fg: '#ffd6eb', border: '#f472b6' });
  }
  if (st.boss && st.boss.active && st.boss.vortexActive) {
    statuses.push({ icon: '涡', text: '噬灵旋涡', bg: 'rgba(82, 42, 138, 0.92)', fg: '#e9d8ff', border: '#c084fc' });
  }
  if (Number(st.playerNetResist) < 0) {
    statuses.push({ icon: '劫', text: `减抗${Math.round(st.playerNetResist)}%`, bg: 'rgba(118, 28, 32, 0.92)', fg: '#ffd2cc', border: '#fb7185' });
  }
  if (isLowHp) {
    statuses.push({ icon: '危', text: '气血危急', bg: 'rgba(148, 26, 26, 0.94)', fg: '#ffe2dc', border: '#ff6b6b' });
  }
  if (isInvuln) {
    statuses.push({ icon: '护', text: `无敌${Math.ceil(st.playerInvulnTimer)}秒`, bg: 'rgba(128, 88, 20, 0.92)', fg: '#fff4cc', border: '#ffd84d' });
  }
  if (Number(st.heroBuffTimer) > 0) {
    statuses.push({ icon: '侠', text: `侠气${Math.ceil(st.heroBuffTimer)}秒`, bg: 'rgba(124, 72, 18, 0.92)', fg: '#ffe9ad', border: '#fbbf24' });
  }
  if (st.playerStats && Number(st.playerStats.soupBuffPct) > 0) {
    statuses.push({ icon: '汤', text: `固本+${Math.round(st.playerStats.soupBuffPct * 100)}%`, bg: 'rgba(24, 92, 74, 0.94)', fg: '#d6fff0', border: '#5ce0c4' });
  }
  if (Number(st.tripleVolleyTimer) > 0) {
    statuses.push({ icon: '连', text: `三连${Math.ceil(st.tripleVolleyTimer)}秒`, bg: 'rgba(88, 42, 132, 0.92)', fg: '#f0e2ff', border: '#c084fc' });
  }
  if (st.tower && Number(st.tower.jinwuBuffTimer) > 0) {
    statuses.push({ icon: '乌', text: `金乌${Math.ceil(st.tower.jinwuBuffTimer)}秒`, bg: 'rgba(142, 62, 18, 0.92)', fg: '#ffe4bc', border: '#fb923c' });
  }
  if (Number(st.activeCoatingCharges) > 0 && st.activeCoatingShort) {
    statuses.push({ icon: '涂', text: `${st.activeCoatingShort}余${st.activeCoatingCharges}`, bg: 'rgba(112, 54, 24, 0.92)', fg: '#ffdfb8', border: '#f59e0b' });
  }
  if (Number(st.chillSlowTimer) > 0) {
    statuses.push({ icon: '寒', text: `寒潮${Math.ceil(st.chillSlowTimer)}秒`, bg: 'rgba(26, 74, 118, 0.92)', fg: '#d6f4ff', border: '#70d6ff' });
  }
  if (Number(st.poisonTimer) > 0) {
    statuses.push({ icon: '毒', text: `中毒${Math.ceil(st.poisonTimer)}秒`, bg: 'rgba(26, 86, 48, 0.92)', fg: '#d8ffe4', border: '#52e088' });
  }
  if (Number(st.sluggishTimer) > 0) {
    statuses.push({ icon: '迟', text: `震缓${Math.ceil(st.sluggishTimer)}秒`, bg: 'rgba(92, 62, 26, 0.92)', fg: '#ffe7c2', border: '#f59e0b' });
  }
  if (Number(st.playerShieldHp) > 0) {
    statuses.push({ icon: '盾', text: `护盾${Math.round(st.playerShieldHp)}`, bg: 'rgba(26, 84, 88, 0.92)', fg: '#ccfbf1', border: '#5eead4' });
  }
  if (Number(st.perfectReloadBuffShots) > 0) {
    statuses.push({ icon: '芒', text: `金芒余${st.perfectReloadBuffShots}箭`, bg: 'rgba(146, 98, 22, 0.94)', fg: '#fff4cc', border: '#ffd84d' });
  }
  if (st.autoPatrolEnabled) {
    statuses.push({ icon: '巡', text: '巡山托管', bg: 'rgba(34, 82, 54, 0.92)', fg: '#d8ffe4', border: '#7bdcb5' });
  }
  if (st.aim && st.aim.focusHeld) {
    statuses.push({ icon: '神', text: '凝神屏息', bg: 'rgba(20, 96, 92, 0.92)', fg: '#ccfbf1', border: '#5eead4' });
  }
  if (statuses.length === 0) {
    statuses.push({ icon: '安', text: '状态安宁', bg: 'rgba(22, 46, 42, 0.84)', fg: '#b8e8d4', border: 'rgba(120, 212, 174, 0.55)' });
  }

  ctx.save();
  const frameBorder = isInvuln
    ? '#ffd84d'
    : (isLowHp ? '#ff6b6b' : 'rgba(230, 190, 116, 0.62)');
  drawSafeRoundRect(ctx, dockX, dockY, dockW, dockH, 10, 'rgba(10, 14, 20, 0.82)', frameBorder, isInvuln || isLowHp ? 1.4 : 1.1);

  const statusRowY = dockY + 4;
  const statusH = 15;
  ctx.font = 'bold 9px sans-serif';
  const visibleStatuses = [];
  let totalStW = 0;
  const stGap = 4;
  const maxStRowW = dockW - 14;
  for (let i = 0; i < statuses.length && visibleStatuses.length < 3; i += 1) {
    const it = statuses[i];
    const txtW = typeof ctx.measureText === 'function' ? ctx.measureText(it.text).width : (it.text.length * 9);
    const chipW = Math.ceil(txtW + 22);
    if (visibleStatuses.length > 0 && totalStW + stGap + chipW > maxStRowW) break;
    visibleStatuses.push({ item: it, w: chipW });
    totalStW += (visibleStatuses.length > 1 ? stGap : 0) + chipW;
  }
  let sx = dockX + (dockW - totalStW) * 0.5;
  for (let i = 0; i < visibleStatuses.length; i += 1) {
    const entry = visibleStatuses[i];
    const it = entry.item;
    drawSafeRoundRect(ctx, sx, statusRowY, entry.w, statusH, 7, it.bg, it.border, 0.9);
    drawSafeRoundRect(ctx, sx + 2, statusRowY + 2, 11, 11, 5.5, it.border, null, 0);
    ctx.fillStyle = '#12161c';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.icon, sx + 7.5, statusRowY + 7.8);

    ctx.fillStyle = it.fg;
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(it.text, sx + 16, statusRowY + 7.8);
    sx += entry.w + stGap;
  }

  const hpBarX = dockX + 8;
  const hpBarY = dockY + 22;
  const hpBarW = dockW - 16;
  const hpBarH = 15;
  drawSafeRoundRect(ctx, hpBarX, hpBarY, hpBarW, hpBarH, 7.5, 'rgba(20, 12, 14, 0.94)', 'rgba(232, 112, 92, 0.65)', 1);
  if (hpRatio > 0) {
    const fillW = Math.max(8, (hpBarW - 2) * hpRatio);
    let hpFill = isInvuln ? '#ffd84d' : (isLowHp ? '#ff4d4d' : '#df4b3e');
    if (!isInvuln && typeof ctx.createLinearGradient === 'function') {
      const hg = ctx.createLinearGradient(hpBarX + 1, hpBarY, hpBarX + 1 + fillW, hpBarY);
      hg.addColorStop(0, isLowHp ? '#c92a2a' : '#c83e32');
      hg.addColorStop(1, isLowHp ? '#ff6b6b' : '#f2785c');
      hpFill = hg;
    }
    drawSafeRoundRect(ctx, hpBarX + 1, hpBarY + 1, fillW, hpBarH - 2, 6.5, hpFill, null, 0);
  }
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  const hpLabel = `气血 ${hpCur}/${hpMax}`;
  ctx.fillText(hpLabel, hpBarX + hpBarW * 0.5 + 0.8, hpBarY + hpBarH * 0.5 + 1.1);
  ctx.fillStyle = isInvuln ? '#1a1408' : '#fff8ee';
  ctx.fillText(hpLabel, hpBarX + hpBarW * 0.5, hpBarY + hpBarH * 0.5 + 0.4);

  const expRowY = dockY + 41;
  const expRowH = 12;
  const lvlText = `${level}级`;
  const lvlBadgeW = level >= 10 ? 34 : 28;
  drawSafeRoundRect(ctx, hpBarX, expRowY, lvlBadgeW, expRowH, 6, 'rgba(138, 92, 26, 0.94)', '#ffd479', 0.9);
  ctx.fillStyle = '#fff5d6';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lvlText, hpBarX + lvlBadgeW * 0.5, expRowY + expRowH * 0.5 + 0.4);
  const unspentHud = Number((st.playerStats && st.playerStats.unspentPoints) || 0);
  if (unspentHud > 0) {
    const pClock = (st.env && typeof st.env.clock === 'number') ? st.env.clock : (Date.now() * 0.001);
    const pAlpha = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(pClock * 5.2));
    ctx.save();
    ctx.globalAlpha = pAlpha;
    drawSafeRoundRect(ctx, hpBarX - 4, expRowY - 4, 11, 11, 2, '#9e1c1c', '#ffd86b', 0.9);
    ctx.fillStyle = '#ffe58f';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('+', hpBarX + 1.5, expRowY + 1.5);
    ctx.restore();
  }

  const expBarX = hpBarX + lvlBadgeW + 5;
  const expBarW = hpBarW - lvlBadgeW - 5;
  drawSafeRoundRect(ctx, expBarX, expRowY, expBarW, expRowH, 6, 'rgba(12, 20, 26, 0.94)', 'rgba(124, 212, 174, 0.52)', 0.9);
  if (expRatio > 0) {
    const eFillW = Math.max(6, (expBarW - 2) * expRatio);
    drawSafeRoundRect(ctx, expBarX + 1, expRowY + 1, eFillW, expRowH - 2, 5, isParagon ? '#e6be74' : '#4ec99b', null, 0);
  }
  const expLabel = isParagon ? `巅峰经验 ${expCur}/${expReq}` : `经验 ${expCur}/${expReq}`;
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillText(expLabel, expBarX + expBarW * 0.5 + 0.6, expRowY + expRowH * 0.5 + 1.0);
  ctx.fillStyle = '#ebfff6';
  ctx.fillText(expLabel, expBarX + expBarW * 0.5, expRowY + expRowH * 0.5 + 0.4);

  if (dockX >= 44) {
    const orbR = 18;
    const orbY = dockY + dockH * 0.50;
    const nowOrb = (st.env && typeof st.env.clock === 'number') ? st.env.clock : (Date.now() * 0.001);
    const qiCapOrb = Math.max(1, Number((st.playerStats && st.playerStats.qiCap) || 100));
    const qiRatioOrb = clamp((Number(st.qi) || 0) / qiCapOrb, 0, 1);

    const drawDiabloLiquidOrb = (ox, ratio, cfg) => {
      const r = orbR;
      const pct = clamp(ratio, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(nowOrb * (cfg.warnPulse ? 7.5 : 3.2));
      ctx.save();

      ctx.beginPath();
      ctx.arc(ox, orbY, r + 3.2, 0, Math.PI * 2);
      ctx.fillStyle = cfg.warnPulse
        ? `rgba(255, 72, 64, ${(0.22 + 0.24 * pulse).toFixed(2)})`
        : cfg.outerAura;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ox, orbY, r + 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#17110d';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ox, orbY, r, 0, Math.PI * 2);
      if (typeof ctx.createRadialGradient === 'function') {
        const bgG = ctx.createRadialGradient(ox - 4, orbY - 5, 2, ox, orbY, r);
        bgG.addColorStop(0, cfg.cavityTop);
        bgG.addColorStop(1, '#08090d');
        ctx.fillStyle = bgG;
      } else {
        ctx.fillStyle = '#0d0f14';
      }
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(ox, orbY, r - 0.6, 0, Math.PI * 2);
      ctx.clip();

      if (pct > 0.01) {
        const surfY = orbY + r - (r * 2 * pct);
        const waveAmp = pct >= 0.98 ? 0.6 : (pct <= 0.05 ? 0.8 : 2.1);

        ctx.beginPath();
        ctx.moveTo(ox - r - 2, orbY + r + 2);
        for (let dx = -r - 2; dx <= r + 2; dx += 3) {
          const wy = surfY - 0.8 + Math.sin(dx * 0.23 - nowOrb * 4.4 + cfg.phase) * waveAmp;
          ctx.lineTo(ox + dx, wy);
        }
        ctx.lineTo(ox + r + 2, orbY + r + 2);
        ctx.closePath();
        ctx.fillStyle = cfg.waveBack;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(ox - r - 2, orbY + r + 2);
        for (let dx = -r - 2; dx <= r + 2; dx += 3) {
          const wy = surfY + Math.sin(dx * 0.27 + nowOrb * 3.5 + cfg.phase) * waveAmp;
          ctx.lineTo(ox + dx, wy);
        }
        ctx.lineTo(ox + r + 2, orbY + r + 2);
        ctx.closePath();
        if (typeof ctx.createLinearGradient === 'function') {
          const lg = ctx.createLinearGradient(ox, surfY - 2, ox, orbY + r);
          lg.addColorStop(0, cfg.liquidTop);
          lg.addColorStop(0.55, cfg.liquidMid);
          lg.addColorStop(1, cfg.liquidBot);
          ctx.fillStyle = lg;
        } else {
          ctx.fillStyle = cfg.liquidMid;
        }
        ctx.fill();

        ctx.beginPath();
        for (let dx = -r + 1; dx <= r - 1; dx += 3) {
          const wy = surfY + Math.sin(dx * 0.27 + nowOrb * 3.5 + cfg.phase) * waveAmp;
          if (dx === -r + 1) ctx.moveTo(ox + dx, wy);
          else ctx.lineTo(ox + dx, wy);
        }
        ctx.strokeStyle = cfg.meniscus;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        for (let bi = 0; bi < 3; bi += 1) {
          const bp = (nowOrb * (0.42 + bi * 0.14) + bi * 0.37 + cfg.phase) % 1;
          const by = orbY + r - 2 - bp * Math.max(2, (orbY + r - surfY) - 3);
          const bx = ox + Math.sin(nowOrb * 2.4 + bi * 2.1) * (r * 0.42) + (bi - 1) * 4.5;
          if (by > surfY + 2) {
            ctx.fillStyle = cfg.bubble;
            ctx.globalAlpha = 0.45 * Math.sin(bp * Math.PI);
            ctx.beginPath();
            ctx.arc(bx, by, 1.3 + (bi % 2) * 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      ctx.save();
      ctx.translate(ox - r * 0.33, orbY - r * 0.34);
      ctx.rotate(-0.62);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      if (typeof ctx.ellipse === 'function') {
        ctx.ellipse(0, 0, r * 0.34, r * 0.16, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.arc(ox - r * 0.42, orbY - r * 0.44, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = cfg.innerRim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ox, orbY, r - 2.2, 0.25, 1.45);
      ctx.stroke();

      ctx.restore(); // 解除球体裁剪

      ctx.strokeStyle = cfg.rimCol;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(ox, orbY, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 244, 210, 0.34)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(ox, orbY, r - 1.5, Math.PI * 1.1, Math.PI * 1.85);
      ctx.stroke();

      ctx.font = 'bold 11px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.76)';
      ctx.fillText(cfg.ch, ox + 0.8, orbY + 1.3);
      ctx.fillStyle = '#fff7e2';
      ctx.fillText(cfg.ch, ox, orbY + 0.5);
      ctx.restore();
    };

    drawDiabloLiquidOrb(dockX - 24, hpRatio, {
      ch: '血',
      phase: 0,
      warnPulse: isLowHp,
      outerAura: isInvuln ? 'rgba(255, 214, 96, 0.34)' : 'rgba(208, 44, 40, 0.24)',
      cavityTop: isInvuln ? '#36260b' : '#2a0d10',
      waveBack: isInvuln ? 'rgba(255, 224, 118, 0.58)' : 'rgba(255, 108, 92, 0.56)',
      liquidTop: isInvuln ? '#fff1a6' : '#ff6852',
      liquidMid: isInvuln ? '#e0a426' : '#cc2222',
      liquidBot: isInvuln ? '#7d4c08' : '#650c12',
      meniscus: isInvuln ? 'rgba(255, 250, 214, 0.86)' : 'rgba(255, 228, 216, 0.78)',
      bubble: '#ffe2d6',
      innerRim: 'rgba(255, 198, 178, 0.32)',
      rimCol: isLowHp ? '#ff6b6b' : '#e0ab4e'
    });
    drawDiabloLiquidOrb(dockX + dockW + 24, qiRatioOrb, {
      ch: '灵',
      phase: 2.1,
      warnPulse: false,
      outerAura: 'rgba(64, 180, 255, 0.26)',
      cavityTop: '#0d2236',
      waveBack: 'rgba(116, 224, 255, 0.56)',
      liquidTop: '#88ecff',
      liquidMid: '#1f7fd6',
      liquidBot: '#0b2d62',
      meniscus: 'rgba(218, 252, 255, 0.86)',
      bubble: '#dcf9ff',
      innerRim: 'rgba(156, 232, 255, 0.36)',
      rimCol: '#7ad8ff'
    });
  }

  // 神农百草佩 / 残血受击回生触发后：角色头顶旁渲染精巧冷却环
  if (Number(st.shennongWardCooldown) > 0) {
    const cdRem = Number(st.shennongWardCooldown) || 0;
    const cdMax = Math.max(1, Number(st.shennongWardMaxCd) || 15);
    const cdProg = clamp(1 - cdRem / cdMax, 0, 1);
    const ringCx = dockX + dockW - 14;
    const ringCy = dockY - 13;
    const ringR = 9;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 16, 14, 0.88)';
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(92, 112, 102, 0.55)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#52E088';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * cdProg, false);
    ctx.stroke();
    ctx.fillStyle = '#D8FFE6';
    ctx.font = 'bold 7.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.ceil(cdRem)}`, ringCx, ringCy + 0.5);
    ctx.restore();
  }

  ctx.restore();
}

function renderStereoProjectiles(ctx, projectiles, nowSec) {
  if (!ctx || !Array.isArray(projectiles) || projectiles.length === 0) return;
  const vfx = DiabloVfx.getShared();
  for (let i = 0; i < projectiles.length; i += 1) {
    const p = projectiles[i];
    if (!p || !p.active || (!p.isStereo && !p.type)) continue;
    const sc = p.scale || 1.0;
    const r = Math.max(8, (p.radius || 14) * sc);
    ctx.save();
    ctx.translate(p.x, p.y);

    const interceptR = r * 1.35 + 4;
    ctx.strokeStyle = p.frozenTimer > 0
      ? 'rgba(155, 232, 255, 0.88)'
      : 'rgba(255, 228, 128, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, interceptR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(p.rot || (nowSec * 5));

    if (p.type === 'frost_orb') {
      ctx.fillStyle = 'rgba(89, 178, 255, 0.88)';
      ctx.strokeStyle = '#e0f7ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let k = 0; k < 6; k += 1) {
        const ang = (Math.PI / 3) * k;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * r * 1.15, Math.sin(ang) * r * 1.15);
        ctx.stroke();
      }
    } else if (p.type === 'ice_feather') {
      ctx.fillStyle = '#9be8ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.35);
      ctx.lineTo(r * 0.55, 0);
      ctx.lineTo(0, r * 1.25);
      ctx.lineTo(-r * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.type === 'poison_sac') {
      ctx.fillStyle = 'rgba(66, 214, 118, 0.90)';
      ctx.strokeStyle = '#c8ffd8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(220, 255, 190, 0.85)';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.25, r * 0.30, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'nether_fireball') {
      vfx.spawnFlame(p.x, p.y, 0, -24, r * 3.4, 0.22, 1);
      if (((nowSec * 24 + i) & 3) === 0) vfx.spawnSpark(p.x, p.y, (Math.sin(nowSec * 13 + i) * 32), -48, 9, 0.44, 2);
    } else if (p.type === 'bone_arrow') {
      ctx.fillStyle = '#f4ecd8';
      ctx.strokeStyle = '#ff6b57';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(r * 1.2, 0);
      ctx.lineTo(-r * 0.9, -r * 0.42);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r * 0.9, r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#7d6e5d';
      ctx.strokeStyle = '#d4b483';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let v = 0; v < 6; v += 1) {
        const ang = (Math.PI / 3) * v;
        const rad = r * (v % 2 === 0 ? 1.05 : 0.78);
        if (v === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function renderProjectileInterceptRings(ctx, projectiles) {
  if (!ctx || !Array.isArray(projectiles) || projectiles.length === 0) return;
  ctx.save();
  for (let i = 0; i < projectiles.length; i += 1) {
    const p = projectiles[i];
    if (!p || !p.active || p.type !== 'nether_fireball') continue;
    const sc = p.scale || 1.0;
    const r = Math.max(8, (p.radius || 14) * sc);
    ctx.strokeStyle = p.frozenTimer > 0 ? 'rgba(155, 232, 255, 0.92)' : 'rgba(255, 228, 128, 0.76)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.35 + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function renderWarSoulAndSkillVfx(ctx, st, nowSec) {
  if (!ctx || !st) return;

  // 神机弩卫：怪物无法选中与攻击的墨家自动机关弩台 + 头顶 20 秒细倒计时条
  const sentries = Array.isArray(st.mohistSentries) ? st.mohistSentries : [];
  for (let si = 0; si < sentries.length; si += 1) {
    const sen = sentries[si];
    if (!sen || sen.timer <= 0) continue;
    const remainRatio = clamp(sen.timer / Math.max(1, sen.duration || 20), 0, 1);
    ctx.save();
    ctx.translate(sen.x, sen.y);
    // 墨家青铜机括底座
    ctx.fillStyle = 'rgba(20, 16, 12, 0.88)';
    ctx.strokeStyle = '#D8AE5E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 6, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 弩臂与机匣
    ctx.strokeStyle = '#FFE29A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -4, 15, -Math.PI * 0.88, -Math.PI * 0.12, false);
    ctx.stroke();
    ctx.fillStyle = '#8C6230';
    ctx.fillRect(-3.5, -14, 7, 18);
    // 头顶细倒计时条（20 秒准时解体消失）
    const barW = 38;
    ctx.fillStyle = 'rgba(10, 12, 16, 0.90)';
    ctx.fillRect(-barW * 0.5, -26, barW, 4);
    ctx.fillStyle = remainRatio <= 0.25 ? '#FF6B6B' : '#FAF6EA';
    ctx.fillRect(-barW * 0.5, -26, barW * remainRatio, 4);
    ctx.restore();
  }

  const list = st.skillVfxList || [];
  const vfxSkill = DiabloVfx.getShared();
  for (let i = 0; i < list.length; i += 1) {
    const fx = list[i];
    const ratio = clamp(fx.timer / Math.max(0.05, fx.duration || 0.45), 0, 1);
    const expand = 1 - ratio;
    ctx.save();
    ctx.globalAlpha = ratio;
    if (fx.type === 'fire_ring') {
      const r = (fx.radius || 96) * (0.35 + expand * 0.75);
      ctx.strokeStyle = 'rgba(255,128,42,.72)'; ctx.lineWidth = 3.2 * ratio + 1.2;
      ctx.beginPath(); ctx.ellipse(fx.x, fx.y, r, r * 0.78, 0, 0, Math.PI * 2); ctx.stroke();
      const fSz = Math.max(28, r * 0.48) * (0.65 + 0.35 * ratio);
      for (let k = 0; k < 6; k += 1) {
        const ang = k * 1.0472 + expand * 0.65;
        vfxSkill.spawnFlame(fx.x + Math.cos(ang) * r, fx.y + Math.sin(ang) * r * 0.78, 0, -28, fSz, 0.22, 0);
      }
      if (ratio > 0.65) vfxSkill.spawnSpark(fx.x, fx.y, (Math.cos(nowSec * 17 + i) * 44), -68, 9, 0.46, 0);
    } else if (fx.type === 'poison_ring' || fx.type === 'ice_ring') {
      const r = (fx.radius || 96) * (0.35 + expand * 0.75), isP = fx.type === 'poison_ring';
      ctx.strokeStyle = isP ? '#52e088' : '#70d6ff'; ctx.fillStyle = isP ? 'rgba(66,214,118,.22)' : 'rgba(112,214,255,.24)';
      ctx.lineWidth = 4 * ratio + 1.5; ctx.beginPath(); ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (fx.type === 'thunder_chain' && Array.isArray(fx.points) && fx.points.length > 1) {
      if (vfxSkill.bCount <= 0) {
        ctx.strokeStyle = '#e0b3ff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(fx.points[0].x, fx.points[0].y);
        for (let k = 1; k < fx.points.length; k += 1) {
          const p0 = fx.points[k - 1];
          const p1 = fx.points[k];
          const mx = (p0.x + p1.x) * 0.5 + (Math.random() - 0.5) * 26;
          const my = (p0.y + p1.y) * 0.5 + (Math.random() - 0.5) * 26;
          ctx.lineTo(mx, my);
          ctx.lineTo(p1.x, p1.y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffd84d';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    } else if (fx.type === 'levelup_ring') {
      const rOuter = (fx.radius || 112) * (0.28 + expand * 0.85);
      const rInner = rOuter * 0.68;
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 3.4 * ratio + 1.2;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, rInner, rInner * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#E8C57B';
      ctx.lineWidth = 2.2 * ratio + 0.8;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, rOuter, rOuter * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'arrow_rain') {
      const w = st.width || 390;
      const h = st.height || 844;
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 2.2;
      for (let a = 0; a < 22; a += 1) {
        const ax = ((a * 73 + expand * 120) % w);
        const ay = ((a * 57 + expand * h * 1.1) % (h * 0.8));
        ctx.beginPath();
        ctx.moveTo(ax + 12, ay - 36);
        ctx.lineTo(ax, ay);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function renderScreenHitEffects(ctx, screenFxList, w, h) {
  if (!ctx || !Array.isArray(screenFxList) || screenFxList.length === 0) return;
  for (let i = 0; i < screenFxList.length; i += 1) {
    const fx = screenFxList[i];
    const alpha = clamp(fx.timer / Math.max(0.1, fx.duration || 1.0), 0, 1);
    ctx.save();
    if (fx.type === 'bear_claw') {
      ctx.lineCap = 'round';
      for (let c = 0; c < 4; c += 1) {
        const o = (c - 1.5) * 30;
        const sx = w * 0.14 + o; const sy = h * 0.16; const cx = w * 0.52 + o * 0.55; const cy = h * 0.48; const ex = w * 0.86 + o * 0.4; const ey = h * 0.78;
        [[0.78, '#120806', 15, 3], [0.82, '#e6222c', 11.5, 0], [0.94, '#ffb830', 6.2, 0], [0.98, '#fffef2', 2.4, 0]].forEach(([a, col, lw, dy]) => {
          ctx.globalAlpha = alpha * a; ctx.strokeStyle = col; ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cx, cy + dy, ex, ey); ctx.stroke();
        });
      }
    } else if (fx.type === 'wolf_fang') {
      ctx.globalAlpha = alpha * 0.72;
      ctx.fillStyle = '#e53935';
      const fangs = [
        [w * 0.18, h * 0.16], [w * 0.30, h * 0.13], [w * 0.70, h * 0.13], [w * 0.82, h * 0.16],
        [w * 0.20, h * 0.82], [w * 0.34, h * 0.85], [w * 0.66, h * 0.85], [w * 0.80, h * 0.82]
      ];
      for (let k = 0; k < fangs.length; k += 1) {
        const pt = fangs[k];
        const dirY = pt[1] < h * 0.5 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(pt[0] - 8, pt[1]);
        ctx.lineTo(pt[0] + 8, pt[1]);
        ctx.lineTo(pt[0], pt[1] + dirY * 32);
        ctx.closePath();
        ctx.fill();
      }
    } else if (fx.type === 'frost_crack') {
      ctx.globalAlpha = alpha * 0.68;
      ctx.strokeStyle = '#80e5ff';
      ctx.lineWidth = 3.2;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = 'rgba(130, 224, 255, 0.26)';
      const corners = [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]];
      for (let c = 0; c < corners.length; c += 1) {
        const [cx, cy, sx, sy] = corners[c];
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + sx * 68, cy);
        ctx.lineTo(cx + sx * 24, cy + sy * 28);
        ctx.lineTo(cx, cy + sy * 78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (fx.type === 'poison_splat') {
      ctx.globalAlpha = alpha * 0.52;
      ctx.fillStyle = '#38d370';
      const blobs = [
        [24, h * 0.25, 30], [w - 26, h * 0.32, 34],
        [30, h * 0.68, 28], [w - 28, h * 0.72, 32],
        [w * 0.25, 22, 24], [w * 0.75, 24, 26]
      ];
      for (let b = 0; b < blobs.length; b += 1) {
        ctx.beginPath();
        ctx.arc(blobs[b][0], blobs[b][1], blobs[b][2], 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (fx.type === 'rock_crack') {
      ctx.globalAlpha = alpha * 0.72;
      ctx.strokeStyle = '#d8c4a0';
      ctx.lineWidth = 2.4;
      const origins = [[18, h * 0.22], [w - 18, h * 0.24], [22, h * 0.76], [w - 22, h * 0.74]];
      for (let o = 0; o < origins.length; o += 1) {
        const [ox, oy] = origins[o];
        for (let r = 0; r < 4; r += 1) {
          const ang = (ox < w * 0.5 ? 0 : Math.PI) + (r - 1.5) * 0.45;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + Math.cos(ang) * 32, oy + Math.sin(ang) * 28);
          ctx.lineTo(ox + Math.cos(ang + 0.18) * 64, oy + Math.sin(ang + 0.18) * 52);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
}

function renderReloadProgressBar(ctx, st, w, h, hudLayout) {
  if (!ctx || !st || !st.reloading) return;
  const dockY = (hudLayout && hudLayout.survivalDockY > 0) ? hudLayout.survivalDockY : (h - 210);
  const barW = Math.min(220, w - 90);
  const barH = 22;
  const barX = (w - barW) * 0.5;
  const barY = Math.max(90, dockY - 32);
  const prog = clamp(Number(st.reloadProgress) || 0, 0, 1);

  ctx.save();
  drawSafeRoundRect(ctx, barX, barY, barW, barH, 11, 'rgba(14, 18, 26, 0.92)', '#e6be74', 1.3);
  const gx = barX + barW * 0.65;
  const gw = barW * 0.20;
  ctx.fillStyle = st.reloadTapMissed ? 'rgba(140, 120, 80, 0.35)' : 'rgba(255, 216, 77, 0.68)';
  ctx.fillRect(gx, barY + 2, gw, barH - 4);
  const curX = barX + 4 + (barW - 8) * prog;
  ctx.fillStyle = (prog >= 0.65 && prog <= 0.85 && !st.reloadTapMissed) ? '#fff5a0' : '#ff8c42';
  ctx.fillRect(curX - 2.5, barY - 2, 5, barH + 4);

  ctx.fillStyle = '#fff4d4';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('探囊换箭 · 金区轻点妙手连珠', w * 0.5, barY + barH * 0.5);
  ctx.restore();
}

function renderTreasureChest(ctx, chest, nowSec) {
  if (!chest || !chest.active) return;
  const { x, y, state, timer } = chest;

  ctx.save();
  ctx.translate(x, y);

  if (state === 'shaking') {
    const shake = Math.sin(nowSec * 20) * 4;
    ctx.translate(shake, 0);
  } else if (state === 'glowing') {
    const alpha = (Math.sin(nowSec * 10) + 1) * 0.5;
    ctx.fillStyle = `rgba(255, 212, 92, ${alpha * 0.3})`;
    ctx.beginPath();
    ctx.arc(0, 0, 80, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#5d4037';
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.rect(-40, -30, 80, 60);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffd84d';
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function renderLegendaryColumn(ctx, x, y, nowSec) {
  if (DiabloVfx.getShared().renderLootAura(ctx, x, y, nowSec || 0, 1.0, 1.0, false)) return;
  ctx.save();
  ctx.translate(x, y);

  ctx.rotate(nowSec);
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.stroke();

  const grad = ctx.createLinearGradient(0, 0, 0, -400);
  grad.addColorStop(0, 'rgba(212, 155, 56, 0.5)');
  grad.addColorStop(1, 'rgba(212, 155, 56, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-30, -400, 60, 400);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(-5, -400, 10, 400);

  ctx.restore();
}

function renderFrostTelegraphs(ctx, list, t) {
  if (!ctx || !Array.isArray(list) || !list.length) return;
  list.forEach((tg) => {
    const p = clamp(Number(tg.progress) || 0, 0, 1), a = 0.35 + 0.6 * p, r = 20 - 5 * p + Math.sin((t || 0) * 18) * 1.5;
    ctx.save();
    ctx.strokeStyle = `rgba(116,224,255,${(a * 0.32).toFixed(2)})`; ctx.lineWidth = 14 + p * 6;
    ctx.beginPath(); ctx.moveTo(tg.startX, tg.startY); ctx.lineTo(tg.targetX, tg.targetY); ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([8, 6]);
    ctx.strokeStyle = `rgba(186,246,255,${a.toFixed(2)})`; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(tg.startX, tg.startY); ctx.lineTo(tg.targetX, tg.targetY); ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([]);
    ctx.fillStyle = `rgba(110,222,255,${(0.18 + 0.25 * p).toFixed(2)})`; ctx.strokeStyle = `rgba(220,252,255,${a.toFixed(2)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(tg.targetX, tg.targetY, r * 1.18, r * 0.56, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  });
}
function renderPlayerMoveCircle(ctx, st, t) {
  if (!ctx || !st) return;
  const w = st.width || 390, h = st.height || 844, ry = Math.round(Math.min(h * 0.72, (st.safeFloorY || (h - 34)) - 92));
  const px = typeof st.playerPosX === 'number' ? st.playerPosX : w * 0.5;
  const d = Boolean((st.frostTelegraphs && st.frostTelegraphs.length) || (st.enemyProjectiles && st.enemyProjectiles.length));
  const pu = 0.5 + 0.5 * Math.sin((t || 0) * (d ? 9 : 3.6));
  ctx.save();
  (st.playerMoveTrail || []).forEach((tr) => { ctx.fillStyle = `rgba(122,240,222,${(clamp(tr.timer / 0.22, 0, 1) * 0.34).toFixed(2)})`; ctx.beginPath(); ctx.ellipse(tr.x, ry, 22, 10, 0, 0, Math.PI * 2); ctx.fill(); });
  if (ctx.setLineDash) ctx.setLineDash([6, 5]);
  ctx.strokeStyle = d ? `rgba(126,242,255,${(0.55 + 0.35 * pu).toFixed(2)})` : 'rgba(138,224,198,0.38)'; ctx.lineWidth = d ? 2.2 : 1.4;
  ctx.beginPath(); ctx.ellipse(w * 0.5, ry, (w - 92) * 0.5, 19, 0, 0, Math.PI * 2); ctx.stroke();
  if (ctx.setLineDash) ctx.setLineDash([]);
  ctx.fillStyle = d ? 'rgba(92,232,248,0.22)' : 'rgba(124,226,194,0.16)'; ctx.strokeStyle = d ? '#9ef5ff' : '#8de8c8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(px, ry, 27, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (d) { ctx.fillStyle = '#d4fbff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('点按移动圈横移闪避', w * 0.5, ry + 25); }
  ctx.restore();
}
function renderPlayerMeleeSlash(ctx, st) {
  if (!ctx || !st || !st.playerMeleeAction) return;
  const a = st.playerMeleeAction, hv = a.moveKind === 'heavy' || a.moveKind === 'slam', pr = clamp(a.elapsed / Math.max(0.05, a.totalDuration || 0.42), 0, 1);
  ctx.save();
  (a.afterimages || []).forEach((g, i) => {
    ctx.fillStyle = (hv ? 'rgba(255,138,62,' : 'rgba(88,226,198,') + (clamp(1 - pr * 1.4, 0, 0.65) * ((i + 1) / a.afterimages.length)).toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(g.x, g.y, 16, 28, 0, 0, Math.PI * 2); ctx.fill();
  });
  if (a.phase === 'windup') {
    const wp = clamp(a.phaseTimer / 0.06, 0, 1);
    ctx.strokeStyle = (hv ? 'rgba(255,192,72,' : 'rgba(130,248,228,') + (0.85 * wp).toFixed(2) + ')';
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(a.startX, a.startY - 12, 18 + wp * 14, 0, Math.PI * 2); ctx.stroke();
  } else if (a.phase === 'slash' || a.phase === 'recover') {
    const sp = a.phase === 'slash' ? clamp(a.phaseTimer / 0.14, 0, 1) : 1, fd = a.phase === 'recover' ? clamp(1 - a.phaseTimer / 0.12, 0, 1) : 1;
    ctx.lineCap = 'round';
    if (a.moveKind === 'thrust') {
      [[14, '54,222,196', 0.52], [6.5, '220,246,255', 0.9], [2.6, '255,255,255', 1]].forEach(([lw, rgb, al]) => { ctx.strokeStyle = `rgba(${rgb},${(al * fd).toFixed(2)})`; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(a.startX, a.startY); ctx.lineTo(a.targetX, a.targetY); ctx.stroke(); });
    } else {
      const r = hv ? 88 : 72, fl = (a.comboStep % 2 === 1) ? -1 : 1, a0 = fl > 0 ? -Math.PI * 0.92 : -Math.PI * 0.08, a1 = a0 + fl * Math.PI * 0.86 * sp;
      (hv ? [[22, '242,62,34', 0.68], [11, '255,198,62', 0.94], [4, '255,254,246', 1]] : [[16, '48,218,182', 0.58], [8, '210,232,246', 0.92], [3, '255,254,246', 1]]).forEach(([lw, rgb, al]) => { ctx.strokeStyle = `rgba(${rgb},${(al * fd).toFixed(2)})`; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(a.targetX, a.targetY + 20, r, a0, a1, fl < 0); ctx.stroke(); });
      if (hv) { ctx.strokeStyle = `rgba(28,16,12,${(0.82 * fd).toFixed(2)})`; ctx.lineWidth = 3.2; for (let k = 0; k < 5; k += 1) { const ang = -Math.PI * 0.85 + k * 0.42; ctx.beginPath(); ctx.moveTo(a.targetX, a.targetY + 12); ctx.lineTo(a.targetX + Math.cos(ang) * 44, a.targetY + 12 + Math.sin(ang) * 26); ctx.stroke(); } }
    }
  }
  ctx.restore();
}

function renderTenTickWhiteXpBar(ctx, w, h, safeBottom, xpState) {
  if (!ctx) return null;
  const st = xpState || {};
  const width = Number(w) || 390;
  const height = Number(h) || 844;
  const sb = Math.max(0, Number(safeBottom) || 0);
  const level = Math.max(1, Math.floor(Number(st.level) || 1));
  const expReq = Math.max(1, Math.floor(Number(st.expRequired) || 100));
  const expCur = clamp(Math.floor(Number(st.exp) || 0), 0, expReq);
  const ratio = level >= 60 ? 1 : clamp(expCur / expReq, 0, 1);

  const barW = Math.min(276, Math.max(180, width - 84));
  const grooveH = 9;
  const innerBarH = 5; // 4px~6px 象牙纯白发光细长条
  const barX = Math.round((width - barW) * 0.5);
  const grooveY = Math.round(height - Math.max(6, Math.min(18, sb > 10 ? sb - 14 : 6)) - grooveH);
  const innerY = grooveY + 2;

  ctx.save();
  // 深色石质凹槽
  ctx.fillStyle = '#090B10';
  ctx.fillRect(barX - 2, grooveY, barW + 4, grooveH);
  ctx.strokeStyle = '#3C3A34';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX - 2 + 0.5, grooveY + 0.5, barW + 3, grooveH - 1);

  // 象牙纯白发光细长条（0-GC 纯色双层光晕）
  if (ratio > 0) {
    const fillW = Math.max(2, Math.round(barW * ratio));
    ctx.fillStyle = 'rgba(255, 250, 232, 0.32)';
    ctx.fillRect(barX, innerY - 1, fillW, innerBarH + 2);
    ctx.fillStyle = '#FAF6EA';
    ctx.fillRect(barX, innerY, fillW, innerBarH);
  }

  // 正上方等距 9 道暗色竖向刻度线，将其均分为 10 小格（每格 10%）
  ctx.fillStyle = '#121318';
  for (let ti = 1; ti <= 9; ti += 1) {
    const tx = Math.round(barX + (barW * ti) / 10);
    ctx.fillRect(tx, grooveY + 1, 1.4, grooveH - 2);
  }

  // 战斗中升级非阻塞提示：左下暗红属性 + 角标、右下暗红技艺 + 角标
  if (st.inCombat) {
    const nowSec = Number(st.clockSec) || (Date.now() * 0.001);
    const pulseA = 0.76 + 0.24 * (0.5 + 0.5 * Math.sin(nowSec * 5.2));
    if ((Number(st.unspentAttrPoints) || 0) > 0) {
      ctx.globalAlpha = pulseA;
      drawSafeRoundRect(ctx, barX - 28, grooveY - 5, 22, 16, 4, '#6E1616', '#E8C06E', 1.1);
      ctx.fillStyle = '#FFE89E';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', barX - 17, grooveY + 3.2);
      ctx.globalAlpha = 1;
    }
    if ((Number(st.unspentSkillPoints) || 0) > 0) {
      ctx.globalAlpha = pulseA;
      drawSafeRoundRect(ctx, barX + barW + 6, grooveY - 5, 22, 16, 4, '#6E1616', '#E8C06E', 1.1);
      ctx.fillStyle = '#FFE89E';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', barX + barW + 17, grooveY + 3.2);
      ctx.globalAlpha = 1;
    }
  }

  // 轻触弹出纯中文数值气泡
  if ((Number(st.bubbleTimer) || 0) > 0) {
    const pctInt = level >= 60 ? 100 : Math.floor(ratio * 100);
    const bubbleTxt = level >= 60
      ? `满级 ${level}级 · 秘境巅峰历练中`
      : `${level}级 · 当前经验 ${expCur}/${expReq}（${pctInt}%）`;
    ctx.font = 'bold 10px sans-serif';
    const tw = typeof ctx.measureText === 'function' ? ctx.measureText(bubbleTxt).width : (bubbleTxt.length * 10);
    const bw = Math.min(width - 24, Math.max(146, Math.ceil(tw + 20)));
    const bh = 22;
    const bx = Math.round((width - bw) * 0.5);
    const by = Math.max(96, grooveY - bh - 6);
    drawSafeRoundRect(ctx, bx, by, bw, bh, 7, 'rgba(14, 14, 18, 0.95)', '#D8AE5E', 1.1);
    ctx.fillStyle = '#FAF3E0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bubbleTxt, bx + bw * 0.5, by + bh * 0.5 + 0.5, bw - 12);
  }

  ctx.restore();
  return { x: barX - 6, y: grooveY - 8, w: barW + 12, h: grooveH + 16 };
}

module.exports = {
  computeLivingTransform,
  renderSceneBackground,
  renderWindVane,
  renderMonsterEntity,
  renderBossEntity,
  renderTowerBattleOverlays,
  renderLegendarySkyBeams,
  renderForegroundCombat,
  renderPlayerSurvivalDock,
  renderStereoProjectiles,
  renderProjectileInterceptRings,
  renderWarSoulAndSkillVfx,
  renderScreenHitEffects,
  renderReloadProgressBar,
  renderTreasureChest,
  renderLegendaryColumn,
  renderFrostTelegraphs,
  renderPlayerMoveCircle,
  renderPlayerMeleeSlash,
  renderTenTickWhiteXpBar
};
