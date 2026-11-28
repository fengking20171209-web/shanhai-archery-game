const AudioManager = require('./AudioManager');

const MELEE_TIMING = {
  WINDUP_SEC: 0.60,
  LUNGE_SEC: 0.15,
  RECOVERY_SEC: 0.35,
  STUN_SEC: 1.10,
  COOLDOWN_SEC: 2.60,
  STAGGER_LOCK_SEC: 0.95,
  PLAYER_IFRAME_SEC: 0.65,
  CLAW_RESIDUE_SEC: 0.45,
  HIT_STOP_MS: 45
};

function quadBezier(p0, p1, p2, t) {
  const inv = 1 - t;
  return inv * inv * p0 + 2 * inv * t * p1 + t * t * p2;
}

function quadBezierDeriv(p0, p1, p2, t) {
  return 2 * (1 - t) * (p1 - p0) + 2 * t * (p2 - p1);
}

function createShards(cx, cy, seed) {
  const n = 10 + (Math.abs(seed || 0) % 3);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const frac = i / Math.max(1, n - 1);
    const jitter = Math.sin((i + 1) * 12.9898 + (seed || 1) * 7.233) * 0.5;
    const ang = -Math.PI * 0.88 + frac * Math.PI * 0.76 + jitter * 0.18;
    const sp = 142 + Math.abs(Math.cos(i * 4.3 + (seed || 1))) * 135;
    out.push({
      x: cx + Math.sin(i * 2.7 + (seed || 0)) * 28,
      y: cy + 22 + Math.cos(i * 3.1 + (seed || 0)) * 18,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 42,
      size: 3.8 + (i % 4) * 1.15,
      bright: i % 2 === 0
    });
  }
  return out;
}

/**
 * 构造双端锐利收锋、中腹饱满的多顶点柳叶多边形（严禁普通线条描边）
 */
function buildWillowPolygon(sx, sy, cpx, cpy, ex, ey, maxHalfWidth, segments, serrateAmp) {
  const upper = [];
  const lower = [];
  const steps = Math.max(6, segments || 9);
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const px = quadBezier(sx, cpx, ex, t);
    const py = quadBezier(sy, cpy, ey, t);
    const dx = quadBezierDeriv(sx, cpx, ex, t);
    const dy = quadBezierDeriv(sy, cpy, ey, t);
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // 柳叶轮廓：两端严格归零收锋，中腹 t≈0.44 处最饱满
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.86)), 1.08);
    const jag = (i > 0 && i < steps && serrateAmp > 0)
      ? (((i % 2 === 0) ? 1 : -0.75) * serrateAmp * env)
      : 0;
    const hw = Math.max(0, maxHalfWidth * env + jag);
    if (i === 0 || i === steps) {
      upper.push({ x: px, y: py });
    } else {
      upper.push({ x: px + nx * hw, y: py + ny * hw });
      lower.push({ x: px - nx * hw, y: py - ny * hw });
    }
  }
  const poly = upper.slice();
  for (let j = lower.length - 1; j >= 0; j -= 1) {
    poly.push(lower[j]);
  }
  return poly;
}

/**
 * 生成 3 道斜劈柳叶爪痕 + 每道两侧 2~3 条玻璃碎屏折线冰裂侧刺 + 冷白玻璃反光切面
 */
