const LootEngine = require('./LootEngine');
const PlatformAdapter = require('./PlatformAdapter');
const AssetManifest = require('./AssetManifest');

/**
 * 写实三境分层光影与毛羽剪影画布渲染器（60 FPS 零分配）
 * 同时内置 AssetManifest (assets/art/*.webp) 静态透明贴图优先热替换与国风印章回退接口
 */
function renderSceneBackground(ctx, actCfg, envState, w, h, canvasNode) {
  const pal = actCfg.palette;
  const t = envState.clock;

  // 优先检查三境背景热插拔贴图 assets/art/bg_*.webp
  const bgSprite = AssetManifest.resolveCanvasSprite(canvasNode, `bg_${actCfg.id}`);
  if (bgSprite) {
    ctx.drawImage(bgSprite, 0, 0, w, h);
    const weatherOnly = envState.weatherDots;
    if (weatherOnly && weatherOnly.length > 0) {
      ctx.save();
      for (let i = 0; i < weatherOnly.length; i += 1) {
        const d = weatherOnly[i];
        ctx.fillStyle = `rgba(255, 240, 200, ${d.alpha * 0.6})`;
        ctx.fillRect(d.x, d.y, d.size, d.size);
      }
      ctx.restore();
    }
    return;
  }

  // 天幕渐变
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  skyGrad.addColorStop(0, pal.skyTop);
  skyGrad.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // 第一境·迷雾深林专属：丁达尔斜射金辉光束
  if (actCfg.id === 'forest_mist') {
    ctx.save();
    ctx.fillStyle = pal.sunBeamColor;
    for (let i = 0; i < 3; i += 1) {
      const sway = Math.sin(t * 0.45 + i * 1.4) * 14;
      const topX = w * (0.14 + i * 0.28) + sway;
      ctx.beginPath();
      ctx.moveTo(topX, 0);
      ctx.lineTo(topX + 46, 0);
      ctx.lineTo(topX + 145, h * 0.76);
      ctx.lineTo(topX + 42, h * 0.76);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 远景山脊（雪山棱线 / 深林苍山 / 幽谷绝壁）
  ctx.fillStyle = pal.farRidge;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.45);
  for (let x = 0; x <= w + 40; x += 45) {
    const peak = actCfg.id === 'snow_peak'
      ? Math.abs(Math.sin(x * 0.014 + 0.8)) * 78
      : Math.sin(x * 0.012 + 0.5) * 32 + 34;
    ctx.lineTo(x, h * 0.36 - peak);
  }
  ctx.lineTo(w, h * 0.65);
  ctx.lineTo(0, h * 0.65);
  ctx.closePath();
  ctx.fill();

  // 雪山积雪山巅高光
  if (actCfg.id === 'snow_peak') {
    ctx.strokeStyle = 'rgba(235, 246, 255, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= w + 40; x += 45) {
      const peak = Math.abs(Math.sin(x * 0.014 + 0.8)) * 78;
      if (x === 0) ctx.moveTo(x, h * 0.36 - peak);
      else ctx.lineTo(x, h * 0.36 - peak);
    }
    ctx.stroke();
  }

  // 第一层体积流雾
  const fogDrift1 = (t * 14) % w;
  ctx.fillStyle = pal.fogColor;
  ctx.fillRect(-fogDrift1, h * 0.31, w * 2, 38);

  // 中景松林 / 寒岩 / 幽谷峭壁剪影
  ctx.fillStyle = pal.midForest;
  if (actCfg.id === 'shennong_gorge') {
    // 两侧峭壁夹峙与深谷古木
    ctx.beginPath();
    ctx.moveTo(0, h * 0.14);
    ctx.lineTo(w * 0.18, h * 0.28);
    ctx.lineTo(w * 0.12, h * 0.62);
    ctx.lineTo(0, h * 0.62);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, h * 0.12);
    ctx.lineTo(w * 0.82, h * 0.30);
    ctx.lineTo(w * 0.88, h * 0.62);
    ctx.lineTo(w, h * 0.62);
    ctx.closePath();
    ctx.fill();
  } else {
    // 远中层苍松林列
    for (let i = 0; i < 9; i += 1) {
      const tx = (w / 8) * i;
      const baseH = h * 0.48 + (i % 2) * 14;
      const treeH = 62 + (i % 3) * 22;
      ctx.beginPath();
      ctx.moveTo(tx, baseH - treeH);
      ctx.lineTo(tx - 24, baseH);
      ctx.lineTo(tx + 24, baseH);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 近景猎场坡地
  const groundGrad = ctx.createLinearGradient(0, h * 0.44, 0, h);
  groundGrad.addColorStop(0, pal.midForest);
  groundGrad.addColorStop(1, pal.nearGround);
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, h * 0.46, w, h * 0.54);

  // 第二层低空体积雾带
  ctx.fillStyle = pal.fogColor;
  ctx.fillRect(0, h * 0.44 + Math.sin(t * 0.9) * 5, w, 28);

  // 环境天气粒子（雪山暴风雪随实时横风倾斜飞舞 / 幽谷青荧灵火 / 深林浮尘）
  const weather = envState.weatherDots;
  if (weather && weather.length > 0) {
    ctx.save();
    for (let i = 0; i < weather.length; i += 1) {
      const d = weather[i];
      if (actCfg.id === 'snow_peak') {
        ctx.strokeStyle = `rgba(240, 248, 255, ${d.alpha})`;
        ctx.lineWidth = d.size * 0.7;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + envState.windForce * 9, d.y + 7);
        ctx.stroke();
      } else if (actCfg.id === 'shennong_gorge') {
        ctx.fillStyle = `rgba(138, 245, 190, ${d.alpha * (0.6 + 0.4 * Math.sin(t * 3 + i))})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255, 232, 172, ${d.alpha * 0.65})`;
        ctx.fillRect(d.x, d.y, d.size, d.size);
      }
    }
    ctx.restore();
  }
}

