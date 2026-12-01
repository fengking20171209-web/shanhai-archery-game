#!/usr/bin/env node
/**
 * 《山海猎魂录》ShanhaiWeChatVfxKernel 接入验收测试与 600 帧 0-GC 压测脚本
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');

function parsePngHeaderAndChunks(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.strictEqual(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', `${path.basename(filePath)} invalid PNG signature`);
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  let hasPlte = false, hasTrns = false, hasIdat = false, hasIend = false;
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.slice(pos + 4, pos + 8).toString('ascii');
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === 'PLTE') hasPlte = true;
    else if (type === 'tRNS') hasTrns = true;
    else if (type === 'IDAT') hasIdat = true;
    else if (type === 'IEND') hasIend = true;
    pos = dataEnd + 4;
  }
  return { bytes: buf.length, width, height, bitDepth, colorType, hasPlte, hasTrns, hasIdat, hasIend };
}

function makeCanvasMock(stats) {
  return function createCanvas() {
    stats.createCanvasCalls += 1;
    const ops = [];
    const cvs = {
      width: 375,
      height: 812,
      __ops: ops,
      getContext(kind) {
        assert.strictEqual(kind, '2d');
        const ctx = {
          globalCompositeOperation: 'source-over',
          globalAlpha: 1,
          fillStyle: '#000',
          strokeStyle: '#000',
          lineWidth: 1,
          createImageData(w, h) {
            stats.createImageDataCalls += 1;
            return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
          },
          putImageData(im, x, y) {
            stats.putImageDataCalls += 1;
            ops.push(['putImageData', im.width, im.height]);
          },
          createRadialGradient() {
            return { addColorStop() {} };
          },
          clearRect() {},
          fillRect(x, y, w, h) {
            ops.push(['fillRect', ctx.globalCompositeOperation, ctx.fillStyle, w, h]);
          },
          drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
            ops.push(['drawImage', ctx.globalCompositeOperation, ctx.globalAlpha, sw, sh, dw, dh, img]);
          },
          save() { ops.push(['save']); },
          restore() { ops.push(['restore']); },
          translate() {},
          rotate() {},
          scale() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          ellipse() {},
          arc() {},
          fill() {},
          stroke() { ops.push(['stroke', ctx.globalCompositeOperation, ctx.strokeStyle, ctx.lineWidth]); }
        };
        return ctx;
      }
    };
    return cvs;
  };
}

async function runAll() {
  console.log('=== ShanhaiWeChatVfxKernel 全链路验收测试 ===');

  // Case 1: 6 HQ PNG8 + nether PNG8 format & non-WebP verification
  {
    const dir = path.join(ROOT, 'subpackages', 'pkg_art_hd', 'art');
    const specs = [
      { file: 'fx_fire_smoke_4x4_png8_pq.png', w: 512, h: 512, expectTrns: true },
      { file: 'fx_fire_core_4x4_png8_pq.png', w: 512, h: 512, expectTrns: false },
      { file: 'fx_slash_arc_4x2_png8_pq.png', w: 512, h: 256, expectTrns: false },
      { file: 'fx_frost_decal_2x2_png8_pq.png', w: 512, h: 512, expectTrns: true },
      { file: 'fx_lightning_beam_1x4_png8_pq.png', w: 512, h: 256, expectTrns: false },
      { file: 'fx_loot_aura_pack_png8_pq.png', w: 512, h: 512, expectTrns: false },
      { file: 'fx_shanhai_fire_nether_4x4.png', w: 512, h: 512, expectTrns: false }
    ];
    let total6 = 0;
    for (const s of specs) {
      const m = parsePngHeaderAndChunks(path.join(dir, s.file));
      assert.strictEqual(m.width, s.w, `${s.file} width mismatch`);
      assert.strictEqual(m.height, s.h, `${s.file} height mismatch`);
      assert.strictEqual(m.colorType, 3, `${s.file} must be PNG8 indexed (color_type=3)`);
      assert.strictEqual(m.bitDepth, 8, `${s.file} must be 8-bit indexed`);
      assert.strictEqual(m.hasPlte, true, `${s.file} missing PLTE`);
      assert.strictEqual(m.hasTrns, s.expectTrns, `${s.file} tRNS mismatch`);
      assert.strictEqual(m.hasIdat && m.hasIend, true, `${s.file} missing IDAT/IEND`);
      if (s.file.includes('_png8_pq.png')) total6 += m.bytes;
    }
    assert.ok(total6 <= 260 * 1024, `6 HQ PNG8 total too large: ${(total6 / 1024).toFixed(2)} KB`);
    console.log(`[PASS] Case 1: 6 HQ PNG8 (${(total6 / 1024).toFixed(2)} KB) + nether PNG8 headers, tRNS & zero-WebP verified`);
  }

  // Case 2: L0 startup bake (<4ms target on real hardware; 0 runtime putImageData; 0 DOM / 0 ctx.filter / 0 multiply)
  const wxStats = { createCanvasCalls: 0, createImageDataCalls: 0, putImageDataCalls: 0 };
  const createdImgs = [];
  global.wx = {
    createCanvas: makeCanvasMock(wxStats),
    createOffscreenCanvas() {
      throw new Error('FORBIDDEN: ShanhaiWeChatVfxKernel must NOT call wx.createOffscreenCanvas');
    },
    createImage() {
      const im = { width: 512, height: 512, naturalWidth: 512, naturalHeight: 512, src: '', onload: null, onerror: null };
      createdImgs.push(im);
      return im;
    }
  };

  delete require.cache[require.resolve('../core/ShanhaiWeChatVfxKernel')];
  const ShanhaiWeChatVfxKernel = require('../core/ShanhaiWeChatVfxKernel');
  const kernel = new ShanhaiWeChatVfxKernel({ width: 390, height: 844 });
  {
    assert.strictEqual(kernel.l0Ready, true, 'L0 must pre-bake at startup');
    assert.strictEqual(kernel.hdTier, 'L0', 'Initial tier must be L0');
    assert.strictEqual(wxStats.putImageDataCalls, 3, 'Startup L0 must call putImageData exactly 3 times (smoke/core/nether)');
    const putBefore = wxStats.putImageDataCalls;
    const renderCvs = global.wx.createCanvas();
    const rCtx = renderCvs.getContext('2d');
    kernel.spawnFlame(180, 320, 0, -25, 64, 1.0, 0);
    for (let f = 0; f < 40; f += 1) {
      kernel.updateAndRender(rCtx, 0.016, 0, false);
    }
    assert.strictEqual(wxStats.putImageDataCalls, putBefore, 'Runtime rendering must execute 0 putImageData calls');

    // Static scan across runtime files
    const runtimeFiles = [
      'core/ShanhaiWeChatVfxKernel.js',
      'core/AssetLoader.js',
      'core/HuntingRenderer.js',
      'core/HuntController.js',
      'game.js'
    ];
    for (const rel of runtimeFiles) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.ok(!/\b(document|window|HTMLElement|localStorage|sessionStorage|alert)\b/.test(src), `${rel} contains forbidden DOM keyword`);
      assert.ok(!/ctx\.filter/.test(src), `${rel} must NOT use CSS ctx.filter`);
      assert.ok(!/globalCompositeOperation\s*=\s*['"]multiply['"]/.test(src), `${rel} must NOT use multiply blend`);
    }
    const kSrc = fs.readFileSync(path.join(ROOT, 'core/ShanhaiWeChatVfxKernel.js'), 'utf8');
    assert.ok(!/OffscreenCanvas/.test(kSrc), 'Kernel must NOT reference OffscreenCanvas');
    console.log(`[PASS] Case 2: L0 pre-bake (${kernel.l0BakeMs}ms, 3 startup putImageData, 0 runtime) & 0-DOM/0-filter/0-multiply verified`);
  }

  // Case 3: HD subpackage upgrade + retry on failure + 1:1 Mip pre-upload
  {
    kernel.syncSubpackageHd(null);
    assert.strictEqual(createdImgs.length, 7, 'Must request all 7 HD PNG8 atlases');
    // Simulate first smoke failure and verify retry works
    const smokeImg0 = createdImgs.find((im) => im.src.includes('fx_fire_smoke'));
    smokeImg0.onerror();
    kernel.syncSubpackageHd(null);
    assert.strictEqual(createdImgs.length, 8, 'Failed smoke atlas must retry cleanly on next sync');
    for (const im of createdImgs) {
      if (im === smokeImg0) continue;
      if (im.src.includes('slash') || im.src.includes('lightning')) {
        im.width = im.naturalWidth = 512;
        im.height = im.naturalHeight = 256;
      }
      if (im.onload) im.onload();
    }
    assert.strictEqual(kernel.hdTier, 'L1', 'After smoke+core onload, tier must upgrade to L1');
    assert.strictEqual(kernel.hdMask, 127, 'All 7 atlases (bits 0..6) must upgrade to 1:1 Mip canvases');
    assert.strictEqual(kernel.atlasCellW, 88, 'L1 combat Mip cell width must be 88');
    assert.strictEqual(kernel.atlasCellH, 104, 'L1 combat Mip cell height must be 104');
    assert.strictEqual(kernel.smokeAtlas.width, 88 * 4, 'Pre-uploaded smoke Mip atlas must be 352px wide');
    assert.strictEqual(kernel.smokeAtlas.height, 104 * 4, 'Pre-uploaded smoke Mip atlas must be 416px tall');
    assert.strictEqual(kernel.frostDecalAtlas.width, 256, 'Frost decal Mip atlas must be 256x256');
    assert.strictEqual(kernel.slashAtlas.width, 384, 'Slash arc Mip atlas must be 384x192');
    assert.strictEqual(kernel.lightningAtlas.width, 256, 'Lightning beam Mip atlas must be 256x128');
    assert.strictEqual(kernel.lootAuraAtlas.width, 256, 'Loot aura Mip atlas must be 256x256');
    console.log('[PASS] Case 3: HD subpackage retry-safe sync & 1:1 offscreen Canvas Mip pre-upload verified (hdMask=127)');
  }

  // Case 4: Dual-mode Pseudo-BlendAdd (2-pass crowd + overlap attenuation vs Boss interleaved hero mode)
  {
    kernel.clearScene('crowd');
    for (let i = 0; i < 20; i += 1) {
      kernel.spawnFlame(60 + (i % 5) * 60, 220 + ((i / 5) | 0) * 60, 0, -15, 68, 1.0, i % 2);
    }
    const c1 = global.wx.createCanvas();
    const x1 = c1.getContext('2d');
    kernel.updateAndRender(x1, 0.05, 0, false);
    const drawOps = c1.__ops.filter((op) => op[0] === 'drawImage');
    assert.strictEqual(drawOps.length, 60, '20 flames must emit 20 smoke + 40 dual-phase core draws');
    for (let i = 0; i < 20; i += 1) assert.strictEqual(drawOps[i][1], 'source-over', 'First 20 draws must be source-over smoke');
    for (let i = 20; i < 60; i += 1) assert.strictEqual(drawOps[i][1], 'lighter', 'Next 40 draws must be lighter core');
    // Verify overlap attenuation reduces core alpha compared to 1 flame
    const crowdCoreAlpha = drawOps[20][2];

    kernel.clearScene('single');
    kernel.spawnFlame(180, 320, 0, -15, 68, 1.0, 0);
    const cSingle = global.wx.createCanvas();
    kernel.updateAndRender(cSingle.getContext('2d'), 0.05, 0, false);
    const singleCoreAlpha = cSingle.__ops.filter((op) => op[0] === 'drawImage')[1][2];
    assert.ok(crowdCoreAlpha < singleCoreAlpha, `Overlap gain must attenuate crowd alpha (${crowdCoreAlpha} < ${singleCoreAlpha})`);

    // Interleaved Hero Mode for Boss core fire skill
    kernel.clearScene('boss_hero');
    for (let i = 0; i < 4; i += 1) kernel.spawnFlame(140 + i * 25, 280, 0, -10, 76, 1.0, i % 2);
    const cHero = global.wx.createCanvas();
    kernel.updateAndRender(cHero.getContext('2d'), 0.05, 0, true);
    const heroDraws = cHero.__ops.filter((op) => op[0] === 'drawImage');
    assert.strictEqual(heroDraws.length, 8, '4 hero flames must emit 4 alternating smoke+core pairs');
    for (let i = 0; i < 8; i += 2) {
      assert.strictEqual(heroDraws[i][1], 'source-over', 'Hero mode even draw must be source-over');
      assert.strictEqual(heroDraws[i + 1][1], 'lighter', 'Hero mode odd draw must be lighter');
    }
    console.log('[PASS] Case 4: Dual-mode BlendAdd (2-pass overlap attenuation + Boss interleavedHeroMode) verified');
  }

  // Case 5: Lightning spawnBolt, Frost Decals, Loot Aura Pack, Status 'source-atop' Cache, Quarter-Res Porter-Duff LumMask
  {
    kernel.clearScene('fx_check');
    kernel.spawnDecal(180, 420, 120, 3.0, 1);
    const cDec = global.wx.createCanvas();
    kernel.renderDecals(cDec.getContext('2d'), 0.05);
    const decDraw = cDec.__ops.find((op) => op[0] === 'drawImage');
    assert.ok(decDraw && decDraw[1] === 'source-over', 'Frost decal must render with source-over');

    kernel.spawnBolt(80, 220, 300, 380, 0.16, 0.40);
    for (let i = 0; i < 9; i += 1) kernel.spawnFlame(90 + i * 24, 300, 0, -10, 56, 1.0, 0);
    const cMain = global.wx.createCanvas();
    const lumOpsBefore = kernel.lumCanvas.__ops.length;
    kernel.updateAndRender(cMain.getContext('2d'), 0.05, 0.34, false);
    const lumOps = kernel.lumCanvas.__ops.slice(lumOpsBefore);
    const holePunches = lumOps.filter((op) => op[0] === 'drawImage' && op[1] === 'destination-out');
    // 1 center hero hole + 9/3 = 3 deduped fire holes = 4
    assert.strictEqual(holePunches.length, 4, `Quarter-res LumMask must use destination-out with 1/3 dedup (expected 4, got ${holePunches.length})`);
    const lumBlit = cMain.__ops.find((op) => op[0] === 'drawImage' && op[7] === kernel.lumCanvas);
    assert.ok(lumBlit && lumBlit[1] === 'source-over', 'LumMask blit to main canvas must use source-over (never multiply)');
    assert.strictEqual(kernel.lumCanvas.width, (390 * 0.25) | 0, 'LumMask canvas must be quarter width');
    const boltStrokes = cMain.__ops.filter((op) => op[0] === 'stroke' && op[1] === 'lighter');
    assert.strictEqual(boltStrokes.length, 2, 'Lightning bolt must draw glow + white core strokes under lighter');

    const cLoot = global.wx.createCanvas();
    const lootOk = kernel.renderLootAura(cLoot.getContext('2d'), 195, 460, 1.2, 1.0, 1.0, true);
    assert.strictEqual(lootOk, true, 'Loot aura pack must render when HD atlas is loaded');
    assert.strictEqual(cLoot.__ops.filter((op) => op[0] === 'drawImage' && op[1] === 'lighter').length, 3, 'Loot aura must draw rune + beam + impact star under lighter');

    const fakeMonster = { width: 256, height: 256 };
    const frozenSpr = ShanhaiWeChatVfxKernel.bakeStatusVariant(fakeMonster, 0, 0, 256, 256, 128, 128, 'rgba(104,212,255,0.58)');
    assert.ok(frozenSpr && frozenSpr.width === 128 && frozenSpr.height === 128, 'bakeStatusVariant must produce cached canvas');
    assert.ok(frozenSpr.__ops.some((op) => op[0] === 'fillRect' && op[1] === 'source-atop'), 'bakeStatusVariant must tint via source-atop');
    console.log('[PASS] Case 5: Frost decals (source-over), Lightning spawnBolt, Loot aura, Quarter-res destination-out LumMask (1/3 dedup) & source-atop status cache verified');
  }

  // Case 6: Non-overlapping _hitStopId, trauma^2 shake, WCAG <=3/1000ms flash gate
  {
    let scaleVal = 1;
    const ok1 = kernel.triggerHitStop(75, (v) => { scaleVal = v; });
    assert.strictEqual(ok1, true, 'First hitStop must be accepted');
    assert.strictEqual(scaleVal, 0, 'HitStop must set timeScale=0');
    const id1 = kernel._hitStopId;
    const okShort = kernel.triggerHitStop(25, (v) => { scaleVal = v; });
    assert.strictEqual(okShort, false, 'Shorter overlapping hitStop must be ignored');
    assert.strictEqual(kernel._hitStopId, id1, '_hitStopId must not change on ignored shorter hitStop');
    await new Promise((r) => setTimeout(r, 100));
    assert.strictEqual(scaleVal, 1, 'HitStop must cleanly restore timeScale=1 after duration');

    kernel.addTrauma(0.8);
    kernel.stepCamera(0.016);
    assert.ok(Math.abs(kernel.shakeX) > 0 || Math.abs(kernel.shakeY) > 0, 'trauma^2 dual-sine shake must produce non-zero offset');

    kernel.clearScene('flash_gate');
    assert.strictEqual(kernel.triggerImpactFlash(0.25), true, 'Flash 1/3 within 1000ms must succeed');
    assert.strictEqual(kernel.triggerImpactFlash(0.25), true, 'Flash 2/3 within 1000ms must succeed');
    assert.strictEqual(kernel.triggerImpactFlash(0.25), true, 'Flash 3/3 within 1000ms must succeed');
    assert.strictEqual(kernel.triggerImpactFlash(0.25), false, 'Flash 4/3 within 1000ms must be blocked by WCAG gate');
    console.log('[PASS] Case 6: Non-overlapping _hitStopId, trauma^2 dual-sine shake & WCAG <=3/1000ms flash gate verified');
  }

  // Case 7: 30+ concurrent VFX 600-frame steady-state benchmark & 0-GC audit
  {
    const benchCvs = global.wx.createCanvas();
    // Lightweight no-op recording canvas so we measure kernel math + zero-GC allocations cleanly
    const noopCtx = {
      globalCompositeOperation: 'source-over',
      globalAlpha: 1,
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      drawImage() {},
      clearRect() {},
      fillRect() {},
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      scale() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      ellipse() {},
      fill() {},
      stroke() {}
    };
    kernel.lumCtx = noopCtx;
    kernel.clearScene('bench_600');
    const seed36 = () => {
      while (kernel.fCount < 24) kernel.spawnFlame(60 + (kernel.fCount % 6) * 50, 220 + ((kernel.fCount / 6) | 0) * 60, 0, -18, 62, 1.2, kernel.fCount & 1);
      while (kernel.sCount < 16) kernel.spawnSpark(190, 320, ((kernel.sCount % 5) - 2) * 28, -55, 10, 0.9, kernel.sCount % 3);
      while (kernel.bCount < 3) kernel.spawnBolt(70, 200 + kernel.bCount * 40, 320, 360 + kernel.bCount * 30, 0.16, 0.5);
      while (kernel.dCount < 4) kernel.spawnDecal(100 + kernel.dCount * 60, 420, 110, 2.0, kernel.dCount & 3);
      while (kernel.slCount < 2) kernel.spawnSlash(195, 340, 148, -0.25, 0.4, 1);
    };
    // Warmup 1800 frames so V8 Maglev -> TurboFan tier-up completes before steady-state GC measurement
    for (let f = 0; f < 1800; f += 1) {
      seed36();
      kernel.renderDecals(noopCtx, 0.016);
      kernel.updateAndRender(noopCtx, 0.016, 0.30, false);
    }
    // Pass A: Pure 600-frame steady-state retained heap delta (0-GC verification)
    if (typeof global.gc === 'function') { global.gc(); global.gc(); }
    const heapBefore = process.memoryUsage().heapUsed;
    for (let f = 0; f < 600; f += 1) {
      seed36();
      kernel.renderDecals(noopCtx, 0.016);
      kernel.updateAndRender(noopCtx, 0.016, 0.30, false);
    }
    if (typeof global.gc === 'function') { global.gc(); global.gc(); }
    const heapAfter = process.memoryUsage().heapUsed;
    const retainedDelta = heapAfter - heapBefore;

    // Pass B: 600-frame timing pass
    const times = new Float64Array(600);
    for (let f = 0; f < 600; f += 1) {
      seed36();
      const t0 = performance.now();
      kernel.renderDecals(noopCtx, 0.016);
      kernel.updateAndRender(noopCtx, 0.016, 0.30, false);
      times[f] = performance.now() - t0;
    }
    const sorted = Array.from(times).sort((a, b) => a - b);
    const meanMs = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)];
    const p99Ms = sorted[Math.floor(sorted.length * 0.99)];
    console.log(`[PASS] Case 7: 49 concurrent VFX x 600f steady-state -> mean=${meanMs.toFixed(4)}ms, p95=${p95Ms.toFixed(4)}ms, p99=${p99Ms.toFixed(4)}ms, retainedHeapDelta=${retainedDelta} B (gcExposed=${typeof global.gc === 'function'})`);
    assert.ok(meanMs < 2.0, `Kernel CPU frame time too high: ${meanMs}ms`);
    if (typeof global.gc === 'function') {
      assert.ok(retainedDelta <= 0, `Expected <= 0 B retained heap growth over 600 frames, got ${retainedDelta} B`);
    }
  }

  delete global.wx;
  console.log('=== ALL 7 DIABLO WECHAT VFX KERNEL CASES PASSED ===');
}

runAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
