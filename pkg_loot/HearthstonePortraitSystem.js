/**
 * pkg_loot/HearthstonePortraitSystem.js
 * 《山海猎魂录》零穿帮整图情景立绘、边框光效联动、实战破招传音与眼神 Cut-in 引擎
 * 特性：
 * - 彻底废弃局部五官矩形贴片与头肩横切缝，改用高精整图状态切换（零人中黑线、零耳侧白斑、零锁骨横缝）
 * - 独立分包按需加载（0 KB 主包增量）+ 主包立绘首帧瞬时兜底 + iOS WebP 解码异常程序化轮廓兜底
 * - WeakMap 渐变缓存与对象复用（60fps 稳态零 GC）
 * - 秦烈实战实时情景驱动（常态沉稳 / 满弦怒目+金焰框 / 咬牙重创+暗红裂纹脉动 / 破甲诛邪1.2s高光战吼气泡）
 * - 司巫·沈清茗双实战情景驱动（战斗残血/首领大招右上1.5s半透明破招传音条 + 营地药圃治疗前关切/满血展颜切换）
 */
const PlatformAdapter = require('../core/PlatformAdapter');
const AudioManager = require('../core/AudioManager');

const CUTIN_DURATION_SEC = 0.85;
const CUTIN_PHASE_IN_SEC = 0.16;
const CUTIN_PHASE_HOLD_END_SEC = 0.62;
const CUTIN_GLIDE_PX = 18;
const GUIDE_WHISPER_DURATION_SEC = 1.5;
const HERO_HIT_GRIT_SEC = 0.8;
const HERO_WARCRY_SEC = 1.2;

const PORTRAIT_SPECS = Object.freeze({
  hero_qin: {
    id: 'hero_qin',
    name: '秦烈',
    title: '秦风弓将 · 明光镇岳',
    masterPath: 'pkg_loot/images/portraits/hero_qin_master.webp',
    statePaths: Object.freeze({
      idle: 'pkg_loot/images/portraits/hero_qin_master.webp',
      focus: 'pkg_loot/images/portraits/hero_qin_focus.webp',
      grit: 'pkg_loot/images/portraits/hero_qin_grit.webp',
      warcry: 'pkg_loot/images/portraits/hero_qin_focus.webp'
    }),
    fallbackMainPath: 'assets_main/art/hero_hunter.webp',
    cutinEyesPath: 'pkg_loot/images/portraits/hero_cutin_eyes.webp',
    states: Object.freeze(['idle', 'focus', 'grit', 'warcry']),
    stateLabels: Object.freeze({
      idle: '常态沉稳',
      focus: '满弦怒目',
      grit: '咬牙重创',
      warcry: '高光战吼'
    }),
    shortLabels: Object.freeze({
      idle: '沉稳',
      focus: '满弦',
      grit: '重创',
      warcry: '战吼'
    }),
    archCutNormY: 0.25,
    accent: '#e8b34f',
    particleColor: '#ffd274',
    bgTop: '#4c3219',
    bgMid: '#26180f',
    bgBot: '#160e09'
  },
  guide_shen: {
    id: 'guide_shen',
    name: '沈清茗',
    title: '青松司巫 · 悬壶济世',
    masterPath: 'pkg_loot/images/portraits/guide_shen_master.webp',
    statePaths: Object.freeze({
      idle: 'pkg_loot/images/portraits/guide_shen_master.webp',
      solemn: 'pkg_loot/images/portraits/guide_shen_solemn.webp'
    }),
    fallbackMainPath: 'assets_main/art/npc_qinji.webp',
    states: Object.freeze(['idle', 'solemn']),
    stateLabels: Object.freeze({
      idle: '温润展颜',
      solemn: '凝重关切'
    }),
    shortLabels: Object.freeze({
      idle: '展颜',
      solemn: '关切'
    }),
    archCutNormY: 0.20,
    accent: '#5ce0c4',
    particleColor: '#7cf0d6',
    bgTop: '#1a4942',
    bgMid: '#112a27',
    bgBot: '#0b1817'
  }
});

const spriteCache = Object.create(null);
const gradientCache = typeof WeakMap === 'function' ? new WeakMap() : null;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function getCachedGradient(ctx, key, factory) {
  if (!gradientCache || !ctx || typeof ctx !== 'object') return factory();
  let map = gradientCache.get(ctx);
  if (!map) {
    map = Object.create(null);
    gradientCache.set(ctx, map);
  }
  if (!map[key]) {
    if (Object.keys(map).length >= 64) {
      map = Object.create(null);
      gradientCache.set(ctx, map);
    }
    map[key] = factory();
  }
  return map[key];
}

function resetFailedSprites() {
  const keys = Object.keys(spriteCache);
  for (let i = 0; i < keys.length; i += 1) {
    const rec = spriteCache[keys[i]];
    if (rec && (rec.status === 'failed' || !rec.loaded)) {
      delete spriteCache[keys[i]];
    }
  }
}

function getSpriteStatus(path) {
  const rec = spriteCache[path];
  return rec ? rec.status : 'idle';
}