/**
 * 顶部实时横风风向标（绝顶雪山高亮预警，全三境直观可见）
 */
function renderWindVane(ctx, windForce, w, topY) {
  const cx = w * 0.5;
  const cy = topY;
  const absWind = Math.abs(windForce);
  const dirLabel = absWind < 0.06 ? '无风稳流' : (windForce > 0 ? `右横风 ${absWind.toFixed(1)}` : `左横风 ${absWind.toFixed(1)}`);

  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 20, 0.74)';
  ctx.strokeStyle = absWind > 0.65 ? '#7ec8ff' : 'rgba(230, 190, 116, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.fillRect(cx - 72, cy - 13, 144, 26);
  ctx.strokeRect(cx - 72, cy - 13, 144, 26);

  ctx.fillStyle = absWind > 0.65 ? '#bfe4ff' : '#e6be74';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dirLabel, cx, cy - 3);

  // 风力进度矢量箭头
  const barLen = Math.min(54, absWind * 36);
  if (barLen > 2) {
    const sign = windForce >= 0 ? 1 : -1;
    ctx.strokeStyle = absWind > 0.65 ? '#5ce1e6' : '#f0c36d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 7);
    ctx.lineTo(cx + sign * barLen, cy + 7);
    ctx.lineTo(cx + sign * (barLen - 5), cy + 4);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 13 种山海猎物与精怪写实剪影与毛羽细节绘制
 */
function renderMonsterEntity(ctx, m, playerStats, canvasNode, spriteManifest) {
  if (!m.alive) return;
  const sc = m.perspectiveScale || 0.8;
  const dir = m.dir || 1;
  const stride = Math.sin(m.animPhase) * 6 * sc;

  ctx.save();
  ctx.translate(m.x, m.y);

  // 地面阴影
  if (m.silhouetteType !== 'bird' && m.silhouetteType !== 'bifang') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, m.bodyRadius * sc * 0.72, m.bodyRadius * sc * 0.85, 6 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 精英怪琥珀灵气外环
  if (m.isElite) {
    ctx.strokeStyle = 'rgba(255, 190, 72, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, m.bodyRadius * sc * 0.68, m.bodyRadius * sc * 1.05, 9 * sc, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 优先检查 AssetManifest (assets/art/*.webp) 热插拔贴图，未放入原图时平滑回退改良剪影与国风印章
  const extImg = AssetManifest.resolveCanvasSprite(canvasNode, m.id)
    || (spriteManifest ? PlatformAdapter.resolveCachedSprite(canvasNode, m.id, spriteManifest[m.id]) : null);
  if (extImg) {
    ctx.save();
    ctx.scale(dir, 1);
    const sz = m.bodyRadius * sc * 2.35;
    ctx.drawImage(extImg, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  } else {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.fillStyle = m.color || '#b8946e';
    ctx.strokeStyle = 'rgba(15, 12, 10, 0.7)';
    ctx.lineWidth = 1.4;

    if (m.silhouetteType === 'bird' || m.silhouetteType === 'bifang') {
      const wingY = Math.sin(m.animPhase * 1.6) * 16 * sc;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 * sc, 8 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-4 * sc, -2 * sc);
      ctx.quadraticCurveTo(-12 * sc, -18 * sc + wingY, -24 * sc, -6 * sc + wingY);
      ctx.lineTo(6 * sc, 0);
      ctx.closePath();
      ctx.fill();
      if (m.silhouetteType === 'bifang') {
        ctx.strokeStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(-16 * sc, 2 * sc);
        ctx.lineTo(-32 * sc, -6 * sc);
        ctx.stroke();
      }
    } else if (m.silhouetteType === 'deer' || m.silhouetteType === 'hare' || m.silhouetteType === 'red_fox') {
      const rx = m.bodyRadius * sc * 0.85;
      const ry = m.bodyRadius * sc * 0.48;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // 颈首与耳角
      ctx.beginPath();
      ctx.ellipse(rx * 0.78, -ry * 0.85, rx * 0.36, ry * 0.45, -0.3, 0, Math.PI * 2);
      ctx.fill();
      if (m.silhouetteType === 'deer') {
        ctx.strokeStyle = '#f3dfb2';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(rx * 0.85, -ry * 1.2);
        ctx.lineTo(rx * 1.05, -ry * 1.95);
        ctx.moveTo(rx * 0.95, -ry * 1.55);
        ctx.lineTo(rx * 0.72, -ry * 1.85);
        ctx.stroke();
      } else if (m.silhouetteType === 'red_fox') {
        // 招财赤狸蓬松大尾与铜钱金辉
        ctx.fillStyle = '#ff9f43';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.95, -ry * 0.2, rx * 0.65, ry * 0.42, 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 兔长耳
        ctx.beginPath();
        ctx.ellipse(rx * 0.65, -ry * 1.55, 3 * sc, 9 * sc, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      // 奔跑四肢
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 3 * sc;
      ctx.beginPath();
      ctx.moveTo(rx * 0.5, ry * 0.6);
      ctx.lineTo(rx * 0.5 + stride, ry * 1.55);
      ctx.moveTo(-rx * 0.5, ry * 0.6);
      ctx.lineTo(-rx * 0.5 - stride, ry * 1.55);
      ctx.stroke();
    } else if (m.silhouetteType === 'mingshe') {
      // 翠翼鸣蛇 S 型灵躯 + 翠羽双翼
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 7 * sc;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22 * sc, 4 * sc);
      ctx.quadraticCurveTo(-6 * sc, -12 * sc + stride, 8 * sc, 4 * sc);
      ctx.quadraticCurveTo(18 * sc, 10 * sc, 24 * sc, -6 * sc);
      ctx.stroke();
      ctx.fillStyle = '#9ef0c8';
      ctx.beginPath();
      ctx.moveTo(0, -4 * sc);
      ctx.lineTo(-14 * sc, -20 * sc + stride * 0.6);
      ctx.lineTo(8 * sc, -12 * sc);
      ctx.closePath();
      ctx.fill();
    } else if (m.silhouetteType === 'shansao' || m.silhouetteType === 'muke' || m.silhouetteType === 'stone_golem') {
      // 山臊 / 灯笼木客 / 玄角石魁人形异兽轮廓
      const r = m.bodyRadius * sc;
      ctx.beginPath();
      ctx.ellipse(0, 2 * sc, r * 0.62, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -r * 0.68, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      if (m.silhouetteType === 'shansao') {
        // 古木傩面纹饰
        ctx.strokeStyle = '#ffcf70';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-r * 0.3, -r * 0.9, r * 0.6, r * 0.45);
      } else if (m.silhouetteType === 'muke') {
        // 青荧灯笼高光
        ctx.fillStyle = '#7bf7b4';
        ctx.beginPath();
        ctx.arc(r * 0.78, -r * 0.25, 6.5 * sc, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 玄角石魁双玄角
        ctx.strokeStyle = '#b8d8ff';
        ctx.lineWidth = 3 * sc;
        ctx.beginPath();
        ctx.moveTo(-6 * sc, -r * 0.95);
        ctx.lineTo(-14 * sc, -r * 1.45);
        ctx.moveTo(6 * sc, -r * 0.95);
        ctx.lineTo(14 * sc, -r * 1.45);
        ctx.stroke();
      }
    } else {
      // 铁鬃猛山猪（背脊锯齿刚鬃 + 獠牙）
      const rx = m.bodyRadius * sc * 0.92;
      const ry = m.bodyRadius * sc * 0.58;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5e6c8';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.moveTo(rx * 0.85, 2 * sc);
      ctx.lineTo(rx * 1.15, -6 * sc);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 解剖要害红圈（受装备要害放大与山海兽谱「破绽看破」+10%实时放大）
  const bestiaryMap = (playerStats && playerStats.bestiaryUnlockedMap) || {};
  const mInsightMult = bestiaryMap[m.id] ? 1.10 : 1.0;
  const weakScale = (1 + (Number(playerStats.weakspotScale) || 0)) * mInsightMult;
  const wx = m.weakOffsetX * sc * dir;
  const wy = m.weakOffsetY * sc;
  const wRad = m.weakspotRadius * sc * weakScale;
  ctx.strokeStyle = bestiaryMap[m.id] ? '#ffd166' : 'rgba(255, 76, 76, 0.92)';
  ctx.fillStyle = 'rgba(255, 62, 62, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(wx, wy, wRad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 血条与名字（精英怪金色框）
  const barW = 46 * sc + (m.isElite ? 18 : 0);
  const hpRatio = Math.max(0, m.hp / m.maxHp);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fillRect(-barW / 2, -m.bodyRadius * sc - 18, barW, 5);
  ctx.fillStyle = m.isElite ? '#ffae33' : '#e05646';
  ctx.fillRect(-barW / 2, -m.bodyRadius * sc - 18, barW * hpRatio, 5);

  if (m.isElite) {
    const mEntry = AssetManifest.getAssetEntry(m.id);
    if (!extImg && mEntry) {
      AssetManifest.drawGuofengSealBadge(ctx, -barW / 2 - 11, -m.bodyRadius * sc - 21, 9, mEntry.sealText, mEntry.sealColor);
    }
    ctx.fillStyle = '#ffd275';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.name, 0, -m.bodyRadius * sc - 24);
  }

  ctx.restore();
}

/**
 * 三大镇关王与吞天饕餮高精度霸气剪影与破招预警渲染（支持 assets/art/*.webp 热替换）
 */
function renderBossEntity(ctx, boss, playerStats, canvasNode) {
  if (!boss || !boss.active) return;

  const sc = boss.perspectiveScale || 1.0;
  const bossBestiaryMap = (playerStats && playerStats.bestiaryUnlockedMap) || {};
  const bInsightMult = bossBestiaryMap[boss.id] ? 1.10 : 1.0;
  const weakScale = (1 + (Number(playerStats.weakspotScale) || 0)) * (boss.weakspotBonusMult || 1.0) * bInsightMult;

  ctx.save();
  ctx.translate(boss.x, boss.y);

  // 狂暴赤金气焰光环
  if (boss.enraged) {
    ctx.strokeStyle = 'rgba(255, 94, 43, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, boss.bodyRadius * sc * 1.12 + Math.sin(boss.animPhase * 2) * 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 侧滚闪避残影特效
  if (boss.rollAnimTimer > 0) {
    ctx.globalAlpha = 0.72;
    ctx.rotate(boss.dir * 0.55);
  }

  const bossSprite = AssetManifest.resolveCanvasSprite(canvasNode, boss.id);
  const bossMeta = AssetManifest.getAssetEntry(boss.id);
  if (bossSprite) {
    const bSize = boss.bodyRadius * sc * 2.4;
    ctx.drawImage(bossSprite, -bSize / 2, -bSize / 2, bSize, bSize);
    if (boss.aiPattern === 'taotie_tri_phase' && boss.vortexActive) {
      const vx = (boss.vortexOffsetX || 36) * sc;
      const vy = (boss.vortexOffsetY || 18) * sc;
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
  } else if (boss.aiPattern === 'bear_zigzag_pounce') {
    // 迷雾深林·玄铁黑熊王：魁梧隆起肩峰、厚重锯齿背毛、胸口白月牙战纹（绝非圆肚玩偶）
    const r = boss.bodyRadius * sc;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.86, r * 0.95, 11 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d1f18';
    ctx.strokeStyle = '#6e5240';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // 雄壮肩背与巨掌轮廓
    ctx.moveTo(-r * 0.82, r * 0.75);
    ctx.lineTo(-r * 0.92, -r * 0.15);
    ctx.lineTo(-r * 0.58, -r * 0.72);
    ctx.lineTo(0, -r * 0.92);
    ctx.lineTo(r * 0.58, -r * 0.72);
    ctx.lineTo(r * 0.92, -r * 0.15);
    ctx.lineTo(r * 0.82, r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 玄铁肩甲鬃毛棱刺
    ctx.fillStyle = '#4a372c';
    for (let k = -3; k <= 3; k += 1) {
      ctx.beginPath();
      ctx.moveTo(k * 12 * sc, -r * 0.88);
      ctx.lineTo((k * 12 - 6) * sc, -r * 0.62);
      ctx.lineTo((k * 12 + 6) * sc, -r * 0.62);
      ctx.closePath();
      ctx.fill();
    }

    // 胸口狂暴白月牙战纹 + 怒目寒光
    ctx.strokeStyle = '#f5e2c4';
    ctx.lineWidth = 3.5 * sc;
    ctx.beginPath();
    ctx.arc(0, 6 * sc, 16 * sc, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = '#ff5938';
    ctx.fillRect(-11 * sc, -r * 0.56, 6 * sc, 3 * sc);
    ctx.fillRect(5 * sc, -r * 0.56, 6 * sc, 3 * sc);
  } else if (boss.aiPattern === 'eagle_wind_dive') {
    // 绝顶雪山·苍穹金雕王：巨翼层叠金翎、锐喙寒爪
    const r = boss.bodyRadius * sc;
    const flap = boss.phase === 'telegraph' ? -10 * sc : Math.sin(boss.animPhase * 1.4) * 24 * sc;
    ctx.fillStyle = '#8c6223';
    ctx.strokeStyle = '#ffe299';
    ctx.lineWidth = 1.8;

    // 左右宽幅劲翼
    ctx.beginPath();
    ctx.moveTo(0, -6 * sc);
    ctx.quadraticCurveTo(-r * 1.1, -r * 0.8 + flap, -r * 1.75, flap);
    ctx.lineTo(-r * 0.7, r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -6 * sc);
    ctx.quadraticCurveTo(r * 1.1, -r * 0.8 + flap, r * 1.75, flap);
    ctx.lineTo(r * 0.7, r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 雕躯与金冠锐喙
    ctx.fillStyle = '#b88635';
    ctx.beginPath();
    ctx.ellipse(0, 4 * sc, r * 0.42, r * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd666';
    ctx.beginPath();
    ctx.moveTo(-6 * sc, -r * 0.35);
    ctx.lineTo(6 * sc, -r * 0.35);
    ctx.lineTo(0, -r * 0.08);
    ctx.closePath();
    ctx.fill();
  } else if (boss.aiPattern === 'taotie_tri_phase') {
    // 神农幽谷·第40重终极首领【吞天饕餮】：青铜贪狼饕餮纹巨躯、双弯凶角、三阶段罡气与旋涡视效
    const r = boss.bodyRadius * sc;
    const stg = boss.worldBossStage || 1;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.88, r * 1.05, 12 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // 一阶段：横冲噬风青岚气刃环
    if (stg === 1) {
      ctx.strokeStyle = 'rgba(130, 238, 224, 0.58)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.08, boss.animPhase % 6.28, (boss.animPhase % 6.28) + Math.PI * 1.15);
      ctx.stroke();
    }

    // 三阶段：狂暴赤金荒古重压气环
    if (stg >= 3) {
      ctx.strokeStyle = 'rgba(255, 82, 56, 0.82)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.22 + Math.sin(boss.animPhase * 2.5) * 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 饕餮巨躯与厚重肩甲
    ctx.fillStyle = stg >= 3 ? '#4d192d' : '#2b193d';
    ctx.strokeStyle = stg >= 3 ? '#ff8a47' : '#c89b54';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.88, r * 0.78);
    ctx.lineTo(-r * 0.98, -r * 0.18);
    ctx.lineTo(-r * 0.56, -r * 0.82);
    ctx.lineTo(0, -r * 0.94);
    ctx.lineTo(r * 0.56, -r * 0.82);
    ctx.lineTo(r * 0.98, -r * 0.18);
    ctx.lineTo(r * 0.88, r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 荒古盘羊双巨角
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4 * sc;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.78);
    ctx.quadraticCurveTo(-r * 0.95, -r * 1.25, -r * 1.12, -r * 0.55);
    ctx.moveTo(r * 0.34, -r * 0.78);
    ctx.quadraticCurveTo(r * 0.95, -r * 1.25, r * 1.12, -r * 0.55);
    ctx.stroke();

    // 胸腹青铜兽面贪狼纹与赤瞳
    ctx.strokeStyle = '#f3c668';
    ctx.lineWidth = 2 * sc;
    ctx.strokeRect(-r * 0.42, -r * 0.18, r * 0.84, r * 0.52);
    ctx.fillStyle = '#ff4d4f';
    ctx.fillRect(-14 * sc, -r * 0.56, 8 * sc, 4 * sc);
    ctx.fillRect(6 * sc, -r * 0.56, 8 * sc, 4 * sc);

    // 二阶段：噬灵旋涡吸箭场绘制
    if (boss.vortexActive) {
      const vx = (boss.vortexOffsetX || 36) * sc;
      const vy = (boss.vortexOffsetY || 18) * sc;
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

      ctx.fillStyle = '#9ef7e8';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('噬灵旋涡·吸箭偏折', vx, vy + 36 * sc);
    }

    // 顶部三阶段铭牌
    const stgText = stg === 1 ? '第40重·壹阶噬风' : (stg === 2 ? '第40重·贰阶旋涡' : '第40重·叁阶狂暴');
    ctx.fillStyle = 'rgba(28, 12, 38, 0.88)';
    ctx.fillRect(-66, -r - 54, 132, 18);
    ctx.fillStyle = '#ffcf70';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stgText, 0, -r - 45);
  } else {
    // 神农幽谷·赤焰巨野人：魁伟山岳肌理、披散赤鬃、举石威压
    const r = boss.bodyRadius * sc;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.86, r * 0.85, 10 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = boss.enraged ? '#7a251c' : '#572820';
    ctx.strokeStyle = '#ff7b47';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, r * 0.78);
    ctx.lineTo(-r * 0.86, -r * 0.25);
    ctx.lineTo(-r * 0.38, -r * 0.78);
    ctx.lineTo(r * 0.38, -r * 0.78);
    ctx.lineTo(r * 0.86, -r * 0.25);
    ctx.lineTo(r * 0.72, r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 野人头部与赤焰长鬃
    ctx.fillStyle = '#8c3527';
    ctx.beginPath();
    ctx.arc(0, -r * 0.52, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // 准心锁定警戒进度细环（提示即将满 0.9s 触发侧滚闪避）
    if (boss.aimLockTimer > 0.08 && boss.phase === 'patrol') {
      const lockRatio = Math.min(1, boss.aimLockTimer / boss.aimLockThreshold);
      ctx.strokeStyle = '#ffbe3b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lockRatio);
      ctx.stroke();
    }
  }

  // 主解剖要害红圈
  const wx = boss.weakOffsetX * sc;
  const wy = boss.weakOffsetY * sc;
  const wRad = boss.weakspotRadius * sc * weakScale;
  const isBreakPhase = boss.phase === 'telegraph' || boss.phase === 'staggered';
  ctx.strokeStyle = isBreakPhase ? '#ffd15c' : '#ff4747';
  ctx.fillStyle = isBreakPhase ? 'rgba(255, 90, 40, 0.36)' : 'rgba(255, 56, 56, 0.24)';
  ctx.lineWidth = isBreakPhase ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.arc(wx, wy, wRad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 黑熊王扑脸时头部第二要害红圈
  if (boss.secondWeakActive) {
    const swx = boss.secondWeakX * sc;
    const swy = boss.secondWeakY * sc;
    ctx.beginPath();
    ctx.arc(swx, swy, wRad * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 扑击/俯冲倒计时外圈进度环
  if (boss.phase === 'telegraph' && boss.phaseDuration > 0 && boss.aiPattern !== 'yeti_evade_boulder') {
    const ratio = Math.max(0, boss.phaseTimer / boss.phaseDuration);
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, boss.bodyRadius * sc * 1.18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
  }

  if (!bossSprite && bossMeta) {
    AssetManifest.drawGuofengSealBadge(ctx, -boss.bodyRadius * sc * 0.82, -boss.bodyRadius * sc * 0.82, 12, bossMeta.sealText, bossMeta.sealColor);
  }

  if (boss.warningLabel) {
    ctx.fillStyle = 'rgba(20, 10, 8, 0.85)';
    ctx.fillRect(-92, -boss.bodyRadius * sc - 34, 184, 20);
    ctx.fillStyle = '#ffd470';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(boss.warningLabel, 0, -boss.bodyRadius * sc - 24);
  }

  ctx.restore();

  // 独立绘制赤焰巨野人掷出的空中飞石（带红圈碎石标记）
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
 * 渲染飞箭、受击粒子、伤害飘字、底部写实反曲弓与手指上方准心
 */
function renderForegroundCombat(ctx, state, w, h, canvasNode) {
  // 1. 暗黑3式三层琥珀金通天光柱
  LootEngine.renderSkyBeams(ctx, state.pools.skyBeamPool.getActiveList(), state.env.clock);

  // 2. 3D 透视飞行羽箭
  const arrows = state.pools.arrowPool.getActiveList();
  for (let i = 0; i < arrows.length; i += 1) {
    const a = arrows[i];
    ctx.save();
    ctx.translate(a.curX, a.curY);
    ctx.rotate(a.angle);
    ctx.scale(a.scale, a.scale);

    // 箭杆与寒铁三棱箭簇
    ctx.strokeStyle = '#e8d0a9';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();

    ctx.fillStyle = '#dce8f2';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(10, -4.5);
    ctx.lineTo(10, 4.5);
    ctx.closePath();
    ctx.fill();

    // 雕翎尾羽
    ctx.fillStyle = '#e05a47';
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(-28, -5);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-28, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3. 受击火花与碎石粒子
  const particles = state.pools.particlePool.getActiveList();
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. 暴击与破招飘字
  const texts = state.pools.floatTextPool.getActiveList();
  for (let i = 0; i < texts.length; i += 1) {
    const ft = texts[i];
    const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `${ft.isCrit ? 'bold ' : ''}${ft.fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // 5. 凝神屏息淡青内力暗角滤镜
  if (state.aim.focusHeld) {
    ctx.save();
    ctx.strokeStyle = 'rgba(102, 232, 212, 0.38)';
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, w, h);
    ctx.restore();
  }

  // 6. 屏幕底部中央写实反曲猎弓（支持 bow_fp.webp 热替换，未就绪时走高精反曲弓矢量与满弦金芒）
  const aim = state.aim;
  const bowX = w * 0.5;
  const bowY = h - 54;
  const pull = aim.isAiming ? aim.chargeRatio * 28 : 0;
  let aimAngle = -Math.PI / 2;
  if (aim.isAiming) {
    aimAngle = Math.atan2(aim.crosshairY - bowY, aim.crosshairX - bowX);
  }

  ctx.save();
  ctx.translate(bowX, bowY);
  ctx.rotate(aimAngle + Math.PI / 2);

  const bowFpSprite = AssetManifest.resolveCanvasSprite(canvasNode, 'bow_fp');
  if (bowFpSprite) {
    const stretch = 1 + (aim.isAiming ? aim.chargeRatio * 0.08 : 0);
    ctx.save();
    ctx.scale(1, stretch);
    ctx.drawImage(bowFpSprite, -62, -48, 124, 96);
    ctx.restore();
  } else {
    // 反曲弓双臂
    ctx.strokeStyle = aim.focusHeld ? '#7cebe0' : '#c99757';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, 12 + pull * 0.22);
    ctx.quadraticCurveTo(-22, -16 + pull * 0.12, 0, -10);
    ctx.quadraticCurveTo(22, -16 + pull * 0.12, 48, 12 + pull * 0.22);
    ctx.stroke();

    // 弓把金漆云纹握柄改良细节
    ctx.strokeStyle = '#f0cf8e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.lineTo(8, -10);
    ctx.stroke();

    // 紧绷弓弦
    ctx.strokeStyle = 'rgba(242, 234, 216, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-46, 12 + pull * 0.22);
    ctx.lineTo(0, 10 + pull);
    ctx.lineTo(46, 12 + pull * 0.22);
    ctx.stroke();
  }

  // 搭弦待发羽箭
  if (state.arrowsLeft > 0) {
    ctx.strokeStyle = '#f0dec0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 10 + pull);
    ctx.lineTo(0, -36 + pull * 0.35);
    ctx.stroke();

    ctx.fillStyle = aim.chargeRatio >= 0.98 ? '#ffd166' : '#d8e6f2';
    ctx.beginPath();
    ctx.moveTo(0, -44 + pull * 0.35);
    ctx.lineTo(-4.5, -33 + pull * 0.35);
    ctx.lineTo(4.5, -33 + pull * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 7. 手指正上方 56px 国风准心（含 0.34s 满弦蓄力外环 + 横风刻度）
  if (aim.isAiming) {
    const cx = aim.crosshairX;
    const cy = aim.crosshairY;
    const fullReady = aim.chargeRatio >= 0.99;

    ctx.save();
    // 连接触控点与上移准心的细虚线引导，清晰呈现防遮挡偏移
    ctx.strokeStyle = 'rgba(255, 220, 160, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(aim.rawTouchX, aim.rawTouchY);
    ctx.lineTo(cx, cy + 20);
    ctx.stroke();

    // 蓄力进度弧
    ctx.strokeStyle = fullReady ? '#ffd166' : '#ff5e57';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * aim.chargeRatio);
    ctx.stroke();

    // 内准星十字与中心红点
    ctx.strokeStyle = aim.focusHeld ? '#6cf0e2' : 'rgba(255, 92, 82, 0.92)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 25, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(cx + 25, cy);
    ctx.moveTo(cx, cy - 25);
    ctx.lineTo(cx, cy - 8);
    ctx.moveTo(cx, cy + 8);
    ctx.lineTo(cx, cy + 25);
    ctx.stroke();

    ctx.fillStyle = fullReady ? '#ffe066' : '#ff4d4d';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

module.exports = {
  renderSceneBackground,
  renderWindVane,
  renderMonsterEntity,
  renderBossEntity,
  renderForegroundCombat
};