function buildWillowLeafClaws(cx, cy, w, h, seed) {
  const span = Math.min(w, h) * 0.72;
  const specs = [
    { offsetX: -40, offsetY: -36, lenScale: 0.84, maxHalfW: 11.5, curveBow: -22 },
    { offsetX: 0, offsetY: 0, lenScale: 1.06, maxHalfW: 16.5, curveBow: -28 },
    { offsetX: 38, offsetY: 34, lenScale: 0.88, maxHalfW: 12.5, curveBow: -20 }
  ];
  const claws = [];
  for (let i = 0; i < specs.length; i += 1) {
    const sp = specs[i];
    const halfLen = span * 0.5 * sp.lenScale;
    const slashAng = Math.PI * 0.74 + (i - 1) * 0.055; // 由右上向左下斜劈撕裂
    const cosA = Math.cos(slashAng);
    const sinA = Math.sin(slashAng);
    const midX = cx + sp.offsetX;
    const midY = cy + sp.offsetY;
    const sx = midX - cosA * halfLen;
    const sy = midY - sinA * halfLen;
    const ex = midX + cosA * halfLen;
    const ey = midY + sinA * halfLen;
    const cpx = midX - sinA * sp.curveBow;
    const cpy = midY + cosA * sp.curveBow;

    const shadowPoly = buildWillowPolygon(sx, sy, cpx, cpy, ex, ey, sp.maxHalfW * 1.38, 10, 2.2);
    const outerPoly = buildWillowPolygon(sx, sy, cpx, cpy, ex, ey, sp.maxHalfW, 10, 2.4);
    const corePoly = buildWillowPolygon(sx, sy, cpx, cpy, ex, ey, sp.maxHalfW * 0.46, 8, 0.8);
    const flashPoly = buildWillowPolygon(sx, sy, cpx, cpy, ex, ey, sp.maxHalfW * 0.22, 6, 0);

    // 每道柳叶两侧生成 2~3 条折线状玻璃碎屏冰裂侧刺（共 5 条/道，确定性零闪烁）
    const sideBarbs = [];
    const facets = [];
    const barbAnchors = [
      { t: 0.28, side: 1, len: 36 },
      { t: 0.46, side: 1, len: 48 },
      { t: 0.66, side: 1, len: 32 },
      { t: 0.36, side: -1, len: 42 },
      { t: 0.58, side: -1, len: 38 }
    ];
    for (let bi = 0; bi < barbAnchors.length; bi += 1) {
      const ba = barbAnchors[bi];
      const bx = quadBezier(sx, cpx, ex, ba.t);
      const by = quadBezier(sy, cpy, ey, ba.t);
      const ddx = quadBezierDeriv(sx, cpx, ex, ba.t);
      const ddy = quadBezierDeriv(sy, cpy, ey, ba.t);
      const dlen = Math.hypot(ddx, ddy) || 1;
      const nx = (-ddy / dlen) * ba.side;
      const ny = (ddx / dlen) * ba.side;
      const tx = ddx / dlen;
      const ty = ddy / dlen;
      const tilt = ((bi + i + (seed || 0)) % 2 === 0 ? 0.38 : -0.32);
      const p1x = bx + (nx * 0.86 + tx * tilt) * (ba.len * 0.46);
      const p1y = by + (ny * 0.86 + ty * tilt) * (ba.len * 0.46);
      const p2x = p1x + (nx * 0.72 - tx * tilt * 0.85) * (ba.len * 0.56);
      const p2y = p1y + (ny * 0.72 - ty * tilt * 0.85) * (ba.len * 0.56);
      const forkX = p1x + (nx * 0.55 + tx * 0.68 * ba.side) * (ba.len * 0.34);
      const forkY = p1y + (ny * 0.55 + ty * 0.68 * ba.side) * (ba.len * 0.34);
      sideBarbs.push({
        points: [{ x: bx, y: by }, { x: p1x, y: p1y }, { x: p2x, y: p2y }],
        fork: [{ x: p1x, y: p1y }, { x: forkX, y: forkY }]
      });
      if (bi === 1 || bi === 3) {
        facets.push([
          { x: bx + nx * 4, y: by + ny * 4 },
          { x: p1x, y: p1y },
          { x: bx + tx * 16 + nx * 12, y: by + ty * 16 + ny * 12 }
        ]);
      }
    }
    claws.push({
      shadowPoly,
      outerPoly,
      corePoly,
      flashPoly,
      sideBarbs,
      facets
    });
  }
  return claws;
}

function drawPolygonPath(ctx, pts) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  if (typeof ctx.closePath === 'function') {
    ctx.closePath();
  } else {
    ctx.lineTo(pts[0].x, pts[0].y);
  }
}

function fillPolygonSafe(ctx, pts, fillStyle) {
  drawPolygonPath(ctx, pts);
  ctx.fillStyle = fillStyle;
  if (typeof ctx.fill === 'function') {
    ctx.fill();
  } else if (typeof ctx.stroke === 'function') {
    ctx.strokeStyle = fillStyle;
    ctx.stroke();
  }
}

class MeleeAttackVfxSystem {
  constructor(viewport = { width: 375, height: 667 }, options = {}) {
    this.viewport = viewport;
    this.audio = options.audioManager || AudioManager;
    this.monsters = new Map();
    this.activeClawFx = [];
    this.globalStaggerLockSec = 0;
    this.playerIframeSec = 0;
    this.lastHitStopMs = 0;
    this.shakeTimerSec = 0;
    this.shakeMagnitudePx = 0;
    this.playerStatusLabel = '状态安宁';
    this.roarTriggerCount = 0;
    this.clawTearTriggerCount = 0;
  }

