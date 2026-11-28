/**
 * PetrifyShatterSystem.js
 * 首领/精英击杀三段式玄石石化爆裂高光特效系统（共享底座，零 GC 对象池驱动）
 * 0~180ms: 玄石冷灰 #595f69 去色锁帧与冲击环
 * 180~400ms: 命中点径向 12 道熔金折线裂纹蔓延 + ±3px 高频蓄能微颤
 * 400~820ms: 12 片凸多边形 ctx.clip() 裁剪碎石带暗金断口飞溅、自转、单次重力反弹后归还 ObjectPool
 */

let SharedObjectPool = null;
try {
  const mod = require('./ObjectPool');
  SharedObjectPool = mod && mod.ObjectPool ? mod.ObjectPool : null;
} catch (e) {
  SharedObjectPool = null;
}

class FallbackObjectPool {
  constructor(factoryFn, resetFn, cap) {
    this._factory = factoryFn;
    this._reset = resetFn || ((x) => x);
    this._free = [];
    this._active = [];
    const n = Math.max(4, cap || 24);
    for (let i = 0; i < n; i += 1) {
      const it = this._factory();
      it._inUse = false;
      this._free.push(it);
    }
  }
  acquire() {
    const it = this._free.length > 0 ? this._free.pop() : this._factory();
    this._reset(it);
    it._inUse = true;
    this._active.push(it);
    return it;
  }
  release(it) {
    const idx = this._active.indexOf(it);
    if (idx === -1) return;
    it._inUse = false;
    const last = this._active.length - 1;
    if (idx !== last) this._active[idx] = this._active[last];
    this._active.pop();
    this._free.push(it);
  }
  releaseAll() {
    while (this._active.length > 0) {
      const it = this._active.pop();
      it._inUse = false;
      this._free.push(it);
    }
  }
  activeCount() {
    return this._active.length;
  }
  getActiveList() {
    return this._active;
  }
}

const PoolCtor = SharedObjectPool || FallbackObjectPool;

const PETRIFY_PHASE_MS = Object.freeze({
  FREEZE_END: 180,
  CRACK_END: 400,
  SHATTER_END: 820,
  CRACK_COUNT: 12,
  SHARD_COUNT: 12,
  STONE_COLOR: '#595f69',
  CRACK_GOLD: '#ffb833',
  TREMOR_AMP_PX: 3
});

function buildRadialCracks(hitX, hitY, radius, seed) {
  const cracks = [];
  const count = PETRIFY_PHASE_MS.CRACK_COUNT;
  for (let i = 0; i < count; i += 1) {
    const baseAng = (i / count) * Math.PI * 2 + Math.sin(seed * 1.7 + i * 2.3) * 0.14;
    const len = radius * (0.78 + 0.42 * Math.abs(Math.cos(i * 1.9 + seed)));
    const pts = [{ x: hitX, y: hitY }];
    const segs = 4;
    for (let s = 1; s <= segs; s += 1) {
      const frac = s / segs;
      const perpAng = baseAng + Math.PI * 0.5;
      const zig = ((s + i) % 2 === 0 ? 1 : -1) * (4 + (i % 3) * 2.2) * (1 - frac * 0.35);
      pts.push({
        x: hitX + Math.cos(baseAng) * len * frac + Math.cos(perpAng) * zig,
        y: hitY + Math.sin(baseAng) * len * frac + Math.sin(perpAng) * zig
      });
    }
    cracks.push({ angle: baseAng, points: pts });
  }
  return cracks;
}

function fillConvexShardVertices(targetVerts, shardRadius, idx) {
  targetVerts.length = 0;
  const sides = idx % 2 === 0 ? 5 : 4;
  for (let k = 0; k < sides; k += 1) {
    const a = (k / sides) * Math.PI * 2 + (idx * 0.37);
    const rr = shardRadius * (0.74 + 0.34 * Math.abs(Math.sin(a * 1.6 + idx)));
    targetVerts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
  }
}

