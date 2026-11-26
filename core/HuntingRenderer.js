const LootEngine = require('./LootEngine');
const PlatformAdapter = require('./PlatformAdapter');
const AssetManifest = require('./AssetManifest');
const AssetLoader = require('./AssetLoader');
const Ballistics = require('./Ballistics');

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

/**
 * 计算实体脚底锚点正弦呼吸缩放 + 受击弹性挤压恢复（1.12x 横 / 0.88x 纵）
 */
function computeLivingTransform(entity, nowSec) {
  const t = typeof nowSec === 'number' ? nowSec : ((entity && entity.animPhase) || 0);
  const omega = (entity && entity.breathOmega) || 2.8;
  const phase = (entity && entity.breathPhase) || 0;
  let scaleX = 1.0;
  let scaleY = 1.0 + 0.024 * Math.sin(t * omega + phase);

  if (entity && entity.hitSquashTimer > 0) {
    const dur = entity.hitSquashDuration || 0.16;
    const ratio = clamp(entity.hitSquashTimer / Math.max(0.01, dur), 0, 1);
    // 阻尼弹性挤压：受击瞬间横向 1.12x、纵向 0.88x，随后回弹归 1
    const squash = Math.sin(ratio * Math.PI * 0.5);
    scaleX *= 1.0 + 0.12 * squash;
    scaleY *= 1.0 - 0.12 * squash;
  }
  return { scaleX, scaleY };
}

/**
 * 2.5D 三层景深视差背景（远景 0.15x / 中景 0.45x / 近景 1.0x）+ 边缘 0.42 径向暗角 + 24 颗零 GC 环境微粒子池
 */