function resolveSprite(canvas, path) {
  if (!path) return null;
  const existing = spriteCache[path];
  if (existing) {
    if (existing.loaded && existing.img && (existing.img.naturalWidth || existing.img.width) > 0) {
      return existing.img;
    }
    if (existing.status === 'loading') return null;
    const now = Date.now();
    if ((existing.retries || 0) >= 2 || (now - (existing.lastAttemptMs || 0)) < 1200) {
      return null;
    }
  }
  const img = PlatformAdapter.createImage(canvas);
  if (!img) return null;
  const retries = existing ? ((existing.retries || 0) + 1) : 0;
  const rec = {
    status: 'loading',
    loaded: false,
    failed: false,
    img: null,
    retries,
    lastAttemptMs: Date.now()
  };
  spriteCache[path] = rec;
  try {
    img.onload = () => {
      if ((img.naturalWidth || img.width) > 0) {
        rec.img = img;
        rec.loaded = true;
        rec.failed = false;
        rec.status = 'loaded';
      } else {
        rec.loaded = false;
        rec.failed = true;
        rec.status = 'failed';
      }
    };
    img.onerror = () => {
      rec.failed = true;
      rec.loaded = false;
      rec.status = 'failed';
    };
    img.src = path;
  } catch (e) {
    rec.failed = true;
    rec.loaded = false;
    rec.status = 'failed';
  }
  return null;
}

function preloadPortraits(canvas) {
  const keys = Object.keys(PORTRAIT_SPECS);
  for (let i = 0; i < keys.length; i += 1) {
    const sp = PORTRAIT_SPECS[keys[i]];
    const stPaths = sp.statePaths || {};
    const pKeys = Object.keys(stPaths);
    for (let j = 0; j < pKeys.length; j += 1) {
      resolveSprite(canvas, stPaths[pKeys[j]]);
    }
    if (sp.fallbackMainPath) resolveSprite(canvas, sp.fallbackMainPath);
    if (sp.cutinEyesPath) resolveSprite(canvas, sp.cutinEyesPath);
  }
}

function createActorState(charId) {
  const sp = PORTRAIT_SPECS[charId] || PORTRAIT_SPECS.hero_qin;
  return {
    charId: sp.id,
    baseState: 'idle',
    forcedState: '',
    overrideTimer: 0,
    warcryTimer: 0,
    warcryText: '',
    clock: 0,
    _breathCache: { torsoDy: 0, torsoScaleY: 1, headDy: 0, windDx: 0 }
  };
}

function stepActorState(actor, dtSec) {
  if (!actor) return;
  const dt = Math.max(0, Number(dtSec) || 0);
  actor.clock += dt;
  if (actor.warcryTimer > 0) {
    actor.warcryTimer = Math.max(0, actor.warcryTimer - dt);
    if (actor.warcryTimer <= 0) {
      actor.warcryText = '';
    }
  }
  if (actor.overrideTimer > 0) {
    actor.overrideTimer = Math.max(0, actor.overrideTimer - dt);
    if (actor.overrideTimer <= 0) {
      actor.forcedState = '';
    }
  }
}

function getEffectiveExpression(actor) {
  if (!actor) return 'idle';
  if (actor.charId === 'hero_qin' && actor.warcryTimer > 0) return 'warcry';
  if (actor.forcedState) return actor.forcedState;
  return actor.baseState || 'idle';
}

function computeBreathingMotion(clock, phaseOffset, outObj) {
  const t = (Number(clock) || 0) + (Number(phaseOffset) || 0);
  const torsoWave = Math.sin(t * 2.1);
  const headWave = Math.sin(t * 2.1 - 0.35);
  const windWave = Math.sin(t * 1.45);
  const dst = outObj || { torsoDy: 0, torsoScaleY: 1, headDy: 0, windDx: 0 };
  dst.torsoDy = Math.round(torsoWave * 1400) / 1000;
  dst.torsoScaleY = Math.round((1.006 + 0.006 * torsoWave) * 10000) / 10000;
  dst.headDy = Math.round(headWave * 900) / 1000;
  dst.windDx = Math.round(windWave * 600) / 1000;
  return dst;
}

function drawArchPath(ctx, x, y, w, h) {
  const archR = Math.min(w * 0.36, h * 0.30);
  const cut = Math.min(9, Math.max(5, Math.round(w * 0.08)));
  ctx.beginPath();
  ctx.moveTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + archR);
  ctx.quadraticCurveTo(x, y, x + w * 0.5, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + archR);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  if (typeof ctx.closePath === 'function') ctx.closePath();
}

function drawRoundRect(ctx, x, y, w, h, r, fill, stroke, lw) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  if (typeof ctx.arcTo === 'function') {
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
  } else {
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
  }
  if (typeof ctx.closePath === 'function') ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    if (typeof ctx.fill === 'function') ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw || 1.2;
    ctx.stroke();
  }
}

/**
 * iOS WebP 解码异常或离线无图时的程序化人物轮廓兜底（整图无横切缝，绝不留空框）
 */
