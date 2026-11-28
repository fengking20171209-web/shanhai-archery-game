'use strict';

/**
 * pkg_loot/CutscenePlayer25D.js
 * 《山海猎魂录》四幕关底首通国风彩绘过场播放器（下沉 pkg_loot 分包，0 KB 主包增量）
 * 基于纯画布缓动推拉摇移视差与卷轴字幕，支持随时一键跳过。
 */

const AssetLoader = require('../core/AssetLoader');
const AudioManager = require('../core/AudioManager');

const FOUR_ACT_CUTSCENES = Object.freeze({
  forest_mist: {
    actId: 'forest_mist',
    title: '第一幕终卷 · 苍松霁雾',
    farKey: 'bg_act1_far',
    midKey: 'bg_act1_mid',
    tint: 'rgba(18, 36, 28, 0.42)',
    emberColor: '#9CE8B8',
    durationSec: 7.5,
    panFromX: -14,
    panToX: 14,
    zoomFrom: 1.04,
    zoomTo: 1.15,
    subtitles: [
      '玄铁黑熊轰然倒地，迷雾深林盘踞经年的毒瘴随之消散。',
      '古松断碑之下露出半截焦黑异骨——正是流波山失落信物【雷兽残骨】。',
      '铁匠神炉重燃灵火，然而北冥玄冰原的寒潮已席卷山关……'
    ]
  },
  snow_peak: {
    actId: 'snow_peak',
    title: '第二幕终卷 · 玄冰秘匣',
    farKey: 'bg_act2_far',
    midKey: 'bg_act2_mid',
    tint: 'rgba(14, 28, 46, 0.44)',
    emberColor: '#9AD8FF',
    durationSec: 7.5,
    panFromX: 16,
    panToX: -16,
    zoomFrom: 1.05,
    zoomTo: 1.16,
    subtitles: [
      '苍穹金雕长鸣敛翼，万年冰窟前哨地宫的玄石重门缓缓洞开。',
      '祭台中央悬浮着上古炼器圣物【昆仑乾坤炉】，万物皆可入炉化生。',
      '极南之地的云梦巫沼泽雷云翻涌，失传的先民古卷正在泥淖深处呼唤……'
    ]
  },
  shennong_gorge: {
    actId: 'shennong_gorge',
    title: '第三幕终卷 · 云梦古卷',
    farKey: 'bg_act3_far',
    midKey: 'bg_act3_mid',
    tint: 'rgba(26, 18, 42, 0.46)',
    emberColor: '#CFA8FF',
    durationSec: 7.5,
    panFromX: -12,
    panToX: 16,
    zoomFrom: 1.04,
    zoomTo: 1.16,
    subtitles: [
      '河道祭坛邪焰熄灭，巫沼毒雾退散，泥封千载的青铜古卷重见天日。',
      '参悟古卷秘录，猎魂师四维筋骨豁然贯通，潜能再攀新高。',
      '大地深处传来昆仑赤焰渊的裂响，混沌封魔殿的四象封印摇摇欲坠！'
    ]
  },
  kunlun_abyss: {
    actId: 'kunlun_abyss',
    title: '第四幕终卷 · 昆仑封圣',
    farKey: 'bg_tower_far',
    midKey: 'bg_tower_mid',
    tint: 'rgba(44, 14, 12, 0.48)',
    emberColor: '#FFB85C',
    durationSec: 8.5,
    panFromX: 18,
    panToX: -18,
    zoomFrom: 1.05,
    zoomTo: 1.18,
    subtitles: [
      '四象镇魔柱金光贯霄，混沌吞天兽在神弓绝响中化作漫天灵火。',
      '天道降下四系元素赐福，护佑神射无惧更高天劫的侵袭。',
      '而青松古营之中，雷兽残骨与破界符册隐隐共鸣，似可撕裂流波秘境……'
    ]
  }
});

function createCutsceneSession(actId) {
  const cfg = FOUR_ACT_CUTSCENES[actId] || FOUR_ACT_CUTSCENES.forest_mist;
  return {
    active: true,
    actId: cfg.actId,
    elapsed: 0,
    durationSec: cfg.durationSec,
    cfg
  };
}

function stepCutsceneSession(session, dtSec) {
  if (!session || !session.active) return false;
  session.elapsed = Math.min(session.durationSec, (Number(session.elapsed) || 0) + Math.max(0, Number(dtSec) || 0));
  if (session.elapsed >= session.durationSec) {
    session.active = false;
    return true;
  }
  return false;
}

