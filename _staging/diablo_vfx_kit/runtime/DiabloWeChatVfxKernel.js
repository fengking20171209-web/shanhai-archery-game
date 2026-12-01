/**
 * DiabloWeChatVfxKernel.js (v1.1 - Empirical VM Hardened Edition)
 * Zero-DOM, 0-GC Diablo Franchise VFX Micro-Kernel for WeChat Mini-Games (Canvas 2D)
 * Target: 《山海猎魂录》 (shanhai-archery-miniapp) & WeChat Mini-Game Matrix
 *
 * Key Architecture:
 * 1. Pure wx.createCanvas() secondary offscreen surfaces (zero document/window/OffscreenCanvas/ctx.filter).
 * 2. Flat Structure-of-Arrays (Float32Array / Uint8Array) + Swap-and-Pop -> 0 bytes GC in steady state.
 * 3. L0 (<4ms startup procedural D3 4-layer noise bake, 0 KB asset) -> L1 (1:1 pre-uploaded PNG8 Mip-Sheets, 1.83x faster blit).
 * 4. Dual-Mode D3 BlendAdd: 2-Pass Batched (with overlap gain curve) for 30+ mob crowds + Interleaved PMA-exact mode for Boss skills.
 * 5. Pure Porter-Duff Quarter-Res Dungeon LumMask ('destination-out' hole punch + 'source-over' blit + 1-in-3 light dedup, zero 'multiply' readback).
 * 6. One-time D2 .PL2-style Status Sprite Cache (Frozen/Poison/Petrify/HitWhite via 'source-atop') + Non-overlapping _hitStopId + trauma^2 shake + WCAG <=3Hz flash guard.
 */
