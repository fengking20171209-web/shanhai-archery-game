/**
 * QuestNarrativeDirector.js
 * 跨游共享轻量主线传音与章节节点导演（顶部安全区胶囊避让 + 呼吸眨眼彩绘头像 + 打字机指引）
 * 纯 CommonJS，零外部依赖，严格遵守纯简体中文与零浏览器关键字红线
 */

const DEFAULT_WHISPER_DURATION_SEC = 2.4;
const DEFAULT_CHAPTER_DURATION_SEC = 2.8;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function drawRoundedPanel(ctx, x, y, w, h, r, fill, stroke, lw) {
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
    if (typeof ctx.stroke === 'function') ctx.stroke();
  }
}

function drawBreathingPortrait(ctx, cx, cy, r, clock, palette) {
  const breath = 1 + 0.032 * Math.sin(clock * 3.6);
  const blinkCycle = clock % 3.2;
  const isBlink = blinkCycle > 3.04;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(breath, breath);

  // 外环古青铜暗金镶边
  ctx.fillStyle = palette.bg || '#1a1410';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();
  ctx.strokeStyle = palette.rim || '#d8a652';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 人物剪影肩袍与发髻
  ctx.fillStyle = palette.robe || '#3a2b24';
  ctx.beginPath();
  ctx.arc(0, r * 0.62, r * 0.64, Math.PI, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();

  ctx.fillStyle = '#1b1614';
  ctx.beginPath();
  ctx.arc(0, -r * 0.14, r * 0.44, 0, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();

  // 面部彩绘
  ctx.fillStyle = palette.skin || '#e5be96';
  ctx.beginPath();
  ctx.arc(0, -r * 0.06, r * 0.36, 0, Math.PI * 2);
  if (typeof ctx.fill === 'function') ctx.fill();

  // 呼吸眨眼双眸
  ctx.strokeStyle = '#1e1410';
  ctx.fillStyle = '#1e1410';
  ctx.lineWidth = 1.4;
  if (isBlink) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 0.08);
    ctx.lineTo(-r * 0.06, -r * 0.08);
    ctx.moveTo(r * 0.06, -r * 0.08);
    ctx.lineTo(r * 0.18, -r * 0.08);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-r * 0.12, -r * 0.09, 1.6, 0, Math.PI * 2);
    ctx.arc(r * 0.12, -r * 0.09, 1.6, 0, Math.PI * 2);
    if (typeof ctx.fill === 'function') ctx.fill();
  }
  // 眉间朱砂/剑印
  ctx.fillStyle = palette.accent || '#d9483b';
  ctx.fillRect(-1, -r * 0.22, 2, 3.2);
  ctx.restore();
}

class QuestNarrativeDirector {
  constructor(options) {
    const o = options || {};
    this.clock = 0;
    this.whisper = null;
    this.chapterNode = null;
    this.charsPerSec = Math.max(12, Number(o.charsPerSec) || 28);
    this.whisperCount = 0;
    this.chapterCount = 0;
  }

  triggerWhisper(cfg) {
    const c = cfg || {};
    const text = String(c.text || '').trim();
    if (!text) return null;
    const durationSec = Math.max(1.2, Number(c.durationSec) || DEFAULT_WHISPER_DURATION_SEC);
    this.whisper = {
      speakerId: String(c.speakerId || 'shen_qingming'),
      speakerName: String(c.speakerName || '青松密使'),
      roleTitle: String(c.roleTitle || '主线传音'),
      text,
      elapsed: 0,
      durationSec,
      palette: {
        bg: c.bg || '#191410',
        rim: c.rim || '#d9a854',
        robe: c.robe || '#3c2a22',
        skin: c.skin || '#e5be96',
        accent: c.accent || '#d9483b'
      }
    };
    this.whisperCount += 1;
    return this.whisper;
  }

  triggerChapterNode(cfg) {
    const c = cfg || {};
    const title = String(c.chapterTitle || '山海启卷').trim();
    const durationSec = Math.max(1.5, Number(c.durationSec) || DEFAULT_CHAPTER_DURATION_SEC);
    this.chapterNode = {
      chapterTag: String(c.chapterTag || '主线节点'),
      chapterTitle: title,
      subtitle: String(c.subtitle || ''),
      speakerName: String(c.speakerName || ''),
      elapsed: 0,
      durationSec
    };
    this.chapterCount += 1;
    return this.chapterNode;
  }

  dismissWhisper() {
    this.whisper = null;
  }

  dismissChapterNode() {
    this.chapterNode = null;
  }

  update(dtSec) {
    const dt = Math.max(0, Number(dtSec) || 0);
    this.clock += dt;
    if (this.whisper) {
      this.whisper.elapsed += dt;
      if (this.whisper.elapsed >= this.whisper.durationSec) {
        this.whisper = null;
      }
    }
    if (this.chapterNode) {
      this.chapterNode.elapsed += dt;
      if (this.chapterNode.elapsed >= this.chapterNode.durationSec) {
        this.chapterNode = null;
      }
    }
  }