function drawProceduralPortraitFallback(ctx, sp, x, archTop, w, archH, expr, breath) {
  const isHero = sp.id === 'hero_qin';
  const cx = x + w * 0.5;
  const shoulderY = archTop + archH * 0.78 + breath.torsoDy * 0.5;
  const headY = archTop + archH * 0.36 + breath.torsoDy * 0.4;
  const headR = Math.max(10, Math.round(w * 0.19));

  ctx.save();
  // 肩袍
  ctx.fillStyle = isHero ? '#4a3520' : '#1b3d3a';
  ctx.beginPath();
  if (typeof ctx.ellipse === 'function') {
    ctx.ellipse(cx, shoulderY + headR * 0.6, w * 0.38, archH * 0.30, 0, Math.PI, Math.PI * 2);
  } else {
    ctx.arc(cx, shoulderY + headR * 0.5, w * 0.34, 0, Math.PI * 2);
  }
  if (typeof ctx.fill === 'function') ctx.fill();

  // 发髻/冠
  ctx.fillStyle = isHero ? '#1a1412' : '#d6dde4';
  ctx.beginPath();
  ctx.arc(cx, headY - headR * 0.14, headR * 1.12, 0, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();
  ctx.fillStyle = isHero ? '#e8b654' : '#6de6cc';
  drawRoundRect(ctx, cx - headR * 0.36, headY - headR * 1.38, headR * 0.72, headR * 0.56, 3, ctx.fillStyle, null, 0);

  // 面庞
  ctx.fillStyle = isHero ? '#dfb186' : '#f1d2bc';
  ctx.beginPath();
  ctx.arc(cx, headY, headR * 0.90, 0, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();

  // 眼眉神态
  const eyeY = headY - headR * 0.06;
  const eyeOff = headR * 0.34;
  ctx.fillStyle = (expr === 'focus' || expr === 'warcry') ? '#ffd666' : '#241812';
  ctx.beginPath();
  ctx.arc(cx - eyeOff, eyeY, Math.max(1.5, headR * 0.12), 0, Math.PI * 2);
  ctx.arc(cx + eyeOff, eyeY, Math.max(1.5, headR * 0.12), 0, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();

  ctx.strokeStyle = expr === 'grit' ? '#7a1c1c' : '#2c1d14';
  ctx.lineWidth = Math.max(1.2, headR * 0.1);
  ctx.beginPath();
  const browTilt = (expr === 'focus' || expr === 'warcry' || expr === 'grit' || expr === 'solemn') ? headR * 0.14 : 0;
  ctx.moveTo(cx - eyeOff - headR * 0.2, eyeY - headR * 0.28 - browTilt * 0.5);
  ctx.lineTo(cx - eyeOff + headR * 0.18, eyeY - headR * 0.28 + browTilt);
  ctx.moveTo(cx + eyeOff + headR * 0.2, eyeY - headR * 0.28 - browTilt * 0.5);
  ctx.lineTo(cx + eyeOff - headR * 0.18, eyeY - headR * 0.28 + browTilt);
  ctx.stroke();
  ctx.restore();
}

/**
 * 绘制状态联动边框特效（金焰框 / 暗红裂纹脉动 / 温润翠金光环）
 */
function renderStateFrameEffects(ctx, x, archTop, w, archH, expr, clock, isHero, compact) {
  let draws = 0;
  const pulse = 0.5 + 0.5 * Math.sin(clock * 6.4);

  if (isHero && (expr === 'focus' || expr === 'warcry')) {
    // 满弦怒目 / 高光战吼：金焰框 + 上升火星
    ctx.save();
    drawArchPath(ctx, x - 2, archTop - 2, w + 4, archH + 4);
    ctx.strokeStyle = expr === 'warcry' ? 'rgba(255, 224, 112, 0.90)' : 'rgba(255, 178, 56, 0.72)';
    ctx.lineWidth = compact ? 3.2 : 4.5;
    ctx.stroke();
    const emberCount = compact ? 6 : 9;
    for (let i = 0; i < emberCount; i += 1) {
      const p = (clock * (0.85 + (i % 3) * 0.25) + i * 0.17) % 1;
      const side = i % 2 === 0 ? 0.04 : 0.96;
      const ex = x + w * side + Math.sin(clock * 5 + i * 1.7) * 3.5;
      const ey = archTop + archH * (0.94 - p * 0.86);
      ctx.globalAlpha = Math.sin(p * Math.PI) * (expr === 'warcry' ? 0.95 : 0.78);
      ctx.fillStyle = i % 3 === 0 ? '#fff5c4' : '#ffae34';
      ctx.beginPath();
      ctx.arc(ex, ey, (compact ? 1.4 : 2.1) + (i % 2) * 0.8, 0, Math.PI * 2);
      if (typeof ctx.fill === 'function') ctx.fill();
    }
    ctx.restore();
    draws += 2;
  } else if (isHero && expr === 'grit') {
    // 咬牙重创：暗红裂纹脉动边框 + 血雾内晕
    ctx.save();
    drawArchPath(ctx, x - 2, archTop - 2, w + 4, archH + 4);
    ctx.strokeStyle = `rgba(220, 38, 38, ${(0.55 + 0.40 * pulse).toFixed(2)})`;
    ctx.lineWidth = compact ? 3.2 : 4.2;
    ctx.stroke();

    // 暗红裂纹折线（仅绘制在四角边框外缘，绝不跨过人脸！）
    ctx.strokeStyle = `rgba(255, 86, 72, ${(0.58 + 0.36 * pulse).toFixed(2)})`;
    ctx.lineWidth = compact ? 1.2 : 1.5;
    ctx.beginPath();
    // 左上角裂纹
    ctx.moveTo(x + 2, archTop + archH * 0.24);
    ctx.lineTo(x + w * 0.14, archTop + archH * 0.31);
    ctx.lineTo(x + w * 0.08, archTop + archH * 0.38);
    // 右上角裂纹
    ctx.moveTo(x + w - 2, archTop + archH * 0.20);
    ctx.lineTo(x + w * 0.85, archTop + archH * 0.27);
    ctx.lineTo(x + w * 0.91, archTop + archH * 0.34);
    // 左下角裂纹
    ctx.moveTo(x + 4, archTop + archH * 0.84);
    ctx.lineTo(x + w * 0.16, archTop + archH * 0.77);
    // 右下角裂纹
    ctx.moveTo(x + w - 4, archTop + archH * 0.82);
    ctx.lineTo(x + w * 0.83, archTop + archH * 0.75);
    ctx.stroke();
    ctx.restore();
    draws += 2;
  } else if (!isHero) {
    // 司巫·沈清茗：关切态沉青暖金 / 展颜态温润翠金流光
    ctx.save();
    const isRadiant = expr === 'idle';
    drawArchPath(ctx, x - 1.5, archTop - 1.5, w + 3, archH + 3);
    ctx.strokeStyle = isRadiant
      ? `rgba(126, 245, 221, ${(0.52 + 0.26 * pulse).toFixed(2)})`
      : 'rgba(232, 186, 102, 0.56)';
    ctx.lineWidth = compact ? 2.0 : 2.8;
    ctx.stroke();
    ctx.restore();
    draws += 1;
  }
  return draws;
}

/**
 * 零穿帮整图半身像渲染器（整图状态切换 + 边框光效联动，无头肩横切、无局部矩形贴片、无耳侧白圆斑）
 */
function renderHearthstonePortraitFrame(ctx, canvas, actor, frameRect, opts) {
  if (!ctx || !actor || !frameRect) return 0;
  const sp = PORTRAIT_SPECS[actor.charId] || PORTRAIT_SPECS.hero_qin;
  const o = opts || {};
  const compact = Boolean(o.compact);
  const isHero = sp.id === 'hero_qin';
  const x = Math.round(frameRect.x);
  const y = Math.round(frameRect.y);
  const w = Math.round(frameRect.w);
  const h = Math.round(frameRect.h);
  const expr = o.forceExpr || getEffectiveExpression(actor);
  const clock = Number(actor.clock) || 0;
  const breath = computeBreathingMotion(clock, o.phaseOffset || 0, actor._breathCache);
  const archTop = y + Math.round(h * (compact ? 0.04 : 0.06));
  const archH = h - (archTop - y);
  const keyPrefix = `${sp.id}_${expr}_${x}_${archTop}_${w}_${archH}`;

  // 解析当前整图状态贴图（主状态 -> master -> 主包静态立绘 -> 程序化兜底）
  const stPath = (sp.statePaths && sp.statePaths[expr]) || sp.masterPath;
  let stateImg = resolveSprite(canvas, stPath);
  if (!stateImg && stPath !== sp.masterPath) {
    stateImg = resolveSprite(canvas, sp.masterPath);
  }
  if (!stateImg && sp.fallbackMainPath) {
    stateImg = resolveSprite(canvas, sp.fallbackMainPath);
  }

  let draws = 0;

  // Layer 1: 拱形深色底座背景
  ctx.save();
  drawArchPath(ctx, x, archTop, w, archH);
  ctx.fillStyle = getCachedGradient(ctx, `${keyPrefix}_bg`, () => {
    const g = ctx.createLinearGradient(x, archTop, x, archTop + archH);
    if (isHero && expr === 'grit') {
      g.addColorStop(0, '#4f1717');
      g.addColorStop(0.55, '#260d0e');
      g.addColorStop(1, '#140809');
    } else if (isHero && (expr === 'focus' || expr === 'warcry')) {
      g.addColorStop(0, '#6a4214');
      g.addColorStop(0.55, '#331e0d');
      g.addColorStop(1, '#1a1008');
    } else {
      g.addColorStop(0, sp.bgTop);
      g.addColorStop(0.58, sp.bgMid);
      g.addColorStop(1, sp.bgBot);
    }
    return g;
  });
  if (typeof ctx.fill === 'function') ctx.fill();
  if (typeof ctx.clip === 'function') ctx.clip();

  // 柔和背光径向光晕（稳态缓存，无前景圆斑穿帮）
  ctx.fillStyle = getCachedGradient(ctx, `${keyPrefix}_halo`, () => {
    const rg = ctx.createRadialGradient(
      x + w * 0.5,
      archTop + archH * 0.36,
      w * 0.08,
      x + w * 0.5,
      archTop + archH * 0.38,
      w * 0.58
    );
    if (isHero && expr === 'grit') {
      rg.addColorStop(0, 'rgba(235, 64, 52, 0.38)');
    } else if (isHero && (expr === 'focus' || expr === 'warcry')) {
      rg.addColorStop(0, 'rgba(255, 208, 92, 0.44)');
    } else if (!isHero && expr === 'idle') {
      rg.addColorStop(0, 'rgba(126, 245, 221, 0.36)');
    } else {
      rg.addColorStop(0, 'rgba(255, 214, 132, 0.24)');
    }
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    return rg;
  });
  ctx.fillRect(x, archTop, w, archH);

  // Layer 2: 整图半身像（一次完整 drawImage，彻底零横切缝、零局部贴片！）
  if (stateImg && (stateImg.naturalWidth || stateImg.width) > 0) {
    const mw = stateImg.naturalWidth || stateImg.width;
    const mh = stateImg.naturalHeight || stateImg.height;
    const aspect = mh / Math.max(1, mw);
    const drawW = Math.round(w * (compact ? 1.12 : 1.08));
    const drawH = Math.round(drawW * aspect);
    const drawX = Math.round(x + (w - drawW) * 0.5);
    const drawY = Math.round(archTop + archH - drawH + Math.max(2, h * 0.04));

    ctx.save();
    ctx.translate(drawX + drawW * 0.5, archTop + archH);
    ctx.scale(1, breath.torsoScaleY);
    ctx.translate(-(drawX + drawW * 0.5), -(archTop + archH));
    ctx.drawImage(stateImg, 0, 0, mw, mh, drawX, drawY + breath.torsoDy * 0.45, drawW, drawH);
    ctx.restore();
    draws += 2;
  } else {
    drawProceduralPortraitFallback(ctx, sp, x, archTop, w, archH, expr, breath);
    draws += 2;
  }

  // 重创暗红边晕（内层，不遮五官）
  if (isHero && expr === 'grit') {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 7.2);
    ctx.strokeStyle = `rgba(210, 28, 28, ${(0.36 + 0.24 * pulse).toFixed(2)})`;
    ctx.lineWidth = compact ? 5 : 8;
    drawArchPath(ctx, x + 2, archTop + 2, w - 4, archH - 4);
    ctx.stroke();
  }
  ctx.restore(); // 解除拱形裁剪
  draws += 2;

  // Layer 3: 商周青铜鎏金拱框 + 状态联动边框光效（无耳侧扫光白圆斑！）
  ctx.save();
  drawArchPath(ctx, x, archTop, w, archH);
  ctx.strokeStyle = '#090705';
  ctx.lineWidth = compact ? 5.0 : 7.5;
  ctx.stroke();
  ctx.strokeStyle = getCachedGradient(ctx, `${keyPrefix}_frame`, () => {
    const g = ctx.createLinearGradient(x, archTop, x + w, archTop + archH);
    if (isHero && expr === 'grit') {
      g.addColorStop(0, '#ff8e7a');
      g.addColorStop(0.5, '#b82525');
      g.addColorStop(1, '#ff685c');
    } else if (isHero && (expr === 'focus' || expr === 'warcry')) {
      g.addColorStop(0, '#fff7cc');
      g.addColorStop(0.5, '#ffae2b');
      g.addColorStop(1, '#ffe480');
    } else if (!isHero && expr === 'idle') {
      g.addColorStop(0, '#c8fff2');
      g.addColorStop(0.5, '#5ce0c4');
      g.addColorStop(1, '#ffe49e');
    } else {
      g.addColorStop(0, '#fae6aa');
      g.addColorStop(0.5, '#c89238');
      g.addColorStop(1, '#ebd088');
    }
    return g;
  });
  ctx.lineWidth = compact ? 2.6 : 4.2;
  ctx.stroke();
  ctx.restore();
  draws += 2;

  draws += renderStateFrameEffects(ctx, x, archTop, w, archH, expr, clock, isHero, compact);

  // Layer 4: 底部名牌 / 紧凑状态角标
  if (o.showNameplate !== false) {
    const tagH = compact ? 15 : 21;
    const tagY = compact ? (y + h - tagH + 1) : (y + h - tagH + 4);
    const tagBg = (isHero && expr === 'grit')
      ? 'rgba(84, 16, 16, 0.94)'
      : ((isHero && (expr === 'focus' || expr === 'warcry'))
        ? 'rgba(116, 56, 12, 0.95)'
        : 'rgba(16, 14, 11, 0.92)');
    const tagBorder = (isHero && expr === 'grit')
      ? '#ff6b6b'
      : ((isHero && (expr === 'focus' || expr === 'warcry')) ? '#ffd86b' : sp.accent);
    drawRoundRect(ctx, x + (compact ? 4 : 6), tagY, w - (compact ? 8 : 12), tagH, compact ? 4 : 6, tagBg, tagBorder, 1.1);
    ctx.save();
    ctx.fillStyle = '#fff3d6';
    ctx.font = compact ? 'bold 9px sans-serif' : 'bold 11px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelText = compact
      ? `${sp.name}·${(sp.shortLabels && sp.shortLabels[expr]) || '沉稳'}`
      : `${sp.name} · ${(sp.stateLabels && sp.stateLabels[expr]) || '常态'}`;
    ctx.fillText(labelText, x + w * 0.5, tagY + tagH * 0.5 + 0.5, w - (compact ? 10 : 18));
    ctx.restore();
    draws += 2;
  }

  // Layer 5: 高光战吼气泡（紧凑战斗态固定在左侧技能栈上方，绝不放头像右侧遮挡【换箭】钮）
  if (isHero && expr === 'warcry' && actor.warcryText) {
    const bubbleText = String(actor.warcryText);
    const fadeP = clamp(actor.warcryTimer / 0.24, 0, 1);
    const bw = Math.min(116, Math.max(76, bubbleText.length * 12 + 20));
    const bh = 24;
    const bx = compact ? Math.max(8, x) : (x + w + 6);
    const by = compact
      ? (typeof o.warcryTopY === 'number' ? Math.max(8, Math.round(o.warcryTopY)) : Math.max(8, y - 34))
      : (y + 2);
    ctx.save();
    ctx.globalAlpha = Number(fadeP.toFixed(3));
    drawRoundRect(ctx, bx, by, bw, bh, 8, 'rgba(136, 42, 16, 0.96)', '#ffe27a', 1.5);
    ctx.fillStyle = 'rgba(136, 42, 16, 0.96)';
    ctx.beginPath();
    if (compact) {
      ctx.moveTo(bx + 18, by + bh - 1);
      ctx.lineTo(bx + 23, by + bh + 5);
      ctx.lineTo(bx + 28, by + bh - 1);
    } else {
      ctx.moveTo(bx + 1, by + 9);
      ctx.lineTo(bx - 5, by + 13);
      ctx.lineTo(bx + 1, by + 17);
    }
    if (typeof ctx.closePath === 'function') ctx.closePath();
    if (typeof ctx.fill === 'function') ctx.fill();
    ctx.fillStyle = '#fff7d4';
    ctx.font = 'bold 11px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bubbleText, bx + bw * 0.5, by + bh * 0.5 + 0.5, bw - 10);
    ctx.restore();
    draws += 2;
  }

  return draws;
}

function drawCrossEyeGlint(ctx, cx, cy, radius, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = '#ffdf78';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius * 0.72);
  ctx.lineTo(cx, cy + radius * 0.72);
  ctx.stroke();
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2.2, radius * 0.16), 0, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();
  ctx.restore();
}

