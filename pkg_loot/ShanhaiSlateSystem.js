'use strict';

/**
 * pkg_loot/ShanhaiSlateSystem.js
 * 《山海猎魂录》商周青铜错金双列十槽与竹简石板系统（100% 位于 pkg_loot 分包，0 KB 主包占用）
 * 涵盖三大同框石板页签：
 * 1. 【物品栏】(bag)：上 10列×6行 不等比例凹陷十槽 + 8px 石棱分隔 + 下 10列×4行 行囊网格(右2列护身符生效区) + 底居中猎金框
 * 2. 【人物状态】(potential)：上身份/天劫凹槽 + 中左红十字四维加点 & 右攻防凹槽 + 下四抗石槽(75%金/正白/负红 + 天劫算式)
 * 3. 【乾坤大箱】(qiankunStash)：四分仓石签(壹·神兵/贰·奇珍/叁·灵符/肆·残卷) + 10列×6行(每仓60格/共240格) + 双向存取
 */

const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const MartialArts = require('../core/MartialArts');
const AutoEquipSystem = require('../core/AutoEquipSystem');
const AudioManager = require('../core/AudioManager');
const DataRegistry = require('../core/DataRegistry');
const AssetLoader = require('../core/AssetLoader');
const LootLockerCeremony = require('./LootLockerCeremony');

// 商周青铜错金双列对称 10 槽几何跨度（中央 col 3..7 立国风神射立绘，左右各环绕 5 槽，零重叠）
const TEN_SLOT_GEOMETRY = Object.freeze([
  { slot: 'head', label: '头部', shortLabel: '头部', hint: '冠胄束巾', colStart: 0, colEnd: 2, rowStart: 0, rowEnd: 2 },
  { slot: 'mainHand', label: '正手', shortLabel: '正手', hint: '弓弩兵器', colStart: 0, colEnd: 2, rowStart: 2, rowEnd: 4 },
  { slot: 'gloves', label: '手部', shortLabel: '手部', hint: '护腕射韝', colStart: 0, colEnd: 2, rowStart: 4, rowEnd: 6 },
  { slot: 'amulet', label: '玉佩', shortLabel: '佩', hint: '护颈玉佩', colStart: 2, colEnd: 3, rowStart: 1, rowEnd: 2 },
  { slot: 'ringLeft', label: '左戒', shortLabel: '左戒', hint: '左手扳指', colStart: 2, colEnd: 3, rowStart: 4, rowEnd: 5 },
  { slot: 'belt', label: '腰带', shortLabel: '腰带', hint: '束腰兽带', colStart: 7, colEnd: 8, rowStart: 1, rowEnd: 2 },
  { slot: 'ringRight', label: '右戒', shortLabel: '右戒', hint: '右手灵戒', colStart: 7, colEnd: 8, rowStart: 4, rowEnd: 5 },
  { slot: 'chest', label: '胸部', shortLabel: '胸部', hint: '身甲猎衣', colStart: 8, colEnd: 10, rowStart: 0, rowEnd: 2 },
  { slot: 'offHand', label: '副手', shortLabel: '副手', hint: '箭袋神机', colStart: 8, colEnd: 10, rowStart: 2, rowEnd: 4 },
  { slot: 'boots', label: '脚部', shortLabel: '脚部', hint: '战靴疾履', colStart: 8, colEnd: 10, rowStart: 4, rowEnd: 6 }
]);

const STASH_VAULT_TABS = Object.freeze([
  { key: 'equipment', label: '壹·神兵' },
  { key: 'materials', label: '贰·奇珍' },
  { key: 'treasures', label: '叁·灵符' },
  { key: 'scrolls', label: '肆·残卷' }
]);

const RARITY_THEME = Object.freeze({
  white: { label: '凡品', text: '#E6E2D8', border: 'rgba(186, 180, 168, 0.58)', wellBg: 'rgba(28, 30, 36, 0.78)', ornate: false },
  common: { label: '凡品', text: '#E6E2D8', border: 'rgba(186, 180, 168, 0.58)', wellBg: 'rgba(28, 30, 36, 0.78)', ornate: false },
  magic: { label: '魔法蓝装', text: '#63B8FF', border: 'rgba(89, 178, 255, 0.78)', wellBg: 'rgba(16, 36, 62, 0.76)', ornate: false },
  rare: { label: '亮金黄装', text: '#FFD84D', border: 'rgba(255, 216, 77, 0.86)', wellBg: 'rgba(54, 44, 14, 0.78)', ornate: false },
  set: { label: '翠绿套装', text: '#38E065', border: '#2ECC71', wellBg: 'rgba(14, 52, 28, 0.84)', ornate: true },
  unique: { label: '暗金传奇', text: '#E0A746', border: '#D49B38', wellBg: 'rgba(58, 34, 12, 0.86)', ornate: true },
  legendary: { label: '暗金传奇', text: '#E8B24E', border: '#E5AE47', wellBg: 'rgba(64, 36, 12, 0.88)', ornate: true }
});

function getRarityTheme(r) {
  return RARITY_THEME[String(r || 'common').toLowerCase()] || RARITY_THEME.common;
}

function cleanDisplayName(rawName) {
  return String(rawName || '无名古器').replace(/^(百炼·)+/, '百炼·');
}

