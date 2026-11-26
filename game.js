/**
 * 《山海猎魂录》微信小游戏正式根入口（纯 Canvas 2D / 零 DOM / 纯 CommonJS）
 * 严格遵循微信小游戏真机运行规范：
 * 1. 仅依赖 wx.* 原生接口与 core/* 业务模块，绝不引用浏览器 DOM 对象
 * 2. 顶部界面严格读取 wx.getMenuButtonBoundingClientRect() 避让右上角胶囊区
 * 3. 全量接入 32 张 8-bit 索引透明 PNG 美术资产与本地核心音效/静默回退配音
 * 4. 完整闭环：国风营地 <-> 三境 60 帧狩猎（HuntController）<-> 结算与夜话奇遇
 */

const PlatformAdapter = require('./core/PlatformAdapter');
const ReleaseConfig = require('./core/ReleaseConfig');
const DataRegistry = require('./core/DataRegistry');
const SaveContract = require('./core/SaveContract');
const AudioManager = require('./core/AudioManager');
const AdGuard = require('./core/AdGuard');
const AdManager = require('./core/AdManager');
const AssetManifest = require('./core/AssetManifest');
const AssetLoader = require('./core/AssetLoader');
const StoryEngine = require('./core/StoryEngine');
const CampMinigames = require('./core/CampMinigames');
const LootEngine = require('./core/LootEngine');
const HuntController = require('./core/HuntController');
const TowerController = require('./core/TowerController');
const CharacterProgression = require('./core/CharacterProgression');
const QuestEngine = require('./core/QuestEngine');
const CampProfessions = require('./core/CampProfessions');
const OnlineSeedSync = require('./core/OnlineSeedSync');

const DIFFICULTY_OPTIONS = [
  { key: 'normal', label: '凡尘境', desc: '一至二十重 · 零抗惩' },
  { key: 'nightmare', label: '凶兽境', desc: '廿一至四十重 · 抗降二五' },
  { key: 'hell', label: '荒神境', desc: '四一至六十重 · 抗降五十' }
];

const SLOT_LABELS = {
  mainHand: '主手兵器',
  offHand: '副手箭囊',
  armor: '身甲猎衣',
  helm: '冠冕束巾',
  ring: '扳指护佩'
};

const RARITY_COLORS = {
  white: '#E6E2D8',
  common: '#E6E2D8',
  magic: '#59B2FF',
  rare: '#FFD84D',
  unique: '#D49B38',
  legendary: '#D49B38'
};

const RARITY_LABELS = {
  white: '凡品',
  common: '凡品',
  magic: '灵品',
  rare: '珍品',
  unique: '古宝传奇',
  legendary: '古宝传奇'
};

const CAMP_BUILDINGS = [
  { id: 'roster', title: '名士录', sub: '五美五杰羁绊', artKey: 'heroine_archer', accent: '#e69c56' },
  { id: 'teahouse', title: '清风茶馆', sub: '斗茶十五秒茶韵', artKey: 'shen_qingming', accent: '#81c995' },
  { id: 'herbarium', title: '山林药圃', sub: '晨露本草八卷', artKey: 'bai_zhi', accent: '#7bdcb5' },
  { id: 'smith', title: '百炼铁匠铺', sub: '三锤控温锻神兵', artKey: 'tieshou_laohu', accent: '#ff9f43' },
  { id: 'fishery', title: '古渡鱼篓', sub: '鱼干与跨游灵饵', artKey: 'river_fisher', accent: '#63b3ed' },
  { id: 'shop', title: '杂货与冰窖', sub: '解兽服胆封山珍', artKey: 'su_yueniang', accent: '#f28b82' },
  { id: 'bag', title: '行囊与灵符', sub: '披挂器械护身符', artKey: 'lu_qingzhou', accent: '#ffd166' },
  { id: 'bestiary', title: '山海兽谱', sub: '残卷拼合破要害', artKey: 'qingqiu_fox', accent: '#d6a2e8' }
];

const SHOP_TABS = [
  { key: 'meat', label: '解兽卖肉' },
  { key: 'cooking', label: '御膳灶台' },
  { key: 'herb', label: '白鹤药篓' },
  { key: 'supplies', label: '杂货军械' },
  { key: 'cellar', label: '御膳冰窖' }
];

const FORGE_AFFIX_KEYS = ['armorPen', 'steady', 'mf'];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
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

function fillRoundRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth || 1;
    ctx.stroke();
  }
}

function drawLegendaryGlowCard(ctx, x, y, w, h, r, fillStyle) {
  const pulse = 0.55 + 0.45 * Math.sin(Date.now() * 0.005);
  ctx.save();
  drawRoundedRectPath(ctx, x - 1, y - 1, w + 2, h + 2, r + 1);
  ctx.strokeStyle = `rgba(212, 155, 56, ${(0.35 + 0.45 * pulse).toFixed(3)})`;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.restore();
  fillRoundRect(
    ctx,
    x,
    y,
    w,
    h,
    r,
    fillStyle || 'rgba(34, 24, 14, 0.94)',
    `rgba(245, 192, 88, ${(0.72 + 0.28 * pulse).toFixed(3)})`,
    1.5
  );
}

function wrapChineseLines(ctx, text, maxWidth, maxLines) {
  const raw = String(text || '');
  if (!raw) return [];
  const paragraphs = raw.split('\n');
  const lines = [];
  for (let p = 0; p < paragraphs.length; p += 1) {
    let cur = '';
    const str = paragraphs[p];
    for (let i = 0; i < str.length; i += 1) {
      const next = cur + str[i];
      if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
        lines.push(cur);
        cur = str[i];
        if (maxLines && lines.length >= maxLines) {
          const last = lines[lines.length - 1];
          lines[lines.length - 1] = last.length > 1 ? `${last.slice(0, -1)}…` : last;
          return lines;
        }
      } else {
        cur = next;
      }
    }
    if (cur) {
      lines.push(cur);
      if (maxLines && lines.length >= maxLines) {
        return lines.slice(0, maxLines);
      }
    }
  }
  return lines;
}

