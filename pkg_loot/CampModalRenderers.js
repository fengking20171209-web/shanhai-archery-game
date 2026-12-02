'use strict';

/**
 * pkg_loot/CampModalRenderers.js
 * 《山海猎魂录》非首屏营地建筑弹窗、乾坤大箱与战败激励结算渲染层（异步下沉至 pkg_loot 分包，零主包占用）
 * 严格保持对外接口、热区 ID、存档交互与 667px 矮屏兼容 100% 一致，并内置铁匠铺 `?` 品质掉率公示表与苏九黎百晓囊入口。
 */

const ReleaseConfig = require('../core/ReleaseConfig');
const SaveContract = require('../core/SaveContract');
const AudioManager = require('../core/AudioManager');
const AdGuard = require('../core/AdGuard');
const AdManager = require('../core/AdManager');
const AssetManifest = require('../core/AssetManifest');
const AssetLoader = require('../core/AssetLoader');
const StoryEngine = require('../core/StoryEngine');
const CampMinigames = require('../core/CampMinigames');
const LootEngine = require('../core/LootEngine');
const HuntController = require('../core/HuntController');
const TowerController = require('../core/TowerController');
const CharacterProgression = require('../core/CharacterProgression');
const QuestEngine = require('../core/QuestEngine');
const CampProfessions = require('../core/CampProfessions');
const OnlineSeedSync = require('../core/OnlineSeedSync');
const MartialArts = require('../core/MartialArts');
const AutoEquipSystem = require('../core/AutoEquipSystem');
const ShanhaiGuideSystem = require('./ShanhaiGuideSystem');
const ShanhaiSlateSystem = require('./ShanhaiSlateSystem');
const PureBlacksmithV2 = require('./PureBlacksmithV2');
const KunlunCubeSystem = require('./KunlunCubeSystem');
const GhostMerchantSystem = require('./GhostMerchantSystem');
const CampaignFourActsV2 = require('./CampaignFourActsV2');
const TowerLeaderboardV2 = require('./TowerLeaderboardV2');
const KuiOxValleySystem = require('./KuiOxValleySystem');

const DIFFICULTY_OPTIONS = [
  { key: 'normal', label: '凡境', desc: '一至二十七级 · 初涉山海' },
  { key: 'nightmare', label: '劫境', desc: '二十八至四十六级 · 天劫涤荡' },
  { key: 'hell', label: '绝境', desc: '四十七至六十级 · 大荒绝境' }
];

const SLOT_LABELS = {
  mainHand: '正手弓弩',
  offHand: '副手箭袋',
  head: '头部冠胄',
  amulet: '颈部玉佩',
  chest: '胸部身甲',
  gloves: '手部护腕',
  belt: '腰部束带',
  ringLeft: '左扳指',
  ringRight: '右灵戒',
  boots: '脚部战靴',
  armor: '胸部身甲',
  helm: '头部冠胄',
  ring: '扳指玉佩'
};

const RARITY_COLORS = {
  white: '#E6E2D8',
  common: '#E6E2D8',
  magic: '#59B2FF',
  rare: '#FFD84D',
  set: '#38E065',
  unique: '#D49B38',
  legendary: '#D49B38'
};

const RARITY_LABELS = {
  white: '凡品',
  common: '凡品',
  magic: '魔法蓝装',
  rare: '亮金黄装',
  set: '翠绿套装',
  unique: '暗金传奇',
  legendary: '暗金传奇'
};

const SHOP_TABS = [
  { key: 'meat', label: '解兽卖肉' },
  { key: 'cooking', label: '御膳灶台' },
  { key: 'herb', label: '白鹤药篓' },
  { key: 'supplies', label: '杂货军械' },
  { key: 'cellar', label: '御膳冰窖' }
];

const FORGE_AFFIX_KEYS = ['armorPen', 'steady', 'mf'];

function renderForgeDropRateDisclosure(ctx, rect, y, fillRoundRect) {
  const boxH = 74;
  fillRoundRect(ctx, rect.x, y, rect.w, boxH, 9, 'rgba(18, 24, 34, 0.96)', '#ffd86b', 1.3);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffe28a';
  ctx.font = 'bold 11px serif';
  ctx.fillText('百炼锻造与秘匣品质掉率公示（透明公开 · 寻宝率正收益）', rect.x + 10, y + 8, rect.w - 20);
  ctx.fillStyle = '#d8e4f0';
  ctx.font = '10px sans-serif';
  ctx.fillText('基础成色基准：凡品 58%  ·  灵品 27%  ·  珍品 12%  ·  古宝传奇 3%', rect.x + 10, y + 28, rect.w - 20);
  ctx.fillStyle = '#92f2c4';
  ctx.fillText('百炼火候加成：三锤赤金【巧夺天工】高阶词缀率翻倍；镇关首领首通必得金标重宝！', rect.x + 10, y + 48, rect.w - 20);
  ctx.restore();
  return y + boxH + 8;
}