class HearthstonePortraitSystem {
  constructor() {
    this.hero = createActorState('hero_qin');
    this.guide = createActorState('guide_shen');
    this.cutin = {
      active: false,
      elapsed: 0,
      duration: CUTIN_DURATION_SEC,
      bannerLabel: '凝神破敌',
      triggerCount: 0,
      lastReason: ''
    };
    this.guideWhisper = {
      active: false,
      elapsed: 0,
      duration: GUIDE_WHISPER_DURATION_SEC,
      reason: '',
      title: '司巫·沈清茗',
      text: '',
      triggerCount: 0
    };
    this._cutinKin = { x: 0, alpha: 0, eyeFlash: 0, phase: 'glide' };
    this._heroCombatOpts = { compact: true, showNameplate: true, phaseOffset: 0 };
    this._guideCardOpts = { compact: false, showNameplate: true, phaseOffset: 1.1 };
  }

  preload(canvas) {
    preloadPortraits(canvas);
  }

  setHeroState(stateKey, durationSec) {
    const valid = PORTRAIT_SPECS.hero_qin.states.includes(stateKey) ? stateKey : 'idle';
    if (durationSec && durationSec > 0) {
      this.hero.forcedState = valid;
      this.hero.overrideTimer = durationSec;
    } else {
      this.hero.baseState = valid;
      this.hero.forcedState = '';
      this.hero.overrideTimer = 0;
      if (valid !== 'warcry') {
        this.hero.warcryTimer = 0;
        this.hero.warcryText = '';
      }
    }
    return getEffectiveExpression(this.hero);
  }