function renderSceneBackground(ctx, actCfg, envState, w, h, canvasNode, aimState, ambientPool) {
  const pal = (actCfg && actCfg.palette) || {
    skyTop: '#0d1b1e',
    skyBottom: '#213c38',
    farRidge: '#162c29',
    midForest: '#122421',
    nearGround: '#0b1715',
    fogColor: 'rgba(198, 226, 210, 0.14)',
    sunBeamColor: 'rgba(255, 221, 148, 0.13)',
    accent: '#8bd4a6'
  };
  const t = (envState && envState.clock) || 0;
  const themeId = (actCfg && actCfg.parallaxTheme) || (actCfg && actCfg.id) || 'forest_mist';

  // 计算准星相对屏幕中心的横向归一化偏移（-1 ~ +1），驱动三层 2.5D 视差偏移
  let normX = 0;
  if (aimState && aimState.isAiming && w > 0) {
    normX = clamp((aimState.crosshairX - w * 0.5) / (w * 0.5), -1, 1);
  } else if (envState && typeof envState.parallaxNormX === 'number') {
    normX = clamp(envState.parallaxNormX, -1, 1);
  } else {
    normX = Math.sin(t * 0.25) * 0.12;
  }
  const maxParallaxShift = 28;
  const farShiftX = -normX * maxParallaxShift * 0.15;
  const midShiftX = -normX * maxParallaxShift * 0.45;
  const nearShiftX = -normX * maxParallaxShift * 1.0;

  const layers = AssetLoader.resolveParallaxLayers(canvasNode, themeId);
  if (layers && layers.far) {
    // 离屏三层视差 + 暗角合成缓存：准星位移离散分桶，每帧仅 1 次 drawImage 保障真机 60 FPS
    const shiftBucket = Math.round(normX * 24);
    const readyMask = (layers.far ? 1 : 0) | (layers.mid ? 2 : 0) | (layers.near ? 4 : 0);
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
        if (layers.mid) {
          const padMid = 26;
          octx.drawImage(layers.mid, -padMid + midShiftX, 0, cw + padMid * 2, ch);
        }
        if (layers.near) {
          const padNear = 36;
          octx.drawImage(layers.near, -padNear + nearShiftX, 0, cw + padNear * 2, ch);
        }
        const vig = AssetLoader.getVignetteOverlay(cw, ch, 0.42);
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
      if (layers.mid) {
        const padMid = 26;
        ctx.drawImage(layers.mid, -padMid + midShiftX, 0, w + padMid * 2, h);
      }
      if (layers.near) {
        const padNear = 36;
        ctx.drawImage(layers.near, -padNear + nearShiftX, 0, w + padNear * 2, h);
      }
      const vig = AssetLoader.getVignetteOverlay(w, h, 0.42);
      if (vig) {
        ctx.drawImage(vig, 0, 0, w, h);
      }
    }
  } else {
    // 贴图尚在解码帧时的纯矢量三层景深平滑兜底
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = pal.farRidge;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.46);
    for (let x = -40; x <= w + 40; x += 45) {
      const peak = Math.sin((x - farShiftX) * 0.014 + 0.5) * 34 + 34;
      ctx.lineTo(x, h * 0.38 - peak);
    }
    ctx.lineTo(w + 40, h * 0.65);
    ctx.lineTo(-40, h * 0.65);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.midForest;
    for (let i = 0; i < 8; i += 1) {
      const tx = (w / 7) * i + midShiftX;
      const baseH = h * 0.50 + (i % 2) * 14;
      const treeH = 58 + (i % 3) * 20;
      ctx.beginPath();
      ctx.moveTo(tx, baseH - treeH);
      ctx.lineTo(tx - 24, baseH);
      ctx.lineTo(tx + 24, baseH);
      ctx.closePath();
      ctx.fill();
    }

    const groundGrad = ctx.createLinearGradient(0, h * 0.46, 0, h);
    groundGrad.addColorStop(0, pal.midForest);
    groundGrad.addColorStop(1, pal.nearGround);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, h * 0.48, w, h * 0.52);
  }

  // 幕次环境微粒子池（上限 24 颗，零 GC，lighter 混合：青丘流萤 / 昆仑风雪冰晶 / 通天塔暗红余烬）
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
      const a = clamp((p.alpha || 0.65) * pulse, 0.08, 0.92);
      if (themeId === 'snow_peak' || themeId === 'act2') {
        // 昆仑冰原风雪冰晶
        ctx.strokeStyle = `rgba(215, 240, 255, ${a.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, (p.size || 2.2) * 0.65);
        const windDx = ((envState && envState.windForce) || 0.4) * 7;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + windDx, p.y + 6);
        ctx.stroke();
      } else if (themeId === 'tower_throne' || themeId === 'tower' || themeId === 'shennong_gorge' || themeId === 'act3') {
        // 通天塔 / 幽冥焦土升腾暗红余烬
        const r = Math.max(1.4, p.size || 2.4);
        ctx.fillStyle = i % 3 === 0
          ? `rgba(255, 198, 92, ${a.toFixed(3)})`
          : `rgba(255, 88, 56, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 青丘密林柔和流萤
        const r = Math.max(1.5, p.size || 2.5);
        ctx.fillStyle = `rgba(178, 255, 168, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 252, 210, ${(a * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 矢量兜底分支或无离屏缓存时补绘 0.42 径向暗角聚光遮罩（已缓存合成时免二次叠绘）
  if (!(layers && layers.far && _parallaxCompositeCache.canvas)) {
    const vignette = AssetLoader.getVignetteOverlay(w, h, 0.42);
    if (vignette) {
      ctx.drawImage(vignette, 0, 0, w, h);
    } else if (typeof ctx.createRadialGradient === 'function') {
      ctx.save();
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.28, w * 0.5, h * 0.46, Math.hypot(w * 0.55, h * 0.58));
      grad.addColorStop(0, 'rgba(6, 7, 10, 0)');
      grad.addColorStop(1, 'rgba(4, 5, 8, 0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

/**
 * 顶部国风风向标与横风读数
 */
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

/**
 * 渲染常规/精英猎物（WebP 实图 + 脚底正弦呼吸 + 离屏 75ms 白闪 + 1.12x/0.88x 弹性挤压 + 校准弱点框）
 */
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

  // 脚底投影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, calib.drawW * 0.36, 6 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  // 精英怪或奇珍赤狸琥珀灵光底环
  if (m.isElite || m.isTreasure) {
    ctx.strokeStyle = m.isTreasure ? 'rgba(255, 168, 72, 0.85)' : 'rgba(218, 174, 82, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, calib.drawW * 0.44, 9 * sc, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 脚底锚点锁定呼吸与受击弹性挤压
  ctx.scale((m.dir < 0 ? -1 : 1) * tr.scaleX, tr.scaleY);

  const drawX = -calib.drawW * calib.anchorX;
  const drawY = -calib.drawH * calib.anchorY;
  if (sprite) {
    ctx.drawImage(sprite, drawX, drawY, calib.drawW, calib.drawH);
    // 75ms 离屏纯白剪影白闪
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

  // 校准后的解剖要害红圈（根据新 WebP 宽高比与朝向精准标定）
  const wx = m.x + calib.weakspotRect.offsetX * (m.dir < 0 ? -1 : 1);
  const wy = footY + calib.weakspotRect.offsetY;
  const wRad = calib.weakspotRect.radius * (weakScale || 1);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 86, 72, 0.88)';
  ctx.fillStyle = 'rgba(255, 64, 52, 0.20)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(wx, wy, wRad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 头顶气血条（精英怪或受伤后显示）
  if (m.hp < m.maxHp || m.isElite || m.isTreasure) {
    const bw = Math.max(38, calib.drawW * 0.56);
    const bx = m.x - bw * 0.5;
    const by = footY - calib.drawH - 12;
    ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
    ctx.fillRect(bx, by, bw, 5);
    ctx.fillStyle = m.isElite ? '#ffb703' : '#ef5350';
    ctx.fillRect(bx, by, bw * clamp(m.hp / Math.max(1, m.maxHp), 0, 1), 5);
  }
  ctx.restore();
}

/**
 * 渲染镇关首领、五凶首领、【吞天饕餮·太虚真身】与【太虚幻身】（0.88 透明度 + #9B6BFF 幽紫描边）
 */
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

  // 脚底重影
  ctx.fillStyle = isClone ? 'rgba(112, 62, 198, 0.44)' : 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 4, calib.drawW * 0.42, 11 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  // 太虚幻身专属 #9B6BFF 幽紫描边光阵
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

  // 赤炎·祸斗兽王烈焰护盾（180 气血）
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
    // 护盾弧形能量槽
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -calib.drawH * 0.46, Math.max(calib.drawW, calib.drawH) * 0.52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * shRatio);
    ctx.stroke();
    ctx.restore();
  }

  // 幻身破碎·真身反噬僵直金紫震裂环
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

  // 脚底锚点正弦呼吸 + 受击弹性挤压
  ctx.save();
  ctx.scale(tr.scaleX, tr.scaleY);
  const drawX = -calib.drawW * calib.anchorX;
  const drawY = -calib.drawH * calib.anchorY;
  if (sprite) {
    if (isClone) {
      // #9B6BFF 幽紫描边叠影
      ctx.shadowColor = '#9B6BFF';
      ctx.shadowBlur = 16;
    }
    ctx.drawImage(sprite, drawX, drawY, calib.drawW, calib.drawH);
    ctx.shadowBlur = 0;

    // 75ms 离屏白闪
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

  // 二阶段饕餮噬灵旋涡视觉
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

  // 弱点红圈 + 首领蓄力大招前摇收缩暗金锁死环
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

  // 首领蓄力大招前摇：收缩暗金锁死环
  if (boss.phase === 'telegraph' && boss.phaseDuration > 0) {
    const remainRatio = clamp(boss.phaseTimer / boss.phaseDuration, 0, 1);
    const lockRingR = wRad * (1.08 + remainRatio * 1.35);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(wx, wy, lockRingR, 0, Math.PI * 2);
    ctx.stroke();

    // 暗金锁死环四角卡扣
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

  // 第二弱点红圈
  if (boss.secondWeakActive) {
    ctx.beginPath();
    ctx.arc(boss.x + boss.secondWeakX * sc, boss.y + boss.secondWeakY * sc, wRad * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 头顶铭牌（幻身标识 / 预警提示 / 护盾值）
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

  // 赤焰巨野人飞石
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

/**
 * 渲染通天塔专属战场实体：远景督战饕餮、混沌迟缓阵阵眼、玄冰寒潮冰晶核、幽冥触须、妖火弹幕、地面箭袋
 */
function renderTowerBattleOverlays(ctx, st, canvasNode, nowSec) {
  if (!ctx || !st) return;

  // 1. 第 10 层阶段一：远景【吞天饕餮·太虚真身】王座督战剪影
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

  // 2. 混沌迟缓阵阵眼（45 气血，一箭射爆解除）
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

  // 3. 玄冰寒潮与可射爆冰晶核（50 气血）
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

  // 4. 地面钻出的 3 根幽冥触须（每根 35 气血，射断掉落玄灵箭袋）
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

  // 5. 真假双王同步妖火弹幕
  const fireballs = st.enemyProjectiles || [];
  for (let i = 0; i < fireballs.length; i += 1) {
    const fb = fireballs[i];
    if (!fb || !fb.active) continue;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = fb.fromClone ? 'rgba(155, 107, 255, 0.85)' : 'rgba(255, 108, 48, 0.88)';
    ctx.beginPath();
    ctx.arc(fb.x, fb.y, fb.radius || 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5d6';
    ctx.beginPath();
    ctx.arc(fb.x, fb.y, (fb.radius || 9) * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. 地面掉落【兽皮箭袋 / 玄灵箭袋】图标（带自动吸附光环）
  const quivers = st.quiverDrops || [];
  for (let i = 0; i < quivers.length; i += 1) {
    const q = quivers[i];
    if (!q || q.collected) continue;
    const isSpirit = q.kind === 'spirit';
    const iconKey = isSpirit ? 'icon_quiver_spirit' : 'icon_quiver_leather';
    const iconImg = AssetLoader.resolveSprite(canvasNode, iconKey);
    const bob = Math.sin(nowSec * 5.2 + i) * 4;
    const sz = 36;
    ctx.save();
    ctx.translate(q.x, q.y + bob);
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

/**
 * 暗金传奇掉落「通天光束」纯 Canvas 2D 特效（完整保留 v1.0.2 三层通天光束）
 */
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

/**
 * 渲染前景战斗层：通天光束、飞行羽箭、受击粒子、伤害飘字、主角微倾 -4° 蓄力张力持弓与高对比国风准心
 * 同时兼容两种调用签名：(ctx, st, w, h, canvasNode) 与 (ctx, pools, aim, w, h, nowSec, canvasNode, extraCombat)
 */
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

  // 1. 飞行羽箭（含破甲灵箭金紫流光与三连贯月灵矢）
  const arrows = pools.arrowPool.getActiveList();
  for (let i = 0; i < arrows.length; i += 1) {
    const a = arrows[i];
    if (a.resolved) continue;
    ctx.save();
    ctx.translate(a.curX, a.curY);
    ctx.rotate(a.angle + Math.PI / 2);
    ctx.scale(a.scale || 1, a.scale || 1);

    // 暗金/灵矢拖尾光迹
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

  // 2. 受击粒子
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

  // 3. 伤害飘字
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

  // 4. 底部主角猎手脚底呼吸与满蓄力微倾 -4° + 第一人称持弓流光渐变
  const bowX = w * 0.5;
  const bowY = h - 54;
  const fullReady = aim && aim.isAiming && aim.chargeRatio >= 0.95;
  const breathY = 1 + 0.024 * Math.sin((nowSec || 0) * 2.6);
  const fullTiltRad = fullReady ? (-4 * Math.PI / 180) : 0;

  // 左下角主角猎手缩影立绘（脚底正弦呼吸 + 满蓄力微倾 -4°）
  const hunterSprite = AssetLoader.resolveSprite(canvasNode, 'hero_hunter');
  if (hunterSprite) {
    ctx.save();
    const hx = 44;
    const hy = h - 18;
    ctx.translate(hx, hy);
    ctx.rotate(fullTiltRad);
    ctx.scale(1, breathY);
    ctx.globalAlpha = 0.88;
    ctx.drawImage(hunterSprite, -34, -72, 68, 72);
    if (fullReady) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255, 214, 102, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -38, 36, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 第一人称持弓（紧随准星旋转 + 满蓄力 -4° 蓄劲微倾 + 弓身流光渐变）
  const aimAngle = (aim && aim.isAiming)
    ? Math.atan2(aim.crosshairY - bowY, aim.crosshairX - bowX)
    : -Math.PI / 2;
  const pull = (aim && aim.isAiming) ? (aim.chargeRatio || 0) * 18 : 0;
  const bowSprite = AssetLoader.resolveSprite(canvasNode, 'bow_fp');

  ctx.save();
  ctx.translate(bowX, bowY);
  ctx.rotate(aimAngle + Math.PI / 2 + fullTiltRad);
  ctx.scale(1, breathY);

  if (bowSprite) {
    const bw = 96;
    const bh = 148;
    ctx.drawImage(bowSprite, -bw * 0.5, -bh * 0.58 + pull * 0.3, bw, bh);
    if (fullReady) {
      // 满蓄力弓身流光渐变
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flowShift = ((nowSec || 0) * 120) % bh;
      const bowGlow = ctx.createLinearGradient(0, -bh * 0.55 + flowShift * 0.4, 0, bh * 0.35);
      bowGlow.addColorStop(0, 'rgba(255, 214, 102, 0)');
      bowGlow.addColorStop(0.5, 'rgba(255, 236, 152, 0.55)');
      bowGlow.addColorStop(1, 'rgba(255, 168, 62, 0)');
      ctx.strokeStyle = bowGlow;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 6 + pull * 0.25, 42, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    ctx.strokeStyle = fullReady ? '#ffd166' : '#c69352';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 12, 42, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();
  }

  // 弓弦与搭箭
  ctx.strokeStyle = fullReady ? '#ffe89a' : 'rgba(240, 224, 196, 0.86)';
  ctx.lineWidth = fullReady ? 2.4 : 1.7;
  ctx.beginPath();
  ctx.moveTo(-34, -8);
  ctx.lineTo(0, 12 + pull);
  ctx.lineTo(34, -8);
  ctx.stroke();

  if (aim && aim.isAiming) {
    const isTriple = Boolean(extraCombat && extraCombat.tripleVolleyTimer > 0);
    ctx.strokeStyle = isTriple ? '#d8b4fe' : '#f0dec0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 10 + pull);
    ctx.lineTo(0, -36 + pull * 0.35);
    ctx.stroke();

    ctx.fillStyle = fullReady ? '#ffd166' : '#d8e6f2';
    ctx.beginPath();
    ctx.moveTo(0, -44 + pull * 0.35);
    ctx.lineTo(-4.5, -33 + pull * 0.35);
    ctx.lineTo(4.5, -33 + pull * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 5. 高对比度双环国风十字准心 + 7 枚渐隐弹道预测点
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

module.exports = {
  computeLivingTransform,
  renderSceneBackground,
  renderWindVane,
  renderMonsterEntity,
  renderBossEntity,
  renderTowerBattleOverlays,
  renderLegendarySkyBeams,
  renderForegroundCombat
};