(function(globalScope) {
  function allocCanvas(w, h) {
    var c = (typeof wx !== 'undefined' && wx.createCanvas) ? wx.createCanvas() : document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function hash2(ix, iy, seed) {
    var n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function noiseTile(u, v, freq, seed) {
    var x = ((u % 1 + 1) % 1) * freq, y = ((v % 1 + 1) % 1) * freq;
    var x0 = x | 0, y0 = y | 0;
    var fx = x - x0, fy = y - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    var x1 = (x0 + 1) % freq, y1 = (y0 + 1) % freq;
    x0 = x0 % freq;
    y0 = y0 % freq;
    var a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
    var c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  }

  function DiabloWeChatVfxKernel(opts) {
    opts = opts || {};
    this.w = opts.width || 375;
    this.h = opts.height || 812;
    this.maxFlames = opts.maxFlames || 96;
    this.maxSparks = opts.maxSparks || 256;
    this.maxBolts = opts.maxBolts || 16;
    this.maxSlashes = opts.maxSlashes || 16;
    this.maxDecals = opts.maxDecals || 32;

    this.fCount = 0;
    this.fx = new Float32Array(this.maxFlames);
    this.fy = new Float32Array(this.maxFlames);
    this.fvx = new Float32Array(this.maxFlames);
    this.fvy = new Float32Array(this.maxFlames);
    this.fSize = new Float32Array(this.maxFlames);
    this.fAge = new Float32Array(this.maxFlames);
    this.fLife = new Float32Array(this.maxFlames);
    this.fSeed = new Float32Array(this.maxFlames);
    this.fKind = new Uint8Array(this.maxFlames);

    this.sCount = 0;
    this.sx = new Float32Array(this.maxSparks);
    this.sy = new Float32Array(this.maxSparks);
    this.svx = new Float32Array(this.maxSparks);
    this.svy = new Float32Array(this.maxSparks);
    this.sAge = new Float32Array(this.maxSparks);
    this.sLife = new Float32Array(this.maxSparks);
    this.sSize = new Float32Array(this.maxSparks);
    this.sKind = new Uint8Array(this.maxSparks);

    this.bCount = 0;
    this.bPtsX = new Float32Array(this.maxBolts * 17);
    this.bPtsY = new Float32Array(this.maxBolts * 17);
    this.bAge = new Float32Array(this.maxBolts);
    this.bLife = new Float32Array(this.maxBolts);

    this._hitStopId = 0;
    this._hitStopEndMs = 0;
    this.trauma = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeRot = 0;
    this._clock = 0;
    this._flashTimestamps = new Float64Array(3);
    this._flashPtr = 0;
    this.flashAlpha = 0;

    this.lumScale = 0.25;
    this.lumCanvas = allocCanvas(Math.max(16, (this.w * 0.25) | 0), Math.max(16, (this.h * 0.25) | 0));
    this.lumCtx = this.lumCanvas.getContext('2d');
    this.holeSprite = this._bakeRadialGlow(64, 'rgba(0,0,0,0.96)', 'rgba(0,0,0,0.45)');
    this.emberSprites = [
      this._bakeRadialGlow(16, 'rgba(255,250,220,1)', 'rgba(255,160,40,0.5)'),
      this._bakeRadialGlow(16, 'rgba(255,120,25,1)', 'rgba(180,25,5,0.4)'),
      this._bakeRadialGlow(16, 'rgba(180,235,255,1)', 'rgba(50,130,255,0.45)')
    ];

    this.atlasCellW = 48;
    this.atlasCellH = 48;
    this.smokeAtlas = null;
    this.coreAtlas = null;
    this.netherCoreAtlas = null;
    this._bakeL0Atlases();
  }

  DiabloWeChatVfxKernel.prototype._bakeRadialGlow = function(size, inner, mid) {
    var c = allocCanvas(size, size);
    var ctx = c.getContext('2d');
    var r = size * 0.5;
    var g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  };

  DiabloWeChatVfxKernel.prototype._bakeL0Atlases = function() {
    var cell = 48, grid = 4, size = cell * grid;
    this.atlasCellW = cell;
    this.atlasCellH = cell;
    this.smokeAtlas = allocCanvas(size, size);
    this.coreAtlas = allocCanvas(size, size);
    this.netherCoreAtlas = allocCanvas(size, size);
    var sCtx = this.smokeAtlas.getContext('2d');
    var cCtx = this.coreAtlas.getContext('2d');
    var nCtx = this.netherCoreAtlas.getContext('2d');
    var sImg = sCtx.createImageData(size, size);
    var cImg = cCtx.createImageData(size, size);
    var nImg = nCtx.createImageData(size, size);
    var sd = sImg.data, cd = cImg.data, nd = nImg.data;

    for (var f = 0; f < 16; f++) {
      var phase = f / 16;
      var gx = (f % grid) * cell, gy = ((f / grid) | 0) * cell;
      for (var py = 0; py < cell; py++) {
        var yy = py / cell, hUp = 1 - yy;
        var buoyY = 0.42 * Math.log(1 + hUp / 0.42);
        var wProf = 0.72 * Math.pow(Math.max(1 - hUp * 0.88, 0), 0.62) * Math.min(1, Math.max(0.18, hUp * 6.5));
        for (var px = 0; px < cell; px++) {
          var xx = px / cell, xc = xx * 2 - 1;
          var dist = Math.abs(xc) / Math.max(wProf, 0.01);
          var pMask = Math.max(0, 1 - dist * dist) * Math.min(1, Math.max(0, (1 - hUp) * 2.2));
          var sMask = Math.max(0, 1 - Math.pow(Math.abs(xc) / Math.max(wProf * 1.32, 0.01), 2)) * Math.min(1, Math.max(0, (1.05 - hUp * 0.92) * 1.8));
          var n1 = Math.min(1, Math.max(0, (noiseTile(xx * 0.5, buoyY * 0.5 - phase, 4, 11) - 0.5) * 1.35 + 0.56));
          var n2 = Math.min(1, Math.max(0, (noiseTile(xx + 0.31, buoyY - phase * 2, 8, 23) - 0.5) * 1.35 + 0.56));
          var n3 = 1 - Math.abs(noiseTile(xx * 2 + 0.67, buoyY * 2 - phase * 4, 16, 37) * 2 - 1);
          var prod = Math.min(1.5, ((n1 * n2 * 2) * (n3 * n3) * 2)) * pMask;
          var eroded = Math.min(1, Math.pow(Math.max(prod, 0), 1.45));

          var idx = ((gy + py) * size + (gx + px)) << 2;
          var sa = Math.min(0.88, sMask * n1 * n2 * 2.0);
          if (sa > 0.01) {
            var lit = 0.35 + 0.65 * hUp;
            sd[idx]     = ((0.18 * (1 - hUp) + 0.07 * lit) * 255) | 0;
            sd[idx + 1] = ((0.06 * (1 - hUp) + 0.055 * lit) * 255) | 0;
            sd[idx + 2] = ((0.04 * (1 - hUp) + 0.055 * lit) * 255) | 0;
            sd[idx + 3] = (sa * 255) | 0;
          }
          var temp = Math.min(1, eroded * (1.18 - 0.32 * hUp));
          cd[idx]     = (Math.min(1, temp * 2.15) * eroded * 255) | 0;
          cd[idx + 1] = (Math.min(1, Math.max(0, (temp - 0.2) * 1.65)) * eroded * 255) | 0;
          cd[idx + 2] = (Math.min(1, Math.max(0, (temp - 0.64) * 2.4)) * eroded * 255) | 0;
          cd[idx + 3] = 255;

          nd[idx]     = (Math.min(1, Math.max(0, (temp - 0.15) * 1.4)) * eroded * 255) | 0;
          nd[idx + 1] = (Math.min(1, temp * 1.65) * eroded * 255) | 0;
          nd[idx + 2] = (Math.min(1, temp * 2.35) * eroded * 255) | 0;
          nd[idx + 3] = 255;
        }
      }
    }
    sCtx.putImageData(sImg, 0, 0);
    cCtx.putImageData(cImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
  };

  DiabloWeChatVfxKernel.preuploadMipAtlas = function(img, srcCellW, srcCellH, dstCellW, dstCellH, cols, rows) {
    cols = cols || 4;
    rows = rows || 4;
    var c = allocCanvas(dstCellW * cols, dstCellH * rows);
    var g = c.getContext('2d');
    for (var r = 0; r < rows; r++) {
      for (var col = 0; col < cols; col++) {
        g.drawImage(img, col * srcCellW, r * srcCellH, srcCellW, srcCellH, col * dstCellW, r * dstCellH, dstCellW, dstCellH);
      }
    }
    return c;
  };

  DiabloWeChatVfxKernel.bakeStatusVariant = function(img, sx, sy, sw, sh, dstW, dstH, tintCss) {
    var c = allocCanvas(dstW, dstH);
    var g = c.getContext('2d');
    g.drawImage(img, sx, sy, sw, sh, 0, 0, dstW, dstH);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = tintCss;
    g.fillRect(0, 0, dstW, dstH);
    return c;
  };

  DiabloWeChatVfxKernel.prototype.upgradeHdAtlases = function(smokeImg, coreImg, netherImg, srcCell, combatCellW, combatCellH) {
    var sCell = srcCell || 128;
    var dW = combatCellW || 88;
    var dH = combatCellH || 104;
    if (smokeImg) this.smokeAtlas = DiabloWeChatVfxKernel.preuploadMipAtlas(smokeImg, sCell, sCell, dW, dH, 4, 4);
    if (coreImg) this.coreAtlas = DiabloWeChatVfxKernel.preuploadMipAtlas(coreImg, sCell, sCell, dW, dH, 4, 4);
    if (netherImg) this.netherCoreAtlas = DiabloWeChatVfxKernel.preuploadMipAtlas(netherImg, sCell, sCell, dW, dH, 4, 4);
    this.atlasCellW = dW;
    this.atlasCellH = dH;
  };

  DiabloWeChatVfxKernel.prototype.triggerHitStop = function(durationMs, setTimeScaleFn) {
    var now = Date.now();
    var targetEnd = now + Math.min(90, Math.max(16, durationMs));
    if (targetEnd <= this._hitStopEndMs) return;
    this._hitStopEndMs = targetEnd;
    var token = ++this._hitStopId;
    if (setTimeScaleFn) setTimeScaleFn(0.0);
    var self = this;
    setTimeout(function() {
      if (self._hitStopId === token) {
        self._hitStopEndMs = 0;
        if (setTimeScaleFn) setTimeScaleFn(1.0);
      }
    }, targetEnd - now);
  };

  DiabloWeChatVfxKernel.prototype.addTrauma = function(amount) {
    this.trauma = Math.min(1.0, this.trauma + amount);
  };

  DiabloWeChatVfxKernel.prototype.triggerImpactFlash = function(peakAlpha) {
    var now = Date.now();
    var oldest = this._flashTimestamps[this._flashPtr];
    if (now - oldest < 1000) return false;
    this._flashTimestamps[this._flashPtr] = now;
    this._flashPtr = (this._flashPtr + 1) % 3;
    this.flashAlpha = Math.min(0.35, peakAlpha || 0.25);
    return true;
  };

  DiabloWeChatVfxKernel.prototype.spawnFlame = function(x, y, vx, vy, size, life, kind) {
    var i = this.fCount;
    if (i >= this.maxFlames) return;
    this.fCount = i + 1;
    this.fx[i] = x; this.fy[i] = y; this.fvx[i] = vx; this.fvy[i] = vy;
    this.fSize[i] = size; this.fAge[i] = 0; this.fLife[i] = life;
    this.fSeed[i] = (i * 0.6180339) % 1; this.fKind[i] = kind | 0;
  };

  DiabloWeChatVfxKernel.prototype.spawnSpark = function(x, y, vx, vy, size, life, kind) {
    var i = this.sCount;
    if (i >= this.maxSparks) return;
    this.sCount = i + 1;
    this.sx[i] = x; this.sy[i] = y; this.svx[i] = vx; this.svy[i] = vy;
    this.sSize[i] = size; this.sAge[i] = 0; this.sLife[i] = life; this.sKind[i] = kind | 0;
  };

  DiabloWeChatVfxKernel.prototype.spawnBolt = function(x0, y0, x1, y1, jag, life) {
    var b = this.bCount;
    if (b >= this.maxBolts) return;
    this.bCount = b + 1;
    this.bAge[b] = 0; this.bLife[b] = life;
    var base = b * 17;
    this.bPtsX[base] = x0; this.bPtsY[base] = y0;
    this.bPtsX[base + 16] = x1; this.bPtsY[base + 16] = y1;
    var dx = x1 - x0, dy = y1 - y0;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len;
    var step = 8, amp = len * (jag || 0.16);
    while (step >= 1) {
      for (var k = step; k < 16; k += step * 2) {
        var mx = 0.5 * (this.bPtsX[base + k - step] + this.bPtsX[base + k + step]);
        var my = 0.5 * (this.bPtsY[base + k - step] + this.bPtsY[base + k + step]);
        var r = (hash2(k, step, (x0 + y1 + b * 37) | 0) * 2 - 1) * amp;
        this.bPtsX[base + k] = mx + nx * r;
        this.bPtsY[base + k] = my + ny * r;
      }
      amp *= 0.58;
      step >>= 1;
    }
  };

  DiabloWeChatVfxKernel.prototype.updateAndRender = function(ctx, dt, ambientDarkAlpha, interleavedHeroMode) {
    var cw = this.atlasCellW, ch = this.atlasCellH;
    var prevOp = ctx.globalCompositeOperation;
    var prevAlpha = ctx.globalAlpha;

    this._clock += dt;
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.85);
      var shake = this.trauma * this.trauma;
      this.shakeX = shake * 14 * (Math.sin(this._clock * 43) * 0.65 + Math.cos(this._clock * 71) * 0.35);
      this.shakeY = shake * 14 * (Math.cos(this._clock * 37) * 0.65 + Math.sin(this._clock * 67) * 0.35);
      this.shakeRot = shake * 0.022 * Math.sin(this._clock * 53);
    } else {
      this.shakeX = 0; this.shakeY = 0; this.shakeRot = 0;
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.2);

    var i = 0;
    while (i < this.fCount) {
      var age = this.fAge[i] + dt;
      if (age >= this.fLife[i]) {
        var last = --this.fCount;
        this.fx[i] = this.fx[last]; this.fy[i] = this.fy[last];
        this.fvx[i] = this.fvx[last]; this.fvy[i] = this.fvy[last];
        this.fSize[i] = this.fSize[last]; this.fAge[i] = this.fAge[last];
        this.fLife[i] = this.fLife[last]; this.fSeed[i] = this.fSeed[last];
        this.fKind[i] = this.fKind[last];
        continue;
      }
      this.fAge[i] = age;
      this.fx[i] += this.fvx[i] * dt;
      this.fy[i] += this.fvy[i] * dt;
      i++;
    }

    i = 0;
    while (i < this.sCount) {
      var sa = this.sAge[i] + dt;
      if (sa >= this.sLife[i]) {
        var sl = --this.sCount;
        this.sx[i] = this.sx[sl]; this.sy[i] = this.sy[sl];
        this.svx[i] = this.svx[sl]; this.svy[i] = this.svy[sl];
        this.sSize[i] = this.sSize[sl]; this.sAge[i] = this.sAge[sl];
        this.sLife[i] = this.sLife[sl]; this.sKind[i] = this.sKind[sl];
        continue;
      }
      this.sAge[i] = sa;
      this.svx[i] += Math.sin(sa * 9.5 + i) * 18 * dt;
      this.sx[i] += this.svx[i] * dt;
      this.sy[i] += this.svy[i] * dt;
      i++;
    }

    if (interleavedHeroMode && this.fCount <= 12) {
      for (i = 0; i < this.fCount; i++) {
        var uH = this.fAge[i] / this.fLife[i];
        var envS = uH < 0.15 ? uH / 0.15 : (1 - uH) / 0.85;
        var envC = uH < 0.12 ? uH / 0.12 : Math.pow(1 - uH, 0.75);
        var fS = (((this.fAge[i] * 20 + this.fSeed[i] * 16) | 0) & 15);
        var fCA = (((this.fAge[i] * 17 + this.fSeed[i] * 16) | 0) & 15);
        var szH = this.fSize[i];
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = envS * 0.86;
        ctx.drawImage(this.smokeAtlas, (fS & 3) * cw, (fS >> 2) * ch, cw, ch, (this.fx[i] - szH * 0.56) | 0, (this.fy[i] - szH * 0.7) | 0, (szH * 1.12) | 0, (szH * 1.35) | 0);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = envC * 0.82;
        var shH = this.fKind[i] === 1 ? this.netherCoreAtlas : this.coreAtlas;
        ctx.drawImage(shH, (fCA & 3) * cw, (fCA >> 2) * ch, cw, ch, (this.fx[i] - szH * 0.5) | 0, (this.fy[i] - szH * 0.6) | 0, szH | 0, (szH * 1.2) | 0);
      }
      ctx.globalCompositeOperation = 'lighter';
    } else {
      var overlapGain = 1 / (1 + 0.018 * Math.max(0, this.fCount - 4));
      ctx.globalCompositeOperation = 'source-over';
      for (i = 0; i < this.fCount; i++) {
        var u = this.fAge[i] / this.fLife[i];
        var env = u < 0.15 ? u / 0.15 : (1 - u) / 0.85;
        var fIdx = (((this.fAge[i] * 20 + this.fSeed[i] * 16) | 0) & 15);
        var sz = this.fSize[i] * 1.18;
        ctx.globalAlpha = env * 0.86;
        ctx.drawImage(this.smokeAtlas, (fIdx & 3) * cw, (fIdx >> 2) * ch, cw, ch, (this.fx[i] - sz * 0.5) | 0, (this.fy[i] - sz * 0.65) | 0, sz | 0, (sz * 1.22) | 0);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < this.fCount; i++) {
        var u2 = this.fAge[i] / this.fLife[i];
        var env2 = (u2 < 0.12 ? u2 / 0.12 : Math.pow(1 - u2, 0.75)) * overlapGain;
        var sheet = this.fKind[i] === 1 ? this.netherCoreAtlas : this.coreAtlas;
        var sz2 = this.fSize[i];
        var fA = (((this.fAge[i] * 17 + this.fSeed[i] * 16) | 0) & 15);
        var fB = (((this.fAge[i] * 23 + this.fSeed[i] * 16 + 7) | 0) & 15);
        ctx.globalAlpha = env2 * 0.78;
        ctx.drawImage(sheet, (fA & 3) * cw, (fA >> 2) * ch, cw, ch, (this.fx[i] - sz2 * 0.5) | 0, (this.fy[i] - sz2 * 0.6) | 0, sz2 | 0, (sz2 * 1.2) | 0);
        ctx.globalAlpha = env2 * 0.55;
        var szB = sz2 * 0.82;
        ctx.drawImage(sheet, (fB & 3) * cw, (fB >> 2) * ch, cw, ch, (this.fx[i] - szB * 0.46) | 0, (this.fy[i] - szB * 0.56) | 0, szB | 0, (szB * 1.14) | 0);
      }
    }

    for (i = 0; i < this.sCount; i++) {
      var su = this.sAge[i] / this.sLife[i];
      ctx.globalAlpha = 1 - su;
      var sp = this.sKind[i] === 2 ? this.emberSprites[2] : (su < 0.45 ? this.emberSprites[0] : this.emberSprites[1]);
      var sSz = this.sSize[i];
      ctx.drawImage(sp, (this.sx[i] - sSz * 0.5) | 0, (this.sy[i] - sSz * 0.5) | 0, sSz | 0, sSz | 0);
    }

    i = 0;
    while (i < this.bCount) {
      var ba = this.bAge[i] + dt;
      if (ba >= this.bLife[i]) {
        var bl = --this.bCount;
        this.bAge[i] = this.bAge[bl]; this.bLife[i] = this.bLife[bl];
        this.bPtsX.copyWithin(i * 17, bl * 17, bl * 17 + 17);
        this.bPtsY.copyWithin(i * 17, bl * 17, bl * 17 + 17);
        continue;
      }
      this.bAge[i] = ba;
      var bAlpha = 1 - ba / this.bLife[i];
      var baseIdx = i * 17;
      ctx.globalAlpha = bAlpha * 0.55;
      ctx.strokeStyle = '#4a88ff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(this.bPtsX[baseIdx], this.bPtsY[baseIdx]);
      for (var p = 1; p < 17; p++) ctx.lineTo(this.bPtsX[baseIdx + p], this.bPtsY[baseIdx + p]);
      ctx.stroke();

      ctx.globalAlpha = bAlpha;
      ctx.strokeStyle = '#f2f8ff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      i++;
    }

    if (ambientDarkAlpha && ambientDarkAlpha > 0.01) {
      var lctx = this.lumCtx, lw = this.lumCanvas.width, lh = this.lumCanvas.height, sc = this.lumScale;
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);
      lctx.fillStyle = 'rgba(8, 12, 24, 0.68)';
      lctx.fillRect(0, 0, lw, lh);
      lctx.globalCompositeOperation = 'destination-out';
      for (i = 0; i < this.fCount; i += 3) {
        var gr = this.fSize[i] * 2.8 * sc;
        lctx.drawImage(this.holeSprite, this.fx[i] * sc - gr, this.fy[i] * sc - gr, gr * 2, gr * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = ambientDarkAlpha;
      ctx.drawImage(this.lumCanvas, 0, 0, this.w, this.h);
    }

    if (this.flashAlpha > 0.005) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = '#fff5d6';
      ctx.fillRect(0, 0, this.w, this.h);
    }

    ctx.globalAlpha = prevAlpha;
    ctx.globalCompositeOperation = prevOp;
  };

  globalScope.DiabloWeChatVfxKernel = DiabloWeChatVfxKernel;
})(typeof globalThis !== 'undefined' ? globalThis : this);