  computeSafeTopY(metrics) {
    const m = metrics || {};
    const menuBottom = (m.menuRect && typeof m.menuRect.bottom === 'number')
      ? m.menuRect.bottom
      : ((Number(m.safeTop) || 48) + 32);
    return Math.max(menuBottom + 10, (Number(m.safeTop) || 48) + 10);
  }

  render(ctx, metrics) {
    if (!ctx) return 0;
    const m = metrics || { windowWidth: 390, windowHeight: 844, safeTop: 54, menuRect: { bottom: 83 } };
    const w = Number(m.windowWidth) || 390;
    const h = Number(m.windowHeight) || 844;
    let draws = 0;

    // 1. 顶部安全区轻态国风暗黑传音条（严格位于 menuRect.bottom + 10 之下，绝不挡准星与微信胶囊）
    if (this.whisper) {
      const wh = this.whisper;
      const enterP = clamp(wh.elapsed / 0.22, 0, 1);
      const exitP = clamp((wh.durationSec - wh.elapsed) / 0.26, 0, 1);
      const alpha = Math.min(enterP, exitP);
      const slideY = (1 - enterP) * -12;
      const barY = this.computeSafeTopY(m) + slideY;
      const barW = Math.min(w - 24, 342);
      const barH = 46;
      const barX = (w - barW) * 0.5;
      const shownLen = Math.min(wh.text.length, Math.max(1, Math.floor(wh.elapsed * this.charsPerSec)));
      const typedText = wh.text.slice(0, shownLen);

      ctx.save();
      ctx.globalAlpha = Number(alpha.toFixed(3));
      drawRoundedPanel(ctx, barX, barY, barW, barH, 10, 'rgba(13, 14, 18, 0.90)', 'rgba(216, 166, 82, 0.78)', 1.3);
      // 暗金内描边流光
      drawRoundedPanel(ctx, barX + 2, barY + 2, barW - 4, barH - 4, 8, null, 'rgba(255, 224, 152, 0.22)', 0.8);
      drawBreathingPortrait(ctx, barX + 24, barY + barH * 0.5, 16, this.clock, wh.palette);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f2c97d';
      ctx.font = 'bold 10px serif';
      ctx.fillText(`${wh.speakerName} · ${wh.roleTitle}`, barX + 48, barY + 6, barW - 60);
      ctx.fillStyle = '#ece3d2';
      ctx.font = '11px sans-serif';
      ctx.fillText(typedText, barX + 48, barY + 23, barW - 58);
      ctx.restore();
      draws += 4;
    }

    // 2. 章节节点重态玄铁卷轴切入条
    if (this.chapterNode) {
      const ch = this.chapterNode;
      const enterP = clamp(ch.elapsed / 0.30, 0, 1);
      const exitP = clamp((ch.durationSec - ch.elapsed) / 0.38, 0, 1);
      const alpha = Math.min(enterP, exitP);
      const boxW = Math.min(w - 32, 326);
      const boxH = ch.subtitle ? 74 : 54;
      const boxX = (w - boxW) * 0.5;
      const boxY = Math.max(this.computeSafeTopY(m) + 56, Math.round(h * 0.20));

      ctx.save();
      ctx.globalAlpha = Number(alpha.toFixed(3));
      drawRoundedPanel(ctx, boxX, boxY, boxW, boxH, 12, 'rgba(12, 13, 17, 0.94)', '#d9a44e', 1.6);
      ctx.fillStyle = 'rgba(217, 164, 78, 0.25)';
      ctx.fillRect(boxX + 18, boxY + 22, boxW - 36, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#d49e4a';
      ctx.font = 'bold 10px serif';
      ctx.fillText(ch.chapterTag, w * 0.5, boxY + 7, boxW - 24);
      ctx.fillStyle = '#fff0c8';
      ctx.font = 'bold 16px serif';
      ctx.fillText(ch.chapterTitle, w * 0.5, boxY + 27, boxW - 24);
      if (ch.subtitle) {
        ctx.fillStyle = '#c8bfb0';
        ctx.font = '11px sans-serif';
        ctx.fillText(ch.subtitle, w * 0.5, boxY + 51, boxW - 24);
      }
      ctx.restore();
      draws += 4;
    }

    return draws;
  }

  getState() {
    return {
      whisperActive: Boolean(this.whisper),
      chapterActive: Boolean(this.chapterNode),
      whisperCount: this.whisperCount,
      chapterCount: this.chapterCount,
      whisperRemaining: this.whisper ? Math.max(0, this.whisper.durationSec - this.whisper.elapsed) : 0
    };
  }
}

module.exports = {
  QuestNarrativeDirector,
  DEFAULT_WHISPER_DURATION_SEC,
  DEFAULT_CHAPTER_DURATION_SEC
};