function drawBeveledBox(ctx, x, y, w, h, bgCol, topLeftHi, botRightLo, lineWidth) {
  ctx.save();
  if (bgCol) {
    ctx.fillStyle = bgCol;
    ctx.fillRect(x, y, w, h);
  }
  const lw = lineWidth || 1.2;
  ctx.lineWidth = lw;
  if (topLeftHi) {
    ctx.strokeStyle = topLeftHi;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();
  }
  if (botRightLo) {
    ctx.strokeStyle = botRightLo;
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRecessedSlotWell(ctx, x, y, w, h, innerFill) {
  drawBeveledBox(ctx, x, y, w, h, innerFill || '#090A0D', '#040507', '#383B44', 1.3);
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 1.5, y + 1.5, Math.max(2, w - 3), Math.max(2, h - 3));
  ctx.restore();
}

function drawRaisedStoneButton(ctx, registerHit, id, x, y, w, h, label, opts) {
  const cfg = opts || {};
  const disabled = Boolean(cfg.disabled);
  const active = Boolean(cfg.active);
  const crimson = Boolean(cfg.crimson);
  const bg = disabled
    ? '#191A1F'
    : (active ? '#3A2C1C' : (crimson ? '#5A1916' : (cfg.bg || '#262830')));
  const hi = disabled ? '#2C2E36' : (active ? '#F0C770' : (crimson ? '#D89E52' : '#4C505C'));
  const lo = '#0B0C10';
  drawBeveledBox(ctx, x, y, w, h, bg, hi, lo, active ? 1.5 : 1.2);

  ctx.save();
  ctx.fillStyle = disabled ? '#6E727D' : (active ? '#FFE6A3' : (cfg.textColor || '#E5D9C0'));
  ctx.font = `${cfg.bold === false ? '' : 'bold '}${cfg.fontSize || 11}px ${cfg.serif ? 'serif' : 'sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label || ''), x + w * 0.5, y + h * 0.5 + 0.5, Math.max(12, w - 6));
  ctx.restore();

  if (!disabled && typeof cfg.onTap === 'function' && typeof registerHit === 'function') {
    registerHit(id, x, y, w, h, cfg.onTap);
  }
}

function drawRedCrossPlusButton(ctx, registerHit, id, x, y, size, enabled, onTap) {
  const bg = enabled ? '#6E1715' : '#242024';
  const hi = enabled ? '#F2C66D' : '#3C3A40';
  drawBeveledBox(ctx, x, y, size, size, bg, hi, '#120808', 1.4);
  ctx.save();
  ctx.strokeStyle = enabled ? '#FFE394' : '#66626A';
  ctx.lineWidth = Math.max(2.2, size * 0.13);
  ctx.lineCap = 'square';
  const pad = Math.round(size * 0.27);
  const midX = x + size * 0.5;
  const midY = y + size * 0.5;
  ctx.beginPath();
  ctx.moveTo(x + pad, midY);
  ctx.lineTo(x + size - pad, midY);
  ctx.moveTo(midX, y + pad);
  ctx.lineTo(midX, y + size - pad);
  ctx.stroke();
  ctx.restore();
  if (enabled && typeof onTap === 'function') {
    registerHit(id, x, y, size, size, onTap);
  }
}

function drawEmptySlotSilhouette(ctx, slotKey, x, y, w, h) {
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const s = Math.min(w, h);
  ctx.save();
  ctx.strokeStyle = 'rgba(116, 122, 136, 0.26)';
  ctx.fillStyle = 'rgba(88, 94, 108, 0.14)';
  ctx.lineWidth = 1.4;

  if (slotKey === 'mainHand') {
    ctx.beginPath();
    ctx.arc(cx - w * 0.18, cy, h * 0.34, -Math.PI * 0.42, Math.PI * 0.42, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.08, cy - h * 0.32);
    ctx.lineTo(cx - w * 0.08, cy + h * 0.32);
    ctx.moveTo(cx - w * 0.24, cy + h * 0.14);
    ctx.lineTo(cx + w * 0.26, cy - h * 0.18);
    ctx.stroke();
  } else if (slotKey === 'offHand') {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.22, cy - h * 0.20);
    ctx.lineTo(cx + s * 0.18, cy - h * 0.26);
    ctx.lineTo(cx + s * 0.24, cy + h * 0.30);
    ctx.lineTo(cx - s * 0.14, cy + h * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy - h * 0.22);
    ctx.lineTo(cx - 10, cy - h * 0.38);
    ctx.moveTo(cx + 5, cy - h * 0.24);
    ctx.lineTo(cx + 4, cy - h * 0.40);
    ctx.stroke();
  } else if (slotKey === 'head') {
    ctx.beginPath();
    ctx.arc(cx, cy + 2, s * 0.28, Math.PI, 0, false);
    ctx.lineTo(cx + s * 0.28, cy + s * 0.24);
    ctx.lineTo(cx - s * 0.28, cy + s * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (slotKey === 'amulet') {
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.12, s * 0.22, Math.PI * 0.15, Math.PI * 0.85, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.16, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (slotKey === 'chest') {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.32, cy - h * 0.30);
    ctx.lineTo(cx + w * 0.32, cy - h * 0.30);
    ctx.lineTo(cx + w * 0.24, cy + h * 0.34);
    ctx.lineTo(cx - w * 0.24, cy + h * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (slotKey === 'belt') {
    ctx.fillRect(x + w * 0.14, cy - h * 0.22, w * 0.72, h * 0.44);
    ctx.strokeRect(x + w * 0.14, cy - h * 0.22, w * 0.72, h * 0.44);
    ctx.strokeRect(cx - 6, cy - h * 0.28, 12, h * 0.56);
  } else if (slotKey === 'ringLeft' || slotKey === 'ringRight') {
    ctx.beginPath();
    ctx.arc(cx, cy + 2, s * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.22, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (slotKey === 'gloves') {
    ctx.strokeRect(cx - s * 0.28, cy - s * 0.24, s * 0.24, s * 0.48);
    ctx.strokeRect(cx + s * 0.04, cy - s * 0.24, s * 0.24, s * 0.48);
  } else if (slotKey === 'boots') {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.24, cy - s * 0.26);
    ctx.lineTo(cx - s * 0.04, cy - s * 0.26);
    ctx.lineTo(cx - s * 0.04, cy + s * 0.12);
    ctx.lineTo(cx + s * 0.24, cy + s * 0.24);
    ctx.lineTo(cx - s * 0.24, cy + s * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const isCompact1x1 = w <= 36 || h <= 36;
  ctx.fillStyle = slotKey === 'gloves' ? 'rgba(230, 190, 112, 0.72)' : 'rgba(176, 158, 120, 0.46)';
  ctx.font = `${isCompact1x1 ? 8 : Math.max(9, Math.min(10, Math.floor(s * 0.24)))}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const meta = TEN_SLOT_GEOMETRY.find((g) => g.slot === slotKey);
  if (meta && h >= 24) {
    const tagTxt = isCompact1x1 ? (meta.shortLabel || meta.label) : meta.label;
    ctx.fillText(tagTxt, cx, y + h - 2, Math.max(14, w - 6));
  }
  ctx.restore();
}

const SHANHAI_SLATE_ICON_OVERRIDES = Object.freeze({
  leg_houyi_sun_bow: 'sh_houyi_sun_bow',
  primal_sunbow: 'sh_houyi_sun_bow',
  bow_xingtian_earthbreaker: 'sh_xingtian_bow',
  leg_kunlun_frost_xbow: 'sh_kunlun_frost_xbow',
  leg_baibu_quiver: 'sh_baibu_quiver',
  leg_qingqiu_nine_tail_pendant: 'sh_amulet_qingqiu_unique',
  u_xuanwu_belt: 'sh_belt_xuanwu_unique',
  u_qilin_bracers: 'sh_legs_qilin_unique',
  u_zhuque_boots: 'sh_boots_zhuque_unique',
  u_qingqiu_ring: 'sh_ring_qingqiu_unique',
  u_shennong_ring: 'sh_ring_shennong_unique',
  base_jade_amulet: 'sh_amulet_jade',
  base_beast_belt: 'sh_belt_leather',
  base_scale_gloves: 'sh_legs_scale',
  base_wind_boots: 'sh_boots_wind',
  base_bone_ring: 'sh_ring_bone',
  armory_rare_ring: 'sh_ring_qingqiu_unique',
  large_charm: 'sh_charm_grand'
});

function resolveShanhaiSlateIconSpec(item) {
  if (item && LootLockerCeremony.LOOT_ICON_ATLAS_MAP) {
    const keys = [item.iconId, item.uniqueId, item.templateId, item.charmId, item.baseId, item.id];
    for (let i = 0; i < keys.length; i += 1) {
      const k = String(keys[i] || '').trim();
      if (!k) continue;
      const ov = SHANHAI_SLATE_ICON_OVERRIDES[k];
      if (ov && LootLockerCeremony.LOOT_ICON_ATLAS_MAP[ov]) {
        return Object.assign({ iconId: ov }, LootLockerCeremony.LOOT_ICON_ATLAS_MAP[ov]);
      }
    }
    const slot = String(item.slot || '').toLowerCase();
    const rar = String(item.rarity || '').toLowerCase();
    const nm = String(item.name || '');
    if (slot === 'ring' || slot === 'ringleft' || slot === 'ringright') {
      const rk = (nm.includes('百草') || nm.includes('神农'))
        ? 'sh_ring_shennong_unique'
        : ((rar === 'unique' || rar === 'legendary' || rar === 'rare') ? 'sh_ring_qingqiu_unique' : 'sh_ring_bone');
      if (LootLockerCeremony.LOOT_ICON_ATLAS_MAP[rk]) {
        return Object.assign({ iconId: rk }, LootLockerCeremony.LOOT_ICON_ATLAS_MAP[rk]);
      }
    }
  }
  return LootLockerCeremony.resolveLootIconSpec(item);
}

function drawItemSpriteInBox(ctx, canvas, item, x, y, w, h, clockSec, opts) {
  const cfg = opts || {};
  const rar = getRarityTheme(item && item.rarity);
  ctx.save();
  ctx.fillStyle = cfg.sealed ? 'rgba(92, 16, 16, 0.62)' : rar.wellBg;
  ctx.fillRect(x + 1, y + 1, Math.max(2, w - 2), Math.max(2, h - 2));

  // 暗金装备呼吸内发光 + 45° 镜面扫光（纯矩形裁剪与固定 RGBA，0-GC 无每帧 createLinearGradient）
  if (rar.ornate && !cfg.sealed) {
    const pulse = 0.22 + 0.16 * (0.5 + 0.5 * Math.sin(clockSec * 3.4));
    ctx.fillStyle = `rgba(228, 162, 54, ${pulse.toFixed(3)})`;
    ctx.fillRect(x + 2, y + 2, Math.max(2, w - 4), Math.max(2, h - 4));
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 1, y + 1, Math.max(2, w - 2), Math.max(2, h - 2));
    ctx.clip();
    const sweepPeriod = 2.8;
    const prog = (clockSec % sweepPeriod) / sweepPeriod;
    const sweepX = x - h + (w + h * 2) * prog;
    ctx.strokeStyle = 'rgba(255, 236, 176, 0.32)';
    ctx.lineWidth = Math.max(4, Math.min(10, w * 0.14));
    ctx.beginPath();
    ctx.moveTo(sweepX, y + h);
    ctx.lineTo(sweepX + h, y);
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = cfg.sealed ? '#E04848' : rar.border;
  ctx.lineWidth = rar.ornate ? 1.5 : 1.1;
  ctx.strokeRect(x + 1, y + 1, Math.max(2, w - 2), Math.max(2, h - 2));

  const spec = resolveShanhaiSlateIconSpec(item);
  const atlasImg = spec ? LootLockerCeremony.resolveLootSprite(canvas, spec.atlasKey) : null;
  const pad = Math.max(2, Math.round(Math.min(w, h) * 0.08));
  const availW = Math.max(10, w - pad * 2);
  const availH = Math.max(10, h - pad * 2);
  const iconSize = Math.min(availW, availH);
  const ix = Math.round(x + (w - iconSize) * 0.5);
  const iy = Math.round(y + (h - iconSize) * 0.5);

  if (atlasImg && spec) {
    try {
      ctx.drawImage(atlasImg, spec.sx, spec.sy, spec.sw, spec.sh, ix, iy, iconSize, iconSize);
    } catch (e) {
      drawEmptySlotSilhouette(ctx, (item && item.slot) || 'mainHand', x, y, w, h);
    }
  } else {
    LootLockerCeremony.preloadLootSprites(canvas);
    drawEmptySlotSilhouette(ctx, (item && item.slot) || 'mainHand', x, y, w, h);
    ctx.fillStyle = rar.text;
    const isSmallCell = w <= 36 || h <= 36;
    ctx.font = `bold ${isSmallCell ? 9 : Math.max(9, Math.min(11, Math.floor(iconSize * 0.34)))}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyphTxt = cleanDisplayName(item && item.name).slice(0, isSmallCell ? 1 : 2);
    ctx.fillText(glyphTxt, x + w * 0.5, y + (isSmallCell ? h * 0.40 : h * 0.46), Math.max(12, w - 6));
  }

  // 手部槽显式角标（装备态亦保留清晰“手部”微印记）
  if (cfg.slotLabel === '手部' && h >= 44) {
    ctx.fillStyle = 'rgba(14, 12, 10, 0.80)';
    ctx.fillRect(x + 2, y + h - 12, 24, 10);
    ctx.fillStyle = '#E8C57B';
    ctx.font = 'bold 8px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('手部', x + 4, y + h - 6.8);
  }

  // 已打孔装备右上角渲染镶嵌宝石色珠（空孔绘错金凹环，已镶嵌绘五色宝珠）
  const maxSock = Math.max(0, Math.floor(Number(item && item.maxSockets) || 0));
  const sockCnt = Math.max(0, Math.floor(Number(item && item.sockets) || 0));
  const sockGems = (item && Array.isArray(item.socketedGems)) ? item.socketedGems : [];
  const singleGem = (item && item.socketedGem) ? item.socketedGem : (sockGems[0] || null);
  if ((maxSock > 0 && sockCnt > 0) || singleGem) {
    const bx = x + w - 7.5;
    const by = y + 7.5;
    const gemColorMap = {
      ruby: '#FF4D4F', red: '#FF4D4F', fire: '#FF4D4F',
      sapphire: '#40A9FF', blue: '#40A9FF', ice: '#40A9FF', cold: '#40A9FF',
      topaz: '#FFD666', yellow: '#FFD666', lightning: '#FFD666',
      emerald: '#52C41A', green: '#52C41A', poison: '#52C41A',
      amethyst: '#B37FEB', purple: '#B37FEB',
      diamond: '#F0F5FF', white: '#F0F5FF',
      skull: '#D9D9D9'
    };
    const gemType = singleGem ? String(singleGem.gemType || singleGem.color || singleGem.id || '').toLowerCase() : '';
    let beadCol = '';
    const gKeys = Object.keys(gemColorMap);
    for (let gi = 0; gi < gKeys.length; gi += 1) {
      if (gemType.indexOf(gKeys[gi]) !== -1) {
        beadCol = gemColorMap[gKeys[gi]];
        break;
      }
    }
    if (singleGem && !beadCol) beadCol = '#FFD666';
    ctx.beginPath();
    ctx.arc(bx, by, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = '#12100E';
    ctx.fill();
    ctx.strokeStyle = '#D8AE5E';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    if (beadCol) {
      ctx.beginPath();
      ctx.arc(bx, by, 3.1, 0, Math.PI * 2);
      ctx.fillStyle = beadCol;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx - 1.0, by - 1.1, 1.0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
    }
  }

  if (item && item.locked) {
    ctx.fillStyle = 'rgba(18, 20, 26, 0.86)';
    ctx.fillRect(x + 2, y + 2, 11, 11);
    ctx.fillStyle = '#FFD86B';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('锁', x + 7.5, y + 7.5);
  }
  if (cfg.sealed) {
    ctx.fillStyle = 'rgba(148, 22, 22, 0.88)';
    ctx.fillRect(x + w - 14, y + h - 14, 12, 12);
    ctx.fillStyle = '#FFE4DC';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('封', x + w - 8, y + h - 8);
  }
  if (cfg.qty && cfg.qty > 1) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.82)';
    ctx.fillRect(x + w - 18, y + h - 12, 16, 10);
    ctx.fillStyle = '#F5E8C8';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${cfg.qty}`, x + w - 3, y + h - 2);
  }
  if (cfg.inactiveCharm) {
    ctx.fillStyle = 'rgba(120, 36, 24, 0.85)';
    ctx.fillRect(x + 2, y + h - 11, Math.max(10, w - 4), 9);
    ctx.fillStyle = '#FFD0C2';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('未生效', x + w * 0.5, y + h - 6.5, w - 4);
  }
  ctx.restore();
}