  setGuideState(stateKey, durationSec) {
    const valid = PORTRAIT_SPECS.guide_shen.states.includes(stateKey) ? stateKey : 'idle';
    if (durationSec && durationSec > 0) {
      this.guide.forcedState = valid;
      this.guide.overrideTimer = durationSec;
    } else {
      this.guide.baseState = valid;
      this.guide.forcedState = '';
      this.guide.overrideTimer = 0;
    }
    return getEffectiveExpression(this.guide);
  }

  triggerHeroGrit(durationSec) {
    return this.setHeroState('grit', durationSec || HERO_HIT_GRIT_SEC);
  }

  triggerHeroWarcry(warcryText, durationSec) {
    this.hero.warcryText = String(warcryText || '破甲碎阵！');
    this.hero.warcryTimer = Math.max(0.4, Number(durationSec) || HERO_WARCRY_SEC);
    return getEffectiveExpression(this.hero);
  }

  /**
   * 战斗每帧根据实时气血、蓄力、凝神屏息、受击与战吼自动同步秦烈状态
   */
  syncCombatHeroState(combatState) {
    if (!combatState) return 'idle';
    const maxHp = Math.max(1, Number(combatState.playerMaxHp) || 120);
    const curHp = Math.max(0, Number(combatState.playerHp) || 0);
    const hpRatio = curHp / maxHp;
    const aim = combatState.aim || {};
    const fullDrawOrFocus = Boolean(aim.focusHeld || (aim.isAiming && (Number(aim.chargeRatio) || 0) >= 0.72));

    if (hpRatio < 0.30) {
      this.hero.baseState = 'grit';
    } else if (fullDrawOrFocus) {
      this.hero.baseState = 'focus';
    } else if (hpRatio > 0.60) {
      this.hero.baseState = 'idle';
    } else {
      this.hero.baseState = 'idle';
    }
    return getEffectiveExpression(this.hero);
  }