  registerMonster(cfg) {
    const st = {
      id: cfg.id,
      name: cfg.name || '凶兽',
      mountType: cfg.mountType || 'ground',
      anchorX: cfg.x,
      anchorY: cfg.y,
      renderX: cfg.x,
      renderY: cfg.y,
      renderScale: 1.0,
      redFlashAlpha: 0,
      warningText: '',
      weakspotOpen: false,
      phase: 'IDLE',
      phaseTimer: 0,
      cooldownTimer: typeof cfg.initialCooldownSec === 'number' ? cfg.initialCooldownSec : 1.0,
      damage: cfg.damage || 18
    };
    this.monsters.set(cfg.id, st);
    return st;
  }

  onPlayerArrowHit(monsterId, hitInfo = {}) {
    const m = this.monsters.get(monsterId);
    if (!m) return { interrupted: false };
    const canInt = Boolean(hitInfo.isWeakspotHit && m.weakspotOpen) || Boolean(hitInfo.armorJustBroken);
    if (canInt && (m.phase === 'WINDUP' || m.phase === 'LUNGE')) {
      m.phase = 'STUNNED';
      m.phaseTimer = MELEE_TIMING.STUN_SEC;
      m.weakspotOpen = false;
      m.warningText = '破招！';
      m.redFlashAlpha = 0;
      m.renderX = m.anchorX;
      m.renderY = m.anchorY;
      m.renderScale = 0.95;
      return { interrupted: true, reason: hitInfo.armorJustBroken ? 'armor_break' : 'weakspot_parry' };
    }
    return { interrupted: false };
  }

  /**
   * 顿帧解耦推进：
   * - worldDtSec 驱动怪物蓄力、扑击与状态机（顿帧时可为 0 实现世界定格）
   * - rawDtSec 驱动碎屏柳叶爪痕、飞溅碎石与震屏（顿帧期仍保持 60 帧丝滑）
   */
  update(worldDtSec, onPlayerDamaged, hooks, rawDtSec) {
    const wDt = Math.max(0, Number(worldDtSec) || 0);
    const rDt = typeof rawDtSec === 'number' ? Math.max(0, rawDtSec) : wDt;
    const cb = hooks || {};

    if (this.shakeTimerSec > 0) this.shakeTimerSec = Math.max(0, this.shakeTimerSec - rDt);

    if (wDt > 0) {
      if (this.globalStaggerLockSec > 0) this.globalStaggerLockSec = Math.max(0, this.globalStaggerLockSec - wDt);
      if (this.playerIframeSec > 0) {
        this.playerIframeSec = Math.max(0, this.playerIframeSec - wDt);
        if (this.playerIframeSec === 0) this.playerStatusLabel = '状态安宁';
      }

      const tx = this.viewport.width * 0.50;
      const ty = this.viewport.height * 0.68;

      for (const m of this.monsters.values()) {
        if (m.phase === 'IDLE') {
          m.cooldownTimer -= wDt;
          m.renderX = m.anchorX;
          m.renderY = m.anchorY;
          m.renderScale = 1.0;
          m.warningText = '';
          if (m.cooldownTimer <= 0 && this.globalStaggerLockSec <= 0) {
            m.phase = 'WINDUP';
            m.phaseTimer = 0;
            m.weakspotOpen = true;
            m.warningText = m.mountType === 'canopy' ? '飞扑！' : '重拍！';
            this.globalStaggerLockSec = MELEE_TIMING.STAGGER_LOCK_SEC;
            this.roarTriggerCount += 1;
            if (this.audio && typeof this.audio.play === 'function') this.audio.play('roar_bear');
            if (typeof cb.onWindupStart === 'function') cb.onWindupStart(m);
          }
        } else if (m.phase === 'WINDUP') {
          m.phaseTimer += wDt;
          const p = Math.min(1, m.phaseTimer / MELEE_TIMING.WINDUP_SEC);
          m.renderScale = 1.0 - 0.08 * Math.sin(p * Math.PI);
          m.redFlashAlpha = 0.25 + 0.35 * Math.abs(Math.sin(p * Math.PI * 3));
          if (m.phaseTimer >= MELEE_TIMING.WINDUP_SEC) {
            m.phase = 'LUNGE';
            m.phaseTimer = 0;
            m.weakspotOpen = false;
          }
        } else if (m.phase === 'LUNGE') {
          m.phaseTimer += wDt;
          const t = Math.min(1, m.phaseTimer / MELEE_TIMING.LUNGE_SEC);
          if (m.mountType === 'canopy') {
            m.renderX = quadBezier(m.anchorX, (m.anchorX + tx) * 0.5 + 40, tx, t);
            m.renderY = quadBezier(m.anchorY, Math.min(m.anchorY, ty) - 65, ty, t);
            m.renderScale = 1.0 + 0.55 * t;
          } else {
            m.renderX = m.anchorX + (tx - m.anchorX) * t;
            m.renderY = m.anchorY + (ty - m.anchorY) * 0.45 * t;
            m.renderScale = 1.0 + 0.45 * t;
          }
          if (m.phaseTimer >= MELEE_TIMING.LUNGE_SEC) {
            this._triggerImpact(m, onPlayerDamaged, cb);
            m.phase = 'RECOVERY';
            m.phaseTimer = 0;
            m.redFlashAlpha = 0;
            m.warningText = '';
          }
        } else if (m.phase === 'RECOVERY') {
          m.phaseTimer += wDt;
          const t = Math.min(1, m.phaseTimer / MELEE_TIMING.RECOVERY_SEC);
          m.renderX = tx + (m.anchorX - tx) * t;
          m.renderY = ty + (m.anchorY - ty) * t;
          m.renderScale = 1.45 - 0.45 * t;
          if (m.phaseTimer >= MELEE_TIMING.RECOVERY_SEC) {
            m.phase = 'IDLE';
            m.cooldownTimer = MELEE_TIMING.COOLDOWN_SEC;
            m.renderX = m.anchorX;
            m.renderY = m.anchorY;
            m.renderScale = 1.0;
          }
        } else if (m.phase === 'STUNNED') {
          m.phaseTimer -= wDt;
          if (m.phaseTimer <= 0) {
            m.phase = 'IDLE';
            m.cooldownTimer = MELEE_TIMING.COOLDOWN_SEC * 0.85;
            m.warningText = '';
            m.renderScale = 1.0;
          }
        }
      }
    }

    for (let i = this.activeClawFx.length - 1; i >= 0; i -= 1) {
      const fx = this.activeClawFx[i];
      fx.elapsed += rDt;
      for (let s = 0; s < (fx.shards || []).length; s += 1) {
        const sh = fx.shards[s];
        sh.x += sh.vx * rDt;
        sh.y += sh.vy * rDt;
        sh.vy += 420 * rDt;
      }
      if (fx.elapsed >= fx.duration) this.activeClawFx.splice(i, 1);
    }
  }