function drawStoneSlabOuterFrame(ctx, w, h, layout, titleText, activeModal, unspentPoints, helpers) {
  const { registerHit, openModal, closeModal, clockSec } = helpers;
  const { panelX, panelY, panelW, panelH } = layout;

  // 1. 暗黑半透明遮罩
  ctx.fillStyle = 'rgba(4, 6, 9, 0.84)';
  ctx.fillRect(0, 0, w, h);
  registerHit('modal_backdrop_guard', 0, 0, w, h, () => {});

  // 2. 右侧边缘青铜浮雕圆章侧拉签（暗黑2同款人物状态/物品栏抽屉圆章）
  const medX = panelX + panelW - 2;
  const medY = panelY + 68;
  const medW = Math.min(18, Math.max(13, w - medX - 1));
  const medH = 58;
  drawBeveledBox(ctx, medX, medY, medW, medH, activeModal === 'potential' ? '#4C361C' : '#2D2419', '#D8AE62', '#120E09', 1.3);
  ctx.save();
  ctx.fillStyle = '#FFE4A0';
  ctx.font = 'bold 9px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sideChars = activeModal === 'potential' ? ['物', '品'] : ['状', '态'];
  ctx.fillText(sideChars[0], medX + medW * 0.5, medY + 20);
  ctx.fillText(sideChars[1], medX + medW * 0.5, medY + 36);
  if (unspentPoints > 0 && activeModal !== 'potential') {
    const alpha = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(clockSec * 5.2));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#B81D18';
    ctx.fillRect(medX + 2, medY + 3, medW - 4, 10);
    ctx.fillStyle = '#FFE898';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('+', medX + medW * 0.5, medY + 8);
  }
  ctx.restore();
  registerHit('slate_side_medallion_btn', medX - 2, medY, medW + 2, medH, () => {
    AudioManager.play('ui_click');
    const nextM = activeModal === 'potential' ? 'bag' : 'potential';
    openModal(nextM, { bypassMvpSeal: true });
  });

  // 3. 商周青铜错金配玄黑竹简主底板 (#141311) + 错金斜切框棱 (#C99A45)
  drawBeveledBox(ctx, panelX, panelY, panelW, panelH, '#141311', '#C99A45', '#080706', 2.0);
  ctx.save();
  // 玄黑竹简竖向编联暗纹（0-GC 纯几何线条）
  ctx.strokeStyle = 'rgba(212, 168, 86, 0.055)';
  ctx.lineWidth = 1;
  for (let bx = panelX + 18; bx < panelX + panelW - 14; bx += 16) {
    ctx.beginPath();
    ctx.moveTo(bx, panelY + 8);
    ctx.lineTo(bx, panelY + panelH - 8);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(214, 172, 92, 0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX + 4, panelY + 4, panelW - 8, panelH - 8);
  // 四角商周青铜错金回纹折角
  const cornerLen = 11;
  ctx.strokeStyle = '#E8C06E';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(panelX + 6, panelY + 6 + cornerLen); ctx.lineTo(panelX + 6, panelY + 6); ctx.lineTo(panelX + 6 + cornerLen, panelY + 6);
  ctx.moveTo(panelX + panelW - 6 - cornerLen, panelY + 6); ctx.lineTo(panelX + panelW - 6, panelY + 6); ctx.lineTo(panelX + panelW - 6, panelY + 6 + cornerLen);
  ctx.moveTo(panelX + 6, panelY + panelH - 6 - cornerLen); ctx.lineTo(panelX + 6, panelY + panelH - 6); ctx.lineTo(panelX + 6 + cornerLen, panelY + panelH - 6);
  ctx.moveTo(panelX + panelW - 6 - cornerLen, panelY + panelH - 6); ctx.lineTo(panelX + panelW - 6, panelY + panelH - 6); ctx.lineTo(panelX + panelW - 6, panelY + panelH - 6 - cornerLen);
  ctx.stroke();
  ctx.restore();

  // 4. 顶部居中鎏金标题石匾 + 右上角暗红底鎏金 [✕] 关闭方钮
  const titleBarX = panelX + 8;
  const titleBarY = panelY + 6;
  const titleBarW = panelW - 16;
  drawBeveledBox(ctx, titleBarX, titleBarY, titleBarW, 26, '#141519', '#090A0D', '#353842', 1.2);
  ctx.save();
  ctx.fillStyle = '#E6C275';
  ctx.font = 'bold 15px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleText, panelX + panelW * 0.5, titleBarY + 13.5);
  ctx.restore();

  const closeSize = 24;
  const closeX = titleBarX + titleBarW - closeSize - 2;
  const closeY = titleBarY + 1;
  drawRaisedStoneButton(ctx, registerHit, 'modal_close_btn', closeX, closeY, closeSize, closeSize, '✕', {
    crimson: true,
    fontSize: 12,
    textColor: '#FFE59E',
    onTap: () => {
      AudioManager.play('ui_click');
      closeModal();
    }
  });

  // 5. 石檐三页快捷切签：【物品栏】 | 【人物状态】 | 【乾坤大箱】
  const navY = titleBarY + 29;
  const navH = 21;
  const navGap = 4;
  const navW = Math.floor((titleBarW - navGap * 2) / 3);
  const navSpecs = [
    { id: 'slate_tab_bag', modal: 'bag', label: '物品栏' },
    { id: 'slate_tab_potential', modal: 'potential', label: '人物状态', showPlus: unspentPoints > 0 },
    { id: 'slate_tab_stash', modal: 'qiankunStash', label: '乾坤大箱' }
  ];
  for (let ni = 0; ni < navSpecs.length; ni += 1) {
    const ns = navSpecs[ni];
    const nx = titleBarX + ni * (navW + navGap);
    drawRaisedStoneButton(ctx, registerHit, ns.id, nx, navY, navW, navH, ns.label, {
      active: activeModal === ns.modal,
      fontSize: 10,
      serif: true,
      onTap: () => {
        if (activeModal !== ns.modal) {
          AudioManager.play('ui_click');
          openModal(ns.modal, { bypassMvpSeal: true });
        }
      }
    });
    if (ns.showPlus) {
      const pulseA = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(clockSec * 5.2));
      ctx.save();
      ctx.globalAlpha = pulseA;
      drawBeveledBox(ctx, nx + navW - 14, navY + 3, 11, 11, '#8E1916', '#FFD875', '#240606', 1);
      ctx.fillStyle = '#FFE89E';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', nx + navW - 8.5, navY + 8.5);
      ctx.restore();
    }
  }
}

function buildBagGridCells(save, pageIndex) {
  // 下半截 10列×4行 (40格)：左 8列×4行(32格) 放随身装备/灵材/未入位备用符；右 2列×4行(8格, col 8..10) 为护身符生效区
  const bagEq = Array.isArray(save.bagEquipment) ? save.bagEquipment : [];
  const stashCharms = (save.charms && Array.isArray(save.charms.stash)) ? save.charms.stash : [];
  const matEntries = [];
  const mats = save.materials || {};
  const matKeys = Object.keys(mats);
  for (let i = 0; i < matKeys.length; i += 1) {
    const mk = matKeys[i];
    if (mk === 'item_taixu_elixir') continue; // V2 零药水道具：彻底移除行囊药瓶显示
    const qty = Math.floor(Number(mats[mk]) || 0);
    if (qty > 0) {
      const meta = SaveContract.getMaterialMeta(mk);
      matEntries.push({
        cellKind: 'material',
        itemId: mk,
        name: meta.name,
        rarity: meta.rarity,
        qty,
        desc: meta.desc || ''
      });
    }
  }

  const normalPool = [];
  for (let i = 0; i < bagEq.length; i += 1) {
    if (bagEq[i]) normalPool.push({ cellKind: 'bag_equip', item: bagEq[i] });
  }
  for (let i = 0; i < stashCharms.length; i += 1) {
    if (stashCharms[i]) normalPool.push({ cellKind: 'inactive_charm', charm: stashCharms[i] });
  }
  for (let i = 0; i < matEntries.length; i += 1) {
    normalPool.push(matEntries[i]);
  }

  const pageSize = 32;
  const pageCount = Math.max(1, Math.ceil(normalPool.length / pageSize));
  const safePage = Math.max(0, Math.min(pageCount - 1, Math.floor(Number(pageIndex) || 0)));
  const pageSlice = normalPool.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const activeCharms = [];
  const larges = (save.charms && Array.isArray(save.charms.largeEquipped)) ? save.charms.largeEquipped.slice(0, 2) : [];
  const smalls = (save.charms && Array.isArray(save.charms.smallEquipped)) ? save.charms.smallEquipped.slice(0, 8) : [];
  for (let i = 0; i < larges.length; i += 1) {
    if (larges[i] && activeCharms.length < 8) activeCharms.push({ cellKind: 'active_charm', charm: larges[i], isLarge: true });
  }
  for (let i = 0; i < smalls.length; i += 1) {
    if (smalls[i] && activeCharms.length < 8) activeCharms.push({ cellKind: 'active_charm', charm: smalls[i], isLarge: false });
  }

  return { pageSlice, pageCount, safePage, totalNormal: normalPool.length, activeCharms };
}

