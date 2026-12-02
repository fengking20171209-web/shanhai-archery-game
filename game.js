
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
const HuntingRenderer = require('./core/HuntingRenderer');
const HuntController = require('./core/HuntController');
const TowerController = require('./core/TowerController');
const CharacterProgression = require('./core/CharacterProgression');
const QuestEngine = require('./core/QuestEngine');
const CampProfessions = require('./core/CampProfessions');
const OnlineSeedSync = require('./core/OnlineSeedSync');
const MartialArts = require('./core/MartialArts');
const { gameClubManager } = require('./core/GameClubManager');
const { GodBowTrialPrologue } = require('./core/GodBowTrialPrologue');
const AutoEquipSystem = require('./core/AutoEquipSystem');
const { QuestNarrativeDirector } = require('./core/QuestNarrativeDirector');
const ShanhaiVfx = require('./core/ShanhaiWeChatVfxKernel'), _cBXY = [0, 0, 0, 0];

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

function drawCanvasChestIcon(ctx, cx, cy, size) {
  const w = size;
  const h = Math.round(size * 0.78);
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.78);
  glow.addColorStop(0, 'rgba(255, 212, 112, 0.36)');
  glow.addColorStop(1, 'rgba(255, 212, 112, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.78, 0, Math.PI * 2);
  ctx.fill();

  fillRoundRect(ctx, x, y + h * 0.28, w, h * 0.72, 6, '#3a2214', '#e8be6c', 1.6);
  fillRoundRect(ctx, x - 1, y, w + 2, h * 0.38, 6, '#58321a', '#ffd984', 1.6);

  ctx.strokeStyle = '#ffd984';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.24, y + 1);
  ctx.lineTo(x + w * 0.24, y + h - 1);
  ctx.moveTo(x + w * 0.76, y + 1);
  ctx.lineTo(x + w * 0.76, y + h - 1);
  ctx.stroke();

  fillRoundRect(ctx, cx - 6, y + h * 0.26, 12, 13, 3, '#ffd479', '#5a3012', 1.2);
  ctx.fillStyle = '#3b1e0a';
  ctx.beginPath();
  ctx.arc(cx, y + h * 0.26 + 6, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCanvasLockBadge(ctx, x, y, size) {
  const s = size || 14;
  ctx.save();
  fillRoundRect(ctx, x, y, s, s, 3, '#ffd84d', '#5c3808', 1);
  ctx.fillStyle = '#261404';
  ctx.font = `bold ${Math.max(8, s - 4)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('锁', x + s * 0.5, y + s * 0.52);
  ctx.restore();
}

function getCampRealmTitle(saveState, prog) {
  if (prog && prog.titleUnlocked && prog.titleName) {
    return '守山神羿';
  }
  const lv = (prog && Number(prog.level)) || 1;
  const diff = (saveState && saveState.difficulty) || 'normal';
  if (diff === 'hell' || lv >= 47) return '绝境';
  if (diff === 'nightmare' || lv >= 28) return '劫境';
  return '凡境';
}

function hasDefeatedBoss(saveState, bossId) {
  const rec = (saveState && saveState.statsRecord) || {};
  const list = Array.isArray(rec.defeatedBossIds) ? rec.defeatedBossIds : [];
  if (bossId === 'iron_bear_king' && rec.act1Stage3FirstCleared === true) {
    return true;
  }
  return list.includes(bossId);
}

function getUnlockedCampActs(allData, saveState) {
  const allActs = (allData && allData.scenes && allData.scenes.acts) || [];
  const act1Cleared = hasDefeatedBoss(saveState, 'iron_bear_king');
  const act2Cleared = hasDefeatedBoss(saveState, 'sky_eagle_king');
  const act3Cleared = hasDefeatedBoss(saveState, 'flame_yeti_king');
  const isHigherRealm = Boolean(saveState && saveState.difficulty && saveState.difficulty !== 'normal');
  const out = [];
  for (let i = 0; i < allActs.length; i += 1) {
    const act = allActs[i];
    if (act.id === 'forest_mist') {
      out.push(act);
    } else if (act.id === 'snow_peak' && (act1Cleared || isHigherRealm)) {
      out.push(act);
    } else if (act.id === 'shennong_gorge' && (act2Cleared || isHigherRealm)) {
      out.push(act);
    } else if (act.id === 'kunlun_abyss' && (act3Cleared || isHigherRealm)) {
      out.push(act);
    }
  }
  if (out.length === 0 && allActs.length > 0) {
    out.push(allActs[0]);
  }
  if (saveState && saveState.progression && saveState.progression.kuiOxPortalOpen) {
    const pkgLoot = AssetLoader.getSubpackageExport('pkg_loot');
    if (pkgLoot && pkgLoot.KuiOxValleySystem) {
      out.push(pkgLoot.KuiOxValleySystem.buildKuiOxActConfig());
    }
  }
  return out;
}

function isMvpFeatureOn(featureKey) {
  if (ReleaseConfig && typeof ReleaseConfig.isFeatureEnabled === 'function') {
    return ReleaseConfig.isFeatureEnabled(featureKey);
  }
  return !ReleaseConfig.MVP_MODE;
}

function getUnlockedCampBuildings(saveState) {
  const miningOn = isMvpFeatureOn('ENABLE_MINING');
  const out = [
    {
      id: 'smith',
      title: '百炼铁匠铺',
      shortTitle: '铁匠铺',
      sub: miningOn ? '修拆注灵打孔' : '修理注灵打孔',
      artKey: 'tieshou_laohu',
      accent: '#ff9f43'
    },
    {
      id: 'ghostMerchant',
      title: '鬼市盲匠',
      shortTitle: '鬼市盲匠',
      sub: '陆千金盲选鉴宝',
      artKey: 'lu_qingzhou',
      accent: '#ffd479'
    },
    {
      id: 'kunlunCube',
      title: '昆仑乾坤炉',
      shortTitle: '乾坤炉',
      sub: '升阶洗练开秘境',
      artKey: 'shen_qingming',
      accent: '#7bdcb5'
    }
  ];
  return out;
}

function canShowCampExtras(saveState) {
  if (!isMvpFeatureOn('ENABLE_WILLOW') && !isMvpFeatureOn('ENABLE_DAILY_LOTS') && !isMvpFeatureOn('ENABLE_BESTIARY')) {
    return false;
  }
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const lv = Number(prog.level) || 1;
  const rec = (saveState && saveState.statsRecord) || {};
  const rounds = Number(rec.roundsPlayed) || 0;
  const completed = (saveState && saveState.quests && Array.isArray(saveState.quests.completedIds))
    ? saveState.quests.completedIds
    : [];
  return lv >= 2 || rounds >= 1 || completed.length > 0 || (saveState && saveState.difficulty !== 'normal');
}

function getActFocusMeta(act, saveState) {
  const rec = (saveState && saveState.statsRecord) || {};
  const rounds = Number(rec.roundsPlayed) || 0;
  if (act.id === 'forest_mist') {
    const cleared = hasDefeatedBoss(saveState, 'iron_bear_king');
    const subStage = cleared ? 3 : Math.min(3, Math.max(1, 1 + Math.min(2, rounds)));
    const unlockHint = cleared
      ? '全战斗机制已就绪'
      : (subStage <= 1
        ? '本关焦点：拉弓瞄准 · 凝神缓时'
        : (subStage === 2 ? '本关解锁：红圈破招 · 震退凶兽' : '本关解锁：探囊换箭 · 主动箭技'));
    return {
      displayName: '第一境 · 迷雾深林',
      progressTag: cleared ? '首领已破 · 第3/3关' : `当前进度 · 第${subStage}/3关`,
      bossLabel: '镇关首领：玄铁黑熊王',
      bossKey: 'iron_bear_king',
      stageLevel: subStage,
      unlockHint
    };
  }
  if (act.id === 'snow_peak') {
    const cleared = hasDefeatedBoss(saveState, 'sky_eagle_king');
    return {
      displayName: '第二幕 · 北冥玄冰原',
      progressTag: cleared ? '首领已破 · 圣炉出世' : '当前进度 · 寒潮试炼',
      bossLabel: '镇关首领：苍穹金雕王',
      bossKey: 'sky_eagle_king',
      stageLevel: 6,
      unlockHint: '冰冷抗性检定 · 首通获昆仑乾坤炉'
    };
  }
  if (act.id === 'kunlun_abyss') {
    const xingyuanDone = hasDefeatedBoss(saveState, 'fallen_general_xingyuan');
    const forgeDone = hasDefeatedBoss(saveState, 'hellforge_guardian');
    const chaosDone = hasDefeatedBoss(saveState, 'chaos_devourer_beast');
    const act4Stage = !xingyuanDone ? 2 : (!forgeDone ? 4 : 5);
    const nodeName = act4Stage <= 2 ? '绝望焦原(第1~2关)' : (act4Stage <= 4 ? '赤焰冥河(第3~4关)' : '混沌封魔殿(第5关)');
    const bKey = act4Stage <= 2 ? 'fallen_general_xingyuan' : (act4Stage <= 4 ? 'hellforge_guardian' : 'chaos_devourer_beast');
    const bLbl = act4Stage <= 2 ? '镇守神将：折翼神将·刑渊' : (act4Stage <= 4 ? '镇炉首领：守炉巨匠' : '终极凶兽：混沌吞天兽');
    return {
      displayName: '第四幕 · 昆仑赤焰渊',
      progressTag: chaosDone ? '终章已破 · 封魔圆满' : `当前节点 · ${nodeName}`,
      bossLabel: bLbl,
      bossKey: bKey,
      stageLevel: act4Stage,
      unlockHint: act4Stage <= 2 ? '首通刑渊赠2点技艺' : (act4Stage <= 4 ? '夺碎魂神炉爆完美宝石' : '点四象柱诛混沌吞天兽')
    };
  }
  if (act.id === 'kui_ox_valley') {
    return {
      displayName: '流波秘境 · 荒古夔牛谷',
      progressTag: '赤色裂隙常驻 · 无限重开',
      bossLabel: '秘境之主：雷霆夔牛王',
      bossKey: 'boss_xiong_berserk',
      stageLevel: 30,
      unlockHint: '独家产荒古夔王战衣 · 三倍宝石与天工底材'
    };
  }
  const cleared = hasDefeatedBoss(saveState, 'flame_yeti_king');
  return {
    displayName: '第三幕 · 云梦巫沼泽',
    progressTag: cleared ? '古卷已悟 · 祭坛刷宝' : '当前进度 · 巫沼寻卷',
    bossLabel: '河道祭坛：赤焰雪怪王',
    bossKey: 'flame_yeti_king',
    stageLevel: 12,
    unlockHint: '首通古卷赠5点属性 · 盛产亮金黄装'
  };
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

  function prewarmAllSprites() {
    if (!canvas) return;
    const vfx = ShanhaiVfx.getShared({ width: metrics.windowWidth, height: metrics.windowHeight });
    AssetLoader.prewarmMainAssets(canvas);
    AssetLoader.prewarmSubpackages(canvas, () => {
      if (AssetLoader.isSubpackageReady('pkg_art_hd')) {
        vfx.syncSubpackageHd(canvas, (c) => PlatformAdapter.createImage(c));
      }
    });
  }
  prewarmAllSprites();

  const skipNewbieGiftPopup = isMvpFeatureOn('SKIP_NEWBIE_GIFT_POPUP') || !save.prologueCompleted;
  const ui = {
    viewMode: 'camp',
    modalType: (skipNewbieGiftPopup || save.newbieGiftClaimed === true) ? '' : 'newbieGift',
    shopTab: 'meat',
    selectedCharId: 'heroine_archer',
    selectedActIdx: 0,
    potentialTab: 'attrs',
    stashTab: 'equipment',
    stashPage: 0,
    stashBagPage: 0,
    stashSelected: null,
    campLayoutDebug: null,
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
    tavernSession: null,
    tavernLoading: false,
    lootLockerSession: null,
    claimOrbFlight: null,
    herbHealFx: null,
    huntHudLayoutDebug: null,
    autoEquipGlow: { slots: [], timer: 0, duration: 0.45 },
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
  if (save && save._corruptRecoveryBlocked) {
    showToast('本地存档异常，已进入只读保护模式防覆写');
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
    ui.potentialTab = 'attrs';
    ui.stashSelected = null;
    ui.stashPage = 0;
    ui.stashBagPage = 0;
  }

  function isModalSealedByRelease(name) {
    if (!name) return false;
    if (name === 'qiankunStash') return !isMvpFeatureOn('ENABLE_QIANKUN_STASH');
    if (name === 'potential') return !isMvpFeatureOn('ENABLE_MANUAL_ATTRS') && !isMvpFeatureOn('ENABLE_MARTIAL_TREE');
    if (name === 'quest') return !isMvpFeatureOn('ENABLE_QUEST_SCROLL');
    if (name === 'towerContract' || name === 'towerRank') return !isMvpFeatureOn('ENABLE_TOWER');
    if (name === 'willow') return !isMvpFeatureOn('ENABLE_WILLOW');
    if (name === 'dailyLots') return !isMvpFeatureOn('ENABLE_DAILY_LOTS');
    if (name === 'bestiary') return !isMvpFeatureOn('ENABLE_BESTIARY');
    if (name === 'mining') return !isMvpFeatureOn('ENABLE_MINING');
    if (name === 'alchemy') return !isMvpFeatureOn('ENABLE_ALCHEMY');
    if (name === 'encounter' || name === 'bonfire') return !isMvpFeatureOn('ENABLE_FOLLOWUP_STORY');
    return false;
  }

  function syncGameClubVisibility() {
    if (ui.viewMode === 'camp' && !ui.modalType) {
      gameClubManager.showInCamp({ icon: 'assets/ui/btn_game_club.png' });
    } else {
      gameClubManager.hideForBattleOrModal();
    }
  }

  function ensureTavernLoadedAndInit(onReady) {
    const ex = AssetLoader.getSubpackageExport('pkg_tavern');
    if (ex) { if (!ui.tavernSession) ui.tavernSession = ex.createTavernSession(save); if (onReady) onReady(ex); return; }
    ui.tavernLoading = true;
    AssetLoader.loadSingleSubpackage('pkg_tavern', canvas, () => {
      ui.tavernLoading = false;
      const m = AssetLoader.getSubpackageExport('pkg_tavern');
      if (m && !ui.tavernSession) ui.tavernSession = m.createTavernSession(save);
      if (ui.modalType === 'tavern') AudioManager.playBgm('tavern');
      if (onReady) onReady(m);
    });
  }

  function openModal(name, extra) {
    if (isModalSealedByRelease(name) && !(extra && extra.bypassMvpSeal)) { showToast('此系统将在后续版本开放，敬请期待'); return; }
    const prev = ui.modalType;
    resetModalSubGames();
    cancelUnclaimedLootLocker();
    ui.modalType = name || '';
    ui.modalScrollY = 0;
    if (ui.modalType) gameClubManager.hideForBattleOrModal(); else syncGameClubVisibility();
    if (prev === 'tavern' && name !== 'tavern') { ui.tavernSession = null; AudioManager.playBgm('camp'); }
    if (extra && extra.shopTab) ui.shopTab = extra.shopTab;
    if (extra && extra.charId) ui.selectedCharId = extra.charId;
    if (name === 'tavern') {
      gameClubManager.hideForBattleOrModal();
      SaveContract.ensureTavernState(save);
      ensureTavernLoadedAndInit((m) => {
        if (m && extra && extra.startStage && ui.tavernSession) {
          m.startTavernRun(save, ui.tavernSession, { startStage: extra.startStage, freePreviewStart: Boolean(extra.freePreviewStart), instantShake: true });
        }
      });
      AudioManager.playBgm('tavern');
      return;
    }
    if (name === 'herbarium') {
      portraitSystem.preload(canvas);
      const hpNow = SaveContract.getCampHealthSnapshot(save);
      portraitSystem.setGuideState(hpNow.wounded ? 'solemn' : 'idle', 0);
      AudioManager.playVoice('shen_qingming');
      return;
    }
    const voiceMap = { teahouse: 'shen_qingming', herbarium: 'shen_qingming', smith: 'tieshou_laohu', fishery: 'river_fisher', bestiary: 'qingqiu_fox', bondStory: ui.selectedCharId, shop: ui.shopTab === 'cellar' ? 'su_yueniang' : 'lu_qingzhou' };
    if (voiceMap[name]) AudioManager.playVoice(voiceMap[name]);
  }

  function getLootPkg() {
    return AssetLoader.getSubpackageExport('pkg_loot') || null;
  }

  function getLootLockerModule() {
    const pkg = getLootPkg();
    return (pkg && pkg.LootLockerCeremony) || null;
  }

  function createAsyncPortraitProxy() {
    let real = null;
    const pending = {
      heroState: '',
      guideState: '',
      cutin: null,
      warcry: null,
      guideWhisper: null,
      preloadCanvas: null
    };
    function ensureReal() {
      if (real) return real;
      const pkg = getLootPkg();
      const Cls = pkg && pkg.HearthstonePortraitSystem && pkg.HearthstonePortraitSystem.HearthstonePortraitSystem;
      if (typeof Cls === 'function') {
        real = new Cls();
        if (pending.preloadCanvas) real.preload(pending.preloadCanvas);
        if (pending.heroState) real.setHeroState(pending.heroState, 0);
        if (pending.guideState) real.setGuideState(pending.guideState, 0);
        if (pending.warcry) {
          real.triggerHeroWarcry(pending.warcry.label, pending.warcry.dur);
          pending.warcry = null;
        }
        if (pending.guideWhisper) {
          real.triggerGuideCombatWhisper(pending.guideWhisper.reason, pending.guideWhisper.text, pending.guideWhisper.dur);
          pending.guideWhisper = null;
        }
        if (pending.cutin) {
          real.triggerCombatCutin(pending.cutin.reason, pending.cutin.label);
          pending.cutin = null;
        }
      }
      return real;
    }
    function renderFallbackPortraitBox(c2d, cNode, rect, artKey, label, rimCol, bgCol) {
      fillRoundRect(c2d, rect.x, rect.y, rect.w, rect.h, 8, bgCol || 'rgba(18, 16, 14, 0.92)', rimCol || '#e0ab4e', 1.6);
      const r = Math.max(14, Math.min(rect.w, rect.h) * 0.36);
      drawPortraitCircle(c2d, cNode, artKey, rect.x + rect.w * 0.5, rect.y + rect.h * 0.44, r, rimCol || '#e0ab4e');
      if (label) {
        c2d.save();
        c2d.fillStyle = '#fff2d2';
        c2d.font = 'bold 9px sans-serif';
        c2d.textAlign = 'center';
        c2d.textBaseline = 'middle';
        c2d.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h - 9, rect.w - 8);
        c2d.restore();
      }
    }
    return {
      preload(c) {
        pending.preloadCanvas = c;
        const r = ensureReal();
        if (r) r.preload(c);
        else AssetLoader.loadSingleSubpackage('pkg_loot', c, () => { const r2 = ensureReal(); if (r2 && c) r2.preload(c); });
      },
      setHeroState(sk, dur) {
        pending.heroState = sk;
        const r = ensureReal();
        return r ? r.setHeroState(sk, dur) : (sk || 'idle');
      },
      setGuideState(sk, dur) {
        pending.guideState = sk;
        const r = ensureReal();
        return r ? r.setGuideState(sk, dur) : (sk || 'idle');
      },
      syncCombatHeroState(combatState) {
        const r = ensureReal();
        return r ? r.syncCombatHeroState(combatState) : (pending.heroState || 'idle');
      },
      triggerCombatCutin(reason, label) {
        const r = ensureReal();
        if (r) return r.triggerCombatCutin(reason, label);
        pending.cutin = { reason, label };
        AssetLoader.loadSingleSubpackage('pkg_loot', canvas, () => ensureReal());
        return { active: false, loading: true, duration: 0.85, bannerLabel: String(label || '凝神破敌'), triggerCount: 0 };
      },
      triggerHeroGrit(dur) {
        pending.heroState = 'grit';
        const r = ensureReal();
        return r ? r.triggerHeroGrit(dur || 0.8) : 'grit';
      },
      triggerHeroWarcry(label, dur) {
        pending.heroState = 'warcry';
        const r = ensureReal();
        if (r) return r.triggerHeroWarcry(label, dur || 1.2);
        pending.warcry = { label, dur: dur || 1.2 };
        AssetLoader.loadSingleSubpackage('pkg_loot', canvas, () => ensureReal());
        return 'warcry';
      },
      triggerGuideCombatWhisper(reason, text, dur) {
        const r = ensureReal();
        if (r) return r.triggerGuideCombatWhisper(reason, text, dur || 1.5);
        pending.guideWhisper = { reason, text, dur: dur || 1.5 };
        AssetLoader.loadSingleSubpackage('pkg_loot', canvas, () => ensureReal());
        return { active: true, loading: true, duration: dur || 1.5, reason, text };
      },
      update(dtSec) {
        const r = ensureReal();
        if (r) r.update(dtSec);
      },
      renderHeroCombatPortrait(c2d, cNode, rect, combatState, extraOpts) {
        const r = ensureReal();
        if (r) return r.renderHeroCombatPortrait(c2d, cNode, rect, combatState, extraOpts);
        AssetLoader.loadSingleSubpackage('pkg_loot', cNode, () => { const r2 = ensureReal(); if (r2 && cNode) r2.preload(cNode); });
        renderFallbackPortraitBox(c2d, cNode, rect, 'hero_hunter', '秦烈·沉稳', '#e0ab4e', 'rgba(24, 18, 12, 0.92)');
        return 2;
      },
      renderGuidePortraitCard(c2d, cNode, rect, opts) {
        const r = ensureReal();
        if (r) return r.renderGuidePortraitCard(c2d, cNode, rect, opts);
        AssetLoader.loadSingleSubpackage('pkg_loot', cNode, () => { const r2 = ensureReal(); if (r2 && cNode) r2.preload(cNode); });
        const stLbl = pending.guideState === 'solemn' ? '沈清茗 · 关切' : '沈清茗 · 展颜';
        renderFallbackPortraitBox(c2d, cNode, rect, 'shen_qingming', stLbl, '#5ce0c4', 'rgba(14, 28, 26, 0.94)');
        return 2;
      },
      renderGuideCombatWhisper(c2d, cNode, m) {
        const r = ensureReal();
        return r ? r.renderGuideCombatWhisper(c2d, cNode, m) : 0;
      },
      renderCombatCutin(c2d, cNode, m) {
        const r = ensureReal();
        return r ? r.renderCombatCutin(c2d, cNode, m) : 0;
      },
      getState() {
        const r = ensureReal();
        if (r) return r.getState();
        return {
          loading: true,
          hero: { baseState: pending.heroState || 'idle', effectiveState: pending.heroState || 'idle', warcryTimer: 0, warcryText: '', breathing: { torsoDy: 0, torsoScaleY: 1, headDy: 0, windDx: 0 } },
          guide: { baseState: pending.guideState || 'idle', effectiveState: pending.guideState || 'idle', breathing: { torsoDy: 0, torsoScaleY: 1, headDy: 0, windDx: 0 } },
          guideWhisper: { active: false, elapsed: 0, duration: 1.5, reason: '', text: '', triggerCount: 0 },
          cutin: { active: false, elapsed: 0, duration: 0.85, bannerLabel: '凝神破敌', triggerCount: 0, lastReason: '' }
        };
      }
    };
  }

  const narrativeDirector = new QuestNarrativeDirector();
  const portraitSystem = createAsyncPortraitProxy();
  ui.lootLockerReqGen = 0;
  ui.lootLockerLoadState = null;

  function cancelUnclaimedLootLocker() {
    ui.lootLockerReqGen = (ui.lootLockerReqGen || 0) + 1;
    ui.lootLockerLoadState = null;
    if (ui.lootLockerSession && !ui.lootLockerSession.claimed) {
      ui.lootLockerSession.cancelled = true;
    }
    ui.lootLockerSession = null;
  }

  function closeModal() {
    const wasTavern = ui.modalType === 'tavern';
    resetModalSubGames();
    ui.modalType = '';
    ui.modalScrollY = 0;
    cancelUnclaimedLootLocker();
    if (wasTavern) { ui.tavernSession = null; AudioManager.playBgm('camp'); }
    syncGameClubVisibility();
  }

  function transferLockerOrbsToFlight(session) {
    if (!session || !Array.isArray(session.orbs) || session.orbs.length === 0) return;
    const mod = getLootLockerModule();
    const dur = (mod && mod.LOCKER_TIMING && mod.LOCKER_TIMING.ORB_FLIGHT_SEC) || 0.50;
    ui.claimOrbFlight = {
      elapsed: 0,
      duration: dur,
      orbs: session.orbs.map((o) => Object.assign({}, o))
    };
  }

  function countSettlementLootItems(settlementData, lockerOpts) {
    if (lockerOpts && Array.isArray(lockerOpts.items)) return lockerOpts.items.length;
    const s = settlementData || {};
    const gLen = Array.isArray(s.gearLines) ? s.gearLines.length : 0;
    const mLen = Array.isArray(s.materialLines) ? s.materialLines.length : 0;
    return gLen + mLen;
  }

  function openDefeatSettlementOverlay(settlementData) {
    cancelUnclaimedLootLocker();
    ui.viewMode = 'camp';
    ui.settlement = settlementData || {};
    ui.pendingFollowup = null;
    ui.modalType = 'defeatSettlement';
    ui.modalScrollY = 0;
    gameClubManager.hideForBattleOrModal();
    AudioManager.play('tavern_sigh');
    AudioManager.playBgm('camp');
  }

  function openLootLockerOverlay(settlementData, lockerOpts) {
    const s = settlementData || {};
    const totalLoot = countSettlementLootItems(s, lockerOpts);
    if (s.isDefeat || totalLoot <= 0) {
      openDefeatSettlementOverlay(s);
      return;
    }
    cancelUnclaimedLootLocker();
    const myGen = ui.lootLockerReqGen;
    ui.viewMode = 'camp';
    ui.modalType = (lockerOpts && lockerOpts.asSettlement) ? 'settlement' : 'lootLocker';
    ui.modalScrollY = 0;
    gameClubManager.hideForBattleOrModal();

    const initWithModule = (mod) => {
      if (!mod || ui.lootLockerReqGen !== myGen) return;
      ui.lootLockerLoadState = null;
      const sess = mod.createLockerSession(s, lockerOpts || {});
      if (!sess || (Number(sess.totalCount) || 0) <= 0) {
        openDefeatSettlementOverlay(s);
        return;
      }
      ui.lootLockerSession = sess;
      mod.preloadLootSprites(canvas);
      mod.playChestOpenOnce(ui.lootLockerSession);
    };

    const existingMod = getLootLockerModule();
    if (existingMod) {
      initWithModule(existingMod);
      return;
    }
    ui.lootLockerLoadState = { gen: myGen, status: 'loading', settlementData: s, lockerOpts: lockerOpts || {}, error: '' };
    AssetLoader.loadSingleSubpackage('pkg_loot', canvas, (res) => {
      if (ui.lootLockerReqGen !== myGen) return;
      const loadedMod = getLootLockerModule();
      if (res && res.ok && loadedMod) {
        initWithModule(loadedMod);
      } else {
        ui.lootLockerLoadState = {
          gen: myGen,
          status: 'error',
          settlementData: s,
          lockerOpts: lockerOpts || {},
          error: (res && res.error) || '分包加载失败'
        };
      }
    });
  }

  const huntController = HuntController.createHuntController({
    getSave: () => save,
    getAllData: () => allData,
    getMetrics: () => metrics,
    getCanvas: () => canvas,
    showToast,
    portraitSystem,
    onConcluded: (result) => {
      ui.viewMode = 'camp';
      ui.settlement = result ? result.settlement : null;
      ui.pendingFollowup = result ? result.followup : null;
      const stData = ui.settlement || {};
      if (stData.isDefeat || countSettlementLootItems(stData) <= 0) {
        openDefeatSettlementOverlay(stData);
      } else {
        openLootLockerOverlay(stData, { asSettlement: true });
      }
    }
  });

  function startHuntAct(actId, opts) {
    resetModalSubGames();
    ui.modalType = '';
    ui.modalScrollY = 0;
    cancelUnclaimedLootLocker();
    gameClubManager.hideForBattleOrModal();
    const res = huntController.startAct(actId, opts);
    if (!res.ok) {
      syncGameClubVisibility();
      return res;
    }
    portraitSystem.preload(canvas);
    ui.viewMode = 'hunt';
    ui.campScrollY = 0;
    gameClubManager.hideForBattleOrModal();
    narrativeDirector.triggerWhisper({
      speakerId: 'shen_qingming',
      speakerName: '沈清茗',
      roleTitle: '青松密传',
      text: '荒兽逼近，破其蓄力红圈便可反制夺魁！'
    });
    return res;
  }

  function concludeHuntIfActive() {
    if (ui.viewMode !== 'hunt' || !huntController.isActive()) {
      return null;
    }
    return huntController.concludeRound();
  }

  function closeSettlementAndRunFollowup() {
    cancelUnclaimedLootLocker();
    const followup = ui.pendingFollowup;
    ui.settlement = null;
    ui.pendingFollowup = null;
    ui.modalScrollY = 0;
    if (!followup) {
      ui.modalType = '';
      syncGameClubVisibility();
      return;
    }
    if (followup.type === 'cutscene25d' && followup.actId) {
      const pkg = getLootPkg();
      if (pkg && pkg.CutscenePlayer25D) {
        ui.cutsceneSession = pkg.CutscenePlayer25D.createCutsceneSession(followup.actId);
        ui.modalType = 'cutscene25d';
        gameClubManager.hideForBattleOrModal();
        return;
      }
    }
    if (followup.type === 'encounter' && followup.data) {
      ui.activeEncounter = followup.data;
      ui.modalType = 'encounter';
      gameClubManager.hideForBattleOrModal();
      AudioManager.playVoice(followup.data.speakerId);
      return;
    }
    if (followup.type === 'comfort') {
      ui.modalType = 'comfort';
      gameClubManager.hideForBattleOrModal();
      AudioManager.playVoice('su_yueniang');
      return;
    }
    if (followup.type === 'bonfire' && followup.data) {
      ui.activeBonfire = followup.data;
      ui.modalType = 'bonfire';
      gameClubManager.hideForBattleOrModal();
      AudioManager.playVoice(followup.data.charId);
      return;
    }
    ui.modalType = '';
    syncGameClubVisibility();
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
    // opts.rarity：未显式指定描边时按五色稀有度描边（凡白/灵蓝/珍黄/套绿/暗金）
    const rarityBorder = cfg.rarity ? (RARITY_COLORS[cfg.rarity] || null) : null;
    const border = cfg.disabled ? 'rgba(130, 124, 114, 0.5)' : (cfg.border || rarityBorder || '#e6be74');
    const textColor = cfg.disabled ? '#9c968d' : (cfg.textColor || '#fff4dc');
    const fontSize = cfg.fontSize || 12;
    const radius = cfg.radius !== undefined ? cfg.radius : 8;

    fillRoundRect(ctx, x, y, w, h, radius, bg, border, cfg.lineWidth || (rarityBorder ? 1.6 : 1.2));
    if (!cfg.disabled && h >= 18 && w >= 24) {
      // 青铜器式浅浮雕：顶部一道暖色高光、底部一道暗影，让按钮脱离底板
      const inset = Math.min(radius, h * 0.5) + 1;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 236, 196, 0.16)';
      ctx.fillRect(x + inset, y + 2, w - inset * 2, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(x + inset, y + h - 3, w - inset * 2, 1);
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rawLines = String(label || '').split('\n');
    if (rawLines.length <= 1) {
      ctx.font = `${cfg.bold === false ? '' : 'bold '}${fontSize}px sans-serif`;
      ctx.fillText(rawLines[0] || '', x + w * 0.5, y + h * 0.5 + 0.5, w - 8);
    } else {
      const subFont = Math.max(9, fontSize - 1);
      const lineStep = Math.min(16, Math.max(12, Math.floor((h - 8) / rawLines.length)));
      const firstY = y + h * 0.5 - ((rawLines.length - 1) * lineStep) * 0.5;
      for (let li = 0; li < rawLines.length; li += 1) {
        ctx.font = li === 0
          ? `${cfg.bold === false ? '' : 'bold '}${fontSize}px sans-serif`
          : `${subFont}px sans-serif`;
        ctx.fillStyle = li === 0 ? textColor : '#d6e6dc';
        ctx.fillText(rawLines[li], x + w * 0.5, firstY + li * lineStep, w - 10);
      }
    }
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
    return found ? found.label : '凡境';
  }

  function renderCampView() {
    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const menuRect = metrics.menuRect;
    const safeTop = metrics.safeTop;
    const safeBottom = metrics.safeBottom;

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
    let titleRightLimit = capsuleSafeRight - 12;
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
      titleRightLimit = muteBtnX - 8;
    }

    if (titleRightLimit >= 172) {
      const rhTop = SaveContract.ensureRecallHooksState(save);
      const mpBtnW = 62;
      const mpBtnX = titleRightLimit - mpBtnW;
      drawButton(
        'camp_add_my_miniapp_btn',
        mpBtnX,
        barY + 4,
        mpBtnW,
        barH - 8,
        rhTop.myMiniappClaimed ? '每日试炼' : '收藏有礼',
        {
          bg: rhTop.myMiniappClaimed ? 'rgba(24, 78, 74, 0.94)' : 'rgba(174, 88, 22, 0.96)',
          border: rhTop.myMiniappClaimed ? '#7ef5dd' : '#ffe28a',
          textColor: '#fff8e4',
          fontSize: 10,
          radius: 11,
          onTap: () => openModal('myMiniapp', { bypassMvpSeal: true })
        }
      );
      titleRightLimit = mpBtnX - 6;
    }

    if (!isMvpFeatureOn('SKIP_NEWBIE_GIFT_POPUP') && save.newbieGiftClaimed !== true && titleRightLimit >= 170) {
      const giftW = 54;
      const giftX = titleRightLimit - giftW;
      drawButton(
        'camp_newbie_gift_entry',
        giftX,
        barY + 4,
        giftW,
        barH - 8,
        '领礼包',
        {
          bg: 'rgba(196, 118, 24, 0.96)',
          border: '#fff2b2',
          textColor: '#241206',
          fontSize: 10,
          radius: 11,
          onTap: () => openModal('newbieGift')
        }
      );
    }

    const viewTop = safeTop;
    const effSafeBottom = Math.max(34, Number(safeBottom) || 0);
    const bottomFloorY = h - effSafeBottom;
    const viewH = Math.max(200, bottomFloorY - viewTop);
    const clipRect = { x: 0, y: viewTop, w, h: viewH };
    const isTall = viewH >= 640;

    ui.campScrollY = 0;
    ui.campMaxScroll = 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    ctx.clip();

    const padX = 12;
    const innerW = w - padX * 2;
    let curY = viewTop + 4;

    const heroCfg = getActiveHeroCfg();
    const effStats = SaveContract.computeEffectiveStats(save);
    const prog = CharacterProgression.ensureProgressionState(save);
    const stashSummary = SaveContract.getQiankunStashSummary(save);
    const realmTitle = getCampRealmTitle(save, prog);
    const hasUnspentDot = (Number(prog.unspentPoints) || 0) > 0;
    const equippedCount = SaveContract.EQUIPMENT_SLOTS.reduce(
      (acc, slotKey) => acc + (save.equipped && save.equipped[slotKey] ? 1 : 0),
      0
    );
    const bagCount = Array.isArray(save.bagEquipment) ? save.bagEquipment.length : 0;

    const statusH = isTall ? 38 : 34;
    const campfirePreview = SaveContract.computeCampfirePatrolPreview(save);
    const showManualAttrs = isMvpFeatureOn('ENABLE_MANUAL_ATTRS');
    const showMartialTree = isMvpFeatureOn('ENABLE_MARTIAL_TREE');
    const showQiankunStash = isMvpFeatureOn('ENABLE_QIANKUN_STASH');
    const showQuestScroll = isMvpFeatureOn('ENABLE_QUEST_SCROLL');
    const showTowerFeature = isMvpFeatureOn('ENABLE_TOWER');
    const hasMartialPts = showMartialTree && MartialArts.getAvailableMartialPoints(save) > 0;
    const anyRedDot = (showManualAttrs && hasUnspentDot) || hasMartialPts;
    fillRoundRect(
      ctx,
      padX,
      curY,
      innerW,
      statusH,
      10,
      'rgba(20, 25, 34, 0.94)',
      anyRedDot ? 'rgba(255, 204, 102, 0.78)' : 'rgba(218, 184, 118, 0.48)',
      1.2
    );

    const campfireW = isTall ? 88 : 80;
    const campfireH = statusH - 10;
    const campfireX = padX + innerW - campfireW - 6;
    const campfireY = curY + 5;
    const campfireLabel = campfirePreview.clockFrozen
      ? '篝火异常'
      : (campfirePreview.canClaim ? `篝火+${campfirePreview.goldPending}` : '篝火巡猎');
    drawButton(
      'camp_campfire_btn',
      campfireX,
      campfireY,
      campfireW,
      campfireH,
      campfireLabel,
      {
        bg: campfirePreview.clockFrozen
          ? 'rgba(84, 34, 34, 0.92)'
          : (campfirePreview.canClaim ? 'rgba(156, 74, 24, 0.96)' : 'rgba(32, 40, 52, 0.92)'),
        border: campfirePreview.canClaim ? '#ffd84d' : 'rgba(216, 182, 118, 0.5)',
        textColor: campfirePreview.canClaim ? '#fff4cc' : '#cbd4de',
        fontSize: 10,
        radius: 9,
        clipRect,
        onTap: () => {
          const res = SaveContract.claimCampfirePatrolRewards(save);
          if (res.ok) AudioManager.play('sky_beam');
          showToast(res.message);
        }
      }
    );

    ctx.save();
    const statusMidY = curY + statusH * 0.5;
    const badgeText = `[${prog.level}级 ${realmTitle}]`;
    const resText = ` · 猎金${save.gold} · 玄铁${save.essence || 0}`;
    const statusFontSize = isTall ? 11 : 10;
    ctx.font = `bold ${statusFontSize}px sans-serif`;
    const badgeW = ctx.measureText(badgeText).width;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd97d';
    ctx.fillText(badgeText, padX + 10, statusMidY);

    let dotExtra = 0;
    if (anyRedDot) {
      const dotX = padX + 10 + badgeW + 5;
      const dotY = statusMidY - 5;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#ff4d4f';
      ctx.fill();
      ctx.strokeStyle = '#fff2b2';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      dotExtra = 9;
    }

    ctx.font = `${statusFontSize}px sans-serif`;
    ctx.fillStyle = '#eadec8';
    const resX = padX + 10 + badgeW + dotExtra;
    const resMaxW = Math.max(48, (campfireX - 6) - resX);
    ctx.fillText(resText, resX, statusMidY, resMaxW);
    ctx.restore();

    const statusRect = { x: padX, y: curY, w: innerW, h: statusH };
    curY += statusH + (isTall ? 6 : 5);

    const campHp = SaveContract.getCampHealthSnapshot(save);
    const hpStripH = isTall ? 28 : 24;
    const hpStripRect = { x: padX, y: curY, w: innerW, h: hpStripH };
    const hpPulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.006);
    fillRoundRect(
      ctx,
      padX,
      curY,
      innerW,
      hpStripH,
      9,
      campHp.wounded ? 'rgba(42, 16, 18, 0.94)' : 'rgba(16, 26, 30, 0.92)',
      campHp.wounded
        ? `rgba(255, 102, 92, ${(0.62 + 0.34 * hpPulse).toFixed(2)})`
        : (campHp.soupBuffActive ? '#5ce0c4' : 'rgba(126, 212, 178, 0.45)'),
      campHp.wounded ? 1.4 : 1.0
    );
    const hpBarInnerX = padX + 8;
    const hpBarInnerY = curY + Math.round((hpStripH - 12) * 0.5);
    const hpActionW = campHp.wounded ? 116 : (campHp.soupBuffActive ? 116 : 74);
    const hpBarInnerW = Math.max(88, innerW - hpActionW - 22);
    fillRoundRect(ctx, hpBarInnerX, hpBarInnerY, hpBarInnerW, 12, 6, 'rgba(10, 12, 16, 0.94)', 'rgba(232, 134, 112, 0.48)', 0.9);
    const hpFillW = Math.max(6, (hpBarInnerW - 2) * clamp(campHp.ratio, 0, 1));
    fillRoundRect(
      ctx,
      hpBarInnerX + 1,
      hpBarInnerY + 1,
      hpFillW,
      10,
      5,
      campHp.wounded ? '#dc3a3a' : (campHp.soupBuffActive ? '#38b996' : '#c94136'),
      null,
      0
    );
    ctx.save();
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff6e8';
    const hpPctInt = Math.round(clamp(campHp.ratio, 0, 1) * 100);
    ctx.fillText(`气血 ${campHp.hp}/${campHp.maxHp} (${hpPctInt}%)`, hpBarInnerX + hpBarInnerW * 0.5, hpBarInnerY + 6.3, hpBarInnerW - 6);

    const hpTagX = padX + innerW - hpActionW - 6;
    const hpTagY = curY + 3;
    const hpTagH = hpStripH - 6;
    fillRoundRect(
      ctx,
      hpTagX,
      hpTagY,
      hpActionW,
      hpTagH,
      8,
      campHp.wounded
        ? 'rgba(138, 32, 30, 0.95)'
        : (campHp.soupBuffActive ? 'rgba(22, 92, 74, 0.94)' : 'rgba(24, 48, 42, 0.90)'),
      campHp.wounded ? '#ffd479' : '#7ef5dd',
      1.0
    );
    ctx.fillStyle = campHp.wounded ? '#ffe8a8' : '#d6fff0';
    ctx.font = 'bold 9px sans-serif';
    const hpTagLabel = campHp.wounded
      ? `重创调息中 · ${campHp.etaSec}秒`
      : (campHp.soupBuffActive ? '固本灵汤 +15%气血' : '气血充盈');
    ctx.fillText(hpTagLabel, hpTagX + hpActionW * 0.5, hpTagY + hpTagH * 0.5 + 0.4, hpActionW - 6);
    ctx.restore();
    registerHit('camp_hp_regen_bar', padX, curY, innerW, hpStripH, () => {
      openModal('herbarium');
    }, clipRect);
    curY += hpStripH + (isTall ? 6 : 5);

    const unlockedActs = getUnlockedCampActs(allData, save);
    ui.selectedActIdx = clamp(ui.selectedActIdx, 0, Math.max(0, unlockedActs.length - 1));
    const focusedAct = unlockedActs[ui.selectedActIdx] || unlockedActs[0];
    const focusMeta = getActFocusMeta(focusedAct, save);
    const towerUnlocked = showTowerFeature && SaveContract.isTowerUnlocked(save);
    const qView = showQuestScroll ? QuestEngine.getCurrentQuestView(save) : null;
    const hasMultiActs = unlockedActs.length > 1;

    let topZoneRect = null;
    let actCardRect = null;
    let towerDebug = null;

    function drawFocusedActHeroSection(cardH) {
      const secHeaderH = 22;
      ctx.save();
      ctx.fillStyle = '#f2d394';
      ctx.font = 'bold 13px serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('当前出猎幕次', padX + 2, curY + secHeaderH * 0.5);
      ctx.restore();

      if (showQuestScroll && qView) {
        const questBtnW = Math.min(Math.round(innerW * 0.56), 196);
        const questLabel = qView.allCleared
          ? '宿命长卷已圆满'
          : (qView.canClaim ? `卷轴·${qView.quest.title}(领赏)` : `卷轴·${qView.quest.title}(${qView.progressCount}/${qView.targetCount})`);
        drawButton(
          'camp_quest_scroll_btn',
          padX + innerW - questBtnW,
          curY,
          questBtnW,
          secHeaderH,
          questLabel,
          {
            bg: qView.canClaim ? 'rgba(138, 48, 24, 0.94)' : 'rgba(24, 32, 44, 0.9)',
            border: qView.canClaim ? '#ffd479' : 'rgba(216, 182, 118, 0.5)',
            textColor: qView.canClaim ? '#ffe89c' : '#e6d8be',
            fontSize: 10,
            radius: 11,
            clipRect,
            onTap: () => openModal('quest')
          }
        );
      } else if (focusMeta.unlockHint) {
        const hintW = Math.min(Math.round(innerW * 0.62), 218);
        fillRoundRect(ctx, padX + innerW - hintW, curY + 1, hintW, 20, 10, 'rgba(24, 36, 44, 0.9)', 'rgba(123, 220, 181, 0.45)', 1);
        ctx.save();
        ctx.fillStyle = '#a8f0d4';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(focusMeta.unlockHint, padX + innerW - hintW * 0.5, curY + 11, hintW - 10);
        ctx.restore();
      }
      curY += secHeaderH + 6;

      actCardRect = { x: padX, y: curY, w: innerW, h: cardH };
      fillRoundRect(ctx, padX, curY, innerW, cardH, 13, 'rgba(18, 24, 32, 0.95)', 'rgba(232, 194, 120, 0.72)', 1.5);
      const actBg = AssetManifest.resolveCanvasSprite(canvas, `bg_${focusedAct.id}`);
      ctx.save();
      drawRoundedRectPath(ctx, padX + 1, curY + 1, innerW - 2, cardH - 2, 12);
      ctx.clip();
      if (actBg) {
        ctx.drawImage(actBg, padX, curY, innerW, cardH);
      } else {
        const bgGrad = ctx.createLinearGradient(0, curY, 0, curY + cardH);
        bgGrad.addColorStop(0, (focusedAct.palette && focusedAct.palette.skyTop) || '#132428');
        bgGrad.addColorStop(1, (focusedAct.palette && focusedAct.palette.nearGround) || '#0d1719');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(padX, curY, innerW, cardH);
      }
      const cardVeil = ctx.createLinearGradient(0, curY, 0, curY + cardH);
      cardVeil.addColorStop(0, 'rgba(10, 15, 22, 0.58)');
      cardVeil.addColorStop(0.55, 'rgba(12, 17, 24, 0.70)');
      cardVeil.addColorStop(1, 'rgba(8, 12, 18, 0.90)');
      ctx.fillStyle = cardVeil;
      ctx.fillRect(padX, curY, innerW, cardH);
      ctx.restore();

      const chipY = curY + 10;
      const progPillW = Math.min(156, Math.round(innerW * 0.48));
      fillRoundRect(ctx, padX + 10, chipY, progPillW, 20, 10, 'rgba(18, 24, 32, 0.86)', 'rgba(232, 194, 120, 0.55)', 1);
      ctx.save();
      ctx.fillStyle = '#f6dca0';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(focusMeta.progressTag, padX + 10 + progPillW * 0.5, chipY + 10, progPillW - 10);
      ctx.restore();

      const canSwitchRealm = CharacterProgression.isDifficultyUnlocked(save, 'nightmare');
      let rightChipEdge = padX + innerW - 10;
      const lowArrows = (save.arrows || 0) < 30;
      const arrowChipW = lowArrows ? 82 : 70;
      drawButton(
        'camp_free_refill_arrows',
        rightChipEdge - arrowChipW,
        chipY,
        arrowChipW,
        20,
        lowArrows ? `补箭(${save.arrows})` : `羽箭 ${save.arrows}`,
        {
          bg: lowArrows ? 'rgba(32, 104, 78, 0.94)' : 'rgba(18, 24, 32, 0.84)',
          border: lowArrows ? '#ffd479' : 'rgba(160, 192, 180, 0.5)',
          textColor: lowArrows ? '#fff4d4' : '#cde4dc',
          fontSize: 10,
          radius: 10,
          clipRect,
          onTap: () => {
            const res = SaveContract.refillCampBaseArrows(save, 30);
            if (res.ok) AudioManager.play('hit_crit');
            showToast(res.message);
          }
        }
      );
      rightChipEdge -= (arrowChipW + 6);

      if (canSwitchRealm) {
        const diffChipW = 62;
        drawButton(
          'camp_cycle_diff_btn',
          rightChipEdge - diffChipW,
          chipY,
          diffChipW,
          20,
          `${getDifficultyLabel(save.difficulty)}`,
          {
            bg: 'rgba(128, 42, 26, 0.92)',
            border: '#ffd479',
            textColor: '#fff2cc',
            fontSize: 10,
            radius: 10,
            clipRect,
            onTap: () => {
              const order = CharacterProgression.V1_ACTIVE_REALMS.filter((k) => CharacterProgression.isDifficultyUnlocked(save, k));
              const nextKey = order[(order.indexOf(save.difficulty) + 1) % order.length] || 'normal';
              const sw = CharacterProgression.trySwitchDifficulty(save, nextKey);
              if (sw.ok) {
                SaveContract.persistSave(save);
                AudioManager.play('hit_meat');
              }
              showToast(sw.message);
            }
          }
        );
        rightChipEdge -= (diffChipW + 6);
      }
      if (save.progression && save.progression.kuiOxPortalOpen) {
        const kuiChipW = 68;
        drawButton(
          'camp_kui_ox_portal_btn',
          rightChipEdge - kuiChipW,
          chipY,
          kuiChipW,
          20,
          '赤门·夔牛谷',
          {
            bg: 'rgba(168, 28, 28, 0.96)',
            border: '#ff8a7a',
            textColor: '#fff2ee',
            fontSize: 10,
            radius: 10,
            clipRect,
            onTap: () => {
              startHuntAct('kui_ox_valley', { stageLevel: 30 });
            }
          }
        );
      }

      const arrowMargin = hasMultiActs ? 38 : 16;
      if (hasMultiActs) {
        const arrH = 44;
        const arrY = curY + Math.floor((cardH - arrH) * 0.5);
        drawButton('camp_act_prev', padX + 6, arrY, 26, arrH, '◀', {
          bg: 'rgba(18, 24, 34, 0.88)',
          border: '#e6be74',
          textColor: '#ffe599',
          fontSize: 13,
          radius: 8,
          clipRect,
          onTap: () => {
            ui.selectedActIdx = (ui.selectedActIdx - 1 + unlockedActs.length) % unlockedActs.length;
            AudioManager.play('hit_meat');
          }
        });
        drawButton('camp_act_next', padX + innerW - 32, arrY, 26, arrH, '▶', {
          bg: 'rgba(18, 24, 34, 0.88)',
          border: '#e6be74',
          textColor: '#ffe599',
          fontSize: 13,
          radius: 8,
          clipRect,
          onTap: () => {
            ui.selectedActIdx = (ui.selectedActIdx + 1) % unlockedActs.length;
            AudioManager.play('hit_meat');
          }
        });
      }

      const centerAvailW = innerW - arrowMargin * 2;
      const centerX = padX + innerW * 0.5;
      const ctaH = isTall ? 42 : 36;
      const ctaW = Math.min(184, centerAvailW - 12);
      const ctaY = curY + cardH - ctaH - (isTall ? 16 : 12);

      const midTopY = chipY + 24;
      const midSpan = Math.max(60, ctaY - midTopY - 4);
      const showPortraitAbove = midSpan >= 92;
      if (showPortraitAbove) {
        const pR = isTall ? 28 : 22;
        const blockH = pR * 2 + (isTall ? 52 : 42);
        const blockTop = midTopY + Math.max(2, Math.floor((midSpan - blockH) * 0.45));
        const pCy = blockTop + pR;
        drawPortraitCircle(ctx, canvas, focusMeta.bossKey, centerX, pCy, pR, '#f0c878');
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#fff0cc';
        ctx.font = `bold ${isTall ? 19 : 16}px serif`;
        ctx.fillText(focusMeta.displayName, centerX, pCy + pR + (isTall ? 10 : 6), centerAvailW);
        ctx.fillStyle = '#c8d6e4';
        ctx.font = '11px sans-serif';
        const subDisplay = (save.nextRoundBuff && save.nextRoundBuff.teaName)
          ? `${focusMeta.bossLabel} · 奉茶${save.nextRoundBuff.teaName}`
          : `${focusedAct.subtitle || '山海狩猎'} · ${focusMeta.bossLabel}`;
        ctx.fillText(subDisplay, centerX, pCy + pR + (isTall ? 35 : 27), centerAvailW);
        ctx.restore();
      } else {
        const pR = 20;
        const rowMidY = midTopY + midSpan * 0.5;
        const iconX = padX + arrowMargin + pR + 4;
        drawPortraitCircle(ctx, canvas, focusMeta.bossKey, iconX, rowMidY, pR, '#f0c878');
        const tx = iconX + pR + 10;
        const tMaxW = Math.max(80, (padX + innerW - arrowMargin - 4) - tx);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#fff0cc';
        ctx.font = 'bold 15px serif';
        ctx.fillText(focusMeta.displayName, tx, rowMidY - 17, tMaxW);
        ctx.fillStyle = '#c8d6e4';
        ctx.font = '10px sans-serif';
        ctx.fillText(focusMeta.bossLabel, tx, rowMidY + 4, tMaxW);
        ctx.restore();
      }

      _cBXY[0] = padX + 46; _cBXY[2] = padX + innerW - 46; _cBXY[1] = _cBXY[3] = ctaY + ctaH * 0.56;
      ShanhaiVfx.getShared().renderBrazierFlame(ctx, _cBXY, Date.now() * 0.001, isTall ? 1 : 0.84, 0);

      drawButton(
        `start_act_${focusedAct.id}`,
        centerX - ctaW * 0.5,
        ctaY,
        ctaW,
        ctaH,
        '出猎',
        {
          bg: 'rgba(176, 44, 28, 0.97)',
          border: '#ffd875',
          textColor: '#fff8e2',
          fontSize: 16,
          radius: 11,
          clipRect,
          onTap: () => {
            startHuntAct(focusedAct.id, { stageLevel: focusMeta.stageLevel });
          }
        }
      );

      curY += cardH + (towerUnlocked ? 6 : (isTall ? 14 : 10));
    }

    if (!showQiankunStash) {
      const heroActH = isTall ? 276 : 198;
      drawFocusedActHeroSection(heroActH);

      const bagCardH = isTall ? 96 : 78;
      const hasNewBagLoot = bagCount > 0;
      if (hasNewBagLoot) {
        drawLegendaryGlowCard(ctx, padX, curY, innerW, bagCardH, 12, 'rgba(26, 30, 38, 0.96)');
      } else {
        fillRoundRect(ctx, padX, curY, innerW, bagCardH, 12, 'rgba(22, 28, 38, 0.94)', 'rgba(228, 192, 124, 0.58)', 1.2);
      }
      const bagIconR = isTall ? 24 : 20;
      drawPortraitCircle(ctx, canvas, 'lu_qingzhou', padX + 34, curY + bagCardH * 0.5, bagIconR, '#ffd166');
      const bTextX = padX + 34 + bagIconR + 12;
      const bagActionW = 78;
      const bTextMaxW = Math.max(80, (padX + innerW - bagActionW - 18) - bTextX);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#fae8c5';
      ctx.font = `bold ${isTall ? 16 : 14}px serif`;
      ctx.fillText('披挂行囊', bTextX, curY + (isTall ? 18 : 14), bTextMaxW);
      ctx.fillStyle = '#c4d2e0';
      ctx.font = '11px sans-serif';
      ctx.fillText(`十槽 ${equippedCount}/${SaveContract.EQUIPMENT_SLOTS.length} · 行囊 ${bagCount} 件`, bTextX, curY + (isTall ? 44 : 36), bTextMaxW);
      ctx.fillStyle = '#8fd4ba';
      ctx.font = '11px sans-serif';
      ctx.fillText(`伤害 ${effStats.atk} · 气血 ${effStats.maxHp} · 寻宝 ${effStats.mf}%`, bTextX, curY + (isTall ? 66 : 55), bTextMaxW);
      ctx.restore();

      const badgeBtnH = 30;
      const badgeBtnY = curY + Math.floor((bagCardH - badgeBtnH) * 0.5);
      fillRoundRect(
        ctx,
        padX + innerW - bagActionW - 10,
        badgeBtnY,
        bagActionW,
        badgeBtnH,
        9,
        hasNewBagLoot ? 'rgba(164, 72, 24, 0.95)' : 'rgba(34, 46, 58, 0.92)',
        hasNewBagLoot ? '#ffd875' : 'rgba(216, 184, 122, 0.55)',
        1.2
      );
      ctx.save();
      ctx.fillStyle = hasNewBagLoot ? '#fff4d4' : '#e6dcc8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hasNewBagLoot ? '披挂换装' : '查看器械', padX + innerW - bagActionW * 0.5 - 10, badgeBtnY + badgeBtnH * 0.5);
      ctx.restore();

      registerHit('building_bag', padX, curY, innerW, bagCardH, () => {
        openModal('bag');
      }, clipRect);
      topZoneRect = { x: padX, y: curY, w: innerW, h: bagCardH };
      curY += bagCardH + (isTall ? 14 : 10);
    } else {
      const topZoneH = isTall ? 174 : 132;
      const topGap = 8;
      const stashW = Math.round((innerW - topGap) * 0.58);
      const rightColW = innerW - topGap - stashW;
      const rightColX = padX + stashW + topGap;

      drawLegendaryGlowCard(ctx, padX, curY, stashW, topZoneH, 12, 'rgba(30, 22, 14, 0.96)');
      ctx.save();
      ctx.strokeStyle = 'rgba(246, 206, 120, 0.55)';
      ctx.lineWidth = 1.2;
      const co = 7;
      const cl = 10;
      ctx.beginPath();
      ctx.moveTo(padX + co, curY + co + cl); ctx.lineTo(padX + co, curY + co); ctx.lineTo(padX + co + cl, curY + co);
      ctx.moveTo(padX + stashW - co - cl, curY + co); ctx.lineTo(padX + stashW - co, curY + co); ctx.lineTo(padX + stashW - co, curY + co + cl);
      ctx.moveTo(padX + co, curY + topZoneH - co - cl); ctx.lineTo(padX + co, curY + topZoneH - co); ctx.lineTo(padX + co + cl, curY + topZoneH - co);
      ctx.moveTo(padX + stashW - co - cl, curY + topZoneH - co); ctx.lineTo(padX + stashW - co, curY + topZoneH - co); ctx.lineTo(padX + stashW - co, curY + topZoneH - co - cl);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#d4b47c';
      ctx.font = '10px serif';
      ctx.fillText('传世宝匣', padX + 12, curY + 10);

      fillRoundRect(ctx, padX + stashW - 50, curY + 8, 40, 17, 8, 'rgba(138, 62, 24, 0.88)', '#f5c76e', 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff0c4';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText('二百四十格', padX + stashW - 30, curY + 16.5);

      const chestCy = curY + (isTall ? 64 : 49);
      drawCanvasChestIcon(ctx, padX + stashW * 0.5, chestCy, isTall ? 52 : 40);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffe59c';
      ctx.font = `bold ${isTall ? 18 : 16}px serif`;
      ctx.fillText('乾坤大箱', padX + stashW * 0.5, curY + (isTall ? 94 : 74));

      const pillW = Math.min(stashW - 24, 134);
      const pillH = isTall ? 24 : 22;
      const pillX = padX + (stashW - pillW) * 0.5;
      const pillY = curY + (isTall ? 124 : 98);
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 11, 'rgba(16, 20, 28, 0.92)', '#e6be74', 1.1);
      ctx.fillStyle = '#fff3d4';
      ctx.font = `bold ${isTall ? 12 : 11}px sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(`藏品 ${stashSummary.used} / ${stashSummary.capacity}`, padX + stashW * 0.5, pillY + pillH * 0.5);

      ctx.fillStyle = '#c5b89e';
      ctx.font = '10px sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(
        `神兵 ${stashSummary.equipmentCount} · 灵材 ${stashSummary.materialsCount} · 秘宝 ${stashSummary.treasuresCount}`,
        padX + stashW * 0.5,
        pillY + pillH + (isTall ? 10 : 6),
        stashW - 18
      );
      ctx.restore();

      registerHit('camp_stash_card', padX, curY, stashW, topZoneH, () => {
        openModal('qiankunStash');
      }, clipRect);

      const subGap = 6;
      const subCardH = Math.floor((topZoneH - subGap) * 0.5);
      const subCard2H = topZoneH - subGap - subCardH;
      const subIconR = isTall ? 20 : 17;

      fillRoundRect(ctx, rightColX, curY, rightColW, subCardH, 11, 'rgba(22, 28, 38, 0.94)', 'rgba(228, 192, 124, 0.55)', 1.2);
      drawPortraitCircle(ctx, canvas, 'lu_qingzhou', rightColX + 24, curY + subCardH * 0.5, subIconR, '#ffd166');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const subTextX = rightColX + 24 + subIconR + 6;
      const subTextMaxW = Math.max(40, (rightColX + rightColW - 8) - subTextX);
      ctx.fillStyle = '#fae8c5';
      ctx.font = `bold ${isTall ? 14 : 13}px serif`;
      ctx.fillText('披挂行囊', subTextX, curY + (isTall ? 16 : 12), subTextMaxW);
      ctx.fillStyle = '#b9c6d4';
      ctx.font = '10px sans-serif';
      ctx.fillText(`十槽 ${equippedCount}/${SaveContract.EQUIPMENT_SLOTS.length} · 囊 ${bagCount}`, subTextX, curY + (isTall ? 39 : 32), subTextMaxW);
      if (isTall) {
        ctx.fillStyle = '#8fd4ba';
        ctx.fillText(`伤害 ${effStats.atk} · 寻宝 ${effStats.mf}%`, subTextX, curY + 58, subTextMaxW);
      } else {
        ctx.fillStyle = '#8fd4ba';
        ctx.fillText(`伤害 ${effStats.atk}`, subTextX, curY + 48, subTextMaxW);
      }
      ctx.restore();
      registerHit('building_bag', rightColX, curY, rightColW, subCardH, () => {
        openModal('bag');
      }, clipRect);

      const sub2Y = curY + subCardH + subGap;
      fillRoundRect(
        ctx,
        rightColX,
        sub2Y,
        rightColW,
        subCard2H,
        11,
        hasUnspentDot ? 'rgba(46, 24, 24, 0.95)' : 'rgba(22, 28, 38, 0.94)',
        hasUnspentDot ? '#ffd479' : 'rgba(138, 180, 248, 0.52)',
        hasUnspentDot ? 1.4 : 1.2
      );
      drawPortraitCircle(ctx, canvas, heroCfg.id, rightColX + 24, sub2Y + subCard2H * 0.5, subIconR, '#8ab4f8');
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#fae8c5';
      ctx.font = `bold ${isTall ? 14 : 13}px serif`;
      ctx.fillText('修行加点', subTextX, sub2Y + (isTall ? 16 : 12), subTextMaxW);
      ctx.fillStyle = '#b9c6d4';
      ctx.font = '10px sans-serif';
      ctx.fillText('四维潜能 · 心法', subTextX, sub2Y + (isTall ? 39 : 32), subTextMaxW);
      ctx.fillStyle = hasUnspentDot ? '#ffb399' : '#9cc8e8';
      ctx.fillText(
        hasUnspentDot ? `可分配 +${prog.unspentPoints} 点` : `气血 ${effStats.maxHp}`,
        subTextX,
        sub2Y + (isTall ? 58 : 48),
        subTextMaxW
      );
      if (hasUnspentDot) {
        ctx.beginPath();
        ctx.arc(rightColX + rightColW - 11, sub2Y + 11, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#ff4d4f';
        ctx.fill();
        ctx.strokeStyle = '#fff2b2';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
      registerHit('camp_potential_btn', rightColX, sub2Y, rightColW, subCard2H, () => {
        openModal('potential');
      }, clipRect);

      topZoneRect = { x: padX, y: curY, w: innerW, h: topZoneH };
      curY += topZoneH + (isTall ? 8 : 6);

      const actCardH = towerUnlocked ? (isTall ? 186 : 134) : (isTall ? 246 : 182);
      drawFocusedActHeroSection(actCardH);
    }

    if (towerUnlocked) {
      const towerRemain = SaveContract.getTowerRemainingRuns(save);
      const towerFrozen = Boolean(save.tower && save.tower.clockFrozen);
      const towerCardH = isTall ? 56 : 50;
      drawLegendaryGlowCard(ctx, padX, curY, innerW, towerCardH, 10, 'rgba(30, 18, 26, 0.96)');
      drawPortraitCircle(ctx, canvas, 'boss_taotie', padX + 26, curY + towerCardH * 0.5, 17, '#ffd166');

      const towerJieDu = TowerController.computeTowerJieDu(save.tower && save.tower.selectedJieDuContracts);
      const btnH = 28;
      const btnY = curY + Math.floor((towerCardH - btnH) * 0.5);
      const climbW = 46;
      const contractW = 42;
      const rankW = 42;
      const climbX = padX + innerW - climbW - 8;
      const contractX = climbX - contractW - 5;
      const rankX = contractX - rankW - 5;
      const textLeft = padX + 50;
      const textRight = rankX - 6;
      const textMaxW = Math.max(68, textRight - textLeft);

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd875';
      ctx.font = 'bold 12px serif';
      const towerTitleTxt = '通天塔·五十层';
      ctx.fillText(towerTitleTxt, textLeft, curY + (isTall ? 10 : 8), textMaxW);
      const titleMeasuredW = Math.min(textMaxW, ctx.measureText(towerTitleTxt).width);

      ctx.fillStyle = towerFrozen ? '#ff7b6b' : '#d6c8e8';
      ctx.font = '10px sans-serif';
      const towerSubTxt = towerFrozen
        ? '试炼已暂封'
        : `余 ${towerRemain}/3 次 · 最高 ${save.tower.highestFloorCleared || 0} 层`;
      ctx.fillText(towerSubTxt, textLeft, curY + (isTall ? 31 : 28), textMaxW);
      const subMeasuredW = Math.min(textMaxW, ctx.measureText(towerSubTxt).width);
      ctx.restore();

      drawButton(
        'tower_rank_btn',
        rankX,
        btnY,
        rankW,
        btnH,
        '双榜',
        {
          bg: 'rgba(96, 38, 24, 0.94)',
          border: '#ffd479',
          fontSize: 11,
          radius: 7,
          clipRect,
          onTap: () => openModal('towerRank')
        }
      );
      drawButton(
        'tower_contract_btn',
        contractX,
        btnY,
        contractW,
        btnH,
        towerJieDu > 0 ? `${towerJieDu}劫` : '信标',
        {
          bg: 'rgba(64, 34, 88, 0.94)',
          border: '#c084fc',
          fontSize: 11,
          radius: 7,
          clipRect,
          onTap: () => openModal('towerContract')
        }
      );
      drawButton(
        'start_tower_btn',
        climbX,
        btnY,
        climbW,
        btnH,
        '登塔',
        {
          disabled: towerFrozen || towerRemain <= 0,
          bg: 'rgba(138, 42, 92, 0.96)',
          border: '#ffd166',
          fontSize: 11,
          radius: 7,
          clipRect,
          onTap: () => {
            const wps = TowerController.getUnlockedWaypoints(save);
            startTowerHunt({ startFloor: wps[wps.length - 1] || 1 });
          }
        }
      );

      towerDebug = {
        rect: { x: padX, y: curY, w: innerW, h: towerCardH },
        textLeft,
        textMaxRight: textLeft + Math.max(titleMeasuredW, subMeasuredW),
        contractBtnLeft: rankX,
        climbBtnLeft: climbX,
        noOverlap: (textLeft + Math.max(titleMeasuredW, subMeasuredW)) <= rankX - 4
      };
      curY += towerCardH + (isTall ? 12 : 8);
    }

    const unlockedBuildings = getUnlockedCampBuildings(save);
    const showExtras = canShowCampExtras(save);
    const dockHeaderH = 22;

    ctx.save();
    ctx.fillStyle = '#f2d394';
    ctx.font = 'bold 13px serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('青松坊市坞', padX + 2, curY + dockHeaderH * 0.5);
    ctx.restore();

    if (showExtras) {
      const lotsView = CampProfessions.getDailyThreeLotsView(save);
      let exRight = padX + innerW;
      if (isMvpFeatureOn('ENABLE_WILLOW')) {
        const willowW = 48;
        drawButton('camp_willow_btn', exRight - willowW, curY + 1, willowW, 20, '射柳戏', {
          bg: 'rgba(38, 86, 62, 0.94)',
          border: '#81c995',
          fontSize: 10,
          radius: 10,
          clipRect,
          onTap: () => openModal('willow')
        });
        exRight -= (willowW + 5);
      }

      if (isMvpFeatureOn('ENABLE_DAILY_LOTS')) {
        const lotsW = 60;
        drawButton('camp_daily_lots_btn', exRight - lotsW, curY + 1, lotsW, 20, `三签(${lotsView.doneCount}/3)`, {
          bg: lotsView.canClaim ? 'rgba(164, 96, 22, 0.96)' : 'rgba(34, 52, 66, 0.92)',
          border: lotsView.canClaim ? '#ffe28a' : '#7cc4fa',
          fontSize: 10,
          radius: 10,
          clipRect,
          onTap: () => openModal('dailyLots')
        });
        exRight -= (lotsW + 5);
      }

      if (isMvpFeatureOn('ENABLE_BESTIARY') && ((Number(prog.level) || 1) >= 8 || hasDefeatedBoss(save, 'iron_bear_king'))) {
        const bestW = 42;
        drawButton('building_bestiary', exRight - bestW, curY + 1, bestW, 20, '兽谱', {
          bg: 'rgba(58, 38, 76, 0.92)',
          border: '#d6a2e8',
          fontSize: 10,
          radius: 10,
          clipRect,
          onTap: () => openModal('bestiary')
        });
      }
    }
    curY += dockHeaderH + 6;

    const availDockH = Math.max(58, bottomFloorY - curY - 6);
    const dockRowH = Math.min(availDockH, isTall ? 84 : 68);
    const buildingRects = [];

    if (unlockedBuildings.length <= 2) {
      const gapB = 8;
      const cardW = (innerW - gapB) * 0.5;
      for (let i = 0; i < unlockedBuildings.length; i += 1) {
        const b = unlockedBuildings[i];
        const bx = padX + i * (cardW + gapB);
        const by = curY;
        const isHerbHighlight = b.id === 'herbarium' && campHp.wounded;
        fillRoundRect(
          ctx,
          bx,
          by,
          cardW,
          dockRowH,
          11,
          isHerbHighlight ? 'rgba(18, 54, 46, 0.96)' : 'rgba(22, 28, 38, 0.94)',
          isHerbHighlight ? '#7ef5dd' : 'rgba(224, 188, 120, 0.48)',
          isHerbHighlight ? 1.8 : 1.2
        );
        const pR = isTall ? 21 : 18;
        drawPortraitCircle(ctx, canvas, isHerbHighlight ? 'shen_qingming' : b.artKey, bx + 26, by + dockRowH * 0.5, pR, isHerbHighlight ? '#7ef5dd' : b.accent);
        const btx = bx + 26 + pR + 8;
        const btMaxW = Math.max(40, (bx + cardW - 8) - btx);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = isHerbHighlight ? '#b8ffea' : '#f8e6c2';
        ctx.font = `bold ${isTall ? 13 : 12}px sans-serif`;
        ctx.fillText(b.title, btx, by + (isTall ? 22 : 16), btMaxW);
        ctx.fillStyle = isHerbHighlight ? '#ffe49e' : '#a8b6c4';
        ctx.font = '10px sans-serif';
        ctx.fillText(isHerbHighlight ? '司巫施针 · 瞬回气血' : b.sub, btx, by + (isTall ? 44 : 36), btMaxW);
        if (isHerbHighlight) {
          fillRoundRect(ctx, bx + cardW - 50, by + 4, 46, 16, 8, 'rgba(20, 124, 92, 0.96)', '#ffd86b', 1.1);
          ctx.fillStyle = '#fff8dc';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('可调息', bx + cardW - 27, by + 12.2);
        }
        ctx.restore();
        registerHit(`building_${b.id}`, bx, by, cardW, dockRowH, () => {
          openModal(b.id);
        }, clipRect);
        buildingRects.push({ id: b.id, x: bx, y: by, w: cardW, h: dockRowH });
      }
    } else {
      const n = unlockedBuildings.length;
      const gapB = 5;
      const cellW = (innerW - gapB * (n - 1)) / n;
      const badgeR = Math.min(isTall ? 20 : 17, Math.floor(cellW * 0.36));
      for (let i = 0; i < n; i += 1) {
        const b = unlockedBuildings[i];
        const bx = padX + i * (cellW + gapB);
        const by = curY;
        const isTav = b.id === 'tavern';
        const isHerbHighlight = b.id === 'herbarium' && campHp.wounded;
        fillRoundRect(
          ctx,
          bx,
          by,
          cellW,
          dockRowH,
          10,
          isHerbHighlight ? 'rgba(18, 56, 48, 0.96)' : (isTav ? 'rgba(42,26,18,0.94)' : 'rgba(22,28,38,0.92)'),
          isHerbHighlight ? '#7ef5dd' : (isTav ? '#ffd479' : 'rgba(224,188,120,0.42)'),
          isHerbHighlight ? 1.8 : (isTav ? 1.3 : 1)
        );
        drawPortraitCircle(ctx, canvas, isHerbHighlight ? 'shen_qingming' : b.artKey, bx + cellW * 0.5, by + badgeR + (isTall ? 11 : 8), badgeR, isHerbHighlight ? '#7ef5dd' : b.accent);
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = isHerbHighlight ? '#b8ffea' : (isTav ? '#ffe49e' : '#f8e6c2'); ctx.font = 'bold 10px sans-serif';
        ctx.fillText(b.shortTitle || b.title, bx + cellW * 0.5, by + badgeR * 2 + (isTall ? 16 : 12), cellW - 4); ctx.restore();
        if (isHerbHighlight) {
          fillRoundRect(ctx, bx + cellW - 47, by + 3, 44, 15, 7, 'rgba(20, 128, 94, 0.97)', '#ffd86b', 1.1);
          ctx.save(); ctx.fillStyle = '#fff8dc'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('可调息', bx + cellW - 25, by + 10.6); ctx.restore();
        } else if (isTav) {
          const tt = SaveContract.ensureTavernState(save).tickets;
          fillRoundRect(ctx, bx + cellW - 51, by + 3, 48, 15, 7, 'rgba(154,48,22,0.96)', '#ffe082', 1);
          ctx.save(); ctx.fillStyle = '#fff5d6'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(`竹牌×${tt}`, bx + cellW - 27, by + 10.5); ctx.restore();
        }
        registerHit(`building_${b.id}`, bx, by, cellW, dockRowH, () => {
          openModal(b.id);
        }, clipRect);
        buildingRects.push({ id: b.id, x: bx, y: by, w: cellW, h: dockRowH });
      }
    }

    const contentBottomY = curY + dockRowH;
    ui.campLayoutDebug = {
      viewTop,
      bottomFloorY,
      effectiveSafeBottom: effSafeBottom,
      contentBottomY,
      fitsSingleScreen: contentBottomY <= bottomFloorY,
      campMaxScroll: ui.campMaxScroll,
      unlockedActIds: unlockedActs.map((a) => a.id),
      focusedActId: focusedAct ? focusedAct.id : '',
      hasActSwitchArrows: hasMultiActs,
      towerVisible: towerUnlocked,
      towerDebug,
      unlockedBuildingIds: unlockedBuildings.map((b) => b.id),
      statusRect,
      hpStripRect,
      campHealth: campHp,
      topZoneRect,
      actCardRect,
      buildingRects
    };

    ctx.restore();

    // 营地底部安全区正中央：十刻度纯白经验条（轻触显示纯中文数值气泡）
    const campExpReq = CharacterProgression.getExpRequiredForLevel(prog.level);
    const campXpRect = HuntingRenderer.renderTenTickWhiteXpBar(ctx, w, h, effSafeBottom, {
      level: prog.level,
      exp: prog.level >= CharacterProgression.MAX_LEVEL ? campExpReq : prog.exp,
      expRequired: campExpReq,
      bubbleTimer: ui.xpBubbleTimer || 0,
      inCombat: false
    });
    if (campXpRect) {
      registerHit('camp_xp_bar_tap', campXpRect.x, campXpRect.y, campXpRect.w, campXpRect.h, () => {
        AudioManager.play('ui_click');
        ui.xpBubbleTimer = (ui.xpBubbleTimer || 0) > 0.2 ? 0 : 3.2;
      });
    }
  }

  let campModalRenderersInstance = null;
  function openSuGuideForTarget(bossId, defeatReason) {
    const pkg = getLootPkg();
    const guideMod = pkg && pkg.ShanhaiGuideSystem;
    if (guideMod && typeof guideMod.findEntryForBossOrReason === 'function') {
      const hit = guideMod.findEntryForBossOrReason(bossId, defeatReason);
      if (hit) {
        ui.suGuideCategory = hit.category || 'boss';
        ui.suGuideSelectedId = hit.id;
      }
    } else {
      ui.suGuideCategory = 'boss';
    }
    ui.settlement = null;
    ui.pendingFollowup = null;
    ui.viewMode = 'camp';
    openModal('suGuide');
  }

  function startDailyAffixChallenge() {
    const ch = SaveContract.getDailyFixedAffixChallenge(save);
    if ((save.arrows || 0) < 30) {
      SaveContract.refillCampBaseArrows(save, 30);
    }
    const res = startHuntAct(ch.actId || 'forest_mist', {
      stageLevel: ch.stageLevel || 3,
      directBoss: true,
      isDailyAffixChallenge: true,
      dailyAffixId: ch.id
    });
    if (res && res.ok) {
      showToast(`已出征今日词缀挑战：【${ch.name}】！`);
    }
    return res;
  }

  function getCampModalRenderers() {
    if (campModalRenderersInstance) return campModalRenderersInstance;
    const pkg = getLootPkg();
    const mod = pkg && pkg.CampModalRenderers;
    if (!mod || typeof mod.createCampModalRenderers !== 'function') return null;
    campModalRenderersInstance = mod.createCampModalRenderers({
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
      startTowerHunt: (opts) => startTowerHunt(opts),
      startDailyAffixChallenge,
      openSuGuideForTarget,
      getCtx: () => ctx,
      getMetrics: () => metrics,
      getSave: () => save
    });
    return campModalRenderersInstance;
  }

  function renderSubpackageModalFallback(labelText, canClose) {
    const w0 = metrics.windowWidth;
    const h0 = metrics.windowHeight;
    AssetLoader.loadSingleSubpackage('pkg_loot', canvas, () => { renderFrame(); });
    ctx.fillStyle = 'rgba(12, 15, 20, 0.94)';
    ctx.fillRect(0, 0, w0, h0);
    registerHit('subpkg_modal_loading_guard', 0, 0, w0, h0, () => {});
    fillRoundRect(ctx, 24, Math.round(h0 * 0.38), w0 - 48, 124, 12, 'rgba(22, 26, 34, 0.96)', '#d4af68', 1.4);
    ctx.save();
    ctx.fillStyle = '#fae2a6';
    ctx.font = 'bold 15px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText || '正在展开山海画卷……', w0 * 0.5, Math.round(h0 * 0.44));
    ctx.restore();
    if (canClose) {
      drawButton('defeat_return_camp_btn', Math.round(w0 * 0.5 - 68), Math.round(h0 * 0.49), 136, 36, '魂归青松营地', {
        bg: 'rgba(146, 42, 30, 0.95)',
        border: '#ffd875',
        fontSize: 12,
        radius: 8,
        onTap: () => closeModal()
      });
    }
  }

  function renderActiveModal() {
    if (!ui.modalType) return;

    if (ui.modalType === 'cutscene25d') {
      const pkg = getLootPkg();
      if (pkg && pkg.CutscenePlayer25D && ui.cutsceneSession && ui.cutsceneSession.active) {
        pkg.CutscenePlayer25D.renderCutscene25D(ctx, canvas, metrics, ui.cutsceneSession, {
          registerHit,
          onFinish: () => {
            ui.cutsceneSession = null;
            closeModal();
          }
        });
      } else {
        ui.cutsceneSession = null;
        closeModal();
      }
      return;
    }

    if (ui.modalType === 'defeatSettlement') {
      const cmr = getCampModalRenderers();
      if (cmr) cmr.renderDefeatSettlement();
      else renderSubpackageModalFallback('正在整理战局复盘……', true);
      return;
    }

    if (ui.modalType === 'bag' || ui.modalType === 'potential' || ui.modalType === 'qiankunStash') {
      const cmr = getCampModalRenderers();
      if (cmr && typeof cmr.renderShanhaiSlateModal === 'function') {
        cmr.renderShanhaiSlateModal(ui.modalType);
      } else {
        renderSubpackageModalFallback('正在展开青铜石板……', true);
      }
      return;
    }

    if (ui.modalType === 'tavern') {
      const T = AssetLoader.getSubpackageExport('pkg_tavern');
      if (T) {
        if (!ui.tavernSession) ui.tavernSession = T.createTavernSession(save);
        T.renderTavernOverlay(ctx, canvas, metrics, save, ui.tavernSession, { drawButton, registerHit, onClose: closeModal, showToast });
      } else { ctx.fillStyle = 'rgba(14,10,8,0.94)'; ctx.fillRect(0, 0, metrics.windowWidth, metrics.windowHeight); ctx.save(); ctx.fillStyle = '#fae2a6'; ctx.font = 'bold 14px serif'; ctx.textAlign = 'center'; ctx.fillText('正在载入村口酒肆……', metrics.windowWidth * 0.5, metrics.windowHeight * 0.48); ctx.restore(); }
      return;
    }

    if (ui.modalType === 'settlement' || ui.modalType === 'lootLocker') {
      const isSettle = ui.modalType === 'settlement';
      const lockerMod = getLootLockerModule();
      const finishOverlay = () => {
        ui.lootLockerSession = null;
        ui.lootLockerLoadState = null;
        if (isSettle) {
          closeSettlementAndRunFollowup();
        } else {
          closeModal();
        }
      };
      if (!lockerMod) {
        const w0 = metrics.windowWidth;
        const h0 = metrics.windowHeight;
        const ls = ui.lootLockerLoadState;
        const isErr = Boolean(ls && ls.status === 'error');
        ctx.fillStyle = 'rgba(12, 10, 8, 0.94)';
        ctx.fillRect(0, 0, w0, h0);
        registerHit('loot_locker_loading_guard', 0, 0, w0, h0, () => {});
        ctx.save();
        ctx.fillStyle = '#fae2a6';
        ctx.font = 'bold 15px serif';
        ctx.textAlign = 'center';
        ctx.fillText(isErr ? '秘匣画卷加载受阻，战利品已安全入账' : '正在展开商周秘匣……', w0 * 0.5, h0 * 0.44);
        ctx.restore();
        if (isErr && ls) {
          drawButton('loot_locker_retry_btn', Math.round(w0 * 0.5 - 116), Math.round(h0 * 0.52), 108, 38, '重试加载', {
            bg: 'rgba(132, 76, 20, 0.95)', border: '#ffd87a', fontSize: 12, radius: 8,
            onTap: () => openLootLockerOverlay(ls.settlementData, ls.lockerOpts)
          });
          drawButton('loot_locker_safe_exit_btn', Math.round(w0 * 0.5 + 8), Math.round(h0 * 0.52), 116, 38, '返回营地', {
            bg: 'rgba(66, 30, 24, 0.95)', border: '#d8a654', fontSize: 12, radius: 8,
            onTap: finishOverlay
          });
        } else {
          drawButton('loot_locker_safe_exit_btn', Math.round(w0 * 0.5 - 64), Math.round(h0 * 0.52), 128, 36, '先回营地', {
            bg: 'rgba(66, 30, 24, 0.92)', border: '#d8a654', fontSize: 12, radius: 8,
            onTap: finishOverlay
          });
        }
        return;
      }
      if (!ui.lootLockerSession) {
        const pendingLs = ui.lootLockerLoadState;
        ui.lootLockerLoadState = null;
        ui.lootLockerSession = lockerMod.createLockerSession(
          (pendingLs && pendingLs.settlementData) || ui.settlement || {},
          (pendingLs && pendingLs.lockerOpts) || {}
        );
        lockerMod.preloadLootSprites(canvas);
        lockerMod.playChestOpenOnce(ui.lootLockerSession);
      }
      const menuTop = metrics.menuRect ? metrics.menuRect.top : (metrics.safeTop + 4);
      const menuHeight = metrics.menuRect ? metrics.menuRect.height : 32;
      const bagTargetY = Math.max(24, Math.round(menuTop + menuHeight * 0.5));
      const showAddMiniappGuide = Boolean(
        isSettle
        && ui.settlement
        && Number(ui.settlement.stageLevel) === 3
        && !SaveContract.ensureRecallHooksState(save).myMiniappClaimed
      );
      lockerMod.renderLootLockerCeremony(ctx, canvas, metrics, save, ui.lootLockerSession, {
        drawButton,
        registerHit,
        claimBtnId: isSettle ? 'settle_back_camp_btn' : 'loot_locker_claim_btn',
        showAddMiniappGuide,
        onOpenAddMiniapp: () => {
          const curSess = ui.lootLockerSession;
          if (curSess && !curSess.claimed && !curSess.cancelled) {
            lockerMod.claimLockerRewards(save, curSess, { directGrantFull: !isSettle, bagTargetX: 48, bagTargetY });
          }
          finishOverlay();
          openModal('myMiniapp', { bypassMvpSeal: true });
        },
        onSingleClaim: () => {
          const curSess = ui.lootLockerSession;
          if (!curSess || curSess.claimed || curSess.cancelled) return;
          const res = lockerMod.claimLockerRewards(save, curSess, {
            directGrantFull: !isSettle,
            bagTargetX: 48,
            bagTargetY
          });
          if (!res || !res.ok) return;
          transferLockerOrbsToFlight(curSess);
          showToast('整柜战利品已尽数收入行囊！');
          finishOverlay();
        }
      });
      return;
    }

    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const safeTop = metrics.safeTop;
    const safeBottom = metrics.safeBottom;

    ctx.fillStyle = 'rgba(5, 8, 12, 0.78)';
    ctx.fillRect(0, 0, w, h);
    registerHit('modal_backdrop_guard', 0, safeTop, w, Math.max(100, h - safeTop), () => {});

    const mx = 10;
    const my = safeTop;
    const mw = w - 20;
    const effModalBottom = Math.max(34, Number(safeBottom) || 0);
    const mh = Math.max(260, h - safeTop - effModalBottom - 10);

    fillRoundRect(ctx, mx, my, mw, mh, 14, 'rgba(20, 24, 31, 0.97)', '#d4af68', 1.5);

    const titles = {
      newbieGift: '初入山海 · 新手大礼包',
      qiankunStash: '乾坤大箱 · 传世储物宝匣',
      potential: '修行加点 · 四维潜能与心法',
      quest: '苍梧遗卷 · 五幕主线任务',
      willow: '百步穿杨 · 每日射柳戏',
      dailyLots: '今日山海三签 · 守山日俸',
      towerContract: '不周劫数契约 · 五层传送碑',
      towerRank: '不周通天榜 · 好友与世界百强',
      roster: '青松名士录 · 五美五杰',
      bondStory: '名士羁绊与山海绝学',
      teahouse: '清风茶馆 · 沈清茗',
      herbarium: isMvpFeatureOn('ENABLE_ALCHEMY') ? '山林药圃 · 司巫沈清茗医馆与丹炉' : '山林药圃 · 司巫沈清茗医馆',
      smith: isMvpFeatureOn('ENABLE_MINING') ? '灵脉挖矿与百炼铁匠铺 · 老胡' : '百炼铁匠铺 · 老胡',
      fishery: '古渡垂钓与跨游鱼篓 · 渔翁',
      shop: '山脚杂货、御膳灶台与冰窖',
      bag: '随身行囊与护身符专袋',
      bestiary: '大荒博物 · 山海兽谱',
      settlement: '本局猎获结算',
      encounter: '山海秘境奇遇',
      comfort: '迎客客栈 · 驱寒热汤',
      bonfire: '青松篝火夜话',
      suGuide: '司南百晓囊 · 灵使苏九黎',
      kunlunCube: '昆仑乾坤炉 · 十二格炼化洞天',
      ghostMerchant: '鬼市盲匠 · 陆千金古器鉴宝',
      myMiniapp: '添加到我的小程序 · 每日词缀试炼'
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

    const cmr = getCampModalRenderers();
    if (cmr) {
      endY = cmr.renderModalBody(ui.modalType, bodyRect, startY);
    } else {
      AssetLoader.loadSingleSubpackage('pkg_loot', canvas, () => { renderFrame(); });
      ctx.fillStyle = '#fae2a6';
      ctx.font = 'bold 14px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('正在展开山海画卷……', bodyRect.x + bodyRect.w * 0.5, bodyRect.y + bodyRect.h * 0.45);
      endY = startY + 120;
    }

    const contentH = endY - startY + 18;
    ui.modalMaxScroll = Math.max(0, contentH - bodyRect.h);
    ui.modalScrollY = clamp(ui.modalScrollY, 0, ui.modalMaxScroll);

    ctx.restore();
  }

  // 首领血条受击残影状态（按首领实例重置，零每帧分配）
  const bossHpTrail = { boss: null, ratio: 1 };

  // 首领入场名牌：青铜卷轴自中心展开 + 朱砂“镇”字印 + 金名滑入，约 2.4 秒后淡出。
  // 只在开场 0.9 秒内轻微压暗画面，不做全屏高亮闪光，不遮挡首领本体与红圈。
  function renderBossIntroPlate(st, w, h) {
    const total = st.bossIntroMax || 2.4;
    const elapsed = total - st.bossIntroTimer;
    const fadeIn = clamp(elapsed / 0.22, 0, 1);
    const fadeOut = clamp(st.bossIntroTimer / 0.5, 0, 1);
    const a = Math.min(fadeIn, fadeOut);
    if (a <= 0.01) return;
    const unfold = 1 - Math.pow(1 - clamp(elapsed / 0.34, 0, 1), 3);
    const slide = 1 - Math.pow(1 - clamp((elapsed - 0.12) / 0.4, 0, 1), 3);
    const fullW = Math.min(w - 40, 300);
    const plateW = Math.max(24, fullW * unfold);
    const plateH = 62;
    const cx = w * 0.5;
    const py = Math.round(h * 0.3);
    const px = cx - plateW * 0.5;
    ctx.save();
    if (elapsed < 0.9) {
      ctx.globalAlpha = 0.26 * (1 - elapsed / 0.9);
      ctx.fillStyle = '#060403';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = a;
    fillRoundRect(ctx, px, py, plateW, plateH, 6, 'rgba(18, 12, 8, 0.93)', '#b8863b', 1.6);
    fillRoundRect(ctx, px + 4, py + 4, plateW - 8, plateH - 8, 4, null, 'rgba(184, 134, 59, 0.42)', 1);
    // 两侧云雷纹短线（青铜色）
    ctx.strokeStyle = 'rgba(184, 134, 59, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - 18 * unfold, py + plateH * 0.5);
    ctx.lineTo(px - 2, py + plateH * 0.5);
    ctx.moveTo(px + plateW + 2, py + plateH * 0.5);
    ctx.lineTo(px + plateW + 18 * unfold, py + plateH * 0.5);
    ctx.stroke();
    ctx.strokeRect(px - 24 * unfold, py + plateH * 0.5 - 3, 6, 6);
    ctx.strokeRect(px + plateW + 18 * unfold, py + plateH * 0.5 - 3, 6, 6);
    if (unfold > 0.85) {
      const sealX = px + 14;
      const sealY = py + 15;
      fillRoundRect(ctx, sealX, sealY, 32, 32, 4, '#a8231a', '#e8b26a', 1);
      ctx.fillStyle = '#fff2dc';
      ctx.font = 'bold 18px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('镇', sealX + 16, sealY + 17);
      const textX = px + 56 + (1 - slide) * 24;
      const textMaxW = plateW - 68;
      ctx.globalAlpha = a * slide;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#c9a36a';
      ctx.font = '11px sans-serif';
      ctx.fillText(st.bossIntroTag || '镇关首领', textX, py + 10, textMaxW);
      ctx.fillStyle = '#ffd88a';
      ctx.font = 'bold 20px serif';
      ctx.fillText(st.bossIntroName, textX, py + 27, textMaxW);
    }
    ctx.restore();
  }

  function renderHuntView() {
    const st = huntController.combat;
    if (!st) return;

    huntController.renderWorld(ctx, { deferMeleeOverlay: true });

    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const menuRect = metrics.menuRect;
    const safeTop = metrics.safeTop;
    const safeBottom = metrics.safeBottom;
    const bossActive = Boolean(st.boss && st.boss.active);
    const hasBanner = Boolean(st.bannerText);
    const hud = PlatformAdapter.computeHuntHudLayout(safeTop, safeBottom, bossActive, hasBanner, h);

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

    if (menuRect.left > 192) {
      const stageBadge = { x: 118, y: menuRect.top + 4, w: 68, h: menuRect.height - 8 };
      fillRoundRect(ctx, stageBadge.x, stageBadge.y, stageBadge.w, stageBadge.h, 11, 'rgba(18, 24, 32, 0.78)', 'rgba(230, 190, 116, 0.55)', 1);
      ctx.save();
      ctx.fillStyle = '#f6dca0';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const badgeLabel = st.isGodBowPrologue
        ? '射日序章'
        : (st.isTutorial
          ? '初猎引导'
          : (st.isTowerMode && st.tower ? `通天第${st.tower.floor}层` : `第${st.stageLevel || 1}关`));
      ctx.fillText(badgeLabel, stageBadge.x + stageBadge.w * 0.5, stageBadge.y + stageBadge.h * 0.5);
      ctx.restore();
    }

    const combatUnlocks = st.combatUnlocks || { activeReload: true, arrowSkills: true, ultimateSkill: true };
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
        ? '真假凶神决战'
        : (st.tower.phase === 'floor10_phase1'
          ? `五凶第${st.tower.gauntletWave}/5波`
          : `第${st.tower.floor}层 ${st.tower.floorKills}/${st.tower.floorTargetKills}`);
      ctx.fillText(midText, w * 0.5, cy);
    } else {
      ctx.fillStyle = st.timeLeft <= 10 ? '#ff6b6b' : '#f4f0e8';
      ctx.fillText(`余时 ${st.timeLeft.toFixed(1)}秒`, w * 0.5, cy);
    }
    ctx.textAlign = 'right';
    if (combatUnlocks.activeReload === false) {
      ctx.fillStyle = '#92f2c4';
      const arrowLabel = st.infiniteBaseArrows ? '羽箭 无限' : `羽箭 ${st.arrowsLeft}`;
      ctx.fillText(arrowLabel, w - 22, cy);
    } else {
      ctx.fillStyle = st.reloading ? '#ffd84d' : (st.magAmmo <= 2 ? '#ff7b6b' : '#92f2c4');
      const magDisplay = st.reloading ? '换箭中' : `连珠 ${st.magAmmo}/${st.magMax || 6}`;
      ctx.fillText(magDisplay, w - 22, cy);
    }
    ctx.restore();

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

    if (bossActive) {
      const b = st.boss;
      const by = hud.bossOrBannerTop;
      const bw = w - 24;
      // 青铜框首领血条：外沿青铜、内沿朱砂细线，压暗底色只把亮色留给血条与金名
      fillRoundRect(ctx, 12, by, bw, 48, 10, 'rgba(22, 12, 10, 0.9)', '#b8863b', 1.4);
      fillRoundRect(ctx, 15, by + 3, bw - 6, 42, 8, null, 'rgba(168, 35, 26, 0.55)', 1);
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
      // 受击残影条：先显示刚失去的那一段淡金色，再缓缓收拢到当前气血
      if (bossHpTrail.boss !== b || hpRatio > bossHpTrail.ratio) {
        bossHpTrail.boss = b;
        bossHpTrail.ratio = hpRatio;
      } else {
        bossHpTrail.ratio = Math.max(hpRatio, bossHpTrail.ratio - Math.max(0.004, (bossHpTrail.ratio - hpRatio) * 0.07));
      }
      if (bossHpTrail.ratio > hpRatio + 0.002) {
        fillRoundRect(ctx, barX + 1, barY + 1, Math.max(0, (barW - 2) * bossHpTrail.ratio), 10, 4, 'rgba(244, 210, 122, 0.62)', null, 0);
      }
      fillRoundRect(ctx, barX + 1, barY + 1, Math.max(0, (barW - 2) * hpRatio), 10, 4, b.vortexActive ? '#b388ff' : '#e6493a', null, 0);
      if (hpRatio > 0.02) {
        ctx.fillStyle = 'rgba(255, 236, 214, 0.22)';
        ctx.fillRect(barX + 3, barY + 2, Math.max(0, (barW - 6) * hpRatio), 3);
      }
      ctx.fillStyle = 'rgba(10, 6, 4, 0.55)';
      for (let q = 1; q < 4; q += 1) {
        ctx.fillRect(barX + Math.round(barW * q * 0.25), barY + 1, 1, 10);
      }
      ctx.restore();
    }

    if (hasBanner) {
      const banY = bossActive ? hud.bossOrBannerTop + 54 : hud.bossOrBannerTop;
      fillRoundRect(ctx, 16, banY, w - 32, 30, 15, 'rgba(16, 22, 30, 0.82)', 'rgba(240, 200, 120, 0.5)', 1);
      ctx.save();
      ctx.fillStyle = '#fff0cc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // 长横幅自动缩字（11px -> 最小 9px）并限宽，避免原先截断到 30 字吞掉后半句
      const banText = String(st.bannerText).slice(0, 44);
      const banMaxW = w - 48;
      let banFont = 11;
      ctx.font = `${banFont}px sans-serif`;
      if (typeof ctx.measureText === 'function') {
        const banW = ctx.measureText(banText).width;
        if (banW > banMaxW) {
          banFont = Math.max(9, Math.floor(11 * banMaxW / banW));
          ctx.font = `${banFont}px sans-serif`;
        }
      }
      ctx.fillText(banText, w * 0.5, banY + 15, banMaxW);
      ctx.restore();
    }

    if (st.bossIntroTimer > 0 && st.bossIntroName) {
      renderBossIntroPlate(st, w, h);
    }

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

    HuntingRenderer.renderPlayerSurvivalDock(ctx, st, w, h, hud);
    if (combatUnlocks.activeReload !== false && typeof HuntingRenderer.renderReloadProgressBar === 'function') {
      HuntingRenderer.renderReloadProgressBar(ctx, st, w, h, hud);
    }

    const safeFloorY = hud.safeFloorY || (h - hud.bottomHudPx);
    const panelH = 46;
    const bottomY = safeFloorY - panelH;
    const desperateVisible = Boolean(st.desperateModal && st.desperateModal.visible);

    const heroPortraitRect = { x: 10, y: safeFloorY - 68, w: 60, h: 68 };

    const qiBoxX = heroPortraitRect.x + heroPortraitRect.w + 6;
    const qiBoxW = 86;
    const qiBoxH = 38;
    const qiBoxY = safeFloorY - qiBoxH;
    const qiBoxRect = { x: qiBoxX, y: qiBoxY, w: qiBoxW, h: qiBoxH };
    fillRoundRect(ctx, qiBoxX, qiBoxY, qiBoxW, qiBoxH, 9, 'rgba(12, 20, 28, 0.86)', 'rgba(116, 232, 214, 0.48)', 1);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillStyle = '#92f2e4';
    const qiCap = Math.max(1, Math.round(st.playerStats.qiCap || 100));
    ctx.fillText(`内力 ${Math.round(st.qi)}/${qiCap}`, qiBoxX + 6, qiBoxY + 4, qiBoxW - 12);
    fillRoundRect(ctx, qiBoxX + 6, qiBoxY + 16, qiBoxW - 12, 5, 2.5, 'rgba(10, 14, 18, 0.92)', null, 0);
    const qiPct = clamp(st.qi / qiCap, 0, 1);
    fillRoundRect(ctx, qiBoxX + 6, qiBoxY + 16, (qiBoxW - 12) * qiPct, 5, 2.5, '#6cf0e2', null, 0);

    ctx.font = '9px sans-serif';
    const apNow = Math.max(0, Math.floor(Number(st.armorPierceArrows) || 0));
    ctx.fillStyle = apNow > 0 ? '#ffd86b' : '#b8c4d2';
    const qiSubText = apNow > 0
      ? `破甲灵箭 ${apNow}支`
      : (combatUnlocks.activeReload === false ? '长按拖动瞄准' : '长按连珠续射');
    ctx.fillText(qiSubText, qiBoxX + 6, qiBoxY + 24, qiBoxW - 12);
    ctx.restore();

    const mpHud = (st.playerStats && st.playerStats.martialProfile) || {};
    const actSlots = Array.isArray(mpHud.activeSlots) ? mpHud.activeSlots : ['', ''];
    ui.huntButtons.skillNormal = null;
    ui.huntButtons.skillSlot0 = null;
    ui.huntButtons.skillSlot1 = null;
    ui.huntButtons.quiverReload = null;
    ui.huntButtons.autoPatrol = null;
    let leftStackTopY = heroPortraitRect.y - 4;
    let skillRowY = null;
    if (!desperateVisible) {
      if (combatUnlocks.arrowSkills !== false) {
        const skH = 26;
        const skY = leftStackTopY - skH;
        skillRowY = skY;
        leftStackTopY = skY - 4;
        const normalRect = { x: 10, y: skY, w: 34, h: skH };
        const slot0Rect = { x: 47, y: skY, w: 35, h: skH };
        const showSlot1 = Boolean(actSlots[1]) || isMvpFeatureOn('ENABLE_MARTIAL_TREE');
        const slot1Rect = showSlot1 ? { x: 85, y: skY, w: 35, h: skH } : null;
        ui.huntButtons.skillNormal = normalRect;
        ui.huntButtons.skillSlot0 = slot0Rect;
        ui.huntButtons.skillSlot1 = slot1Rect;

        const skDefs = [
          { rect: normalRect, id: 'normal', label: '平射', active: (st.selectedArrowSkill || 'normal') === 'normal', enabled: true },
          {
            rect: slot0Rect,
            id: actSlots[0] || '',
            label: actSlots[0] ? (MartialArts.getSkillMeta(actSlots[0]) ? MartialArts.getSkillMeta(actSlots[0]).shortName : '技一') : '技一',
            active: Boolean(actSlots[0] && st.selectedArrowSkill === actSlots[0]),
            enabled: Boolean(actSlots[0])
          }
        ];
        if (slot1Rect) {
          skDefs.push({
            rect: slot1Rect,
            id: actSlots[1] || '',
            label: actSlots[1] ? (MartialArts.getSkillMeta(actSlots[1]) ? MartialArts.getSkillMeta(actSlots[1]).shortName : '技二') : '技二',
            active: Boolean(actSlots[1] && st.selectedArrowSkill === actSlots[1]),
            enabled: Boolean(actSlots[1])
          });
        }
        for (let si = 0; si < skDefs.length; si += 1) {
          const sd = skDefs[si];
          fillRoundRect(
            ctx,
            sd.rect.x,
            sd.rect.y,
            sd.rect.w,
            sd.rect.h,
            7,
            sd.active ? 'rgba(156, 56, 28, 0.96)' : (sd.enabled ? 'rgba(20, 28, 38, 0.88)' : 'rgba(16, 20, 26, 0.65)'),
            sd.active ? '#ffd84d' : (sd.enabled ? 'rgba(218, 184, 118, 0.58)' : 'rgba(120, 128, 138, 0.35)'),
            sd.active ? 1.4 : 1
          );
          ctx.save();
          ctx.fillStyle = sd.active ? '#fff5cc' : (sd.enabled ? '#e0d6c2' : '#7a8490');
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sd.label, sd.rect.x + sd.rect.w * 0.5, sd.rect.y + sd.rect.h * 0.5);
          ctx.restore();
        }
      }

      if (combatUnlocks.activeReload !== false) {
        const relRect = { x: qiBoxX, y: heroPortraitRect.y, w: 44, h: 24 };
        ui.huntButtons.quiverReload = relRect;
        fillRoundRect(
          ctx,
          relRect.x,
          relRect.y,
          relRect.w,
          relRect.h,
          7,
          st.reloading ? 'rgba(164, 112, 24, 0.96)' : 'rgba(24, 34, 46, 0.88)',
          st.reloading ? '#ffe066' : 'rgba(218, 184, 118, 0.55)',
          1.1
        );
        ctx.save();
        ctx.fillStyle = st.reloading ? '#fff8d4' : '#f2dfc0';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.reloading ? '妙手' : '换箭', relRect.x + relRect.w * 0.5, relRect.y + relRect.h * 0.5);
        ctx.restore();
      }

      if (st.autoPatrolUnlocked) {
        const patRect = { x: w - 166, y: bottomY + 18, w: 64, h: 26 };
        ui.huntButtons.autoPatrol = patRect;
        fillRoundRect(
          ctx,
          patRect.x,
          patRect.y,
          patRect.w,
          patRect.h,
          8,
          st.autoPatrolEnabled ? 'rgba(34, 108, 72, 0.95)' : 'rgba(22, 30, 40, 0.88)',
          st.autoPatrolEnabled ? '#7bdcb5' : 'rgba(168, 180, 194, 0.5)',
          1.1
        );
        ctx.save();
        ctx.fillStyle = st.autoPatrolEnabled ? '#e0ffec' : '#c8d2dc';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.autoPatrolEnabled ? '托管:开' : '托管:关', patRect.x + patRect.w * 0.5, patRect.y + patRect.h * 0.5);
        ctx.restore();
      }
    }

    // V2 彻底移除局内手动喝药按钮（改为赤血珠/青灵珠自动磁吸续航）
    ui.huntButtons.refill = null;
    ui.huntButtons.settle = null;
    ui.huntButtons.elixir = null;
    const showRefillNow = Boolean(!desperateVisible && !st.infiniteBaseArrows && (st.arrowsLeft <= 6 || huntController.outOfArrowsPrompt));
    if (showRefillNow) {
      const rfH = 26;
      const rfY = leftStackTopY - rfH;
      leftStackTopY = rfY - 4;
      const refillRect = { x: 10, y: rfY, w: 104, h: rfH };
      ui.huntButtons.refill = refillRect;
      fillRoundRect(ctx, refillRect.x, refillRect.y, refillRect.w, refillRect.h, 13, 'rgba(156, 52, 26, 0.95)', '#ffd479', 1.3);
      ctx.save();
      ctx.fillStyle = '#fff5d8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('侠客援手补箭', refillRect.x + refillRect.w * 0.5, refillRect.y + refillRect.h * 0.5);
      ctx.restore();

      if (huntController.outOfArrowsPrompt) {
        const settleRect = { x: refillRect.x + refillRect.w + 6, y: rfY, w: 72, h: rfH };
        ui.huntButtons.settle = settleRect;
        fillRoundRect(ctx, settleRect.x, settleRect.y, settleRect.w, settleRect.h, 13, 'rgba(34, 48, 58, 0.95)', '#b4c8d8', 1.2);
        ctx.save();
        ctx.fillStyle = '#e8f0f6';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('收队结算', settleRect.x + settleRect.w * 0.5, settleRect.y + settleRect.h * 0.5);
        ctx.restore();
      }
    }

    const warcryTopY = Math.max((hud.bossOrBannerTop || 96) + 48, leftStackTopY - 28);
    portraitSystem.renderHeroCombatPortrait(ctx, canvas, heroPortraitRect, st, { warcryTopY });
    const dockWNow = Math.min(220, Math.max(186, w - 130));
    const dockXNow = (w - dockWNow) * 0.5;
    const dockYNow = hud.survivalDockY || Math.max(112, (hud.bowY || (safeFloorY - 76)) - 62 - (hud.survivalDockH || 58));
    ui.huntHudLayoutDebug = {
      warcryBubble: { x: 10, y: warcryTopY, w: 104, h: 24 },
      heroPortrait: heroPortraitRect,
      qiBox: qiBoxRect,
      skillNormal: ui.huntButtons.skillNormal,
      skillSlot0: ui.huntButtons.skillSlot0,
      skillSlot1: ui.huntButtons.skillSlot1,
      quiverReload: ui.huntButtons.quiverReload,
      refill: ui.huntButtons.refill,
      settle: ui.huntButtons.settle,
      elixir: ui.huntButtons.elixir,
      survivalDock: { x: dockXNow, y: dockYNow, w: dockWNow, h: hud.survivalDockH || 58 },
      leftOrb: { x: dockXNow - 24 - 18, y: dockYNow + (hud.survivalDockH || 58) * 0.5 - 18, w: 36, h: 36 },
      rightOrb: { x: dockXNow + dockWNow + 24 - 18, y: dockYNow + (hud.survivalDockH || 58) * 0.5 - 18, w: 36, h: 36 }
    };

    ui.huntButtons.ultSkill = null;
    if (!desperateVisible && combatUnlocks.ultimateSkill !== false) {
      const ultId = mpHud.ultSlot || '';
      const ultMeta = MartialArts.getSkillMeta(ultId);
      const isSentryUlt = ultMeta && ultMeta.id === 'mohist_sentry';
      const sentryChg = st.sentryCharges === undefined ? 2 : st.sentryCharges;
      const ultReady = Boolean(
        ultMeta
        && (isSentryUlt ? sentryChg > 0 : st.ultCooldown <= 0)
        && (st.qi || 0) >= ultMeta.qiCost
      );
      const ultRect = { x: w - 96, y: bottomY - 40, w: 86, h: 34 };
      ui.huntButtons.ultSkill = ultRect;
      fillRoundRect(
        ctx,
        ultRect.x,
        ultRect.y,
        ultRect.w,
        ultRect.h,
        10,
        ultReady ? 'rgba(132, 46, 138, 0.94)' : 'rgba(22, 26, 36, 0.84)',
        ultReady ? '#ffd84d' : 'rgba(166, 144, 198, 0.45)',
        ultReady ? 1.5 : 1
      );
      ctx.save();
      ctx.fillStyle = ultReady ? '#fff5cc' : '#a8b0be';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let ultLabel;
      if (!ultMeta) {
        ultLabel = '弩卫(18级)';
      } else if (isSentryUlt) {
        ultLabel = sentryChg > 0
          ? `${ultMeta.shortName}×${sentryChg}`
          : `充能${Math.max(1, Math.ceil(8 - (st.sentryRechargeTimer || 0)))}秒`;
      } else {
        ultLabel = st.ultCooldown > 0 ? `${ultMeta.shortName}(${Math.ceil(st.ultCooldown)}秒)` : `大招·${ultMeta.shortName}`;
      }
      ctx.fillText(ultLabel, ultRect.x + ultRect.w * 0.5, ultRect.y + ultRect.h * 0.5);
      ctx.restore();
    }

    ui.huntButtons.bossSupply = null;
    ui.huntButtons.towerP1 = null;
    if (st.isTowerMode && st.tower && st.tower.p1Banner && st.tower.p1Banner.visible && !desperateVisible) {
      const p1W = 114;
      const p1H = 42;
      const p1Rect = { x: w - p1W - 10, y: bottomY - p1H - 48, w: p1W, h: p1H };
      ui.huntButtons.towerP1 = p1Rect;
      fillRoundRect(ctx, p1Rect.x, p1Rect.y, p1Rect.w, p1Rect.h, 11, 'rgba(128, 38, 122, 0.95)', '#ffd479', 1.4);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff5d6';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('神坛紧急整备', p1Rect.x + p1Rect.w * 0.5, p1Rect.y + 14);
      ctx.fillStyle = '#ffd479';
      ctx.font = '10px sans-serif';
      ctx.fillText(`满血破甲18(${Math.ceil(st.tower.p1Banner.timer)}秒)`, p1Rect.x + p1Rect.w * 0.5, p1Rect.y + 30);
      ctx.restore();
    } else if (!st.isTowerMode && bossActive && !desperateVisible) {
      const supplyRemain = huntController.getBossSupplyRemaining(st);
      const supplyMax = st.bossSupplyMax || 2;
      const supW = 112;
      const supH = 42;
      const supRect = { x: w - supW - 10, y: bottomY - supH - 48, w: supW, h: supH };
      ui.huntButtons.bossSupply = supRect;
      fillRoundRect(
        ctx,
        supRect.x,
        supRect.y,
        supRect.w,
        supRect.h,
        11,
        supplyRemain > 0 ? 'rgba(148, 52, 22, 0.94)' : 'rgba(42, 46, 54, 0.84)',
        supplyRemain > 0 ? '#FFD84D' : '#7b8490',
        1.4
      );
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = supplyRemain > 0 ? '#FFF6DA' : '#9aa4b0';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('侠客急援·补给包', supRect.x + supRect.w * 0.5, supRect.y + 14);
      ctx.fillStyle = supplyRemain > 0 ? '#FFD84D' : '#808892';
      ctx.font = '10px sans-serif';
      ctx.fillText(
        supplyRemain > 0 ? `补给 ${supplyRemain}/${supplyMax}` : `补给 0/${supplyMax}(已尽)`,
        supRect.x + supRect.w * 0.5,
        supRect.y + 30
      );
      ctx.restore();
    }

    const focusRect = { x: w - 96, y: bottomY, w: 86, h: panelH };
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

    ui.huntButtons.desperateWatch = null;
    ui.huntButtons.desperateRetreat = null;
    ui.huntButtons.desperateAskSu = null;
    ui.huntButtons.desperateOptions = null;
    if (desperateVisible) {
      const remainNow = huntController.getBossSupplyRemaining(st);
      const maxNow = st.bossSupplyMax || 2;
      const isTowerP2 = st.desperateModal.reason === 'tower_p2_revive';
      const voucherLeft = SaveContract.getRescueVoucherCount(save);
      const fallbackMode = AdManager.getNoAdFallbackMode ? AdManager.getNoAdFallbackMode({ saveState: save }) : 'free';
      ctx.save();
      ctx.fillStyle = 'rgba(6, 8, 12, 0.78)';
      ctx.fillRect(0, 0, w, h);

      const cardW = Math.min(w - 24, 348);
      const cardH = isTowerP2 ? 252 : 306;
      const cardX = (w - cardW) * 0.5;
      const cardY = Math.max(safeTop + 20, (h - cardH) * 0.5);
      drawLegendaryGlowCard(ctx, cardX, cardY, cardW, cardH, 14, 'rgba(22, 18, 16, 0.97)');

      const askSuRect = { x: cardX + cardW - 92, y: cardY + 10, w: 82, h: 24 };
      ui.huntButtons.desperateAskSu = askSuRect;
      fillRoundRect(ctx, askSuRect.x, askSuRect.y, askSuRect.w, askSuRect.h, 12, 'rgba(20, 74, 78, 0.96)', '#6cf0e2', 1.2);
      ctx.fillStyle = '#e8fffb';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('问灵使破招', askSuRect.x + askSuRect.w * 0.5, askSuRect.y + askSuRect.h * 0.5);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFD84D';
      ctx.font = 'bold 16px serif';
      ctx.fillText(isTowerP2 ? '塔内聚魂续战' : '绝境急援 · 对症后悔药', cardX + 14, cardY + 14, cardW - 114);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb4a2';
      ctx.font = '11px sans-serif';
      const reasonLine = isTowerP2
        ? '通天塔气血归零！撤离全额带走战利品，或聚魂续战！'
        : (st.desperateModal.reason === 'hp_zero'
          ? '首领凶威重创致气血归零！请选择对症救援良方：'
          : '随身羽箭告罄难破重甲！请选择对症救援良方：');
      ctx.fillText(reasonLine, w * 0.5, cardY + 42, cardW - 24);

      if (isTowerP2) {
        fillRoundRect(ctx, cardX + 16, cardY + 70, cardW - 32, 58, 8, 'rgba(38, 28, 18, 0.92)', 'rgba(212, 155, 56, 0.65)', 1);
        ctx.fillStyle = '#FFF4D4';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText('恢复六成气血 · 两秒无敌 · 清弹幕碎触须 · 破甲箭+10', w * 0.5, cardY + 82);
        ctx.fillStyle = '#FFD84D';
        ctx.font = '11px sans-serif';
        ctx.fillText('每局通天塔限触发一次，撤离绝不扣押战利品', w * 0.5, cardY + 102);
      } else {
        const rxKeys = ['survive_bell', 'boss_finisher', 'quiver_pierce'];
        const selRx = st.desperateModal.selectedPrescription || 'survive_bell';
        const optGap = 6;
        const optW = Math.floor((cardW - 28 - optGap * 2) / 3);
        const optY = cardY + 64;
        const optH = 54;
        ui.huntButtons.desperateOptions = {};
        for (let ri = 0; ri < rxKeys.length; ri += 1) {
          const rk = rxKeys[ri];
          const spec = HuntController.RESCUE_PRESCRIPTIONS[rk];
          const ox = cardX + 14 + ri * (optW + optGap);
          const isSel = selRx === rk;
          const oRect = { x: ox, y: optY, w: optW, h: optH };
          ui.huntButtons.desperateOptions[rk] = oRect;
          fillRoundRect(
            ctx,
            ox,
            optY,
            optW,
            optH,
            8,
            isSel ? 'rgba(138, 54, 20, 0.96)' : 'rgba(28, 32, 40, 0.92)',
            isSel ? '#ffe074' : 'rgba(176, 186, 198, 0.45)',
            isSel ? 1.6 : 1.0
          );
          ctx.fillStyle = isSel ? '#fff6d8' : '#dce4ee';
          ctx.font = 'bold 11px serif';
          ctx.fillText(spec.shortTitle, ox + optW * 0.5, optY + 9, optW - 8);
          ctx.fillStyle = isSel ? '#ffd86b' : '#9eb0c2';
          ctx.font = '10px sans-serif';
          ctx.fillText(`对症:${spec.symptom}`, ox + optW * 0.5, optY + 30, optW - 8);
        }

        const curSpec = HuntController.RESCUE_PRESCRIPTIONS[selRx] || HuntController.RESCUE_PRESCRIPTIONS.survive_bell;
        fillRoundRect(ctx, cardX + 14, cardY + 126, cardW - 28, 52, 8, 'rgba(38, 28, 18, 0.92)', 'rgba(212, 155, 56, 0.65)', 1);
        ctx.fillStyle = '#FFF4D4';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(curSpec.desc, w * 0.5, cardY + 136, cardW - 40);
        ctx.fillStyle = voucherLeft > 0 ? '#92f2c4' : '#FFD84D';
        ctx.font = '10px sans-serif';
        const quotaTag = voucherLeft > 0
          ? `新号唯一免费救急券可用（余 ${voucherLeft} 张 · 永不自动恢复）`
          : `本场剩余救援 ${remainNow}/${maxNow} · ${fallbackMode === 'free' ? '限时免费救援生效中' : '驿报核验通道'}`;
        ctx.fillText(quotaTag, w * 0.5, cardY + 157, cardW - 40);
      }

      const watchY = isTowerP2 ? (cardY + 144) : (cardY + 190);
      const retreatY = isTowerP2 ? (cardY + 196) : (cardY + 244);
      const watchRect = { x: cardX + 16, y: watchY, w: cardW - 32, h: 42 };
      const retreatRect = { x: cardX + 16, y: retreatY, w: cardW - 32, h: 36 };
      ui.huntButtons.desperateWatch = watchRect;
      ui.huntButtons.desperateRetreat = retreatRect;

      fillRoundRect(ctx, watchRect.x, watchRect.y, watchRect.w, watchRect.h, 10, 'rgba(162, 52, 24, 0.96)', '#FFD84D', 1.5);
      ctx.fillStyle = '#FFF8DC';
      ctx.font = 'bold 13px sans-serif';
      ctx.textBaseline = 'middle';
      const selName = (!isTowerP2 && HuntController.RESCUE_PRESCRIPTIONS[st.desperateModal.selectedPrescription || 'survive_bell'])
        ? HuntController.RESCUE_PRESCRIPTIONS[st.desperateModal.selectedPrescription || 'survive_bell'].shortTitle
        : '急救补给';
      let watchLabel;
      if (isTowerP2) {
        watchLabel = fallbackMode === 'free' ? '限时免费救援 · 聚魂续战' : '观驿报聚魂续战（每局限一次）';
      } else if (voucherLeft > 0) {
        watchLabel = `凭救急券免费施展【${selName}】(余1张)`;
      } else if (fallbackMode === 'free') {
        watchLabel = `限时免费救援 · 施展【${selName}】`;
      } else {
        watchLabel = `观驿报施展【${selName}】续战`;
      }
      ctx.fillText(watchLabel, watchRect.x + watchRect.w * 0.5, watchRect.y + watchRect.h * 0.5, watchRect.w - 16);

      fillRoundRect(ctx, retreatRect.x, retreatRect.y, retreatRect.w, retreatRect.h, 10, 'rgba(38, 46, 56, 0.92)', '#9aa8b6', 1.1);
      ctx.fillStyle = '#dce4ec';
      ctx.font = '12px sans-serif';
      ctx.fillText(isTowerP2 ? '全额带走战利品撤离' : '放弃本局 · 暂且撤回营地', retreatRect.x + retreatRect.w * 0.5, retreatRect.y + retreatRect.h * 0.5);
      ctx.restore();
    }

    huntController.renderMeleeOverlay(ctx);

    // 战斗界面正下中央：十刻度纯白经验条 + 左下/右下非阻塞暗红升级加号角标
    const progBattle = CharacterProgression.ensureProgressionState(save);
    ui.huntButtons.xpBar = HuntingRenderer.renderTenTickWhiteXpBar(ctx, w, h, metrics.safeBottom, {
      level: st.playerLevel || progBattle.level,
      exp: st.playerExp !== undefined ? st.playerExp : progBattle.exp,
      expRequired: st.playerExpRequired || CharacterProgression.getExpRequiredForLevel(progBattle.level),
      bubbleTimer: ui.xpBubbleTimer || 0,
      inCombat: true,
      unspentAttrPoints: progBattle.unspentPoints || 0,
      unspentSkillPoints: MartialArts.getAvailableMartialPoints(save),
      clockSec: Date.now() * 0.001
    });
  }

  function renderToastOverlay() {
    if (!ui.toast.text || ui.toast.timer <= 0) return;
    const w = metrics.windowWidth;
    const h = metrics.windowHeight;
    const safeTop = Math.max(20, Number(metrics.safeTop) || 47);
    const safeBottom = Math.max(34, Number(metrics.safeBottom) || 0);
    const menuBottom = (metrics.menuRect && typeof metrics.menuRect.bottom === 'number')
      ? metrics.menuRect.bottom
      : (safeTop + 32);
    const alpha = Math.min(1, ui.toast.timer * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '12px sans-serif';
    const lines = wrapChineseLines(ctx, ui.toast.text, w - 56, 2);
    const boxW = Math.min(w - 28, Math.max(160, ...lines.map((l) => ctx.measureText(l).width + 28)));
    const boxH = 16 + lines.length * 16;
    const bx = (w - boxW) * 0.5;
    let by;
    if (ui.modalType) {
      by = Math.max(safeTop + 72, h - safeBottom - boxH - 16);
    } else if (ui.viewMode === 'hunt') {
      by = Math.round(clamp(h * 0.43, Math.max(safeTop + 52, menuBottom + 20) + 64, h - safeBottom - 220));
    } else {
      by = Math.max(safeTop + 52, menuBottom + 20);
    }
    fillRoundRect(ctx, bx, by, boxW, boxH, 10, 'rgba(14, 18, 24, 0.94)', '#e8c47a', 1.2);
    ctx.fillStyle = '#fff2d2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], w * 0.5, by + 8 + i * 16);
    }
    ctx.restore();
  }

  function updateTimers(dtSec) {
    AudioManager.tickMix(Date.now());
    if (ui.viewMode !== 'hunt') {
      ShanhaiVfx.getShared().clearScene(ui.modalType === 'tavern' ? 'tavern' : 'camp');
    }
    narrativeDirector.update(dtSec);
    portraitSystem.update(dtSec);
    if (ui.herbHealFx) {
      ui.herbHealFx.elapsed += dtSec;
      const pts = ui.herbHealFx.particles || [];
      for (let i = 0; i < pts.length; i += 1) {
        const pt = pts[i];
        pt.life += dtSec;
        pt.x += pt.vx * dtSec;
        pt.y += pt.vy * dtSec;
        pt.vy += 18 * dtSec;
      }
      if (ui.herbHealFx.elapsed >= ui.herbHealFx.duration) {
        ui.herbHealFx = null;
      }
    }
    if (ui.toast.timer > 0) {
      ui.toast.timer = Math.max(0, ui.toast.timer - dtSec);
      if (ui.toast.timer <= 0) ui.toast.text = '';
    }
    if ((ui.xpBubbleTimer || 0) > 0) {
      ui.xpBubbleTimer = Math.max(0, ui.xpBubbleTimer - dtSec);
    }
    if (ui.claimOrbFlight) {
      ui.claimOrbFlight.elapsed += dtSec;
      const dur = ui.claimOrbFlight.duration || 0.52;
      const list = ui.claimOrbFlight.orbs || [];
      for (let i = 0; i < list.length; i += 1) {
        const orb = list[i];
        const lp = clamp((ui.claimOrbFlight.elapsed - orb.delay) / Math.max(0.18, dur - orb.delay), 0, 1);
        const ease = 1 - Math.pow(1 - lp, 3);
        const inv = 1 - ease;
        orb.x = inv * inv * orb.sx + 2 * inv * ease * orb.cx + ease * ease * orb.tx;
        orb.y = inv * inv * orb.sy + 2 * inv * ease * orb.cy + ease * ease * orb.ty;
        orb.alpha = lp >= 1 ? 0 : (1 - lp * 0.25);
      }
      if (ui.claimOrbFlight.elapsed >= dur) {
        ui.claimOrbFlight = null;
      }
    }

    if (ui.viewMode === 'hunt') {
      huntController.update(dtSec);
      return;
    }
    if ((ui.modalType === 'settlement' || ui.modalType === 'lootLocker') && ui.lootLockerSession) {
      const lockerMod = getLootLockerModule();
      if (lockerMod) lockerMod.stepLockerSession(ui.lootLockerSession, dtSec);
    }
    if (ui.modalType === 'cutscene25d' && ui.cutsceneSession) {
      const pkg = getLootPkg();
      if (pkg && pkg.CutscenePlayer25D && pkg.CutscenePlayer25D.stepCutsceneSession(ui.cutsceneSession, dtSec)) {
        ui.cutsceneSession = null;
        closeModal();
      }
    }

    if (ui.modalType === 'teahouse' && ui.teaQuiz.active) {
      ui.teaQuiz.timeLeft = Math.max(0, ui.teaQuiz.timeLeft - dtSec);
      if (ui.teaQuiz.timeLeft <= 0) {
        ui.teaQuiz.active = false;
        showToast('斗茶十五秒已到，不妨再试一局！');
      }
    }

    if (ui.modalType === 'teahouse' && ui.teaBrew && ui.teaBrew.active) {
      CampMinigames.stepTeaBrewGame(ui.teaBrew, dtSec);
      if (ui.teaBrew.completed) {
        const out = CampMinigames.finalizeTeaBrew(save, ui.teaBrew, false);
        ui.teaBrew = null;
        if (out.ok) AudioManager.play('hit_crit');
        showToast(out.message);
      }
    }

    if (ui.autoEquipGlow && ui.autoEquipGlow.timer > 0) {
      ui.autoEquipGlow.timer = Math.max(0, ui.autoEquipGlow.timer - dtSec);
    }
    if (ui.modalType === 'tavern' && ui.tavernSession) {
      const TavernSys = AssetLoader.getSubpackageExport('pkg_tavern');
      if (TavernSys) TavernSys.stepTavernSession(save, ui.tavernSession, dtSec);
    }
    if (ui.modalType === 'smith' && ui.forgeGame && ui.forgeGame.active) {
      CampMinigames.stepForgeGame(ui.forgeGame, dtSec);
    }

    if (ui.modalType === 'shop' && ui.dissectGame && ui.dissectGame.active) {
      CampMinigames.stepDissectGame(ui.dissectGame, dtSec);
      if (ui.dissectGame.completed) {
        const out = CampMinigames.applyDissectOutcome(save, ui.dissectGame, false);
        ui.dissectGame = null;
        showToast(out.message);
      }
    }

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

  function renderClaimOrbFlightOverlay() {
    if (!ui.claimOrbFlight || !Array.isArray(ui.claimOrbFlight.orbs)) return;
    ctx.save();
    const list = ui.claimOrbFlight.orbs;
    for (let i = 0; i < list.length; i += 1) {
      const orb = list[i];
      if (!orb || orb.alpha <= 0.02) continue;
      ctx.globalAlpha = Number(orb.alpha.toFixed(3));
      ctx.fillStyle = orb.color || '#ff8c24';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8e2';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderFrame() {
    if (!ctx) return;
    ui.hitTargets.length = 0;

    if (ui.viewMode === 'hunt' && huntController.isActive()) {
      renderHuntView();
      narrativeDirector.render(ctx, metrics);
      portraitSystem.renderGuideCombatWhisper(ctx, canvas, metrics);
      portraitSystem.renderCombatCutin(ctx, canvas, metrics);
    } else {
      renderCampView();
      if (ui.modalType) {
        renderActiveModal();
      } else {
        narrativeDirector.render(ctx, metrics);
      }
      portraitSystem.renderCombatCutin(ctx, canvas, metrics);
    }

    renderClaimOrbFlightOverlay();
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
          const dOpts = ui.huntButtons.desperateOptions || null;
          let pickedOpt = false;
          if (dOpts) {
            const oKeys = Object.keys(dOpts);
            for (let oi = 0; oi < oKeys.length; oi += 1) {
              const ok = oKeys[oi];
              if (pointInRect(x, y, dOpts[ok])) {
                activeHuntTouches[tid] = 'ui';
                huntController.selectDesperatePrescription(ok);
                AudioManager.play('ui_click');
                renderFrame();
                pickedOpt = true;
                break;
              }
            }
          }
          if (pickedOpt) continue;
          if (pointInRect(x, y, ui.huntButtons.desperateAskSu)) {
            activeHuntTouches[tid] = 'ui';
            const curSt = huntController.combat;
            const bossId = (curSt && curSt.boss && curSt.boss.id) || (curSt && curSt.actCfg && curSt.actCfg.bossId) || 'iron_bear_king';
            const reason = (curSt && curSt.desperateModal && curSt.desperateModal.reason) || '';
            concludeHuntIfActive();
            openSuGuideForTarget(bossId, reason);
            renderFrame();
            continue;
          }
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
        if (pointInRect(x, y, ui.huntButtons.skillNormal)) {
          activeHuntTouches[tid] = 'ui';
          huntController.selectArrowSkill('normal');
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.skillSlot0)) {
          activeHuntTouches[tid] = 'ui';
          const mp0 = (huntController.combat && huntController.combat.playerStats && huntController.combat.playerStats.martialProfile) || {};
          const sid0 = Array.isArray(mp0.activeSlots) ? mp0.activeSlots[0] : '';
          huntController.selectArrowSkill(sid0 || 'normal');
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.skillSlot1)) {
          activeHuntTouches[tid] = 'ui';
          const mp1 = (huntController.combat && huntController.combat.playerStats && huntController.combat.playerStats.martialProfile) || {};
          const sid1 = Array.isArray(mp1.activeSlots) ? mp1.activeSlots[1] : '';
          huntController.selectArrowSkill(sid1 || 'normal');
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.ultSkill)) {
          activeHuntTouches[tid] = 'ui';
          huntController.castUltimateSkill();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.quiverReload)) {
          activeHuntTouches[tid] = 'ui';
          huntController.triggerManualReload();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.autoPatrol)) {
          activeHuntTouches[tid] = 'ui';
          huntController.toggleAutoPatrol();
          continue;
        }
        if (pointInRect(x, y, ui.huntButtons.xpBar)) {
          activeHuntTouches[tid] = 'ui';
          AudioManager.play('ui_click');
          ui.xpBubbleTimer = (ui.xpBubbleTimer || 0) > 0.2 ? 0 : 3.2;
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
    syncGameClubVisibility();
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
        // 每一步独立兜底：任何一步抛错都不得阻断最后的切后台存档
        const safeStep = (fn) => {
          try { fn(); } catch (err) { console.error('[onHide] step failed', err); }
        };
        safeStep(() => huntController.cancelAllInputs());
        [ui.fishingSession, ui.miningSession, ui.cookingSession, ui.alchemySession, ui.willowSession]
          .forEach((sess) => safeStep(() => CampProfessions.pauseSessionForHide(sess, hideTs)));
        safeStep(() => AudioManager.stopAll());
        safeStep(() => SaveContract.persistSave(save));
      });
    }
    if (typeof wx.onShow === 'function') {
      wx.onShow(() => {
        const showTs = Date.now();
        isHidden = false;
        lastFrameMs = showTs;
        const safeStep = (fn) => {
          try { fn(); } catch (err) { console.error('[onShow] step failed', err); }
        };
        [ui.fishingSession, ui.miningSession, ui.cookingSession, ui.alchemySession, ui.willowSession]
          .forEach((sess) => safeStep(() => CampProfessions.resumeSessionFromShow(sess, showTs)));
        safeStep(() => PlatformAdapter.enforceStatusBarStyle());
        safeStep(() => resizeViewport());
        if (!AudioManager.isMuted()) {
          safeStep(() => AudioManager.resumeBgm());
        }
      });
    }
  }

  const bootPrologue = new GodBowTrialPrologue(save);
  if (bootPrologue.shouldTriggerOnBoot()) {
    ui.modalType = '';
    startHuntAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: true, isGodBowPrologue: true });
  } else {
    const isFreshMvpPlayer = Boolean(
      isMvpFeatureOn('FIRST_SHOT_TUTORIAL') &&
      Number((save.statsRecord && save.statsRecord.roundsPlayed) || 0) === 0
    );
    if (isFreshMvpPlayer) {
      startHuntAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: true });
    } else {
      syncGameClubVisibility();
    }
  }

  renderFrame();
  rafHandle = PlatformAdapter.requestFrame(canvas, loop);

  function startTowerHunt(opts) {
    if (!isMvpFeatureOn('ENABLE_TOWER') && !(opts && opts.bypassMvpSeal)) {
      showToast('通天塔·不周试炼将在后续版本开放，敬请期待');
      return { ok: false, message: '通天塔暂未开放' };
    }
    resetModalSubGames();
    cancelUnclaimedLootLocker();
    ui.modalType = '';
    ui.modalScrollY = 0;
    gameClubManager.hideForBattleOrModal();
    const res = huntController.startTower(opts || {});
    if (res && res.ok) {
      ui.viewMode = 'hunt';
      ui.settlement = null;
      gameClubManager.hideForBattleOrModal();
      renderFrame();
    } else {
      syncGameClubVisibility();
    }
    return res;
  }

  return {
    getSave: () => save,
    getMetrics: () => metrics,
    getHuntController: () => huntController,
    getGameClubState: () => gameClubManager.getState(),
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
    enterAct1Stage2Boss: () => { SaveContract.setDifficulty(save, 'normal'); if ((save.arrows || 0) < 36) { save.arrows = 36; SaveContract.persistSave(save); } const r = startHuntAct('forest_mist', { stageLevel: 2, directBoss: true }); if (!r.ok) return r; renderFrame(); return { ok: true, boss: huntController.combat && huntController.combat.boss }; },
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
      resetModalSubGames();
      cancelUnclaimedLootLocker();
      ui.modalType = '';
      ui.modalScrollY = 0;
      save = SaveContract.createDefaultSave();
      SaveContract.persistSave(save);
      const resetPrologue = new GodBowTrialPrologue(save);
      if (resetPrologue.shouldTriggerOnBoot()) {
        startHuntAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: true, isGodBowPrologue: true });
        showToast('已重置为新号，直入二十五秒射日神弓爽射首关');
      } else if (isMvpFeatureOn('FIRST_SHOT_TUTORIAL')) {
        startHuntAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: true });
        showToast('已重置为新号，直入三十秒首射引导');
      } else {
        AudioManager.playBgm('camp');
        ui.modalType = isMvpFeatureOn('SKIP_NEWBIE_GIFT_POPUP') ? '' : 'newbieGift';
        syncGameClubVisibility();
        showToast('已重置为初入山海新手存档');
      }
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
    autoEquipBest: () => { const r = AutoEquipSystem.applyAutoBestEquip(save); if (r.changed) { ui.autoEquipGlow = { slots: r.changedSlots.slice(), timer: 0.45, duration: 0.45 }; AudioManager.play('quiver_pickup'); } showToast(r.message); renderFrame(); return r; },
    openTavernForPreview: () => { concludeHuntIfActive(); ui.viewMode = 'camp'; openModal('tavern'); renderFrame(); return { ok: true, modalType: ui.modalType, gameClub: gameClubManager.getState() }; },
    openTavernStage5ForPreview: () => { concludeHuntIfActive(); ui.viewMode = 'camp'; const ts = SaveContract.ensureTavernState(save); if (ts.tickets < 2) ts.tickets = 3; SaveContract.persistSave(save); openModal('tavern', { startStage: 5, freePreviewStart: true }); renderFrame(); return { ok: true, modalType: ui.modalType, stage: ui.tavernSession ? ui.tavernSession.stage : 5 }; },
    openShanhaiChestLockerForPreview: (opts) => {
      concludeHuntIfActive();
      const o = opts || {};
      const demoItems = Array.isArray(o.items) ? o.items : [
        { id: 'leg_houyi_sun_bow', uniqueId: 'leg_houyi_sun_bow', name: '后羿落日弓', qty: 1, rarity: 'unique', kind: 'gear', firstClearStatus: 'first_clear' },
        { id: 'leg_qingqiu_nine_tail_pendant', uniqueId: 'leg_qingqiu_nine_tail_pendant', name: '青丘九尾佩', qty: 1, rarity: 'unique', kind: 'gear' },
        { id: 'bp_twin_star_hxbow', blueprintId: 'bp_twin_star_hxbow', name: '《双星连珠轻弩图》', qty: 1, rarity: 'rare', kind: 'blueprint' },
        { id: 'small_charm', charmId: 'small_charm', name: '山海小符', qty: 1, rarity: 'epic', kind: 'charm' },
        { id: 'herb_snake_gall', materialId: 'herb_snake_gall', name: '蛇胆', qty: 3, rarity: 'magic', kind: 'material' },
        { id: 'meat_boss_prime', materialId: 'meat_boss_prime', name: '首领异兽肉', qty: 2, rarity: 'rare', kind: 'material' },
        { id: 'meat_boar', materialId: 'meat_boar', name: '山猪肉', qty: 6, rarity: 'magic', kind: 'material' },
        { id: 'u_kuafu_armor', uniqueId: 'u_kuafu_armor', name: '夸父逐日猎装', qty: 1, rarity: 'unique', kind: 'gear', firstClearStatus: 'already_claimed', alreadyClaimed: true }
      ];
      openLootLockerOverlay(
        { score: 520, bossDefeated: true, isFirstClear: Boolean(o.isFirstClear) },
        { cols: o.cols || 4, badgeText: o.badgeText || '甲等大捷', items: demoItems }
      );
      const previewLockerMod = getLootLockerModule();
      if (ui.lootLockerSession && previewLockerMod) {
        previewLockerMod.stepLockerSession(ui.lootLockerSession, 0.85);
      }
      renderFrame();
      return {
        ok: true,
        modalType: ui.modalType,
        cols: ui.lootLockerSession ? ui.lootLockerSession.cols : 0,
        itemCount: ui.lootLockerSession ? ui.lootLockerSession.items.length : 0,
        totalCount: ui.lootLockerSession ? ui.lootLockerSession.totalCount : 0,
        layout: ui.lootLockerSession ? ui.lootLockerSession.lastLayout : null,
        gameClub: gameClubManager.getState()
      };
    },
    getLootLockerSnapshot: () => ({
      modalType: ui.modalType,
      session: ui.lootLockerSession ? clonePlainSnapshot(ui.lootLockerSession) : null,
      claimOrbFlight: ui.claimOrbFlight ? { active: true, count: (ui.claimOrbFlight.orbs || []).length } : null,
      gameClub: gameClubManager.getState()
    }),
    triggerNarrativeWhisperForPreview: (cfg) => {
      narrativeDirector.triggerWhisper(cfg || { speakerId: 'shen_qingming', speakerName: '沈清茗', roleTitle: '主线传音', text: '荒神将醒，且看乾坤秘匣启封！' });
      narrativeDirector.update(0.35);
      renderFrame();
      return narrativeDirector.getState();
    },
    triggerDefeatSettlementForPreview: (opts) => {
      const o = opts || {};
      startHuntAct('forest_mist', { stageLevel: 3, directBoss: true });
      const st = huntController.combat;
      if (st && st.boss) {
        const removedPct = typeof o.removedPct === 'number' ? clamp(o.removedPct, 5, 96) : 78;
        st.boss.hp = Math.max(1, Math.round(st.boss.maxHp * (1 - removedPct / 100)));
        st.bossSupplyUsed = st.bossSupplyMax || 2;
      }
      if (st) {
        st.playerHp = 0;
        st.killsCount = Math.max(3, st.killsCount || 0);
        st.score = Math.max(185, st.score || 0);
      }
      const res = huntController.concludeRound();
      renderFrame();
      return {
        ok: true,
        modalType: ui.modalType,
        settlement: clonePlainSnapshot(res && res.settlement),
        campHealth: SaveContract.getCampHealthSnapshot(save)
      };
    },
    triggerCombatSituationsForPreview: (mode) => {
      AssetLoader.loadSingleSubpackage('pkg_loot', canvas);
      portraitSystem.preload(canvas);
      if (ui.viewMode !== 'hunt' || !huntController.isActive()) {
        startHuntAct('forest_mist', { stageLevel: 3, directBoss: true });
      }
      const st = huntController.combat;
      if (st) {
        st.infiniteBaseArrows = false;
        st.arrowsLeft = 4;
        if (!save.materials) save.materials = {};
        if (!save.materials.item_taixu_elixir) save.materials.item_taixu_elixir = 2;
        if (mode === 'focus') {
          st.playerHp = Math.round(st.playerMaxHp * 0.85);
          st.aim.isAiming = true;
          st.aim.chargeRatio = 0.96;
          st.aim.focusHeld = true;
          portraitSystem.setHeroState('focus', 0);
        } else if (mode === 'grit') {
          st.playerHp = Math.round(st.playerMaxHp * 0.24);
          st.aim.isAiming = false;
          st.aim.focusHeld = false;
          portraitSystem.setHeroState('grit', 0);
          portraitSystem.triggerHeroGrit(0.80);
          portraitSystem.triggerGuideCombatWhisper('low_hp', '气血跌破三成！速用凝神缓时避其锋芒！', 1.5);
        } else if (mode === 'warcry') {
          st.playerHp = Math.round(st.playerMaxHp * 0.78);
          st.aim.isAiming = false;
          st.aim.focusHeld = false;
          portraitSystem.triggerHeroWarcry('重甲粉碎！', 1.2);
          portraitSystem.triggerGuideCombatWhisper('boss_telegraph', '【玄铁黑熊王】蓄力大招！速射红圈破招！', 1.5);
        } else if (mode === 'shen_telegraph') {
          st.playerHp = Math.round(st.playerMaxHp * 0.75);
          portraitSystem.triggerGuideCombatWhisper('boss_telegraph', '【玄铁黑熊王】蓄力大招！速射红圈破招！', 1.5);
        }
        portraitSystem.update(0.22);
      }
      renderFrame();
      return {
        ok: true,
        portrait: portraitSystem.getState(),
        huntHudLayout: clonePlainSnapshot(ui.huntHudLayoutDebug)
      };
    },
    getCampHealthSnapshot: (explicitNowMs) => SaveContract.getCampHealthSnapshot(save, explicitNowMs),
    getHuntHudLayoutDebug: () => clonePlainSnapshot(ui.huntHudLayoutDebug),
    triggerCombatEyeCutinForPreview: (reason, label, stepSec) => {
      AssetLoader.loadSingleSubpackage('pkg_loot', canvas);
      portraitSystem.preload(canvas);
      portraitSystem.triggerCombatCutin(reason || 'preview_cutin', label || '凝神破敌');
      if (typeof stepSec === 'number' && stepSec > 0) {
        portraitSystem.update(stepSec);
      }
      renderFrame();
      return { portrait: portraitSystem.getState(), audio: AudioManager.getDebugStatus() };
    },
    getPortraitSystemState: () => portraitSystem.getState(),
    playLayeredSfxForPreview: (preset) => AudioManager.playLayeredSfx(preset || 'break_shatter'),
    grantTavernTestPack: () => { const ts = SaveContract.ensureTavernState(save); ts.tickets = Math.min(30, ts.tickets + 5); [['bp_tavern_magic',2],['bp_tavern_rare_shard',2],['bp_tavern_rare_master',1],['forge_quench_essence',12],['refined_iron',60]].forEach(([k,n]) => { save.materials[k] = (save.materials[k] || 0) + n; }); SaveContract.persistSave(save); showToast('已注入酒肆竹牌×5、图纸、淬火精华×12与精铁×60！'); renderFrame(); return { ok: true, tavern: Object.assign({}, ts) }; },
    getTavernSnapshot: () => ({ state: clonePlainSnapshot(SaveContract.ensureTavernState(save)), session: ui.tavernSession ? clonePlainSnapshot(ui.tavernSession) : null }),
    openSuGuideForPreview: (bossId, reason) => {
      concludeHuntIfActive();
      openSuGuideForTarget(bossId || 'iron_bear_king', reason || '');
      renderFrame();
      return { ok: true, modalType: ui.modalType, category: ui.suGuideCategory, selectedId: ui.suGuideSelectedId };
    },
    startDailyAffixChallenge,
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
      const fallbackBowY = PlatformAdapter.computeHuntHudLayout(
        metrics.safeTop,
        metrics.safeBottom,
        false,
        false,
        st ? st.height : metrics.windowHeight
      ).bowY;
      const bowY = (st && typeof st.bowY === 'number' && st.bowY > 0) ? st.bowY : fallbackBowY;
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
        combatTier: m.combatTier || 'rusher',
        mountType: m.mountType || 'ground',
        meleePhase: m.meleePhase || 'IDLE',
        meleeRenderScale: m.meleeRenderScale || 1.0,
        depthZ: typeof m.depthZ === 'number' ? m.depthZ : 0.4,
        attackPhase: m.attackPhase || 'advance',
        armorHp: m.armorHp || 0,
        armorMaxHp: m.armorMaxHp || 0,
        freezeTimer: m.freezeTimer || 0,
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
        mvpMode: Boolean(ReleaseConfig.MVP_MODE),
        mvpFeatures: clonePlainSnapshot(ReleaseConfig.MVP_FEATURES || {}),
        shopTab: ui.shopTab,
        difficulty: save.difficulty,
        gold: save.gold,
        arrows: save.arrows,
        essence: save.essence || 0,
        refinedIron: Number(save.materials && save.materials.refined_iron) || 0,
        newbieGiftClaimed: save.newbieGiftClaimed === true,
        prologueCompleted: save.prologueCompleted === true,
        rescueVoucher: clonePlainSnapshot(SaveContract.ensureRescueVoucherState(save)),
        recallHooks: clonePlainSnapshot(SaveContract.ensureRecallHooksState(save)),
        dailyAffixChallenge: clonePlainSnapshot(SaveContract.getDailyFixedAffixChallenge(save)),
        gameClub: gameClubManager.getState(),
        tavern: clonePlainSnapshot(SaveContract.ensureTavernState(save)),
        tavernSession: ui.tavernSession ? clonePlainSnapshot({ phase: ui.tavernSession.phase, stage: ui.tavernSession.stage, activeRun: Boolean(ui.tavernSession.activeRun), npcFrames: ui.tavernSession.npcFrames, bubbles: ui.tavernSession.bubbles, lastResult: ui.tavernSession.lastResult }) : null,
        progression: clonePlainSnapshot(CharacterProgression.ensureProgressionState(save)),
        martial: clonePlainSnapshot(MartialArts.ensureMartialState(save)),
        martialSummary: clonePlainSnapshot(MartialArts.computeMartialCombatProfile(save, SaveContract.computeEffectiveStats(save).allMartialLevel || 0)),
        campfirePatrol: clonePlainSnapshot(SaveContract.computeCampfirePatrolPreview(save)),
        autoSmeltCommon: Boolean(save.settings && save.settings.autoSmeltCommon),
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
        equipped: clonePlainSnapshot(save.equipped || {}),
        qiankunStash: Object.assign(
          SaveContract.getQiankunStashSummary(save),
          clonePlainSnapshot(SaveContract.ensureQiankunStashState(save))
        ),
        bagEquipment: (save.bagEquipment || []).map((it) => ({
          instanceId: it.instanceId,
          templateId: it.templateId,
          name: it.name,
          slot: it.slot,
          rarity: it.rarity,
          locked: Boolean(it.locked),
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
        campLayout: clonePlainSnapshot(ui.campLayoutDebug),
        shanhaiSlate: clonePlainSnapshot(ui.shanhaiSlateDebug),
        stashTab: ui.stashTab,
        stashSelected: clonePlainSnapshot(ui.stashSelected),
        potentialTab: ui.potentialTab,
        metrics: clonePlainSnapshot(metrics),
        toast: { text: ui.toast.text || '', timer: ui.toast.timer || 0 },
        hitTargets: ui.hitTargets.map((t) => ({ id: t.id, x: t.x, y: t.y, w: t.w, h: t.h })),
        huntButtons: clonePlainSnapshot(ui.huntButtons),
        combat: st ? {
          actId: st.actCfg.id,
          stageLevel: st.stageLevel || 1,
          isTutorial: Boolean(st.isTutorial),
          isTowerMode: Boolean(st.isTowerMode),
          combatUnlocks: st.combatUnlocks ? clonePlainSnapshot(st.combatUnlocks) : null,
          playerHitbox: st.playerHitbox ? clonePlainSnapshot(st.playerHitbox) : null,
          isGodBowPrologue: Boolean(st.isGodBowPrologue),
          trialBuff: st.trialBuff ? clonePlainSnapshot(st.trialBuff) : null,
          prologueBeamsSpawned: st.prologueBeamsSpawned || 0,
          meleeStatusLabel: st.meleeStatusLabel || '状态安宁',
          activeClawFxCount: (st.meleeSystem && Array.isArray(st.meleeSystem.activeClawFx)) ? st.meleeSystem.activeClawFx.length : 0,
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
          magMax: st.magMax || 6,
          magAmmo: st.magAmmo || 0,
          reloading: Boolean(st.reloading),
          reloadProgress: st.reloadProgress || 0,
          reloadDuration: st.reloadDuration || 1.15,
          perfectReloadBuffShots: st.perfectReloadBuffShots || 0,
          selectedArrowSkill: st.selectedArrowSkill || 'normal',
          ultCooldown: st.ultCooldown || 0,
          warSoul: st.warSoul ? Object.assign({}, st.warSoul) : null,
          autoPatrolUnlocked: Boolean(st.autoPatrolUnlocked),
          autoPatrolEnabled: Boolean(st.autoPatrolEnabled),
          enemyProjectilesCount: (st.enemyProjectiles || []).filter((p) => p && p.active).length,
          screenFxTypes: (st.screenFxList || []).map((f) => f.type),
          combatBalance: st.combatBalance ? clonePlainSnapshot(st.combatBalance) : null,
          telemetry: st.telemetry ? clonePlainSnapshot(st.telemetry) : {},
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
        campHealth: SaveContract.getCampHealthSnapshot(save),
        huntHudLayout: clonePlainSnapshot(ui.huntHudLayoutDebug),
        portraitState: portraitSystem.getState(),
        matrixSave: clonePlainSnapshot(SaveContract.loadMatrixIceCellar())
      };
    },
    destroy: () => {
      running = false;
      cancelUnclaimedLootLocker();
      gameClubManager.dispose();
      PlatformAdapter.cancelFrame(canvas, rafHandle);
      AudioManager.stopAll();
    }
  };
}

const appRuntime = createGameApp();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = appRuntime;
}