function createCampModalRenderers(env) {
  const {
    canvas,
    allData,
    ui,
    portraitSystem,
    huntController,
    clamp,
    drawRoundedRectPath,
    fillRoundRect,
    drawLegendaryGlowCard,
    wrapChineseLines,
    drawPortraitCircle,
    drawCanvasChestIcon,
    drawCanvasLockBadge,
    hasDefeatedBoss,
    isMvpFeatureOn,
    registerHit,
    drawButton,
    getActiveHeroCfg,
    getDifficultyLabel,
    showToast,
    openModal,
    closeModal,
    syncGameClubVisibility,
    startTowerHunt,
    startDailyAffixChallenge,
    openSuGuideForTarget
  } = env;

  let ctx = env.getCtx();
  let metrics = env.getMetrics();
  let save = env.getSave();

  function syncLiveRefs() {
    ctx = env.getCtx();
    metrics = env.getMetrics();
    save = env.getSave();
  }

  function renderDefeatSettlementOverlay() {
    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const safeTop = Math.max(24, Number(metrics.safeTop) || 48);
    const safeBottom = Math.max(34, Number(metrics.safeBottom) || 0);
    const s = ui.settlement || {};
    const ds = s.defeatSummary || {
      reason: s.defeatReason || 'hp_zero',
      targetType: 'wave',
      targetName: '荒野首领',
      removedPct: 0,
      remainingPct: 100,
      killsCount: 0,
      weaknessTip: '短板提示：强敌压境难挡，建议返营赴药圃调息并前往铁匠铺淬炼神兵护甲再战！',
      guaranteedLoot: []
    };
    const campHp = SaveContract.getCampHealthSnapshot(save);

    // 暗黑红墨渐变幕布（压抑肃穆但充满反击斗志）
    ctx.save();
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, 'rgba(20, 8, 10, 0.96)');
    bgGrad.addColorStop(0.45, 'rgba(12, 10, 14, 0.97)');
    bgGrad.addColorStop(1, 'rgba(18, 9, 10, 0.98)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
    registerHit('defeat_settlement_guard', 0, 0, w, h, () => {});

    const cardX = 14;
    const cardW = w - 28;
    const cardY = Math.max(safeTop + 10, 56);
    const maxCardH = h - cardY - safeBottom - 12;
    const cardH = Math.min(maxCardH, 548);

    // 外框：暗红焦铜双描边
    fillRoundRect(ctx, cardX, cardY, cardW, cardH, 14, 'rgba(22, 15, 16, 0.96)', '#c95a46', 1.8);
    fillRoundRect(ctx, cardX + 5, cardY + 5, cardW - 10, cardH - 10, 10, null, 'rgba(232, 186, 114, 0.34)', 1);
    drawButton('defeat_ask_su_guide_btn', cardX + cardW - 96, cardY + 12, 84, 24, '问灵使破招', {
      bg: 'rgba(22, 74, 78, 0.96)',
      border: '#6cf0e2',
      textColor: '#e8fffb',
      fontSize: 10,
      radius: 12,
      onTap: () => {
        if (typeof openSuGuideForTarget === 'function') {
          openSuGuideForTarget(ds.bossId || s.bossId || '', ds.reason || s.defeatReason || '');
        }
      }
    });

    let y = cardY + 18;
    // 顶部徽记与主副标题（严格遵循微信提审合规暗黑国风文案）
    fillRoundRect(ctx, w * 0.5 - 58, y, 116, 20, 10, 'rgba(124, 28, 24, 0.92)', '#e6a86a', 1);
    ctx.fillStyle = '#ffe2b8';
    ctx.font = 'bold 10px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const reasonBadge = ds.reason === 'arrows_empty'
      ? '箭囊告罄 · 暂退重整'
      : (ds.reason === 'time_up' ? '暮色将至 · 鸣金收兵' : '力竭负伤 · 残血归营');
    ctx.fillText(reasonBadge, w * 0.5, y + 10.5);
    y += 30;

    ctx.fillStyle = '#ffcb9a';
    ctx.font = 'bold 21px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('气血枯竭 · 重创归营', w * 0.5, y);
    y += 30;

    ctx.fillStyle = '#d4c3b0';
    ctx.font = '11px sans-serif';
    const subLines = wrapChineseLines(ctx, '胜败乃猎魂常事，且返青松营地调息淬炼，卷土重来！', cardW - 32, 2);
    for (let i = 0; i < subLines.length; i += 1) {
      ctx.fillText(subLines[i], w * 0.5, y + i * 16);
    }
    y += subLines.length * 16 + 12;

    // 板块一：【差一点过关激励复盘】
    const revX = cardX + 14;
    const revW = cardW - 28;
    const revH = 148;
    fillRoundRect(ctx, revX, y, revW, revH, 10, 'rgba(32, 20, 20, 0.94)', 'rgba(232, 168, 92, 0.58)', 1.2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffd875';
    ctx.font = 'bold 13px serif';
    ctx.fillText('差一点过关 · 战局激励复盘', revX + 12, y + 10);

    const removedPct = Math.max(0, Math.min(100, Number(ds.removedPct) || 0));
    const leftPct = Math.max(0, 100 - removedPct);
    ctx.fillStyle = '#fff0d8';
    ctx.font = 'bold 12px sans-serif';
    const progressHeadline = ds.targetType === 'boss'
      ? `已削去【${ds.targetName}】 ${removedPct}% 气血`
      : `已推进【${ds.targetName}】波次 ${removedPct}%（斩兽 ${ds.killsCount || 0}）`;
    ctx.fillText(progressHeadline, revX + 12, y + 32, revW - 24);

    // 削血进度条
    const pBarX = revX + 12;
    const pBarY = y + 54;
    const pBarW = revW - 24;
    const pBarH = 14;
    fillRoundRect(ctx, pBarX, pBarY, pBarW, pBarH, 7, 'rgba(14, 12, 14, 0.94)', 'rgba(220, 118, 92, 0.6)', 1);
    if (removedPct > 0) {
      fillRoundRect(ctx, pBarX + 1, pBarY + 1, Math.max(8, (pBarW - 2) * (removedPct / 100)), pBarH - 2, 6, removedPct >= 65 ? '#e88b34' : '#c84836', null, 0);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff7e4';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(
      removedPct >= 65 ? `仅差 ${leftPct}% 即破此关！再淬炼一阶稳操胜券！` : `本局削减进度 ${removedPct}% · 距破关还差 ${leftPct}%`,
      pBarX + pBarW * 0.5,
      pBarY + pBarH * 0.5 + 0.4,
      pBarW - 10
    );

    // 致败短板提示
    fillRoundRect(ctx, revX + 10, y + 76, revW - 20, 62, 8, 'rgba(46, 26, 22, 0.90)', 'rgba(242, 186, 106, 0.45)', 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe0a8';
    ctx.font = '11px sans-serif';
    const tipLines = wrapChineseLines(ctx, ds.weaknessTip || '建议前往铁匠铺淬炼神兵护甲再战！', revW - 36, 3);
    for (let ti = 0; ti < tipLines.length; ti += 1) {
      ctx.fillText(tipLines[ti], revX + 18, y + 84 + ti * 16);
    }
    y += revH + 10;

    // 板块二：本局已打落基础保底奖励（碎铁/兽肉全数保留）
    const lootList = (Array.isArray(ds.guaranteedLoot) && ds.guaranteedLoot.length > 0)
      ? ds.guaranteedLoot
      : [
        { itemId: 'refined_iron', name: '基础碎铁', qty: 2, rarity: 'magic' },
        { itemId: 'meat_boar', name: '山猪肉', qty: 1, rarity: 'magic' }
      ];
    const lootBoxH = 88;
    fillRoundRect(ctx, revX, y, revW, lootBoxH, 10, 'rgba(22, 26, 32, 0.94)', 'rgba(130, 198, 174, 0.45)', 1.1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#92f2c4';
    ctx.font = 'bold 12px serif';
    ctx.fillText('本局保底猎获（已安全保留入囊）', revX + 12, y + 10);

    const chipGap = 8;
    const cols = Math.min(lootList.length, 3);
    const chipW = Math.floor((revW - 24 - chipGap * Math.max(0, cols - 1)) / Math.max(1, cols));
    for (let li = 0; li < Math.min(lootList.length, 3); li += 1) {
      const it = lootList[li];
      const cx = revX + 12 + li * (chipW + chipGap);
      const cy = y + 34;
      fillRoundRect(ctx, cx, cy, chipW, 42, 8, 'rgba(30, 38, 46, 0.94)', '#d4a65a', 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#fae4b4';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(it.name || '山海杂材', cx + chipW * 0.5, cy + 7, chipW - 8);
      ctx.fillStyle = '#92f2c4';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`×${it.qty || 1}`, cx + chipW * 0.5, cy + 24);
    }
    y += lootBoxH + 10;

    // 板块三：残血归营提示条
    const hpNoteH = 38;
    fillRoundRect(ctx, revX, y, revW, hpNoteH, 8, 'rgba(42, 18, 22, 0.92)', 'rgba(255, 114, 102, 0.55)', 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd2c8';
    ctx.font = '10px sans-serif';
    ctx.fillText(
      `归营重创态：当前气血 ${campHp.hp}/${campHp.maxHp}（25%起自然回升），可赴【药圃】找司巫免费施针瞬满`,
      w * 0.5,
      y + hpNoteH * 0.5 + 0.5,
      revW - 14
    );
    y += hpNoteH + 14;

    // 底部双操作按钮：主按钮【魂归青松营地】 + 快捷入口【前往铁匠铺淬炼】
    const btnH = 40;
    const btnGap = 10;
    const primaryW = Math.round((revW - btnGap) * 0.52);
    const smithW = revW - btnGap - primaryW;
    const btnY = Math.min(y, cardY + cardH - btnH - 14);

    drawButton('defeat_return_camp_btn', revX, btnY, primaryW, btnH, '魂归青松营地', {
      bg: 'rgba(154, 42, 30, 0.96)',
      border: '#ffd875',
      textColor: '#fff6de',
      fontSize: 13,
      radius: 9,
      onTap: () => {
        ui.settlement = null;
        ui.pendingFollowup = null;
        ui.modalType = '';
        ui.modalScrollY = 0;
        syncGameClubVisibility();
        showToast('已重创归营，可在营地调息或前往药圃请司巫施针！');
      }
    });

    drawButton('defeat_goto_smith_btn', revX + primaryW + btnGap, btnY, smithW, btnH, '前往铁匠铺淬炼', {
      bg: 'rgba(48, 42, 34, 0.96)',
      border: '#ffae42',
      textColor: '#ffe4a8',
      fontSize: 12,
      radius: 9,
      onTap: () => {
        ui.settlement = null;
        ui.pendingFollowup = null;
        openModal('smith');
        showToast('已直抵百炼铁匠铺，淬炼强弓护甲再雪前耻！');
      }
    });
    ctx.restore();
  }

  function drawQiankunStashModal(rect, startY) {
    let y = startY;
    const stash = SaveContract.ensureQiankunStashState(save);
    const summary = SaveContract.getQiankunStashSummary(save);
    const isTallModal = rect.h >= 560;

    // 1. 顶部三栏分类页签 + 一键自动理箱
    const sortW = 68;
    const tabAreaW = rect.w - sortW - 6;
    const tabGap = 4;
    const tabW = (tabAreaW - tabGap * 2) / 3;
    const tabs = [
      { key: 'equipment', label: `神兵甲胄(${summary.equipmentCount})` },
      { key: 'materials', label: `灵材山珍(${summary.materialsCount})` },
      { key: 'treasures', label: `传世秘宝(${summary.treasuresCount})` }
    ];
    for (let i = 0; i < tabs.length; i += 1) {
      const tb = tabs[i];
      const active = ui.stashTab === tb.key;
      drawButton(`stash_tab_${tb.key}`, rect.x + i * (tabW + tabGap), y, tabW, 28, tb.label, {
        bg: active ? 'rgba(146, 52, 28, 0.96)' : 'rgba(28, 34, 44, 0.92)',
        border: active ? '#ffd875' : 'rgba(180, 156, 112, 0.45)',
        textColor: active ? '#fff6dc' : '#c8c0b0',
        fontSize: 10,
        radius: 7,
        clipRect: rect,
        onTap: () => {
          ui.stashTab = tb.key;
          ui.stashPage = 0;
          if (ui.stashSelected && ui.stashSelected.source === 'stash') {
            ui.stashSelected = null;
          }
        }
      });
    }
    drawButton('stash_sort_btn', rect.x + rect.w - sortW, y, sortW, 28, '自动理箱', {
      bg: 'rgba(164, 108, 26, 0.96)',
      border: '#fff0b2',
      textColor: '#261404',
      fontSize: 11,
      radius: 7,
      clipRect: rect,
      onTap: () => {
        const res = SaveContract.sortQiankunStash(save);
        AudioManager.play('hit_crit');
        showToast(res.message);
      }
    });
    y += 33;

    // 2. 总容量进度条与翻页控制
    const stashList = ui.stashTab === 'materials'
      ? stash.materials
      : (ui.stashTab === 'treasures' ? stash.treasures : stash.equipment);
    const cols = 4;
    const stashRows = isTallModal ? 4 : 3;
    const stashPageSize = cols * stashRows;
    const stashTotalPages = Math.max(1, Math.ceil(Math.max(1, stashList.length) / stashPageSize));
    ui.stashPage = clamp(ui.stashPage, 0, stashTotalPages - 1);

    ctx.save();
    ctx.fillStyle = '#e8d8b8';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`乾坤宝匣总藏品：${summary.used} / ${summary.capacity} 格`, rect.x + 2, y + 9);
    ctx.restore();

    if (stashTotalPages > 1) {
      drawButton('stash_page_prev', rect.x + rect.w - 86, y, 24, 18, '◀', {
        disabled: ui.stashPage <= 0,
        bg: 'rgba(32, 38, 48, 0.9)',
        border: '#c8b080',
        fontSize: 9,
        radius: 5,
        clipRect: rect,
        onTap: () => { ui.stashPage = Math.max(0, ui.stashPage - 1); }
      });
      ctx.save();
      ctx.fillStyle = '#d6c8a8';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ui.stashPage + 1}/${stashTotalPages}`, rect.x + rect.w - 44, y + 9);
      ctx.restore();
      drawButton('stash_page_next', rect.x + rect.w - 24, y, 24, 18, '▶', {
        disabled: ui.stashPage >= stashTotalPages - 1,
        bg: 'rgba(32, 38, 48, 0.9)',
        border: '#c8b080',
        fontSize: 9,
        radius: 5,
        clipRect: rect,
        onTap: () => { ui.stashPage = Math.min(stashTotalPages - 1, ui.stashPage + 1); }
      });
    }
    y += 22;

    // 3. 上半区：【乾坤大箱网格】
    const cellGap = 4;
    const cellW = (rect.w - cellGap * (cols - 1)) / cols;
    const cellH = isTallModal ? 46 : 42;
    const pageSlice = stashList.slice(ui.stashPage * stashPageSize, (ui.stashPage + 1) * stashPageSize);

    for (let idx = 0; idx < stashPageSize; idx += 1) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = rect.x + col * (cellW + cellGap);
      const cy = y + row * (cellH + cellGap);
      const it = pageSlice[idx] || null;
      if (!it) {
        fillRoundRect(ctx, cx, cy, cellW, cellH, 6, 'rgba(14, 18, 25, 0.72)', 'rgba(98, 108, 122, 0.24)', 1);
        continue;
      }
      const kind = ui.stashTab === 'materials'
        ? 'material'
        : (it.stashKind === 'charm' ? 'charm' : 'equipment');
      const itemKey = kind === 'material' ? it.itemId : (kind === 'charm' ? it.charmId : it.instanceId);
      const isSelected = Boolean(
        ui.stashSelected &&
        ui.stashSelected.source === 'stash' &&
        ui.stashSelected.kind === kind &&
        ui.stashSelected.id === itemKey
      );
      const rarityColor = RARITY_COLORS[it.rarity] || '#E6E2D8';
      const isLeg = LootEngine.isLegendaryRarity(it.rarity);
      fillRoundRect(
        ctx,
        cx,
        cy,
        cellW,
        cellH,
        6,
        isSelected ? 'rgba(62, 42, 22, 0.96)' : (isLeg ? 'rgba(38, 26, 14, 0.94)' : 'rgba(24, 30, 40, 0.92)'),
        isSelected ? '#fff2a6' : rarityColor,
        isSelected ? 2 : (isLeg || it.rarity === 'rare' ? 1.4 : 1)
      );

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rarityColor;
      ctx.font = 'bold 10px sans-serif';
      const shortName = String(it.name || '藏品').slice(0, 5);
      ctx.fillText(shortName, cx + cellW * 0.5, cy + 7, cellW - 8);
      ctx.fillStyle = '#aeb9c4';
      ctx.font = '9px sans-serif';
      const subLine = kind === 'material'
        ? `数量×${it.qty || 1}`
        : (kind === 'charm' ? `寻宝+${it.mf || 0}%` : `${RARITY_LABELS[it.rarity] || '凡品'}`);
      ctx.fillText(subLine, cx + cellW * 0.5, cy + 23, cellW - 6);
      ctx.restore();

      if (it.locked === true) {
        drawCanvasLockBadge(ctx, cx + cellW - 15, cy + 2, 13);
      }

      registerHit(`stash_slot_${idx}`, cx, cy, cellW, cellH, () => {
        ui.stashSelected = { source: 'stash', tab: ui.stashTab, kind, id: itemKey };
      }, rect);
    }
    y += stashRows * (cellH + cellGap) + 4;

    // 4. 中间区：当前选中藏品详情与同屏极速操作栏（存入大箱 / 取出 / 直接披挂 / 加锁）
    let resolvedItem = null;
    if (ui.stashSelected) {
      const sel = ui.stashSelected;
      if (sel.source === 'stash') {
        if (sel.kind === 'material') {
          resolvedItem = stash.materials.find((m) => m.itemId === sel.id) || null;
        } else if (sel.kind === 'charm') {
          resolvedItem = stash.treasures.find((c) => c.stashKind === 'charm' && c.charmId === sel.id) || null;
        } else {
          resolvedItem = stash.equipment.find((e) => e.instanceId === sel.id)
            || stash.treasures.find((e) => e.stashKind !== 'charm' && e.instanceId === sel.id)
            || null;
        }
      } else if (sel.source === 'bag') {
        if (sel.kind === 'equipment') {
          resolvedItem = (save.bagEquipment || []).find((e) => e.instanceId === sel.id) || null;
        } else if (sel.kind === 'charm') {
          const cs = (save.charms && save.charms.stash) || [];
          resolvedItem = cs.find((c) => c.charmId === sel.id) || null;
        } else if (sel.kind === 'material') {
          const mq = Math.floor(Number(save.materials && save.materials[sel.id]) || 0);
          if (mq > 0) {
            const meta = SaveContract.getMaterialMeta(sel.id);
            resolvedItem = { itemId: sel.id, name: meta.name, rarity: meta.rarity, qty: mq, desc: meta.desc };
          }
        }
      }
      if (!resolvedItem) {
        ui.stashSelected = null;
      }
    }

    const detailH = 68;
    // 选中物品时详情面板描边与左侧色条跟随五色稀有度，未选中保持青铜默认色
    const detailRarityColor = (ui.stashSelected && resolvedItem && RARITY_COLORS[resolvedItem.rarity]) || '';
    fillRoundRect(ctx, rect.x, y, rect.w, detailH, 9, 'rgba(26, 22, 18, 0.96)', detailRarityColor || 'rgba(232, 194, 120, 0.62)', detailRarityColor ? 1.5 : 1.2);
    if (detailRarityColor) {
      ctx.save();
      ctx.fillStyle = detailRarityColor;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(rect.x + 3, y + 8, 3, detailH - 16);
      ctx.restore();
    }
    if (!ui.stashSelected || !resolvedItem) {
      ctx.save();
      ctx.fillStyle = '#c4baa6';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('轻点上方大箱或下方行囊格位，一键存取、披挂或加锁保护', rect.x + rect.w * 0.5, y + detailH * 0.5, rect.w - 16);
      ctx.restore();
    } else {
      const sel = ui.stashSelected;
      const rColor = RARITY_COLORS[resolvedItem.rarity] || '#E6E2D8';
      const rTag = RARITY_LABELS[resolvedItem.rarity] || '凡品';
      const locTag = sel.source === 'stash' ? '大箱' : '行囊';
      const lockTag = resolvedItem.locked === true ? ' · 已加锁' : '';

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rColor;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`[${locTag}·${rTag}] ${resolvedItem.name}${lockTag}`, rect.x + 10, y + 7, rect.w - 20);
      ctx.fillStyle = '#b4c0cc';
      ctx.font = '10px sans-serif';
      const descLine = sel.kind === 'material'
        ? `当前持有 ×${resolvedItem.qty || 1} · ${resolvedItem.desc || '山海灵材'}`
        : (sel.kind === 'charm'
          ? `护身灵符 · 寻宝率+${resolvedItem.mf || 0}%`
          : HuntController.formatStatsLine(resolvedItem.stats));
      ctx.fillText(descLine, rect.x + 10, y + 24, rect.w - 20);
      ctx.restore();

      const actBtnY = y + 39;
      const actBtnH = 24;
      const btnDefs = [];
      if (sel.source === 'stash') {
        btnDefs.push({
          id: 'stash_act_withdraw',
          label: '取出',
          bg: 'rgba(46, 74, 98, 0.96)',
          border: '#7cc4fa',
          onTap: () => {
            let res;
            if (sel.kind === 'material') {
              res = SaveContract.withdrawMaterialFromStash(save, sel.id);
            } else if (sel.kind === 'charm') {
              res = SaveContract.withdrawCharmFromStash(save, sel.id);
            } else {
              res = SaveContract.withdrawEquipmentFromStash(save, sel.id);
            }
            if (res.ok) {
              AudioManager.play('hit_meat');
              ui.stashSelected = null;
            }
            showToast(res.message);
          }
        });
        if (sel.kind === 'equipment' || sel.kind === 'charm') {
          btnDefs.push({
            id: 'stash_act_equip',
            label: sel.kind === 'charm' ? '直接装入' : '直接披挂',
            bg: 'rgba(38, 92, 66, 0.96)',
            border: '#7bdcb5',
            onTap: () => {
              const res = sel.kind === 'charm'
                ? SaveContract.equipCharmFromQiankunStash(save, sel.id)
                : SaveContract.equipFromQiankunStash(save, sel.id, false);
              if (res.ok) {
                AudioManager.play('hit_crit');
                ui.stashSelected = null;
              }
              showToast(res.message || res.reason || '披挂操作完成');
            }
          });
          btnDefs.push({
            id: 'stash_act_lock',
            label: resolvedItem.locked ? '解锁' : '加锁',
            bg: resolvedItem.locked ? 'rgba(136, 98, 22, 0.96)' : 'rgba(58, 52, 42, 0.95)',
            border: '#ffd84d',
            onTap: () => {
              const res = SaveContract.toggleItemLock(save, sel.id);
              if (res.ok) AudioManager.play('hit_meat');
              showToast(res.message);
            }
          });
        }
      } else {
        btnDefs.push({
          id: 'stash_act_deposit',
          label: '存入大箱',
          bg: 'rgba(154, 62, 26, 0.96)',
          border: '#ffd875',
          onTap: () => {
            let res;
            if (sel.kind === 'material') {
              res = SaveContract.depositMaterialToStash(save, sel.id);
              if (res.ok) ui.stashTab = 'materials';
            } else if (sel.kind === 'charm') {
              res = SaveContract.depositCharmToStash(save, sel.id);
              if (res.ok) ui.stashTab = 'treasures';
            } else {
              res = SaveContract.depositEquipmentToStash(save, sel.id);
              if (res.ok && res.tab) ui.stashTab = res.tab;
            }
            if (res.ok) {
              AudioManager.play('hit_meat');
              ui.stashSelected = null;
            }
            showToast(res.message);
          }
        });
        if (sel.kind === 'equipment' || sel.kind === 'charm') {
          btnDefs.push({
            id: 'stash_act_equip',
            label: sel.kind === 'charm' ? '直接装入' : '直接披挂',
            bg: 'rgba(38, 92, 66, 0.96)',
            border: '#7bdcb5',
            onTap: () => {
              const res = sel.kind === 'charm'
                ? SaveContract.equipCharmFromStash(save, sel.id)
                : SaveContract.equipFromBag(save, sel.id, false);
              if (res.ok) {
                AudioManager.play('hit_crit');
                ui.stashSelected = null;
              }
              showToast(res.ok ? `已披挂【${(res.item && res.item.name) || resolvedItem.name}】` : (res.reason || res.message));
            }
          });
        }
        if (sel.kind === 'equipment') {
          btnDefs.push({
            id: 'stash_act_lock',
            label: resolvedItem.locked ? '解锁' : '加锁',
            bg: resolvedItem.locked ? 'rgba(136, 98, 22, 0.96)' : 'rgba(58, 52, 42, 0.95)',
            border: '#ffd84d',
            onTap: () => {
              const res = SaveContract.toggleItemLock(save, sel.id);
              if (res.ok) AudioManager.play('hit_meat');
              showToast(res.message);
            }
          });
        }
      }

      const bGap = 6;
      const bTotalW = rect.w - 20;
      const bW = Math.min(104, (bTotalW - bGap * (btnDefs.length - 1)) / Math.max(1, btnDefs.length));
      for (let bi = 0; bi < btnDefs.length; bi += 1) {
        const bd = btnDefs[bi];
        drawButton(bd.id, rect.x + 10 + bi * (bW + bGap), actBtnY, bW, actBtnH, bd.label, {
          bg: bd.bg,
          border: bd.border,
          fontSize: 11,
          radius: 6,
          clipRect: rect,
          onTap: bd.onTap
        });
      }
    }
    y += detailH + 8;

    // 5. 下半区同屏展示：【随身行囊】（器械 + 灵符 + 灵材统一网格，点选即存入大箱）
    const bagItems = [];
    const bagEq = save.bagEquipment || [];
    for (let i = 0; i < bagEq.length; i += 1) {
      const e = bagEq[i];
      bagItems.push({ kind: 'equipment', id: e.instanceId, name: e.name, rarity: e.rarity, locked: Boolean(e.locked), sub: RARITY_LABELS[e.rarity] || '凡品' });
    }
    const bagCharms = (save.charms && save.charms.stash) || [];
    for (let i = 0; i < bagCharms.length; i += 1) {
      const c = bagCharms[i];
      bagItems.push({ kind: 'charm', id: c.charmId, name: c.name, rarity: c.rarity || 'magic', locked: Boolean(c.locked), sub: `灵符+${c.mf || 0}%` });
    }
    const matKeys = Object.keys(save.materials || {});
    for (let i = 0; i < matKeys.length; i += 1) {
      const mk = matKeys[i];
      const mq = Math.floor(Number(save.materials[mk]) || 0);
      if (mq <= 0) continue;
      const meta = SaveContract.getMaterialMeta(mk);
      bagItems.push({ kind: 'material', id: mk, name: meta.name, rarity: meta.rarity, locked: false, sub: `数量×${mq}` });
    }

    const bagRows = isTallModal ? 3 : 3;
    const bagPageSize = cols * bagRows;
    const bagTotalPages = Math.max(1, Math.ceil(Math.max(1, bagItems.length) / bagPageSize));
    ui.stashBagPage = clamp(ui.stashBagPage, 0, bagTotalPages - 1);

    ctx.save();
    ctx.fillStyle = '#f6dca0';
    ctx.font = 'bold 11px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`随身行囊（共 ${bagItems.length} 项 · 点击选定存取）`, rect.x + 2, y + 9);
    ctx.restore();

    if (bagTotalPages > 1) {
      drawButton('stash_bag_prev', rect.x + rect.w - 86, y, 24, 18, '◀', {
        disabled: ui.stashBagPage <= 0,
        bg: 'rgba(32, 38, 48, 0.9)',
        border: '#c8b080',
        fontSize: 9,
        radius: 5,
        clipRect: rect,
        onTap: () => { ui.stashBagPage = Math.max(0, ui.stashBagPage - 1); }
      });
      ctx.save();
      ctx.fillStyle = '#d6c8a8';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ui.stashBagPage + 1}/${bagTotalPages}`, rect.x + rect.w - 44, y + 9);
      ctx.restore();
      drawButton('stash_bag_next', rect.x + rect.w - 24, y, 24, 18, '▶', {
        disabled: ui.stashBagPage >= bagTotalPages - 1,
        bg: 'rgba(32, 38, 48, 0.9)',
        border: '#c8b080',
        fontSize: 9,
        radius: 5,
        clipRect: rect,
        onTap: () => { ui.stashBagPage = Math.min(bagTotalPages - 1, ui.stashBagPage + 1); }
      });
    }
    y += 22;

    const bagSlice = bagItems.slice(ui.stashBagPage * bagPageSize, (ui.stashBagPage + 1) * bagPageSize);
    for (let idx = 0; idx < bagPageSize; idx += 1) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = rect.x + col * (cellW + cellGap);
      const cy = y + row * (cellH + cellGap);
      const bi = bagSlice[idx] || null;
      if (!bi) {
        fillRoundRect(ctx, cx, cy, cellW, cellH, 6, 'rgba(14, 18, 25, 0.56)', 'rgba(98, 108, 122, 0.2)', 1);
        continue;
      }
      const isSel = Boolean(
        ui.stashSelected &&
        ui.stashSelected.source === 'bag' &&
        ui.stashSelected.kind === bi.kind &&
        ui.stashSelected.id === bi.id
      );
      const rCol = RARITY_COLORS[bi.rarity] || '#E6E2D8';
      fillRoundRect(
        ctx,
        cx,
        cy,
        cellW,
        cellH,
        6,
        isSel ? 'rgba(62, 42, 22, 0.96)' : 'rgba(22, 28, 38, 0.92)',
        isSel ? '#fff2a6' : rCol,
        isSel ? 2 : 1.1
      );
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rCol;
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(String(bi.name || '行囊物').slice(0, 5), cx + cellW * 0.5, cy + 7, cellW - 8);
      ctx.fillStyle = '#aeb9c4';
      ctx.font = '9px sans-serif';
      ctx.fillText(bi.sub, cx + cellW * 0.5, cy + 23, cellW - 6);
      ctx.restore();

      if (bi.locked) {
        drawCanvasLockBadge(ctx, cx + cellW - 15, cy + 2, 13);
      }

      registerHit(`stash_bag_slot_${idx}`, cx, cy, cellW, cellH, () => {
        ui.stashSelected = { source: 'bag', kind: bi.kind, id: bi.id };
      }, rect);
    }

    y += bagRows * (cellH + cellGap) + 6;
    return y;
  }

  function drawPotentialModal(rect, startY) {
    let y = startY;
    const prog = CharacterProgression.ensureProgressionState(save);
    const effStats = SaveContract.computeEffectiveStats(save);
    const expReq = CharacterProgression.getExpRequiredForLevel(prog.level);

    // 顶部切页栏：【四维潜能】 / 【武艺心法】（预留后续心法系统入口）
    const pTabW = (rect.w - 8) * 0.5;
    drawButton('potential_tab_attrs', rect.x, y, pTabW, 28, '四维潜能', {
      bg: ui.potentialTab === 'attrs' ? 'rgba(146, 52, 28, 0.96)' : 'rgba(26, 32, 42, 0.92)',
      border: ui.potentialTab === 'attrs' ? '#ffd875' : 'rgba(160, 150, 128, 0.45)',
      fontSize: 12,
      radius: 7,
      clipRect: rect,
      onTap: () => { ui.potentialTab = 'attrs'; }
    });
    drawButton('potential_tab_martial', rect.x + pTabW + 8, y, pTabW, 28, '武艺心法', {
      bg: ui.potentialTab === 'martial' ? 'rgba(64, 42, 92, 0.96)' : 'rgba(26, 32, 42, 0.92)',
      border: ui.potentialTab === 'martial' ? '#d6a2e8' : 'rgba(160, 150, 128, 0.45)',
      fontSize: 12,
      radius: 7,
      clipRect: rect,
      onTap: () => { ui.potentialTab = 'martial'; }
    });
    y += 36;

    if (ui.potentialTab === 'martial') {
      const mState = MartialArts.ensureMartialState(save);
      const totalPts = MartialArts.computeTotalMartialPoints(save);
      const spentPts = MartialArts.getSpentMartialPoints(save);
      const availPts = MartialArts.getAvailableMartialPoints(save);
      const gearSkillBonus = Number(effStats.allMartialLevel) || 0;

      // 顶部心法点数与洗髓重修栏
      fillRoundRect(ctx, rect.x, y, rect.w, 68, 10, 'rgba(30, 24, 38, 0.95)', '#d6a2e8', 1.2);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f2d6ff';
      ctx.font = 'bold 13px serif';
      ctx.fillText(`武艺心法 · 可用点 ${availPts}（已悟 ${spentPts}/${totalPts}）`, rect.x + 10, y + 9, rect.w - 92);
      ctx.fillStyle = '#c8bed8';
      ctx.font = '10px sans-serif';
      const bonusStr = gearSkillBonus > 0 ? ` · 披挂全武艺+${gearSkillBonus}` : '';
      ctx.fillText(`每升一级得一点 · 首通三境首领共奖三点${bonusStr}`, rect.x + 10, y + 30, rect.w - 92);
      const s0Meta = MartialArts.getSkillMeta(mState.activeSlots[0]);
      const s1Meta = MartialArts.getSkillMeta(mState.activeSlots[1]);
      const uMeta = MartialArts.getSkillMeta(mState.ultSlot);
      ctx.fillStyle = '#ffd875';
      ctx.fillText(
        `槽位：[${s0Meta ? s0Meta.shortName : '空'}] [${s1Meta ? s1Meta.shortName : '空'}] · 大招：[${uMeta ? uMeta.shortName : '空'}]`,
        rect.x + 10,
        y + 47,
        rect.w - 20
      );
      ctx.restore();

      const respecText = (prog.level || 1) < 30 ? '免费洗髓' : `洗髓${MartialArts.RESPEC_GOLD_COST}文`;
      drawButton('martial_respec_btn', rect.x + rect.w - 82, y + 8, 74, 28, respecText, {
        disabled: spentPts <= 0,
        bg: 'rgba(132, 46, 38, 0.94)',
        border: '#ffd479',
        fontSize: 10,
        radius: 6,
        clipRect: rect,
        onTap: () => {
          const res = MartialArts.respecMartialSkills(save);
          if (res.ok) {
            SaveContract.persistSave(save);
            AudioManager.play('sky_beam');
          }
          showToast(res.message);
        }
      });
      y += 72;

      const presetsList = MartialArts.MARTIAL_BUILD_PRESETS || [];
      if (presetsList.length > 0) {
        const pGap = 6;
        const pW = Math.floor((rect.w - pGap * (presetsList.length - 1)) / presetsList.length);
        for (let pi = 0; pi < presetsList.length; pi += 1) {
          const pr = presetsList[pi];
          const isCurP = (mState.selectedPreset || 'volley') === pr.id;
          drawButton(`martial_preset_modal_${pr.id}`, rect.x + pi * (pW + pGap), y, pW, 24, pr.shortName, {
            bg: isCurP ? 'rgba(146, 98, 22, 0.96)' : 'rgba(28, 34, 46, 0.92)',
            border: isCurP ? '#ffd84d' : 'rgba(218, 184, 118, 0.45)',
            fontSize: 10,
            radius: 6,
            clipRect: rect,
            onTap: () => {
              const r = MartialArts.applyBuildPreset(save, pr.id, availPts > 0 && isCurP);
              SaveContract.persistSave(save);
              AudioManager.play('ui_click');
              showToast(r.message);
            }
          });
        }
        y += 30;
      }

      // 三系九招完整交互技能树
      for (let si = 0; si < MartialArts.MARTIAL_SCHOOLS.length; si += 1) {
        const sc = MartialArts.MARTIAL_SCHOOLS[si];
        ctx.save();
        ctx.fillStyle = sc.accent;
        ctx.font = 'bold 12px serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`【${sc.name}】· ${sc.desc}`, rect.x + 2, y, rect.w - 4);
        ctx.restore();
        y += 20;

        const schoolSkills = MartialArts.MARTIAL_SKILLS.filter((k) => k.school === sc.id);
        for (let ki = 0; ki < schoolSkills.length; ki += 1) {
          const sk = schoolSkills[ki];
          const curLv = mState.levels[sk.id] || 0;
          const effLv = curLv > 0 ? (curLv + gearSkillBonus) : 0;
          const levelMet = (prog.level || 1) >= sk.unlockLevel;
          const isEquipped = sk.kind === 'ultimate'
            ? mState.ultSlot === sk.id
            : (sk.kind === 'active_arrow' && mState.activeSlots.includes(sk.id));
          const cardH = 62;
          fillRoundRect(
            ctx,
            rect.x,
            y,
            rect.w,
            cardH,
            8,
            curLv > 0 ? 'rgba(28, 34, 46, 0.95)' : 'rgba(20, 24, 32, 0.88)',
            isEquipped ? '#ffd84d' : (curLv > 0 ? sc.accent : 'rgba(128, 138, 152, 0.35)'),
            isEquipped ? 1.4 : 1
          );
          ctx.save();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillStyle = levelMet ? '#fff0cc' : '#8b95a2';
          ctx.font = 'bold 12px sans-serif';
          const lvTag = curLv > 0
            ? (gearSkillBonus > 0 ? `${curLv}+${gearSkillBonus}/${sk.maxLevel}重` : `${curLv}/${sk.maxLevel}重`)
            : `未悟(${sk.unlockLevel}级启)`;
          ctx.fillText(`${sk.name} · ${lvTag}`, rect.x + 10, y + 7, rect.w - 116);

          ctx.fillStyle = '#9ec4d8';
          ctx.font = '10px sans-serif';
          const kindTag = sk.kind === 'passive'
            ? '常驻被动'
            : (sk.kind === 'ultimate' ? `大招 耗内${sk.qiCost} 冷却${sk.cooldownSec}秒` : `箭技 耗内${sk.qiCost}`);
          ctx.fillText(kindTag, rect.x + 10, y + 25, rect.w - 116);

          ctx.fillStyle = '#b9c4d0';
          ctx.font = '10px sans-serif';
          ctx.fillText(sk.summary, rect.x + 10, y + 42, rect.w - 116);
          ctx.restore();

          // 参悟升级按钮
          drawButton(`martial_up_${sk.id}`, rect.x + rect.w - 54, y + 6, 48, 23, curLv >= sk.maxLevel ? '圆满' : '参悟', {
            disabled: !levelMet || curLv >= sk.maxLevel || availPts < 1,
            bg: 'rgba(38, 92, 66, 0.95)',
            border: '#7bdcb5',
            fontSize: 10,
            radius: 6,
            clipRect: rect,
            onTap: () => {
              const res = MartialArts.upgradeMartialSkill(save, sk.id);
              if (res.ok) {
                SaveContract.persistSave(save);
                AudioManager.play('hit_crit');
              }
              showToast(res.message);
            }
          });

          // 主动箭技 / 20级大招装配按钮
          if (sk.kind !== 'passive') {
            drawButton(`martial_eq_${sk.id}`, rect.x + rect.w - 104, y + 33, 98, 22, isEquipped ? '已装配' : '装配至槽', {
              disabled: curLv <= 0,
              bg: isEquipped ? 'rgba(146, 98, 22, 0.94)' : 'rgba(42, 54, 72, 0.92)',
              border: isEquipped ? '#ffd84d' : '#8ab4f8',
              fontSize: 9,
              radius: 6,
              clipRect: rect,
              onTap: () => {
                const slotIdx = mState.activeSlots[0] && mState.activeSlots[0] !== sk.id ? 1 : 0;
                const res = MartialArts.equipMartialSkill(save, sk.id, slotIdx);
                if (res.ok) {
                  SaveContract.persistSave(save);
                  AudioManager.play('hit_meat');
                }
                showToast(res.message);
              }
            });
          } else if (effLv > 0) {
            ctx.save();
            ctx.fillStyle = '#7bdcb5';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText('常驻生效', rect.x + rect.w - 10, y + 44);
            ctx.restore();
          }
          y += cardH + 6;
        }
        y += 4;
      }
      return y;
    }

    // 顶部修行等级、历练条与清爽双防御面板（护体减伤 / 玄元全抗，硬上限均为 60%）
    fillRoundRect(ctx, rect.x, y, rect.w, 86, 10, 'rgba(30, 26, 22, 0.94)', '#ffd479', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe599';
    ctx.font = 'bold 14px serif';
    const paragonStr = prog.paragonPoints > 0 ? ` · 巅峰+${prog.paragonPoints}%寻宝` : '';
    ctx.fillText(`当前修行：${prog.level}/30级（待分配潜能 ${prog.unspentPoints} 点）`, rect.x + 12, y + 10);
    ctx.fillStyle = '#c4cdd6';
    ctx.font = '11px sans-serif';
    ctx.fillText(`历练进度：${prog.exp}/${expReq}${paragonStr}`, rect.x + 12, y + 32);
    ctx.fillStyle = '#92f2c4';
    ctx.fillText(
      `伤害 ${effStats.atk} · 破甲 ${effStats.armorPen} · 护体减伤 ${effStats.physReductionPct || 0}% · 玄元全抗 ${effStats.elemResistPct || 0}%`,
      rect.x + 12,
      y + 50,
      rect.w - 24
    );
    ctx.fillStyle = '#a8d8f0';
    ctx.fillText(
      `气血 ${effStats.maxHp} · 内力 ${effStats.qiCap} · 连珠容 ${effStats.magMax || 6} · 寻宝 ${effStats.mf}%`,
      rect.x + 12,
      y + 67,
      rect.w - 24
    );
    ctx.restore();
    y += 94;

    const attrRows = [
      { key: 'bili', name: '臂力', desc: '每点物理伤害加一点八，每满十五加一破甲硬直（重弓穿戴门槛）', color: '#ff9f43' },
      { key: 'shenfa', name: '身法', desc: '提升拉弓蓄力速、要害容错半径与要害暴击（轻弓箭壶门槛）', color: '#7bdcb5' },
      { key: 'gengu', name: '根骨', desc: '每点气血加六、受击稳固，每满五点加一成自然抗性（重甲门槛）', color: '#f28b82' },
      { key: 'shenshi', name: '神识', desc: '每点内力加四、元素涂矢增伤，每满四点加一寻宝（灵弩秘佩门槛）', color: '#8ab4f8' }
    ];

    for (let i = 0; i < attrRows.length; i += 1) {
      const row = attrRows[i];
      const curVal = prog.attrs[row.key] || 15;
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(24, 30, 38, 0.92)', row.color, 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = row.color;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`${row.name}：${curVal}`, rect.x + 12, y + 8);
      ctx.fillStyle = '#b9c6d4';
      ctx.font = '10px sans-serif';
      const dLines = wrapChineseLines(ctx, row.desc, rect.w - 118, 2);
      for (let li = 0; li < dLines.length; li += 1) {
        ctx.fillText(dLines[li], rect.x + 12, y + 27 + li * 13);
      }
      ctx.restore();

      drawButton(`attr_add1_${row.key}`, rect.x + rect.w - 98, y + 16, 42, 28, '+1', {
        disabled: prog.unspentPoints <= 0,
        bg: 'rgba(42, 92, 68, 0.95)',
        border: '#92f2c4',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          const res = CharacterProgression.allocateAttribute(save, row.key, 1);
          SaveContract.persistSave(save);
          if (res.ok) AudioManager.play('hit_crit');
          showToast(res.message);
        }
      });
      drawButton(`attr_add5_${row.key}`, rect.x + rect.w - 50, y + 16, 42, 28, '+5', {
        disabled: prog.unspentPoints <= 0,
        bg: 'rgba(148, 62, 28, 0.95)',
        border: '#ffd479',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          const res = CharacterProgression.allocateAttribute(save, row.key, 5);
          SaveContract.persistSave(save);
          if (res.ok) AudioManager.play('hit_crit');
          showToast(res.message);
        }
      });
      y += 66;
    }

    // 标红提示因属性不足而暂封的已穿戴器械
    for (let i = 0; i < SaveContract.EQUIPMENT_SLOTS.length; i += 1) {
      const slot = SaveContract.EQUIPMENT_SLOTS[i];
      const st = effStats.slotStates[slot];
      if (st && st.item && st.attrSealed) {
        fillRoundRect(ctx, rect.x, y, rect.w, 34, 8, 'rgba(92, 22, 22, 0.92)', '#ff6b6b', 1.2);
        ctx.save();
        ctx.fillStyle = '#ff9c9c';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`【${st.item.name}】${st.sealReason}（补足潜能即恢复）`, rect.x + 10, y + 17);
        ctx.restore();
        y += 40;
      }
    }

    const pillQty = Math.floor(Number(save.materials && save.materials.item_xisui_pill) || 0);
    const freeRespecLeft = Math.floor(Number(prog.freeRespecRemaining) || 0);
    const respecBtnLabel = freeRespecLeft > 0
      ? `白芷免费洗髓重置潜能（余 ${freeRespecLeft} 次）`
      : `服洗髓易筋丹重置潜能（现有 ${pillQty} 枚）`;
    const hasRespecRight = freeRespecLeft > 0 || pillQty > 0;
    drawButton('respec_xisui_btn', rect.x, y + 4, rect.w, 36, respecBtnLabel, {
      bg: hasRespecRight ? 'rgba(138, 42, 82, 0.95)' : 'rgba(48, 52, 60, 0.85)',
      border: hasRespecRight ? '#ffd479' : '#7c8490',
      fontSize: 12,
      clipRect: rect,
      onTap: () => {
        const res = CharacterProgression.respecAttributes(save);
        if (res.ok) {
          SaveContract.persistSave(save);
          AudioManager.play('sky_beam');
        }
        showToast(res.message);
      }
    });
    y += 48;
    return y;
  }

  function drawQuestModal(rect, startY) {
    let y = startY;
    const qView = QuestEngine.getCurrentQuestView(save);
    const list = QuestEngine.getQuestListView(save);

    // 若刚完成交卷领奖，置顶展示凯旋结案对白（outroLines）
    if (ui.questOutroCard && Array.isArray(ui.questOutroCard.lines) && ui.questOutroCard.lines.length > 0) {
      const oc = ui.questOutroCard;
      ctx.font = '11px sans-serif';
      const wrappedOutro = [];
      for (let i = 0; i < oc.lines.length; i += 1) {
        const wl = wrapChineseLines(ctx, oc.lines[i], rect.w - 24, 2);
        for (let j = 0; j < wl.length; j += 1) wrappedOutro.push(wl[j]);
      }
      const ocH = 74 + wrappedOutro.length * 15;
      fillRoundRect(ctx, rect.x, y, rect.w, ocH, 10, 'rgba(34, 46, 36, 0.96)', '#92f2c4', 1.4);
      drawPortraitCircle(ctx, canvas, oc.npcId || 'su_yueniang', rect.x + 30, y + 30, 20, '#92f2c4');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#a8ffd0';
      ctx.font = 'bold 12px serif';
      ctx.fillText(`凯旋结案 · 【${oc.title}】告成`, rect.x + 58, y + 10);
      ctx.fillStyle = '#ffe28a';
      ctx.font = '10px sans-serif';
      ctx.fillText(`${oc.npcName || '青松名士'}：${String(oc.rewardSummary || '').slice(0, 24)}`, rect.x + 58, y + 28);
      ctx.fillStyle = '#ecfff4';
      ctx.font = '11px sans-serif';
      for (let i = 0; i < wrappedOutro.length; i += 1) {
        ctx.fillText(wrappedOutro[i], rect.x + 12, y + 58 + i * 15);
      }
      ctx.restore();
      y += ocH + 8;
    }

    if (!qView.allCleared && qView.quest) {
      const q = qView.quest;
      const rawIntroLines = Array.isArray(qView.introLines) ? qView.introLines : ((q.dialogue && q.dialogue.lines) || []);
      ctx.font = '11px sans-serif';
      const wrappedIntro = [];
      for (let i = 0; i < rawIntroLines.length; i += 1) {
        const wl = wrapChineseLines(ctx, rawIntroLines[i], rect.w - 24, 2);
        for (let j = 0; j < wl.length; j += 1) wrappedIntro.push(wl[j]);
      }
      const cardH = (qView.canClaim ? 140 : 132) + wrappedIntro.length * 15;
      fillRoundRect(ctx, rect.x, y, rect.w, cardH, 10, 'rgba(30, 24, 20, 0.95)', '#ffd479', 1.3);
      drawPortraitCircle(ctx, canvas, q.npcId, rect.x + 34, y + 36, 24, '#ffd479');

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffe28a';
      ctx.font = 'bold 13px serif';
      ctx.fillText(`${qView.act ? qView.act.title : '主线'} · 【${q.title}】`, rect.x + 66, y + 10);
      ctx.fillStyle = '#92f2c4';
      ctx.font = '10px sans-serif';
      const statusBadge = qView.canClaim ? '目标已成·可领赏' : `进度 ${qView.progressCount}/${qView.targetCount}`;
      ctx.fillText(`派发：${q.npcName} · 修行${q.requiredLevel}重 · ${statusBadge}`, rect.x + 66, y + 29);
      ctx.fillStyle = '#e8dfd0';
      ctx.font = '11px sans-serif';
      for (let i = 0; i < wrappedIntro.length; i += 1) {
        ctx.fillText(wrappedIntro[i], rect.x + 12, y + 66 + i * 15);
      }
      ctx.fillStyle = '#ffd166';
      ctx.font = '10px sans-serif';
      ctx.fillText(`永久赏格：${String(q.rewardSummary || '').slice(0, 28)}`, rect.x + 12, y + 66 + wrappedIntro.length * 15 + 4);
      ctx.restore();

      const choices = Array.isArray(qView.choices) ? qView.choices : ((q.dialogue && q.dialogue.choices) || []);
      const btnY = y + cardH - 36;
      if (qView.canClaim) {
        drawButton('quest_claim_btn', rect.x + 10, btnY, rect.w - 20, 28, '交卷领赏 · 听取凯旋结案对白', {
          bg: 'rgba(156, 48, 28, 0.96)',
          border: '#ffe28a',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            const res = QuestEngine.claimQuestReward(save, q.id, 0);
            if (res.ok) {
              SaveContract.persistSave(save);
              AudioManager.play('sky_beam');
              ui.questOutroCard = {
                questId: res.questId,
                title: res.title,
                npcId: res.npcId,
                npcName: res.npcName,
                lines: res.outroLines || [],
                rewardSummary: res.rewardSummary
              };
              ui.questLastReply = '';
            }
            showToast(res.message);
          }
        });
      } else {
        const halfW = (rect.w - 28) * 0.5;
        for (let ci = 0; ci < Math.min(2, choices.length); ci += 1) {
          const ch = choices[ci];
          const tagPrefix = ch.tag ? `【${ch.tag}】` : '';
          const btnText = `${tagPrefix}${ch.text}`.slice(0, 13);
          drawButton(`quest_choice_${ci}`, rect.x + 10 + ci * (halfW + 8), btnY, halfW, 28, btnText, {
            bg: 'rgba(38, 52, 66, 0.92)',
            border: '#8ab4f8',
            fontSize: 10,
            clipRect: rect,
            onTap: () => {
              const seenRes = QuestEngine.markQuestIntroSeen(save, q.id, ci);
              SaveContract.persistSave(save);
              ui.questLastReply = (seenRes && seenRes.reply) || ch.reply || q.objectiveText;
              showToast(ui.questLastReply);
            }
          });
        }
      }
      y += cardH + 8;
    }

    if (ui.questLastReply) {
      ctx.font = '11px sans-serif';
      const repLines = wrapChineseLines(ctx, String(ui.questLastReply), rect.w - 20, 2);
      const repH = 16 + repLines.length * 15;
      fillRoundRect(ctx, rect.x, y, rect.w, repH, 8, 'rgba(32, 48, 42, 0.92)', '#92f2c4', 1);
      ctx.save();
      ctx.fillStyle = '#d8ffe8';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (let ri = 0; ri < repLines.length; ri += 1) {
        ctx.fillText(repLines[ri], rect.x + 10, y + 8 + ri * 15);
      }
      ctx.restore();
      y += repH + 6;
    }

    ctx.save();
    ctx.fillStyle = '#f2d394';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`五幕宿命主线总录（已成 ${qView.completedCount}/${qView.totalCount}）`, rect.x + 2, y);
    ctx.restore();
    y += 20;

    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const statusText = item.status === 'claimed'
        ? '已圆满'
        : (item.status === 'ready_to_claim' ? '可领赏' : (item.status === 'active' ? '进行中' : `修行${item.requiredLevel}重`));
      const borderColor = item.status === 'claimed'
        ? 'rgba(123, 220, 181, 0.5)'
        : (item.status === 'ready_to_claim' ? '#ffd479' : 'rgba(140, 150, 165, 0.35)');
      fillRoundRect(ctx, rect.x, y, rect.w, 46, 8, 'rgba(22, 28, 36, 0.92)', borderColor, 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = item.status === 'claimed' ? '#92f2c4' : '#fae7c2';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`${item.order}. 【${item.title}】(${statusText})`, rect.x + 10, y + 7);
      ctx.fillStyle = '#aeb9c4';
      ctx.font = '10px sans-serif';
      ctx.fillText(String(item.rewardSummary).slice(0, 26), rect.x + 10, y + 25);
      ctx.restore();
      y += 52;
    }
    return y;
  }

  function drawWillowModal(rect, startY) {
    let y = startY;
    if (!ui.willowSession) {
      ui.willowSession = CampProfessions.createWillowArcherySession(save);
    }
    const ws = ui.willowSession;
    fillRoundRect(ctx, rect.x, y, rect.w, 62, 10, 'rgba(26, 42, 34, 0.94)', '#81c995', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#d8ffe4';
    ctx.font = 'bold 13px serif';
    ctx.fillText(`百步穿杨·射柳戏 · 余时 ${Math.ceil(ws.timeLeftSec)}秒 · 柳箭 ${ws.arrowsLeft}`, rect.x + 12, y + 10);
    ctx.fillStyle = '#a8d4bc';
    ctx.font = '11px sans-serif';
    ctx.fillText(`每日固定天象种子靶场 · 零反击解压 · 当前得分 ${ws.score}`, rect.x + 12, y + 34);
    ctx.restore();
    y += 70;

    for (let i = 0; i < ws.targets.length; i += 1) {
      const t = ws.targets[i];
      fillRoundRect(ctx, rect.x, y, rect.w, 72, 9, 'rgba(22, 30, 38, 0.92)', t.hit ? '#7bdcb5' : '#ffd479', 1.1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = t.hit ? '#92f2c4' : '#ffe28a';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${i + 1}. ${t.name}${t.hit ? ' · 已巧中！' : ''}`, rect.x + 10, y + 8);
      ctx.fillStyle = '#b4c2d0';
      ctx.font = '10px sans-serif';
      ctx.fillText(t.hint, rect.x + 10, y + 26);
      // 游动标尺指示
      const barX = rect.x + 10;
      const barW = rect.w - 92;
      fillRoundRect(ctx, barX, y + 46, barW, 12, 5, 'rgba(14, 18, 24, 0.9)', '#6b7888', 1);
      ctx.fillStyle = 'rgba(123, 220, 181, 0.45)';
      ctx.fillRect(barX + barW * 0.25, y + 47, barW * 0.50, 10);
      const px = barX + barW * clamp(t.posX / 100, 0.05, 0.95);
      ctx.fillStyle = t.hit ? '#7bdcb5' : '#ffd479';
      ctx.fillRect(px - 3, y + 44, 6, 16);
      ctx.restore();

      drawButton(`willow_shoot_${i}`, rect.x + rect.w - 72, y + 20, 62, 30, t.hit ? '已中' : '放箭', {
        disabled: t.hit || !ws.active || ws.arrowsLeft <= 0,
        bg: 'rgba(156, 52, 30, 0.95)',
        border: '#ffd479',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          const out = CampProfessions.shootWillowTarget(save, ws, i);
          if (out.ok) {
            SaveContract.persistSave(save);
            AudioManager.play(out.hit ? 'hit_crit' : 'arrow_shot');
          }
          showToast(out.message);
        }
      });
      y += 80;
    }

    const remainingT = ws.targets.filter((x) => !x.hit).length;
    if (remainingT === 1 && ws.arrowsLeft === 0 && !ws.extraUsed) {
      drawButton('willow_extra_arrows_btn', rect.x, y, rect.w, 34, '差一靶未中：补领追风箭二支', {
        bg: 'rgba(148, 56, 26, 0.96)',
        border: '#ffe28a',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          CampProfessions.claimWillowExtraArrows(save, ws, {}, (r) => {
            if (r.ok) {
              SaveContract.persistSave(save);
              AudioManager.play('sky_beam');
            }
            showToast(r.message);
          });
        }
      });
      y += 42;
    }

    drawButton('willow_restart_btn', rect.x, y, rect.w, 32, '重开一局射柳练手', {
      bg: 'rgba(42, 62, 74, 0.92)',
      border: '#8ab4f8',
      fontSize: 12,
      clipRect: rect,
      onTap: () => {
        ui.willowSession = CampProfessions.createWillowArcherySession(save);
        showToast('新靶已悬好，五支柳箭请试锋！');
      }
    });
    return y + 40;
  }

  function drawDailyLotsModal(rect, startY) {
    let y = startY;
    const view = CampProfessions.getDailyThreeLotsView(save);
    fillRoundRect(ctx, rect.x, y, rect.w, 58, 10, 'rgba(34, 28, 22, 0.94)', '#ffd479', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe599';
    ctx.font = 'bold 13px serif';
    ctx.fillText(`今日山海三签（已完成 ${view.doneCount}/${view.totalCount}）`, rect.x + 12, y + 10);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px sans-serif';
    ctx.fillText('约三分钟轻松打满三签，一键领【守山日俸匣】', rect.x + 12, y + 32);
    ctx.restore();
    y += 66;

    for (let i = 0; i < view.goals.length; i += 1) {
      const g = view.goals[i];
      fillRoundRect(ctx, rect.x, y, rect.w, 48, 8, 'rgba(24, 30, 38, 0.92)', g.done ? '#7bdcb5' : 'rgba(216, 182, 118, 0.4)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = g.done ? '#92f2c4' : '#f4e6cc';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${i + 1}. ${g.label}`, rect.x + 12, y + 24);
      ctx.textAlign = 'right';
      ctx.fillStyle = g.done ? '#92f2c4' : '#ffd479';
      ctx.fillText(`${g.current}/${g.target}`, rect.x + rect.w - 12, y + 24);
      ctx.restore();
      y += 56;
    }

    drawButton('claim_daily_lots_btn', rect.x, y + 4, rect.w, 38, view.claimed ? '今日守山日俸匣已领' : '一键领取【守山日俸匣】', {
      disabled: !view.canClaim,
      bg: view.canClaim ? 'rgba(176, 54, 28, 0.96)' : 'rgba(54, 58, 66, 0.88)',
      border: view.canClaim ? '#ffe28a' : '#808892',
      fontSize: 13,
      clipRect: rect,
      onTap: () => {
        const res = CampProfessions.claimDailyThreeLotsReward(save);
        if (res.ok) {
          SaveContract.persistSave(save);
          AudioManager.play('sky_beam');
        }
        showToast(res.message);
      }
    });
    return y + 50;
  }

  function drawTowerContractModal(rect, startY) {
    let y = startY;
    const weekly = OnlineSeedSync.getCachedWeeklyConfig();
    const unlocked = TowerController.isJieDuUnlocked(save);
    if (!save.tower.selectedJieDuContracts || typeof save.tower.selectedJieDuContracts !== 'object') {
      save.tower.selectedJieDuContracts = { wind_turbulence: false, phantom_mirror: false, iron_shell: false };
    }
    const sel = save.tower.selectedJieDuContracts;
    const curJieDu = TowerController.computeTowerJieDu(sel);
    const waypoints = TowerController.getUnlockedWaypoints(save);
    const curWp = waypoints.includes(Number(ui.selectedTowerWaypointFloor))
      ? Number(ui.selectedTowerWaypointFloor)
      : waypoints[waypoints.length - 1];
    ui.selectedTowerWaypointFloor = curWp;
    const penNow = TowerController.computeTowerFloorResistPenalty(curWp);

    fillRoundRect(ctx, rect.x, y, rect.w, 76, 10, 'rgba(34, 22, 44, 0.94)', '#c084fc', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = 'bold 13px serif';
    ctx.fillText(`不周五十层 · ${weekly.weatherTheme.label}`, rect.x + 12, y + 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px sans-serif';
    ctx.fillText(`历史最高第 ${save.tower.highestFloorCleared || 0} 层 · 每层限时60秒 · 12秒速杀首领连跳3层`, rect.x + 12, y + 29);
    ctx.fillStyle = '#ffd479';
    ctx.font = '10px sans-serif';
    ctx.fillText(`第 ${curWp} 层元素减抗 -${penNow}%（1至15层0% · 16至30层-35% · 31至45层-65% · 46至50层-85%）`, rect.x + 12, y + 47, rect.w - 102);
    ctx.restore();

    drawButton('tower_open_rank_btn', rect.x + rect.w - 88, y + 8, 78, 26, '好友与世界榜', {
      bg: 'rgba(138, 48, 24, 0.95)',
      border: '#ffd479',
      fontSize: 10,
      clipRect: rect,
      onTap: () => {
        openModal('towerRank');
      }
    });
    y += 84;

    // 每 5 层永久传送点信标选择栏
    fillRoundRect(ctx, rect.x, y, rect.w, 58, 9, 'rgba(20, 26, 36, 0.94)', 'rgba(214, 178, 114, 0.45)', 1);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fae7c2';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('不周传送石碑（每通五层解锁永久信标）：', rect.x + 10, y + 7);
    ctx.restore();
    const wpCols = Math.min(6, waypoints.length);
    const wpGap = 5;
    const wpBtnW = Math.floor((rect.w - 20 - (Math.max(1, wpCols) - 1) * wpGap) / Math.max(1, wpCols));
    const displayWps = waypoints.slice(-6);
    for (let wi = 0; wi < displayWps.length; wi += 1) {
      const wf = displayWps[wi];
      const activeWp = wf === curWp;
      drawButton(`tower_wp_${wf}`, rect.x + 10 + wi * (wpBtnW + wpGap), y + 26, wpBtnW, 24, `第${wf}层`, {
        bg: activeWp ? 'rgba(154, 48, 122, 0.95)' : 'rgba(38, 46, 58, 0.92)',
        border: activeWp ? '#ffd479' : '#94a3b8',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          ui.selectedTowerWaypointFloor = wf;
          AudioManager.play('hit_meat');
        }
      });
    }
    y += 66;

    const list = ((allData.professions && allData.professions.towerContracts && allData.professions.towerContracts.contracts) || []);
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      const on = Boolean(sel[c.id]);
      fillRoundRect(ctx, rect.x, y, rect.w, 58, 9, on ? 'rgba(72, 32, 92, 0.94)' : 'rgba(24, 30, 38, 0.92)', on ? '#e879f9' : 'rgba(150, 140, 170, 0.4)', 1.2);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = on ? '#f5d0fe' : '#e2e8f0';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${c.name}（+${c.jieDuWeight}劫 · 掉宝+${c.dropBonusPct}%）`, rect.x + 10, y + 7);
      ctx.fillStyle = '#b4c2d0';
      ctx.font = '10px sans-serif';
      const clines = wrapChineseLines(ctx, c.desc, rect.w - 86, 2);
      for (let li = 0; li < clines.length; li += 1) {
        ctx.fillText(clines[li], rect.x + 10, y + 25 + li * 13);
      }
      ctx.restore();

      drawButton(`tower_ct_${c.id}`, rect.x + rect.w - 68, y + 15, 58, 28, on ? '已启' : '勾选', {
        disabled: !unlocked,
        bg: on ? 'rgba(154, 48, 122, 0.95)' : 'rgba(42, 48, 60, 0.9)',
        border: on ? '#ffd479' : '#94a3b8',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          sel[c.id] = !sel[c.id];
          SaveContract.persistSave(save);
          AudioManager.play('hit_meat');
          showToast(`已${sel[c.id] ? '开启' : '取消'}契约【${c.name}】`);
        }
      });
      y += 64;
    }

    drawButton('tower_enter_with_jiedu', rect.x, y + 4, rect.w, 36, `携第 ${curJieDu} 劫从第 ${curWp} 层登塔`, {
      disabled: !SaveContract.isTowerUnlocked(save) || SaveContract.getTowerRemainingRuns(save) <= 0,
      bg: 'rgba(148, 42, 92, 0.96)',
      border: '#ffd479',
      fontSize: 13,
      clipRect: rect,
      onTap: () => {
        startTowerHunt({ startFloor: curWp, contracts: sel });
      }
    });
    return y + 48;
  }

  function drawTowerLeaderboardModal(rect, startY) {
    let y = startY;
    const tab = ui.towerRankTab === 'friends' ? 'friends' : 'world';
    const tabW = Math.floor((rect.w - 8) * 0.5);
    drawButton('tower_rank_tab_world', rect.x, y, tabW, 30, '世界百强榜（前一百名）', {
      bg: tab === 'world' ? 'rgba(148, 42, 92, 0.96)' : 'rgba(28, 34, 44, 0.92)',
      border: tab === 'world' ? '#ffd479' : '#94a3b8',
      fontSize: 11,
      clipRect: rect,
      onTap: () => {
        ui.towerRankTab = 'world';
        AudioManager.play('hit_meat');
      }
    });
    drawButton('tower_rank_tab_friends', rect.x + tabW + 8, y, rect.w - tabW - 8, 30, '微信同玩好友榜', {
      bg: tab === 'friends' ? 'rgba(38, 92, 74, 0.96)' : 'rgba(28, 34, 44, 0.92)',
      border: tab === 'friends' ? '#ffd479' : '#94a3b8',
      fontSize: 11,
      clipRect: rect,
      onTap: () => {
        ui.towerRankTab = 'friends';
        TowerLeaderboardV2.submitAndFetchTowerWorldRank(save, {
          floorReached: (save.tower && save.tower.highestFloorCleared) || 0,
          bestClearSec: (save.tower && save.tower.bestFloorClearSec) || 26
        });
        AudioManager.play('hit_meat');
      }
    });
    y += 38;

    const worldList = TowerLeaderboardV2.getWorldRankTop100(save);
    const listToShow = tab === 'friends'
      ? worldList.slice(0, 8).map((item, idx) => Object.assign({}, item, { rank: idx + 1, nickname: item.isSelf ? '本尊·山海神射' : `同玩密友·${item.nickname.split('·')[0]}` }))
      : worldList;

    fillRoundRect(ctx, rect.x, y, rect.w, 34, 8, 'rgba(24, 30, 38, 0.92)', 'rgba(214, 178, 114, 0.4)', 1);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f6dca0';
    ctx.font = '10px sans-serif';
    ctx.fillText(
      tab === 'friends'
        ? '已对接微信开放数据域同玩好友榜 · 轻触任意侠客展开十槽装备词缀快照'
        : '云端全服前一百名英雄榜 · 轻触任意上榜侠客展开十槽装备与词缀快照',
      rect.x + 10,
      y + 17,
      rect.w - 20
    );
    ctx.restore();
    y += 40;

    for (let i = 0; i < listToShow.length; i += 1) {
      const row = listToShow[i];
      const expanded = ui.expandedRankPlayerId === row.playerId;
      const baseH = 44;
      const snapList = Array.isArray(row.equipmentSnapshot) ? row.equipmentSnapshot : [];
      const expandH = expanded ? (14 + snapList.length * 17) : 0;
      const cardH = baseH + expandH;

      fillRoundRect(
        ctx,
        rect.x,
        y,
        rect.w,
        cardH,
        9,
        row.isSelf ? 'rgba(66, 38, 22, 0.95)' : (row.rank <= 3 ? 'rgba(46, 28, 56, 0.94)' : 'rgba(22, 28, 36, 0.92)'),
        row.rank <= 3 ? '#ffd479' : (expanded ? '#c084fc' : 'rgba(148, 163, 184, 0.35)'),
        1
      );

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = row.rank === 1 ? '#ffd84d' : (row.rank <= 3 ? '#f6dca0' : '#e2e8f0');
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`第${row.rank}名  ${row.nickname}（${row.level}级）`, rect.x + 10, y + 7);
      ctx.fillStyle = '#92e6c8';
      ctx.font = '10px sans-serif';
      ctx.fillText(`通关第 ${row.floorCleared} 层 · 最速破层 ${row.clearTimeSec} 秒`, rect.x + 10, y + 25);
      ctx.restore();

      drawButton(`tower_rank_row_${row.playerId}`, rect.x + rect.w - 68, y + 9, 58, 24, expanded ? '收起披挂' : '十槽快照', {
        bg: expanded ? 'rgba(138, 48, 24, 0.95)' : 'rgba(42, 52, 66, 0.92)',
        border: expanded ? '#ffd479' : '#94a3b8',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          ui.expandedRankPlayerId = expanded ? '' : row.playerId;
          AudioManager.play('hit_meat');
        }
      });

      if (expanded && snapList.length > 0) {
        let sy = y + baseH + 4;
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = '10px sans-serif';
        for (let si = 0; si < snapList.length; si += 1) {
          const sp = snapList[si];
          const rCol = RARITY_COLORS[sp.rarity] || (sp.rarity === 'unique' ? '#D49B38' : (sp.rarity === 'set' ? '#38E065' : '#FFD84D'));
          ctx.fillStyle = '#cbd5e1';
          ctx.fillText(`[${sp.slotLabel}]`, rect.x + 12, sy);
          ctx.fillStyle = rCol;
          ctx.fillText(`${sp.itemName}：${sp.affixSummary}`, rect.x + 52, sy, rect.w - 64);
          sy += 17;
        }
        ctx.restore();
      }
      y += cardH + 6;
    }
    return y + 12;
  }

  function drawRosterModal(rect, startY) {
    let y = startY;
    const chars = (allData.characters && allData.characters.characters) || [];
    const greetings = (allData.dialogues && allData.dialogues.campGreetings) || {};

    for (let i = 0; i < chars.length; i += 1) {
      const ch = chars[i];
      const bond = StoryEngine.getCharacterBondView(save, ch.id);
      const greet = greetings[ch.id] || { quote: ch.bio || '', btn: '拜访名士' };
      const cardH = 92;

      fillRoundRect(ctx, rect.x, y, rect.w, cardH, 10, 'rgba(28, 34, 44, 0.92)', 'rgba(214, 178, 114, 0.36)', 1);
      drawPortraitCircle(ctx, canvas, ch.id, rect.x + 32, y + 40, 24, ch.themeColor || '#e6be74');

      const tx = rect.x + 64;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#fae7c2';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`${ch.name} · ${ch.title}`, tx, y + 8);

      ctx.fillStyle = '#92e6c8';
      ctx.font = '10px sans-serif';
      ctx.fillText(`${bond.tierLabel}（羁绊 ${bond.affinity}/${bond.nextThreshold}）`, tx, y + 26);

      ctx.fillStyle = '#c4cdd6';
      ctx.font = '11px sans-serif';
      const lines = wrapChineseLines(ctx, greet.quote, rect.w - 72, 2);
      for (let li = 0; li < lines.length; li += 1) {
        ctx.fillText(lines[li], tx, y + 42 + li * 13);
      }
      ctx.restore();

      const btnW = Math.floor((rect.w - 74) * 0.48);
      drawButton(`roster_bond_${ch.id}`, tx, y + 66, btnW, 20, '羁绊绝学', {
        bg: 'rgba(42, 66, 86, 0.92)',
        border: '#7cc4fa',
        fontSize: 10,
        radius: 5,
        clipRect: rect,
        onTap: () => {
          openModal('bondStory', { charId: ch.id });
        }
      });

      drawButton(`roster_act_${ch.id}`, tx + btnW + 6, y + 66, rect.w - 68 - btnW - 6, 20, greet.btn.slice(0, 8), {
        bg: 'rgba(136, 48, 30, 0.92)',
        border: '#f0c478',
        fontSize: 10,
        radius: 5,
        clipRect: rect,
        onTap: () => {
          AudioManager.playVoice(ch.id);
          if (ch.id === 'heroine_archer' || ch.id === 'hero_hunter') {
            save.heroId = ch.id;
            SaveContract.persistSave(save);
            showToast(`已切换由【${ch.name}】披挂出战！`);
            closeModal();
          } else if (ch.id === 'su_yueniang') {
            openModal('shop', { shopTab: 'cellar' });
          } else if (ch.id === 'lu_qingzhou') {
            openModal('shop', { shopTab: 'supplies' });
          } else if (ch.id === 'shen_qingming') {
            openModal('teahouse');
          } else if (ch.id === 'bai_zhi') {
            openModal('herbarium');
          } else if (ch.id === 'tieshou_laohu') {
            if (save.difficulty === 'normal') {
              showToast('老胡铁匠铺需在【凶兽境】或【荒神境】开炉');
            } else {
              openModal('smith');
            }
          } else if (ch.id === 'river_fisher') {
            openModal('fishery');
          } else {
            showToast(`【${ch.name}】山海猎诀已铭记于心！`);
          }
        }
      });

      y += cardH + 8;
    }
    return y;
  }

  function drawBondStoryModal(rect, startY) {
    let y = startY;
    const bond = StoryEngine.getCharacterBondView(save, ui.selectedCharId);

    fillRoundRect(ctx, rect.x, y, rect.w, 86, 10, 'rgba(30, 36, 46, 0.94)', '#e2ba70', 1.2);
    drawPortraitCircle(ctx, canvas, bond.charId, rect.x + 38, y + 43, 28, '#f0cc7c');

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fae7c2';
    ctx.font = 'bold 15px serif';
    ctx.fillText(`${bond.name} · ${bond.title}`, rect.x + 76, y + 12);
    ctx.fillStyle = '#92f2c4';
    ctx.font = '12px sans-serif';
    ctx.fillText(`${bond.tierLabel}（${bond.affinity}/${bond.nextThreshold}）`, rect.x + 76, y + 34);
    ctx.restore();

    drawButton('bond_visit_btn', rect.x + 76, y + 54, rect.w - 86, 24, '奉茶论道（耗十二猎金加十二羁绊）', {
      bg: 'rgba(148, 52, 32, 0.95)',
      border: '#ffd275',
      fontSize: 11,
      radius: 6,
      clipRect: rect,
      onTap: () => {
        const res = StoryEngine.cordialVisitInCamp(save, bond.charId);
        SaveContract.persistSave(save);
        if (res.ok) {
          AudioManager.play(res.bondRes && res.bondRes.leveledUp ? 'sky_beam' : 'hit_crit');
          AudioManager.playVoice(bond.charId);
        }
        showToast(res.message);
      }
    });
    y += 96;

    // 苍梧子之谜 · 当前剧情阶段专属证言
    const testimony = QuestEngine.getNpcTestimony(save, bond.charId);
    if (testimony && Array.isArray(testimony.lines) && testimony.lines.length > 0) {
      const tText = testimony.lines.join(' ');
      ctx.font = '11px sans-serif';
      const tLines = wrapChineseLines(ctx, tText, rect.w - 20, 4);
      const tH = 28 + tLines.length * 15;
      fillRoundRect(ctx, rect.x, y, rect.w, tH, 8, 'rgba(38, 28, 24, 0.92)', '#e6be74', 1.1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd479';
      ctx.font = 'bold 11px serif';
      ctx.fillText('旧日证言 · 苍梧残迹', rect.x + 10, y + 7);
      ctx.fillStyle = '#f0e2c8';
      ctx.font = '11px sans-serif';
      for (let ti = 0; ti < tLines.length; ti += 1) {
        ctx.fillText(tLines[ti], rect.x + 10, y + 24 + ti * 15);
      }
      ctx.restore();
      y += tH + 8;
    }

    // 知己 / 同心绝学卡
    const passiveLines = [
      { label: bond.confidantUnlocked ? '【已激活】' : '【羁绊三十解锁】', text: bond.confidantDesc, ok: bond.confidantUnlocked },
      { label: bond.soulmateUnlocked ? '【已激活】' : '【羁绊七十解锁】', text: bond.soulmateDesc, ok: bond.soulmateUnlocked }
    ];
    for (let i = 0; i < passiveLines.length; i += 1) {
      const p = passiveLines[i];
      ctx.font = '11px sans-serif';
      const lines = wrapChineseLines(ctx, `${p.label}${p.text}`, rect.w - 20, 3);
      const boxH = 16 + lines.length * 15;
      fillRoundRect(ctx, rect.x, y, rect.w, boxH, 8, p.ok ? 'rgba(30, 62, 52, 0.85)' : 'rgba(26, 30, 38, 0.82)', p.ok ? '#7bdcb5' : 'rgba(150, 145, 130, 0.35)', 1);
      ctx.save();
      ctx.fillStyle = p.ok ? '#d2ffe9' : '#aeb7c2';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (let li = 0; li < lines.length; li += 1) {
        ctx.fillText(lines[li], rect.x + 10, y + 8 + li * 15);
      }
      ctx.restore();
      y += boxH + 8;
    }

    // 三阶羁绊剧情
    for (let i = 0; i < bond.stories.length; i += 1) {
      const st = bond.stories[i];
      ctx.font = '11px sans-serif';
      const body = st.unlocked ? st.narrative : `羁绊达到 ${st.unlockAffinity} 点后开启此卷往事。`;
      const lines = wrapChineseLines(ctx, body, rect.w - 20, 5);
      const boxH = 30 + lines.length * 15;
      fillRoundRect(ctx, rect.x, y, rect.w, boxH, 8, 'rgba(26, 32, 40, 0.9)', 'rgba(214, 178, 114, 0.3)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = st.unlocked ? '#f4d694' : '#8b95a0';
      ctx.font = 'bold 12px serif';
      ctx.fillText(st.title, rect.x + 10, y + 8);
      ctx.fillStyle = st.unlocked ? '#d8dfe6' : '#7d8894';
      ctx.font = '11px sans-serif';
      for (let li = 0; li < lines.length; li += 1) {
        ctx.fillText(lines[li], rect.x + 10, y + 26 + li * 15);
      }
      ctx.restore();
      y += boxH + 8;
    }

    return y;
  }

  function drawTeahouseModal(rect, startY) {
    let y = startY;
    const teaCfg = (allData.dialogues && allData.dialogues.shenQingmingTeahouse) || {};

    // 沈清茗导语卡
    fillRoundRect(ctx, rect.x, y, rect.w, 72, 10, 'rgba(26, 36, 34, 0.92)', '#81c995', 1.1);
    drawPortraitCircle(ctx, canvas, 'shen_qingming', rect.x + 34, y + 36, 24, '#81c995');
    ctx.save();
    ctx.fillStyle = '#dff7e6';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const gLines = wrapChineseLines(ctx, teaCfg.greeting || '', rect.w - 76, 4);
    for (let i = 0; i < gLines.length; i += 1) {
      ctx.fillText(gLines[i], rect.x + 66, y + 10 + i * 14);
    }
    ctx.restore();
    y += 80;

    // 十五秒《茶经》斗茶面板
    if (ui.teaQuiz.active && ui.teaQuiz.currentQ) {
      const q = ui.teaQuiz.currentQ;
      fillRoundRect(ctx, rect.x, y, rect.w, 136, 10, 'rgba(34, 48, 42, 0.96)', '#ffd479', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd479';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`《茶经》斗茶 第${ui.teaQuiz.stepIndex + 1}/3题 · 余${Math.ceil(ui.teaQuiz.timeLeft)}秒`, rect.x + 12, y + 10);
      ctx.fillStyle = '#f8f2e4';
      ctx.font = '12px sans-serif';
      const qLines = wrapChineseLines(ctx, q.question, rect.w - 24, 2);
      for (let i = 0; i < qLines.length; i += 1) {
        ctx.fillText(qLines[i], rect.x + 12, y + 32 + i * 16);
      }
      ctx.restore();

      const pickAns = (ansCode) => {
        if (!ui.teaQuiz.active || !ui.teaQuiz.currentQ) return;
        if (ansCode !== ui.teaQuiz.currentQ.answer) {
          ui.teaQuiz.active = false;
          showToast('此题略差毫厘，沈清茗笑邀小友再试！');
          return;
        }
        const nextIdx = ui.teaQuiz.stepIndex + 1;
        if (nextIdx >= ui.teaQuiz.questions.length) {
          ui.teaQuiz.active = false;
          const menu = teaCfg.teaMenu || [];
          const gift = menu[Math.floor(Math.random() * menu.length)];
          if (gift) {
            SaveContract.applyNextRoundBuff(
              save,
              Object.assign({ teaId: gift.id, teaName: `${gift.name}（斗茶赠饮）`, atkBonus: 0 }, gift.effects)
            );
            AudioManager.play('sky_beam');
            showToast(`三题全中！获赠免费【${gift.name}】茶韵！`);
          }
          return;
        }
        ui.teaQuiz.stepIndex = nextIdx;
        ui.teaQuiz.currentQ = ui.teaQuiz.questions[nextIdx];
        AudioManager.play('hit_crit');
      };

      drawButton('tea_quiz_opt_a', rect.x + 12, y + 70, rect.w - 24, 26, `选项甲：${q.optA}`, {
        bg: 'rgba(54, 82, 70, 0.95)',
        border: '#92f2c4',
        fontSize: 12,
        clipRect: rect,
        onTap: () => pickAns('A')
      });
      drawButton('tea_quiz_opt_b', rect.x + 12, y + 102, rect.w - 24, 26, `选项乙：${q.optB}`, {
        bg: 'rgba(54, 82, 70, 0.95)',
        border: '#92f2c4',
        fontSize: 12,
        clipRect: rect,
        onTap: () => pickAns('B')
      });
      y += 144;
    } else if (ui.teaBrew && ui.teaBrew.active) {
      // 文武煎茶实时候汤面板
      const tb = ui.teaBrew;
      fillRoundRect(ctx, rect.x, y, rect.w, 128, 10, 'rgba(34, 44, 48, 0.96)', '#92f2c4', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd479';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`文武煎茶 · ${tb.stageTitle}（余${tb.timeLeft.toFixed(1)}秒）`, rect.x + 12, y + 10);
      ctx.fillStyle = '#d4e2ea';
      ctx.font = '11px sans-serif';
      ctx.fillText(tb.stageHint, rect.x + 12, y + 30);
      ctx.restore();

      // 沸度条（55~78% 为极品二沸最佳区）
      const barX = rect.x + 12;
      const barY = y + 52;
      const barW = rect.w - 24;
      fillRoundRect(ctx, barX, barY, barW, 18, 6, 'rgba(18, 22, 28, 0.9)', '#7b8a96', 1);
      ctx.fillStyle = 'rgba(123, 220, 181, 0.35)';
      ctx.fillRect(barX + barW * 0.55, barY + 1, barW * 0.23, 16);
      fillRoundRect(ctx, barX + 1, barY + 2, Math.max(4, barW * (tb.boilPct / 100) - 2), 14, 4, '#ffd166', null, 0);

      const bW = Math.floor((rect.w - 36) / 3);
      drawButton('tea_brew_fire', rect.x + 12, y + 84, bW, 30, tb.fireMode === 'wu' ? '切文火慢煎' : '催武火急沸', {
        bg: 'rgba(54, 72, 92, 0.95)',
        border: '#7cc4fa',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          if (!ui.teaBrew || !ui.teaBrew.active) return;
          CampMinigames.toggleTeaFireMode(ui.teaBrew);
        }
      });
      drawButton('tea_brew_lock', rect.x + 18 + bW, y + 84, bW, 30, '投茶定汤', {
        bg: 'rgba(154, 52, 30, 0.95)',
        border: '#ffd479',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          if (!ui.teaBrew || !ui.teaBrew.active) return;
          const curBrew = ui.teaBrew;
          ui.teaBrew = null;
          const out = CampMinigames.finalizeTeaBrew(save, curBrew, false);
          if (!out) return;
          if (out.ok) AudioManager.play('sky_beam');
          showToast(out.message);
        }
      });
      drawButton('tea_brew_skip', rect.x + 24 + bW * 2, y + 84, bW, 30, '一键直出', {
        bg: 'rgba(62, 62, 62, 0.9)',
        border: '#b8b0a0',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          if (!ui.teaBrew || !ui.teaBrew.active) return;
          const curBrew = ui.teaBrew;
          ui.teaBrew = null;
          const out = CampMinigames.finalizeTeaBrew(save, curBrew, true);
          if (!out) return;
          if (out.ok) AudioManager.play('hit_crit');
          showToast(out.message);
        }
      });
      y += 136;
    } else {
      const halfW = (rect.w - 8) * 0.5;
      drawButton('start_tea_quiz', rect.x, y, halfW, 34, '十五秒《茶经》斗茶', {
        bg: 'rgba(40, 88, 66, 0.95)',
        border: '#81c995',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          const bank = (teaCfg.teaQuizBank || []).slice();
          const picked = [];
          while (picked.length < 3 && bank.length > 0) {
            picked.push(bank.splice(Math.floor(Math.random() * bank.length), 1)[0]);
          }
          ui.teaBrew = null;
          ui.teaQuiz = {
            active: true,
            stepIndex: 0,
            timeLeft: teaCfg.quizDurationSec || 15,
            questions: picked,
            currentQ: picked[0] || null
          };
          showToast('十五秒《茶经》斗茶开启，三题全中免费赠佳茗！');
        }
      });
      drawButton('start_wenwu_brew', rect.x + halfW + 8, y, halfW, 34, '文武煎茶（十六猎金）', {
        bg: 'rgba(136, 56, 30, 0.95)',
        border: '#ffd166',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          if (save.gold < 16) {
            showToast('开炉文武煎茶需十六猎金');
            return;
          }
          ui.teaQuiz.active = false;
          ui.teaBrew = CampMinigames.createTeaBrewGame();
        }
      });
      y += 42;
    }

    // 三盏现点灵茶单
    const menu = teaCfg.teaMenu || [];
    for (let i = 0; i < menu.length; i += 1) {
      const t = menu[i];
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(26, 32, 40, 0.92)', 'rgba(129, 201, 149, 0.4)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8e6c2';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(t.name, rect.x + 10, y + 8);
      ctx.fillStyle = '#b4c6d4';
      ctx.font = '10px sans-serif';
      const lines = wrapChineseLines(ctx, t.buffDesc, rect.w - 94, 2);
      for (let li = 0; li < lines.length; li += 1) {
        ctx.fillText(lines[li], rect.x + 10, y + 27 + li * 13);
      }
      ctx.restore();

      drawButton(`buy_tea_${t.id}`, rect.x + rect.w - 76, y + 16, 66, 28, `${t.cost}猎金`, {
        bg: 'rgba(42, 78, 62, 0.95)',
        border: '#81c995',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          if (save.gold < t.cost) {
            showToast(`猎金不足，需${t.cost}猎金`);
            return;
          }
          save.gold -= t.cost;
          SaveContract.applyNextRoundBuff(
            save,
            Object.assign({ teaId: t.id, teaName: t.name, atkBonus: 0 }, t.effects)
          );
          AudioManager.play('hit_crit');
          showToast(`清茗奉茶：【${t.name}】将在下一局生效！`);
        }
      });
      y += 68;
    }

    return y;
  }

  function spawnHerbHealParticles(cx, cy) {
    const particles = [];
    for (let i = 0; i < 28; i += 1) {
      const ang = (Math.PI * 2 * i) / 28 + (i % 3) * 0.14;
      const spd = 28 + (i % 5) * 18;
      particles.push({
        x: cx + Math.cos(ang) * 14,
        y: cy + Math.sin(ang) * 14,
        vx: Math.cos(ang) * spd * 0.72,
        vy: -32 - (i % 4) * 20 + Math.sin(ang) * spd * 0.35,
        r: 2.2 + (i % 3) * 1.1,
        color: i % 2 === 0 ? '#6cf2d2' : '#ffe078',
        life: 0,
        maxLife: 0.95 + (i % 4) * 0.14
      });
    }
    ui.herbHealFx = {
      elapsed: 0,
      duration: 1.45,
      cx,
      cy,
      particles
    };
  }

  function drawHerbariumModal(rect, startY) {
    let y = startY;
    const campHp = SaveContract.getCampHealthSnapshot(save);
    const boarQty = Math.max(0, Math.floor(Number(save.materials && save.materials.meat_boar) || 0));
    const deerQty = Math.max(0, Math.floor(Number(save.materials && save.materials.meat_deer) || 0));
    const totalSoupMeat = boarQty + deerQty;

    // 壹 · 司巫·沈清茗青松医馆治愈交互（治疗前显示关切态 solemn，治疗满血后切换温润展颜态 idle）
    const wantGuideState = campHp.wounded ? 'solemn' : 'idle';
    if (portraitSystem.getState().guide.baseState !== wantGuideState) {
      portraitSystem.setGuideState(wantGuideState, 0);
    }

    const clinicH = 198;
    fillRoundRect(
      ctx,
      rect.x,
      y,
      rect.w,
      clinicH,
      11,
      campHp.wounded ? 'rgba(20, 34, 34, 0.96)' : 'rgba(18, 42, 36, 0.96)',
      campHp.wounded ? '#f2b866' : '#7ef5dd',
      1.4
    );

    // 左侧：零穿帮整图司巫·沈清茗立绘框（关切态 / 温润展颜态无缝切换）
    const pRect = { x: rect.x + 10, y: y + 10, w: 86, h: 112 };
    portraitSystem.renderGuidePortraitCard(ctx, canvas, pRect, {
      compact: false,
      showNameplate: true,
      phaseOffset: 1.1
    });

    const tx = pRect.x + pRect.w + 10;
    const tw = Math.max(120, (rect.x + rect.w - 10) - tx);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = campHp.wounded ? '#ffd884' : '#8efae0';
    ctx.font = 'bold 13px serif';
    ctx.fillText(campHp.wounded ? '司巫·沈清茗 · 关切诊脉' : '司巫·沈清茗 · 温润展颜', tx, y + 10, tw);

    ctx.fillStyle = '#e4f7ef';
    ctx.font = '11px sans-serif';
    const shenLine = campHp.wounded
      ? '“气血耗损颇重！且坐定容我施针调息，或以山猪鹿肉熬制固本灵汤！”'
      : (campHp.soupBuffActive
        ? '“固本灵汤药力已贯周身，下局护体气血上限 +15%，愿君此行大捷！”'
        : '“气血已然充盈顺畅！若备有山猪肉或鹿肉，可熬一盅固本灵汤护体出猎。”');
    const sLines = wrapChineseLines(ctx, shenLine, tw, 3);
    for (let si = 0; si < sLines.length; si += 1) {
      ctx.fillText(sLines[si], tx, y + 30 + si * 15);
    }

    // 医馆实时气血进度条
    const hpY = y + 84;
    fillRoundRect(ctx, tx, hpY, tw, 15, 7.5, 'rgba(10, 14, 18, 0.94)', campHp.wounded ? '#ff7b6b' : '#6be8c4', 1);
    fillRoundRect(ctx, tx + 1, hpY + 1, Math.max(6, (tw - 2) * clamp(campHp.ratio, 0, 1)), 13, 6.5, campHp.wounded ? '#d93838' : '#32b88c', null, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff9ee';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(
      campHp.wounded
        ? `重创调息 ${campHp.hp}/${campHp.maxHp} (${campHp.etaSec}秒自然满)`
        : (campHp.soupBuffActive ? `气血充盈 ${campHp.hp}/${campHp.maxHp} · 固本+15%` : `气血充盈 ${campHp.hp}/${campHp.maxHp}`),
      tx + tw * 0.5,
      hpY + 7.8,
      tw - 8
    );

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#b6ded0';
    ctx.font = '10px sans-serif';
    ctx.fillText(`行囊兽肉：山猪肉 ×${boarQty} · 鹿肉 ×${deerQty}`, tx, y + 106, tw);
    ctx.restore();

    // 医馆双治愈交互按钮：a) 免费施针调息  b) 兽肉熬制固本灵汤 (+15%气血上限)
    const btnRowY = y + 132;
    const btnGap = 8;
    const btnW = Math.floor((rect.w - 20 - btnGap) * 0.5);
    const herbLineBreak = String.fromCharCode(10);
    drawButton(
      'herb_acupuncture_btn',
      rect.x + 10,
      btnRowY,
      btnW,
      54,
      campHp.wounded
        ? ['请司巫施针调息', '（免费瞬满气血）'].join(herbLineBreak)
        : ['请司巫施针调息', '（气血已满）'].join(herbLineBreak),
      {
        bg: campHp.wounded ? 'rgba(26, 118, 86, 0.96)' : 'rgba(28, 62, 54, 0.92)',
        border: campHp.wounded ? '#ffe28a' : '#6ce0be',
        textColor: '#f6fffb',
        fontSize: 11,
        radius: 9,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.healCampByAcupuncture(save);
          portraitSystem.setGuideState('idle', 0);
          spawnHerbHealParticles(pRect.x + pRect.w * 0.5, pRect.y + pRect.h * 0.45);
          AudioManager.playLayeredSfx('herb_heal');
          showToast(res.message);
        }
      }
    );

    drawButton(
      'herb_soup_btn',
      rect.x + 10 + btnW + btnGap,
      btnRowY,
      btnW,
      54,
      [`熬制固本灵汤（肉×${totalSoupMeat}）`, '满血+下局+15%气血'].join(herbLineBreak),
      {
        bg: totalSoupMeat > 0 ? 'rgba(138, 72, 22, 0.96)' : 'rgba(44, 44, 48, 0.88)',
        border: totalSoupMeat > 0 ? '#ffd875' : '#808892',
        textColor: totalSoupMeat > 0 ? '#fff6dc' : '#b0b8c2',
        fontSize: 11,
        radius: 9,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.brewCampVitalitySoup(save);
          if (res.ok) {
            portraitSystem.setGuideState('idle', 0);
            spawnHerbHealParticles(pRect.x + pRect.w * 0.5, pRect.y + pRect.h * 0.45);
            AudioManager.playLayeredSfx('herb_heal');
          } else {
            AudioManager.play('ui_click');
          }
          showToast(res.message);
        }
      }
    );

    // 翠金治疗粒子与扩散光环动效（施针/熬汤瞬时触发）
    if (ui.herbHealFx && ui.herbHealFx.elapsed < ui.herbHealFx.duration) {
      const fx = ui.herbHealFx;
      const ringP = clamp(fx.elapsed / 0.72, 0, 1);
      ctx.save();
      ctx.strokeStyle = `rgba(116, 245, 210, ${(1 - ringP) * 0.85})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(fx.cx, fx.cy, 18 + ringP * 58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 224, 120, ${(1 - ringP) * 0.72})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(fx.cx, fx.cy, 10 + ringP * 42, 0, Math.PI * 2);
      ctx.stroke();
      const plist = fx.particles || [];
      for (let pi = 0; pi < plist.length; pi += 1) {
        const pt = plist[pi];
        const a = clamp(1 - pt.life / Math.max(0.1, pt.maxLife), 0, 1);
        if (a <= 0.02) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    y += clinicH + 10;

    // 贰 · 医女白芷药圃晨露与《山海本草》八卷
    const hCfg = (allData.dialogues && allData.dialogues.baiZhiHerbarium) || {};
    const entries = hCfg.entries || [];
    const cur = entries[ui.herbBookIdx % Math.max(1, entries.length)] || null;

    fillRoundRect(ctx, rect.x, y, rect.w, 84, 10, 'rgba(24, 38, 34, 0.92)', '#7bdcb5', 1.1);
    drawPortraitCircle(ctx, canvas, 'bai_zhi', rect.x + 34, y + 40, 24, '#7bdcb5');
    ctx.save();
    ctx.fillStyle = '#dff9ee';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const gLines = wrapChineseLines(ctx, hCfg.greeting || '', rect.w - 76, 3);
    for (let i = 0; i < gLines.length; i += 1) {
      ctx.fillText(gLines[i], rect.x + 66, y + 10 + i * 14);
    }
    ctx.restore();

    drawButton('herb_claim_btn', rect.x + 66, y + 54, rect.w - 76, 24, '采收药圃晨露津贴', {
      bg: 'rgba(38, 92, 68, 0.95)',
      border: '#92f2c4',
      fontSize: 12,
      clipRect: rect,
      onTap: () => {
        const res = SaveContract.claimOfflineHerbGarden(save);
        if (res.ok) AudioManager.play('hit_crit');
        showToast(res.message);
      }
    });
    y += 94;

    if (cur) {
      fillRoundRect(ctx, rect.x, y, rect.w, 168, 10, 'rgba(26, 32, 40, 0.94)', 'rgba(220, 188, 120, 0.45)', 1.2);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f6dca0';
      ctx.font = 'bold 14px serif';
      ctx.fillText(`《山海本草》 ${cur.title}（${ui.herbBookIdx + 1}/${entries.length}）`, rect.x + 12, y + 12);
      ctx.fillStyle = '#92f2c4';
      ctx.font = '11px sans-serif';
      ctx.fillText(`产地：${cur.origin}`, rect.x + 12, y + 36);
      ctx.fillStyle = '#ffd479';
      ctx.fillText(`药效：${cur.effect}`, rect.x + 12, y + 54);
      ctx.fillStyle = '#d4dde6';
      ctx.font = '12px sans-serif';
      const lLines = wrapChineseLines(ctx, cur.lore, rect.w - 24, 5);
      for (let i = 0; i < lLines.length; i += 1) {
        ctx.fillText(lLines[i], rect.x + 12, y + 78 + i * 16);
      }
      ctx.restore();
      y += 178;

      const halfW = (rect.w - 10) * 0.5;
      drawButton('herb_prev_btn', rect.x, y, halfW, 30, '上一卷', {
        bg: 'rgba(42, 52, 64, 0.92)',
        border: '#c4b494',
        clipRect: rect,
        onTap: () => {
          ui.herbBookIdx = (ui.herbBookIdx - 1 + entries.length) % entries.length;
        }
      });
      drawButton('herb_next_btn', rect.x + halfW + 10, y, halfW, 30, '下一卷', {
        bg: 'rgba(42, 52, 64, 0.92)',
        border: '#c4b494',
        clipRect: rect,
        onTap: () => {
          ui.herbBookIdx = (ui.herbBookIdx + 1) % entries.length;
        }
      });
      y += 38;
    }

    // 贰 · 本草丹炉炼金（受 ReleaseConfig.MVP_FEATURES.ENABLE_ALCHEMY 门禁控制）
    if (!isMvpFeatureOn('ENABLE_ALCHEMY')) {
      return y;
    }
    const activeCoat = (save.professions && save.professions.alchemy && save.professions.alchemy.activeCoating) || { id: '', name: '', charges: 0 };
    ctx.save();
    ctx.fillStyle = '#92f2c4';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const coatTag = activeCoat.charges > 0 ? `已涂【${activeCoat.name}】余${activeCoat.charges}矢` : '未涂元素附魔膏';
    ctx.fillText(`贰 · 本草丹炉炼金（${coatTag}）`, rect.x + 2, y + 6);
    ctx.restore();
    y += 26;

    if (ui.alchemySession && ui.alchemySession.active) {
      const as = ui.alchemySession;
      fillRoundRect(ctx, rect.x, y, rect.w, 108, 10, 'rgba(26, 42, 38, 0.96)', '#92f2c4', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffe28a';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`八卦丹炉：${as.recipeName}（第${as.phaseIdx + 1}/${as.totalPhases}转 · 稳定${as.stability}%）`, rect.x + 10, y + 10);
      ctx.fillStyle = '#c8f8e4';
      ctx.font = '11px sans-serif';
      const hintTxt = as.neededAction === 'fan' ? '当前药性偏寒，请点【扇风】提丹火！' : '当前炉火偏炽，请点【凝露】镇丹气！';
      ctx.fillText(hintTxt, rect.x + 10, y + 32);
      ctx.restore();

      const halfW = (rect.w - 28) * 0.5;
      drawButton('alchemy_act_fan', rect.x + 10, y + 60, halfW, 34, '扇风提火', {
        bg: as.neededAction === 'fan' ? 'rgba(176, 62, 28, 0.96)' : 'rgba(52, 46, 44, 0.9)',
        border: '#ffd479',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          const r = CampProfessions.actAlchemyCauldron(as, 'fan');
          AudioManager.play(r.matched ? 'hit_crit' : 'hit_meat');
          if (r.completed) {
            const out = CampProfessions.finishAlchemySession(save, as);
            ui.alchemySession = null;
            if (out.ok) SaveContract.persistSave(save);
            showToast(out.message);
          } else {
            showToast(r.message);
          }
        }
      });
      drawButton('alchemy_act_dew', rect.x + 18 + halfW, y + 60, halfW, 34, '凝露镇火', {
        bg: as.neededAction === 'dew' ? 'rgba(34, 108, 128, 0.96)' : 'rgba(42, 48, 56, 0.9)',
        border: '#7ef5dd',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          const r = CampProfessions.actAlchemyCauldron(as, 'dew');
          AudioManager.play(r.matched ? 'hit_crit' : 'hit_meat');
          if (r.completed) {
            const out = CampProfessions.finishAlchemySession(save, as);
            ui.alchemySession = null;
            if (out.ok) SaveContract.persistSave(save);
            showToast(out.message);
          } else {
            showToast(r.message);
          }
        }
      });
      y += 116;
    }

    const alcRecipes = CampProfessions.getAlchemyRecipes();
    for (let i = 0; i < alcRecipes.length; i += 1) {
      const r = alcRecipes[i];
      const haveQty = Math.floor(Number(save.materials && save.materials[r.id]) || 0);
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 8, 'rgba(24, 32, 38, 0.92)', 'rgba(123, 220, 181, 0.42)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f6e4bc';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${r.name}（现有 ${haveQty}）`, rect.x + 10, y + 8);
      ctx.fillStyle = '#aeb9c6';
      ctx.font = '10px sans-serif';
      ctx.fillText(String(r.desc).slice(0, 22), rect.x + 10, y + 27);
      ctx.fillText(`耗猎金${r.costGold}`, rect.x + 10, y + 42);
      ctx.restore();

      drawButton(`alchemy_brew_${r.id}`, rect.x + rect.w - 116, y + 16, 52, 28, '开炉', {
        bg: 'rgba(38, 96, 72, 0.95)',
        border: '#92f2c4',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          const sess = CampProfessions.createAlchemySession(save, r.id);
          if (!sess.ok) {
            showToast(sess.message);
            return;
          }
          ui.alchemySession = sess;
          showToast(`八卦丹炉已启，依寒热交替点按扇风与凝露！`);
        }
      });
      if (r.kind === 'coating') {
        drawButton(`alchemy_coat_${r.id}`, rect.x + rect.w - 60, y + 16, 52, 28, '涂矢', {
          disabled: haveQty <= 0,
          bg: 'rgba(154, 52, 28, 0.95)',
          border: '#ffd479',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            const out = CampProfessions.applyElementalCoating(save, r.id);
            if (out.ok) {
              SaveContract.persistSave(save);
              AudioManager.play('sky_beam');
            }
            showToast(out.message);
          }
        });
      }
      y += 66;
    }

    return y;
  }

  function drawSmithModal(rect, startY) {
    let y = startY;
    fillRoundRect(ctx, rect.x, y, rect.w, 66, 10, 'rgba(38, 28, 22, 0.92)', '#ff9f43', 1.1);
    drawPortraitCircle(ctx, canvas, 'tieshou_laohu', rect.x + 32, y + 33, 22, '#ff9f43');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fae7c2';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`铁手老胡 · 玄铁精粹 ${save.essence || 0}  猎金 ${save.gold}`, rect.x + 62, y + 12);
    ctx.fillStyle = '#d4c3b0';
    ctx.font = '11px sans-serif';
    ctx.fillText('先择词缀再开炉，三锤入赤金火候评定【巧夺天工】', rect.x + 62, y + 34, rect.w - 102);
    ctx.restore();
    drawButton('smith_prob_btn', rect.x + rect.w - 34, y + 8, 26, 24, '？', {
      bg: ui.showSmithProbTable ? 'rgba(164, 96, 24, 0.96)' : 'rgba(34, 42, 54, 0.94)',
      border: '#ffd86b',
      textColor: '#fff6dc',
      fontSize: 12,
      radius: 12,
      clipRect: rect,
      onTap: () => {
        ui.showSmithProbTable = !Boolean(ui.showSmithProbTable);
        AudioManager.play('ui_click');
      }
    });
    y += 74;
    if (ui.showSmithProbTable) {
      y = renderForgeDropRateDisclosure(ctx, rect, y, fillRoundRect);
    }

    // 1. 纯粹铁匠核心功能一：全身披挂修缮 & 闲置拆解（产出玄铁精粹）
    const essCnt = Math.floor(Number(save.materials && save.materials.item_xuantie_essence) || 0);
    const chiselCnt = Math.floor(Number(save.materials && save.materials.item_tiangong_chisel) || 0);
    fillRoundRect(ctx, rect.x, y, rect.w, 66, 9, 'rgba(28, 24, 20, 0.94)', '#D8AE5E', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFE29A';
    ctx.font = 'bold 12px serif';
    ctx.fillText('修缮披挂与凡品拆解（零锻造图纸 · 纯粹刷宝）', rect.x + 10, y + 8);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '10px sans-serif';
    ctx.fillText(`玄铁精粹 ×${essCnt} · 天工凿 ×${chiselCnt}`, rect.x + 10, y + 28);
    ctx.restore();
    drawButton('smith_repair_all_btn', rect.x + rect.w - 142, y + 19, 64, 28, '修缮全身', {
      bg: 'rgba(36, 86, 62, 0.95)',
      border: '#7BDCB5',
      fontSize: 10,
      clipRect: rect,
      onTap: () => {
        const r = PureBlacksmithV2.repairAllEquipment(save);
        if (r.ok) AudioManager.play('smith_hammer');
        showToast(r.message);
      }
    });
    drawButton('smith_salvage_btn', rect.x + rect.w - 72, y + 19, 64, 28, '拆解精粹', {
      bg: 'rgba(138, 52, 26, 0.95)',
      border: '#FFD479',
      fontSize: 10,
      clipRect: rect,
      onTap: () => {
        const r = PureBlacksmithV2.salvageBagItemForEssence(save);
        if (r.ok) AudioManager.play('smith_hammer');
        showToast(r.message);
      }
    });
    y += 74;

    // 2. 纯粹铁匠核心功能二：【神炉注灵】（每境首通第一幕赠 1 次，白装点化为高四级 3~6 词缀黄装）
    const imbueLeft = PureBlacksmithV2.getAvailableImbueCharges(save);
    fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(38, 22, 24, 0.95)', imbueLeft > 0 ? '#FFD84D' : 'rgba(148, 132, 118, 0.45)', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFE49E';
    ctx.font = 'bold 12px serif';
    ctx.fillText(`【神炉注灵】· 本境剩余次数：${imbueLeft}`, rect.x + 10, y + 8);
    ctx.fillStyle = '#B8C4D4';
    ctx.font = '10px sans-serif';
    ctx.fillText('将行囊白色底材点化为角色等级加四的亮金黄装', rect.x + 10, y + 29, rect.w - 94);
    ctx.restore();
    drawButton('smith_imbue_white_btn', rect.x + rect.w - 78, y + 16, 68, 28, '神炉注灵', {
      disabled: imbueLeft <= 0,
      bg: 'rgba(164, 58, 24, 0.96)',
      border: '#FFD84D',
      fontSize: 11,
      clipRect: rect,
      onTap: () => {
        const r = PureBlacksmithV2.imbueWhiteEquipmentToRare(save);
        if (r.ok) AudioManager.play('sky_beam');
        showToast(r.message);
      }
    });
    y += 68;

    // 第四幕【碎魂神炉】敲碎魔石快捷台
    const curRealm = ['normal', 'nightmare', 'hell'].includes(save.difficulty) ? save.difficulty : 'normal';
    const sfUnlocked = Boolean(save.progression && save.progression.soulforgeUnlockedByRealm && save.progression.soulforgeUnlockedByRealm[curRealm]);
    const sfSmashed = Boolean(save.progression && save.progression.soulforgeSmashedByRealm && save.progression.soulforgeSmashedByRealm[curRealm]);
    if (sfUnlocked && !sfSmashed) {
      fillRoundRect(ctx, rect.x, y, rect.w, 56, 9, 'rgba(58, 18, 16, 0.96)', '#FF8C42', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFD875';
      ctx.font = 'bold 12px serif';
      ctx.fillText('【碎魂神炉】敲碎魔石（绝境首敲必爆双完美宝石与天工凿）', rect.x + 10, y + 10, rect.w - 94);
      ctx.restore();
      drawButton('smith_smash_soulforge_btn', rect.x + rect.w - 78, y + 14, 68, 28, '重锤碎石', {
        bg: 'rgba(182, 42, 24, 0.96)',
        border: '#FFE28A',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          const r = CampaignFourActsV2.smashSoulforgeStone(save);
          if (r.ok) {
            SaveContract.persistSave(save);
            AudioManager.play('sky_beam');
          }
          showToast(r.message);
        }
      });
      y += 64;
    }

    // 3. 纯粹铁匠核心功能三：严苛三部位打孔与五阶宝石镶嵌（仅头冠、身甲、正手弓弩限 1 孔；副手箭袋与其余六部位锁死 0 孔）
    fillRoundRect(ctx, rect.x, y, rect.w, 24, 6, 'rgba(20, 24, 32, 0.92)', 'rgba(216, 174, 94, 0.45)', 1);
    ctx.save();
    ctx.fillStyle = '#E8C57B';
    ctx.font = 'bold 10.5px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('严苛三部位打孔镶嵌（仅头冠/身甲/正手弓限1孔 · 箭袋与首饰禁打孔）', rect.x + 8, y + 12.2, rect.w - 16);
    ctx.restore();
    y += 30;

    const threeSlots = [
      { slot: 'mainHand', label: '正手弓弩' },
      { slot: 'head', label: '头部冠胄' },
      { slot: 'chest', label: '胸部身甲' }
    ];
    const matsNow = save.materials || {};
    const firstGemKey = Object.keys(matsNow).find((k) => /^gem_[a-z]+_t[1-5]$/.test(k) && matsNow[k] > 0) || '';
    for (let si = 0; si < threeSlots.length; si += 1) {
      const sp = threeSlots[si];
      const eqIt = save.equipped && save.equipped[sp.slot];
      const hasHole = Boolean(eqIt && (Number(eqIt.sockets) || 0) >= 1);
      const hasGem = Boolean(eqIt && ((Array.isArray(eqIt.socketedGems) && eqIt.socketedGems.length > 0) || eqIt.socketedGem));
      fillRoundRect(ctx, rect.x, y, rect.w, 54, 8, 'rgba(24, 28, 36, 0.92)', hasHole ? '#FFD86B' : 'rgba(130, 138, 152, 0.38)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = eqIt ? '#FFF2D2' : '#8A94A4';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`${sp.label}：${eqIt ? eqIt.name : '未穿戴'}`, rect.x + 10, y + 8, rect.w - 150);
      ctx.fillStyle = '#9EC4D8';
      ctx.font = '9.5px sans-serif';
      const sockDesc = !eqIt ? '请先披挂对应部位装备' : (hasGem ? `已镶：${eqIt.socketedGem ? eqIt.socketedGem.name : eqIt.socketedGems[0].name}` : (hasHole ? '已开1孔（待镶宝石）' : '未打孔（限打1孔）'));
      ctx.fillText(sockDesc, rect.x + 10, y + 28, rect.w - 150);
      ctx.restore();

      drawButton(`smith_punch_${sp.slot}`, rect.x + rect.w - 134, y + 13, 60, 28, hasHole ? '已开孔' : '打1孔', {
        disabled: !eqIt || hasHole,
        bg: 'rgba(148, 62, 28, 0.95)',
        border: '#FFD479',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          const r = PureBlacksmithV2.punchSocketOnItem(save, { slot: sp.slot });
          if (r.ok) AudioManager.play('smith_hammer');
          showToast(r.message);
        }
      });
      drawButton(`smith_inlay_${sp.slot}`, rect.x + rect.w - 68, y + 13, 60, 28, hasGem ? '已镶满' : '镶宝石', {
        disabled: !eqIt || !hasHole || hasGem || !firstGemKey,
        bg: 'rgba(38, 92, 118, 0.95)',
        border: '#7ED8FF',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          const r = PureBlacksmithV2.socketGemIntoItem(save, { slot: sp.slot }, firstGemKey);
          if (r.ok) AudioManager.play('sky_beam');
          showToast(r.message);
        }
      });
      y += 60;
    }

    // 灵脉挖矿（受 ReleaseConfig.MVP_FEATURES.ENABLE_MINING 门禁控制）
    if (isMvpFeatureOn('ENABLE_MINING')) {
    const prMine = CampProfessions.ensureProfessionsState(save).mining;
    const ironOre = Math.floor(Number(save.materials && save.materials.ore_cold_iron) || 0);
    const copperOre = Math.floor(Number(save.materials && save.materials.ore_crimson_copper) || 0);
    const meteorOre = Math.floor(Number(save.materials && save.materials.ore_buzhou_meteor) || 0);

    fillRoundRect(ctx, rect.x, y, rect.w, 56, 9, 'rgba(34, 28, 42, 0.94)', '#bd93f9', 1.1);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = 'bold 12px serif';
    ctx.fillText(`灵脉挖矿 · 精力 ${prMine.dailyStamina}/${prMine.maxDailyStamina}`, rect.x + 10, y + 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px sans-serif';
    ctx.fillText(`寒铁 ${ironOre} · 赤铜 ${copperOre} · 不周陨铁 ${meteorOre}`, rect.x + 10, y + 29);
    ctx.restore();
    drawButton('start_mining_btn', rect.x + rect.w - 134, y + 14, 62, 28, '下矿凿石', {
      bg: 'rgba(128, 52, 168, 0.95)',
      border: '#e9d5ff',
      fontSize: 11,
      clipRect: rect,
      onTap: () => {
        const s = CampProfessions.createMiningSession(save);
        if (!s.ok) {
          showToast(s.message);
          return;
        }
        SaveContract.persistSave(save);
        ui.miningSession = s;
      }
    });
    drawButton('craft_meteor_arrow_btn', rect.x + rect.w - 68, y + 14, 60, 28, '陨铁箭', {
      bg: 'rgba(148, 62, 28, 0.94)',
      border: '#ffd479',
      fontSize: 11,
      clipRect: rect,
      onTap: () => {
        const out = CampProfessions.craftMeteorPierceArrows(save, 1);
        if (out.ok) {
          SaveContract.persistSave(save);
          AudioManager.play('hit_crit');
        }
        showToast(out.message);
      }
    });
    y += 64;

    if (ui.miningSession && ui.miningSession.active) {
      const ms = ui.miningSession;
      fillRoundRect(ctx, rect.x, y, rect.w, 168, 10, 'rgba(26, 22, 34, 0.96)', '#bd93f9', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd479';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`九宫灵脉裂隙 · 余时 ${Math.ceil(ms.timeLeftSec)}秒 · 暴击 ${ms.critHits}次`, rect.x + 10, y + 8);
      ctx.restore();
      const cellGap = 6;
      const cellW = (rect.w - 20 - cellGap * 2) / 3;
      const cellH = 34;
      for (let ci = 0; ci < 9; ci += 1) {
        const cell = ms.cells[ci];
        const col = ci % 3;
        const row = Math.floor(ci / 3);
        const cx = rect.x + 10 + col * (cellW + cellGap);
        const cy = y + 32 + row * (cellH + 6);
        const label = cell.kind === 'empty' ? '岩壁' : cell.oreName;
        drawButton(`mine_cell_${ci}`, cx, cy, cellW, cellH, label, {
          bg: cell.kind === 'mole' ? 'rgba(156, 36, 36, 0.95)' : (cell.kind === 'ore' ? 'rgba(54, 42, 86, 0.95)' : 'rgba(30, 34, 40, 0.85)'),
          border: cell.kind === 'empty' ? '#58606c' : cell.color,
          fontSize: 10,
          clipRect: rect,
          onTap: () => {
            const r = CampProfessions.tapMiningCell(ms, ci);
            if (r.ok) AudioManager.play(r.kind === 'mole' ? 'boss_roar' : (r.isCrit ? 'sky_beam' : 'hit_meat'));
            showToast(r.message);
            if (ms.finished) {
              const fin = CampProfessions.finishMiningSession(save, ms);
              ui.miningSession = null;
              SaveContract.persistSave(save);
              showToast(fin.message);
            }
          }
        });
      }
      drawButton('finish_mining_now', rect.x + rect.w - 78, y + 4, 68, 22, '立即收镐', {
        bg: 'rgba(64, 52, 44, 0.92)',
        border: '#c4b090',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          const fin = CampProfessions.finishMiningSession(save, ms);
          ui.miningSession = null;
          SaveContract.persistSave(save);
          showToast(fin.message);
        }
      });
      y += 176;
    }
    }

    // 词缀偏向三选一
    const afW = (rect.w - 12) / 3;
    for (let i = 0; i < FORGE_AFFIX_KEYS.length; i += 1) {
      const k = FORGE_AFFIX_KEYS[i];
      const prof = CampMinigames.FORGE_AFFIX_PROFILES[k];
      const active = ui.forgeAffixKey === k;
      drawButton(`forge_affix_${k}`, rect.x + i * (afW + 6), y, afW, 26, prof.label, {
        bg: active ? 'rgba(154, 62, 26, 0.95)' : 'rgba(34, 38, 46, 0.9)',
        border: active ? '#ffd479' : '#7c828c',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          ui.forgeAffixKey = k;
          if (ui.forgeGame && ui.forgeGame.active) {
            ui.forgeGame.affixKey = k;
          }
        }
      });
    }
    y += 34;

    // 炉火百炼实时三锤面板
    if (ui.forgeGame && ui.forgeGame.active) {
      const fg = ui.forgeGame;
      fillRoundRect(ctx, rect.x, y, rect.w, 108, 10, 'rgba(46, 24, 18, 0.96)', '#ffd479', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd479';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`炉火百炼 · 已落锤 ${fg.strikes.length}/${fg.maxStrikes}`, rect.x + 12, y + 10);
      ctx.restore();

      const barX = rect.x + 12;
      const barY = y + 36;
      const barW = rect.w - 24;
      fillRoundRect(ctx, barX, barY, barW, 20, 6, 'rgba(18, 14, 12, 0.9)', '#948270', 1);
      ctx.fillStyle = 'rgba(255, 198, 66, 0.45)';
      ctx.fillRect(barX + barW * (fg.sweetMin / 100), barY + 1, barW * ((fg.sweetMax - fg.sweetMin) / 100), 18);
      const curX = barX + barW * (fg.cursor / 100);
      ctx.fillStyle = '#fff5d6';
      ctx.fillRect(curX - 3, barY - 2, 6, 24);

      const halfW = (rect.w - 30) * 0.5;
      drawButton('forge_strike_btn', rect.x + 12, y + 68, halfW, 28, '落锤锻打', {
        bg: 'rgba(176, 54, 28, 0.95)',
        border: '#ffd479',
        fontSize: 13,
        clipRect: rect,
        onTap: () => {
          if (!ui.forgeGame || !ui.forgeGame.active) return;
          AudioManager.play('hit_meat');
          const out = CampMinigames.strikeForgeHammer(ui.forgeGame);
          if (!out) return;
          if (out.completed) {
            ui.forgeGame = null;
            const res = out.mode === 'temper'
              ? CampMinigames.temperBagEquipment(save, out.targetId, out)
              : SaveContract.craftFromBlueprint(save, out.targetId, out);
            if (res && res.ok) {
              AudioManager.play(out.grade === 'master' ? 'sky_beam' : 'hit_crit');
            }
            showToast(res ? `${out.summaryText} ${res.message}` : out.summaryText);
          }
        }
      });
      drawButton('forge_skip_btn', rect.x + 18 + halfW, y + 68, halfW, 28, '跳过保底出炉', {
        bg: 'rgba(64, 62, 60, 0.92)',
        border: '#b8b0a0',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          if (!ui.forgeGame || !ui.forgeGame.active) return;
          const curForge = ui.forgeGame;
          ui.forgeGame = null;
          const out = CampMinigames.skipForgeGame(curForge);
          if (!out) return;
          const res = out.mode === 'temper'
            ? CampMinigames.temperBagEquipment(save, out.targetId, out)
            : SaveContract.craftFromBlueprint(save, out.targetId, out);
          showToast(res ? res.message : out.summaryText);
        }
      });
      y += 116;
    }

    return y;
  }

  function drawKunlunCubeModal(rect, startY) {
    let y = startY;
    const cube = KunlunCubeSystem.ensureKunlunCubeState(save);
    fillRoundRect(ctx, rect.x, y, rect.w, 54, 10, 'rgba(18, 22, 28, 0.95)', '#D8AE5E', 1.3);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFE29A';
    ctx.font = 'bold 12.5px serif';
    ctx.fillText('上古炼器圣物 · 昆仑乾坤炉（三乘四共十二格洞天）', rect.x + 10, y + 8);
    ctx.fillStyle = '#A8B6C8';
    ctx.font = '10px sans-serif';
    ctx.fillText('零药水配方：宝石升阶、首饰互易、单抗扳指、六骷洗练、无损退孔与开流波秘境', rect.x + 10, y + 29, rect.w - 20);
    ctx.restore();
    y += 62;

    // 3×4 共 12 格青铜错金独立储物凹槽展示
    const cellSize = 34;
    const gridW = 3 * cellSize + 8;
    const gridX = rect.x + Math.round((rect.w - gridW) * 0.5);
    fillRoundRect(ctx, gridX - 6, y, gridW + 12, 4 * cellSize + 16, 8, 'rgba(12, 13, 16, 0.96)', '#C99A45', 1.2);
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const cx = gridX + c * (cellSize + 4);
        const cy = y + 6 + r * (cellSize + 2);
        fillRoundRect(ctx, cx, cy, cellSize, cellSize, 4, '#090A0E', 'rgba(216, 174, 94, 0.35)', 1);
      }
    }
    y += 4 * cellSize + 24;

    const recipes = [
      { id: 'cube_gem_up', title: '三同阶宝石升一阶', sub: '碎裂至完美五阶递进', fn: () => KunlunCubeSystem.transmuteUpgradeGems(save) },
      { id: 'cube_jwl_amu', title: '三魔法戒合炼魔法佩', sub: '物等取角色等级四分之三', fn: () => KunlunCubeSystem.transmuteMagicJewelrySwap(save, 'ring_to_amulet') },
      { id: 'cube_jwl_ring', title: '三魔法佩合炼魔法戒', sub: '双向互易盘活闲置蓝装', fn: () => KunlunCubeSystem.transmuteMagicJewelrySwap(save, 'amulet_to_ring') },
      { id: 'cube_res_ring', title: '魔法戒加完美玉炼单抗戒', sub: '必出二十一至三十单系抗性', fn: () => KunlunCubeSystem.transmutePrismaticSingleResistRing(save) },
      { id: 'cube_reroll_rare', title: '六完美骷髅重塑黄装', sub: '保留同底材重随三至六词缀', fn: () => KunlunCubeSystem.transmuteRerollRareWithSkulls(save) },
      { id: 'cube_unsocket', title: '回城符加碎裂玉无损退孔', sub: '化去旧宝石腾空已凿凹槽', fn: () => KunlunCubeSystem.transmuteUnsocketEquipment(save) },
      { id: 'cube_open_kui', title: '雷兽残骨合破界符册开秘境', sub: '通关本境第四幕后开启【流波夔牛谷】', fn: () => KunlunCubeSystem.transmuteOpenKuiOxPortal(save) }
    ];
    for (let ri = 0; ri < recipes.length; ri += 1) {
      const rc = recipes[ri];
      fillRoundRect(ctx, rect.x, y, rect.w, 48, 8, 'rgba(24, 26, 34, 0.94)', rc.id === 'cube_open_kui' && cube.kuiOxPortalOpen ? '#FF6B57' : 'rgba(216, 174, 94, 0.42)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFE49E';
      ctx.font = 'bold 11px serif';
      ctx.fillText(rc.title, rect.x + 10, y + 7, rect.w - 88);
      ctx.fillStyle = '#9EB0C2';
      ctx.font = '9.5px sans-serif';
      ctx.fillText(rc.sub, rect.x + 10, y + 26, rect.w - 88);
      ctx.restore();
      drawButton(rc.id, rect.x + rect.w - 72, y + 10, 62, 28, '开炉炼化', {
        bg: rc.id === 'cube_open_kui' ? 'rgba(164, 34, 30, 0.96)' : 'rgba(142, 78, 22, 0.95)',
        border: '#FFD86B',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          const out = rc.fn();
          if (out.ok) AudioManager.play('sky_beam');
          showToast(out.message);
        }
      });
      y += 54;
    }
    return y;
  }

  function drawGhostMerchantModal(rect, startY) {
    let y = startY;
    const gm = GhostMerchantSystem.ensureGhostMerchantState(save);
    fillRoundRect(ctx, rect.x, y, rect.w, 64, 10, 'rgba(22, 18, 28, 0.95)', '#D8AE5E', 1.3);
    drawPortraitCircle(ctx, canvas, 'lu_qingzhou', rect.x + 30, y + 32, 20, '#FFD479');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFE29A';
    ctx.font = 'bold 12px serif';
    ctx.fillText(`鬼市盲匠·陆千金 · 随身铜钱 ${save.gold || 0} 文`, rect.x + 58, y + 8, rect.w - 102);
    ctx.fillStyle = '#B8C4D4';
    ctx.font = '9.5px sans-serif';
    ctx.fillText('首饰常驻免刷新税 · 寻珍率对盲选无效 · 回收单件封顶三万五千文', rect.x + 58, y + 28, rect.w - 102);
    ctx.restore();

    drawButton('ghost_merchant_prob_btn', rect.x + rect.w - 36, y + 8, 28, 24, '？', {
      bg: ui.showGhostProbPopup ? 'rgba(164, 96, 24, 0.96)' : 'rgba(38, 44, 58, 0.94)',
      border: '#FFD86B',
      fontSize: 12,
      radius: 12,
      clipRect: rect,
      onTap: () => {
        ui.showGhostProbPopup = !Boolean(ui.showGhostProbPopup);
        AudioManager.play('ui_click');
      }
    });
    y += 72;

    if (ui.showGhostProbPopup) {
      fillRoundRect(ctx, rect.x, y, rect.w, 86, 8, 'rgba(14, 16, 22, 0.97)', '#FFD86B', 1.2);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFE49E';
      ctx.font = 'bold 10.5px serif';
      ctx.fillText('鬼市盲选品质与底材升阶公示（公开透明）：', rect.x + 10, y + 7);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '9.5px sans-serif';
      ctx.fillText('品质：魔法蓝装 86.0% · 亮金黄装 12.0% · 基础绿色套装 1.5%(不含夔王套) · 暗金传奇 0.5%', rect.x + 10, y + 26, rect.w - 20);
      ctx.fillText('底材闸门：凡品底材 70.0% · 百炼底材 25.0% · 天工底材锁死 5.0%', rect.x + 10, y + 44, rect.w - 20);
      ctx.fillText('防刷铁锁：未满30级暗金率按等级折算；已持有同名暗金自动化为双倍耐久亮金黄装', rect.x + 10, y + 62, rect.w - 20);
      ctx.restore();
      y += 94;
    }

    const refLabel = gm.freeRefreshAvailable ? '回营免费换货' : `换一批(${GhostMerchantSystem.TOWN_REFRESH_TAX}文)`;
    drawButton('ghost_merchant_refresh_btn', rect.x, y, rect.w, 30, refLabel, {
      bg: gm.freeRefreshAvailable ? 'rgba(34, 96, 68, 0.95)' : 'rgba(62, 46, 88, 0.94)',
      border: '#FFD86B',
      fontSize: 11,
      clipRect: rect,
      onTap: () => {
        const r = GhostMerchantSystem.refreshGhostMerchantShelf(save);
        if (r.ok) AudioManager.play('ui_click');
        showToast(r.message);
      }
    });
    y += 38;

    for (let si = 0; si < gm.shelf.length; si += 1) {
      const entry = gm.shelf[si];
      fillRoundRect(ctx, rect.x, y, rect.w, 52, 8, 'rgba(24, 26, 34, 0.94)', entry.isFixedJewelry ? '#FFD86B' : 'rgba(148, 160, 178, 0.42)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = entry.soldOut ? '#7A8494' : '#FFF2D2';
      ctx.font = 'bold 11.5px serif';
      ctx.fillText(`${entry.name}${entry.isFixedJewelry ? '（常驻免税）' : ''}`, rect.x + 10, y + 8, rect.w - 98);
      ctx.fillStyle = '#F3CF7A';
      ctx.font = '10px sans-serif';
      ctx.fillText(`一口价：铜钱 ${entry.price} 文`, rect.x + 10, y + 29);
      ctx.restore();

      drawButton(`ghost_buy_${si}`, rect.x + rect.w - 78, y + 12, 68, 28, entry.soldOut ? '已售罄' : '盲选开匣', {
        disabled: entry.soldOut || (save.gold || 0) < entry.price,
        bg: 'rgba(154, 58, 24, 0.96)',
        border: '#FFD86B',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          const r = GhostMerchantSystem.blindSelectPurchase(save, si);
          if (r.ok) AudioManager.play('sky_beam');
          showToast(r.message);
        }
      });
      y += 58;
    }
    return y;
  }

  function drawFisheryModal(rect, startY) {
    let y = startY;
    const fCfg = (allData.dialogues && allData.dialogues.riverFisherFishery) || {};

    fillRoundRect(ctx, rect.x, y, rect.w, 72, 10, 'rgba(22, 34, 46, 0.92)', '#63b3ed', 1.1);
    drawPortraitCircle(ctx, canvas, 'river_fisher', rect.x + 34, y + 36, 24, '#63b3ed');
    ctx.save();
    ctx.fillStyle = '#d8eefc';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const gLines = wrapChineseLines(ctx, fCfg.greeting || '', rect.w - 76, 4);
    for (let i = 0; i < gLines.length; i += 1) {
      ctx.fillText(gLines[i], rect.x + 66, y + 10 + i * 14);
    }
    ctx.restore();
    y += 80;

    // 零 · 古渡垂钓（碧波溜鱼条：按住拉线、松开泄力，保持绿区满两秒半起竿得灵鱼与伴生灵珠）
    fillRoundRect(ctx, rect.x, y, rect.w, 50, 9, 'rgba(20, 42, 54, 0.94)', '#4fd1c5', 1.1);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#b2f5ea';
    ctx.font = 'bold 12px serif';
    ctx.fillText('零 · 古渡垂钓（灵鱼入御膳 · 伴生灵珠入护身符）', rect.x + 10, y + 25);
    ctx.restore();
    drawButton('start_fishing_btn', rect.x + rect.w - 76, y + 11, 66, 28, '抛竿垂钓', {
      bg: 'rgba(28, 108, 122, 0.96)',
      border: '#81e6d9',
      fontSize: 11,
      clipRect: rect,
      onTap: () => {
        const fSess = CampProfessions.createFishingSession(save);
        if (!fSess.ok) {
          showToast(fSess.message);
          return;
        }
        ui.fishingSession = fSess;
        showToast('鱼漂入水起波纹，按住拉线稳在绿区满两秒半起竿！');
      }
    });
    y += 58;

    if (ui.fishingSession && ui.fishingSession.active) {
      const fs = ui.fishingSession;
      fillRoundRect(ctx, rect.x, y, rect.w, 104, 10, 'rgba(18, 36, 48, 0.96)', '#4fd1c5', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#81e6d9';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`碧波溜鱼条 · 进度 ${fs.holdProgressSec.toFixed(1)}/${fs.holdTargetSec}秒 · 余${Math.ceil(fs.timeLeftSec)}秒`, rect.x + 10, y + 8);
      const bx = rect.x + 10;
      const bw = rect.w - 20;
      fillRoundRect(ctx, bx, y + 32, bw, 18, 6, 'rgba(12, 20, 28, 0.92)', '#63b3ed', 1);
      const gx = bx + bw * clamp((fs.zoneCenter - fs.zoneHalfWidth) / 100, 0, 1);
      const gw = bw * clamp((fs.zoneHalfWidth * 2) / 100, 0.08, 0.8);
      ctx.fillStyle = 'rgba(72, 219, 152, 0.55)';
      ctx.fillRect(gx, y + 33, gw, 16);
      const bobX = bx + bw * clamp(fs.bobberPos / 100, 0.02, 0.98);
      ctx.fillStyle = '#ffe58f';
      ctx.fillRect(bobX - 4, y + 29, 8, 24);
      ctx.restore();

      const halfW = (rect.w - 28) * 0.5;
      drawButton('fish_reel_toggle', rect.x + 10, y + 64, halfW, 28, fs.holding ? '松开泄力' : '拉线提竿', {
        bg: fs.holding ? 'rgba(164, 72, 28, 0.96)' : 'rgba(28, 118, 102, 0.96)',
        border: '#ffe28a',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          fs.holding = !fs.holding;
        }
      });
      drawButton('fish_golden_hook', rect.x + 18 + halfW, y + 64, halfW, 28, '龙涎金钩必中', {
        bg: 'rgba(154, 96, 22, 0.95)',
        border: '#ffd479',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          CampProfessions.claimFishingGoldenHook(save, fs, {}, (r) => {
            ui.fishingSession = null;
            if (r.ok) {
              SaveContract.persistSave(save);
              AudioManager.play('sky_beam');
            }
            showToast(r.message);
          });
        }
      });
      y += 112;
    }

    // 跨游灵饵秘方（写入 guofeng_matrix_save_v1）
    ctx.save();
    ctx.fillStyle = '#90cdf4';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('壹 · 揉制跨游特产灵饵（封入矩阵共享鱼篓）', rect.x + 2, y);
    ctx.restore();
    y += 20;

    const baitRecipes = fCfg.baitRecipes || [];
    for (let i = 0; i < baitRecipes.length; i += 1) {
      const r = baitRecipes[i];
      const haveQty = Number(save.materials && save.materials[r.costItemId]) || 0;
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(24, 34, 44, 0.92)', 'rgba(99, 179, 237, 0.42)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8e6c2';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${r.outputName} ×${r.outputQty}`, rect.x + 10, y + 9);
      ctx.fillStyle = '#a8c6dc';
      ctx.font = '10px sans-serif';
      ctx.fillText(`耗${r.costItemName}×${r.costQty}（现存${haveQty}份）`, rect.x + 10, y + 30);
      ctx.restore();

      drawButton(`craft_bait_${r.id}`, rect.x + rect.w - 78, y + 16, 68, 28, '揉饵封篓', {
        bg: 'rgba(34, 86, 122, 0.95)',
        border: '#90cdf4',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.craftAndDepositRiverBait(save, r.id);
          if (res.ok) AudioManager.play('sky_beam');
          showToast(res.message);
        }
      });
      y += 68;
    }

    // 行军鱼干增益配方
    ctx.save();
    ctx.fillStyle = '#f6dca0';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('贰 · 炙烤行军鱼干（下一局茶韵增益）', rect.x + 2, y);
    ctx.restore();
    y += 20;

    const jerkyRecipes = fCfg.jerkyRecipes || [];
    for (let i = 0; i < jerkyRecipes.length; i += 1) {
      const r = jerkyRecipes[i];
      const haveQty = Number(save.materials && save.materials[r.costItemId]) || 0;
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(28, 32, 40, 0.92)', 'rgba(230, 190, 116, 0.35)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#fae7c2';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(r.name, rect.x + 10, y + 8);
      ctx.fillStyle = '#c4cdd6';
      ctx.font = '10px sans-serif';
      ctx.fillText(`耗${r.costItemName}×${r.costQty}（现存${haveQty}）`, rect.x + 10, y + 26);
      const bLines = wrapChineseLines(ctx, r.buffDesc, rect.w - 92, 1);
      if (bLines[0]) ctx.fillText(bLines[0], rect.x + 10, y + 41);
      ctx.restore();

      drawButton(`jerky_${r.id}`, rect.x + rect.w - 74, y + 16, 64, 28, '炙烤', {
        bg: 'rgba(136, 56, 30, 0.95)',
        border: '#f0c478',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.exchangeFishJerkyBuff(save, r.id);
          if (res.ok) AudioManager.play('hit_crit');
          showToast(res.message);
        }
      });
      y += 68;
    }

    // 矩阵共享鱼篓与冰窖实时清单
    const matrixList = SaveContract.loadMatrixIceCellar();
    fillRoundRect(ctx, rect.x, y, rect.w, 34 + Math.max(1, matrixList.length) * 18, 9, 'rgba(18, 26, 36, 0.92)', 'rgba(124, 196, 250, 0.38)', 1);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#90cdf4';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`跨游共享存储库（共${matrixList.length}类封存物）`, rect.x + 10, y + 8);
    ctx.fillStyle = '#d4e2ee';
    ctx.font = '11px sans-serif';
    if (matrixList.length === 0) {
      ctx.fillText('尚无封存山珍或灵饵，可揉饵或赴御膳冰窖存入。', rect.x + 10, y + 26);
    } else {
      for (let i = 0; i < matrixList.length; i += 1) {
        const row = matrixList[i];
        ctx.fillText(`· ${row.name} ×${row.qty}`, rect.x + 10, y + 26 + i * 18);
      }
    }
    ctx.restore();
    y += 42 + Math.max(1, matrixList.length) * 18;

    return y;
  }

  function drawShopModal(rect, startY) {
    let y = startY;

    // 顶部五页签（解兽卖肉 / 御膳灶台 / 白鹤药篓 / 杂货军械 / 御膳冰窖）
    const tabGap = 4;
    const tabW = (rect.w - tabGap * (SHOP_TABS.length - 1)) / SHOP_TABS.length;
    for (let i = 0; i < SHOP_TABS.length; i += 1) {
      const tb = SHOP_TABS[i];
      const active = ui.shopTab === tb.key;
      drawButton(`shop_tab_${tb.key}`, rect.x + i * (tabW + tabGap), y, tabW, 28, tb.label, {
        bg: active ? 'rgba(148, 48, 30, 0.95)' : 'rgba(30, 36, 44, 0.9)',
        border: active ? '#ffd479' : '#7b8490',
        fontSize: 10,
        clipRect: rect,
        onTap: () => {
          ui.shopTab = tb.key;
          ui.dissectGame = null;
          ui.cookingSession = null;
          ui.modalScrollY = 0;
        }
      });
    }
    y += 36;

    const prices = (allData.equipment && allData.equipment.lootPrices) || {};

    if (ui.shopTab === 'cooking') {
      const prCook = CampProfessions.ensureProfessionsState(save).cooking;
      const tastedCnt = Object.keys(prCook.firstTastedDishes || {}).length;
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(42, 28, 22, 0.94)', '#f6ad55', 1.1);
      drawPortraitCircle(ctx, canvas, 'zheng_paoding', rect.x + 30, y + 30, 21, '#f6ad55');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffe599';
      ctx.font = 'bold 12px serif';
      ctx.fillText(`郑庖丁 · 御膳烹饪（首尝极品 ${tastedCnt}/4 道）`, rect.x + 58, y + 10);
      ctx.fillStyle = '#d4c3b0';
      ctx.font = '10px sans-serif';
      ctx.fillText('连护三局全抗专克凶兽荒神负抗，首尝极品永久加十气血', rect.x + 58, y + 32);
      ctx.restore();
      y += 68;

      if (ui.cookingSession && ui.cookingSession.active) {
        const cs = ui.cookingSession;
        fillRoundRect(ctx, rect.x, y, rect.w, 108, 10, 'rgba(48, 26, 18, 0.96)', '#ffd479', 1.4);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#ffd479';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`御膳灶台：${cs.dishName} · 进度 ${Math.round(cs.progress)}% · 火温 ${Math.round(cs.heat)}`, rect.x + 10, y + 8);
        const bx = rect.x + 10;
        const bw = rect.w - 20;
        fillRoundRect(ctx, bx, y + 32, bw, 16, 5, 'rgba(18, 14, 12, 0.92)', '#948270', 1);
        ctx.fillStyle = 'rgba(255, 200, 68, 0.50)';
        ctx.fillRect(bx + bw * (cs.sweetMin / 100), y + 33, bw * ((cs.sweetMax - cs.sweetMin) / 100), 14);
        ctx.fillStyle = '#fff5d6';
        ctx.fillRect(bx + bw * clamp(cs.heat / 100, 0.02, 0.98) - 3, y + 30, 6, 20);
        ctx.restore();

        const halfW = (rect.w - 28) * 0.5;
        drawButton('cook_fan_btn', rect.x + 10, y + 64, halfW, 30, '扇锤添火', {
          bg: 'rgba(176, 58, 26, 0.96)',
          border: '#ffd479',
          fontSize: 12,
          clipRect: rect,
          onTap: () => {
            CampProfessions.fanCookingFire(cs, 16);
            AudioManager.play('hit_meat');
          }
        });
        drawButton('cook_finish_btn', rect.x + 18 + halfW, y + 64, halfW, 30, '颠勺出锅', {
          bg: 'rgba(42, 106, 72, 0.95)',
          border: '#92f2c4',
          fontSize: 12,
          clipRect: rect,
          onTap: () => {
            const out = CampProfessions.finishCookingSession(save, cs);
            ui.cookingSession = null;
            if (out.ok) {
              SaveContract.persistSave(save);
              AudioManager.play('sky_beam');
            }
            showToast(out.message);
          }
        });
        y += 116;
      }

      const dishes = CampProfessions.getCookingRecipes();
      for (let i = 0; i < dishes.length; i += 1) {
        const d = dishes[i];
        const haveQty = Math.floor(Number(save.materials && save.materials[d.id]) || 0);
        const tasted = Boolean(prCook.firstTastedDishes && prCook.firstTastedDishes[d.id]);
        fillRoundRect(ctx, rect.x, y, rect.w, 64, 9, 'rgba(26, 32, 40, 0.92)', tasted ? '#7bdcb5' : 'rgba(246, 173, 85, 0.45)', 1);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#ffe599';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${d.name}（现有${haveQty}）${tasted ? '·已品极品' : ''}`, rect.x + 10, y + 8);
        ctx.fillStyle = '#b4c4d4';
        ctx.font = '10px sans-serif';
        ctx.fillText(`全抗+${d.resistBonus}% · 气血+${d.tempMaxHpBonus} · 连护${d.durationRounds}局`, rect.x + 10, y + 28);
        ctx.restore();

        drawButton(`cook_start_${d.id}`, rect.x + rect.w - 116, y + 18, 52, 28, '烹制', {
          bg: 'rgba(154, 58, 28, 0.95)',
          border: '#ffd479',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            const s = CampProfessions.createCookingSession(save, d.id);
            if (!s.ok) {
              showToast(s.message);
              return;
            }
            ui.cookingSession = s;
            showToast(`灶火已燃，点按扇锤稳住黄金温区！`);
          }
        });
        drawButton(`cook_eat_${d.id}`, rect.x + rect.w - 60, y + 18, 52, 28, '食用', {
          disabled: haveQty <= 0,
          bg: 'rgba(38, 96, 72, 0.95)',
          border: '#92f2c4',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            const out = CampProfessions.consumeCookedDish(save, d.id, SaveContract.applyNextRoundBuff);
            if (out.ok) AudioManager.play('hit_crit');
            showToast(out.message);
          }
        });
        y += 70;
      }
      return y;
    }

    if (ui.shopTab === 'meat') {
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(36, 28, 24, 0.92)', '#e6a066', 1);
      drawPortraitCircle(ctx, canvas, 'zheng_paoding', rect.x + 30, y + 30, 21, '#e6a066');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#fae7c2';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('郑庖丁 · 鲜肉收购与庖丁解兽', rect.x + 58, y + 10);
      ctx.restore();
      drawButton('sell_all_meats_btn', rect.x + 58, y + 30, rect.w - 68, 22, '一键出售全部野味换猎金', {
        bg: 'rgba(148, 52, 30, 0.95)',
        border: '#ffd479',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.sellAllMeats(save);
          if (res.soldCount > 0) {
            AudioManager.play('hit_crit');
            showToast(`郑庖丁收购${res.soldCount}份野味，得${res.earned}猎金！`);
          } else {
            showToast('暂无可出售野味肉类');
          }
        }
      });
      y += 68;

      if (ui.dissectGame && ui.dissectGame.active) {
        const dg = ui.dissectGame;
        fillRoundRect(ctx, rect.x, y, rect.w, 126, 10, 'rgba(42, 26, 22, 0.96)', '#ffd479', 1.4);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#ffd479';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`庖丁解兽：${dg.meatName} · 依序点第${dg.nextOrder}气门（余${dg.timeLeft.toFixed(1)}秒）`, rect.x + 10, y + 8);
        ctx.restore();

        const nW = (rect.w - 30) * 0.5;
        for (let i = 0; i < dg.nodes.length; i += 1) {
          const nd = dg.nodes[i];
          const nx = rect.x + 10 + (i % 2) * (nW + 10);
          const ny = y + 32 + Math.floor(i / 2) * 32;
          drawButton(`dissect_node_${nd.order}`, nx, ny, nW, 26, nd.hit ? `${nd.title}·已断` : nd.title, {
            disabled: nd.hit,
            bg: nd.order === dg.nextOrder ? 'rgba(164, 52, 30, 0.95)' : 'rgba(54, 48, 44, 0.9)',
            border: nd.order === dg.nextOrder ? '#ffd479' : '#968b7e',
            fontSize: 11,
            clipRect: rect,
            onTap: () => {
              if (!ui.dissectGame || !ui.dissectGame.active) return;
              const r = CampMinigames.tapDissectNode(ui.dissectGame, nd.order);
              if (!r || !r.ok) {
                if (r && r.wrongOrder && ui.dissectGame) showToast(`请先点第${ui.dissectGame.nextOrder}气门！`);
                return;
              }
              AudioManager.play('hit_crit');
              if (r.completed) {
                const curDissect = ui.dissectGame;
                ui.dissectGame = null;
                const out = CampMinigames.applyDissectOutcome(save, curDissect, false);
                if (out) showToast(out.message);
              }
            }
          });
        }
        drawButton('dissect_skip', rect.x + 10, y + 98, rect.w - 20, 22, '平刀跳过保底', {
          bg: 'rgba(64, 62, 60, 0.9)',
          border: '#b0a898',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            if (!ui.dissectGame || !ui.dissectGame.active) return;
            const curDissect = ui.dissectGame;
            ui.dissectGame = null;
            const out = CampMinigames.applyDissectOutcome(save, curDissect, true);
            if (out) showToast(out.message);
          }
        });
        y += 134;
      }

      const dissectList = CampMinigames.getDissectableList(save);
      if (dissectList.length === 0) {
        ctx.save();
        ctx.fillStyle = '#9aa8b6';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('暂无大型可解兽获（鹿肉、山猪肉或首领肉可在猎场获取）。', rect.x + 4, y + 6);
        ctx.restore();
        y += 30;
      } else {
        for (let i = 0; i < dissectList.length; i += 1) {
          const d = dissectList[i];
          fillRoundRect(ctx, rect.x, y, rect.w, 48, 8, 'rgba(26, 32, 40, 0.9)', 'rgba(230, 190, 116, 0.32)', 1);
          ctx.save();
          ctx.fillStyle = '#fae7c2';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${d.name} ×${d.qty}（底价${d.sellPrice}猎金）`, rect.x + 10, y + 24);
          ctx.restore();
          drawButton(`dissect_start_${d.id}`, rect.x + rect.w - 76, y + 10, 66, 28, '庖丁解兽', {
            bg: 'rgba(148, 56, 30, 0.95)',
            border: '#ffd479',
            fontSize: 11,
            clipRect: rect,
            onTap: () => {
              ui.dissectGame = CampMinigames.createDissectGame(d.id);
            }
          });
          y += 56;
        }
      }
    } else if (ui.shopTab === 'herb') {
      const herbIds = ['herb_snake_gall', 'herb_bear_gall'];
      for (let i = 0; i < herbIds.length; i += 1) {
        const hid = herbIds[i];
        const cfg = prices[hid];
        if (!cfg) continue;
        const qty = Number(save.materials && save.materials[hid]) || 0;
        fillRoundRect(ctx, rect.x, y, rect.w, 72, 9, 'rgba(24, 36, 34, 0.92)', '#7bdcb5', 1);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#e2fff2';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(`${cfg.name} ×${qty}`, rect.x + 10, y + 8);
        ctx.fillStyle = '#a4c8ba';
        ctx.font = '10px sans-serif';
        ctx.fillText(`服食永久加内力上限+${cfg.qiCapBonus}，或售得${cfg.sellPrice}猎金`, rect.x + 10, y + 26);
        ctx.restore();

        const bW = (rect.w - 28) * 0.5;
        drawButton(`herb_eat_${hid}`, rect.x + 10, y + 42, bW, 24, '服食涨内力', {
          disabled: qty <= 0,
          bg: 'rgba(38, 92, 68, 0.95)',
          border: '#92f2c4',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            const res = SaveContract.useOrSellHerb(save, hid, 'consume_qi');
            if (res.ok) AudioManager.play('sky_beam');
            showToast(res.message);
          }
        });
        drawButton(`herb_sell_${hid}`, rect.x + 18 + bW, y + 42, bW, 24, `出售得${cfg.sellPrice}金`, {
          disabled: qty <= 0,
          bg: 'rgba(136, 56, 30, 0.92)',
          border: '#ffd479',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            const res = SaveContract.useOrSellHerb(save, hid, 'sell');
            showToast(res.message);
          }
        });
        y += 80;
      }
    } else if (ui.shopTab === 'supplies') {
      const supplies = (allData.equipment && allData.equipment.shopSupplies) || [];
      for (let i = 0; i < supplies.length; i += 1) {
        const s = supplies[i];
        fillRoundRect(ctx, rect.x, y, rect.w, 54, 8, 'rgba(26, 32, 40, 0.9)', 'rgba(214, 178, 114, 0.35)', 1);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#fae7c2';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(s.name, rect.x + 10, y + 8);
        ctx.fillStyle = '#aeb8c4';
        ctx.font = '10px sans-serif';
        ctx.fillText(s.desc.slice(0, 22), rect.x + 10, y + 28);
        ctx.restore();
        drawButton(`buy_sup_${s.id}`, rect.x + rect.w - 72, y + 13, 62, 28, `${s.price}金`, {
          bg: 'rgba(42, 74, 92, 0.95)',
          border: '#7cc4fa',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            if (save.gold < s.price) {
              showToast(`猎金不足，需${s.price}猎金`);
              return;
            }
            save.gold -= s.price;
            if (s.type === 'consumable_arrows') {
              save.arrows += s.arrowsAdd;
              SaveContract.persistSave(save);
              showToast(`已购置羽箭+${s.arrowsAdd}！`);
              return;
            }
            SaveContract.addEquipmentToBag(save, {
              instanceId: `shop_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
              templateId: s.id,
              name: s.name,
              slot: s.slot,
              subType: s.subType,
              rarity: s.rarity,
              stats: Object.assign({}, s.stats)
            });
            SaveContract.persistSave(save);
            showToast(`已购入【${s.name}】并收入随身行囊！`);
          }
        });
        y += 62;
      }

      if (save.difficulty !== 'normal') {
        const armory = (allData.equipment && allData.equipment.armoryShop) || [];
        const effStats = SaveContract.computeEffectiveStats(save);
        for (let i = 0; i < armory.length; i += 1) {
          const a = armory[i];
          const price = Math.max(1, Math.round(a.price * (1 - (effStats.armoryDiscount || 0))));
          fillRoundRect(ctx, rect.x, y, rect.w, 56, 8, 'rgba(30, 32, 44, 0.92)', RARITY_COLORS[a.rarity] || '#69b1ff', 1);
          ctx.save();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillStyle = RARITY_COLORS[a.rarity] || '#69b1ff';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(a.name, rect.x + 10, y + 8);
          ctx.fillStyle = '#c4cdd6';
          ctx.font = '10px sans-serif';
          ctx.fillText(HuntController.formatStatsLine(a.stats), rect.x + 10, y + 29);
          ctx.restore();
          drawButton(`buy_arm_${a.id}`, rect.x + rect.w - 72, y + 14, 62, 28, `${price}金`, {
            bg: 'rgba(138, 52, 30, 0.95)',
            border: '#ffd479',
            fontSize: 11,
            clipRect: rect,
            onTap: () => {
              if (save.gold < price) {
                showToast(`猎金不足，需${price}猎金`);
                return;
              }
              save.gold -= price;
              SaveContract.addEquipmentToBag(save, {
                instanceId: `arm_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
                templateId: a.id,
                name: a.name,
                slot: a.slot,
                subType: a.subType,
                rarity: a.rarity,
                stats: Object.assign({}, a.stats)
              });
              SaveContract.persistSave(save);
              AudioManager.play('hit_crit');
              showToast(`陆轻舟交付【${a.name}】，已收入行囊！`);
            }
          });
          y += 64;
        }
      }
    } else if (ui.shopTab === 'cellar') {
      fillRoundRect(ctx, rect.x, y, rect.w, 72, 9, 'rgba(24, 34, 44, 0.92)', '#f28b82', 1);
      drawPortraitCircle(ctx, canvas, 'su_yueniang', rect.x + 32, y + 36, 22, '#f28b82');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffe2dc';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('苏月娘 · 御膳冰窖（跨游共享鲜肉库）', rect.x + 60, y + 10);
      ctx.restore();
      drawButton('deposit_cellar_btn', rect.x + 60, y + 34, rect.w - 70, 26, '封存全部野味入御膳冰窖', {
        bg: 'rgba(148, 48, 42, 0.95)',
        border: '#f28b82',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.depositMeatsToIceCellar(save);
          if (res.movedTotal > 0) {
            AudioManager.play('sky_beam');
            showToast(`已封存${res.movedTotal}份山珍入御膳冰窖！`);
          } else {
            showToast('行囊中暂无可封存的野味肉品');
          }
        }
      });
      y += 80;

      const cellar = SaveContract.loadMatrixIceCellar();
      for (let i = 0; i < cellar.length; i += 1) {
        const row = cellar[i];
        fillRoundRect(ctx, rect.x, y, rect.w, 36, 7, 'rgba(22, 30, 38, 0.9)', 'rgba(124, 196, 250, 0.3)', 1);
        ctx.save();
        ctx.fillStyle = '#e8f2fc';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${row.name} ×${row.qty}`, rect.x + 12, y + 18);
        ctx.restore();
        y += 42;
      }
      if (cellar.length === 0) {
        ctx.save();
        ctx.fillStyle = '#96a4b4';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('御膳冰窖尚空，打到熊掌鹿肉可封存至此跨游共享。', rect.x + 6, y + 6);
        ctx.restore();
        y += 30;
      }
    }

    return y;
  }

  function drawBagModal(rect, startY) {
    let y = startY;
    const effStats = SaveContract.computeEffectiveStats(save);

    ctx.save(); ctx.fillStyle = '#f6dca0'; ctx.font = 'bold 12px serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('壹 · 当前披挂五槽器械', rect.x + 2, y + 12); ctx.restore();
    drawButton('auto_equip_best_btn', rect.x + rect.w - 118, y, 118, 24, '一键最佳披挂', {
      bg: 'rgba(22,98,76,0.96)', border: '#ffd86b', textColor: '#fff6dc', fontSize: 10, clipRect: rect,
      onTap: () => {
        const r = AutoEquipSystem.applyAutoBestEquip(save);
        if (r.changed) { ui.autoEquipGlow = { slots: r.changedSlots.slice(), timer: 0.45, duration: 0.45 }; AudioManager.play('quiver_pickup'); AudioManager.play('hit_crit'); }
        else AudioManager.play('ui_click');
        showToast(r.message);
      }
    });
    y += 28;

    for (let i = 0; i < SaveContract.EQUIPMENT_SLOTS.length; i += 1) {
      const slot = SaveContract.EQUIPMENT_SLOTS[i];
      const st = effStats.slotStates[slot] || { item: null, sealed: false };
      const item = st.item;
      const isLeg = Boolean(item && !st.sealed && LootEngine.isLegendaryRarity(item.rarity));
      const cardH = (item && item.legendaryEffectDesc) ? 62 : 48;
      if (isLeg) {
        drawLegendaryGlowCard(ctx, rect.x, y, rect.w, cardH, 8, 'rgba(36, 26, 16, 0.94)');
      } else {
        fillRoundRect(
          ctx,
          rect.x,
          y,
          rect.w,
          cardH,
          8,
          'rgba(26, 32, 40, 0.9)',
          item ? (st.sealed ? '#7a7a7a' : (RARITY_COLORS[item.rarity] || '#E6E2D8')) : 'rgba(110, 118, 128, 0.35)',
          item && item.rarity === 'rare' ? 1.4 : 1
        );
      }
      if (ui.autoEquipGlow && ui.autoEquipGlow.timer > 0 && ui.autoEquipGlow.slots.includes(slot)) {
        const gFrac = clamp(ui.autoEquipGlow.timer / Math.max(0.05, ui.autoEquipGlow.duration || 0.45), 0, 1);
        const pulseA = (0.45 + 0.55 * Math.sin(gFrac * Math.PI)).toFixed(3);
        fillRoundRect(ctx, rect.x - 1, y - 1, rect.w + 2, cardH + 2, 9, null, `rgba(255, 222, 102, ${pulseA})`, 2.6);
      }
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = item ? (st.attrSealed ? '#ff7b6b' : (st.sealed ? '#9a9a9a' : (RARITY_COLORS[item.rarity] || '#E6E2D8'))) : '#8c96a4';
      ctx.font = 'bold 12px sans-serif';
      const tierTag = item ? `[${RARITY_LABELS[item.rarity] || '凡品'}]` : '';
      const sealTag = st.attrSealed ? `（${st.sealReason}）` : (st.sealed ? '（凡尘封印）' : '');
      ctx.fillText(`${SLOT_LABELS[slot]}：${tierTag}${item ? item.name : '空置'}${sealTag}`, rect.x + 10, y + 7);
      ctx.fillStyle = '#aeb9c4';
      ctx.font = '10px sans-serif';
      ctx.fillText(item ? HuntController.formatStatsLine(item.stats) : '可从下方随身行囊披挂', rect.x + 10, y + 25);
      if (item && item.legendaryEffectDesc) {
        ctx.fillStyle = '#F5C058';
        ctx.fillText(`★ ${item.legendaryEffectName || '古宝特效'}：${item.legendaryEffectDesc.slice(0, 22)}`, rect.x + 10, y + 41);
      }
      ctx.restore();
      if (item) {
        drawButton(`unequip_${slot}`, rect.x + rect.w - 60, y + Math.floor((cardH - 26) * 0.5), 50, 26, '卸下', {
          bg: 'rgba(64, 52, 44, 0.92)',
          border: '#c4b090',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            if (!SaveContract.unequipSlot(save, slot)) {
              showToast('随身行囊已满，请先熔炼闲置器械');
            } else {
              showToast('已卸下放入随身行囊');
            }
          }
        });
      }
      y += cardH + 6;
    }

    const bag = save.bagEquipment || [];
    const ironQty = Number(save.materials && save.materials.refined_iron) || 0;
    const autoSmeltOn = Boolean(save.settings && save.settings.autoSmeltCommon);
    ctx.save();
    ctx.fillStyle = '#f6dca0';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`贰 · 随身行囊（${bag.length}件 · 精铁${ironQty}）`, rect.x + 2, y + 14);
    ctx.restore();
    drawButton('bulk_salvage_btn', rect.x + rect.w - 118, y + 2, 118, 24, '一键熔炼凡/灵品', {
      bg: 'rgba(138, 52, 30, 0.94)',
      border: '#FFD84D',
      fontSize: 10,
      clipRect: rect,
      onTap: () => {
        const res = SaveContract.bulkSalvageCommonAndMagic(save);
        if (res.ok) AudioManager.play('hit_crit');
        showToast(res.message);
      }
    });
    y += 30;

    // 养肝减负：【凡品自动熔炉】开关（开启后出猎结算自动将凡品器械折算为玄铁精粹）
    drawButton(
      'bag_auto_smelt_btn',
      rect.x,
      y,
      rect.w,
      26,
      autoSmeltOn ? '凡品自动熔炉：开（结算凡品自动熔为玄铁精粹）' : '凡品自动熔炉：关（点击开启结算自动熔炼凡品）',
      {
        bg: autoSmeltOn ? 'rgba(34, 88, 62, 0.94)' : 'rgba(28, 34, 44, 0.92)',
        border: autoSmeltOn ? '#7bdcb5' : 'rgba(180, 170, 148, 0.5)',
        textColor: autoSmeltOn ? '#dcffe8' : '#c6d0da',
        fontSize: 10,
        radius: 7,
        clipRect: rect,
        onTap: () => {
          const next = SaveContract.toggleAutoSmeltCommon(save);
          AudioManager.play('hit_meat');
          showToast(next ? '已开启【凡品自动熔炉】：结算凡品将自动化为玄铁精粹' : '已关闭【凡品自动熔炉】');
        }
      }
    );
    y += 32;

    if (bag.length === 0) {
      ctx.save();
      ctx.fillStyle = '#9aa8b6';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('行囊暂无闲置器械，进山狩猎或逛军械柜即可猎获。', rect.x + 4, y + 4);
      ctx.restore();
      y += 26;
    } else {
      for (let i = 0; i < bag.length; i += 1) {
        const it = bag[i];
        const isLegBag = LootEngine.isLegendaryRarity(it.rarity);
        const isLocked = it.locked === true;
        const rowH = it.legendaryEffectDesc ? 92 : 78;
        if (isLegBag) {
          drawLegendaryGlowCard(ctx, rect.x, y, rect.w, rowH, 8, 'rgba(34, 24, 14, 0.94)');
        } else {
          fillRoundRect(
            ctx,
            rect.x,
            y,
            rect.w,
            rowH,
            8,
            'rgba(24, 30, 38, 0.92)',
            RARITY_COLORS[it.rarity] || '#E6E2D8',
            it.rarity === 'rare' ? 1.5 : 1.1
          );
        }
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = RARITY_COLORS[it.rarity] || '#E6E2D8';
        ctx.font = 'bold 12px sans-serif';
        const rLabel = RARITY_LABELS[it.rarity] || '凡品';
        const lockPrefix = isLocked ? '[锁] ' : '';
        ctx.fillText(`${lockPrefix}[${rLabel}] ${it.name}`, rect.x + 10, y + 8, rect.w - 36);
        ctx.fillStyle = '#aeb9c4';
        ctx.font = '10px sans-serif';
        ctx.fillText(HuntController.formatStatsLine(it.stats), rect.x + 10, y + 26, rect.w - 20);
        if (it.legendaryEffectDesc) {
          ctx.fillStyle = '#F5C058';
          ctx.fillText(`★ ${it.legendaryEffectName || '古宝特效'}：${it.legendaryEffectDesc.slice(0, 22)}`, rect.x + 10, y + 43, rect.w - 20);
        }
        ctx.restore();

        if (isLocked) {
          drawCanvasLockBadge(ctx, rect.x + rect.w - 22, y + 7, 15);
        }

        const btnY = y + rowH - 30;
        const actGap = 6;
        const stashOpen = isMvpFeatureOn('ENABLE_QIANKUN_STASH');
        const btnCount = stashOpen ? 4 : 3;
        const actW = Math.floor((rect.w - 20 - actGap * (btnCount - 1)) / btnCount);
        let btnIdx = 0;
        drawButton(`equip_bag_${it.instanceId}`, rect.x + 10 + (actW + actGap) * btnIdx, btnY, actW, 24, '披挂', {
          bg: 'rgba(42, 82, 64, 0.95)',
          border: '#7bdcb5',
          fontSize: 10,
          clipRect: rect,
          onTap: () => {
            const res = SaveContract.equipFromBag(save, it.instanceId, false);
            showToast(res.ok ? `已披挂【${res.item.name}】` : res.reason);
          }
        });
        btnIdx += 1;
        if (stashOpen) {
          drawButton(`deposit_bag_${it.instanceId}`, rect.x + 10 + (actW + actGap) * btnIdx, btnY, actW, 24, '存入大箱', {
            bg: 'rgba(146, 66, 26, 0.94)',
            border: '#ffd479',
            fontSize: 10,
            clipRect: rect,
            onTap: () => {
              const res = SaveContract.depositEquipmentToStash(save, it.instanceId);
              if (res.ok) AudioManager.play('hit_meat');
              showToast(res.message);
            }
          });
          btnIdx += 1;
        }
        drawButton(`lock_bag_${it.instanceId}`, rect.x + 10 + (actW + actGap) * btnIdx, btnY, actW, 24, isLocked ? '解锁' : '加锁', {
          bg: isLocked ? 'rgba(136, 98, 22, 0.96)' : 'rgba(54, 52, 46, 0.92)',
          border: '#ffd84d',
          fontSize: 10,
          clipRect: rect,
          onTap: () => {
            const res = SaveContract.toggleItemLock(save, it.instanceId);
            if (res.ok) AudioManager.play('hit_meat');
            showToast(res.message);
          }
        });
        btnIdx += 1;
        drawButton(`salvage_bag_${it.instanceId}`, rect.x + 10 + (actW + actGap) * btnIdx, btnY, actW, 24, '熔炼', {
          bg: isLocked ? 'rgba(48, 50, 56, 0.85)' : 'rgba(126, 44, 32, 0.92)',
          border: isLocked ? '#8c949e' : '#f0a070',
          textColor: isLocked ? '#9aa2ac' : '#fff5e4',
          fontSize: 10,
          clipRect: rect,
          onTap: () => {
            const res = SaveContract.salvageBagEquipment(save, it.instanceId);
            showToast(res.message);
          }
        });
        y += rowH + 6;
      }
    }

    const charms = save.charms || { smallEquipped: [], largeEquipped: [], stash: [] };
    const equippedCharms = (charms.smallEquipped || []).concat(charms.largeEquipped || []);
    ctx.save();
    ctx.fillStyle = '#f6dca0';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`叁 · 护身符专袋（已佩${equippedCharms.length}枚 · 备用${(charms.stash || []).length}枚）`, rect.x + 2, y + 6);
    ctx.restore();
    y += 26;

    for (let i = 0; i < equippedCharms.length; i += 1) {
      const ch = equippedCharms[i];
      fillRoundRect(ctx, rect.x, y, rect.w, 42, 8, 'rgba(26, 36, 38, 0.9)', effStats.charmsSealed ? '#808080' : '#7ef5dd', 1);
      ctx.save();
      ctx.fillStyle = effStats.charmsSealed ? '#9a9a9a' : '#b8fff0';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ch.name}（寻宝率+${ch.mf || 0}%）${effStats.charmsSealed ? '·封印' : ''}`, rect.x + 10, y + 21);
      ctx.restore();
      drawButton(`unequip_ch_${ch.charmId}`, rect.x + rect.w - 60, y + 8, 50, 26, '收回', {
        bg: 'rgba(64, 52, 44, 0.92)',
        border: '#c4b090',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          if (!SaveContract.unequipCharm(save, ch.charmId)) {
            showToast('灵符备用袋已满，请先整理灵符');
          } else {
            showToast('护身符已收回备用袋');
          }
        }
      });
      y += 48;
    }

    const stash = charms.stash || [];
    for (let i = 0; i < stash.length; i += 1) {
      const ch = stash[i];
      fillRoundRect(ctx, rect.x, y, rect.w, 42, 8, 'rgba(24, 30, 38, 0.9)', '#ffd666', 1);
      ctx.save();
      ctx.fillStyle = '#ffe599';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ch.name}（寻宝率+${ch.mf || 0}%）`, rect.x + 10, y + 21);
      ctx.restore();
      drawButton(`equip_ch_${ch.charmId}`, rect.x + rect.w - 60, y + 8, 50, 26, '装入', {
        bg: 'rgba(42, 82, 64, 0.95)',
        border: '#7bdcb5',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.equipCharmFromStash(save, ch.charmId);
          showToast(res.message);
        }
      });
      y += 48;
    }

    return y;
  }

  function drawBestiaryModal(rect, startY) {
    let y = startY;
    const list = CampMinigames.getBestiaryViewList(save);

    if (ui.bestiaryPuzzle && ui.bestiaryPuzzle.active) {
      const puz = ui.bestiaryPuzzle;
      fillRoundRect(ctx, rect.x, y, rect.w, 196, 10, 'rgba(30, 24, 38, 0.96)', '#d6a2e8', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f2d6ff';
      ctx.font = 'bold 12px serif';
      ctx.fillText(`九宫拓印 · ${puz.targetName}（依次轻点两格对调归位）`, rect.x + 10, y + 10);
      ctx.restore();

      const cellGap = 6;
      const cellW = Math.floor((rect.w - 24 - cellGap * 2) / 3);
      for (let i = 0; i < 9; i += 1) {
        const tile = puz.tiles[i];
        const cx = rect.x + 12 + (i % 3) * (cellW + cellGap);
        const cy = y + 34 + Math.floor(i / 3) * 40;
        const selected = puz.selectedIdx === i;
        const rightSpot = tile.correctIdx === i;
        drawButton(`puz_tile_${i}`, cx, cy, cellW, 34, tile.label, {
          bg: selected ? 'rgba(156, 62, 34, 0.95)' : (rightSpot ? 'rgba(38, 78, 62, 0.92)' : 'rgba(42, 46, 58, 0.92)'),
          border: selected ? '#ffd479' : (rightSpot ? '#81c995' : '#96a0b0'),
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            if (!ui.bestiaryPuzzle || !ui.bestiaryPuzzle.active) return;
            CampMinigames.tapNineGridTile(ui.bestiaryPuzzle, i);
            if (ui.bestiaryPuzzle && ui.bestiaryPuzzle.solved) {
              const tid = ui.bestiaryPuzzle.targetId;
              ui.bestiaryPuzzle = null;
              const res = CampMinigames.unlockBestiaryEntry(save, tid, 'puzzle_solved');
              if (res && res.ok) AudioManager.play('sky_beam');
              if (res) showToast(res.message);
            } else {
              AudioManager.play('hit_meat');
            }
          }
        });
      }
      drawButton('puz_cancel', rect.x + 12, y + 160, rect.w - 24, 26, '收起九宫格', {
        bg: 'rgba(64, 58, 68, 0.92)',
        border: '#c4b4cc',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          ui.bestiaryPuzzle = null;
        }
      });
      y += 204;
    }

    for (let i = 0; i < list.length; i += 1) {
      const entry = list[i];
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(26, 30, 38, 0.92)', entry.unlocked ? '#81c995' : 'rgba(180, 150, 210, 0.35)', 1);
      drawPortraitCircle(ctx, canvas, entry.id, rect.x + 28, y + 30, 20, entry.unlocked ? '#81c995' : '#d6a2e8');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = entry.unlocked ? '#b4ffd8' : '#f4e4c4';
      ctx.font = 'bold 12px sans-serif';
      const bestiarySuffix = entry.unlocked ? ' · 已看破' : `（残卷×${entry.scrollQty}）`;
      ctx.fillText(`${entry.name}${bestiarySuffix}`, rect.x + 56, y + 10);
      ctx.fillStyle = '#aeb8c6';
      ctx.font = '10px sans-serif';
      ctx.fillText(entry.unlocked ? '要害半径+10% · 对其伤害+8%' : '猎场射中其要害可拓得兽谱残卷', rect.x + 56, y + 32);
      ctx.restore();

      if (!entry.unlocked && entry.canPuzzle) {
        drawButton(`bestiary_puz_${entry.id}`, rect.x + rect.w - 72, y + 16, 62, 28, '拓印拼合', {
          bg: 'rgba(92, 48, 128, 0.95)',
          border: '#d6a2e8',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            ui.bestiaryPuzzle = CampMinigames.createNineGridPuzzle(entry.id);
            ui.modalScrollY = 0;
          }
        });
      }
      y += 68;
    }

    return y;
  }

  function drawEncounterModal(rect, startY) {
    let y = startY;
    const enc = ui.activeEncounter;
    if (!enc) return y;

    fillRoundRect(ctx, rect.x, y, rect.w, 128, 10, 'rgba(30, 26, 40, 0.94)', '#d6a2e8', 1.2);
    drawPortraitCircle(ctx, canvas, enc.speakerId, rect.x + 38, y + 46, 26, '#ffd479');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffd666';
    ctx.font = 'bold 14px serif';
    ctx.fillText(enc.title, rect.x + 74, y + 12);
    ctx.fillStyle = '#e8e0f0';
    ctx.font = '11px sans-serif';
    const lines = wrapChineseLines(ctx, enc.narrative, rect.w - 84, 5);
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], rect.x + 74, y + 36 + i * 15);
    }
    ctx.restore();
    y += 138;

    const opts = enc.options || [];
    for (let i = 0; i < opts.length; i += 1) {
      const opt = opts[i];
      drawButton(`enc_opt_${i}`, rect.x, y, rect.w, 38, opt.btnText, {
        bg: 'rgba(54, 42, 74, 0.95)',
        border: '#e2b8ff',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          if (opt.effectType === 'grant_charm_and_gold') {
            const c = LootEngine.rollCharmDrop('hell', () => 0.01);
            if (c) SaveContract.addCharmToStash(save, c);
            save.gold += opt.gold || 60;
          } else if (opt.effectType === 'next_round_mf') {
            SaveContract.applyNextRoundBuff(save, { teaId: 'enc_fox_mf', teaName: '灵狐吉星（寻宝率暴涨）', mfBonus: opt.mfBonus || 50 }, { skipPersist: true });
          } else if (opt.effectType === 'permanent_qi_cap') {
            save.qiCap = (save.qiCap || 100) + (opt.qiBonus || 15);
          } else if (opt.effectType === 'next_round_atk_pen') {
            SaveContract.applyNextRoundBuff(save, { teaId: 'enc_xiao_edge', teaName: '萧寒衣剑意', atkBonus: opt.atkBonus || 20, armorPenBonus: opt.armorPenBonus || 10 }, { skipPersist: true });
          } else if (opt.effectType === 'grant_essence_arrows') {
            save.essence = (save.essence || 0) + (opt.essence || 4);
            save.arrows += opt.arrows || 25;
          } else if (opt.effectType === 'grant_gold') {
            save.gold += opt.gold || 88;
          }
          SaveContract.persistSave(save);
          AudioManager.play('sky_beam');
          showToast(opt.toast || '已领受山海奇遇机缘！');
          ui.activeEncounter = null;
          closeModal();
        }
      });
      y += 46;
    }
    return y;
  }

  function drawComfortModal(rect, startY) {
    let y = startY;
    const cfg = (allData.dialogues && allData.dialogues.suYueniangComfort) || {};
    fillRoundRect(ctx, rect.x, y, rect.w, 108, 10, 'rgba(40, 26, 28, 0.94)', '#f28b82', 1.2);
    drawPortraitCircle(ctx, canvas, 'su_yueniang', rect.x + 36, y + 48, 26, '#f28b82');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe2dc';
    ctx.font = 'bold 13px serif';
    ctx.fillText('苏月娘 · 驱寒姜汤与赠箭', rect.x + 72, y + 12);
    ctx.fillStyle = '#f2d8d2';
    ctx.font = '11px sans-serif';
    const lines = wrapChineseLines(ctx, cfg.greeting || '', rect.w - 82, 4);
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], rect.x + 72, y + 34 + i * 15);
    }
    ctx.restore();
    y += 118;

    const opts = cfg.options || [];
    for (let i = 0; i < opts.length; i += 1) {
      const opt = opts[i];
      drawButton(`comfort_opt_${i}`, rect.x, y, rect.w, 36, opt.btnText, {
        bg: 'rgba(132, 46, 40, 0.94)',
        border: '#f2a89e',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          save.arrows += opt.rewardArrows || 0;
          save.gold += opt.rewardGold || 0;
          SaveContract.persistSave(save);
          showToast(opt.reply || '多谢月娘赠箭！');
          closeModal();
        }
      });
      y += 44;
    }
    return y;
  }

  function drawBonfireModal(rect, startY) {
    let y = startY;
    const bf = ui.activeBonfire;
    if (!bf) return y;
    fillRoundRect(ctx, rect.x, y, rect.w, 118, 10, 'rgba(36, 28, 22, 0.94)', '#f0b86e', 1.2);
    drawPortraitCircle(ctx, canvas, bf.charId, rect.x + 36, y + 48, 26, '#ffd479');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffd479';
    ctx.font = 'bold 13px serif';
    ctx.fillText(`篝火夜话 · ${bf.speakerName || ''}`, rect.x + 72, y + 12);
    ctx.fillStyle = '#e8dfd2';
    ctx.font = '11px sans-serif';
    const lines = wrapChineseLines(ctx, bf.prompt || bf.narrative || '', rect.w - 82, 5);
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], rect.x + 72, y + 34 + i * 15);
    }
    ctx.restore();
    y += 128;

    const opts = bf.options || [];
    for (let i = 0; i < opts.length; i += 1) {
      const opt = opts[i];
      drawButton(`bf_opt_${i}`, rect.x, y, rect.w, 36, opt.btnText, {
        bg: 'rgba(128, 56, 28, 0.94)',
        border: '#ffd479',
        fontSize: 11,
        clipRect: rect,
        onTap: () => {
          const res = StoryEngine.resolveBonfireChoice(save, bf.charId, i);
          SaveContract.persistSave(save);
          if (res.ok) {
            AudioManager.play(res.condensedCharms && res.condensedCharms.length > 0 ? 'sky_beam' : 'hit_crit');
            showToast(res.message);
          }
          ui.activeBonfire = null;
          closeModal();
        }
      });
      y += 44;
    }
    return y;
  }

  function drawNewbieGiftModal(rect, startY) {
    let y = startY + 4;
    const pad = 4;
    const boxW = rect.w - pad * 2;

    // 顶部朱金国风礼盒匾额
    fillRoundRect(ctx, rect.x + pad, y, boxW, 86, 12, 'rgba(116, 26, 20, 0.94)', '#ffd479', 1.6);
    drawPortraitCircle(ctx, canvas, 'su_yueniang', rect.x + pad + 40, y + 43, 28, '#ffe294');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe599';
    ctx.font = 'bold 15px serif';
    ctx.fillText('青松村见面厚礼', rect.x + pad + 78, y + 14);
    ctx.fillStyle = '#f8e6c8';
    ctx.font = '11px sans-serif';
    const welcomeLines = wrapChineseLines(ctx, '初入山海路遥风急，青松众侠特备五重开荒厚礼，助少侠箭无虚发、满载而归！', boxW - 88, 2);
    for (let i = 0; i < welcomeLines.length; i += 1) {
      ctx.fillText(welcomeLines[i], rect.x + pad + 78, y + 36 + i * 16);
    }
    ctx.restore();
    y += 96;

    const rewards = [
      { title: '精铁羽箭 ×50', desc: '充实箭囊，初探山海三境射猎无忧', accent: '#92f2c4' },
      { title: '猎金 ×300', desc: '用于添置良弓、清风品茗与铁匠锻造', accent: '#ffd479' },
      { title: '破甲灵箭 ×10', desc: '淬火破甲箭矢，猎场自动增幅破甲锋芒', accent: '#7bc6ff' },
      { title: '初级护身灵符 ×1', desc: '收入灵符专袋，高境寻宝增运助威', accent: '#d6a2e8' },
      { title: '晨露疗伤散 ×2', desc: '白鹤药篓服食，温养气海永增内力上限', accent: '#7bdcb5' }
    ];

    for (let i = 0; i < rewards.length; i += 1) {
      const item = rewards[i];
      const cardH = 52;
      fillRoundRect(ctx, rect.x + pad, y, boxW, cardH, 9, 'rgba(28, 34, 44, 0.94)', 'rgba(230, 190, 116, 0.45)', 1.1);
      fillRoundRect(ctx, rect.x + pad + 10, y + 12, 6, 28, 3, item.accent, null, 0);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = item.accent;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(item.title, rect.x + pad + 24, y + 8);
      ctx.fillStyle = '#c8d2de';
      ctx.font = '11px sans-serif';
      ctx.fillText(item.desc, rect.x + pad + 24, y + 29);
      ctx.restore();
      y += cardH + 8;
    }

    y += 4;
    const claimed = save.newbieGiftClaimed === true;
    drawButton(
      'newbie_gift_claim_btn',
      rect.x + pad,
      y,
      boxW,
      44,
      claimed ? '已收入行囊' : '一键收入行囊',
      {
        bg: claimed ? 'rgba(62, 66, 74, 0.88)' : 'rgba(182, 54, 28, 0.96)',
        border: claimed ? '#9098a4' : '#ffe28a',
        textColor: '#fff8e2',
        fontSize: 15,
        radius: 10,
        clipRect: rect,
        disabled: claimed,
        onTap: () => {
          const res = SaveContract.claimNewbieGift(save);
          if (res.ok) {
            AudioManager.play('sky_beam');
          }
          showToast(res.message);
          closeModal();
        }
      }
    );
    y += 54;

    ctx.save();
    ctx.fillStyle = '#9aa8b8';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('单存档限领一次 · 领取后即时入账并永久保存', rect.x + rect.w * 0.5, y);
    ctx.restore();
    return y + 24;
  }

  function drawMyMiniappModal(rect, startY) {
    let y = startY + 4;
    const rh = SaveContract.ensureRecallHooksState(save);
    const dailyCh = SaveContract.getDailyFixedAffixChallenge(save);

    // 1. 顶部添加到我的小程序指引卡
    const guideH = 148;
    fillRoundRect(ctx, rect.x, y, rect.w, guideH, 11, 'rgba(34, 24, 16, 0.96)', '#ffd86b', 1.5);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe28a';
    ctx.font = 'bold 14px serif';
    ctx.fillText('壹 · 添加到我的小程序 · 领传世神弓残片', rect.x + 12, y + 10, rect.w - 24);
    ctx.fillStyle = '#e8dcc8';
    ctx.font = '11px sans-serif';
    ctx.fillText('指引步骤：① 点击右上角微信胶囊「•••」按钮', rect.x + 12, y + 34, rect.w - 24);
    ctx.fillText('② 点选「添加到我的小程序」，下拉微信聊天顶栏即可秒回青松村！', rect.x + 12, y + 54, rect.w - 24);
    ctx.fillStyle = '#92f2c4';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('一次性厚礼：【射日神弓残片·贰】×1 + 随机珍品神兵×1 + 猎金×180', rect.x + 12, y + 78, rect.w - 24);
    ctx.restore();

    drawButton(
      'claim_my_miniapp_reward_btn',
      rect.x + 12,
      y + 102,
      rect.w - 24,
      36,
      rh.myMiniappClaimed ? '收藏专属珍品厚礼已收入行囊' : '已完成收藏 · 立即领取珍品与神弓残片',
      {
        disabled: rh.myMiniappClaimed,
        bg: rh.myMiniappClaimed ? 'rgba(54, 60, 68, 0.88)' : 'rgba(176, 56, 26, 0.96)',
        border: rh.myMiniappClaimed ? '#8c96a4' : '#ffe28a',
        textColor: '#fff8e2',
        fontSize: 12,
        radius: 9,
        clipRect: rect,
        onTap: () => {
          const res = SaveContract.claimAddToMyMiniappReward(save);
          if (res.ok) AudioManager.play('sky_beam');
          showToast(res.message);
        }
      }
    );
    y += guideH + 12;

    // 2. 每日固定词缀挑战关（拉升次日回访率）
    const chH = 142;
    fillRoundRect(ctx, rect.x, y, rect.w, chH, 11, 'rgba(20, 28, 38, 0.96)', '#6cf0e2', 1.4);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#7ef5dd';
    ctx.font = 'bold 14px serif';
    ctx.fillText(`贰 · 今日固定词缀挑战：【${dailyCh.name}】`, rect.x + 12, y + 10, rect.w - 24);
    ctx.fillStyle = '#dce6f2';
    ctx.font = '11px sans-serif';
    ctx.fillText(dailyCh.desc, rect.x + 12, y + 34, rect.w - 24);
    ctx.fillStyle = '#ffd875';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      dailyCh.clearedToday
        ? `今日首破赏格已领（猎金+${dailyCh.goldBonus} · 玄铁+${dailyCh.essenceBonus}），明日零点轮换新词缀！`
        : `今日首破额外赏格：猎金 +${dailyCh.goldBonus} · 玄铁精粹 +${dailyCh.essenceBonus}`,
      rect.x + 12,
      y + 58,
      rect.w - 24
    );
    ctx.restore();

    drawButton(
      'start_daily_affix_btn',
      rect.x + 12,
      y + 92,
      rect.w - 24,
      38,
      dailyCh.clearedToday ? '再次磨砺今日词缀关' : `立即出征 · ${dailyCh.name}`,
      {
        bg: 'rgba(28, 92, 86, 0.96)',
        border: '#9cf8ec',
        textColor: '#fffef8',
        fontSize: 13,
        radius: 9,
        clipRect: rect,
        onTap: () => {
          if (typeof startDailyAffixChallenge === 'function') {
            startDailyAffixChallenge();
          }
        }
      }
    );
    return y + chH + 16;
  }

  const MODAL_DISPATCH = {
    myMiniapp: drawMyMiniappModal,
    newbieGift: drawNewbieGiftModal,
    qiankunStash: drawQiankunStashModal,
    potential: drawPotentialModal,
    quest: drawQuestModal,
    willow: drawWillowModal,
    dailyLots: drawDailyLotsModal,
    towerContract: drawTowerContractModal,
    towerRank: drawTowerLeaderboardModal,
    roster: drawRosterModal,
    bondStory: drawBondStoryModal,
    teahouse: drawTeahouseModal,
    herbarium: drawHerbariumModal,
    smith: drawSmithModal,
    kunlunCube: drawKunlunCubeModal,
    ghostMerchant: drawGhostMerchantModal,
    fishery: drawFisheryModal,
    shop: drawShopModal,
    bag: drawBagModal,
    bestiary: drawBestiaryModal,
    encounter: drawEncounterModal,
    comfort: drawComfortModal,
    bonfire: drawBonfireModal
  };

  return {
    renderDefeatSettlement(extraActions) {
      syncLiveRefs();
      renderDefeatSettlementOverlay(extraActions);
    },
    renderShanhaiSlateModal(modalType) {
      syncLiveRefs();
      return ShanhaiSlateSystem.renderShanhaiSlate({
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
      }, modalType);
    },
    renderModalBody(modalType, bodyRect, startY) {
      syncLiveRefs();
      if (modalType === 'suGuide') {
        return ShanhaiGuideSystem.drawSuGuideModal({
          ctx,
          canvas,
          ui,
          fillRoundRect,
          wrapChineseLines,
          drawButton
        }, bodyRect, startY);
      }
      const fn = MODAL_DISPATCH[modalType];
      return typeof fn === 'function' ? fn(bodyRect, startY) : startY;
    }
  };
}

module.exports = {
  createCampModalRenderers,
  renderForgeDropRateDisclosure
};