function renderItemTooltipCard(ctx, canvas, save, ui, layout, helpers) {
  const sel = ui.slateSelectedItem;
  if (!sel) return;
  const { registerHit, showToast, openModal, isMvpFeatureOn, readOnlyCombat, clockSec } = helpers;
  const { panelX, panelY, panelW, panelH } = layout;

  // 实时回查物品引用，若已被熔炼/穿走则自动收起悬浮卡
  let item = null;
  let charm = null;
  let matRow = null;
  if (sel.kind === 'equipped') {
    item = save.equipped && save.equipped[sel.slot];
  } else if (sel.kind === 'bag_equip') {
    item = (save.bagEquipment || []).find((it) => it && it.instanceId === sel.instanceId) || null;
  } else if (sel.kind === 'stash_equip') {
    const st = SaveContract.ensureQiankunStashState(save);
    item = st.equipment.find((it) => it && it.instanceId === sel.instanceId)
      || st.treasures.find((it) => it && it.stashKind !== 'charm' && it.instanceId === sel.instanceId)
      || null;
  } else if (sel.kind === 'active_charm' || sel.kind === 'inactive_charm' || sel.kind === 'stash_charm') {
    const cPools = [
      (save.charms && save.charms.smallEquipped) || [],
      (save.charms && save.charms.largeEquipped) || [],
      (save.charms && save.charms.stash) || [],
      SaveContract.ensureQiankunStashState(save).treasures.filter((x) => x && x.stashKind === 'charm'),
      SaveContract.ensureQiankunStashState(save).charms || []
    ];
    for (let pi = 0; pi < cPools.length; pi += 1) {
      const hit = cPools[pi].find((c) => c && c.charmId === sel.charmId);
      if (hit) { charm = hit; break; }
    }
  } else if (sel.kind === 'material' || sel.kind === 'stash_material') {
    matRow = sel.data || null;
  }
  if (!item && !charm && !matRow) {
    ui.slateSelectedItem = null;
    return;
  }

  // 点击石板空白处收起详情遮罩
  registerHit('slate_tooltip_dismiss_mask', panelX, panelY + 56, panelW, panelH - 56, () => {
    ui.slateSelectedItem = null;
  });

  const cardW = panelW - 20;
  const cardX = panelX + 10;
  const lines = [];
  let title = '';
  let subTitle = '';
  let titleColor = '#FFE49E';
  let reqCheck = { met: true, missing: [] };
  let iconTarget = item || charm || matRow;

  if (item) {
    const rTheme = getRarityTheme(item.rarity);
    title = cleanDisplayName(item.name);
    titleColor = rTheme.text;
    const slotCn = SaveContract.SLOT_CN_NAMES[item.slot] || '披挂';
    const reqLv = Number(item.reqLevel || item.minLevel || 1);
    const tierTag = item.baseTierLabel ? `${item.baseTierLabel}底材 · ` : '';
    subTitle = `${rTheme.label} · ${tierTag}${slotCn}${reqLv > 1 ? ` · 需等级${Math.min(60, reqLv)}` : ''}`;
    const buildCandidateExcludeOpts = (cand, explicitSlot) => {
      if (explicitSlot) return { excludeSlots: [explicitSlot] };
      if (!cand || typeof cand !== 'object') return undefined;
      const eq = (save && save.equipped) || {};
      let tSlot = cand.slot || 'mainHand';
      if (cand.subType === 'quiver') tSlot = 'offHand';
      else if (SaveContract.isAmuletLikeItem(cand)) tSlot = 'amulet';
      else if (SaveContract.isRingLikeItem(cand)) tSlot = !eq.ringLeft ? 'ringLeft' : (!eq.ringRight ? 'ringRight' : 'ringLeft');
      else if (cand.subType === 'hand_crossbow' && eq.mainHand && eq.mainHand.subType === 'hand_crossbow' && !eq.offHand) tSlot = 'offHand';
      if (tSlot === 'mainHand' && eq.offHand && !SaveContract.validateSlotCompatibility(cand, eq.offHand)) {
        return { excludeSlots: ['mainHand', 'offHand'] };
      }
      return { excludeSlots: [tSlot] };
    };
    reqCheck = CharacterProgression.canEquip(save, item, buildCandidateExcludeOpts(item, sel.kind === 'equipped' ? sel.slot : ''));

    const st = item.stats || {};
    const statParts = [];
    if (st.atk) statParts.push(`伤害+${st.atk}`);
    if (st.armorPen) statParts.push(`破甲+${st.armorPen}`);
    if (st.maxHp) statParts.push(`气血+${st.maxHp}`);
    if (st.physReduction) statParts.push(`护体+${st.physReduction}%`);
    if (st.extraArrows) statParts.push(`箭容+${st.extraArrows}`);
    if (st.allResist) statParts.push(`全抗+${st.allResist}%`);
    if (st.fireResist) statParts.push(`火抗+${st.fireResist}%`);
    if (st.iceResist) statParts.push(`冰抗+${st.iceResist}%`);
    if (st.lightningResist) statParts.push(`电抗+${st.lightningResist}%`);
    if (st.poisonResist) statParts.push(`毒抗+${st.poisonResist}%`);
    if (st.maxFireResist) statParts.push(`火抗上限+${st.maxFireResist}%`);
    if (st.iasPct) statParts.push(`攻速+${st.iasPct}%`);
    if (st.fhr) statParts.push(`受创恢复+${st.fhr}%`);
    if (st.moveSpeedPct) statParts.push(`移速+${st.moveSpeedPct}%`);
    if (st.piercePct) statParts.push(`穿透+${st.piercePct}%`);
    if (st.lifeStealPct) statParts.push(`吸生+${st.lifeStealPct}%`);
    if (st.manaStealPct) statParts.push(`吸灵+${st.manaStealPct}%`);
    if (st.cannotBeFrozen) statParts.push('无法被冰冻');
    if (st.critBonus) statParts.push(`暴击+${Math.round(st.critBonus * 100)}%`);
    if (st.drawSpeedBonus) statParts.push(`蓄力+${Math.round(st.drawSpeedBonus * 100)}%`);
    if (st.stayExtend) statParts.push(`凝神+${Math.round(st.stayExtend * 100)}%`);
    if (st.allMartialLevel) statParts.push(`弓箭全技+${st.allMartialLevel}`);
    if (st.biliBonus) statParts.push(`臂力+${st.biliBonus}`);
    if (st.shenfaBonus) statParts.push(`身法+${st.shenfaBonus}`);
    if (st.mf) statParts.push(`寻珍+${st.mf}%`);
    if (st.goldFindPct) statParts.push(`铜钱+${st.goldFindPct}%`);
    for (let si = 0; si < statParts.length; si += 3) {
      lines.push({ text: statParts.slice(si, si + 3).join('  ·  '), color: '#9CC8FF' });
    }
    if (item.legendaryEffectName) {
      lines.push({ text: `【${item.legendaryEffectName}】${item.legendaryEffectDesc || ''}`.slice(0, 34), color: '#E8A844' });
    }
    if (item.setId) {
      const ShanhaiLootCatalogV2 = require('./ShanhaiLootCatalogV2');
      const setDef = ShanhaiLootCatalogV2.getSetDefinition(item.setId);
      let wornCount = 0;
      const wornNames = new Set();
      for (let k = 0; k < SaveContract.EQUIPMENT_SLOTS.length; k += 1) {
        const eqIt = save.equipped && save.equipped[SaveContract.EQUIPMENT_SLOTS[k]];
        if (eqIt && eqIt.setId === item.setId) {
          wornNames.add(eqIt.templateId || eqIt.setItemId || eqIt.name);
        }
      }
      wornCount = wornNames.size;
      if (Array.isArray(item.partialItemBonuses)) {
        for (let pi = 0; pi < item.partialItemBonuses.length; pi += 1) {
          const pb = item.partialItemBonuses[pi];
          const activePb = wornCount >= (pb.minPieces || 2);
          lines.push({ text: `◈ ${pb.label}`, color: activePb ? '#38E065' : '#6A8B74' });
        }
      }
      if (setDef) {
        lines.push({ text: `【${setDef.setName}】已披挂 ${wornCount}/${setDef.pieces.length} 件`, color: '#52FF7E' });
        for (let sbi = 0; sbi < setDef.setBonuses.length; sbi += 1) {
          const sb = setDef.setBonuses[sbi];
          const activeSb = wornCount >= sb.pieces;
          lines.push({ text: sb.label.slice(0, 34), color: activeSb ? '#38E065' : '#5E7364' });
        }
      }
    }
    if (!reqCheck.met && reqCheck.missing.length > 0) {
      const missTxt = reqCheck.missing.map((m) => `${m.label}需${m.required}（现${m.current}）`).join(' · ');
      lines.push({ text: `未达门槛：${missTxt}`, color: '#FF5A52' });
    }
  } else if (charm) {
    title = cleanDisplayName(charm.name || '太古护身符');
    titleColor = '#D49B38';
    const zoneNote = sel.kind === 'active_charm' ? '已入右侧符位 · 词条生效中' : '未入符位 · 暂未生效';
    subTitle = `${charm.charmType === 'large_charm' ? '太古大符(占二格)' : '山海小符(占一格)'} · ${zoneNote}`;
    const cp = [];
    if (charm.mf) cp.push(`寻宝+${charm.mf}%`);
    if (charm.atk || charm.bonusAtk) cp.push(`伤害+${charm.atk || charm.bonusAtk}`);
    if (charm.armorPen || charm.bonusArmorPen) cp.push(`破甲+${charm.armorPen || charm.bonusArmorPen}`);
    if (charm.allResist || charm.bonusResist) cp.push(`全抗+${charm.allResist || charm.bonusResist}%`);
    lines.push({ text: cp.join('  ·  ') || '蕴含上古山海灵韵', color: sel.kind === 'active_charm' ? '#8EF5DF' : '#FF867C' });
  } else if (matRow) {
    title = cleanDisplayName(matRow.name);
    titleColor = getRarityTheme(matRow.rarity).text;
    subTitle = `山海奇珍 · 数量 ×${matRow.qty || 1}`;
    lines.push({ text: String(matRow.desc || '可供铁匠铺锻造、丹炉炼药或庖丁入馔。').slice(0, 32), color: '#D4DCE8' });
  }

  // 构建底部操作按钮（绝不与文字重叠）
  const actions = [];
  if (!readOnlyCombat) {
    if (sel.kind === 'equipped' && item) {
      actions.push({
        id: 'tooltip_unequip_btn',
        label: '卸下入囊',
        onTap: () => {
          const ok = SaveContract.unequipSlot(save, sel.slot);
          showToast(ok ? `已卸下【${cleanDisplayName(item.name)}】` : '随身行囊已满，请先整理');
          ui.slateSelectedItem = null;
        }
      });
    } else if (sel.kind === 'bag_equip' && item) {
      if (!reqCheck.met) {
        actions.push({
          id: 'tooltip_goto_potential_btn',
          label: '去加点',
          crimson: true,
          onTap: () => {
            ui.slateSelectedItem = null;
            ui.potentialTab = 'attrs';
            openModal('potential', { bypassMvpSeal: true });
          }
        });
      } else if (SaveContract.isRingLikeItem(item) && save.equipped.ringLeft && save.equipped.ringRight) {
        actions.push({
          id: 'tooltip_equip_ring_left_btn',
          label: '换左戒',
          active: true,
          onTap: () => {
            const r = SaveContract.equipFromBag(save, item.instanceId, 'ringLeft');
            showToast(r.ok ? `已换入左戒【${cleanDisplayName(item.name)}】` : (r.reason || '披挂未成'));
            ui.slateSelectedItem = null;
          }
        });
        actions.push({
          id: 'tooltip_equip_ring_right_btn',
          label: '换右戒',
          active: true,
          onTap: () => {
            const r = SaveContract.equipFromBag(save, item.instanceId, 'ringRight');
            showToast(r.ok ? `已换入右戒【${cleanDisplayName(item.name)}】` : (r.reason || '披挂未成'));
            ui.slateSelectedItem = null;
          }
        });
      } else {
        actions.push({
          id: `equip_bag_${item.instanceId}`,
          label: '披挂上身',
          active: true,
          onTap: () => {
            const r = SaveContract.equipFromBag(save, item.instanceId, false);
            showToast(r.ok ? `已披挂【${cleanDisplayName(item.name)}】` : (r.reason || '未达披挂条件'));
            ui.slateSelectedItem = null;
          }
        });
      }
      actions.push({
        id: `lock_bag_${item.instanceId}`,
        label: item.locked ? '解锁' : '加锁',
        onTap: () => {
          const r = SaveContract.toggleItemLock(save, item.instanceId);
          showToast(r.message);
        }
      });
      actions.push({
        id: `salvage_bag_${item.instanceId}`,
        label: '熔炼',
        disabled: Boolean(item.locked),
        onTap: () => {
          const r = SaveContract.salvageBagEquipment(save, item.instanceId);
          showToast(r.message);
          if (r.ok) ui.slateSelectedItem = null;
        }
      });
      if (isMvpFeatureOn('ENABLE_QIANKUN_STASH') || ui.modalType === 'qiankunStash') {
        actions.push({
          id: `deposit_bag_${item.instanceId}`,
          label: '存大箱',
          onTap: () => {
            const r = SaveContract.depositEquipmentToStash(save, item.instanceId);
            showToast(r.message);
            if (r.ok) ui.slateSelectedItem = null;
          }
        });
      }
    } else if (sel.kind === 'stash_equip' && item) {
      if (!reqCheck.met) {
        actions.push({
          id: 'tooltip_goto_potential_btn',
          label: '去加点',
          crimson: true,
          onTap: () => {
            ui.slateSelectedItem = null;
            ui.potentialTab = 'attrs';
            openModal('potential', { bypassMvpSeal: true });
          }
        });
      } else {
        actions.push({
          id: 'stash_act_equip',
          label: '直接披挂',
          active: true,
          onTap: () => {
            const r = SaveContract.equipFromQiankunStash(save, item.instanceId, false);
            showToast(r.ok ? r.message : (r.reason || '未达门槛'));
            if (r.ok) ui.slateSelectedItem = null;
          }
        });
      }
      actions.push({
        id: 'stash_act_withdraw',
        label: '取回行囊',
        onTap: () => {
          const r = SaveContract.withdrawEquipmentFromStash(save, item.instanceId);
          showToast(r.message);
          if (r.ok) ui.slateSelectedItem = null;
        }
      });
      actions.push({
        id: 'stash_act_lock',
        label: item.locked ? '解锁' : '加锁',
        onTap: () => {
          const r = SaveContract.toggleItemLock(save, item.instanceId);
          showToast(r.message);
        }
      });
    } else if (sel.kind === 'inactive_charm' && charm) {
      actions.push({
        id: 'charm_activate_btn',
        label: '移入符位生效',
        active: true,
        onTap: () => {
          const r = SaveContract.equipCharmFromStash(save, charm.charmId);
          showToast(r.message);
          if (r.ok) ui.slateSelectedItem = null;
        }
      });
      if (isMvpFeatureOn('ENABLE_QIANKUN_STASH') || ui.modalType === 'qiankunStash') {
        actions.push({
          id: 'charm_deposit_stash_btn',
          label: '存入大箱',
          onTap: () => {
            const r = SaveContract.depositCharmToStash(save, charm.charmId);
            showToast(r.message);
            if (r.ok) ui.slateSelectedItem = null;
          }
        });
      }
    } else if (sel.kind === 'active_charm' && charm) {
      actions.push({
        id: 'charm_unequip_btn',
        label: '移出符位',
        onTap: () => {
          const ok = SaveContract.unequipCharm(save, charm.charmId);
          showToast(ok ? '已移回随身备用格' : '备用符袋已满');
          ui.slateSelectedItem = null;
        }
      });
    } else if (sel.kind === 'stash_charm' && charm) {
      actions.push({
        id: 'stash_act_withdraw',
        label: '取回行囊',
        active: true,
        onTap: () => {
          const r = SaveContract.withdrawCharmFromStash(save, charm.charmId);
          showToast(r.message);
          if (r.ok) ui.slateSelectedItem = null;
        }
      });
    } else if (sel.kind === 'material' && matRow && (isMvpFeatureOn('ENABLE_QIANKUN_STASH') || ui.modalType === 'qiankunStash')) {
      actions.push({
        id: 'stash_act_deposit',
        label: '存入大箱',
        active: true,
        onTap: () => {
          const r = SaveContract.depositMaterialToStash(save, matRow.itemId);
          showToast(r.message);
          if (r.ok) ui.slateSelectedItem = null;
        }
      });
    } else if (sel.kind === 'stash_material' && matRow) {
      actions.push({
        id: 'stash_act_withdraw',
        label: '取回行囊',
        active: true,
        onTap: () => {
          const r = SaveContract.withdrawMaterialFromStash(save, matRow.itemId);
          showToast(r.message);
          if (r.ok) ui.slateSelectedItem = null;
        }
      });
    }
  }

  const lineCount = Math.min(6, lines.length);
  const btnRowH = actions.length > 0 ? 30 : 0;
  const cardH = 48 + lineCount * 15 + btnRowH + 10;
  const anchorY = Number(sel.anchorY) || (panelY + panelH * 0.5);
  const cardY = (anchorY > panelY + panelH * 0.54)
    ? Math.max(panelY + 58, anchorY - cardH - 8)
    : Math.min(panelY + panelH - cardH - 46, anchorY + 24);

  // 阻断穿透点击
  registerHit('slate_tooltip_card_guard', cardX, cardY, cardW, cardH, () => {});
  drawBeveledBox(ctx, cardX, cardY, cardW, cardH, 'rgba(10, 12, 16, 0.98)', '#D8AE62', '#3A2E1A', 1.6);

  drawItemSpriteInBox(ctx, canvas, iconTarget, cardX + 8, cardY + 8, 34, 34, clockSec, {});
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 13px serif';
  ctx.fillText(title, cardX + 48, cardY + 8, cardW - 80);
  ctx.fillStyle = '#A8B2C2';
  ctx.font = '10px sans-serif';
  ctx.fillText(subTitle, cardX + 48, cardY + 26, cardW - 58);

  for (let li = 0; li < lineCount; li += 1) {
    ctx.fillStyle = lines[li].color || '#DCE4F0';
    ctx.font = '10px sans-serif';
    ctx.fillText(lines[li].text, cardX + 10, cardY + 46 + li * 15, cardW - 20);
  }
  ctx.restore();

  drawRaisedStoneButton(ctx, registerHit, 'tooltip_close_btn', cardX + cardW - 24, cardY + 6, 18, 18, '✕', {
    crimson: true,
    fontSize: 9,
    onTap: () => { ui.slateSelectedItem = null; }
  });

  if (actions.length > 0) {
    const gap = 5;
    const bw = Math.floor((cardW - 16 - gap * (actions.length - 1)) / actions.length);
    const by = cardY + cardH - 28;
    for (let ai = 0; ai < actions.length; ai += 1) {
      const act = actions[ai];
      drawRaisedStoneButton(ctx, registerHit, act.id, cardX + 8 + ai * (bw + gap), by, bw, 22, act.label, {
        active: act.active,
        crimson: act.crimson,
        disabled: act.disabled,
        fontSize: 10,
        onTap: act.onTap
      });
    }
  }
}