function renderCutscene25D(ctx, canvas, metrics, session, helpers) {
  if (!ctx || !session || !session.active) return;
  const w = Number(metrics && metrics.windowWidth) || 390;
  const h = Number(metrics && metrics.windowHeight) || 844;
  const safeTop = Math.max(20, Number(metrics && metrics.safeTop) || 47);
  const safeBottom = Math.max(12, Number(metrics && metrics.safeBottom) || 24);
  const menuBottom = (metrics && metrics.menuRect && Number(metrics.menuRect.bottom)) || 83;
  const topSafeY = Math.max(94, menuBottom + 11, safeTop + 42);

  const cfg = session.cfg || FOUR_ACT_CUTSCENES.forest_mist;
  const rawT = Math.max(0, Math.min(1, session.elapsed / Math.max(1, cfg.durationSec)));
  // 柔和正弦缓动推拉摇移视差
  const ease = 0.5 - 0.5 * Math.cos(rawT * Math.PI);
  const scaleFar = cfg.zoomFrom + (cfg.zoomTo - cfg.zoomFrom) * ease * 0.65;
  const scaleMid = cfg.zoomFrom + (cfg.zoomTo - cfg.zoomFrom) * ease * 1.15;
  const panFarX = (cfg.panFromX + (cfg.panToX - cfg.panFromX) * ease) * 0.55;
  const panMidX = (cfg.panFromX + (cfg.panToX - cfg.panFromX) * ease) * 1.15;
  const panMidY = -8 * ease;

  ctx.save();
  ctx.fillStyle = '#07080C';
  ctx.fillRect(0, 0, w, h);

  const farImg = AssetLoader.resolveSprite(canvas, cfg.farKey);
  const midImg = AssetLoader.resolveSprite(canvas, cfg.midKey);

  if (farImg) {
    const fw = w * scaleFar + 48;
    const fh = h * scaleFar + 36;
    try {
      ctx.drawImage(farImg, (w - fw) * 0.5 + panFarX, (h - fh) * 0.5, fw, fh);
    } catch (e) {
      // 忽略单帧未就绪纹理
    }
  }
  if (midImg) {
    const mw = w * scaleMid + 64;
    const mh = h * scaleMid + 48;
    ctx.globalAlpha = 0.72;
    try {
      ctx.drawImage(midImg, (w - mw) * 0.5 + panMidX, (h - mh) * 0.5 + panMidY, mw, mh);
    } catch (e) {
      // 忽略单帧未就绪纹理
    }
    ctx.globalAlpha = 1;
  }

  // 国风彩绘水墨暗角与色调罩染
  ctx.fillStyle = cfg.tint;
  ctx.fillRect(0, 0, w, h);

  // 确定性飘散灵火微尘（0-GC 无对象分配）
  ctx.fillStyle = cfg.emberColor;
  for (let i = 0; i < 14; i += 1) {
    const px = ((i * 67 + session.elapsed * (18 + (i % 4) * 7)) % (w - 24)) + 12;
    const py = h * 0.76 - ((i * 53 + session.elapsed * (24 + (i % 3) * 9)) % (h * 0.58));
    ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(session.elapsed * 3.1 + i));
    ctx.beginPath();
    ctx.arc(px, py, 1.4 + (i % 2) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 顶部与底部电影画幅黑边
  ctx.fillStyle = 'rgba(6, 7, 10, 0.88)';
  ctx.fillRect(0, 0, w, topSafeY - 6);
  const scrollH = 136;
  const scrollY = h - safeBottom - scrollH - 8;
  ctx.fillRect(0, scrollY - 8, w, h - (scrollY - 8));

  // 顶部幕次卷标与胶囊安全区下方的【跳过画卷】按钮
  ctx.fillStyle = '#E8C57B';
  ctx.font = 'bold 14px serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.title, 16, topSafeY + 14, w - 118);

  const skipW = 78;
  const skipH = 28;
  const skipX = w - skipW - 14;
  const skipY = topSafeY;
  ctx.fillStyle = 'rgba(42, 24, 18, 0.94)';
  ctx.fillRect(skipX, skipY, skipW, skipH);
  ctx.strokeStyle = '#E8C57B';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(skipX + 0.5, skipY + 0.5, skipW - 1, skipH - 1);
  ctx.fillStyle = '#FFF3D1';
  ctx.font = 'bold 11px serif';
  ctx.textAlign = 'center';
  ctx.fillText('跳过画卷', skipX + skipW * 0.5, skipY + skipH * 0.5 + 0.5);

  if (helpers && typeof helpers.registerHit === 'function') {
    helpers.registerHit('cutscene_backdrop_guard', 0, 0, w, h, () => {});
    helpers.registerHit('cutscene_skip_btn', skipX, skipY, skipW, skipH, () => {
      AudioManager.play('ui_click');
      session.active = false;
      if (typeof helpers.onFinish === 'function') helpers.onFinish();
    });
  }

  // 底部竹简卷轴字幕框
  const boxX = 14;
  const boxW = w - 28;
  ctx.fillStyle = '#141311';
  ctx.fillRect(boxX, scrollY, boxW, scrollH);
  ctx.strokeStyle = '#C99A45';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(boxX + 0.5, scrollY + 0.5, boxW - 1, scrollH - 1);

  const subs = cfg.subtitles || [];
  const activeLineIdx = Math.min(subs.length - 1, Math.floor(rawT * subs.length));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (let li = 0; li < subs.length; li += 1) {
    const visible = li <= activeLineIdx;
    if (!visible) continue;
    const isCurrent = li === activeLineIdx;
    ctx.fillStyle = isCurrent ? '#FAF3E0' : '#9AA4B2';
    ctx.font = `${isCurrent ? 'bold ' : ''}11.5px serif`;
    ctx.fillText(subs[li], boxX + 12, scrollY + 14 + li * 34, boxW - 24);
  }

  // 底部进度细白线
  const progW = boxW - 24;
  ctx.fillStyle = '#262420';
  ctx.fillRect(boxX + 12, scrollY + scrollH - 14, progW, 4);
  ctx.fillStyle = '#FAF6EA';
  ctx.fillRect(boxX + 12, scrollY + scrollH - 14, Math.max(2, progW * rawT), 4);

  ctx.restore();
}

module.exports = {
  FOUR_ACT_CUTSCENES,
  createCutsceneSession,
  stepCutsceneSession,
  renderCutscene25D
};