  /**
   * 司巫·沈清茗实战破招/残血传音条（右上滑出 1.5s，凝重嘱托态，绝不遮挡准星）
   */
  triggerGuideCombatWhisper(reason, text, durationSec) {
    this.guideWhisper.active = true;
    this.guideWhisper.elapsed = 0;
    this.guideWhisper.duration = Math.max(0.8, Number(durationSec) || GUIDE_WHISPER_DURATION_SEC);
    this.guideWhisper.reason = String(reason || 'boss_telegraph');
    this.guideWhisper.text = String(text || '首领蓄力大招！速射破绽红圈破招！');
    this.guideWhisper.triggerCount += 1;
    this.setGuideState('solemn', this.guideWhisper.duration + 0.1);
    return {
      active: true,
      duration: this.guideWhisper.duration,
      reason: this.guideWhisper.reason,
      text: this.guideWhisper.text,
      triggerCount: this.guideWhisper.triggerCount
    };
  }

  triggerCombatCutin(reason, bannerLabel) {
    this.cutin.active = true;
    this.cutin.elapsed = 0;
    this.cutin.duration = CUTIN_DURATION_SEC;
    this.cutin.lastReason = String(reason || 'focus');
    this.cutin.bannerLabel = String(bannerLabel || '凝神破敌');
    this.cutin.triggerCount += 1;
    this.setHeroState('focus', CUTIN_DURATION_SEC + 0.15);
    AudioManager.playLayeredSfx('hero_cutin');
    return {
      active: true,
      duration: this.cutin.duration,
      bannerLabel: this.cutin.bannerLabel,
      triggerCount: this.cutin.triggerCount
    };
  }

  update(dtSec) {
    const dt = Math.max(0, Number(dtSec) || 0);
    stepActorState(this.hero, dt);
    stepActorState(this.guide, dt);
    if (this.cutin.active) {
      this.cutin.elapsed += dt;
      if (this.cutin.elapsed >= this.cutin.duration) {
        this.cutin.active = false;
        this.cutin.elapsed = this.cutin.duration;
      }
    }
    if (this.guideWhisper.active) {
      this.guideWhisper.elapsed += dt;
      if (this.guideWhisper.elapsed >= this.guideWhisper.duration) {
        this.guideWhisper.active = false;
        this.guideWhisper.elapsed = this.guideWhisper.duration;
      }
    }
  }