function renderInventoryTab(ctx, canvas, save, effStats, ui, layout, helpers) {
  const { registerHit, showToast, clockSec } = helpers;
  const { gridX, contentTopY, u } = layout;
  const gridW = 10 * u;
  const equipH = 6 * u;

  // 上半截商周青铜错金配玄黑竹简背衬 + 中央 col 3..7 立国风神射角色剪影/动态立绘神龛
  drawBeveledBox(ctx, gridX - 2, contentTopY - 2, gridW + 4, equipH + 4, '#131210', '#080706', '#5C4724', 1.2);
  const shrineX = gridX + 3 * u + 3;
  const shrineY = contentTopY + 3;
  const shrineW = 4 * u - 6;
  const shrineH = 6 * u - 6;
  drawBeveledBox(ctx, shrineX, shrineY, shrineW, shrineH, '#0C0B09', '#C99A45', '#2E2212', 1.3);
  ctx.save();
  // 中央神龛内壁竹简刻纹与呼吸光晕
  const auraAlpha = 0.09 + 0.05 * (0.5 + 0.5 * Math.sin(clockSec * 2.6));
  ctx.fillStyle = `rgba(232, 192, 110, ${auraAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(shrineX + shrineW * 0.5, shrineY + shrineH * 0.46, Math.min(shrineW, shrineH) * 0.38, 0, Math.PI * 2);
  ctx.fill();
  const heroSprite = AssetLoader.resolveSprite(canvas, 'hero_qin_lie');
  const breathY = Math.sin(clockSec * 2.4) * 1.8;
  if (heroSprite) {
    const drawH = Math.round(shrineH * 0.76);
    const drawW = Math.min(shrineW - 10, Math.round(drawH * 0.82));
    try {
      ctx.drawImage(
        heroSprite,
        Math.round(shrineX + (shrineW - drawW) * 0.5),
        Math.round(shrineY + (shrineH - drawH) * 0.44 + breathY),
        drawW,
        drawH
      );
    } catch (e) {
      // 降级为错金神射剪影
    }
  } else {
    // 0 KB 商周错金国风神射拉弓剪影
    const hcx = shrineX + shrineW * 0.5;
    const hcy = shrineY + shrineH * 0.46 + breathY;
    ctx.strokeStyle = '#D8AE5E';
    ctx.fillStyle = 'rgba(216, 174, 94, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(hcx - 4, hcy - 34, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hcx - 16, hcy - 20);
    ctx.lineTo(hcx + 12, hcy - 20);
    ctx.lineTo(hcx + 18, hcy + 32);
    ctx.lineTo(hcx - 20, hcy + 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 错金长弓弧影
    ctx.strokeStyle = '#FFE29A';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(hcx + 8, hcy - 4, 34, -Math.PI * 0.42, Math.PI * 0.42, false);
    ctx.stroke();
  }
  const realmTitleMap = { normal: '凡境', nightmare: '劫境', hell: '绝境' };
  const realmLbl = realmTitleMap[save.difficulty || 'normal'] || '凡境';
  ctx.fillStyle = 'rgba(12, 10, 8, 0.84)';
  ctx.fillRect(shrineX + 6, shrineY + shrineH - 20, shrineW - 12, 15);
  ctx.fillStyle = '#E8C57B';
  ctx.font = 'bold 9.5px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${realmLbl} · ${effStats.level || 1}级神射`, shrineX + shrineW * 0.5, shrineY + shrineH - 12.2, shrineW - 16);
  ctx.restore();

  const slotDebugRects = {};
  for (let i = 0; i < TEN_SLOT_GEOMETRY.length; i += 1) {
    const g = TEN_SLOT_GEOMETRY[i];
    const sx = gridX + g.colStart * u + 1;
    const sy = contentTopY + g.rowStart * u + 1;
    const sw = (g.colEnd - g.colStart) * u - 2;
    const sh = (g.rowEnd - g.rowStart) * u - 2;
    slotDebugRects[g.slot] = {
      colStart: g.colStart,
      colEnd: g.colEnd,
      rowStart: g.rowStart,
      rowEnd: g.rowEnd,
      x: sx,
      y: sy,
      w: sw,
      h: sh
    };
    drawRecessedSlotWell(ctx, sx, sy, sw, sh, '#090A0D');
    const eqItem = save.equipped && save.equipped[g.slot];
    const slState = effStats.slotStates && effStats.slotStates[g.slot];
    if (eqItem) {
      drawItemSpriteInBox(ctx, canvas, eqItem, sx + 1, sy + 1, sw - 2, sh - 2, clockSec, {
        sealed: Boolean(slState && slState.sealed),
        slotLabel: g.label
      });
    } else {
      drawEmptySlotSilhouette(ctx, g.slot, sx, sy, sw, sh);
    }
    registerHit(`equip_slot_${g.slot}`, sx, sy, sw, sh, () => {
      AudioManager.play('ui_click');
      if (eqItem) {
        ui.slateSelectedItem = { kind: 'equipped', slot: g.slot, anchorY: sy + sh * 0.5 };
      } else {
        ui.slateSelectedItem = null;
        showToast(`【${g.label}】槽空置（可佩${g.hint}）`);
      }
    });
  }

  // 8px 石棱分隔线
  const dividerY = contentTopY + equipH;
  drawBeveledBox(ctx, gridX - 2, dividerY + 2, gridW + 4, 4, '#2A2D36', '#4A4E5C', '#090A0D', 1);

  // 下半截：10列×4行（40格）纯黑凹陷随身行囊网格 + 右侧2列(col 8..10)护身符生效区
  const bagTopY = dividerY + 8;
  const bagH = 4 * u;
  drawBeveledBox(ctx, gridX - 2, bagTopY - 1, gridW + 4, bagH + 2, '#090A0D', '#040507', '#383B44', 1.2);

  const bagData = buildBagGridCells(save, ui.bagPageIndex || 0);
  ui.bagPageIndex = bagData.safePage;

  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 10; col += 1) {
      const cx = gridX + col * u;
      const cy = bagTopY + row * u;
      const isCharmZone = col >= 8;
      ctx.save();
      ctx.fillStyle = isCharmZone ? 'rgba(20, 28, 44, 0.88)' : '#090A0D';
      ctx.fillRect(cx + 0.5, cy + 0.5, u - 1, u - 1);
      ctx.strokeStyle = isCharmZone ? 'rgba(108, 168, 224, 0.34)' : 'rgba(58, 62, 72, 0.62)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(cx + 0.5, cy + 0.5, u - 1, u - 1);
      if (isCharmZone) {
        // 护身符生效区微弱幽蓝暗金符文底纹
        ctx.fillStyle = 'rgba(214, 174, 88, 0.16)';
        ctx.font = '9px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('符', cx + u * 0.5, cy + u * 0.5);
      }
      ctx.restore();

      if (!isCharmZone) {
        const idx32 = row * 8 + col;
        const entry = bagData.pageSlice[idx32];
        if (entry) {
          if (entry.cellKind === 'bag_equip') {
            const bEq = (save && save.equipped) || {};
            let bSlot = entry.item.slot || 'mainHand';
            if (entry.item.subType === 'quiver') bSlot = 'offHand';
            else if (SaveContract.isAmuletLikeItem(entry.item)) bSlot = 'amulet';
            else if (SaveContract.isRingLikeItem(entry.item)) bSlot = !bEq.ringLeft ? 'ringLeft' : (!bEq.ringRight ? 'ringRight' : 'ringLeft');
            else if (entry.item.subType === 'hand_crossbow' && bEq.mainHand && bEq.mainHand.subType === 'hand_crossbow' && !bEq.offHand) bSlot = 'offHand';
            const bEx = (bSlot === 'mainHand' && bEq.offHand && !SaveContract.validateSlotCompatibility(entry.item, bEq.offHand))
              ? { excludeSlots: ['mainHand', 'offHand'] }
              : { excludeSlots: [bSlot] };
            const reqChk = CharacterProgression.canEquip(save, entry.item, bEx);
            drawItemSpriteInBox(ctx, canvas, entry.item, cx + 1, cy + 1, u - 2, u - 2, clockSec, {
              sealed: !reqChk.met
            });
            registerHit(`bag_cell_${idx32}`, cx, cy, u, u, () => {
              AudioManager.play('ui_click');
              ui.slateSelectedItem = { kind: 'bag_equip', instanceId: entry.item.instanceId, anchorY: cy };
            });
          } else if (entry.cellKind === 'inactive_charm') {
            drawItemSpriteInBox(ctx, canvas, Object.assign({ kind: 'charm', rarity: 'unique' }, entry.charm), cx + 1, cy + 1, u - 2, u - 2, clockSec, {
              inactiveCharm: true
            });
            registerHit(`bag_cell_${idx32}`, cx, cy, u, u, () => {
              AudioManager.play('ui_click');
              ui.slateSelectedItem = { kind: 'inactive_charm', charmId: entry.charm.charmId, anchorY: cy };
            });
          } else if (entry.cellKind === 'material') {
            drawItemSpriteInBox(ctx, canvas, { id: entry.itemId, materialId: entry.itemId, name: entry.name, kind: 'material', rarity: entry.rarity }, cx + 1, cy + 1, u - 2, u - 2, clockSec, {
              qty: entry.qty
            });
            registerHit(`bag_cell_${idx32}`, cx, cy, u, u, () => {
              AudioManager.play('ui_click');
              ui.slateSelectedItem = { kind: 'material', data: entry, anchorY: cy };
            });
          }
        }
      } else {
        const charmSlotIdx = (col - 8) * 4 + row;
        const cEntry = bagData.activeCharms[charmSlotIdx];
        if (cEntry && cEntry.charm) {
          drawItemSpriteInBox(ctx, canvas, Object.assign({ kind: 'charm', rarity: 'unique' }, cEntry.charm), cx + 1, cy + 1, u - 2, u - 2, clockSec, {});
          registerHit(`charm_zone_cell_${charmSlotIdx}`, cx, cy, u, u, () => {
            AudioManager.play('ui_click');
            ui.slateSelectedItem = { kind: 'active_charm', charmId: cEntry.charm.charmId, anchorY: cy };
          });
        }
      }
    }
  }

  // 若行囊超过 32 格常规位，在行囊右上角叠一枚紧凑翻页石签
  if (bagData.pageCount > 1) {
    drawRaisedStoneButton(
      ctx,
      registerHit,
      'bag_page_cycle_btn',
      gridX + 6 * u,
      bagTopY + 2,
      2 * u - 2,
      16,
      `第${bagData.safePage + 1}/${bagData.pageCount}页`,
      {
        fontSize: 9,
        onTap: () => {
          ui.bagPageIndex = (bagData.safePage + 1) % bagData.pageCount;
        }
      }
    );
  }

  // 底部居中凹陷鎏金猎金框 + 左【最佳披挂】 + 右【熔炉】
  const botY = bagTopY + bagH + 6;
  const botH = 30;
  const sideBtnW = Math.max(66, Math.round(gridW * 0.23));
  const vaultW = gridW - sideBtnW * 2 - 12;
  const vaultX = gridX + sideBtnW + 6;

  drawRaisedStoneButton(ctx, registerHit, 'auto_equip_best_btn', gridX, botY, sideBtnW, botH, '最佳披挂', {
    fontSize: 11,
    serif: true,
    onTap: () => {
      const r = AutoEquipSystem.applyAutoBestEquip(save);
      AudioManager.play('ui_click');
      showToast(r.message || '已完成十槽最佳披挂');
    }
  });

  drawRecessedSlotWell(ctx, vaultX, botY, vaultW, botH, '#0B0C10');
  ctx.save();
  // 铜钱徽标（纯几何圆钱方孔，零贴图负担）
  const coinCx = vaultX + 14;
  const coinCy = botY + botH * 0.5;
  ctx.fillStyle = '#D8A648';
  ctx.beginPath();
  ctx.arc(coinCx, coinCy, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0B0C10';
  ctx.fillRect(coinCx - 2.2, coinCy - 2.2, 4.4, 4.4);

  const ironQty = Math.floor(Number(save.materials && save.materials.refined_iron) || 0);
  ctx.fillStyle = '#F3CF7A';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`猎金 ${save.gold || 0} · 精铁 ${ironQty}`, vaultX + vaultW * 0.5 + 5, botY + botH * 0.5 + 0.5, vaultW - 22);
  ctx.restore();

  const furnaceOpen = Boolean(ui.slateFurnaceOpen);
  drawRaisedStoneButton(ctx, registerHit, 'smelt_furnace_btn', gridX + gridW - sideBtnW, botY, sideBtnW, botH, furnaceOpen ? '收起熔炉' : '熔炉', {
    active: furnaceOpen,
    fontSize: 11,
    serif: true,
    onTap: () => {
      AudioManager.play('ui_click');
      ui.slateFurnaceOpen = !ui.slateFurnaceOpen;
    }
  });

  // 兼容直接点按一键熔炼与展开熔炉条（带锁装备强制免熔）
  if (furnaceOpen) {
    const fBarH = 32;
    const fBarY = bagTopY + bagH - fBarH - 2;
    drawBeveledBox(ctx, gridX + 4, fBarY, gridW - 8, fBarH, 'rgba(18, 14, 12, 0.97)', '#D89E52', '#120C08', 1.4);
    const autoOn = Boolean(save.settings && save.settings.autoSmeltCommon);
    const fBtnW = Math.floor((gridW - 24) * 0.5);
    drawRaisedStoneButton(ctx, registerHit, 'toggle_auto_smelt_btn', gridX + 8, fBarY + 4, fBtnW, 24, `凡品自动熔：${autoOn ? '开启' : '关闭'}`, {
      active: autoOn,
      fontSize: 10,
      onTap: () => {
        if (!save.settings) save.settings = {};
        save.settings.autoSmeltCommon = !save.settings.autoSmeltCommon;
        SaveContract.persistSave(save);
        showToast(save.settings.autoSmeltCommon ? '已开启凡品自动入炉' : '已关闭凡品自动入炉');
      }
    });
    drawRaisedStoneButton(ctx, registerHit, 'bulk_salvage_btn', gridX + 12 + fBtnW, fBarY + 4, fBtnW, 24, '一键熔凡灵(护锁)', {
      crimson: true,
      fontSize: 10,
      onTap: () => {
        const res = SaveContract.bulkSalvageCommonAndMagic(save);
        AudioManager.play('ui_click');
        showToast(res.message);
      }
    });
  } else {
    // 未展开时也在熔炉钮旁保留轻量透明直触发兼容热区或保持洁净：此处不重叠注册，避免热区交叠检查告警
  }

  return {
    slots: slotDebugRects,
    bagGridRect: { x: gridX, y: bagTopY, w: gridW, h: bagH },
    dividerRect: { x: gridX, y: dividerY, w: gridW, h: 8 },
    bottomBarRect: { x: gridX, y: botY, w: gridW, h: botH }
  };
}