  _triggerImpact(monster, onPlayerDamaged, cb) {
    this.clawTearTriggerCount += 1;
    this.lastHitStopMs = MELEE_TIMING.HIT_STOP_MS;
    const cx = this.viewport.width * 0.5;
    const cy = this.viewport.height * 0.50;
    const claws = buildWillowLeafClaws(cx, cy, this.viewport.width, this.viewport.height, this.clawTearTriggerCount);
    this.activeClawFx.push({
      sourceId: monster.id,
      elapsed: 0,
      duration: MELEE_TIMING.CLAW_RESIDUE_SEC,
      centerX: cx,
      centerY: cy,
      layers: 4,
      geometryKind: 'willow_leaf_polygon',
      claws,
      shards: createShards(cx, cy, this.clawTearTriggerCount)
    });
    this.shakeTimerSec = 0.24;
    this.shakeMagnitudePx = 8;
    if (this.audio && typeof this.audio.play === 'function') this.audio.play('claw_tear');
    if (cb && typeof cb.onImpactClaw === 'function') {
      cb.onImpactClaw(monster, { hitStopSec: MELEE_TIMING.HIT_STOP_MS / 1000, hitStopMs: MELEE_TIMING.HIT_STOP_MS });
    }
    if (this.playerIframeSec <= 0) {
      this.playerIframeSec = MELEE_TIMING.PLAYER_IFRAME_SEC;
      this.playerStatusLabel = '受创！';
      if (typeof onPlayerDamaged === 'function') {
        onPlayerDamaged({ monsterId: monster.id, damage: monster.damage, bypassedIframe: false, timePenaltySec: 0 });
      }
    }
  }