function drawPortraitCircle(ctx, canvasNode, artKey, cx, cy, radius, borderColor) {
  const meta = AssetManifest.getPortraitRenderMeta(artKey);
  const sprite = AssetManifest.resolveCanvasSprite(canvasNode, artKey);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(26, 22, 18, 0.92)';
  ctx.fill();

  if (sprite) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, radius - 2), 0, Math.PI * 2);
    ctx.clip();
    const d = (radius - 1) * 2;
    ctx.drawImage(sprite, cx - d * 0.5, cy - d * 0.5, d, d);
    ctx.restore();
  } else {
    AssetManifest.drawGuofengSealBadge(ctx, cx, cy, Math.max(8, radius - 2), meta.sealText, meta.sealColor);
  }

  ctx.strokeStyle = borderColor || meta.sealColor || '#e6be74';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function createGameApp() {
  const rootBundle = PlatformAdapter.createGameRootCanvas();
  const canvas = rootBundle ? rootBundle.canvas : null;
  let ctx = rootBundle ? rootBundle.ctx : null;
  let metrics = rootBundle ? rootBundle.metrics : PlatformAdapter.getSystemMetrics();

  PlatformAdapter.enforceStatusBarStyle();

  const allData = DataRegistry.getAllData();
  let save = SaveContract.loadSave();
  if (PlatformAdapter.hasWx() && wx.__isPreviewShim === true) {
    AdManager.setPreviewMode(true);
  }
  AudioManager.init(Boolean(save.settings && save.settings.muted));
  AudioManager.playBgm('camp');
  OnlineSeedSync.syncWeeklyConfig();

  // 预热主包 WebP 贴图，并在首屏进入营地后静默触发双分包预下载与异步预载
  function prewarmAllSprites() {
    if (!canvas) return;
    AssetLoader.prewarmMainAssets(canvas);
    AssetLoader.prewarmSubpackages(canvas, () => {
      // 双分包加载完毕后无缝切换高清立绘与纯弹拨打击古风分包配乐
    });
  }
  prewarmAllSprites();

  const ui = {
    viewMode: 'camp',
    modalType: save.newbieGiftClaimed === true ? '' : 'newbieGift',
    shopTab: 'meat',
    selectedCharId: 'heroine_archer',
    herbBookIdx: 0,
    forgeAffixKey: 'armorPen',
    pendingUniqueSalvage: null,
    campScrollY: 0,
    campMaxScroll: 0,
    modalScrollY: 0,
    modalMaxScroll: 0,
    settlement: null,
    pendingFollowup: null,
    activeEncounter: null,
    activeBonfire: null,
    teaQuiz: {
      active: false,
      stepIndex: 0,
      timeLeft: 15,
      questions: [],
      currentQ: null
    },
    teaBrew: null,
    forgeGame: null,
    dissectGame: null,
    bestiaryPuzzle: null,
    fishingSession: null,
    miningSession: null,
    cookingSession: null,
    alchemySession: null,
    willowSession: null,
    questLastReply: '',
    questOutroCard: null,
    toast: {
      text: '',
      timer: 0
    },
    hitTargets: [],
    huntButtons: {
      back: null,
      mute: null,
      focus: null,
      elixir: null,
      refill: null,
      settle: null,
      bossSupply: null,
      towerP1: null,
      desperateWatch: null,
      desperateRetreat: null
    }
  };

  let rafHandle = null;
  let lastFrameMs = Date.now();
  let running = true;
  let isHidden = false;
  function clonePlainSnapshot(val) {
    if (val === null || val === undefined || typeof val !== 'object') return val;
    try {
      return JSON.parse(JSON.stringify(val));
    } catch (err) {
      return val;
    }
  }
  let pointerState = {
    active: false,
    touchId: null,
    startX: 0,
    startY: 0,
    lastY: 0,
    moved: false,
    scrollTarget: ''
  };
  const activeHuntTouches = {};

  function showToast(msg) {
    const clean = String(msg || '').trim();
    if (!clean) return;
    ui.toast.text = clean;
    ui.toast.timer = 2.6;
  }

  function resetModalSubGames() {
    ui.teaQuiz.active = false;
    ui.teaQuiz.timeLeft = 15;
    ui.teaQuiz.questions = [];
    ui.teaQuiz.currentQ = null;
    ui.teaBrew = null;
    ui.forgeGame = null;
    ui.dissectGame = null;
    ui.bestiaryPuzzle = null;
    ui.fishingSession = null;
    ui.miningSession = null;
    ui.cookingSession = null;
    ui.alchemySession = null;
    ui.willowSession = null;
    ui.pendingUniqueSalvage = null;
    ui.questLastReply = '';
    ui.questOutroCard = null;
  }

  function openModal(name, extra) {
    resetModalSubGames();
    ui.modalType = name || '';
    ui.modalScrollY = 0;
    if (extra && extra.shopTab) {
      ui.shopTab = extra.shopTab;
    }
    if (extra && extra.charId) {
      ui.selectedCharId = extra.charId;
    }
    if (name === 'teahouse') {
      AudioManager.playVoice('shen_qingming');
    } else if (name === 'herbarium') {
      AudioManager.playVoice('bai_zhi');
    } else if (name === 'smith') {
      AudioManager.playVoice('tieshou_laohu');
    } else if (name === 'fishery') {
      AudioManager.playVoice('river_fisher');
    } else if (name === 'shop') {
      AudioManager.playVoice(ui.shopTab === 'cellar' ? 'su_yueniang' : 'lu_qingzhou');
    } else if (name === 'bestiary') {
      AudioManager.playVoice('qingqiu_fox');
    } else if (name === 'bondStory') {
      AudioManager.playVoice(ui.selectedCharId);
    }
  }

  function closeModal() {
    resetModalSubGames();
    ui.modalType = '';
    ui.modalScrollY = 0;
  }

  const huntController = HuntController.createHuntController({
    getSave: () => save,
    getAllData: () => allData,
    getMetrics: () => metrics,
    getCanvas: () => canvas,
    showToast,
    onConcluded: (result) => {
      ui.viewMode = 'camp';
      ui.settlement = result ? result.settlement : null;
      ui.pendingFollowup = result ? result.followup : null;
      ui.modalType = 'settlement';
      ui.modalScrollY = 0;
    }
  });

  function startHuntAct(actId, opts) {
    closeModal();
    const res = huntController.startAct(actId, opts);
    if (!res.ok) {
      return res;
    }
    ui.viewMode = 'hunt';
    ui.campScrollY = 0;
    return res;
  }

  function concludeHuntIfActive() {
    if (ui.viewMode !== 'hunt' || !huntController.isActive()) {
      return null;
    }
    return huntController.concludeRound();
  }

  function closeSettlementAndRunFollowup() {
    const followup = ui.pendingFollowup;
    ui.settlement = null;
    ui.pendingFollowup = null;
    ui.modalScrollY = 0;
    if (!followup) {
      ui.modalType = '';
      return;
    }
    if (followup.type === 'encounter' && followup.data) {
      ui.activeEncounter = followup.data;
      ui.modalType = 'encounter';
      AudioManager.playVoice(followup.data.speakerId);
      return;
    }
    if (followup.type === 'comfort') {
      ui.modalType = 'comfort';
      AudioManager.playVoice('su_yueniang');
      return;
    }
    if (followup.type === 'bonfire' && followup.data) {
      ui.activeBonfire = followup.data;
      ui.modalType = 'bonfire';
      AudioManager.playVoice(followup.data.charId);
      return;
    }
    ui.modalType = '';
  }

  function claimSettlementBounty() {
    if (!ui.settlement || ui.settlement.bountyClaimed) return;
    AdGuard.requestRewardedAction(
      save,
      '猎获侠客犒赏',
      (res) => {
        save.gold += 45;
        SaveContract.persistSave(save);
        if (ui.settlement) {
          ui.settlement.bountyClaimed = true;
        }
        AudioManager.play('hit_crit');
        showToast(`${res.message} 额外获赠四十五猎金！`);
      },
      (errMsg) => {
        showToast(errMsg);
      }
    );
  }

  function registerHit(id, x, y, w, h, onTap, clipRect) {
    ui.hitTargets.push({
      id,
      x,
      y,
      w,
      h,
      onTap,
      clipRect: clipRect || null
    });
  }

  function pointInRect(px, py, r) {
    if (!r) return false;
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function drawButton(id, x, y, w, h, label, opts) {
    const cfg = opts || {};
    const bg = cfg.disabled ? 'rgba(56, 54, 50, 0.72)' : (cfg.bg || 'rgba(138, 42, 30, 0.92)');
    const border = cfg.disabled ? 'rgba(130, 124, 114, 0.5)' : (cfg.border || '#e6be74');
    const textColor = cfg.disabled ? '#9c968d' : (cfg.textColor || '#fff4dc');
    const fontSize = cfg.fontSize || 12;
    const radius = cfg.radius !== undefined ? cfg.radius : 8;

    fillRoundRect(ctx, x, y, w, h, radius, bg, border, cfg.lineWidth || 1.2);
    ctx.save();
    ctx.fillStyle = textColor;
    ctx.font = `${cfg.bold === false ? '' : 'bold '}${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label || ''), x + w * 0.5, y + h * 0.5 + 0.5);
    ctx.restore();

    if (!cfg.disabled && typeof cfg.onTap === 'function') {
      registerHit(id, x, y, w, h, cfg.onTap, cfg.clipRect);
    }
  }

  function getActiveHeroCfg() {
    const chars = (allData.characters && allData.characters.characters) || [];
    return chars.find((c) => c.id === save.heroId) || chars[0] || {
      id: 'hero_hunter',
      name: '秦烈',
      title: '束发唐甲猎魂师'
    };
  }

  function getDifficultyLabel(diffKey) {
    const found = DIFFICULTY_OPTIONS.find((d) => d.key === diffKey);
    return found ? found.label : '凡尘境';
  }

  // ==================== 营地主界面绘制 ====================
  function renderCampView() {
    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const menuRect = metrics.menuRect;
    const safeTop = metrics.safeTop;
    const safeBottom = metrics.safeBottom;

    // 1. 营地水墨山林远景底图（优先加载主包 bg_camp.webp + 暗墨微晕）
    const bgSprite = AssetLoader.resolveSprite(canvas, 'bg_camp') || AssetManifest.resolveCanvasSprite(canvas, 'bg_forest_mist');
    if (bgSprite) {
      ctx.drawImage(bgSprite, 0, 0, w, h);
      const veil = ctx.createLinearGradient(0, 0, 0, h);
      veil.addColorStop(0, 'rgba(12, 16, 22, 0.80)');
      veil.addColorStop(0.45, 'rgba(15, 20, 26, 0.74)');
      veil.addColorStop(1, 'rgba(10, 13, 18, 0.92)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#101820');
      grad.addColorStop(1, '#0b0e13');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. 顶部胶囊避让区标题栏（严格限定在 x < menuRect.left - 8，主标题严格固定为 山海猎魂录）
    const barY = menuRect.top;
    const barH = menuRect.height;
    const capsuleSafeRight = Math.max(8, (Number(menuRect.left) || (w - 94)) - 10);
    const muteBtnW = 44;
    const canShowMute = capsuleSafeRight >= muteBtnW + 8;
    const muteBtnX = Math.max(8, capsuleSafeRight - muteBtnW);
    const titleMaxW = canShowMute ? Math.max(0, muteBtnX - 18) : Math.max(0, capsuleSafeRight - 12);

    ctx.save();
    ctx.fillStyle = '#f4d99b';
    ctx.font = `bold ${metrics.isCompactScreen ? 16 : 18}px serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (titleMaxW >= 48) {
      ctx.fillText('山海猎魂录', 12, barY + barH * 0.5, titleMaxW);
    }
    ctx.restore();

    const isMutedNow = AudioManager.isMuted();
    if (canShowMute) {
      drawButton(
        'camp_mute',
        muteBtnX,
        barY + 3,
        muteBtnW,
        barH - 6,
        isMutedNow ? '静' : '乐',
        {
          bg: isMutedNow ? 'rgba(34, 38, 46, 0.88)' : 'rgba(138, 48, 28, 0.90)',
          border: isMutedNow ? '#8c96a4' : '#f4d284',
          textColor: isMutedNow ? '#b8c0cc' : '#fff4d4',
          fontSize: 13,
          radius: 13,
          onTap: () => {
            const nextMuted = AudioManager.toggleMute();
            save.settings.muted = nextMuted;
            SaveContract.persistSave(save);
            showToast(nextMuted ? '已切换为静默模式' : '已开启国风配乐与音效');
          }
        }
      );
    }

    // 3. 可滚动营地主体容器（位于 safeTop 之下，底部预留 safeBottom）
    const viewTop = safeTop;
    const viewH = Math.max(200, h - viewTop - safeBottom);
    const clipRect = { x: 0, y: viewTop, w, h: viewH };

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    ctx.clip();

    const padX = 12;
    const innerW = w - padX * 2;
    let curY = viewTop + 4 - ui.campScrollY;

    // 3A-0. 未领新手大礼包时，在营地醒目置顶补领入口
    if (save.newbieGiftClaimed !== true) {
      const giftBarH = 48;
      fillRoundRect(ctx, padX, curY, innerW, giftBarH, 10, 'rgba(128, 34, 24, 0.94)', '#ffd479', 1.4);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffe599';
      ctx.font = 'bold 13px serif';
      ctx.fillText('初入山海 · 新手大礼包', padX + 12, curY + 8);
      ctx.fillStyle = '#f6dbc0';
      ctx.font = '10px sans-serif';
      ctx.fillText('精铁羽箭五十 · 猎金三百 · 破甲灵箭 · 灵符 · 疗伤散', padX + 12, curY + 27);
      ctx.restore();
      drawButton(
        'camp_newbie_gift_entry',
        padX + innerW - 76,
        curY + 11,
        66,
        26,
        '立即领取',
        {
          bg: 'rgba(202, 134, 28, 0.96)',
          border: '#fff2b2',
          textColor: '#241206',
          fontSize: 11,
          radius: 7,
          clipRect,
          onTap: () => openModal('newbieGift')
        }
      );
      curY += giftBarH + 8;
    }

    // 3A. 猎手状态与资源铭牌卡（含修行重数、自由潜能红点与暗金封圣动态铭牌）
    const heroCfg = getActiveHeroCfg();
    const effStats = SaveContract.computeEffectiveStats(save);
    const prog = CharacterProgression.ensureProgressionState(save);
    const remainFree = AdGuard.getRemainingFreeAssists(save);
    const hasTitle = Boolean(prog.titleUnlocked && prog.titleName);
    const hasBuffLine = Boolean(save.nextRoundBuff && save.nextRoundBuff.teaName);
    const heroCardH = (hasBuffLine ? 120 : 102) + (hasTitle ? 18 : 0);

    if (hasTitle) {
      drawLegendaryGlowCard(ctx, padX, curY, innerW, heroCardH, 12, 'rgba(26, 20, 14, 0.94)');
    } else {
      fillRoundRect(ctx, padX, curY, innerW, heroCardH, 12, 'rgba(22, 27, 34, 0.9)', 'rgba(230, 190, 116, 0.45)', 1.2);
    }
    drawPortraitCircle(ctx, canvas, heroCfg.id, padX + 36, curY + 42, 26, '#e6be74');
    registerHit('hero_portrait_tap', padX + 8, curY + 12, 58, 60, () => {
      openModal('roster');
    }, clipRect);

    const textX = padX + 72;
    ctx.save();
    ctx.fillStyle = '#f8e5bd';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${heroCfg.name} · 修行${prog.level}重`, textX, curY + 9);

    let titleOffset = 0;
    if (hasTitle) {
      const shimmer = 0.72 + 0.28 * Math.sin(Date.now() * 0.006);
      ctx.fillStyle = `rgba(255, 214, 102, ${shimmer.toFixed(2)})`;
      ctx.font = 'bold 11px serif';
      ctx.fillText(`★ ${prog.titleName}`, textX, curY + 26);
      titleOffset = 18;
    }

    ctx.fillStyle = '#d3c7b4';
    ctx.font = '11px sans-serif';
    ctx.fillText(
      `猎金 ${save.gold}  |  羽箭 ${save.arrows}  |  精粹 ${save.essence || 0}`,
      textX,
      curY + 29 + titleOffset
    );
    ctx.fillStyle = effStats.netResist < 0 ? '#ff9b82' : '#9ec7b8';
    ctx.fillText(
      `伤害 ${effStats.atk}  全抗 ${effStats.netResist}%  寻宝 ${effStats.mf}%  气血 ${effStats.maxHp}`,
      textX,
      curY + 46 + titleOffset
    );
    ctx.restore();

    // 右上角【潜能修行】按钮 + 自由潜能点国风红点角标
    const potBtnW = prog.unspentPoints > 0 ? 74 : 62;
    drawButton(
      'camp_potential_btn',
      padX + innerW - potBtnW - 8,
      curY + 7,
      potBtnW,
      22,
      prog.unspentPoints > 0 ? `可加点(${prog.unspentPoints})` : '潜能修行',
      {
        bg: prog.unspentPoints > 0 ? 'rgba(176, 44, 30, 0.96)' : 'rgba(42, 54, 72, 0.92)',
        border: prog.unspentPoints > 0 ? '#ffe082' : '#8ab4f8',
        fontSize: 10,
        radius: 6,
        clipRect,
        onTap: () => openModal('potential')
      }
    );

    // 免费补满基础羽箭 + 快捷购箭 + 侠客援手补箭三联按钮
    const rowAvailW = innerW - 80;
    const gapB = 5;
    const refillW = Math.floor(rowAvailW * 0.30);
    const buyW = Math.floor(rowAvailW * 0.30);
    const assistW = rowAvailW - refillW - buyW - gapB * 2;
    const lowArrows = (save.arrows || 0) < 30;
    const btnRowY = curY + 66 + titleOffset;

    drawButton(
      'camp_free_refill_arrows',
      textX,
      btnRowY,
      refillW,
      22,
      '免费补满',
      {
        bg: lowArrows ? 'rgba(34, 108, 86, 0.96)' : 'rgba(32, 48, 52, 0.88)',
        border: lowArrows ? '#ffd479' : '#6cbca8',
        fontSize: 10,
        radius: 6,
        clipRect,
        onTap: () => {
          const res = SaveContract.refillCampBaseArrows(save, 30);
          if (res.ok) AudioManager.play('hit_crit');
          showToast(res.message);
        }
      }
    );

    drawButton(
      'camp_buy_arrows',
      textX + refillW + gapB,
      btnRowY,
      buyW,
      22,
      '购箭二十',
      {
        bg: 'rgba(42, 62, 56, 0.92)',
        border: '#7bdcb5',
        fontSize: 10,
        radius: 6,
        clipRect,
        onTap: () => {
          if (save.gold < 30) {
            showToast('猎金不足三十，可先免费补满羽箭或卖肉换金');
            return;
          }
          save.gold -= 30;
          save.arrows += 20;
          SaveContract.persistSave(save);
          AudioManager.play('hit_meat');
          showToast('已添置精制羽箭二十支！');
        }
      }
    );

    drawButton(
      'camp_free_assist',
      textX + refillW + buyW + gapB * 2,
      btnRowY,
      assistW,
      22,
      `侠客援手(${remainFree}/${ReleaseConfig.DAILY_FREE_ASSIST_MAX})`,
      {
        bg: 'rgba(130, 56, 26, 0.92)',
        border: '#f0b86e',
        fontSize: 10,
        radius: 6,
        clipRect,
        onTap: () => {
          AdGuard.requestRewardedAction(
            save,
            '出猎羽箭支援',
            (res) => {
              save.arrows += 16;
              SaveContract.persistSave(save);
              AudioManager.play('hit_crit');
              showToast(res.message);
            },
            (errMsg) => showToast(errMsg)
          );
        }
      }
    );

    if (hasBuffLine) {
      ctx.save();
      ctx.fillStyle = '#92f2c4';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const resAdd = Number(save.nextRoundBuff.resistBonus) || 0;
      const resStr = resAdd > 0 ? ` · 全抗+${resAdd}%` : '';
      ctx.fillText(
        `已奉膳茶：${save.nextRoundBuff.teaName}${resStr}（余${save.nextRoundBuff.remainingRounds || 1}局）`,
        padX + 12,
        btnRowY + 27
      );
      ctx.restore();
    }

    curY += heroCardH + 8;

    // 3A-2. 当前五幕主线卷轴 + 今日山海三签 + 每日休闲射柳戏快捷条
    const qView = QuestEngine.getCurrentQuestView(save);
    const lotsView = CampProfessions.getDailyThreeLotsView(save);
    const qBarH = 44;
    fillRoundRect(
      ctx,
      padX,
      curY,
      innerW,
      qBarH,
      9,
      qView.canClaim ? 'rgba(108, 44, 24, 0.95)' : 'rgba(24, 30, 40, 0.92)',
      qView.canClaim ? '#ffd479' : 'rgba(216, 182, 118, 0.45)',
      qView.canClaim ? 1.5 : 1
    );
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = qView.canClaim ? '#ffe58f' : '#f4d694';
    ctx.font = 'bold 11px serif';
    const qProgTag = qView.canClaim ? '（可领赏）' : `(${qView.progressCount}/${qView.targetCount})`;
    const qTitleLine = qView.allCleared
      ? '五幕宿命长卷已圆满（15/15）'
      : `主线卷轴·【${qView.quest.title}】${qProgTag}`;
    ctx.fillText(qTitleLine, padX + 10, curY + 6);
    ctx.fillStyle = '#bcc8d6';
    ctx.font = '10px sans-serif';
    const qSubLine = qView.allCleared
      ? '苍梧子遗志已成，山海清宁'
      : String(qView.quest.objectiveText || '').slice(0, 22);
    ctx.fillText(qSubLine, padX + 10, curY + 24);
    ctx.restore();
    registerHit('camp_quest_scroll_btn', padX, curY, innerW - 146, qBarH, () => {
      openModal('quest');
    }, clipRect);

    drawButton('camp_daily_lots_btn', padX + innerW - 142, curY + 8, 68, 28, `三签(${lotsView.doneCount}/3)`, {
      bg: lotsView.canClaim ? 'rgba(164, 96, 22, 0.96)' : 'rgba(34, 52, 66, 0.92)',
      border: lotsView.canClaim ? '#ffe28a' : '#7cc4fa',
      fontSize: 10,
      radius: 7,
      clipRect,
      onTap: () => openModal('dailyLots')
    });
    drawButton('camp_willow_btn', padX + innerW - 70, curY + 8, 62, 28, '射柳戏', {
      bg: 'rgba(38, 86, 62, 0.94)',
      border: '#81c995',
      fontSize: 10,
      radius: 7,
      clipRect,
      onTap: () => openModal('willow')
    });

    curY += qBarH + 8;

    // 3B. 三周目难度境界切换条（凡尘境 1-20重 / 凶兽境 21-40重 / 荒神境 41-60重）
    const diffGap = 8;
    const diffW = (innerW - diffGap * 2) / 3;
    for (let i = 0; i < DIFFICULTY_OPTIONS.length; i += 1) {
      const opt = DIFFICULTY_OPTIONS[i];
      const dx = padX + i * (diffW + diffGap);
      const active = save.difficulty === opt.key;
      const unlocked = CharacterProgression.isDifficultyUnlocked(save, opt.key);
      fillRoundRect(
        ctx,
        dx,
        curY,
        diffW,
        42,
        9,
        active ? 'rgba(146, 48, 30, 0.94)' : (unlocked ? 'rgba(24, 30, 38, 0.85)' : 'rgba(22, 24, 28, 0.72)'),
        active ? '#ffd479' : (unlocked ? 'rgba(160, 146, 118, 0.42)' : 'rgba(110, 110, 110, 0.35)'),
        active ? 1.6 : 1
      );
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = active ? '#fff5d6' : (unlocked ? '#d6cab6' : '#858d96');
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(unlocked ? opt.label : `${opt.label}·锁`, dx + diffW * 0.5, curY + 6);
      ctx.fillStyle = active ? '#f6d59a' : '#96a0ac';
      ctx.font = '10px sans-serif';
      ctx.fillText(opt.desc, dx + diffW * 0.5, curY + 24);
      ctx.restore();
      registerHit(`diff_${opt.key}`, dx, curY, diffW, 42, () => {
        const sw = CharacterProgression.trySwitchDifficulty(save, opt.key);
        if (!sw.ok) {
          showToast(sw.message);
          return;
        }
        SaveContract.persistSave(save);
        AudioManager.play('hit_meat');
        showToast(sw.message);
      }, clipRect);
    }

    curY += 52;

    // 3C. 三境猎场出征区（附第40重吞天饕餮标识）
    ctx.save();
    ctx.fillStyle = '#f2d394';
    ctx.font = 'bold 13px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('壹 · 山海三境出猎', padX + 2, curY);
    ctx.fillStyle = '#9aa8b8';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`最高战绩 ${save.statsRecord.highestScore || 0} 分`, padX + innerW - 2, curY + 1);
    ctx.restore();
    curY += 20;

    const acts = (allData.scenes && allData.scenes.acts) || [];
    for (let i = 0; i < acts.length; i += 1) {
      const act = acts[i];
      const cardH = 56;
      fillRoundRect(ctx, padX, curY, innerW, cardH, 10, 'rgba(20, 26, 33, 0.92)', 'rgba(220, 184, 116, 0.42)', 1.1);

      // 左侧背景缩略图裁剪
      const actBg = AssetManifest.resolveCanvasSprite(canvas, `bg_${act.id}`);
      ctx.save();
      drawRoundedRectPath(ctx, padX + 1, curY + 1, 74, cardH - 2, 9);
      ctx.clip();
      if (actBg) {
        ctx.drawImage(actBg, padX, curY, 76, cardH);
      } else {
        ctx.fillStyle = (act.palette && act.palette.skyTop) || '#1c2b36';
        ctx.fillRect(padX, curY, 76, cardH);
      }
      ctx.fillStyle = 'rgba(10, 14, 20, 0.25)';
      ctx.fillRect(padX, curY, 76, cardH);
      ctx.restore();

      // 镇关首领头像圆印
      const bossKey = (act.id === 'shennong_gorge' && save.difficulty !== 'normal') ? 'boss_taotie' : act.bossId;
      drawPortraitCircle(ctx, canvas, bossKey, padX + 38, curY + cardH * 0.5, 20, '#f0c878');

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#fae8c5';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(act.name, padX + 82, curY + 8);

      ctx.fillStyle = '#b9c6d4';
      ctx.font = '10px sans-serif';
      const subText = (act.id === 'shennong_gorge' && save.difficulty !== 'normal')
        ? '镇关巨兽 · 可惊醒第四十重吞天饕餮'
        : (act.subtitle || '横风抛物线实景狩猎');
      const subLines = wrapChineseLines(ctx, subText, innerW - 162, 2);
      for (let s = 0; s < subLines.length; s += 1) {
        ctx.fillText(subLines[s], padX + 82, curY + 26 + s * 13);
      }
      ctx.restore();

      drawButton(
        `start_act_${act.id}`,
        padX + innerW - 72,
        curY + 14,
        62,
        28,
        '出猎',
        {
          bg: 'rgba(156, 46, 30, 0.95)',
          border: '#ffd275',
          fontSize: 12,
          radius: 8,
          clipRect,
          onTap: () => {
            startHuntAct(act.id);
          }
        }
      );

      curY += cardH + 6;
    }

    // 3C-2. 通天塔·不周试炼（通关第一幕第三关玄铁黑熊王解锁，每日3次）
    const towerUnlocked = SaveContract.isTowerUnlocked(save);
    const towerRemain = SaveContract.getTowerRemainingRuns(save);
    const towerFrozen = Boolean(save.tower && save.tower.clockFrozen);
    const towerCardH = 60;
    drawLegendaryGlowCard(ctx, padX, curY, innerW, towerCardH, 10, 'rgba(28, 18, 22, 0.95)');
    drawPortraitCircle(ctx, canvas, 'boss_taotie', padX + 38, curY + towerCardH * 0.5, 20, '#ffd166');
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffd875';
    ctx.font = 'bold 12px serif';
    ctx.fillText(`通天塔·不周试炼（今日剩余 ${towerRemain}/3）`, padX + 68, curY + 8);
    ctx.fillStyle = towerFrozen ? '#ff7b6b' : '#d6c8e8';
    ctx.font = '10px sans-serif';
    const towerSub = towerFrozen
      ? '天机时序异常：试炼已暂时冻结'
      : (towerUnlocked
        ? '十层攀登 · 五凶车轮战 · 真假魔神决战（羽箭无限）'
        : '通关第一幕第三关玄铁黑熊王解锁登塔资格');
    const towerLines = wrapChineseLines(ctx, towerSub, innerW - 148, 2);
    for (let tl = 0; tl < towerLines.length; tl += 1) {
      ctx.fillText(towerLines[tl], padX + 68, curY + 26 + tl * 13);
    }
    ctx.restore();
    const towerJieDu = TowerController.computeTowerJieDu(save.tower && save.tower.selectedJieDuContracts);
    drawButton(
      'tower_contract_btn',
      padX + innerW - 128,
      curY + 15,
      52,
      30,
      towerJieDu > 0 ? `${towerJieDu}劫` : '劫数',
      {
        bg: 'rgba(64, 34, 88, 0.94)',
        border: '#c084fc',
        fontSize: 11,
        radius: 8,
        clipRect,
        onTap: () => openModal('towerContract')
      }
    );
    drawButton(
      'start_tower_btn',
      padX + innerW - 72,
      curY + 15,
      62,
      30,
      towerUnlocked ? '登塔' : '未解锁',
      {
        disabled: !towerUnlocked || towerFrozen || towerRemain <= 0,
        bg: towerUnlocked ? 'rgba(138, 42, 92, 0.96)' : 'rgba(42, 46, 54, 0.85)',
        border: '#ffd166',
        fontSize: 12,
        radius: 8,
        clipRect,
        onTap: () => {
          startTowerHunt({ startFloor: 1 });
        }
      }
    );
    curY += towerCardH + 8;

    // 3D. 青松村八大营地坊市与名士入口（2列×4行）
    ctx.save();
    ctx.fillStyle = '#f2d394';
    ctx.font = 'bold 13px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('贰 · 青松营地坊市与名士', padX + 2, curY);
    ctx.restore();
    curY += 18;

    const colGap = 8;
    const tileW = (innerW - colGap) * 0.5;
    const tileH = 52;
    for (let i = 0; i < CAMP_BUILDINGS.length; i += 1) {
      const b = CAMP_BUILDINGS[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = padX + col * (tileW + colGap);
      const by = curY + row * (tileH + 6);
      const smithUnlocked = save.difficulty !== 'normal' || QuestEngine.isFeatureUnlocked(save, 'mining') || QuestEngine.isFeatureUnlocked(save, 'forging');
      const lockedSmith = b.id === 'smith' && !smithUnlocked;

      fillRoundRect(
        ctx,
        bx,
        by,
        tileW,
        tileH,
        10,
        lockedSmith ? 'rgba(28, 30, 34, 0.8)' : 'rgba(22, 28, 36, 0.9)',
        lockedSmith ? 'rgba(130, 130, 130, 0.35)' : 'rgba(224, 188, 120, 0.42)',
        1.1
      );

      drawPortraitCircle(ctx, canvas, b.artKey, bx + 28, by + tileH * 0.5, 20, b.accent);

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = lockedSmith ? '#9b9b9b' : '#f8e6c2';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(b.title, bx + 54, by + 13);
      ctx.fillStyle = lockedSmith ? '#7c8187' : '#a8b6c4';
      ctx.font = '10px sans-serif';
      ctx.fillText(lockedSmith ? '完成断弦残铁开炉' : b.sub, bx + 54, by + 34);
      ctx.restore();

      registerHit(`building_${b.id}`, bx, by, tileW, tileH, () => {
        if (lockedSmith) {
          showToast('完成第一幕任务【断弦残铁】或踏入凶兽境即可开启灵脉铁匠铺！');
          return;
        }
        openModal(b.id);
      }, clipRect);
    }

    const totalContentBottom = curY + Math.ceil(CAMP_BUILDINGS.length / 2) * (tileH + 8) + 16;
    const contentHeight = totalContentBottom - (viewTop + 4 - ui.campScrollY);
    ui.campMaxScroll = Math.max(0, contentHeight - viewH);
    ui.campScrollY = clamp(ui.campScrollY, 0, ui.campMaxScroll);

    ctx.restore();
  }

  // ==================== 营地弹窗统一壳与内容绘制 ====================
  function renderActiveModal() {
    if (!ui.modalType) return;

    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const safeTop = metrics.safeTop;
    const safeBottom = metrics.safeBottom;

    // 半透明暗墨遮罩（拦截底层营地主体区点击穿透，同时保留顶部安全区「乐/静」开关）
    ctx.fillStyle = 'rgba(5, 8, 12, 0.78)';
    ctx.fillRect(0, 0, w, h);
    registerHit('modal_backdrop_guard', 0, safeTop, w, Math.max(100, h - safeTop), () => {});

    const mx = 10;
    const my = safeTop;
    const mw = w - 20;
    const mh = Math.max(260, h - safeTop - safeBottom - 12);

    fillRoundRect(ctx, mx, my, mw, mh, 14, 'rgba(20, 24, 31, 0.97)', '#d4af68', 1.5);

    const titles = {
      newbieGift: '初入山海 · 新手大礼包',
      potential: '潜能修行 · 四维自由加点',
      quest: '苍梧遗卷 · 五幕主线任务',
      willow: '百步穿杨 · 每日射柳戏',
      dailyLots: '今日山海三签 · 守山日俸',
      towerContract: '不周劫数契约 · 每周天象',
      roster: '青松名士录 · 五美五杰',
      bondStory: '名士羁绊与山海绝学',
      teahouse: '清风茶馆 · 沈清茗',
      herbarium: '山林药圃与本草丹炉 · 白芷',
      smith: '灵脉挖矿与百炼铁匠铺 · 老胡',
      fishery: '古渡垂钓与跨游鱼篓 · 渔翁',
      shop: '山脚杂货、御膳灶台与冰窖',
      bag: '随身行囊与护身符专袋',
      bestiary: '大荒博物 · 山海兽谱',
      settlement: '本局猎获结算',
      encounter: '山海秘境奇遇',
      comfort: '迎客客栈 · 驱寒热汤',
      bonfire: '青松篝火夜话'
    };

    const headerH = 44;
    fillRoundRect(ctx, mx, my, mw, headerH, 14, 'rgba(34, 28, 22, 0.95)', null, 0);
    ctx.save();
    ctx.fillStyle = '#f6dca0';
    ctx.font = 'bold 15px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(titles[ui.modalType] || '青松营地', mx + 14, my + headerH * 0.5);
    ctx.restore();

    if (ui.modalType !== 'settlement') {
      drawButton(
        'modal_close_btn',
        mx + mw - 62,
        my + 8,
        52,
        28,
        ui.modalType === 'bondStory' ? '返回' : '关闭',
        {
          bg: 'rgba(92, 34, 28, 0.92)',
          border: '#e5b870',
          fontSize: 12,
          radius: 7,
          onTap: () => {
            if (ui.modalType === 'bondStory') {
              openModal('roster');
            } else {
              closeModal();
            }
          }
        }
      );
    }

    const bodyRect = {
      x: mx + 10,
      y: my + headerH + 6,
      w: mw - 20,
      h: mh - headerH - 14
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(bodyRect.x, bodyRect.y, bodyRect.w, bodyRect.h);
    ctx.clip();

    const startY = bodyRect.y + 4 - ui.modalScrollY;
    let endY = startY;

    if (ui.modalType === 'newbieGift') {
      endY = drawNewbieGiftModal(bodyRect, startY);
    } else if (ui.modalType === 'potential') {
      endY = drawPotentialModal(bodyRect, startY);
    } else if (ui.modalType === 'quest') {
      endY = drawQuestModal(bodyRect, startY);
    } else if (ui.modalType === 'willow') {
      endY = drawWillowModal(bodyRect, startY);
    } else if (ui.modalType === 'dailyLots') {
      endY = drawDailyLotsModal(bodyRect, startY);
    } else if (ui.modalType === 'towerContract') {
      endY = drawTowerContractModal(bodyRect, startY);
    } else if (ui.modalType === 'roster') {
      endY = drawRosterModal(bodyRect, startY);
    } else if (ui.modalType === 'bondStory') {
      endY = drawBondStoryModal(bodyRect, startY);
    } else if (ui.modalType === 'teahouse') {
      endY = drawTeahouseModal(bodyRect, startY);
    } else if (ui.modalType === 'herbarium') {
      endY = drawHerbariumModal(bodyRect, startY);
    } else if (ui.modalType === 'smith') {
      endY = drawSmithModal(bodyRect, startY);
    } else if (ui.modalType === 'fishery') {
      endY = drawFisheryModal(bodyRect, startY);
    } else if (ui.modalType === 'shop') {
      endY = drawShopModal(bodyRect, startY);
    } else if (ui.modalType === 'bag') {
      endY = drawBagModal(bodyRect, startY);
    } else if (ui.modalType === 'bestiary') {
      endY = drawBestiaryModal(bodyRect, startY);
    } else if (ui.modalType === 'settlement') {
      endY = drawSettlementModal(bodyRect, startY);
    } else if (ui.modalType === 'encounter') {
      endY = drawEncounterModal(bodyRect, startY);
    } else if (ui.modalType === 'comfort') {
      endY = drawComfortModal(bodyRect, startY);
    } else if (ui.modalType === 'bonfire') {
      endY = drawBonfireModal(bodyRect, startY);
    }

    const contentH = endY - startY + 18;
    ui.modalMaxScroll = Math.max(0, contentH - bodyRect.h);
    ui.modalScrollY = clamp(ui.modalScrollY, 0, ui.modalMaxScroll);

    ctx.restore();
  }

  function drawPotentialModal(rect, startY) {
    let y = startY;
    const prog = CharacterProgression.ensureProgressionState(save);
    const effStats = SaveContract.computeEffectiveStats(save);
    const expReq = CharacterProgression.getExpRequiredForLevel(prog.level);

    // 顶部修行重数、历练条与待分配潜能
    fillRoundRect(ctx, rect.x, y, rect.w, 86, 10, 'rgba(30, 26, 22, 0.94)', '#ffd479', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe599';
    ctx.font = 'bold 14px serif';
    const paragonStr = prog.paragonPoints > 0 ? ` · 封圣印记+${prog.paragonPoints}%寻宝` : '';
    ctx.fillText(`当前境界：修行${prog.level}重（待分配潜能 ${prog.unspentPoints} 点）`, rect.x + 12, y + 10);
    ctx.fillStyle = '#c4cdd6';
    ctx.font = '11px sans-serif';
    ctx.fillText(`历练进度：${prog.exp}/${expReq}${paragonStr}`, rect.x + 12, y + 32);
    ctx.fillStyle = effStats.netResist < 0 ? '#ff8a75' : '#92f2c4';
    ctx.fillText(
      `总伤 ${effStats.atk} · 破甲 ${effStats.armorPen} · 蓄力提速+${Math.round(effStats.drawSpeedBonus * 100)}% · 净抗性 ${effStats.netResist}%`,
      rect.x + 12,
      y + 50
    );
    ctx.fillStyle = '#a8d8f0';
    ctx.fillText(
      `气血 ${effStats.maxHp} · 内力 ${effStats.qiCap} · 寻宝吉运 ${effStats.mf}% · 元素增伤+${Math.round((effStats.elemDmgBonus || 0) * 100)}%`,
      rect.x + 12,
      y + 67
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

    fillRoundRect(ctx, rect.x, y, rect.w, 68, 10, 'rgba(34, 22, 44, 0.94)', '#c084fc', 1.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = 'bold 13px serif';
    ctx.fillText(`本周天象：${weekly.weatherTheme.label}`, rect.x + 12, y + 10);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px sans-serif';
    ctx.fillText(`当前不周劫数：第 ${curJieDu} 劫（古宝掉率递增 · 历史最高 ${save.tower.highestJieDuCleared || 0} 劫）`, rect.x + 12, y + 32);
    ctx.fillStyle = '#ffd479';
    ctx.font = '10px sans-serif';
    ctx.fillText(unlocked ? '自由勾选下方劫度契约，每升一劫古宝权重提升' : '首通通天塔第十层或踏入荒神境后解锁不周劫数', rect.x + 12, y + 50);
    ctx.restore();
    y += 76;

    const list = ((allData.professions && allData.professions.towerContracts && allData.professions.towerContracts.contracts) || []);
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      const on = Boolean(sel[c.id]);
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, on ? 'rgba(72, 32, 92, 0.94)' : 'rgba(24, 30, 38, 0.92)', on ? '#e879f9' : 'rgba(150, 140, 170, 0.4)', 1.2);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = on ? '#f5d0fe' : '#e2e8f0';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${c.name}（+${c.jieDuWeight}劫 · 掉宝+${c.dropBonusPct}%）`, rect.x + 10, y + 8);
      ctx.fillStyle = '#b4c2d0';
      ctx.font = '10px sans-serif';
      const clines = wrapChineseLines(ctx, c.desc, rect.w - 86, 2);
      for (let li = 0; li < clines.length; li += 1) {
        ctx.fillText(clines[li], rect.x + 10, y + 27 + li * 13);
      }
      ctx.restore();

      drawButton(`tower_ct_${c.id}`, rect.x + rect.w - 68, y + 16, 58, 28, on ? '已启' : '勾选', {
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
      y += 68;
    }

    drawButton('tower_enter_with_jiedu', rect.x, y + 4, rect.w, 36, `携第 ${curJieDu} 劫契约踏入通天塔`, {
      disabled: !SaveContract.isTowerUnlocked(save) || SaveContract.getTowerRemainingRuns(save) <= 0,
      bg: 'rgba(148, 42, 92, 0.96)',
      border: '#ffd479',
      fontSize: 13,
      clipRect: rect,
      onTap: () => {
        startTowerHunt({ startFloor: 1, contracts: sel });
      }
    });
    return y + 48;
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

  function drawHerbariumModal(rect, startY) {
    let y = startY;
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

    // 贰 · 本草丹炉炼金（八卦丹炉寒热药性交替扇风/凝露 -> 元素涂矢膏/太虚紫金丹/洗髓易筋丹）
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
    ctx.fillText('先择词缀再开炉，三锤入赤金火候评定【巧夺天工】', rect.x + 62, y + 34);
    ctx.restore();
    y += 74;

    // 灵脉挖矿 40 秒九宫裂隙快敲 + 阶梯宝弓 + 陨铁箭簇 + 不周陨铁重铸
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

    // 已解锁图谱列表
    const bps = (allData.equipment && allData.equipment.blueprints) || [];
    for (let i = 0; i < bps.length; i += 1) {
      const bp = bps[i];
      const unlocked = (save.unlockedBlueprints || []).includes(bp.blueprintId);
      const effGold = SaveContract.getEffectiveBlueprintGoldCost(save, bp.goldCost);
      fillRoundRect(ctx, rect.x, y, rect.w, 60, 9, 'rgba(26, 30, 38, 0.9)', unlocked ? 'rgba(255, 180, 77, 0.5)' : 'rgba(110, 110, 110, 0.3)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = unlocked ? '#ffd666' : '#8d949c';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(bp.name, rect.x + 10, y + 9);
      ctx.fillStyle = '#aeb9c6';
      ctx.font = '10px sans-serif';
      ctx.fillText(`耗精粹×${bp.essenceCost} 猎金${effGold} · ${HuntController.formatStatsLine(bp.craftedItem && bp.craftedItem.stats)}`, rect.x + 10, y + 30);
      ctx.restore();

      drawButton(`craft_bp_${bp.blueprintId}`, rect.x + rect.w - 72, y + 16, 62, 28, unlocked ? '开炉' : '未得', {
        disabled: !unlocked,
        bg: 'rgba(154, 58, 28, 0.95)',
        border: '#ffd479',
        fontSize: 12,
        clipRect: rect,
        onTap: () => {
          if ((save.essence || 0) < bp.essenceCost || save.gold < effGold) {
            const fail = SaveContract.craftFromBlueprint(save, bp.blueprintId);
            showToast(fail.message);
            return;
          }
          ui.forgeGame = CampMinigames.createForgeGame(bp.blueprintId, ui.forgeAffixKey, 'blueprint');
        }
      });
      y += 68;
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

    ctx.save();
    ctx.fillStyle = '#f6dca0';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('壹 · 当前披挂五槽器械', rect.x + 2, y);
    ctx.restore();
    y += 20;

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
        const rowH = it.legendaryEffectDesc ? 68 : 54;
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
        ctx.fillText(`[${rLabel}] ${it.name}`, rect.x + 10, y + 8);
        ctx.fillStyle = '#aeb9c4';
        ctx.font = '10px sans-serif';
        ctx.fillText(HuntController.formatStatsLine(it.stats), rect.x + 10, y + 27);
        if (it.legendaryEffectDesc) {
          ctx.fillStyle = '#F5C058';
          ctx.fillText(`★ ${it.legendaryEffectName || '古宝特效'}：${it.legendaryEffectDesc.slice(0, 20)}`, rect.x + 10, y + 45);
        }
        ctx.restore();

        const btnY = y + Math.floor((rowH - 26) * 0.5);
        drawButton(`equip_bag_${it.instanceId}`, rect.x + rect.w - 116, btnY, 50, 26, '披挂', {
          bg: 'rgba(42, 82, 64, 0.95)',
          border: '#7bdcb5',
          fontSize: 11,
          clipRect: rect,
          onTap: () => {
            const res = SaveContract.equipFromBag(save, it.instanceId, false);
            showToast(res.ok ? `已披挂【${res.item.name}】` : res.reason);
          }
        });
        drawButton(`salvage_bag_${it.instanceId}`, rect.x + rect.w - 60, btnY, 50, 26, '熔炼', {
          bg: 'rgba(126, 44, 32, 0.92)',
          border: '#f0a070',
          fontSize: 11,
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

  function drawSettlementModal(rect, startY) {
    let y = startY;
    const s = ui.settlement || { score: 0, bossDefeated: false, doubleApplied: false, materialLines: [], gearLines: [], bountyClaimed: false };

    fillRoundRect(ctx, rect.x, y, rect.w, 92, 10, 'rgba(34, 28, 22, 0.95)', '#f0c478', 1.3);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffd666';
    ctx.font = 'bold 24px serif';
    ctx.fillText(`本局战绩 ${s.score} 分`, rect.x + rect.w * 0.5, y + 14);
    ctx.fillStyle = s.doubleApplied ? '#92f2c4' : '#d8cbb8';
    ctx.font = '12px sans-serif';
    const subTag = [
      s.bossDefeated ? '镇关首领已震退' : '山海试炼收队',
      s.doubleApplied ? '满三百三十分·山珍双倍丰收' : '满三百三十分可享山珍双倍'
    ].join(' · ');
    ctx.fillText(subTag, rect.x + rect.w * 0.5, y + 54);
    ctx.restore();
    y += 102;

    // 战利品明细（按凡/灵/珍/古宝传奇四阶配色与边框渲染）
    const matLines = [];
    for (let i = 0; i < (s.materialLines || []).length; i += 1) {
      matLines.push(`[山珍药材] ${s.materialLines[i].name} ×${s.materialLines[i].qty}`);
    }
    const gearRows = s.gearLines || [];

    if (matLines.length > 0) {
      const mBoxH = 18 + matLines.length * 19;
      fillRoundRect(ctx, rect.x, y, rect.w, mBoxH, 9, 'rgba(22, 28, 36, 0.9)', 'rgba(214, 178, 114, 0.3)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#E6E2D8';
      for (let i = 0; i < matLines.length; i += 1) {
        ctx.fillText(matLines[i], rect.x + 12, y + 10 + i * 19);
      }
      ctx.restore();
      y += mBoxH + 8;
    }

    for (let i = 0; i < gearRows.length; i += 1) {
      const gl = gearRows[i];
      const rCol = RARITY_COLORS[gl.rarity] || '#E6E2D8';
      const isLegRow = LootEngine.isLegendaryRarity(gl.rarity);
      if (isLegRow) {
        drawLegendaryGlowCard(ctx, rect.x, y, rect.w, 34, 8, 'rgba(34, 24, 14, 0.94)');
      } else {
        fillRoundRect(ctx, rect.x, y, rect.w, 34, 8, 'rgba(22, 28, 36, 0.92)', rCol, gl.rarity === 'rare' ? 1.4 : 1);
      }
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = isLegRow || gl.rarity === 'rare' ? 'bold 11px sans-serif' : '11px sans-serif';
      ctx.fillStyle = rCol;
      ctx.fillText(String(gl.label || '').slice(0, 30), rect.x + 10, y + 17);
      ctx.restore();
      y += 40;
    }

    if (matLines.length === 0 && gearRows.length === 0) {
      fillRoundRect(ctx, rect.x, y, rect.w, 40, 9, 'rgba(22, 28, 36, 0.9)', 'rgba(214, 178, 114, 0.3)', 1);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#9ca8b4';
      ctx.fillText('本局暂未收获猎物，不妨整备羽箭再战山海！', rect.x + 12, y + 20);
      ctx.restore();
      y += 48;
    } else {
      y += 6;
    }

    const halfW = (rect.w - 10) * 0.5;
    if (s.isTowerSettlement) {
      if (s.canDoubleAppraisalP3 && !s.doubleAppraisalClaimed) {
        drawButton('settle_tower_p3_btn', rect.x, y, rect.w, 38, '太虚双倍鉴定匣（重抽四词条珍品与双倍精粹）', {
          bg: 'rgba(128, 48, 148, 0.96)',
          border: '#ffd479',
          fontSize: 12,
          clipRect: rect,
          onTap: () => {
            TowerController.claimP3DoubleAppraisal(save, s, {}, (res) => {
              if (res && res.message) showToast(res.message);
            });
          }
        });
        y += 46;
      }
      if (s.canEarlySlipRefundP4 && !s.earlySlipRefundClaimed) {
        drawButton('settle_tower_p4_btn', rect.x, y, rect.w, 36, '早夭折戟护符（返还一枚登塔令并清零碎料）', {
          bg: 'rgba(138, 62, 24, 0.94)',
          border: '#ffb84d',
          fontSize: 12,
          clipRect: rect,
          onTap: () => {
            TowerController.claimP4EarlySlipRefund(save, s, {}, (res) => {
              if (res && res.message) showToast(res.message);
            });
          }
        });
        y += 44;
      }
      drawButton('settle_back_camp_btn', rect.x, y, rect.w, 38, '携带战利品归村整备', {
        bg: 'rgba(38, 92, 68, 0.96)',
        border: '#92f2c4',
        fontSize: 13,
        clipRect: rect,
        onTap: () => closeSettlementAndRunFollowup()
      });
      y += 48;
      return y;
    }

    drawButton('settle_bounty_btn', rect.x, y, halfW, 38, s.bountyClaimed ? '犒赏已领' : '侠客犒赏(+45金)', {
      disabled: Boolean(s.bountyClaimed),
      bg: 'rgba(138, 62, 24, 0.95)',
      border: '#ffd479',
      fontSize: 12,
      clipRect: rect,
      onTap: () => claimSettlementBounty()
    });
    drawButton('settle_back_camp_btn', rect.x + halfW + 10, y, halfW, 38, '归村整备', {
      bg: 'rgba(38, 92, 68, 0.96)',
      border: '#92f2c4',
      fontSize: 13,
      clipRect: rect,
      onTap: () => closeSettlementAndRunFollowup()
    });
    y += 48;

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

  // ==================== 猎场实时界面叠加层（严格避让胶囊与不阻断拉弓） ====================
  function renderHuntView() {
    const st = huntController.combat;
    if (!st) return;

    huntController.renderWorld(ctx);

    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const menuRect = metrics.menuRect;
    const safeTop = metrics.safeTop;
    const safeBottom = metrics.safeBottom;
    const bossActive = Boolean(st.boss && st.boss.active);
    const hasBanner = Boolean(st.bannerText);
    const hud = PlatformAdapter.computeHuntHudLayout(safeTop, safeBottom, bossActive, hasBanner);

    // 1. 顶部胶囊左侧控制按钮（严格位于 menuRect.left - 10 之前）
    const backRect = { x: 10, y: menuRect.top + 2, w: 54, h: menuRect.height - 4 };
    const muteRect = { x: 70, y: menuRect.top + 2, w: 42, h: menuRect.height - 4 };
    ui.huntButtons.back = backRect;
    ui.huntButtons.mute = muteRect;

    const huntMuted = AudioManager.isMuted();
    fillRoundRect(ctx, backRect.x, backRect.y, backRect.w, backRect.h, 13, 'rgba(14, 20, 28, 0.84)', '#e6be74', 1);
    fillRoundRect(
      ctx,
      muteRect.x,
      muteRect.y,
      muteRect.w,
      muteRect.h,
      13,
      huntMuted ? 'rgba(34, 38, 46, 0.86)' : 'rgba(138, 48, 28, 0.90)',
      huntMuted ? '#8c96a4' : '#f4d284',
      1
    );
    ctx.save();
    ctx.fillStyle = '#fae8c5';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('返营', backRect.x + backRect.w * 0.5, backRect.y + backRect.h * 0.5);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = huntMuted ? '#b8c0cc' : '#fff4d4';
    ctx.fillText(huntMuted ? '静' : '乐', muteRect.x + muteRect.w * 0.5, muteRect.y + muteRect.h * 0.5);
    ctx.restore();

    // 顶部关卡/塔层印记（同样严格位于 menuRect.left - 10 左侧）
    if (menuRect.left > 192) {
      const stageBadge = { x: 118, y: menuRect.top + 4, w: 68, h: menuRect.height - 8 };
      fillRoundRect(ctx, stageBadge.x, stageBadge.y, stageBadge.w, stageBadge.h, 11, 'rgba(18, 24, 32, 0.78)', 'rgba(230, 190, 116, 0.55)', 1);
      ctx.save();
      ctx.fillStyle = '#f6dca0';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const badgeLabel = st.isTowerMode && st.tower ? `通天第${st.tower.floor}层` : `第${st.stageLevel || 1}关`;
      ctx.fillText(badgeLabel, stageBadge.x + stageBadge.w * 0.5, stageBadge.y + stageBadge.h * 0.5);
      ctx.restore();
    }

    // 2. 顶部核心战报条（位于 safeTop，与风向标 safeTop+48 零重叠；通天塔基础羽箭显示纯中文「无限」）
    const statY = safeTop;
    const statH = 26;
    fillRoundRect(ctx, 10, statY, w - 20, statH, 13, 'rgba(12, 16, 22, 0.78)', 'rgba(230, 190, 116, 0.45)', 1);
    ctx.save();
    ctx.font = 'bold 12px sans-serif';
    ctx.textBaseline = 'middle';
    const cy = statY + statH * 0.5;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd479';
    ctx.fillText(`得分 ${st.score}`, 22, cy);
    ctx.textAlign = 'center';
    if (st.isTowerMode && st.tower) {
      ctx.fillStyle = '#e5d4ff';
      const midText = st.tower.phase === 'floor10_phase2'
        ? '真假魔神决战'
        : (st.tower.phase === 'floor10_phase1'
          ? `五凶第${st.tower.gauntletWave}/5波`
          : `第${st.tower.floor}层 ${st.tower.floorKills}/${st.tower.floorTargetKills}`);
      ctx.fillText(midText, w * 0.5, cy);
    } else {
      ctx.fillStyle = st.timeLeft <= 10 ? '#ff6b6b' : '#f4f0e8';
      ctx.fillText(`余时 ${st.timeLeft.toFixed(1)}秒`, w * 0.5, cy);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = st.infiniteBaseArrows ? '#92f2c4' : (st.arrowsLeft <= 6 ? '#ff7b6b' : '#92f2c4');
    ctx.fillText(st.infiniteBaseArrows ? '羽箭 无限' : `羽箭 ${st.arrowsLeft}`, w - 22, cy);
    ctx.restore();

    // 2B. 顶部「侠气贯弓」金色倒计时条（观看激励视频军需补给后 15 秒生效）
    if (st.heroBuffTimer > 0) {
      const buffY = statY + statH + 4;
      const buffH = 18;
      const buffRatio = clamp(st.heroBuffTimer / Math.max(1, st.heroBuffDuration || 15), 0, 1);
      fillRoundRect(ctx, 14, buffY, w - 28, buffH, 9, 'rgba(34, 24, 10, 0.90)', '#FFD84D', 1.2);
      fillRoundRect(ctx, 15, buffY + 1, Math.max(0, (w - 30) * buffRatio), buffH - 2, 8, 'rgba(212, 155, 56, 0.72)', null, 0);
      ctx.save();
      ctx.fillStyle = '#FFF8DC';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`侠气贯弓 · 全伤+30% 蓄力+25% · ${st.heroBuffTimer.toFixed(1)}秒`, w * 0.5, buffY + buffH * 0.5);
      ctx.restore();
    }

    // 3. 镇关首领（含第40重三阶段吞天饕餮）状态条
    if (bossActive) {
      const b = st.boss;
      const by = hud.bossOrBannerTop;
      const bw = w - 24;
      fillRoundRect(ctx, 12, by, bw, 48, 10, 'rgba(34, 14, 14, 0.86)', '#ff8c42', 1.2);
      drawPortraitCircle(ctx, canvas, b.id, 36, by + 24, 18, '#ffd479');

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd88a';
      ctx.font = 'bold 12px serif';
      const stageTag = b.aiPattern === 'taotie_tri_phase'
        ? ` · 第${b.worldBossStage || 1}阶`
        : (b.enraged ? ' · 狂怒' : '');
      ctx.fillText(`${b.name}${stageTag}`, 60, by + 6);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffb4a2';
      ctx.font = '10px sans-serif';
      ctx.fillText(b.warningLabel || `${Math.max(0, Math.ceil(b.hp))}/${b.maxHp}`, 12 + bw - 10, by + 7);

      const barX = 60;
      const barY = by + 26;
      const barW = bw - 60;
      fillRoundRect(ctx, barX, barY, barW, 12, 5, 'rgba(18, 10, 10, 0.9)', '#a64d3c', 1);
      const hpRatio = clamp(b.hp / Math.max(1, b.maxHp), 0, 1);
      fillRoundRect(ctx, barX + 1, barY + 1, Math.max(0, (barW - 2) * hpRatio), 10, 4, b.vortexActive ? '#b388ff' : '#e6493a', null, 0);
      ctx.restore();
    }

    // 4. 战况提示条（非阻断）
    if (hasBanner) {
      const banY = bossActive ? hud.bossOrBannerTop + 54 : hud.bossOrBannerTop;
      fillRoundRect(ctx, 16, banY, w - 32, 30, 15, 'rgba(16, 22, 30, 0.82)', 'rgba(240, 200, 120, 0.5)', 1);
      ctx.save();
      ctx.fillStyle = '#fff0cc';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(st.bannerText).slice(0, 30), w * 0.5, banY + 15);
      ctx.restore();
    }

    // 5. 顶部非阻断「侠客仗义援手」横幅（含 64×64 圆印头像，绝不拦截瞄准）
    if (huntController.assistBanner.visible) {
      const ab = huntController.assistBanner;
      const ay = hud.assistBannerTop;
      const aw = Math.min(w - 24, 308);
      fillRoundRect(ctx, 12, ay, aw, 74, 14, 'rgba(26, 20, 16, 0.92)', '#ffd479', 1.4);
      drawPortraitCircle(ctx, canvas, ab.artKey, 12 + 38, ay + 37, 30, ab.sealColor || '#ffd479');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd479';
      ctx.font = 'bold 13px serif';
      ctx.fillText(`侠客仗义援手 · ${ab.heroName}`, 88, ay + 11);
      ctx.fillStyle = '#fff2d8';
      ctx.font = '11px sans-serif';
      ctx.fillText(String(ab.quoteText || '').slice(0, 18), 88, ay + 31);
      if (ab.quotaText) {
        ctx.fillStyle = '#92f2c4';
        ctx.font = '10px sans-serif';
        ctx.fillText(ab.quotaText, 88, ay + 50);
      }
      ctx.restore();
    }

    // 6. 底部左侧猎手气血与丹田内力条 + 低箭/耗尽非阻断补箭与结算入口
    const bottomY = h - hud.bottomHudPx - 44;
    const panelH = 44;
    fillRoundRect(ctx, 12, bottomY, 126, panelH, 10, 'rgba(12, 20, 28, 0.84)', st.playerInvulnTimer > 0 ? '#FFD84D' : 'rgba(116, 232, 214, 0.45)', st.playerInvulnTimer > 0 ? 1.6 : 1);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '10px sans-serif';
    ctx.fillStyle = st.playerHp <= 35 ? '#ff7b6b' : '#ffb8a8';
    const invTag = st.playerInvulnTimer > 0 ? '·无敌' : '';
    ctx.fillText(`气血 ${Math.round(st.playerHp)}/${st.playerMaxHp}${invTag}`, 20, bottomY + 4);
    fillRoundRect(ctx, 20, bottomY + 16, 110, 5, 2.5, 'rgba(10, 14, 18, 0.9)', null, 0);
    const playerHpPct = clamp(st.playerHp / Math.max(1, st.playerMaxHp || 100), 0, 1);
    fillRoundRect(ctx, 20, bottomY + 16, 110 * playerHpPct, 5, 2.5, st.playerInvulnTimer > 0 ? '#FFD84D' : '#e65545', null, 0);

    ctx.fillStyle = '#92f2e4';
    const apTag = st.armorPierceArrows > 0 ? ` · 破甲${st.armorPierceArrows}` : '';
    ctx.fillText(`内力 ${Math.round(st.qi)}${apTag}`, 20, bottomY + 23);
    fillRoundRect(ctx, 20, bottomY + 35, 110, 5, 2.5, 'rgba(10, 14, 18, 0.9)', null, 0);
    const qiPct = clamp(st.qi / Math.max(1, st.playerStats.qiCap), 0, 1);
    fillRoundRect(ctx, 20, bottomY + 35, 110 * qiPct, 5, 2.5, '#6cf0e2', null, 0);
    ctx.restore();

    // 6A-2. 腰带栏【太乙紫金丹】瞬回按钮与元素涂矢状态徽标
    ui.huntButtons.elixir = null;
    const elixirQty = Math.floor(Number(save.materials && save.materials.item_taixu_elixir) || 0);
    const activeCoatNow = (save.professions && save.professions.alchemy && save.professions.alchemy.activeCoating) || null;
    if (elixirQty > 0 && !(st.desperateModal && st.desperateModal.visible)) {
      const elRect = { x: 144, y: bottomY + 4, w: 72, h: 36 };
      ui.huntButtons.elixir = elRect;
      fillRoundRect(ctx, elRect.x, elRect.y, elRect.w, elRect.h, 9, 'rgba(112, 34, 86, 0.92)', '#ffd479', 1.2);
      ctx.save();
      ctx.fillStyle = '#fff3cf';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`紫金丹(${elixirQty})`, elRect.x + elRect.w * 0.5, elRect.y + elRect.h * 0.5);
      ctx.restore();
    } else if (activeCoatNow && activeCoatNow.charges > 0) {
      fillRoundRect(ctx, 144, bottomY + 8, 92, 28, 8, 'rgba(54, 28, 22, 0.88)', '#ff9f43', 1);
      ctx.save();
      ctx.fillStyle = '#ffd8a8';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${activeCoatNow.name.slice(0, 4)}余${activeCoatNow.charges}`, 190, bottomY + 22);
      ctx.restore();
    }

    // 6B. 入口 A：首领战侧边安全区主动按钮，或通天塔 P1 神坛紧急整备（亮起8秒，拉弓自动收起）
    ui.huntButtons.bossSupply = null;
    ui.huntButtons.towerP1 = null;
    const desperateVisible = Boolean(st.desperateModal && st.desperateModal.visible);
    if (st.isTowerMode && st.tower && st.tower.p1Banner && st.tower.p1Banner.visible && !desperateVisible) {
      const p1W = 132;
      const p1H = 46;
      const p1Rect = { x: w - p1W - 10, y: bottomY - p1H - 12, w: p1W, h: p1H };
      ui.huntButtons.towerP1 = p1Rect;
      fillRoundRect(ctx, p1Rect.x, p1Rect.y, p1Rect.w, p1Rect.h, 12, 'rgba(128, 38, 122, 0.95)', '#ffd479', 1.5);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff5d6';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('神坛紧急整备', p1Rect.x + p1Rect.w * 0.5, p1Rect.y + 15);
      ctx.fillStyle = '#ffd479';
      ctx.font = '10px sans-serif';
      ctx.fillText(`满血+破甲箭18 (${Math.ceil(st.tower.p1Banner.timer)}秒)`, p1Rect.x + p1Rect.w * 0.5, p1Rect.y + 33);
      ctx.restore();
    } else if (!st.isTowerMode && bossActive && !desperateVisible) {
      const supplyRemain = huntController.getBossSupplyRemaining(st);
      const supplyMax = st.bossSupplyMax || 2;
      const supW = 124;
      const supH = 44;
      const supRect = { x: w - supW - 10, y: bottomY - supH - 12, w: supW, h: supH };
      ui.huntButtons.bossSupply = supRect;
      fillRoundRect(
        ctx,
        supRect.x,
        supRect.y,
        supRect.w,
        supRect.h,
        12,
        supplyRemain > 0 ? 'rgba(148, 52, 22, 0.94)' : 'rgba(42, 46, 54, 0.84)',
        supplyRemain > 0 ? '#FFD84D' : '#7b8490',
        1.4
      );
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = supplyRemain > 0 ? '#FFF6DA' : '#9aa4b0';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('侠客急援·补给包', supRect.x + supRect.w * 0.5, supRect.y + 15);
      ctx.fillStyle = supplyRemain > 0 ? '#FFD84D' : '#808892';
      ctx.font = '10px sans-serif';
      ctx.fillText(
        supplyRemain > 0 ? `补给 ${supplyRemain}/${supplyMax}` : `补给 0/${supplyMax}（已尽）`,
        supRect.x + supRect.w * 0.5,
        supRect.y + 32
      );
      ctx.restore();
    }

    ui.huntButtons.refill = null;
    ui.huntButtons.settle = null;
    if (!desperateVisible && (st.arrowsLeft <= 6 || huntController.outOfArrowsPrompt)) {
      const dockY = h - hud.refillBottomPx - 32;
      const refillRect = { x: 12, y: dockY, w: 112, h: 32 };
      ui.huntButtons.refill = refillRect;
      fillRoundRect(ctx, refillRect.x, refillRect.y, refillRect.w, refillRect.h, 16, 'rgba(156, 52, 26, 0.94)', '#ffd479', 1.3);
      ctx.save();
      ctx.fillStyle = '#fff5d8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('侠客援手补箭', refillRect.x + refillRect.w * 0.5, refillRect.y + refillRect.h * 0.5);
      ctx.restore();

      if (huntController.outOfArrowsPrompt) {
        const settleRect = { x: 132, y: dockY, w: 86, h: 32 };
        ui.huntButtons.settle = settleRect;
        fillRoundRect(ctx, settleRect.x, settleRect.y, settleRect.w, settleRect.h, 16, 'rgba(34, 48, 58, 0.94)', '#b4c8d8', 1.2);
        ctx.save();
        ctx.fillStyle = '#e8f0f6';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('收队结算', settleRect.x + settleRect.w * 0.5, settleRect.y + settleRect.h * 0.5);
        ctx.restore();
      }
    }

    // 7. 底部右侧「凝神屏息」多指协同触控钮
    const focusRect = { x: w - 98, y: bottomY, w: 86, h: 44 };
    ui.huntButtons.focus = focusRect;
    fillRoundRect(
      ctx,
      focusRect.x,
      focusRect.y,
      focusRect.w,
      focusRect.h,
      22,
      st.aim.focusHeld ? 'rgba(34, 140, 128, 0.94)' : 'rgba(16, 30, 38, 0.86)',
      st.aim.focusHeld ? '#a4fff4' : '#6cf0e2',
      st.aim.focusHeld ? 2 : 1.3
    );
    ctx.save();
    ctx.fillStyle = st.aim.focusHeld ? '#ffffff' : '#9cf8ec';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.aim.focusHeld ? '凝神中' : '凝神屏息', focusRect.x + focusRect.w * 0.5, focusRect.y + focusRect.h * 0.5);
    ctx.restore();

    // 8. 入口 B：绝境续战弹窗（首领战箭矢耗尽或气血归零且本场仍有补给次数时暂停弹出）
    ui.huntButtons.desperateWatch = null;
    ui.huntButtons.desperateRetreat = null;
    if (desperateVisible) {
      const remainNow = huntController.getBossSupplyRemaining(st);
      const maxNow = st.bossSupplyMax || 2;
      ctx.save();
      ctx.fillStyle = 'rgba(6, 8, 12, 0.72)';
      ctx.fillRect(0, 0, w, h);

      const cardW = Math.min(w - 32, 336);
      const cardH = 248;
      const cardX = (w - cardW) * 0.5;
      const cardY = Math.max(safeTop + 36, (h - cardH) * 0.5);
      drawLegendaryGlowCard(ctx, cardX, cardY, cardW, cardH, 14, 'rgba(22, 18, 16, 0.97)');

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFD84D';
      ctx.font = 'bold 17px serif';
      const isTowerP2 = st.desperateModal.reason === 'tower_p2_revive';
      ctx.fillText(isTowerP2 ? '塔内聚魂续战' : '绝境急援 · 军需补给', w * 0.5, cardY + 18);

      ctx.fillStyle = '#ffb4a2';
      ctx.font = '12px sans-serif';
      const reasonLine = isTowerP2
        ? '通天塔气血归零！撤离全额带走战利品，或聚魂续战！'
        : (st.desperateModal.reason === 'hp_zero'
          ? '首领凶威重创，气血已归零！'
          : '首领步步紧逼，随身羽箭已耗尽！');
      ctx.fillText(reasonLine, w * 0.5, cardY + 46);

      fillRoundRect(ctx, cardX + 16, cardY + 72, cardW - 32, 56, 8, 'rgba(38, 28, 18, 0.92)', 'rgba(212, 155, 56, 0.65)', 1);
      ctx.fillStyle = '#FFF4D4';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(
        isTowerP2 ? '恢复六成气血 · 两秒无敌 · 清弹幕碎触须 · 破甲箭+10' : '破甲灵箭 ×15 · 精铁羽箭 ×20 · 回气血50%',
        w * 0.5,
        cardY + 84
      );
      ctx.fillStyle = '#FFD84D';
      ctx.font = '11px sans-serif';
      ctx.fillText(
        isTowerP2 ? '每局通天塔限触发一次，撤离绝不扣押战利品' : `附赠15秒侠气贯弓（伤+30% 蓄+25%） · 补给 ${remainNow}/${maxNow}`,
        w * 0.5,
        cardY + 104
      );

      const watchRect = { x: cardX + 18, y: cardY + 142, w: cardW - 36, h: 42 };
      const retreatRect = { x: cardX + 18, y: cardY + 194, w: cardW - 36, h: 36 };
      ui.huntButtons.desperateWatch = watchRect;
      ui.huntButtons.desperateRetreat = retreatRect;

      fillRoundRect(ctx, watchRect.x, watchRect.y, watchRect.w, watchRect.h, 10, 'rgba(162, 52, 24, 0.96)', '#FFD84D', 1.5);
      ctx.fillStyle = '#FFF8DC';
      ctx.font = 'bold 13px sans-serif';
      ctx.textBaseline = 'middle';
      const hasRewardedChannel = AdManager.isPreviewRewardedAdAvailable();
      ctx.fillText(
        isTowerP2
          ? (hasRewardedChannel ? '观驿报聚魂续战（每局限一次）' : '侠客聚魂续战（每局限一次）')
          : (hasRewardedChannel ? '观驿报领急救补给（免费续战）' : '侠客急援补给（免费续战）'),
        watchRect.x + watchRect.w * 0.5,
        watchRect.y + watchRect.h * 0.5
      );

      fillRoundRect(ctx, retreatRect.x, retreatRect.y, retreatRect.w, retreatRect.h, 10, 'rgba(38, 46, 56, 0.92)', '#9aa8b6', 1.1);
      ctx.fillStyle = '#dce4ec';
      ctx.font = '12px sans-serif';
      ctx.fillText(isTowerP2 ? '全额带走战利品撤离' : '暂且撤回营地', retreatRect.x + retreatRect.w * 0.5, retreatRect.y + retreatRect.h * 0.5);
      ctx.restore();
    }
  }

  function renderToastOverlay() {
    if (!ui.toast.text || ui.toast.timer <= 0) return;
    const w = metrics.windowWidth;
    const alpha = Math.min(1, ui.toast.timer * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '12px sans-serif';
    const lines = wrapChineseLines(ctx, ui.toast.text, w - 56, 2);
    const boxW = Math.min(w - 28, Math.max(160, ...lines.map((l) => ctx.measureText(l).width + 28)));
    const boxH = 16 + lines.length * 16;
    const bx = (w - boxW) * 0.5;
    const by = metrics.safeTop + 34;
    fillRoundRect(ctx, bx, by, boxW, boxH, 10, 'rgba(14, 18, 24, 0.94)', '#e8c47a', 1.2);
    ctx.fillStyle = '#fff2d2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], w * 0.5, by + 8 + i * 16);
    }
    ctx.restore();
  }

  // ==================== 帧循环推进与实时小游戏定时 ====================
  function updateTimers(dtSec) {
    AudioManager.tickMix(Date.now());
    if (ui.toast.timer > 0) {
      ui.toast.timer = Math.max(0, ui.toast.timer - dtSec);
      if (ui.toast.timer <= 0) ui.toast.text = '';
    }

    if (ui.viewMode === 'hunt') {
      huntController.update(dtSec);
      return;
    }

    // 营地茶馆 15 秒斗茶倒计时
    if (ui.modalType === 'teahouse' && ui.teaQuiz.active) {
      ui.teaQuiz.timeLeft = Math.max(0, ui.teaQuiz.timeLeft - dtSec);
      if (ui.teaQuiz.timeLeft <= 0) {
        ui.teaQuiz.active = false;
        showToast('斗茶十五秒已到，不妨再试一局！');
      }
    }

    // 文武煎茶实时升温
    if (ui.modalType === 'teahouse' && ui.teaBrew && ui.teaBrew.active) {
      CampMinigames.stepTeaBrewGame(ui.teaBrew, dtSec);
      if (ui.teaBrew.completed) {
        const out = CampMinigames.finalizeTeaBrew(save, ui.teaBrew, false);
        ui.teaBrew = null;
        if (out.ok) AudioManager.play('hit_crit');
        showToast(out.message);
      }
    }

    // 炉火百炼实时游标
    if (ui.modalType === 'smith' && ui.forgeGame && ui.forgeGame.active) {
      CampMinigames.stepForgeGame(ui.forgeGame, dtSec);
    }

    // 庖丁解兽 5 秒倒计时
    if (ui.modalType === 'shop' && ui.dissectGame && ui.dissectGame.active) {
      CampMinigames.stepDissectGame(ui.dissectGame, dtSec);
      if (ui.dissectGame.completed) {
        const out = CampMinigames.applyDissectOutcome(save, ui.dissectGame, false);
        ui.dissectGame = null;
        showToast(out.message);
      }
    }

    // v2.0 四大副业与射柳戏真实时间戳推进（Date.now() 驱动）
    const nowTs = Date.now();
    if (ui.modalType === 'fishery' && ui.fishingSession && ui.fishingSession.active) {
      CampProfessions.stepFishingSession(ui.fishingSession, nowTs);
      if (!ui.fishingSession.active) {
        const out = CampProfessions.resolveFishingCatch(save, ui.fishingSession, Math.random, nowTs);
        if (out.ok) {
          SaveContract.persistSave(save);
          AudioManager.play('sky_beam');
        }
        showToast(out.message);
      }
    }
    if (ui.modalType === 'smith' && ui.miningSession && ui.miningSession.active) {
      CampProfessions.stepMiningSession(ui.miningSession, nowTs);
      if (ui.miningSession.finished) {
        const fin = CampProfessions.finishMiningSession(save, ui.miningSession, nowTs);
        ui.miningSession = null;
        SaveContract.persistSave(save);
        showToast(fin.message);
      }
    }
    if (ui.modalType === 'shop' && ui.cookingSession && ui.cookingSession.active) {
      CampProfessions.stepCookingSession(ui.cookingSession, nowTs);
      if (ui.cookingSession.completed) {
        const out = CampProfessions.finishCookingSession(save, ui.cookingSession, { nowMs: nowTs });
        ui.cookingSession = null;
        if (out.ok) {
          SaveContract.persistSave(save);
          AudioManager.play('sky_beam');
        }
        showToast(out.message);
      }
    }
    if (ui.modalType === 'herbarium' && ui.alchemySession && ui.alchemySession.active) {
      CampProfessions.stepAlchemySession(ui.alchemySession, nowTs);
      if (ui.alchemySession.completed) {
        const out = CampProfessions.finishAlchemySession(save, ui.alchemySession, { nowMs: nowTs });
        ui.alchemySession = null;
        if (out.ok) {
          SaveContract.persistSave(save);
          AudioManager.play('hit_crit');
        }
        showToast(out.message);
      }
    }
    if (ui.modalType === 'willow' && ui.willowSession && ui.willowSession.active) {
      CampProfessions.stepWillowSession(ui.willowSession, nowTs);
    }
  }

  function renderFrame() {
    if (!ctx) return;
    ui.hitTargets.length = 0;

    if (ui.viewMode === 'hunt' && huntController.isActive()) {
      renderHuntView();
    } else {
      renderCampView();
      if (ui.modalType) {
        renderActiveModal();
      }
    }

    renderToastOverlay();
  }

  function loop() {
    if (!running) return;
    const now = Date.now();
    if (isHidden) {
      lastFrameMs = now;
      rafHandle = PlatformAdapter.requestFrame(canvas, loop);
      return;
    }
    const dt = clamp((now - lastFrameMs) / 1000, 0.004, 0.05);
    lastFrameMs = now;

    updateTimers(dt);
    renderFrame();
    rafHandle = PlatformAdapter.requestFrame(canvas, loop);
  }

  // ==================== 微信原生多指触控路由 ====================
  function extractChangedTouches(evt) {
    if (!evt) return [];
    if (Array.isArray(evt.changedTouches) && evt.changedTouches.length > 0) {
      return evt.changedTouches;
    }
    if (Array.isArray(evt.touches) && evt.touches.length > 0) {
      return evt.touches;
    }
    return [];
  }

  function handleTouchStart(evt) {
    const list = extractChangedTouches(evt);
    if (list.length === 0) return;

    if (ui.viewMode === 'hunt' && huntController.isActive()) {
      for (let i = 0; i < list.length; i += 1) {
        const t = list[i];
        const tid = t.identifier !== undefined ? t.identifier : 0;
        const x = Number(t.clientX !== undefined ? t.clientX : t.x) || 0;
        const y = Number(t.clientY !== undefined ? t.clientY : t.y) || 0;

        if (huntController.combat && huntController.combat.desperateModal && huntController.combat.desperateModal.visible) {
          if (pointInRect(x, y, ui.huntButtons.desperateWatch)) {
            activeHuntTouches[tid] = 'ui';
            if (huntController.combat.desperateModal.reason === 'tower_p2_revive') {
              huntController.claimTowerP2Revive();
            } else {
              huntController.requestBossSupplyAd('desperate');
            }
          } else if (pointInRect(x, y, ui.huntButtons.desperateRetreat)) {
            activeHuntTouches[tid] = 'ui';
            huntController.retreatFromDesperate();
          } else if (pointInRect(x, y, ui.huntButtons.mute)) {
            activeHuntTouches[tid] = 'ui';
            const m = AudioManager.toggleMute();
            save.settings.muted = m;
            SaveContract.persistSave(save);
          }
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.towerP1)) {
          activeHuntTouches[tid] = 'ui';
          huntController.claimTowerP1Resupply();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.back)) {
          activeHuntTouches[tid] = 'ui';
          concludeHuntIfActive();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.mute)) {
          activeHuntTouches[tid] = 'ui';
          const m = AudioManager.toggleMute();
          save.settings.muted = m;
          SaveContract.persistSave(save);
          showToast(m ? '已切换为静默' : '已恢复乐声');
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.bossSupply)) {
          activeHuntTouches[tid] = 'ui';
          huntController.requestBossSupplyAd('active_btn');
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.refill)) {
          activeHuntTouches[tid] = 'ui';
          huntController.requestAssistRefill();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.settle)) {
          activeHuntTouches[tid] = 'ui';
          concludeHuntIfActive();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.elixir)) {
          activeHuntTouches[tid] = 'ui';
          huntController.useBeltTaixuElixir();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.focus)) {
          activeHuntTouches[tid] = 'focus';
          huntController.handleFocusStart(tid);
          continue;
        }
        activeHuntTouches[tid] = 'aim';
        huntController.handleAimStart(tid, x, y);
      }
      return;
    }

    // 营地或弹窗单指点击与纵滑（严格绑定首个触点 ID，忽略并发副指）
    if (pointerState.active) return;
    const first = list[0];
    const x = Number(first.clientX !== undefined ? first.clientX : first.x) || 0;
    const y = Number(first.clientY !== undefined ? first.clientY : first.y) || 0;
    pointerState = {
      active: true,
      touchId: first.identifier !== undefined ? first.identifier : 0,
      startX: x,
      startY: y,
      lastY: y,
      moved: false,
      scrollTarget: ui.modalType ? 'modal' : 'camp'
    };
  }

  function findTouchById(list, touchId) {
    for (let i = 0; i < list.length; i += 1) {
      const t = list[i];
      const tid = t.identifier !== undefined ? t.identifier : 0;
      if (tid === touchId) return t;
    }
    return null;
  }

  function handleTouchMove(evt) {
    const list = extractChangedTouches(evt);
    if (list.length === 0) return;

    if (ui.viewMode === 'hunt' && huntController.isActive()) {
      for (let i = 0; i < list.length; i += 1) {
        const t = list[i];
        const tid = t.identifier !== undefined ? t.identifier : 0;
        if (activeHuntTouches[tid] === 'aim') {
          const x = Number(t.clientX !== undefined ? t.clientX : t.x) || 0;
          const y = Number(t.clientY !== undefined ? t.clientY : t.y) || 0;
          huntController.handleAimMove(tid, x, y);
        }
      }
      return;
    }

    if (!pointerState.active) return;
    const matched = findTouchById(list, pointerState.touchId);
    if (!matched) return;
    const x = Number(matched.clientX !== undefined ? matched.clientX : matched.x) || 0;
    const y = Number(matched.clientY !== undefined ? matched.clientY : matched.y) || 0;
    const dy = y - pointerState.lastY;
    pointerState.lastY = y;
    if (Math.abs(x - pointerState.startX) > 10 || Math.abs(y - pointerState.startY) > 10) {
      pointerState.moved = true;
    }
    if (pointerState.moved) {
      if (pointerState.scrollTarget === 'modal') {
        ui.modalScrollY = clamp(ui.modalScrollY - dy, 0, ui.modalMaxScroll);
      } else {
        ui.campScrollY = clamp(ui.campScrollY - dy, 0, ui.campMaxScroll);
      }
    }
  }

  function handleTouchEnd(evt) {
    const list = extractChangedTouches(evt);

    if (ui.viewMode === 'hunt' && huntController.isActive()) {
      for (let i = 0; i < list.length; i += 1) {
        const t = list[i];
        const tid = t.identifier !== undefined ? t.identifier : 0;
        const kind = activeHuntTouches[tid];
        delete activeHuntTouches[tid];
        if (kind === 'aim') {
          huntController.handleAimEnd(tid);
        } else if (kind === 'focus') {
          huntController.handleFocusEnd(tid);
        }
      }
      return;
    }

    if (!pointerState.active) return;
    const matched = list.length > 0 ? findTouchById(list, pointerState.touchId) : null;
    if (list.length > 0 && !matched) return;
    const wasMoved = pointerState.moved;
    const x = matched ? (Number(matched.clientX !== undefined ? matched.clientX : matched.x) || pointerState.startX) : pointerState.startX;
    const y = matched ? (Number(matched.clientY !== undefined ? matched.clientY : matched.y) || pointerState.startY) : pointerState.startY;
    pointerState.active = false;
    pointerState.touchId = null;

    if (wasMoved) return;

    // 逆序命中顶层按钮（后绘优先），同时尊重裁剪区；触发后同步重绘刷新 hitTargets 杜绝同帧二次误触
    for (let i = ui.hitTargets.length - 1; i >= 0; i -= 1) {
      const target = ui.hitTargets[i];
      if (target.clipRect && !pointInRect(x, y, target.clipRect)) {
        continue;
      }
      if (pointInRect(x, y, target)) {
        target.onTap();
        renderFrame();
        return;
      }
    }
  }

  function handleTouchCancel(evt) {
    const list = extractChangedTouches(evt);

    if (ui.viewMode === 'hunt' && huntController.isActive()) {
      if (list.length === 0) {
        Object.keys(activeHuntTouches).forEach((k) => { delete activeHuntTouches[k]; });
        huntController.cancelAllInputs();
        return;
      }
      for (let i = 0; i < list.length; i += 1) {
        const t = list[i];
        const tid = t.identifier !== undefined ? t.identifier : 0;
        const kind = activeHuntTouches[tid];
        delete activeHuntTouches[tid];
        if (kind === 'aim') {
          huntController.cancelAim(tid);
        } else if (kind === 'focus') {
          huntController.handleFocusEnd(tid);
        }
      }
      return;
    }

    if (!pointerState.active) return;
    if (list.length === 0 || findTouchById(list, pointerState.touchId)) {
      pointerState.active = false;
      pointerState.touchId = null;
    }
  }

  function resizeViewport() {
    metrics = PlatformAdapter.getSystemMetrics();
    if (canvas) {
      ctx = PlatformAdapter.setupCanvas2D(canvas, metrics.windowWidth, metrics.windowHeight, metrics.dpr);
    }
    if (huntController.isActive()) {
      huntController.resize(metrics.windowWidth, metrics.windowHeight);
    }
    renderFrame();
  }

  if (PlatformAdapter.hasWx()) {
    if (typeof wx.onTouchStart === 'function') wx.onTouchStart(handleTouchStart);
    if (typeof wx.onTouchMove === 'function') wx.onTouchMove(handleTouchMove);
    if (typeof wx.onTouchEnd === 'function') wx.onTouchEnd(handleTouchEnd);
    if (typeof wx.onTouchCancel === 'function') wx.onTouchCancel(handleTouchCancel);
    if (typeof wx.onWindowResize === 'function') wx.onWindowResize(resizeViewport);
    if (typeof wx.onHide === 'function') {
      wx.onHide(() => {
        const hideTs = Date.now();
        isHidden = true;
        pointerState.active = false;
        pointerState.touchId = null;
        Object.keys(activeHuntTouches).forEach((k) => { delete activeHuntTouches[k]; });
        huntController.cancelAllInputs();
        CampProfessions.pauseSessionForHide(ui.fishingSession, hideTs);
        CampProfessions.pauseSessionForHide(ui.miningSession, hideTs);
        CampProfessions.pauseSessionForHide(ui.cookingSession, hideTs);
        CampProfessions.pauseSessionForHide(ui.alchemySession, hideTs);
        CampProfessions.pauseSessionForHide(ui.willowSession, hideTs);
        AudioManager.stopAll();
        SaveContract.persistSave(save);
      });
    }
    if (typeof wx.onShow === 'function') {
      wx.onShow(() => {
        const showTs = Date.now();
        isHidden = false;
        lastFrameMs = showTs;
        CampProfessions.resumeSessionFromShow(ui.fishingSession, showTs);
        CampProfessions.resumeSessionFromShow(ui.miningSession, showTs);
        CampProfessions.resumeSessionFromShow(ui.cookingSession, showTs);
        CampProfessions.resumeSessionFromShow(ui.alchemySession, showTs);
        CampProfessions.resumeSessionFromShow(ui.willowSession, showTs);
        PlatformAdapter.enforceStatusBarStyle();
        resizeViewport();
        if (!AudioManager.isMuted()) {
          AudioManager.resumeBgm();
        }
      });
    }
  }

  renderFrame();
  rafHandle = PlatformAdapter.requestFrame(canvas, loop);

  function startTowerHunt(opts) {
    closeModal();
    const res = huntController.startTower(opts || {});
    if (res && res.ok) {
      ui.viewMode = 'hunt';
      ui.settlement = null;
      renderFrame();
    }
    return res;
  }

  // 导出纯 JS 运行时句柄（供本地隔离测试与联调面板直接驱动真实核心代码）
  return {
    getSave: () => save,
    getMetrics: () => metrics,
    getHuntController: () => huntController,
    resizeViewport,
    openModal,
    closeModal,
    startHuntAct,
    startTowerHunt,
    enterTowerFloor10Gauntlet: (extraOpts) => {
      if (save.statsRecord) {
        save.statsRecord.act1Stage3FirstCleared = true;
      }
      SaveContract.persistSave(save);
      return startTowerHunt(Object.assign({ startFloor: 10, startPhase: 'floor10_phase1', bypassUnlock: true }, extraOpts || {}));
    },
    triggerTowerBaalClone: () => {
      let st = huntController.combat;
      if (!st || !st.isTowerMode) {
        if (save.statsRecord) save.statsRecord.act1Stage3FirstCleared = true;
        const enterRes = startTowerHunt({ startFloor: 10, startPhase: 'floor10_phase2', bypassUnlock: true });
        if (!enterRes || !enterRes.ok) return enterRes;
        st = huntController.combat;
      }
      const clone = huntController.triggerTowerBaalClone();
      renderFrame();
      return { ok: Boolean(clone), clone, boss: st && st.boss };
    },
    resetTowerDailyQuota: () => {
      const t = SaveContract.resetTowerDailyQuotaForPreview(save);
      showToast('已重置通天塔每日三次限额');
      renderFrame();
      return Object.assign({}, t);
    },
    getSubpackageStatus: () => AssetLoader.getSubpackageStatusSnapshot(),
    getAssetLoaderStats: () => AssetLoader.getCacheStats(),
    getTowerDebugState: () => {
      const t = save.tower || {};
      const st = huntController.combat;
      return {
        unlocked: SaveContract.isTowerUnlocked(save),
        dailyUsed: t.dailyUsed || 0,
        dailyLimit: SaveContract.TOWER_DAILY_LIMIT,
        remaining: SaveContract.getTowerRemainingRuns(save),
        runSeed: (t.activeRun && t.activeRun.runSeed) || t.lastRunSeed || 0,
        towerBossPity: t.towerBossPity || 0,
        clockFrozen: Boolean(t.clockFrozen),
        inTowerCombat: Boolean(st && st.isTowerMode),
        floor: (st && st.tower && st.tower.floor) || 0,
        phase: (st && st.tower && st.tower.phase) || ''
      };
    },
    reloadSaveFromDisk: (explicitNowMs) => {
      save = SaveContract.loadSave(explicitNowMs);
      renderFrame();
      return save;
    },
    testAdPlacement: (placementId, opts, cb) => AdManager.showRewardedPlacement(placementId, Object.assign({ saveState: save }, opts || {}), cb),
    damageCloneBossForTest: (dmg) => {
      const st = huntController.combat;
      if (!st || !st.isTowerMode || !st.tower || !st.tower.cloneBoss || !st.tower.cloneBoss.active) return null;
      const clone = st.tower.cloneBoss;
      if (typeof dmg === 'number' && dmg > 0) {
        const out = require('./core/BossAI').applyBossHit(clone, dmg, true, { hasXingtianBow: false });
        if (out.defeated) {
          const sh = TowerController.resolveCloneShattered(st.tower, st);
          renderFrame();
          return { defeated: true, finalDamage: out.finalDamage, shatter: sh };
        }
        renderFrame();
        return { defeated: false, finalDamage: out.finalDamage, hp: clone.hp };
      }
      const hitPt = { x: clone.x, y: clone.y, prevX: clone.x, prevY: clone.y + 10, chargeRatio: 1.0, isArmorPierce: true, isSplitArrow: false };
      huntController.handleSingleArrowImpact(st, hitPt);
      renderFrame();
      return { cloneAlive: Boolean(st.tower.cloneBoss && st.tower.cloneBoss.active) };
    },
    concludeHuntIfActive,
    triggerAssistBanner: () => {
      if (ui.viewMode !== 'hunt' || !huntController.isActive()) {
        startHuntAct('forest_mist');
      }
      const remain = AdGuard.getRemainingFreeAssists(save);
      huntController.triggerHeroAssistBanner(
        'lu_qingzhou',
        '轻舟掷箭十八支助阵，横风偏折已稳！',
        `今日剩余免费援助 ${remain}/${ReleaseConfig.DAILY_FREE_ASSIST_MAX} 次`
      );
      renderFrame();
      return huntController.assistBanner;
    },
    enterAct1Stage3Boss: () => {
      SaveContract.setDifficulty(save, 'normal');
      if ((save.arrows || 0) < 36) {
        save.arrows = 36;
        SaveContract.persistSave(save);
      }
      const res = startHuntAct('forest_mist', { stageLevel: 3, directBoss: true });
      if (!res.ok) return res;
      renderFrame();
      return { ok: true, boss: huntController.combat && huntController.combat.boss };
    },
    simulateLegendaryDrop: (preferredId) => {
      if (ui.viewMode !== 'hunt' || !huntController.isActive()) {
        if ((save.arrows || 0) < 36) {
          save.arrows = 36;
          SaveContract.persistSave(save);
        }
        startHuntAct('forest_mist');
      }
      const st = huntController.combat;
      if (!st) return { ok: false };
      const legList = (allData.equipment && allData.equipment.legendaries) || [];
      const pickId = preferredId || (legList.length > 0 ? legList[Math.floor(Math.random() * legList.length)].uniqueId : 'leg_houyi_sun_bow');
      const item = LootEngine.generateEquipmentByRarity('legendary', 'hell', pickId);
      const beam = huntController.spawnLegendaryBeam(st, item, st.width * 0.5, st.height * 0.62);
      renderFrame();
      return {
        ok: true,
        item,
        beam: beam ? { id: beam.id, x: beam.x, y: beam.y, label: beam.label, rarity: beam.rarity, age: beam.age } : null
      };
    },
    debugSetCombatHp: (hpVal) => {
      const st = huntController.combat;
      if (!st) return null;
      st.playerHp = clamp(Math.round(Number(hpVal) || 0), 0, st.playerMaxHp || 100);
      renderFrame();
      return { playerHp: st.playerHp, playerMaxHp: st.playerMaxHp };
    },
    debugTriggerDesperate: (reason) => {
      const st = huntController.combat;
      if (!st || !st.boss || !st.boss.active) return null;
      if (reason === 'hp_zero') {
        st.playerHp = 0;
      } else {
        st.arrowsLeft = 0;
      }
      st.paused = true;
      st.aim.isAiming = false;
      st.desperateModal = { visible: true, reason: reason || 'hp_zero' };
      renderFrame();
      return st.desperateModal;
    },
    debugSeedFourTierBag: () => {
      const cItem = LootEngine.generateEquipmentByRarity('common', 'normal');
      const mItem = LootEngine.generateEquipmentByRarity('magic', 'nightmare');
      const rItem = LootEngine.generateEquipmentByRarity('rare', 'hell');
      const lItems = [
        LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_houyi_sun_bow'),
        LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_kunlun_frost_xbow'),
        LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_baibu_quiver'),
        LootEngine.generateEquipmentByRarity('legendary', 'hell', 'leg_qingqiu_nine_tail_pendant')
      ];
      SaveContract.addEquipmentToBag(save, cItem);
      SaveContract.addEquipmentToBag(save, mItem);
      SaveContract.addEquipmentToBag(save, rItem);
      for (let i = 0; i < lItems.length; i += 1) {
        SaveContract.addEquipmentToBag(save, lItems[i]);
      }
      SaveContract.persistSave(save);
      renderFrame();
      return { common: cItem, magic: mItem, rare: rItem, legendaries: lItems };
    },
    enterTaotieStage40: (stageNum) => {
      SaveContract.setDifficulty(save, 'hell');
      if ((save.arrows || 0) < 36) {
        save.arrows = 36;
        SaveContract.persistSave(save);
      }
      const res = startHuntAct('shennong_gorge');
      if (!res.ok) return res;
      const st = huntController.combat;
      st.score = Math.max(st.score, 280);
      huntController.summonWorldBoss(st);
      if (st.boss && stageNum && stageNum >= 2) {
        st.boss.phase = 'patrol';
        st.boss.hp = stageNum >= 3 ? Math.floor(st.boss.maxHp * 0.28) : Math.floor(st.boss.maxHp * 0.56);
        st.boss.worldBossStage = stageNum >= 3 ? 3 : 2;
        st.boss.vortexActive = stageNum === 2;
        st.boss.enraged = stageNum >= 3;
      }
      renderFrame();
      return { ok: true, boss: st.boss };
    },
    grantPreviewResources: () => {
      save.gold += 300;
      save.arrows += 40;
      save.essence = (save.essence || 0) + 10;
      save.materials.meat_hare = (save.materials.meat_hare || 0) + 4;
      save.materials.meat_deer = (save.materials.meat_deer || 0) + 2;
      save.materials.meat_boss_prime = (save.materials.meat_boss_prime || 0) + 2;
      save.materials.herb_snake_gall = (save.materials.herb_snake_gall || 0) + 2;
      save.materials.herb_bear_gall = (save.materials.herb_bear_gall || 0) + 1;
      SaveContract.persistSave(save);
      showToast('已补充联调物资，可测试冰窖、鱼篓与铁匠铺');
      renderFrame();
    },
    resetSave: () => {
      if (ui.viewMode === 'hunt') {
        huntController.combat = null;
        ui.viewMode = 'camp';
      }
      closeModal();
      save = SaveContract.createDefaultSave();
      SaveContract.persistSave(save);
      AudioManager.playBgm('camp');
      ui.modalType = 'newbieGift';
      showToast('已重置为初入山海新手存档');
      renderFrame();
    },
    testSfx: (sfxId) => {
      AudioManager.play(sfxId || 'arrow_shot');
      return AudioManager.getDebugStatus();
    },
    switchBgmTrack: (trackKey) => {
      AudioManager.playBgm(trackKey || 'camp', null, true);
      return AudioManager.getDebugStatus();
    },
    openModalForPreview: (modalName, extra) => {
      openModal(modalName, extra);
      renderFrame();
      return ui.modalType;
    },
    closeModalForPreview: () => {
      closeModal();
      renderFrame();
      return ui.modalType;
    },
    getAudioDebugStatus: () => AudioManager.getDebugStatus(),
    getStateSnapshot: () => {
      const st = huntController.combat;
      const aim = st ? st.aim : null;
      const bowX = st ? st.width * 0.5 : metrics.windowWidth * 0.5;
      const bowY = st ? st.height - 54 : metrics.windowHeight - 54;
      const aimAngle = (aim && aim.isAiming)
        ? Math.atan2(aim.crosshairY - bowY, aim.crosshairX - bowX)
        : -Math.PI / 2;
      const arrows = st ? st.pools.arrowPool.getActiveList().map((a) => ({
        startX: a.startX,
        startY: a.startY,
        targetX: a.targetX,
        targetY: a.targetY,
        windDrift: a.windDrift,
        gravityDrop: a.gravityDrop,
        curX: a.curX,
        curY: a.curY,
        angle: a.angle
      })) : [];
      const monsters = st ? st.monsters.map((m) => ({
        uid: m.uid,
        id: m.id,
        name: m.name,
        x: m.x,
        y: m.y,
        hp: m.hp,
        maxHp: m.maxHp,
        speed: m.speed,
        baseSpeed: m.baseSpeed || m.speed,
        entryPauseLeft: m.entryPauseLeft || 0,
        entryPauseTotal: m.entryPauseTotal || 0,
        bodyRadius: m.bodyRadius,
        weakspotRadius: m.weakspotRadius,
        perspectiveScale: m.perspectiveScale,
        dir: m.dir,
        alive: m.alive
      })) : [];
      return {
        viewMode: ui.viewMode,
        modalType: ui.modalType,
        shopTab: ui.shopTab,
        difficulty: save.difficulty,
        gold: save.gold,
        arrows: save.arrows,
        essence: save.essence || 0,
        refinedIron: Number(save.materials && save.materials.refined_iron) || 0,
        newbieGiftClaimed: save.newbieGiftClaimed === true,
        progression: clonePlainSnapshot(CharacterProgression.ensureProgressionState(save)),
        quests: clonePlainSnapshot(QuestEngine.getCurrentQuestView(save)),
        dailyLots: clonePlainSnapshot(CampProfessions.getDailyThreeLotsView(save)),
        weeklySync: clonePlainSnapshot(OnlineSeedSync.getCachedWeeklyConfig()),
        bossKillsSinceLegendary: Number(save.statsRecord && save.statsRecord.bossKillsSinceLegendary) || 0,
        act1Stage3FirstCleared: Boolean(save.statsRecord && save.statsRecord.act1Stage3FirstCleared),
        tower: {
          unlocked: SaveContract.isTowerUnlocked(save),
          dailyUsed: Number(save.tower && save.tower.dailyUsed) || 0,
          dailyLimit: SaveContract.TOWER_DAILY_LIMIT,
          remaining: Math.max(0, SaveContract.TOWER_DAILY_LIMIT - (Number(save.tower && save.tower.dailyUsed) || 0)),
          runSeed: (save.tower && save.tower.activeRun && save.tower.activeRun.runSeed) || (save.tower && save.tower.lastRunSeed) || 0,
          towerBossPity: Number(save.tower && save.tower.towerBossPity) || 0,
          clockFrozen: Boolean(save.tower && save.tower.clockFrozen),
          clockFrozenReason: (save.tower && save.tower.clockFrozenReason) || '',
          floor10FirstCleared: Boolean(save.tower && save.tower.floor10FirstCleared),
          highestFloorCleared: Number(save.tower && save.tower.highestFloorCleared) || 0
        },
        subpackages: AssetLoader.getSubpackageStatusSnapshot(),
        assetLoader: AssetLoader.getCacheStats(),
        materials: clonePlainSnapshot(save.materials || {}),
        bagEquipment: (save.bagEquipment || []).map((it) => ({
          instanceId: it.instanceId,
          templateId: it.templateId,
          name: it.name,
          slot: it.slot,
          rarity: it.rarity,
          rarityTier: it.rarityTier || LootEngine.getRarityMeta(it.rarity).id,
          qualityLabel: it.qualityLabel || LootEngine.getRarityMeta(it.rarity).label,
          affixes: Array.isArray(it.affixes) ? clonePlainSnapshot(it.affixes) : [],
          legendaryEffectId: it.legendaryEffectId || '',
          legendaryEffectName: it.legendaryEffectName || '',
          legendaryEffectDesc: it.legendaryEffectDesc || '',
          stats: clonePlainSnapshot(it.stats || {})
        })),
        charmsStashCount: (save.charms && Array.isArray(save.charms.stash)) ? save.charms.stash.length : 0,
        audio: clonePlainSnapshot(AudioManager.getDebugStatus()),
        questLastReply: ui.questLastReply || '',
        questOutroCard: clonePlainSnapshot(ui.questOutroCard),
        metrics: clonePlainSnapshot(metrics),
        hitTargets: ui.hitTargets.map((t) => ({ id: t.id, x: t.x, y: t.y, w: t.w, h: t.h })),
        huntButtons: clonePlainSnapshot(ui.huntButtons),
        combat: st ? {
          actId: st.actCfg.id,
          isTowerMode: Boolean(st.isTowerMode),
          infiniteBaseArrows: Boolean(st.infiniteBaseArrows),
          arrowsDisplayText: st.infiniteBaseArrows ? '无限' : String(st.arrowsLeft),
          towerFloor: (st.tower && st.tower.floor) || 0,
          towerPhase: (st.tower && st.tower.phase) || '',
          towerGauntletWave: (st.tower && st.tower.gauntletWave) || 0,
          towerRunSeed: (st.tower && st.tower.runSeed) || 0,
          tripleVolleyTimer: st.tripleVolleyTimer || 0,
          ambientParticleCount: st.pools && st.pools.ambientPool ? st.pools.ambientPool.activeCount() : 0,
          quiverDrops: (st.quiverDrops || []).map((q) => ({ id: q.id, kind: q.kind, name: q.name, x: q.x, y: q.y, collected: Boolean(q.collected) })),
          cloneBoss: (st.tower && st.tower.cloneBoss && st.tower.cloneBoss.active) ? {
            id: st.tower.cloneBoss.id,
            name: st.tower.cloneBoss.name,
            hp: st.tower.cloneBoss.hp,
            maxHp: st.tower.cloneBoss.maxHp,
            alpha: st.tower.cloneBoss.alpha,
            outlineColor: st.tower.cloneBoss.outlineColor,
            damageTakenMult: st.tower.cloneBoss.damageTakenMult,
            isClone: true
          } : null,
          stageLevel: st.stageLevel || 1,
          stageTier: st.stageTier ? clonePlainSnapshot(st.stageTier) : null,
          lastSpawnIntervalSec: st.lastSpawnIntervalSec || 0,
          score: st.score,
          timeLeft: st.timeLeft,
          initialArrows: st.initialArrows || 0,
          arrowsLeft: st.arrowsLeft,
          arrowsFired: st.arrowsFired || 0,
          arrowsGainedInCombat: st.arrowsGainedInCombat || 0,
          armorPierceArrows: st.armorPierceArrows || 0,
          playerHp: st.playerHp,
          playerMaxHp: st.playerMaxHp,
          playerInvulnTimer: st.playerInvulnTimer || 0,
          bossSupplyUsed: st.bossSupplyUsed || 0,
          bossSupplyMax: st.bossSupplyMax || 2,
          bossSupplyRemaining: huntController.getBossSupplyRemaining(st),
          heroBuffTimer: st.heroBuffTimer || 0,
          heroBuffDuration: st.heroBuffDuration || 15,
          heroBuffDmgBonus: st.heroBuffDmgBonus || 0.30,
          heroBuffDrawSpeedBonus: st.heroBuffDrawSpeedBonus || 0.25,
          nineTailShieldUsed: Boolean(st.nineTailShieldUsed),
          nineTailSlowTimer: st.nineTailSlowTimer || 0,
          desperateModal: st.desperateModal ? Object.assign({}, st.desperateModal) : { visible: false, reason: '' },
          paused: Boolean(st.paused),
          timeScale: Number(st.timeScale || 1.0),
          qi: st.qi,
          windForce: st.env.windForce,
          skyBeams: st.pools.skyBeamPool.getActiveList().map((b) => ({
            id: b.id,
            x: b.x,
            y: b.y,
            label: b.label,
            rarity: b.rarity,
            age: b.age || 0,
            collected: Boolean(b.collected),
            collecting: Boolean(b.collecting)
          })),
          monsters,
          aim: aim ? {
            isAiming: aim.isAiming,
            rawTouchX: aim.rawTouchX,
            rawTouchY: aim.rawTouchY,
            crosshairX: aim.crosshairX,
            crosshairY: aim.crosshairY,
            impactX: aim.impactX,
            impactY: aim.impactY,
            windDrift: aim.windDrift,
            gravityDrop: aim.gravityDrop,
            chargeRatio: aim.chargeRatio,
            focusHeld: aim.focusHeld,
            isLocked: Boolean(aim.isLocked),
            lockedTargetId: aim.lockedTargetId || ''
          } : null,
          bowX,
          bowY,
          aimAngle,
          bowDrawRotation: aimAngle + Math.PI / 2,
          arrows,
          lastArrowShot: st.lastArrowShot ? Object.assign({}, st.lastArrowShot) : null,
          boss: st.boss && st.boss.active ? {
            id: st.boss.id,
            name: st.boss.name,
            hp: st.boss.hp,
            maxHp: st.boss.maxHp,
            shieldHp: st.boss.shieldHp || 0,
            shieldMaxHp: st.boss.shieldMaxHp || 0,
            backlashStaggerTimer: st.boss.backlashStaggerTimer || 0,
            phase: st.boss.phase,
            worldBossStage: st.boss.worldBossStage || 1,
            vortexActive: Boolean(st.boss.vortexActive)
          } : null,
          assistBanner: Object.assign({}, huntController.assistBanner)
        } : null,
        settlement: clonePlainSnapshot(ui.settlement),
        matrixSave: clonePlainSnapshot(SaveContract.loadMatrixIceCellar())
      };
    },
    destroy: () => {
      running = false;
      PlatformAdapter.cancelFrame(canvas, rafHandle);
      AudioManager.stopAll();
    }
  };
}

const appRuntime = createGameApp();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = appRuntime;
}