function renderMartialTreeSubView(ctx, save, effStats, ui, layout, helpers) {
  const { registerHit, showToast } = helpers;
  const { gridX, contentTopY, u } = layout;
  const boxW = 10 * u;
  const totalH = 10 * u + 44;
  const mState = MartialArts.ensureMartialState(save);
  const availPts = MartialArts.getAvailableMartialPoints(save);
  const spentPts = MartialArts.getSpentMartialPoints(save);
  const playerLv = effStats.level || 1;
  const presets = MartialArts.MARTIAL_BUILD_PRESETS || [];
  const activePresetId = mState.selectedPreset || 'volley';
  const activePreset = presets.find((p) => p.id === activePresetId) || presets[0] || { recommendedSkills: [] };

  // 顶栏：待参悟点 + 免费/铜钱洗髓 + 返回四维
  drawBeveledBox(ctx, gridX, contentTopY, boxW, 24, '#141311', '#080706', '#5C4724', 1.1);
  ctx.save();
  ctx.fillStyle = '#FFE094';
  ctx.font = 'bold 10.5px serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`神射八技 · 余点 ${availPts}`, gridX + 6, contentTopY + 12.2);
  ctx.restore();

  const respecLabel = playerLv < 30 ? '免费洗髓' : `洗髓${MartialArts.RESPEC_GOLD_COST}文`;
  drawRaisedStoneButton(ctx, registerHit, 'martial_respec_btn', gridX + boxW - 142, contentTopY + 2, 66, 20, respecLabel, {
    crimson: true,
    disabled: spentPts <= 0,
    fontSize: 9,
    onTap: () => {
      const r = MartialArts.respecMartialSkills(save);
      if (r.ok) SaveContract.persistSave(save);
      AudioManager.play('ui_click');
      showToast(r.message);
    }
  });
  drawRaisedStoneButton(ctx, registerHit, 'potential_tab_attrs', gridX + boxW - 72, contentTopY + 2, 68, 20, '返回四维', {
    active: true,
    fontSize: 9,
    onTap: () => { ui.potentialTab = 'attrs'; }
  });

  // 三大推荐流派一键高亮预设条：【漫天箭雨流】【冰火控场流】【神机稳健流】
  const presetY = contentTopY + 27;
  const presetGap = 4;
  const presetW = Math.floor((boxW - presetGap * 2) / 3);
  for (let pi = 0; pi < presets.length; pi += 1) {
    const pr = presets[pi];
    const px = gridX + pi * (presetW + presetGap);
    drawRaisedStoneButton(ctx, registerHit, `martial_preset_${pr.id}`, px, presetY, presetW, 20, pr.shortName, {
      active: pr.id === activePresetId,
      fontSize: 9.5,
      serif: true,
      onTap: () => {
        const res = MartialArts.applyBuildPreset(save, pr.id, availPts > 0 && pr.id === activePresetId);
        SaveContract.persistSave(save);
        AudioManager.play('ui_click');
        showToast(res.message);
      }
    });
  }

  // 双列 4 主动 + 4 常驻被动（共 8 技，单技上限 20 重）
  const schools = MartialArts.MARTIAL_SCHOOLS || [];
  const colGap = 6;
  const colW = Math.floor((boxW - colGap) / 2);
  const startY = presetY + 24;
  const cardH = Math.floor((totalH - 54) / 4) - 3;

  for (let si = 0; si < schools.length; si += 1) {
    const sc = schools[si];
    const cx = gridX + si * (colW + colGap);
    const skills = (MartialArts.MARTIAL_SKILLS || []).filter((k) => k.school === sc.id);
    for (let ki = 0; ki < skills.length; ki += 1) {
      const sk = skills[ki];
      const cy = startY + ki * (cardH + 3);
      const curLv = Number(mState.levels && mState.levels[sk.id]) || 0;
      const bonusLv = curLv > 0 ? (effStats.allMartialLevel || 0) : 0;
      const isRec = activePreset.recommendedSkills.includes(sk.id);
      const levelMet = playerLv >= sk.unlockLevel;
      drawBeveledBox(
        ctx,
        cx,
        cy,
        colW,
        cardH,
        curLv > 0 ? '#1B1915' : '#0B0C10',
        isRec ? '#F2CA6B' : '#323540',
        '#07080A',
        isRec ? 1.5 : 1.0
      );
      ctx.save();
      ctx.fillStyle = curLv > 0 ? '#FFE296' : (levelMet ? '#DCE4F0' : '#7A8494');
      ctx.font = 'bold 10px serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const recTag = isRec ? '★' : '';
      ctx.fillText(`${recTag}${sk.name}`, cx + 5, cy + 4, colW - 46);

      ctx.fillStyle = sk.kind === 'passive' ? '#7EE8C2' : '#9CC8F8';
      ctx.font = '9px sans-serif';
      const bonusSuffix = bonusLv > 0 ? (`+${bonusLv}`) : '';
      const lvLabel = levelMet ? `第${curLv}${bonusSuffix}/20重` : `${sk.unlockLevel}级开启`;
      ctx.fillText(`${sk.kind === 'passive' ? '常驻' : '主动'} · ${lvLabel}`, cx + 5, cy + 18, colW - 10);

      ctx.fillStyle = '#A6B0BE';
      ctx.font = '8.5px sans-serif';
      ctx.fillText(sk.summary.slice(0, 14), cx + 5, cy + 32, colW - 10);
      ctx.restore();

      const btnW = sk.kind !== 'passive' && curLv > 0 ? Math.floor((colW - 12) * 0.5) : (colW - 10);
      drawRaisedStoneButton(ctx, registerHit, `martial_learn_${sk.id}`, cx + 5, cy + cardH - 20, btnW, 17, curLv >= 20 ? '圆满' : (curLv > 0 ? '精进+1' : '修习'), {
        active: availPts > 0 && levelMet && curLv < 20,
        disabled: availPts <= 0 || !levelMet || curLv >= 20,
        fontSize: 9,
        onTap: () => {
          const r = MartialArts.upgradeMartialSkill(save, sk.id);
          if (r.ok) SaveContract.persistSave(save);
          AudioManager.play('ui_click');
          showToast(r.message);
        }
      });
      if (sk.kind !== 'passive' && curLv > 0) {
        const isEq = sk.kind === 'ultimate' ? mState.ultSlot === sk.id : mState.activeSlots.includes(sk.id);
        drawRaisedStoneButton(ctx, registerHit, `martial_slot_${sk.id}`, cx + 7 + btnW, cy + cardH - 20, colW - 12 - btnW, 17, isEq ? '已佩' : '佩槽', {
          active: isEq,
          fontSize: 9,
          onTap: () => {
            const slotIdx = mState.activeSlots[0] && mState.activeSlots[0] !== sk.id ? 1 : 0;
            const r = MartialArts.equipMartialSkill(save, sk.id, slotIdx);
            if (r.ok) SaveContract.persistSave(save);
            AudioManager.play('ui_click');
            showToast(r.message);
          }
        });
      }
    }
  }
}