class PetrifyShatterSystem {
  constructor(options) {
    const o = options || {};
    this.audio = o.audioManager || null;
    this.effects = [];
    this.seq = 0;
    this.totalTriggered = 0;
    this.clipCalls = 0;
    this.bouncesObserved = 0;

    this.shardPool = new PoolCtor(
      () => ({
        x: 0, y: 0, vx: 0, vy: 0,
        rot: 0, vRot: 0,
        groundY: 560, bounced: false,
        size: 12, sprite: null,
        cropX: 0, cropY: 0,
        verts: []
      }),
      (sh) => {
        sh.x = 0; sh.y = 0; sh.vx = 0; sh.vy = 0;
        sh.rot = 0; sh.vRot = 0; sh.bounced = false;
        sh.sprite = null; sh.verts.length = 0;
      },
      36
    );
  }

  triggerKillPetrify(cfg) {
    const c = cfg || {};
    this.seq += 1;
    this.totalTriggered += 1;
    const x = Number(c.x) || 195;
    const y = Number(c.y) || 340;
    const radius = Math.max(26, Number(c.radius) || 48);
    const hitX = typeof c.hitX === 'number' ? c.hitX : x;
    const hitY = typeof c.hitY === 'number' ? c.hitY : (y - radius * 0.15);
    const groundY = typeof c.groundY === 'number' ? c.groundY : (y + radius * 1.35);

    const fx = {
      id: this.seq,
      x,
      y,
      hitX,
      hitY,
      radius,
      groundY,
      isBoss: Boolean(c.isBoss),
      sprite: c.sprite || null,
      elapsedMs: 0,
      phase: 'freeze',
      crackAudioFired: false,
      shattered: false,
      tremorX: 0,
      tremorY: 0,
      cracks: buildRadialCracks(hitX, hitY, radius, this.seq),
      shards: []
    };
    this.effects.push(fx);
    if (this.audio && typeof this.audio.play === 'function') {
      this.audio.play('petrify_crack');
    }
    return fx;
  }

  _spawnShatterShards(fx) {
    if (fx.shattered) return;
    fx.shattered = true;
    const n = PETRIFY_PHASE_MS.SHARD_COUNT;
    for (let i = 0; i < n; i += 1) {
      const sh = this.shardPool.acquire();
      const ang = (i / n) * Math.PI * 2 + (fx.id % 5) * 0.12;
      const radialDist = fx.radius * (0.24 + (i % 3) * 0.22);
      const speed = 155 + (i % 4) * 52 + (fx.isBoss ? 36 : 0);
      sh.x = fx.x + Math.cos(ang) * radialDist;
      sh.y = fx.y + Math.sin(ang) * radialDist;
      sh.vx = Math.cos(ang) * speed;
      sh.vy = Math.sin(ang) * speed - 125;
      sh.rot = ang;
      sh.vRot = ((i % 2 === 0) ? 1 : -1) * (5.2 + (i % 3) * 2.4);
      sh.groundY = fx.groundY + (i % 3) * 7;
      sh.bounced = false;
      sh.size = Math.max(9, Math.min(20, fx.radius * (0.24 + (i % 3) * 0.05)));
      sh.sprite = fx.sprite || null;
      sh.cropX = Math.cos(ang) * fx.radius * 0.35;
      sh.cropY = Math.sin(ang) * fx.radius * 0.35;
      fillConvexShardVertices(sh.verts, sh.size, i);
      fx.shards.push(sh);
    }
    if (this.audio && typeof this.audio.play === 'function') {
      this.audio.play('petrify_shatter');
    }
  }

  _releaseEffectShards(fx) {
    if (!fx || !fx.shards) return;
    for (let i = 0; i < fx.shards.length; i += 1) {
      this.shardPool.release(fx.shards[i]);
    }
    fx.shards.length = 0;
  }