  computeCutinKinematics(w, bannerW, outObj) {
    const el = clamp(this.cutin.elapsed, 0, this.cutin.duration);
    const restX = 12;
    let x = restX;
    let alpha = 1;
    let eyeFlash = 0;
    let phase = 'glide';
    if (el < CUTIN_PHASE_IN_SEC) {
      phase = 'rush_in';
      const p = el / CUTIN_PHASE_IN_SEC;
      const ease = 1 - Math.pow(1 - p, 3);
      x = -bannerW - 18 + (restX + bannerW + 18) * ease;
      alpha = clamp(p * 1.4, 0, 1);
      eyeFlash = p * 0.45;
    } else if (el < CUTIN_PHASE_HOLD_END_SEC) {
      phase = 'glide';
      const p = (el - CUTIN_PHASE_IN_SEC) / (CUTIN_PHASE_HOLD_END_SEC - CUTIN_PHASE_IN_SEC);
      const damp = 1 - Math.pow(1 - p, 2);
      x = restX + CUTIN_GLIDE_PX * damp;
      alpha = 1;
      eyeFlash = Math.sin(p * Math.PI);
    } else {
      phase = 'fade_out';
      const p = (el - CUTIN_PHASE_HOLD_END_SEC) / Math.max(0.01, this.cutin.duration - CUTIN_PHASE_HOLD_END_SEC);
      x = restX + CUTIN_GLIDE_PX + 28 * p * p;
      alpha = clamp(1 - p, 0, 1);
      eyeFlash = 0;
    }
    const dst = outObj || { x: 0, alpha: 0, eyeFlash: 0, phase: 'glide' };
    dst.x = Math.round(x * 10) / 10;
    dst.alpha = Math.round(alpha * 1000) / 1000;
    dst.eyeFlash = Math.round(eyeFlash * 1000) / 1000;
    dst.phase = phase;
    return dst;
  }

  renderHeroCombatPortrait(ctx, canvas, rect, combatState, extraOpts) {
    if (!ctx || !rect) return 0;
    if (combatState) {
      this.syncCombatHeroState(combatState);
    }
    this._heroCombatOpts.warcryTopY = (extraOpts && typeof extraOpts.warcryTopY === 'number')
      ? extraOpts.warcryTopY
      : undefined;
    return renderHearthstonePortraitFrame(ctx, canvas, this.hero, rect, this._heroCombatOpts);
  }

  renderGuidePortraitCard(ctx, canvas, rect, opts) {
    if (!ctx || !rect) return 0;
    const o = opts || this._guideCardOpts;
    return renderHearthstonePortraitFrame(ctx, canvas, this.guide, rect, o);
  }

  /**
   * 战斗右上角 1.5s 半透明破招/残血传音条（沈清茗·凝重嘱托态，严格避让胶囊与屏幕中央准星）
   */
  renderGuideCombatWhisper(ctx, canvas, metrics) {
    if (!ctx || !metrics || !this.guideWhisper.active) return 0;
    const w = Number(metrics.windowWidth) || 390;
    const safeTop = Math.max(24, Number(metrics.safeTop) || 48);
    const menuBottom = (metrics.menuRect && typeof metrics.menuRect.bottom === 'number')
      ? metrics.menuRect.bottom
      : (safeTop + 32);

    const wh = this.guideWhisper;
    const enterP = clamp(wh.elapsed / 0.18, 0, 1);
    const exitP = clamp((wh.duration - wh.elapsed) / 0.24, 0, 1);
    const alpha = Math.min(enterP, exitP) * 0.90;
    if (alpha <= 0.02) return 0;

    const barW = Math.min(238, Math.round(w * 0.62));
    const barH = 52;
    const restX = w - barW - 10;
    const slideOffset = (1 - (1 - Math.pow(1 - enterP, 3))) * (barW + 18);
    const barX = Math.round(restX + slideOffset);
    const barY = Math.max(menuBottom + 36, safeTop + 34);

    ctx.save();
    ctx.globalAlpha = Number(alpha.toFixed(3));
    const isLowHp = wh.reason === 'low_hp';
    const borderCol = isLowHp ? '#ff7b6b' : '#7ef5dd';
    drawRoundRect(ctx, barX, barY, barW, barH, 10, 'rgba(11, 20, 22, 0.86)', borderCol, 1.3);

    // 左侧小幅沈清茗凝重嘱托整图半身像
    const pRect = { x: barX + 5, y: barY + 3, w: 38, h: barH - 6 };
    renderHearthstonePortraitFrame(ctx, canvas, this.guide, pRect, {
      compact: true,
      showNameplate: false,
      forceExpr: 'solemn',
      phaseOffset: 1.1
    });

    const tx = barX + 49;
    const tw = barW - 56;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isLowHp ? '#ffd0a6' : '#7ef5dd';
    ctx.font = 'bold 10px serif';
    ctx.fillText(isLowHp ? '司巫·沈清茗 · 残血嘱托' : '司巫·沈清茗 · 破招传音', tx, barY + 7, tw);

    ctx.fillStyle = '#f5f0e6';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(wh.text, tx, barY + 25, tw);
    ctx.restore();
    return 5;
  }