function renderCharacterStatusTab(ctx, save, effStats, ui, layout, helpers) {
  const { registerHit, showToast } = helpers;
  const { gridX, contentTopY, u } = layout;
  const fullW = 10 * u;

  if (ui.potentialTab === 'martial') {
    renderMartialTreeSubView(ctx, save, effStats, ui, layout, helpers);
    return {};
  }

  const campHp = SaveContract.getCampHealthSnapshot(save);
  const curHp = campHp.hp;
  const maxHp = effStats.maxHp;
  const realmPenalty = effStats.realmPenaltyPct || 0;
  const stepAmt = ui.attrAllocStep === 5 ? 5 : 1;

  // 1. 上区：名号、等级经验与实时状态凹槽
  const idRowH = 24;
  const idGap = 3;
  const idBoxes = [
    { w: Math.round(fullW * 0.17), text: '秦烈' },
    { w: Math.round(fullW * 0.23), text: '山海猎手' },
    { w: Math.round(fullW * 0.21), text: `等级 ${effStats.level}` }
  ];
  const usedW = idBoxes[0].w + idBoxes[1].w + idBoxes[2].w + idGap * 3;
  idBoxes.push({ w: fullW - usedW, text: `经验值 ${effStats.exp}/${effStats.expRequired}` });

  let ix = gridX;
  for (let i = 0; i < idBoxes.length; i += 1) {
    drawRecessedSlotWell(ctx, ix, contentTopY, idBoxes[i].w, idRowH, '#0B0C10');
    ctx.save();
    ctx.fillStyle = i === 0 ? '#FFE49E' : '#DCE2EC';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(idBoxes[i].text, ix + idBoxes[i].w * 0.5, contentTopY + idRowH * 0.5 + 0.5, idBoxes[i].w - 6);
    ctx.restore();
    ix += idBoxes[i].w + idGap;
  }

  // 状态指示带 + 弓箭技艺入口 + 天劫减抗说明触发器
  const stBarY = contentTopY + idRowH + 4;
  const stBarH = 22;
  const martialBtnW = 60;
  const penBtnW = 72;
  const stMainW = fullW - martialBtnW - penBtnW - 8;
  drawRecessedSlotWell(ctx, gridX, stBarY, stMainW, stBarH, '#0A0C10');
  ctx.save();
  ctx.fillStyle = campHp.wounded ? '#FF867C' : '#9EF0CC';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const statusTag = campHp.wounded ? '受创调息' : (effStats.soupBuffPct > 0 ? '固本灵汤+15%' : '气海充盈');
  ctx.fillText(`气血 ${curHp}/${maxHp} · 灵力 ${effStats.qiCap} · ${statusTag}`, gridX + 6, stBarY + stBarH * 0.5 + 0.5, stMainW - 10);
  ctx.restore();

  drawRaisedStoneButton(
    ctx,
    registerHit,
    'status_realm_penalty_btn',
    gridX + stMainW + 4,
    stBarY,
    penBtnW,
    stBarH,
    realmPenalty > 0 ? `天劫 −${realmPenalty}%` : '天劫 0%',
    {
      crimson: realmPenalty > 0,
      fontSize: 10,
      onTap: () => {
        AudioManager.play('ui_click');
        ui.showRealmPenaltyExplain = !ui.showRealmPenaltyExplain;
      }
    }
  );
  drawRaisedStoneButton(ctx, registerHit, 'potential_tab_martial', gridX + stMainW + penBtnW + 8, stBarY, martialBtnW, stBarH, '弓箭技艺', {
    fontSize: 10,
    onTap: () => { ui.potentialTab = 'martial'; }
  });

  // 2. 中区：左四维红十字加点 + 右战斗数值双列石刻槽
  const midY = stBarY + stBarH + 5;
  const leftW = Math.round(fullW * 0.45);
  const rightW = fullW - leftW - 5;
  const rightX = gridX + leftW + 5;
  const rowH = Math.max(33, Math.round(u * 1.08));
  const rowGap = 3;

  const critPct = Math.round((effStats.critBonus || 0) * 100);
  const piercePct = Math.min(100, Math.max(0, Math.round(Number(effStats.piercePct || 0))));
  const dodgePct = Math.min(75, Math.max(0, Math.round(Number(effStats.dodgePct || 0))));
  const mfPct = Math.max(0, Math.round(Number(effStats.mf !== undefined ? effStats.mf : (effStats.totalMF || 0))));
  const gfPct = Math.max(0, Math.round(Number(effStats.goldBonusPct !== undefined ? effStats.goldBonusPct : (effStats.gf || 0))));
  const lsShow = Math.max(0, Math.round(Number(effStats.effectiveLifeStealPct || 0)));
  const msShow = Math.max(0, Math.round(Number(effStats.effectiveManaStealPct || 0)));
  const attrRows = [
    {
      key: 'bili',
      btnId: 'attr_add1_bili',
      label: '臂力',
      val: effStats.attrs.bili,
      rightTop: `正手箭伤  ${effStats.minArrowDmg}~${effStats.maxArrowDmg}`,
      rightBot: `秒伤预估  ${effStats.estDps} · 破甲 ${effStats.armorPen}`
    },
    {
      key: 'shenfa',
      btnId: 'attr_add1_shenfa',
      label: '身法',
      val: effStats.attrs.shenfa,
      rightTop: `暴击率 ${critPct}% · 穿透率 ${piercePct}%`,
      rightBot: `命中 ${effStats.attackRating || 120} · 护体 ${effStats.defenseRating}`
    },
    {
      key: 'gengu',
      btnId: 'attr_add1_gengu',
      label: '根骨',
      val: effStats.attrs.gengu,
      rightTop: `气血上限  ${curHp} / ${maxHp}`,
      rightBot: `物伤减免 ${effStats.physReductionPct}% · 闪避 ${dodgePct}%`
    },
    {
      key: 'shenshi',
      btnId: 'attr_add1_shenshi',
      label: '灵识',
      val: effStats.attrs.shenshi,
      rightTop: `丹田灵力 ${effStats.qiCap} · 偷生${lsShow}%/吸灵${msShow}%`,
      rightBot: `寻珍率 +${mfPct}% · 铜钱加成 +${gfPct}%`
    }
  ];

  for (let r = 0; r < attrRows.length; r += 1) {
    const row = attrRows[r];
    const ry = midY + r * (rowH + rowGap);
    drawBeveledBox(ctx, gridX, ry, leftW, rowH, '#16181E', '#2F323C', '#090A0D', 1.1);
    ctx.save();
    ctx.fillStyle = '#D8CCB4';
    ctx.font = 'bold 11px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.label, gridX + 6, ry + rowH * 0.5);
    ctx.restore();

    const plusSize = rowH - 8;
    const valBoxW = 42;
    const valBoxX = gridX + leftW - plusSize - valBoxW - 8;
    drawRecessedSlotWell(ctx, valBoxX, ry + 4, valBoxW, rowH - 8, '#090A0D');
    ctx.save();
    ctx.fillStyle = '#F5ECD8';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${row.val}`, valBoxX + valBoxW * 0.5, ry + rowH * 0.5 + 0.5);
    ctx.restore();

    drawRedCrossPlusButton(
      ctx,
      registerHit,
      row.btnId,
      gridX + leftW - plusSize - 4,
      ry + 4,
      plusSize,
      effStats.unspentPoints > 0,
      () => {
        const res = CharacterProgression.allocateAttribute(save, row.key, stepAmt);
        if (res.ok) {
          SaveContract.persistSave(save);
          AudioManager.play('ui_click');
        }
        showToast(res.message);
      }
    );

    // 右列对应攻防凹槽
    drawRecessedSlotWell(ctx, rightX, ry, rightW, rowH, '#0B0D11');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#E8DFC8';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(row.rightTop, rightX + 7, ry + 5, rightW - 12);
    ctx.fillStyle = '#9CB4CC';
    ctx.font = '9.5px sans-serif';
    ctx.fillText(row.rightBot, rightX + 7, ry + 19, rightW - 12);
    ctx.restore();
  }

  // 左列底部醒目红底凹槽：剩余属性点 + 右侧连加档位 & 洗髓按钮
  const poolY = midY + 4 * (rowH + rowGap) + 1;
  const poolH = 26;
  drawBeveledBox(ctx, gridX, poolY, leftW, poolH, effStats.unspentPoints > 0 ? '#4E1212' : '#181A20', '#090A0D', '#6E322C', 1.2);
  ctx.save();
  ctx.fillStyle = effStats.unspentPoints > 0 ? '#FFE28A' : '#9AA2B0';
  ctx.font = 'bold 11px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`剩余属性点：[ ${effStats.unspentPoints} ]`, gridX + leftW * 0.5, poolY + poolH * 0.5 + 0.5, leftW - 8);
  ctx.restore();

  const stepBtnW = Math.floor((rightW - 4) * 0.48);
  const respecBtnW = rightW - stepBtnW - 4;
  drawRaisedStoneButton(ctx, registerHit, 'attr_step_toggle_btn', rightX, poolY, stepBtnW, poolH, `加点档位：×${stepAmt}`, {
    active: stepAmt === 5,
    fontSize: 10,
    onTap: () => {
      ui.attrAllocStep = stepAmt === 5 ? 1 : 5;
    }
  });
  drawRaisedStoneButton(ctx, registerHit, 'respec_attrs_btn', rightX + stepBtnW + 4, poolY, respecBtnW, poolH, '洗髓退点', {
    crimson: true,
    fontSize: 10,
    onTap: () => {
      const r = CharacterProgression.respecAttributes(save);
      if (r.ok) SaveContract.persistSave(save);
      AudioManager.play('ui_click');
      showToast(r.message);
    }
  });

  // 3. 下区：正统四系元素抗性面板（火焰/冰冷/闪电/毒素 + 天劫减抗透明算式）
  const resPanelY = poolY + poolH + 6;
  const resRowH = 24;
  const resPanelH = 22 + 4 * resRowH + 8;
  drawBeveledBox(ctx, gridX, resPanelY, fullW, resPanelH, '#14161B', '#383B44', '#08090C', 1.3);
  ctx.save();
  ctx.fillStyle = '#D8B46A';
  ctx.font = 'bold 10px serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const penTitle = ui.showRealmPenaltyExplain
    ? `天劫说明：劫境扣35% / 绝境扣85%，当前全四抗实时扣减 ${realmPenalty}%`
    : '四系元素抗性（默认上限75%亮金 · 跌破0%警示深红）';
  ctx.fillText(penTitle, gridX + 8, resPanelY + 11, fullW - 16);
  ctx.restore();

  const fourKeys = ['fire', 'ice', 'lightning', 'poison'];
  const fourMap = effStats.fourResists || effStats.fiveResists || {};
  for (let i = 0; i < fourKeys.length; i += 1) {
    const rk = fourKeys[i];
    const rInfo = fourMap[rk] || { label: '抗性', gross: 0, realmPenalty: 0, effective: 0, maxCap: 75, capped: false, negative: false, formulaText: '' };
    const ry = resPanelY + 22 + i * resRowH;
    drawRecessedSlotWell(ctx, gridX + 5, ry, fullW - 10, resRowH - 2, '#090A0D');

    const valColor = rInfo.capped ? '#FFD84D' : (rInfo.negative ? '#FF4D4F' : '#ECE3D0');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#C9C0AE';
    ctx.font = 'bold 10px serif';
    ctx.fillText(rInfo.label, gridX + 11, ry + (resRowH - 2) * 0.5 + 0.5);

    ctx.fillStyle = '#8C96A6';
    ctx.font = '9px sans-serif';
    ctx.fillText(`原抗${rInfo.gross}% − 天劫${rInfo.realmPenalty || 0}% =`, gridX + 74, ry + (resRowH - 2) * 0.5 + 0.5, fullW - 140);

    ctx.textAlign = 'right';
    ctx.fillStyle = valColor;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`${rInfo.effective}%`, gridX + fullW - 12, ry + (resRowH - 2) * 0.5 + 0.5);
    ctx.restore();

    registerHit(`resist_row_${rk}`, gridX + 5, ry, fullW - 10, resRowH - 2, () => {
      showToast(`${rInfo.label}：${rInfo.formulaText}`);
    });
  }

  return { resPanelBottom: resPanelY + resPanelH };
}

function renderQiankunStashTab(ctx, canvas, save, ui, layout, helpers) {
  const { registerHit, showToast, openModal, readOnlyCombat, clockSec } = helpers;
  const { gridX, contentTopY, u } = layout;
  const gridW = 10 * u;
  const st = SaveContract.ensureQiankunStashState(save);
  const summary = SaveContract.getQiankunStashSummary(save);
  const activeTab = STASH_VAULT_TABS.some((t) => t.key === ui.stashTab) ? ui.stashTab : 'equipment';
  ui.stashTab = activeTab;

  // 1. 顶部四分仓石刻签：壹·神兵 / 贰·奇珍 / 叁·灵符 / 肆·残卷
  const tabH = 22;
  const tabGap = 3;
  const tabW = Math.floor((gridW - tabGap * 3) / 4);
  for (let i = 0; i < STASH_VAULT_TABS.length; i += 1) {
    const tb = STASH_VAULT_TABS[i];
    const tx = gridX + i * (tabW + tabGap);
    drawRaisedStoneButton(ctx, registerHit, `stash_tab_${tb.key}`, tx, contentTopY, tabW, tabH, tb.label, {
      active: activeTab === tb.key,
      fontSize: 10,
      serif: true,
      onTap: () => {
        ui.stashTab = tb.key;
        ui.slateSelectedItem = null;
      }
    });
  }

  // 组装当前分仓全量内容并支持 60 格分页（绝不隐藏超出 60 件的大箱藏品）
  let allVaultEntries = [];
  if (activeTab === 'equipment') {
    const trEq = st.treasures.filter((x) => x && x.stashKind !== 'charm');
    allVaultEntries = trEq.concat(st.equipment).map((it) => ({ kind: 'stash_equip', item: it }));
  } else if (activeTab === 'materials') {
    allVaultEntries = st.materials.map((m) => ({ kind: 'stash_material', data: m }));
  } else if (activeTab === 'treasures') {
    const trCh = st.treasures.filter((x) => x && x.stashKind === 'charm').concat(st.charms || []);
    allVaultEntries = trCh.map((c) => ({ kind: 'stash_charm', charm: c }));
  } else if (activeTab === 'scrolls') {
    const bps = Array.isArray(save.unlockedBlueprints) ? save.unlockedBlueprints : [];
    const bpDefs = (DataRegistry.getEquipmentSeed().blueprints) || [];
    for (let bi = 0; bi < bps.length; bi += 1) {
      const def = bpDefs.find((d) => d.blueprintId === bps[bi]);
      allVaultEntries.push({
        kind: 'scroll_view',
        data: { blueprintId: bps[bi], name: (def && def.name) || '百炼锻造图谱', rarity: 'unique', desc: '已收录铁匠铺传世锻造图谱' }
      });
    }
    const scMap = (save.bestiary && save.bestiary.scrolls) || {};
    const scKeys = Object.keys(scMap);
    for (let si = 0; si < scKeys.length; si += 1) {
      const q = Math.floor(Number(scMap[scKeys[si]]) || 0);
      if (q > 0) {
        allVaultEntries.push({
          kind: 'scroll_view',
          data: { id: `bestiary_scroll_${scKeys[si]}`, name: '山海兽谱残卷', qty: q, rarity: 'rare', kind: 'scroll', desc: '记载异兽要害破绽的朱砂残卷' }
        });
      }
    }
  }
  const stashPageCount = Math.max(1, Math.ceil(allVaultEntries.length / 60));
  if (!ui.stashPageByTab || typeof ui.stashPageByTab !== 'object') ui.stashPageByTab = {};
  const curStashPage = Math.max(0, Math.min(stashPageCount - 1, Math.floor(Number(ui.stashPageByTab[activeTab]) || 0)));
  ui.stashPageByTab[activeTab] = curStashPage;
  const vaultEntries = allVaultEntries.slice(curStashPage * 60, (curStashPage + 1) * 60);

  // 2. 中部 10列 × 6行（每页 60 格，支持多页翻阅全量 240 格）纯黑凹陷储物网格
  const stashGridY = contentTopY + tabH + 4;
  const stashGridH = 6 * u;
  drawBeveledBox(ctx, gridX - 2, stashGridY - 1, gridW + 4, stashGridH + 2, '#090A0D', '#040507', '#383B44', 1.2);

  for (let r = 0; r < 6; r += 1) {
    for (let c = 0; c < 10; c += 1) {
      const idx = r * 10 + c;
      const cx = gridX + c * u;
      const cy = stashGridY + r * u;
      ctx.strokeStyle = 'rgba(56, 60, 70, 0.58)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(cx + 0.5, cy + 0.5, u - 1, u - 1);

      const ent = vaultEntries[idx];
      if (!ent) continue;
      if (ent.kind === 'stash_equip') {
        drawItemSpriteInBox(ctx, canvas, ent.item, cx + 1, cy + 1, u - 2, u - 2, clockSec, {});
        registerHit(`stash_slot_${idx}`, cx, cy, u, u, () => {
          ui.slateSelectedItem = { kind: 'stash_equip', instanceId: ent.item.instanceId, anchorY: cy };
        });
      } else if (ent.kind === 'stash_material') {
        drawItemSpriteInBox(ctx, canvas, { id: ent.data.itemId, materialId: ent.data.itemId, name: ent.data.name, kind: 'material', rarity: ent.data.rarity }, cx + 1, cy + 1, u - 2, u - 2, clockSec, { qty: ent.data.qty });
        registerHit(`stash_slot_${idx}`, cx, cy, u, u, () => {
          ui.slateSelectedItem = { kind: 'stash_material', data: ent.data, anchorY: cy };
        });
      } else if (ent.kind === 'stash_charm') {
        drawItemSpriteInBox(ctx, canvas, Object.assign({ kind: 'charm', rarity: 'unique' }, ent.charm), cx + 1, cy + 1, u - 2, u - 2, clockSec, {});
        registerHit(`stash_slot_${idx}`, cx, cy, u, u, () => {
          ui.slateSelectedItem = { kind: 'stash_charm', charmId: ent.charm.charmId, anchorY: cy };
        });
      } else if (ent.kind === 'scroll_view') {
        drawItemSpriteInBox(ctx, canvas, ent.data, cx + 1, cy + 1, u - 2, u - 2, clockSec, { qty: ent.data.qty });
        registerHit(`stash_slot_${idx}`, cx, cy, u, u, () => {
          showToast(`${ent.data.name}：${ent.data.desc}`);
        });
      }
    }
  }

  // 3. 随身行囊快捷入箱带（10列 × 2行，超出 20 件支持翻页）
  const quickY = stashGridY + stashGridH + 5;
  const quickH = 2 * u;
  drawBeveledBox(ctx, gridX - 2, quickY - 1, gridW + 4, quickH + 2, '#0C0E13', '#040507', '#323640', 1);
  const fullBagList = save.bagEquipment || [];
  const quickPageCount = Math.max(1, Math.ceil(fullBagList.length / 20));
  const curQuickPage = Math.max(0, Math.min(quickPageCount - 1, Math.floor(Number(ui.stashBagQuickPage) || 0)));
  ui.stashBagQuickPage = curQuickPage;
  const bagList = fullBagList.slice(curQuickPage * 20, (curQuickPage + 1) * 20);
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 10; c += 1) {
      const idx = r * 10 + c;
      const cx = gridX + c * u;
      const cy = quickY + r * u;
      ctx.strokeStyle = 'rgba(48, 52, 62, 0.52)';
      ctx.strokeRect(cx + 0.5, cy + 0.5, u - 1, u - 1);
      const bItem = bagList[idx];
      if (bItem) {
        drawItemSpriteInBox(ctx, canvas, bItem, cx + 1, cy + 1, u - 2, u - 2, clockSec, {});
        registerHit(`stash_bag_slot_${idx}`, cx, cy, u, u, () => {
          if (readOnlyCombat) {
            showToast('猎场交战中，乾坤大箱仅支持只读浏览');
            return;
          }
          ui.slateSelectedItem = { kind: 'bag_equip', instanceId: bItem.instanceId, anchorY: cy };
        });
      }
    }
  }
  if (quickPageCount > 1) {
    drawRaisedStoneButton(ctx, registerHit, 'stash_quick_bag_page_btn', gridX + gridW - 54, quickY + 2, 52, 16, '行囊' + (curQuickPage + 1) + '/' + quickPageCount, {
      fontSize: 8,
      active: true,
      onTap: () => { ui.stashBagQuickPage = (curQuickPage + 1) % quickPageCount; }
    });
  }
  if (stashPageCount > 1) {
    drawRaisedStoneButton(ctx, registerHit, 'stash_vault_page_btn', gridX + gridW - 60, stashGridY + 2, 58, 17, '仓页' + (curStashPage + 1) + '/' + stashPageCount, {
      fontSize: 8,
      active: true,
      onTap: () => { ui.stashPageByTab[activeTab] = (curStashPage + 1) % stashPageCount; }
    });
  }

  // 4. 底部储箱猎金/精铁凹槽 + 左【理箱】 + 右【返物品栏】
  const botY = quickY + quickH + 5;
  const botH = 28;
  const sideW = 66;
  const vaultW = gridW - sideW * 2 - 10;
  drawRaisedStoneButton(ctx, registerHit, 'stash_sort_btn', gridX, botY, sideW, botH, '理箱归位', {
    disabled: readOnlyCombat,
    fontSize: 10,
    onTap: () => {
      const r = SaveContract.sortQiankunStash(save);
      showToast(r.message);
    }
  });
  drawRecessedSlotWell(ctx, gridX + sideW + 5, botY, vaultW, botH, '#090A0D');
  ctx.save();
  const ironQty = Math.floor(Number(save.materials && save.materials.refined_iron) || 0);
  ctx.fillStyle = readOnlyCombat ? '#FF8A7A' : '#F3CF7A';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const vaultLabel = readOnlyCombat
    ? ('战斗只读 · 藏' + summary.used + '/240')
    : ('储箱 ' + summary.used + '/240 · 大箱储金 ' + (st.storedGold || 0) + '（上限一千万）');
  ctx.fillText(vaultLabel, gridX + sideW + 5 + vaultW * 0.5, botY + botH * 0.5 + 0.5, vaultW - 8);
  ctx.restore();
  if (!readOnlyCombat) {
    registerHit('stash_gold_cycle_btn', gridX + sideW + 5, botY, vaultW, botH, () => {
      AudioManager.play('ui_click');
      if ((save.gold || 0) >= 10000 && (st.storedGold || 0) < SaveContract.MAX_STASH_GOLD) {
        const dOut = SaveContract.depositGoldToStash(save, Math.min(save.gold || 0, 50000));
        showToast(dOut.message);
      } else if ((st.storedGold || 0) > 0) {
        const wOut = SaveContract.withdrawGoldFromStash(save, Math.min(st.storedGold || 0, 50000));
        showToast(wOut.message);
      } else {
        showToast('轻触大箱金库可快捷存取铜钱（储金上限一千万文）');
      }
    });
  }

  drawRaisedStoneButton(ctx, registerHit, 'stash_back_bag_btn', gridX + gridW - sideW, botY, sideW, botH, '返物品栏', {
    fontSize: 10,
    onTap: () => {
      openModal('bag');
    }
  });
}

function computeSlateLayout(metrics) {
  const w = Number(metrics.windowWidth) || 390;
  const h = Number(metrics.windowHeight) || 844;
  const menuBottom = (metrics.menuRect && Number(metrics.menuRect.bottom)) || 83;
  const safeBottom = Math.max(8, Number(metrics.safeBottom) || 0);
  const panelY = Math.max(94, menuBottom + 11);

  const availH = h - panelY - safeBottom - 4;
  // 375x667 下 u = 31px，390x844 下 u = 33px
  const uByW = Math.floor((w - 58) / 10);
  const uByH = Math.floor((availH - 110) / 10);
  const u = Math.max(28, Math.min(35, Math.min(uByW, uByH)));

  const gridW = 10 * u;
  const padX = 12;
  const panelW = gridW + padX * 2;
  const panelX = Math.max(6, Math.round((w - panelW) * 0.5) - 3);
  const gridX = panelX + padX;
  const contentTopY = panelY + 60;
  const panelH = 60 + 10 * u + 8 + 38 + 6;

  return {
    windowWidth: w,
    windowHeight: h,
    u,
    panelX,
    panelY,
    panelW,
    panelH,
    panelBottom: panelY + panelH,
    gridX,
    gridW,
    contentTopY,
    fitsSingleScreen: (panelY >= 94) && (panelY + panelH <= h)
  };
}

function renderShanhaiSlate(env, activeModal) {
  const {
    ctx,
    canvas,
    metrics,
    save,
    ui,
    huntController,
    isMvpFeatureOn,
    registerHit,
    showToast,
    openModal,
    closeModal
  } = env;

  SaveContract.migrateEquipped5To10(save);
  LootLockerCeremony.preloadLootSprites(canvas);
  ui.modalMaxScroll = 0;
  ui.modalScrollY = 0;

  if (ui._lastSlateModal !== activeModal) {
    ui._lastSlateModal = activeModal;
    ui.slateSelectedItem = null;
  }

  const effStats = SaveContract.computeEffectiveStats(save);
  const layout = computeSlateLayout(metrics);
  const clockSec = Date.now() * 0.001;
  const readOnlyCombat = Boolean(ui.viewMode === 'hunt' || (huntController && typeof huntController.isActive === 'function' && huntController.isActive()));

  const titleMap = {
    bag: '物品栏',
    potential: '人物状态',
    qiankunStash: '乾坤大箱'
  };
  const helpers = {
    registerHit,
    showToast,
    openModal,
    closeModal,
    isMvpFeatureOn,
    readOnlyCombat,
    clockSec
  };

  drawStoneSlabOuterFrame(ctx, layout.windowWidth, layout.windowHeight, layout, titleMap[activeModal] || '物品栏', activeModal, effStats.unspentPoints || 0, helpers);

  let subDebug = {};
  if (activeModal === 'bag') {
    subDebug = renderInventoryTab(ctx, canvas, save, effStats, ui, layout, helpers);
  } else if (activeModal === 'potential') {
    subDebug = renderCharacterStatusTab(ctx, save, effStats, ui, layout, helpers);
  } else if (activeModal === 'qiankunStash') {
    renderQiankunStashTab(ctx, canvas, save, ui, layout, helpers);
  }

  renderItemTooltipCard(ctx, canvas, save, ui, layout, helpers);

  ui.shanhaiSlateDebug = Object.assign({
    modalType: activeModal,
    u: layout.u,
    panelX: layout.panelX,
    panelY: layout.panelY,
    panelW: layout.panelW,
    panelH: layout.panelH,
    panelBottom: layout.panelBottom,
    fitsSingleScreen: layout.fitsSingleScreen
  }, subDebug);

  return layout.panelBottom;
}

module.exports = {
  TEN_SLOT_GEOMETRY,
  STASH_VAULT_TABS,
  computeSlateLayout,
  renderShanhaiSlate
};