  renderMeleeOverlay(ctx) {
    if (!ctx || this.activeClawFx.length === 0) return 0;
    let drawCalls = 0;
    const w = this.viewport.width;
    const h = this.viewport.height;

    for (let fi = 0; fi < this.activeClawFx.length; fi += 1) {
      const fx = this.activeClawFx[fi];
      const p = Math.min(1, fx.elapsed / Math.max(0.05, fx.duration));
      const ra = Math.max(0, 1 - p);
      const flashAlpha = Math.max(0, 1 - p * 2.8);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 第 1 层：屏幕四周受创暗红径向雾边 + 边缘警报红晕
      if (typeof ctx.createRadialGradient === 'function') {
        const innerR = Math.min(w, h) * 0.34;
        const outerR = Math.hypot(w * 0.5, h * 0.5);
        const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, innerR, w * 0.5, h * 0.5, outerR);
        vig.addColorStop(0, 'rgba(128, 12, 16, 0)');
        vig.addColorStop(0.68, `rgba(148, 14, 18, ${(0.24 * ra).toFixed(3)})`);
        vig.addColorStop(1, `rgba(176, 16, 20, ${(0.56 * ra).toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
        drawCalls += 1;
      }
      ctx.fillStyle = `rgba(175, 18, 22, ${(0.28 * ra).toFixed(3)})`;
      ctx.fillRect(0, 0, w, 24);
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillRect(0, 24, 14, Math.max(0, h - 48));
      ctx.fillRect(w - 14, 24, 14, Math.max(0, h - 48));
      drawCalls += 4;

      // 第 2 & 3 层：3 道双端锐利收锋、中腹饱满的「柳叶多边形」爪痕（外层赤红血煞 #c92a2a + 内核熔金锋刃 #ffd89b）
      const claws = fx.claws || [];
      for (let ci = 0; ci < claws.length; ci += 1) {
        const claw = claws[ci];
        // 底层焦黑暗血残影
        fillPolygonSafe(ctx, claw.shadowPoly, `rgba(38, 6, 8, ${(0.72 * ra).toFixed(3)})`);
        drawCalls += 1;

        // 外层赤红血煞柳叶填充 (#c92a2a)
        ctx.globalAlpha = Number((0.92 * ra).toFixed(3));
        fillPolygonSafe(ctx, claw.outerPoly, '#c92a2a');
        drawCalls += 1;

        // 内核熔金锋刃柳叶填充 (#ffd89b)
        ctx.globalAlpha = Number((0.96 * ra).toFixed(3));
        fillPolygonSafe(ctx, claw.corePoly, '#ffd89b');
        drawCalls += 1;

        // 初帧苍白炙热锋脊闪光
        if (flashAlpha > 0.02) {
          ctx.globalAlpha = Number(flashAlpha.toFixed(3));
          fillPolygonSafe(ctx, claw.flashPoly, '#fff8e6');
          drawCalls += 1;
        }
        ctx.globalAlpha = 1;

        // 第 4 层：每道柳叶两侧 2~3 条折线状玻璃碎屏冰裂侧刺 + 冰晶反光切面
        const barbs = claw.sideBarbs || [];
        for (let bi = 0; bi < barbs.length; bi += 1) {
          const b = barbs[bi];
          const pts = b.points;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let pi = 1; pi < pts.length; pi += 1) {
            ctx.lineTo(pts[pi].x, pts[pi].y);
          }
          ctx.strokeStyle = `rgba(225, 246, 255, ${(0.82 * ra).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          drawCalls += 1;

          if (b.fork && b.fork.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(b.fork[0].x, b.fork[0].y);
            ctx.lineTo(b.fork[1].x, b.fork[1].y);
            ctx.strokeStyle = `rgba(255, 216, 155, ${(0.58 * ra).toFixed(3)})`;
            ctx.lineWidth = 1.0;
            ctx.stroke();
            drawCalls += 1;
          }
        }
        const facets = claw.facets || [];
        for (let fci = 0; fci < facets.length; fci += 1) {
          fillPolygonSafe(ctx, facets[fci], `rgba(232, 248, 255, ${(0.34 * ra).toFixed(3)})`);
          drawCalls += 1;
        }
      }

      // 高光碎石迸溅粒子
      const shards = fx.shards || [];
      for (let si = 0; si < shards.length; si += 1) {
        const sh = shards[si];
        const sz = Math.max(1.6, sh.size * (1 - 0.35 * p));
        ctx.fillStyle = `rgba(42, 30, 24, ${(0.88 * ra).toFixed(3)})`;
        ctx.fillRect(sh.x - sz * 0.65, sh.y - sz * 0.65, sz * 1.3, sz * 1.3);
        ctx.fillStyle = sh.bright
          ? `rgba(255, 244, 206, ${(0.96 * ra).toFixed(3)})`
          : `rgba(255, 182, 64, ${(0.92 * ra).toFixed(3)})`;
        ctx.fillRect(sh.x - sz * 0.42, sh.y - sz * 0.42, sz * 0.85, sz * 0.85);
        drawCalls += 2;
      }

      ctx.restore();
    }
    return drawCalls;
  }
}

module.exports = {
  MeleeAttackVfxSystem,
  MELEE_TIMING,
  buildWillowPolygon,
  buildWillowLeafClaws
};