  renderCombatCutin(ctx, canvas, metrics) {
    if (!ctx || !metrics || !this.cutin.active) return 0;
    const w = Number(metrics.windowWidth) || 390;
    const h = Number(metrics.windowHeight) || 844;
    const menuBottom = (metrics.menuRect && typeof metrics.menuRect.bottom === 'number')
      ? metrics.menuRect.bottom
      : ((Number(metrics.safeTop) || 47) + 32);
    const bannerW = Math.min(264, Math.round(w * 0.68));
    const bannerH = 74;
    const skew = 16;
    const y = Math.max(menuBottom + 24, Math.round(h * 0.175));
    const kin = this.computeCutinKinematics(w, bannerW, this._cutinKin);
    if (kin.alpha <= 0.02) return 0;
    const eyesImg = resolveSprite(canvas, PORTRAIT_SPECS.hero_qin.cutinEyesPath);
    const cutinKey = `cutin_${bannerW}_${bannerH}_${skew}`;

    ctx.save();
    ctx.globalAlpha = kin.alpha;
    ctx.translate(kin.x, y);
    ctx.beginPath();
    ctx.moveTo(skew, 0);
    ctx.lineTo(bannerW + skew, 0);
    ctx.lineTo(bannerW, bannerH);
    ctx.lineTo(0, bannerH);
    if (typeof ctx.closePath === 'function') ctx.closePath();

    ctx.save();
    ctx.fillStyle = getCachedGradient(ctx, `${cutinKey}_bg`, () => {
      const g = ctx.createLinearGradient(0, 0, bannerW, bannerH);
      g.addColorStop(0, '#0c0907');
      g.addColorStop(0.65, '#1d140c');
      g.addColorStop(1, '#36210b');
      return g;
    });
    if (typeof ctx.fill === 'function') ctx.fill();
    if (typeof ctx.clip === 'function') ctx.clip();

    if (eyesImg && (eyesImg.naturalWidth || eyesImg.width) > 0) {
      ctx.drawImage(eyesImg, -4, -2, bannerW + skew + 8, bannerH + 4);
    } else {
      ctx.fillStyle = '#2d1c0d';
      ctx.fillRect(0, 0, bannerW + skew, bannerH);
      ctx.fillStyle = '#ffe082';
      ctx.beginPath();
      if (typeof ctx.ellipse === 'function') {
        ctx.ellipse(bannerW * 0.39, bannerH * 0.48, 12, 4.5, -0.08, 0, Math.PI * 2);
        ctx.ellipse(bannerW * 0.60, bannerH * 0.48, 12, 4.5, 0.08, 0, Math.PI * 2);
      } else {
        ctx.arc(bannerW * 0.39, bannerH * 0.48, 6, 0, Math.PI * 2);
        ctx.arc(bannerW * 0.60, bannerH * 0.48, 6, 0, Math.PI * 2);
      }
      if (typeof ctx.fill === 'function') ctx.fill();
    }

    ctx.fillStyle = getCachedGradient(ctx, `${cutinKey}_fade`, () => {
      const g = ctx.createLinearGradient(bannerW * 0.62, 0, bannerW + skew, 0);
      g.addColorStop(0, 'rgba(12, 9, 7, 0)');
      g.addColorStop(1, 'rgba(12, 9, 7, 0.84)');
      return g;
    });
    ctx.fillRect(0, 0, bannerW + skew, bannerH);

    if (kin.eyeFlash > 0.05) {
      const glintR = 14 + kin.eyeFlash * 10;
      drawCrossEyeGlint(ctx, bannerW * 0.39, bannerH * 0.48, glintR, kin.eyeFlash);
      drawCrossEyeGlint(ctx, bannerW * 0.60, bannerH * 0.48, glintR, kin.eyeFlash);
    }
    ctx.restore();

    ctx.strokeStyle = '#ffcf66';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    const tagW = 74;
    const tagH = 22;
    const tagX = bannerW - tagW - 6;
    const tagY = bannerH - tagH - 6;
    drawRoundRect(ctx, tagX, tagY, tagW, tagH, 4, 'rgba(146, 28, 20, 0.94)', '#ffd978', 1.2);
    ctx.fillStyle = '#fff5d4';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.cutin.bannerLabel, tagX + tagW * 0.5, tagY + tagH * 0.5 + 0.5);
    ctx.restore();
    return 6;
  }

  getState() {
    return {
      hero: {
        baseState: this.hero.baseState,
        effectiveState: getEffectiveExpression(this.hero),
        warcryTimer: Math.round(this.hero.warcryTimer * 1000) / 1000,
        warcryText: this.hero.warcryText,
        breathing: computeBreathingMotion(this.hero.clock, 0)
      },
      guide: {
        baseState: this.guide.baseState,
        effectiveState: getEffectiveExpression(this.guide),
        breathing: computeBreathingMotion(this.guide.clock, 1.2)
      },
      guideWhisper: {
        active: this.guideWhisper.active,
        elapsed: Math.round(this.guideWhisper.elapsed * 1000) / 1000,
        duration: this.guideWhisper.duration,
        reason: this.guideWhisper.reason,
        text: this.guideWhisper.text,
        triggerCount: this.guideWhisper.triggerCount
      },
      cutin: {
        active: this.cutin.active,
        elapsed: Math.round(this.cutin.elapsed * 1000) / 1000,
        duration: this.cutin.duration,
        bannerLabel: this.cutin.bannerLabel,
        triggerCount: this.cutin.triggerCount,
        lastReason: this.cutin.lastReason
      }
    };
  }
}

module.exports = {
  HearthstonePortraitSystem,
  PORTRAIT_SPECS,
  CUTIN_DURATION_SEC,
  CUTIN_GLIDE_PX,
  GUIDE_WHISPER_DURATION_SEC,
  HERO_HIT_GRIT_SEC,
  HERO_WARCRY_SEC,
  preloadPortraits,
  resetFailedSprites,
  getSpriteStatus,
  createActorState,
  stepActorState,
  getEffectiveExpression,
  computeBreathingMotion,
  drawProceduralPortraitFallback,
  renderHearthstonePortraitFrame
};
