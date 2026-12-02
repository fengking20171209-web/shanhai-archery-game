const LootEngine = require('../../core/LootEngine');
const PlatformAdapter = require('../../core/PlatformAdapter');

function drawRoundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r || 0, Math.min(w, h) * 0.5));
  ctx.beginPath();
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
}

function box(ctx, x, y, w, h, r, fill, stroke, lw) {
  drawRoundRectPath(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

function wrapLines(ctx, text, maxW) {
  const s = String(text || '');
  const out = [];
  let cur = '';
  for (let i = 0; i < s.length; i += 1) {
    const next = cur + s[i];
    if (ctx.measureText(next).width > maxW && cur.length > 0) {
      out.push(cur);
      cur = s[i];
    } else {
      cur = next;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function renderAlbumModal(renderer, ctx, W, H, THEME) {
  ctx.fillStyle = 'rgba(5, 12, 15, 0.84)';
  ctx.fillRect(0, 0, W, H);
  renderer._registerHit('MODAL_BLOCKER', 0, 0, W, H);

  const { contentTop } = renderer._getHeaderGeometry(W);
  const mw = W - 28;
  const mh = Math.min(560, H - contentTop - 36);
  const mx = 14;
  const my = Math.round((H - mh) * 0.52);
  box(ctx, mx, my, mw, mh, 14, 'rgba(13, 31, 38, 0.98)', THEME.gold, 1.6);

  const levels = renderer.controller.getLevels();
  const page = Math.max(0, Math.min(levels.length - 1, renderer.controller.albumPage));
  const lv = levels[page];
  const rec = (renderer.controller.saveState.levels && renderer.controller.saveState.levels[lv.id]) || {};
  const mask = rec.cardMask || 0;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = THEME.goldBright;
  ctx.font = 'bold 16px serif';
  ctx.fillText(`📜 瓷器志 · ${lv.numeral} · ${lv.kiln}`, mx + 18, my + 28);

  box(ctx, mx + mw - 64, my + 14, 50, 26, 13, 'rgba(30, 56, 64, 0.9)', THEME.goldDim, 1);
  ctx.fillStyle = THEME.textLight;
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('关闭', mx + mw - 39, my + 27);
  renderer._registerHit('CLOSE_OVERLAY', mx + mw - 68, my + 10, 58, 34);

  const listTop = my + 52;
  const rowH = Math.floor((mh - 108) / 5) - 4;
  for (let i = 0; i < (lv.diffs || []).length; i += 1) {
    const d = lv.diffs[i];
    const unlocked = (mask & (1 << d.diffId)) !== 0;
    const ry = listTop + i * (rowH + 5);
    box(ctx, mx + 14, ry, mw - 28, rowH, 8, unlocked ? 'rgba(244, 239, 230, 0.95)' : 'rgba(18, 40, 48, 0.85)', unlocked ? THEME.gold : 'rgba(110, 136, 144, 0.25)', 1);
    ctx.textAlign = 'left';
    if (unlocked) {
      ctx.fillStyle = THEME.crimson;
      ctx.font = 'bold 12px serif';
      ctx.fillText(`【${d.type}】${d.title}`, mx + 22, ry + 16);
      ctx.fillStyle = THEME.inkDark;
      ctx.font = '11px sans-serif';
      const lines = wrapLines(ctx, d.fact, mw - 48);
      for (let l = 0; l < Math.min(3, lines.length); l += 1) {
        ctx.fillText(lines[l], mx + 22, ry + 34 + l * 14);
      }
    } else {
      ctx.fillStyle = '#738C94';
      ctx.font = '12px sans-serif';
      ctx.fillText(`【${d.type}】尚未鉴明 · 前往「${lv.kiln}」寻获收录`, mx + 22, ry + rowH * 0.5);
    }
  }

  const navY = my + mh - 42;
  box(ctx, mx + 20, navY, 76, 30, 15, 'rgba(20, 48, 56, 0.95)', THEME.goldDim, 1);
  ctx.fillStyle = page > 0 ? THEME.goldBright : '#5F747A';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('‹ 上一窑', mx + 58, navY + 15);
  renderer._registerHit('ALBUM_PREV', mx + 16, navY - 4, 84, 38);

  ctx.fillStyle = THEME.textSub;
  ctx.fillText(`${page + 1} / ${levels.length}`, mx + mw * 0.5, navY + 15);

  box(ctx, mx + mw - 96, navY, 76, 30, 15, 'rgba(20, 48, 56, 0.95)', THEME.goldDim, 1);
  ctx.fillStyle = page < levels.length - 1 ? THEME.goldBright : '#5F747A';
  ctx.fillText('下一窑 ›', mx + mw - 58, navY + 15);
  renderer._registerHit('ALBUM_NEXT', mx + mw - 100, navY - 4, 84, 38);
}

function renderVaultModal(renderer, ctx, W, H, THEME) {
  ctx.fillStyle = 'rgba(5, 12, 15, 0.84)';
  ctx.fillRect(0, 0, W, H);
  renderer._registerHit('MODAL_BLOCKER', 0, 0, W, H);

  const { contentTop } = renderer._getHeaderGeometry(W);
  const mw = W - 28;
  const mh = Math.min(520, H - contentTop - 40);
  const mx = 14;
  const my = Math.round((H - mh) * 0.52);

  box(ctx, mx, my, mw, mh, 14, 'rgba(13, 31, 38, 0.98)', THEME.gold, 1.6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = THEME.goldBright;
  ctx.font = 'bold 16px serif';
  ctx.fillText('🏺 藏宝阁 · 镇窑秘匣馆藏', mx + 18, my + 28);

  box(ctx, mx + mw - 64, my + 14, 50, 26, 13, 'rgba(30, 56, 64, 0.9)', THEME.goldDim, 1);
  ctx.fillStyle = THEME.textLight;
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('关闭', mx + mw - 39, my + 27);
  renderer._registerHit('CLOSE_OVERLAY', mx + mw - 68, my + 10, 58, 34);

  const vault = Array.isArray(renderer.controller.saveState.lootVault)
    ? renderer.controller.saveState.lootVault.slice().sort((a, b) => LootEngine.getRarityMeta(b.rarity).rank - LootEngine.getRarityMeta(a.rarity).rank)
    : [];

  if (vault.length === 0) {
    ctx.fillStyle = THEME.textSub;
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('尚无秘匣藏品 · 通关任一名窑即可开箱获宝', W * 0.5, my + mh * 0.5);
    return;
  }

  for (let i = 0; i < Math.min(7, vault.length); i += 1) {
    const it = vault[i];
    const rm = LootEngine.getRarityMeta(it.rarity);
    const ry = my + 56 + i * 60;
    box(ctx, mx + 14, ry, mw - 28, 52, 8, 'rgba(18, 40, 48, 0.94)', rm.borderColor, 1.2);
    ctx.textAlign = 'left';
    ctx.fillStyle = rm.color;
    ctx.font = 'bold 13px serif';
    ctx.fillText(`【${rm.label}】${it.name} ×${PlatformAdapter.formatChineseNumber(it.count || 1)}`, mx + 22, ry + 19);
    ctx.fillStyle = THEME.textSub;
    ctx.font = '11px sans-serif';
    const desc = it.lore || '镇窑秘匣鉴定雅器';
    ctx.fillText(desc.length > 23 ? `${desc.slice(0, 23)}…` : desc, mx + 22, ry + 38);
  }
}

function renderOddsModal(renderer, ctx, W, H, THEME, oddsTable) {
  ctx.fillStyle = 'rgba(5, 12, 15, 0.84)';
  ctx.fillRect(0, 0, W, H);
  renderer._registerHit('MODAL_BLOCKER', 0, 0, W, H);

  const mw = W - 36;
  const mh = 324;
  const mx = 18;
  const my = Math.round((H - mh) * 0.5);
  box(ctx, mx, my, mw, mh, 14, 'rgba(14, 33, 40, 0.98)', THEME.gold, 1.6);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = THEME.goldBright;
  ctx.font = 'bold 16px serif';
  ctx.fillText('镇窑秘匣 · 品质概率公示', W * 0.5, my + 28);

  const fmt = (arr) => arr.map((x) => `${x.label}${x.weight}%`).join(' / ');
  const lines = [
    `1星秘匣（1件）：${fmt(oddsTable.star1Slot1)}`,
    '2星秘匣（2件）：首件亮金黄装100%；',
    `  次件 ${fmt(oddsTable.star2Slot2)}`,
    '3星秘匣（3件）：首次3星首件100%必出本窑暗金重器；',
    `  复刷首件 ${fmt(oddsTable.star3RepeatLead)}；`,
    `  末件 ${fmt(oddsTable.star3Slot3)}`,
    `双倍复鉴加赠：${fmt(oddsTable.doubleAppraisal)}`,
    '注：本游戏无任何现金充值入口，所有掉率真实公开。'
  ];
  ctx.textAlign = 'left';
  ctx.fillStyle = THEME.textLight;
  ctx.font = '11px sans-serif';
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], mx + 16, my + 60 + i * 24);
  }

  box(ctx, mx + 50, my + mh - 46, mw - 100, 34, 17, '#1B4954', THEME.gold, 1.2);
  ctx.textAlign = 'center';
  ctx.fillStyle = THEME.goldBright;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('知悉关闭', W * 0.5, my + mh - 29);
  renderer._registerHit('CLOSE_OVERLAY', mx, my, mw, mh);
}

function renderSettingsModal(renderer, ctx, W, H, THEME) {
  ctx.fillStyle = 'rgba(5, 12, 15, 0.86)';
  ctx.fillRect(0, 0, W, H);
  renderer._registerHit('MODAL_BLOCKER', 0, 0, W, H);

  const mw = W - 28;
  const mh = 436;
  const mx = 14;
  const my = Math.round((H - mh) * 0.52);
  box(ctx, mx, my, mw, mh, 14, 'rgba(13, 31, 38, 0.98)', THEME.gold, 1.6);

  const save = renderer.controller.saveState || {};
  const st = save.settings || {};

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = THEME.goldBright;
  ctx.font = 'bold 16px serif';
  ctx.fillText('⚙ 斋房设置与合规声明', mx + 18, my + 28);

  box(ctx, mx + mw - 64, my + 14, 50, 26, 13, 'rgba(30, 56, 64, 0.9)', THEME.goldDim, 1);
  ctx.fillStyle = THEME.textLight;
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('关闭', mx + mw - 39, my + 27);
  renderer._registerHit('CLOSE_OVERLAY', mx + mw - 68, my + 10, 58, 34);

  const rows = [
    { id: 'TOGGLE_BGM_SETTING', label: '古琴雅乐背景音', on: !st.muted && !st.bgmMuted },
    { id: 'TOGGLE_SFX_SETTING', label: '青瓷器韵交互音效', on: !st.muted && !st.sfxMuted },
    { id: 'TOGGLE_LOUPE', label: '开局默认开启 1.8× 放大镜', on: Boolean(renderer.controller.loupeEnabled) }
  ];

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const ry = my + 56 + i * 48;
    box(ctx, mx + 16, ry, mw - 32, 40, 8, 'rgba(19, 44, 52, 0.92)', THEME.goldDim, 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = THEME.textLight;
    ctx.font = '13px sans-serif';
    ctx.fillText(r.label, mx + 28, ry + 20);

    const pillX = mx + mw - 86;
    box(ctx, pillX, ry + 8, 58, 24, 12, r.on ? '#256D62' : 'rgba(60, 74, 80, 0.8)', r.on ? THEME.goldBright : THEME.goldDim, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = r.on ? THEME.goldBright : '#9EB0B5';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(r.on ? '已开启' : '已关闭', pillX + 29, ry + 20.5);
    renderer._registerHit(r.id, mx + 16, ry, mw - 32, 40);
  }

  // 收藏有礼与救援券栏
  const favY = my + 206;
  const claimed = Boolean(save.favRewardClaimed);
  box(ctx, mx + 16, favY, mw - 32, 46, 8, claimed ? 'rgba(18, 36, 42, 0.85)' : 'rgba(148, 44, 34, 0.88)', THEME.gold, 1.1);
  ctx.textAlign = 'center';
  ctx.fillStyle = claimed ? THEME.textSub : '#FFF3DC';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(
    claimed
      ? `掌眼救援券余量：${save.rescueVouchers || 0} 张（收藏厚礼已领）`
      : '⭐ 添加到「我的小游戏」领厚礼：铜钱+180文 · 救援券+1张',
    W * 0.5,
    favY + 23.5
  );
  if (!claimed) {
    renderer._registerHit('CLAIM_FAV_GIFT', mx + 16, favY, mw - 32, 46);
  }

  // 提审必备合规与版权科普声明专栏
  const noticeY = my + 264;
  const noticeH = 154;
  box(ctx, mx + 16, noticeY, mw - 32, noticeH, 8, 'rgba(9, 22, 27, 0.95)', 'rgba(212, 175, 55, 0.28)', 1);
  const noticeText = '【合规与鉴赏声明】一、本作为免费传统文化科普休闲小游戏，无任何现金充值与虚拟支付功能；二、纯单机本地存储，无用户自定义文本图片上传及陌生人社交功能；三、静物底图含人工智能合成视觉元素，鉴瓷史实据权威馆藏资料编纂，仅供文博爱好者掌眼研习。';
  ctx.textAlign = 'left';
  ctx.fillStyle = THEME.textSub;
  ctx.font = '11px sans-serif';
  const wrapped = wrapLines(ctx, noticeText, mw - 52);
  for (let i = 0; i < Math.min(7, wrapped.length); i += 1) {
    ctx.fillText(wrapped[i], mx + 26, noticeY + 20 + i * 19);
  }
}

module.exports = {
  renderAlbumModal,
  renderVaultModal,
  renderOddsModal,
  renderSettingsModal
};