  update(rawDtSec) {
    const dt = Math.max(0, Number(rawDtSec) || 0);
    const dtMs = dt * 1000;
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const fx = this.effects[i];
      fx.elapsedMs += dtMs;

      if (fx.elapsedMs < PETRIFY_PHASE_MS.FREEZE_END) {
        fx.phase = 'freeze';
        fx.tremorX = 0;
        fx.tremorY = 0;
      } else if (fx.elapsedMs < PETRIFY_PHASE_MS.CRACK_END) {
        fx.phase = 'crack';
        const sec = fx.elapsedMs * 0.001;
        fx.tremorX = Math.sin(sec * 220) * PETRIFY_PHASE_MS.TREMOR_AMP_PX;
        fx.tremorY = Math.cos(sec * 195) * PETRIFY_PHASE_MS.TREMOR_AMP_PX;
        if (!fx.crackAudioFired) {
          fx.crackAudioFired = true;
          if (this.audio && typeof this.audio.play === 'function') {
            this.audio.play('petrify_crack');
          }
        }
      } else if (fx.elapsedMs < PETRIFY_PHASE_MS.SHATTER_END) {
        fx.phase = 'shatter';
        fx.tremorX = 0;
        fx.tremorY = 0;
        if (!fx.shattered) {
          this._spawnShatterShards(fx);
        }
        for (let si = 0; si < fx.shards.length; si += 1) {
          const sh = fx.shards[si];
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          sh.vy += 820 * dt;
          sh.rot += sh.vRot * dt;
          if (!sh.bounced && sh.y >= sh.groundY) {
            sh.y = sh.groundY;
            sh.vy = -Math.max(70, Math.abs(sh.vy) * 0.44);
            sh.vx *= 0.66;
            sh.vRot *= 0.6;
            sh.bounced = true;
            this.bouncesObserved += 1;
          } else if (sh.bounced && sh.y > sh.groundY) {
            sh.y = sh.groundY;
            sh.vy = 0;
            sh.vx *= 0.85;
          }
        }
      } else {
        this._releaseEffectShards(fx);
        this.effects.splice(i, 1);
      }
    }
  }

  render(ctx) {
    if (!ctx || this.effects.length === 0) return 0;
    let drawCalls = 0;
    for (let i = 0; i < this.effects.length; i += 1) {
      const fx = this.effects[i];
      if (fx.phase === 'freeze' || fx.phase === 'crack') {
        const cx = fx.x + fx.tremorX;
        const cy = fx.y + fx.tremorY;
        ctx.save();

        // 玄石冷灰 #595f69 去色锁帧雕像体
        ctx.fillStyle = PETRIFY_PHASE_MS.STONE_COLOR;
        ctx.beginPath();
        ctx.arc(cx, cy, fx.radius, 0, Math.PI * 2);
        if (typeof ctx.fill === 'function') ctx.fill();
        ctx.strokeStyle = 'rgba(210, 218, 228, 0.58)';
        ctx.lineWidth = 2;
        ctx.stroke();
        drawCalls += 2;

        // 0~180ms 锁帧冲击环
        if (fx.phase === 'freeze') {
          const fp = Math.min(1, fx.elapsedMs / PETRIFY_PHASE_MS.FREEZE_END);
          ctx.strokeStyle = `rgba(182, 198, 216, ${(0.88 * (1 - fp)).toFixed(3)})`;
          ctx.lineWidth = 3.2 * (1 - fp * 0.5);
          ctx.beginPath();
          ctx.arc(cx, cy, fx.radius * (0.85 + fp * 0.95), 0, Math.PI * 2);
          ctx.stroke();
          drawCalls += 1;
        }

        // 180~400ms 命中点径向 12 道熔金折线裂纹蔓延
        if (fx.phase === 'crack') {
          const cp = Math.min(1, (fx.elapsedMs - PETRIFY_PHASE_MS.FREEZE_END) / (PETRIFY_PHASE_MS.CRACK_END - PETRIFY_PHASE_MS.FREEZE_END));
          const cracks = fx.cracks;
          for (let ci = 0; ci < cracks.length; ci += 1) {
            const pts = cracks[ci].points;
            const maxSeg = Math.max(1, Math.ceil((pts.length - 1) * cp));
            ctx.beginPath();
            ctx.moveTo(pts[0].x + fx.tremorX, pts[0].y + fx.tremorY);
            for (let pi = 1; pi <= maxSeg; pi += 1) {
              const prev = pts[pi - 1];
              const cur = pts[pi];
              const segFrac = pi === maxSeg ? Math.min(1, (cp * (pts.length - 1)) - (pi - 1)) : 1;
              const px = prev.x + (cur.x - prev.x) * Math.max(0.2, segFrac) + fx.tremorX;
              const py = prev.y + (cur.y - prev.y) * Math.max(0.2, segFrac) + fx.tremorY;
              ctx.lineTo(px, py);
            }
            ctx.strokeStyle = PETRIFY_PHASE_MS.CRACK_GOLD;
            ctx.lineWidth = 2.4;
            ctx.stroke();
            ctx.strokeStyle = '#fff5cf';
            ctx.lineWidth = 1.0;
            ctx.stroke();
            drawCalls += 2;
          }
        }
        ctx.restore();
      } else if (fx.phase === 'shatter') {
        const sp = Math.min(1, (fx.elapsedMs - PETRIFY_PHASE_MS.CRACK_END) / (PETRIFY_PHASE_MS.SHATTER_END - PETRIFY_PHASE_MS.CRACK_END));
        const alpha = Math.max(0, 1 - Math.max(0, sp - 0.55) / 0.45);
        for (let si = 0; si < fx.shards.length; si += 1) {
          const sh = fx.shards[si];
          const verts = sh.verts;
          if (!verts || verts.length < 3) continue;
          ctx.save();
          ctx.globalAlpha = Number(alpha.toFixed(3));
          ctx.translate(sh.x, sh.y);
          ctx.rotate(sh.rot);

          ctx.beginPath();
          ctx.moveTo(verts[0].x, verts[0].y);
          for (let vi = 1; vi < verts.length; vi += 1) {
            ctx.lineTo(verts[vi].x, verts[vi].y);
          }
          if (typeof ctx.closePath === 'function') ctx.closePath();

          // 凸多边形 ctx.clip() 裁剪碎石体 + 暗金熔岩断口
          if (typeof ctx.clip === 'function') {
            ctx.clip();
            this.clipCalls += 1;
          }
          ctx.fillStyle = PETRIFY_PHASE_MS.STONE_COLOR;
          ctx.fillRect(-sh.size * 1.4, -sh.size * 1.4, sh.size * 2.8, sh.size * 2.8);
          if (sh.sprite && typeof ctx.drawImage === 'function') {
            try {
              ctx.globalAlpha = Number((alpha * 0.45).toFixed(3));
              ctx.drawImage(sh.sprite, -sh.size - sh.cropX * 0.2, -sh.size - sh.cropY * 0.2, sh.size * 2.2, sh.size * 2.2);
              ctx.globalAlpha = Number(alpha.toFixed(3));
            } catch (e) {
              // Ignore invalid sprite fallback
            }
          }
          // 暗金灼裂断口光带
          ctx.strokeStyle = '#d98a26';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.strokeStyle = '#ffe394';
          ctx.lineWidth = 1.0;
          ctx.stroke();
          ctx.restore();
          drawCalls += 3;
        }
      }
    }
    return drawCalls;
  }

  releaseAll() {
    for (let i = 0; i < this.effects.length; i += 1) {
      this._releaseEffectShards(this.effects[i]);
    }
    this.effects.length = 0;
    this.shardPool.releaseAll();
  }

  getPoolStats() {
    return {
      activeEffects: this.effects.length,
      activeShards: this.shardPool.activeCount(),
      totalTriggered: this.totalTriggered,
      clipCalls: this.clipCalls,
      bouncesObserved: this.bouncesObserved
    };
  }
}

module.exports = {
  PetrifyShatterSystem,
  PETRIFY_PHASE_MS
};
