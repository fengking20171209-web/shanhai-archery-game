const PlatformAdapter = require('../../core/PlatformAdapter');
const DataRegistry = require('../../core/DataRegistry');
const ReleaseConfig = require('../../core/ReleaseConfig');
const SaveContract = require('../../core/SaveContract');
const LootEngine = require('../../core/LootEngine');
const Ballistics = require('../../core/Ballistics');
const BossAI = require('../../core/BossAI');
const HuntingRenderer = require('../../core/HuntingRenderer');
const ObjectPool = require('../../core/ObjectPool');
const AudioManager = require('../../core/AudioManager');
const AdGuard = require('../../core/AdGuard');
const AssetManifest = require('../../core/AssetManifest');
const StoryEngine = require('../../core/StoryEngine');
const CampMinigames = require('../../core/CampMinigames');

const SLOT_LABELS = {
  mainHand: '正手弓弩',
  offHand: '副手箭袋/双持',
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
  ring: '玉韘灵戒'
};

const SUBTYPE_LABELS = {
  two_hand_bow: '双手猎弓',
  heavy_crossbow: '双手重弩',
  hand_crossbow: '单手轻弩(可双持)',
  quiver: '副手箭袋',
  chest: '护甲',
  head: '冠胄',
  gloves: '护腕',
  belt: '腰带',
  boots: '战靴',
  amulet: '玉佩',
  armor: '护甲',
  helm: '冠胄',
  ring: '灵戒'
};

const DIFF_LABELS = {
  normal: '凡境·初涉山海',
  nightmare: '劫境·天劫涤荡',
  hell: '绝境·大荒问鼎'
};

function formatStatsLine(stats) {
  if (!stats) return '基础白板';
  const parts = [];
  if (stats.atk) parts.push(`伤害+${stats.atk}`);
  if (stats.armorPen) parts.push(`破甲+${stats.armorPen}`);
  if (stats.extraArrows) parts.push(`羽箭+${stats.extraArrows}`);
  if (stats.weakspotScale) parts.push(`要害+${Math.round(stats.weakspotScale * 100)}%`);
  if (stats.mf) parts.push(`寻宝率+${stats.mf}%`);
  if (stats.bossTimeSave) parts.push(`减扣时${stats.bossTimeSave}秒`);
  if (stats.stayExtend) parts.push(`停留+${Math.round(stats.stayExtend * 100)}%`);
  return parts.length > 0 ? parts.join(' · ') : '朴实无华';
}

function formatMatrixRowView(row) {
  const rawIso = String((row && row.updatedAt) || '');
  const datePart = rawIso.slice(0, 10);
  const timePart = rawIso.slice(11, 16);
  return {
    itemId: row.itemId,
    name: row.name,
    qty: row.qty,
    rarity: row.rarity || 'common',
    sourceLabel: row.sourceGame === 'shanhai_archery' ? '山海猎魂录' : '国风矩阵',
    updatedLabel: datePart && timePart ? `${datePart} ${timePart}` : datePart
  };
}

function showToast(title) {
  if (PlatformAdapter.hasWx() && typeof wx.showToast === 'function') {
    wx.showToast({ title: String(title).slice(0, 64), icon: 'none', duration: 1900 });
  }
}

Page({
  data: {
    version: ReleaseConfig.VERSION,
    safeTop: 48,
    safeBottom: 0,
    capsuleRightReserve: 92,
    campBottomPadPx: 24,
    hudWindVaneY: 96,
    hudWindReservePx: 44,
    hudAssistBannerTop: 124,
    hudBottomPx: 16,
    hudRefillBottomPx: 100,
    muted: false,
    viewMode: 'camp',
    modalType: '',
    shopTab: 'meats',

    scenes: {},
    equipmentSeed: {},
    dialogues: {},

    save: {},
    stats: {},
    activeHero: {},
    difficultyLabel: DIFF_LABELS.normal,
    hasSealedGear: false,

    meatInventoryList: [],
    herbInventoryList: [],
    baitInventoryList: [],
    iceCellarList: [],
    riverBaitMatrixList: [],
    jerkyRecipeViewList: [],
    baitRecipeViewList: [],
    equippedViewList: [],
    bagViewList: [],
    blueprintViewList: [],
    rosterViewList: [],

    herbBookIdx: 0,
    currentHerbEntry: {},
    pendingUniqueSalvage: null,

    teaQuiz: {
      active: false,
      stepIndex: 0,
      timeLeft: 15,
      questions: [],
      currentQ: {}
    },

    freeAssistMode: true,
    freeAssistLeft: 3,
    freeAssistMax: 3,
    vendorPortraits: {},

    heroAssistBanner: {
      visible: false,
      heroName: '陆轻舟',
      quoteText: '',
      quotaText: '',
      artKey: 'lu_qingzhou',
      hasArt: false,
      artPath: '',
      sealText: '轻舟',
      sealColor: '#63b3ed'
    },

    // 猎场 HUD 轻量状态（低频节流刷新，保证 60FPS 满帧）
    hudActName: '',
    hudTimeLeft: '60.0',
    hudScore: 0,
    hudArrowsLeft: 0,
    hudQi: 100,
    hudQiPct: 100,
    hudFocusActive: false,
    hudBanner: '',
    hudShake: false,
    hudBoss: { active: false, rankLabel: '镇关首领', name: '', hp: 0, maxHp: 1, hpPct: 100 },
    outOfArrowsPrompt: false,

    settlement: {},
    activeEncounter: null,
    activeBonfire: null,
    activeBondStory: null,
    armoryViewList: [],

    // 三大国风养成小游戏与山海兽谱视图状态
    forgeAffixChoice: 'armorPen',
    forgeMinigame: { active: false },
    dissectableList: [],
    dissectMinigame: { active: false },
    teaBrewMinigame: { active: false },
    bestiaryViewList: [],
    bestiaryUnlockedCount: 0,
    bestiaryPuzzle: { active: false }
  },

  onLoad() {
    const app = getApp();
    const saveState = (app && app.globalData && app.globalData.saveState) || SaveContract.loadSave();
    this._save = saveState;
    this._allData = DataRegistry.getAllData();
    this._teaTimer = null;
    this._huntLoopId = null;
    this._canvasNode = null;
    this._ctx = null;
    this._combat = null;
    this._isConcludingHunt = false;
    this._lastHudBossActive = false;
    this._lastHudHasBanner = false;
    this._landedScratch = [];
    this.lastTickAt = Date.now();
    this._lastTickMs = this.lastTickAt;
    this._minigameLastTickAt = 0;
    this._teaQuizLastTickAt = 0;
    this._teaQuizRemainSec = 0;
    this._pausedByHide = false;

    AudioManager.init(saveState.settings && saveState.settings.muted);
    const layoutFields = this.computeLayoutPatch(true);
    this.setData(Object.assign(layoutFields, {
      muted: AudioManager.isMuted(),
      scenes: this._allData.scenes,
      equipmentSeed: this._allData.equipment,
      dialogues: this._allData.dialogues,
      modalType: saveState.onboardingSeen ? '' : 'onboarding'
    }));
    PlatformAdapter.enforceStatusBarStyle();
    this.refreshCampViewModel();
  },

  onReady() {
    this.syncLayoutMetrics(false);
    PlatformAdapter.enforceStatusBarStyle();
  },

  computeLayoutPatch(preferAppCache) {
    const app = typeof getApp === 'function' ? getApp() : null;
    const fresh = PlatformAdapter.getSystemMetrics();
    const base = (preferAppCache && app && app.globalData && app.globalData.metrics)
      ? Object.assign({}, fresh, app.globalData.metrics)
      : fresh;
    this._metrics = base;
    if (app && app.globalData) app.globalData.metrics = base;
    const safeTop = Number(base.safeTop) || 48;
    const safeBottom = Number(base.safeBottom) || 0;
    const capsuleRightReserve = Number(base.capsuleRightReserve) || 92;
    const hl = PlatformAdapter.computeHuntHudLayout(
      safeTop,
      safeBottom,
      Boolean(this.data.hudBoss && this.data.hudBoss.active),
      Boolean(this.data.hudBanner)
    );
    return {
      safeTop,
      safeBottom,
      capsuleRightReserve,
      campBottomPadPx: Math.max(24, safeBottom + 24),
      hudWindVaneY: hl.windVaneY,
      hudWindReservePx: hl.windReservePx,
      hudAssistBannerTop: hl.assistBannerTop,
      hudBottomPx: hl.bottomHudPx,
      hudRefillBottomPx: hl.refillBottomPx
    };
  },

  syncLayoutMetrics(preferAppCache) {
    const next = this.computeLayoutPatch(preferAppCache);
    const patch = {};
    const keys = Object.keys(next);
    for (let i = 0; i < keys.length; i += 1) {
      if (this.data[keys[i]] !== next[keys[i]]) patch[keys[i]] = next[keys[i]];
    }
    if (Object.keys(patch).length > 0) this.setData(patch);
    return this._metrics;
  },

  onUnload() {
    this.stopHuntLoop();
    this.clearTeaQuizTimer();
    this.clearAssistBannerTimer();
    this.clearCampMinigameTimer();
    this._combat = null;
    if (this._save) {
      SaveContract.refundInFlightArrows(this._save);
    }
  },

  onHide() {
    this._pausedByHide = true;
    this.pauseHuntLoop();
    if (this._combat) {
      const st = this._combat;
      if (st.aim) {
        st.aim.isAiming = false;
        st.aim.touchId = null;
        st.aim.drawElapsed = 0;
        st.aim.chargeRatio = 0;
        st.aim.focusHeld = false;
      }
      this._focusToggleLocked = false;
      this._focusTouchDownMs = 0;
      if (this.data.hudFocusActive) {
        this.setData({ hudFocusActive: false });
      }
    }
    this.clearTeaQuizTimer();
    this.clearAssistBannerTimer();
    this.clearCampMinigameTimer();
    if (this.data.heroAssistBanner && this.data.heroAssistBanner.visible) {
      this.setData({ 'heroAssistBanner.visible': false });
    }
  },

  onShow() {
    const now = Date.now();
    this.lastTickAt = now;
    this._lastTickMs = now;

    this.syncLayoutMetrics(false);
    PlatformAdapter.enforceStatusBarStyle();
    const currentMuted = AudioManager.isMuted();
    if (this.data.muted !== currentMuted) {
      this.setData({ muted: currentMuted });
    }

    if (this.data.viewMode === 'hunt' && this._combat && this._huntLoopId === null) {
      if (this._canvasNode && this._ctx) {
        this.scheduleNextHuntFrame();
      } else if (this._pausedByHide) {
        this.bindHuntCanvasAndStart();
      }
    }

    if (!this._minigameTimer) {
      if (this._forgeState && this._forgeState.active && this.data.forgeMinigame && this.data.forgeMinigame.active) {
        this.runForgeMinigameLoop();
      } else if (this._dissectState && this._dissectState.active && this.data.dissectMinigame && this.data.dissectMinigame.active) {
        this.runDissectMinigameLoop();
      } else if (this._teaBrewState && this._teaBrewState.active && this.data.teaBrewMinigame && this.data.teaBrewMinigame.active) {
        this.runTeaBrewMinigameLoop();
      }
    }

    if (!this._teaTimer && this.data.teaQuiz && this.data.teaQuiz.active && this._teaQuizRemainSec > 0) {
      this.runTeaQuizLoop();
    }

    this._pausedByHide = false;
  },

  clearCampMinigameTimer() {
    if (this._minigameTimer) {
      clearInterval(this._minigameTimer);
      this._minigameTimer = null;
    }
  },

  clearAssistBannerTimer() {
    if (this._assistBannerTimer) {
      clearTimeout(this._assistBannerTimer);
      this._assistBannerTimer = null;
    }
  },

  triggerHeroAssistBanner(heroKey, quoteText, quotaText) {
    this.clearAssistBannerTimer();
    const meta = AssetManifest.getPortraitRenderMeta(heroKey || 'lu_qingzhou');
    this.setData({
      heroAssistBanner: {
        visible: true,
        heroName: meta.name,
        quoteText: quoteText || '侠客仗义掷箭十八支助战！',
        quotaText: quotaText || '',
        artKey: meta.artKey,
        hasArt: meta.hasArt,
        artPath: meta.artPath,
        sealText: meta.sealText,
        sealColor: meta.sealColor
      }
    });
    this._assistBannerTimer = setTimeout(() => {
      this._assistBannerTimer = null;
      this.setData({ 'heroAssistBanner.visible': false });
    }, 1800);
  },

  onArtLoadError(e) {
    const key = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.artkey;
    if (key) {
      AssetManifest.markAssetFailed(key);
      this.refreshCampViewModel();
    }
  },

  refreshCampViewModel() {
    const save = this._save;
    const stats = SaveContract.computeEffectiveStats(save);
    stats.weakspotPct = Math.round((stats.weakspotScale || 0) * 100);

    const chars = this._allData.characters.characters || [];
    const rawActiveHero = chars.find((c) => c.id === save.heroId) || chars[0];
    const activeHero = Object.assign({}, rawActiveHero, {
      artMeta: AssetManifest.getPortraitRenderMeta(rawActiveHero ? rawActiveHero.id : 'hero_hunter')
    });

    const vendorPortraits = {
      zheng_paoding: AssetManifest.getPortraitRenderMeta('zheng_paoding'),
      su_yueniang: AssetManifest.getPortraitRenderMeta('su_yueniang'),
      shen_qingming: AssetManifest.getPortraitRenderMeta('shen_qingming'),
      bai_zhi: AssetManifest.getPortraitRenderMeta('bai_zhi'),
      tieshou_laohu: AssetManifest.getPortraitRenderMeta('tieshou_laohu'),
      river_fisher: AssetManifest.getPortraitRenderMeta('river_fisher'),
      lu_qingzhou: AssetManifest.getPortraitRenderMeta('lu_qingzhou')
    };

    const prices = this._allData.equipment.lootPrices || {};
    const meatInventoryList = [];
    const herbInventoryList = [];
    const baitInventoryList = [];
    const matKeys = Object.keys(save.materials || {});
    for (let i = 0; i < matKeys.length; i += 1) {
      const k = matKeys[i];
      const qty = Number(save.materials[k]) || 0;
      const cfg = prices[k];
      if (qty <= 0 || !cfg) continue;
      if (cfg.category === 'meat') {
        meatInventoryList.push({
          id: k,
          name: cfg.name,
          qty,
          sellPrice: cfg.sellPrice,
          totalPrice: qty * cfg.sellPrice
        });
      } else if (cfg.category === 'herb') {
        herbInventoryList.push({
          id: k,
          name: cfg.name,
          qty,
          sellPrice: cfg.sellPrice,
          qiCapBonus: cfg.qiCapBonus,
          desc: cfg.desc
        });
      } else if (cfg.category === 'bait') {
        baitInventoryList.push({
          id: k,
          name: cfg.name,
          qty,
          rarity: cfg.rarity || 'magic',
          desc: cfg.desc
        });
      }
    }

    const rawMatrix = SaveContract.loadMatrixIceCellar();
    const iceCellarList = [];
    const riverBaitMatrixList = [];
    for (let i = 0; i < rawMatrix.length; i += 1) {
      const r = rawMatrix[i];
      const pCfg = prices[r.itemId];
      if (pCfg && pCfg.category === 'bait') {
        riverBaitMatrixList.push(formatMatrixRowView(r));
      } else {
        iceCellarList.push(formatMatrixRowView(r));
      }
    }

    const fisheryCfg = (this._allData.dialogues && this._allData.dialogues.riverFisherFishery) || {};
    const jerkyRecipeViewList = (fisheryCfg.jerkyRecipes || []).map((jr) => {
      const ownedQty = Number(save.materials[jr.costItemId]) || 0;
      return Object.assign({}, jr, {
        ownedQty,
        canExchange: ownedQty >= jr.costQty
      });
    });
    const baitRecipeViewList = (fisheryCfg.baitRecipes || []).map((br) => {
      const ownedQty = Number(save.materials[br.costItemId]) || 0;
      return Object.assign({}, br, {
        ownedQty,
        canCraft: ownedQty >= br.costQty
      });
    });

    let hasSealedGear = false;
    const equippedViewList = SaveContract.EQUIPMENT_SLOTS.map((slot) => {
      const st = stats.slotStates[slot] || { item: null, sealed: false };
      if (st.sealed) hasSealedGear = true;
      return {
        slot,
        slotLabel: SLOT_LABELS[slot],
        gear: st.item,
        sealed: st.sealed,
        statsText: st.item ? formatStatsLine(st.item.stats) : ''
      };
    });
    if (save.difficulty === 'normal' && ((save.charms.smallEquipped.length + save.charms.largeEquipped.length) > 0)) {
      hasSealedGear = true;
    }

    const mainGear = save.equipped.mainHand;
    const canDualNow = Boolean(mainGear && mainGear.subType === 'hand_crossbow');
    const bagViewList = (save.bagEquipment || []).map((eq) => ({
      instanceId: eq.instanceId,
      name: eq.name,
      rarity: eq.rarity,
      subType: eq.subType,
      subTypeLabel: SUBTYPE_LABELS[eq.subType] || eq.slot,
      statsText: formatStatsLine(eq.stats),
      lore: eq.lore || '',
      temperedOnce: Boolean(eq.temperedOnce),
      canDualOffhand: canDualNow && eq.subType === 'hand_crossbow'
    }));

    const blueprintViewList = (this._allData.equipment.blueprints || []).map((bp) => ({
      blueprintId: bp.blueprintId,
      name: bp.name,
      essenceCost: bp.essenceCost,
      goldCost: SaveContract.getEffectiveBlueprintGoldCost(save, bp.goldCost),
      rawGoldCost: bp.goldCost,
      craftedItem: bp.craftedItem,
      unlocked: (save.unlockedBlueprints || []).includes(bp.blueprintId)
    }));

    const armoryDisc = stats.armoryDiscount || 0;
    const armoryViewList = (this._allData.equipment.armoryShop || []).map((ar) => ({
      id: ar.id,
      name: ar.name,
      rarity: ar.rarity,
      desc: ar.desc,
      price: Math.max(1, Math.round(ar.price * (1 - armoryDisc)))
    }));

    const greetings = this._allData.dialogues.campGreetings || {};
    const rosterViewList = chars.map((c) => {
      const bond = StoryEngine.getCharacterBondView(save, c.id);
      return {
        id: c.id,
        name: c.name,
        title: c.title,
        group: c.group,
        building: c.building,
        themeColor: c.themeColor,
        bio: c.bio,
        quote: (greetings[c.id] && greetings[c.id].quote) || '',
        btnText: (greetings[c.id] && greetings[c.id].btn) || '拜访请教',
        artMeta: AssetManifest.getPortraitRenderMeta(c.id),
        bond
      };
    });

    const entries = this._allData.dialogues.baiZhiHerbarium.entries || [];
    const safeBookIdx = Math.min(entries.length - 1, Math.max(0, this.data.herbBookIdx));
    const assistObj = AdGuard.ensureDailyAssistState(save);
    const dissectableList = CampMinigames.getDissectableList(save);
    const bestiaryViewList = CampMinigames.getBestiaryViewList(save);
    const bestiaryUnlockedCount = bestiaryViewList.filter((b) => b.unlocked).length;

    this.setData({
      save,
      stats,
      activeHero,
      difficultyLabel: DIFF_LABELS[save.difficulty] || DIFF_LABELS.normal,
      hasSealedGear,
      meatInventoryList,
      herbInventoryList,
      baitInventoryList,
      iceCellarList,
      riverBaitMatrixList,
      jerkyRecipeViewList,
      baitRecipeViewList,
      equippedViewList,
      bagViewList,
      blueprintViewList,
      armoryViewList,
      rosterViewList,
      dissectableList,
      bestiaryViewList,
      bestiaryUnlockedCount,
      herbBookIdx: safeBookIdx,
      currentHerbEntry: entries[safeBookIdx] || {},
      vendorPortraits,
      freeAssistMode: AdGuard.isUsingFreeHeroAssist(),
      freeAssistLeft: AdGuard.getRemainingFreeAssists(save),
      freeAssistMax: assistObj.maxCount || ReleaseConfig.DAILY_FREE_ASSIST_MAX
    });
  },

  // ==================== 营地基础操作 ====================
  onToggleMute() {
    const muted = AudioManager.toggleMute();
    this._save.settings.muted = muted;
    SaveContract.persistSave(this._save);
    this.setData({ muted });
    showToast(muted ? '已开启静音' : '猎场音效已开启');
  },

  onOpenOnboarding() {
    this.setData({ modalType: 'onboarding' });
  },

  onCloseOnboarding() {
    this._save.onboardingSeen = true;
    SaveContract.persistSave(this._save);
    this.setData({ modalType: '' });
  },

  onToggleHero() {
    this._save.heroId = this._save.heroId === 'hero_hunter' ? 'heroine_archer' : 'hero_hunter';
    SaveContract.persistSave(this._save);
    this.refreshCampViewModel();
    showToast(`已切换主角：${this.data.activeHero.name}`);
  },

  onSelectDifficulty(e) {
    const diff = e.currentTarget.dataset.diff;
    SaveContract.setDifficulty(this._save, diff);
    this.refreshCampViewModel();
    if (diff === 'normal') {
      showToast('已切至凡尘境：非白装词缀与护身符暂时封印保留');
    } else if (diff === 'nightmare') {
      showToast('凶兽境开启：老胡铁匠铺、护身符专袋与终极首领试炼已解锁！');
    } else {
      showToast('荒神境开启：暗金掉率提升，且灵符必掷高段位词缀！');
    }
  },

  onOpenModal(e) {
    const modal = e.currentTarget.dataset.modal;
    this.clearTeaQuizTimer();
    this.clearCampMinigameTimer();
    this._forgeState = null;
    this._dissectState = null;
    this._teaBrewState = null;
    this._teaQuizRemainSec = 0;
    this.setData({
      modalType: modal,
      pendingUniqueSalvage: null,
      'teaQuiz.active': false,
      forgeMinigame: { active: false },
      dissectMinigame: { active: false },
      teaBrewMinigame: { active: false },
      bestiaryPuzzle: { active: false }
    });
    this.refreshCampViewModel();
  },

  onCloseModal() {
    this.clearTeaQuizTimer();
    this.clearCampMinigameTimer();
    this._forgeState = null;
    this._dissectState = null;
    this._teaBrewState = null;
    this._teaQuizRemainSec = 0;
    this.setData({
      modalType: '',
      pendingUniqueSalvage: null,
      'teaQuiz.active': false,
      forgeMinigame: { active: false },
      dissectMinigame: { active: false },
      teaBrewMinigame: { active: false },
      bestiaryPuzzle: { active: false }
    });
  },

  // ==================== 杂货铺、药篓、冰窖、行囊、铁匠铺 ====================
  onSwitchShopTab(e) {
    this.setData({ shopTab: e.currentTarget.dataset.tab });
  },

  onSellAllMeats() {
    const res = SaveContract.sellAllMeats(this._save);
    this.refreshCampViewModel();
    if (res.soldCount > 0) {
      AudioManager.play('hit_crit');
      showToast(`郑庖丁收购 ${res.soldCount} 份野味，得 ${res.earned} 猎金！`);
    } else {
      showToast('暂无可出售的野味肉类');
    }
  },

  onHerbDecision(e) {
    const { id, mode } = e.currentTarget.dataset;
    const res = SaveContract.useOrSellHerb(this._save, id, mode);
    this.refreshCampViewModel();
    showToast(res.message);
  },

  onBuySupply(e) {
    const id = e.currentTarget.dataset.id;
    const item = (this._allData.equipment.shopSupplies || []).find((s) => s.id === id);
    if (!item) return;
    if (this._save.gold < item.price) {
      showToast(`猎金不足（需 ${item.price} 猎金）`);
      return;
    }
    this._save.gold -= item.price;
    if (item.type === 'consumable_arrows') {
      this._save.arrows += item.arrowsAdd;
      SaveContract.persistSave(this._save);
      this.refreshCampViewModel();
      showToast(`已添置羽箭 +${item.arrowsAdd}！`);
      return;
    }
    const bagRes = SaveContract.addEquipmentToBag(this._save, {
      instanceId: `shop_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
      templateId: item.id,
      name: item.name,
      slot: item.slot,
      subType: item.subType,
      rarity: item.rarity,
      stats: Object.assign({}, item.stats)
    });
    SaveContract.persistSave(this._save);
    this.refreshCampViewModel();
    showToast(bagRes.notice ? `购入【${item.name}】（${bagRes.notice}）` : `购入【${item.name}】，已放入随身行囊！`);
  },

  onBuyArmoryItem(e) {
    if (this._save.difficulty === 'normal') return;
    const id = e.currentTarget.dataset.id;
    const item = (this._allData.equipment.armoryShop || []).find((a) => a.id === id);
    if (!item) return;
    const effStats = SaveContract.computeEffectiveStats(this._save);
    const effPrice = Math.max(1, Math.round(item.price * (1 - (effStats.armoryDiscount || 0))));
    if (this._save.gold < effPrice) {
      showToast(`猎金不足（需 ${effPrice} 猎金）`);
      return;
    }
    this._save.gold -= effPrice;
    const bagRes = SaveContract.addEquipmentToBag(this._save, {
      instanceId: `armory_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
      templateId: item.id,
      name: item.name,
      slot: item.slot,
      subType: item.subType,
      rarity: item.rarity,
      stats: Object.assign({}, item.stats)
    });
    SaveContract.persistSave(this._save);
    this.refreshCampViewModel();
    AudioManager.play('hit_crit');
    showToast(bagRes.notice ? `陆轻舟交付【${item.name}】（${bagRes.notice}）` : `陆轻舟交付【${item.name}】，已入行囊！`);
  },

  onQuickBuyArrows() {
    if (this._save.gold < 30) {
      showToast('猎金不足30，可先卖肉或请侠客免费援手补箭');
      return;
    }
    this._save.gold -= 30;
    this._save.arrows += 20;
    SaveContract.persistSave(this._save);
    this.refreshCampViewModel();
    showToast('补充精制羽箭 +20！');
  },

  onCampHeroAssistArrows() {
    AdGuard.requestRewardedAction(
      this._save,
      '出猎羽箭支援',
      (res) => {
        this._save.arrows += 16;
        SaveContract.persistSave(this._save);
        this.refreshCampViewModel();
        showToast(res.message);
      },
      (errMsg) => showToast(errMsg)
    );
  },

  onDepositAllToCellar() {
    const res = SaveContract.depositMeatsToIceCellar(this._save);
    this.refreshCampViewModel();
    if (res.movedTotal > 0) {
      showToast(`已将 ${res.movedTotal} 份山珍封存入苏月娘御膳冰窖！`);
    } else {
      showToast('行囊中暂无可封存的野味肉品');
    }
  },

  onEquipBagItem(e) {
    const { id, off } = e.currentTarget.dataset;
    const res = SaveContract.equipFromBag(this._save, id, off === '1');
    this.refreshCampViewModel();
    if (res.ok) {
      showToast(`已披挂【${res.item.name}】`);
    } else {
      showToast(res.reason);
    }
  },

  onUnequipSlot(e) {
    const slot = e.currentTarget.dataset.slot;
    if (!SaveContract.unequipSlot(this._save, slot)) {
      showToast('随身行囊已满，请先熔炼闲置器械');
      return;
    }
    this.refreshCampViewModel();
    showToast('已卸下放入随身行囊');
  },

  onEquipCharm(e) {
    const res = SaveContract.equipCharmFromStash(this._save, e.currentTarget.dataset.id);
    this.refreshCampViewModel();
    showToast(res.message);
  },

  onUnequipCharm(e) {
    if (!SaveContract.unequipCharm(this._save, e.currentTarget.dataset.id)) {
      showToast('灵符备用袋已满，请先整理灵符');
      return;
    }
    this.refreshCampViewModel();
    showToast('护身符已收回备用袋');
  },

  onRequestSalvageItem(e) {
    const id = e.currentTarget.dataset.id;
    const target = (this._save.bagEquipment || []).find((it) => it.instanceId === id);
    if (!target) return;
    if (target.rarity === 'unique') {
      this.setData({ pendingUniqueSalvage: target });
      return;
    }
    const res = SaveContract.salvageBagEquipment(this._save, id);
    this.refreshCampViewModel();
    showToast(res.message);
  },

  onConfirmUniqueSalvage() {
    const pending = this.data.pendingUniqueSalvage;
    if (!pending) return;
    const res = SaveContract.salvageBagEquipment(this._save, pending.instanceId);
    this.setData({ pendingUniqueSalvage: null });
    this.refreshCampViewModel();
    showToast(res.message);
  },

  onCancelUniqueSalvage() {
    this.setData({ pendingUniqueSalvage: null });
  },

  onCraftBlueprint(e) {
    const bpId = e.currentTarget.dataset.id;
    const bp = (this._allData.equipment.blueprints || []).find((b) => b.blueprintId === bpId);
    if (!bp) return;
    const effGold = SaveContract.getEffectiveBlueprintGoldCost(this._save, bp.goldCost);
    if ((this._save.essence || 0) < bp.essenceCost || this._save.gold < effGold) {
      const failRes = SaveContract.craftFromBlueprint(this._save, bpId);
      showToast(failRes.message);
      return;
    }
    this.startForgeMinigameSession(bpId, 'blueprint');
  },

  onStartTemperBagGear(e) {
    const instId = e.currentTarget.dataset.id;
    const target = (this._save.bagEquipment || []).find((it) => it.instanceId === instId);
    if (!target) return;
    if (target.temperedOnce) {
      showToast('该器械已淬炼过百炼词缀');
      return;
    }
    if ((this._save.essence || 0) < 1 || this._save.gold < 20) {
      showToast('精炼需玄铁精粹×1与20猎金');
      return;
    }
    this.startForgeMinigameSession(instId, 'temper');
  },

  onSelectForgeAffix(e) {
    const key = e.currentTarget.dataset.affix || 'armorPen';
    this.setData({ forgeAffixChoice: key });
    if (this._forgeState && this._forgeState.active) {
      this._forgeState.affixKey = key;
    }
  },

  startForgeMinigameSession(targetId, mode) {
    this.clearCampMinigameTimer();
    this._forgeState = CampMinigames.createForgeGame(targetId, this.data.forgeAffixChoice, mode);
    this.setData({ forgeMinigame: Object.assign({}, this._forgeState) });
    this.runForgeMinigameLoop();
  },

  runForgeMinigameLoop() {
    this.clearCampMinigameTimer();
    this._minigameLastTickAt = Date.now();
    this._minigameTimer = setInterval(() => {
      if (!this._forgeState || !this._forgeState.active) {
        this.clearCampMinigameTimer();
        return;
      }
      const now = Date.now();
      const dtSec = Math.max(0.001, (now - (this._minigameLastTickAt || now)) / 1000);
      this._minigameLastTickAt = now;
      CampMinigames.stepForgeGame(this._forgeState, dtSec);
      this.setData({ 'forgeMinigame.cursor': Math.round(this._forgeState.cursor) });
    }, 60);
  },

  onStrikeForgeHammer() {
    if (!this._forgeState || !this._forgeState.active) return;
    AudioManager.play('hit_meat');
    const out = CampMinigames.strikeForgeHammer(this._forgeState);
    if (out.completed) {
      this.finishForgeMinigameWithMeta(out);
    } else {
      this.setData({ forgeMinigame: Object.assign({}, this._forgeState) });
    }
  },

  onSkipForgeMinigame() {
    if (!this._forgeState) return;
    const out = CampMinigames.skipForgeGame(this._forgeState);
    this.finishForgeMinigameWithMeta(out);
  },

  finishForgeMinigameWithMeta(forgedMeta) {
    this.clearCampMinigameTimer();
    const mode = forgedMeta.mode;
    const targetId = forgedMeta.targetId;
    this._forgeState = null;
    let res = null;
    if (mode === 'temper') {
      res = CampMinigames.temperBagEquipment(this._save, targetId, forgedMeta);
    } else {
      res = SaveContract.craftFromBlueprint(this._save, targetId, forgedMeta);
    }
    this.setData({ forgeMinigame: { active: false } });
    this.refreshCampViewModel();
    if (res && res.ok) {
      AudioManager.play(forgedMeta.grade === 'master' ? 'sky_beam' : 'hit_crit');
      showToast(`${forgedMeta.summaryText} ${res.message}`);
    } else if (res) {
      showToast(res.message);
    }
  },

  // ==================== 庖丁解兽、文武煎茶、山海兽谱九宫格 ====================
  onStartDissectMinigame(e) {
    const meatId = e.currentTarget.dataset.id;
    if (!meatId || (this._save.materials[meatId] || 0) <= 0) return;
    this.clearCampMinigameTimer();
    this._dissectState = CampMinigames.createDissectGame(meatId);
    this.setData({
      dissectMinigame: Object.assign({}, this._dissectState, {
        timeLeft: this._dissectState.timeLeft.toFixed(1)
      })
    });
    this.runDissectMinigameLoop();
  },

  runDissectMinigameLoop() {
    this.clearCampMinigameTimer();
    this._minigameLastTickAt = Date.now();
    this._minigameTimer = setInterval(() => {
      if (!this._dissectState || !this._dissectState.active) {
        this.clearCampMinigameTimer();
        return;
      }
      const now = Date.now();
      const dtSec = Math.max(0.001, (now - (this._minigameLastTickAt || now)) / 1000);
      this._minigameLastTickAt = now;
      CampMinigames.stepDissectGame(this._dissectState, dtSec);
      if (this._dissectState.completed) {
        this.finishDissectMinigame(false);
      } else {
        this.setData({ 'dissectMinigame.timeLeft': this._dissectState.timeLeft.toFixed(1) });
      }
    }, 100);
  },

  onTapDissectNode(e) {
    if (!this._dissectState || !this._dissectState.active) return;
    const ord = Number(e.currentTarget.dataset.order) || 0;
    const res = CampMinigames.tapDissectNode(this._dissectState, ord);
    if (!res.ok) {
      if (res.wrongOrder) {
        showToast(`请按筋骨气门顺序先点第${this._dissectState.nextOrder}处！`);
      }
      return;
    }
    AudioManager.play('hit_crit');
    if (res.completed) {
      this.finishDissectMinigame(false);
    } else {
      this.setData({
        dissectMinigame: Object.assign({}, this._dissectState, {
          timeLeft: this._dissectState.timeLeft.toFixed(1)
        })
      });
    }
  },

  onSkipDissectMinigame() {
    if (!this._dissectState) return;
    this.finishDissectMinigame(true);
  },

  finishDissectMinigame(skipped) {
    this.clearCampMinigameTimer();
    const g = this._dissectState;
    this._dissectState = null;
    if (!g) return;
    const out = CampMinigames.applyDissectOutcome(this._save, g, Boolean(skipped));
    this.setData({ dissectMinigame: { active: false } });
    this.refreshCampViewModel();
    if (out.ok) {
      AudioManager.play(out.gradeLabel === '游刃有余' ? 'sky_beam' : 'hit_crit');
    }
    showToast(out.message);
  },

  onStartWenwuTeaBrew() {
    if (this._save.gold < 16) {
      showToast('开炉文武煎茶需16猎金');
      return;
    }
    this.clearTeaQuizTimer();
    this.clearCampMinigameTimer();
    this._teaBrewState = CampMinigames.createTeaBrewGame();
    this.setData({
      'teaQuiz.active': false,
      teaBrewMinigame: {
        active: true,
        fireMode: this._teaBrewState.fireMode,
        boilPct: this._teaBrewState.boilPct,
        timeLeft: this._teaBrewState.timeLeft,
        stageKey: this._teaBrewState.stageKey,
        stageTitle: this._teaBrewState.stageTitle,
        stageHint: this._teaBrewState.stageHint,
        completed: false
      }
    });
    this.runTeaBrewMinigameLoop();
  },

  runTeaBrewMinigameLoop() {
    this.clearCampMinigameTimer();
    this._minigameLastTickAt = Date.now();
    this._minigameTimer = setInterval(() => {
      if (!this._teaBrewState || !this._teaBrewState.active) {
        this.clearCampMinigameTimer();
        return;
      }
      const now = Date.now();
      const dtSec = Math.max(0.001, (now - (this._minigameLastTickAt || now)) / 1000);
      this._minigameLastTickAt = now;
      const prevStageKey = this._teaBrewState.stageKey;
      CampMinigames.stepTeaBrewGame(this._teaBrewState, dtSec);
      if (this._teaBrewState.completed) {
        this.finishWenwuTeaBrew(false);
      } else {
        const patch = {
          'teaBrewMinigame.boilPct': this._teaBrewState.boilPct,
          'teaBrewMinigame.timeLeft': this._teaBrewState.timeLeft
        };
        if (this._teaBrewState.stageKey !== prevStageKey) {
          patch['teaBrewMinigame.stageKey'] = this._teaBrewState.stageKey;
          patch['teaBrewMinigame.stageTitle'] = this._teaBrewState.stageTitle;
          patch['teaBrewMinigame.stageHint'] = this._teaBrewState.stageHint;
        }
        this.setData(patch);
      }
    }, 100);
  },

  onToggleTeaFireMode() {
    if (!this._teaBrewState || !this._teaBrewState.active) return;
    CampMinigames.toggleTeaFireMode(this._teaBrewState);
    this.setData({ 'teaBrewMinigame.fireMode': this._teaBrewState.fireMode });
  },

  onLockWenwuTeaSoup() {
    if (!this._teaBrewState) return;
    this.finishWenwuTeaBrew(false);
  },

  onSkipWenwuTeaBrew() {
    if (!this._teaBrewState) return;
    this.finishWenwuTeaBrew(true);
  },

  finishWenwuTeaBrew(skipped) {
    this.clearCampMinigameTimer();
    const g = this._teaBrewState;
    this._teaBrewState = null;
    if (!g) return;

    const out = CampMinigames.finalizeTeaBrew(this._save, g, Boolean(skipped));
    this.setData({ teaBrewMinigame: { active: false } });
    this.refreshCampViewModel();
    if (!out.ok) {
      showToast(out.message);
      return;
    }
    AudioManager.play(out.gradeLabel.indexOf('极品') !== -1 ? 'sky_beam' : 'hit_crit');
    showToast(out.message);
  },

  onOpenBestiaryPuzzle(e) {
    const targetId = e.currentTarget.dataset.id;
    const puz = CampMinigames.createNineGridPuzzle(targetId);
    this._bestiaryPuzzle = puz;
    this.setData({ bestiaryPuzzle: Object.assign({}, puz) });
  },

  onCloseBestiaryPuzzle() {
    this._bestiaryPuzzle = null;
    this.setData({ bestiaryPuzzle: { active: false } });
  },

  onTapNineGridTile(e) {
    if (!this._bestiaryPuzzle || !this._bestiaryPuzzle.active) return;
    const idx = Number(e.currentTarget.dataset.idx);
    CampMinigames.tapNineGridTile(this._bestiaryPuzzle, idx);
    if (this._bestiaryPuzzle.solved) {
      const targetId = this._bestiaryPuzzle.targetId;
      this._bestiaryPuzzle = null;
      const res = CampMinigames.unlockBestiaryEntry(this._save, targetId, 'puzzle_solved');
      this.setData({ bestiaryPuzzle: { active: false } });
      this.refreshCampViewModel();
      if (res.ok) {
        AudioManager.play('sky_beam');
      }
      showToast(res.message);
    } else {
      AudioManager.play('hit_meat');
      this.setData({ bestiaryPuzzle: Object.assign({}, this._bestiaryPuzzle) });
    }
  },

  onInstantUnlockBestiary(e) {
    const targetId = e.currentTarget.dataset.id;
    const res = CampMinigames.unlockBestiaryEntry(this._save, targetId, 'skip_scrolls');
    this._bestiaryPuzzle = null;
    this.setData({ bestiaryPuzzle: { active: false } });
    this.refreshCampViewModel();
    if (res.ok) {
      AudioManager.play('sky_beam');
    }
    showToast(res.message);
  },

  // ==================== 茶馆、药圃本草、五美五杰纯点选 ====================
  onBuyTeaBuff(e) {
    const id = e.currentTarget.dataset.id;
    const tea = (this._allData.dialogues.shenQingmingTeahouse.teaMenu || []).find((t) => t.id === id);
    if (!tea) return;
    if (this._save.gold < tea.cost) {
      showToast(`猎金不足（需 ${tea.cost} 猎金）`);
      return;
    }
    this._save.gold -= tea.cost;
    SaveContract.applyNextRoundBuff(
      this._save,
      Object.assign({ teaId: tea.id, teaName: tea.name, atkBonus: 0 }, tea.effects)
    );
    this.refreshCampViewModel();
    showToast(`清茗奉茶：【${tea.name}】将在下一局生效！`);
  },

  onStartTeaQuiz() {
    this.clearTeaQuizTimer();
    const bank = (this._allData.dialogues.shenQingmingTeahouse.teaQuizBank || []).slice();
    const picked = [];
    while (picked.length < 3 && bank.length > 0) {
      const idx = Math.floor(Math.random() * bank.length);
      picked.push(bank.splice(idx, 1)[0]);
    }
    this._teaQuizRemainSec = 15;
    this.setData({
      teaQuiz: {
        active: true,
        stepIndex: 0,
        timeLeft: 15,
        questions: picked,
        currentQ: picked[0]
      }
    });
    this.runTeaQuizLoop();
  },

  runTeaQuizLoop() {
    this.clearTeaQuizTimer();
    this._teaQuizLastTickAt = Date.now();
    this._teaTimer = setInterval(() => {
      if (!this.data.teaQuiz || !this.data.teaQuiz.active) {
        this.clearTeaQuizTimer();
        return;
      }
      const now = Date.now();
      const dtSec = Math.max(0.001, (now - (this._teaQuizLastTickAt || now)) / 1000);
      this._teaQuizLastTickAt = now;
      this._teaQuizRemainSec = Math.max(0, (this._teaQuizRemainSec || 0) - dtSec);
      if (this._teaQuizRemainSec <= 0) {
        this.clearTeaQuizTimer();
        this.setData({ 'teaQuiz.active': false, 'teaQuiz.timeLeft': 0 });
        showToast('斗茶15秒已到，不妨再试一局！');
        return;
      }
      const dispSec = Math.ceil(this._teaQuizRemainSec);
      if (dispSec !== this.data.teaQuiz.timeLeft) {
        this.setData({ 'teaQuiz.timeLeft': dispSec });
      }
    }, 250);
  },

  onAnswerTeaQuiz(e) {
    const ans = e.currentTarget.dataset.ans;
    const quiz = this.data.teaQuiz;
    if (!quiz.active || !quiz.currentQ) return;

    if (ans !== quiz.currentQ.answer) {
      this.clearTeaQuizTimer();
      this.setData({ 'teaQuiz.active': false });
      showToast('此题略差毫厘，沈清茗笑邀小友再试！');
      return;
    }

    const nextIdx = quiz.stepIndex + 1;
    if (nextIdx >= quiz.questions.length) {
      this.clearTeaQuizTimer();
      const menu = this._allData.dialogues.shenQingmingTeahouse.teaMenu || [];
      const gift = menu[Math.floor(Math.random() * menu.length)];
      SaveContract.applyNextRoundBuff(
        this._save,
        Object.assign({ teaId: gift.id, teaName: `${gift.name}(斗茶赠饮)`, atkBonus: 0 }, gift.effects)
      );
      this.setData({ 'teaQuiz.active': false });
      this.refreshCampViewModel();
      AudioManager.play('sky_beam');
      showToast(`三题全中！获赠免费【${gift.name}】！`);
      return;
    }

    this.setData({
      'teaQuiz.stepIndex': nextIdx,
      'teaQuiz.currentQ': quiz.questions[nextIdx]
    });
  },

  clearTeaQuizTimer() {
    if (this._teaTimer) {
      clearInterval(this._teaTimer);
      this._teaTimer = null;
    }
  },

  onClaimHerbGarden() {
    const res = SaveContract.claimOfflineHerbGarden(this._save);
    this.refreshCampViewModel();
    showToast(res.message);
  },

  onPrevHerbEntry() {
    const entries = this._allData.dialogues.baiZhiHerbarium.entries || [];
    const idx = (this.data.herbBookIdx - 1 + entries.length) % entries.length;
    this.setData({ herbBookIdx: idx, currentHerbEntry: entries[idx] });
  },

  onNextHerbEntry() {
    const entries = this._allData.dialogues.baiZhiHerbarium.entries || [];
    const idx = (this.data.herbBookIdx + 1) % entries.length;
    this.setData({ herbBookIdx: idx, currentHerbEntry: entries[idx] });
  },

  onOpenBondStory(e) {
    const charId = e.currentTarget.dataset.char;
    const bondView = StoryEngine.getCharacterBondView(this._save, charId);
    const artMeta = AssetManifest.getPortraitRenderMeta(charId);
    this.setData({
      modalType: 'bondStory',
      activeBondStory: Object.assign({}, bondView, { artMeta })
    });
  },

  onBackToRoster() {
    this.refreshCampViewModel();
    this.setData({ modalType: 'roster', activeBondStory: null });
  },

  onCordialVisitHero(e) {
    const charId = e.currentTarget.dataset.char;
    const res = StoryEngine.cordialVisitInCamp(this._save, charId);
    SaveContract.persistSave(this._save);
    this.refreshCampViewModel();
    if (res.ok) {
      AudioManager.play(res.bondRes && res.bondRes.leveledUp ? 'sky_beam' : 'hit_crit');
      const bondView = StoryEngine.getCharacterBondView(this._save, charId);
      const artMeta = AssetManifest.getPortraitRenderMeta(charId);
      this.setData({ activeBondStory: Object.assign({}, bondView, { artMeta }) });
    }
    showToast(res.message);
  },

  onPickBonfireOption(e) {
    const bf = this.data.activeBonfire;
    if (!bf) return;
    const idx = Number(e.currentTarget.dataset.idx) || 0;
    const res = StoryEngine.resolveBonfireChoice(this._save, bf.charId, idx);
    SaveContract.persistSave(this._save);
    this.refreshCampViewModel();
    if (res.ok) {
      AudioManager.play(res.condensedCharms && res.condensedCharms.length > 0 ? 'sky_beam' : 'hit_crit');
      showToast(res.message);
    }
    this.setData({ modalType: '', activeBonfire: null });
  },

  onInteractCharacter(e) {
    const charId = e.currentTarget.dataset.char;
    if (charId === 'heroine_archer' || charId === 'hero_hunter') {
      this._save.heroId = charId;
      SaveContract.persistSave(this._save);
      this.refreshCampViewModel();
      showToast(`已切换由【${this.data.activeHero.name}】披挂出战！`);
      return;
    }
    if (charId === 'su_yueniang') {
      this.setData({ modalType: 'shop', shopTab: 'cellar' });
      return;
    }
    if (charId === 'lu_qingzhou') {
      this.setData({ modalType: 'shop', shopTab: 'supplies' });
      return;
    }
    if (charId === 'shen_qingming') {
      this.setData({ modalType: 'teahouse' });
      return;
    }
    if (charId === 'bai_zhi') {
      this.setData({ modalType: 'herbarium' });
      return;
    }
    if (charId === 'tieshou_laohu') {
      if (this._save.difficulty === 'normal') {
        showToast('老胡铁匠铺需在【凶兽境】或【荒神境】开炉');
        return;
      }
      this.setData({ modalType: 'smith' });
      return;
    }
    if (charId === 'river_fisher') {
      this.setData({ modalType: 'fishery' });
      return;
    }
    showToast('已铭记前辈山海狩猎指点！');
  },

  onExchangeFishJerky(e) {
    const id = e.currentTarget.dataset.id;
    const res = SaveContract.exchangeFishJerkyBuff(this._save, id);
    this.refreshCampViewModel();
    if (res.ok) {
      AudioManager.play('hit_crit');
    }
    showToast(res.message);
  },

  onCraftRiverBait(e) {
    const id = e.currentTarget.dataset.id;
    const res = SaveContract.craftAndDepositRiverBait(this._save, id);
    this.refreshCampViewModel();
    if (res.ok) {
      AudioManager.play('sky_beam');
    }
    showToast(res.message);
  },

  onDepositBagBaits() {
    const res = SaveContract.depositBaitsToMatrix(this._save);
    this.refreshCampViewModel();
    if (res.movedTotal > 0) {
      AudioManager.play('sky_beam');
      showToast(`已将 ${res.movedTotal} 份特产钓饵封入古渡鱼篓，直通《黄河古渡垂钓》！`);
    } else {
      showToast('行囊中暂无待封存的特产钓饵');
    }
  },

  onPickComfortOption(e) {
    const idx = Number(e.currentTarget.dataset.idx) || 0;
    const opt = (this._allData.dialogues.suYueniangComfort.options || [])[idx];
    if (opt) {
      this._save.arrows += opt.rewardArrows || 0;
      this._save.gold += opt.rewardGold || 0;
      SaveContract.persistSave(this._save);
      this.refreshCampViewModel();
      showToast(opt.reply);
    }
    this.setData({ modalType: '' });
  },

  onPickEncounterOption(e) {
    const enc = this.data.activeEncounter;
    if (!enc) return;
    const idx = Number(e.currentTarget.dataset.idx) || 0;
    const opt = (enc.options || [])[idx];
    if (opt) {
      let overflowTip = '';
      if (opt.effectType === 'grant_charm_and_gold') {
        const bonusCharm = LootEngine.rollCharmDrop('hell', () => 0.01);
        if (bonusCharm) {
          const chRes = SaveContract.addCharmToStash(this._save, bonusCharm);
          if (chRes.notice) overflowTip = `（${chRes.notice}）`;
        }
        this._save.gold += opt.gold || 60;
      } else if (opt.effectType === 'next_round_mf') {
        SaveContract.applyNextRoundBuff(
          this._save,
          {
            teaId: 'enc_fox_mf',
            teaName: '灵狐吉星(寻宝率+50%)',
            swayMult: 1.0,
            qiRegenBonus: 0,
            critBonus: 0,
            mfBonus: opt.mfBonus || 50,
            atkBonus: 0,
            armorPenBonus: 0
          },
          { skipPersist: true }
        );
      } else if (opt.effectType === 'permanent_qi_cap') {
        this._save.qiCap = (this._save.qiCap || 100) + (opt.qiBonus || 15);
      } else if (opt.effectType === 'next_round_atk_pen') {
        SaveContract.applyNextRoundBuff(
          this._save,
          {
            teaId: 'enc_xiao_edge',
            teaName: '萧寒衣剑意(+20伤/+10破甲)',
            swayMult: 1.0,
            qiRegenBonus: 0,
            critBonus: 0,
            mfBonus: 0,
            atkBonus: opt.atkBonus || 20,
            armorPenBonus: opt.armorPenBonus || 10
          },
          { skipPersist: true }
        );
      } else if (opt.effectType === 'grant_essence_arrows') {
        this._save.essence = (this._save.essence || 0) + (opt.essence || 4);
        this._save.arrows += opt.arrows || 25;
      } else if (opt.effectType === 'grant_gold') {
        this._save.gold += opt.gold || 88;
      }
      SaveContract.persistSave(this._save);
      this.refreshCampViewModel();
      AudioManager.play('sky_beam');
      showToast(`${opt.toast}${overflowTip}`);
    }
    this.setData({ modalType: '', activeEncounter: null });
  },

  // ==================== 60 FPS 三境狩猎主循环与破招实战 ====================
  onStartHuntAct(e) {
    const actId = e.currentTarget.dataset.act;
    const actCfg = (this._allData.scenes.acts || []).find((a) => a.id === actId);
    if (!actCfg) return;

    const effStats = SaveContract.computeEffectiveStats(this._save);
    if (this._save.arrows + effStats.extraArrows <= 0) {
      showToast('羽箭已耗尽！请先购置羽箭或点侠客援手补箭');
      return;
    }

    // 开局预扣基础箭并同步写入 inFlightArrows 在途托管，防止局内落盘或异常中断丢箭
    const bringBase = SaveContract.reserveHuntArrows(this._save, 36);
    const totalRoundArrows = bringBase + effStats.extraArrows;

    const w = this._metrics.windowWidth;
    const h = this._metrics.windowHeight;
    const pools = ObjectPool.createHuntingPools();
    const weatherDots = [];
    const dotCount = actCfg.id === 'snow_peak' ? 42 : 22;
    for (let i = 0; i < dotCount; i += 1) {
      weatherDots.push({
        x: Math.random() * w,
        y: Math.random() * h * 0.85,
        size: 1.5 + Math.random() * 2.2,
        speedY: actCfg.id === 'snow_peak' ? (48 + Math.random() * 46) : (12 + Math.random() * 16),
        alpha: 0.35 + Math.random() * 0.5
      });
    }

    const initWind = actCfg.windRange[0] + Math.random() * (actCfg.windRange[1] - actCfg.windRange[0]);

    this._combat = {
      actCfg,
      playerStats: effStats,
      width: w,
      height: h,
      timeLeft: this._allData.scenes.rules.roundDurationSec || 60,
      score: 0,
      arrowsLeft: totalRoundArrows,
      extraArrowsGranted: effStats.extraArrows,
      qi: effStats.qiCap,
      pools,
      aim: Ballistics.createAimState(w, h),
      env: {
        clock: 0,
        windForce: Math.round(initWind * 100) / 100,
        windTimer: actCfg.windChangeIntervalSec || 5.0,
        weatherDots
      },
      monsters: [],
      spawnTimer: 0.35,
      bossSpawned: false,
      worldBossSpawned: false,
      bossDefeated: false,
      defeatedBossIdList: [],
      boss: null,
      bannerText: `踏入${actCfg.name}：按住拖动拉弓，满150分惊动镇关首领！`,
      bannerTimer: 3.2,
      hudSyncAccum: 0,
      paused: false,
      lootBag: {
        materials: {},
        equipments: [],
        charms: [],
        blueprints: []
      }
    };

    this._isConcludingHunt = false;
    const initHasBanner = Boolean(this._combat.bannerText);
    const startHudLayout = PlatformAdapter.computeHuntHudLayout(
      this.data.safeTop,
      this.data.safeBottom,
      false,
      initHasBanner
    );
    this._lastHudBossActive = false;
    this._lastHudHasBanner = initHasBanner;

    this.setData({
      viewMode: 'hunt',
      modalType: '',
      outOfArrowsPrompt: false,
      'heroAssistBanner.visible': false,
      hudActName: actCfg.name,
      hudTimeLeft: '60.0',
      hudScore: 0,
      hudArrowsLeft: totalRoundArrows,
      hudQi: effStats.qiCap,
      hudQiPct: 100,
      hudFocusActive: false,
      hudBanner: this._combat.bannerText,
      hudBoss: { active: false, rankLabel: '镇关首领', name: '', hp: 0, maxHp: 1, hpPct: 100 },
      hudWindVaneY: startHudLayout.windVaneY,
      hudWindReservePx: startHudLayout.windReservePx,
      hudAssistBannerTop: startHudLayout.assistBannerTop,
      hudBottomPx: startHudLayout.bottomHudPx,
      hudRefillBottomPx: startHudLayout.refillBottomPx
    });

    if (PlatformAdapter.hasWx() && typeof wx.nextTick === 'function') {
      wx.nextTick(() => {
        this.bindHuntCanvasAndStart();
      });
    } else {
      setTimeout(() => {
        this.bindHuntCanvasAndStart();
      }, 16);
    }
  },

  bindHuntCanvasAndStart() {
    if (!PlatformAdapter.hasWx() || typeof wx.createSelectorQuery !== 'function') return;
    const query = wx.createSelectorQuery().in(this);
    query
      .select('#huntCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node || !this._combat) return;
        const canvas = res[0].node;
        const width = res[0].width || this._metrics.windowWidth;
        const height = res[0].height || this._metrics.windowHeight;
        this._combat.width = width;
        this._combat.height = height;
        this._canvasNode = canvas;
        this._ctx = PlatformAdapter.setupCanvas2D(canvas, width, height, this._metrics.dpr);
        const now = Date.now();
        this.lastTickAt = now;
        this._lastTickMs = now;
        this.scheduleNextHuntFrame();
      });
  },

  scheduleNextHuntFrame() {
    if (!this._canvasNode || !this._combat) return;
    this._huntLoopId = PlatformAdapter.requestFrame(this._canvasNode, () => {
      this.tickHuntFrame();
    });
  },

  pauseHuntLoop() {
    if (this._huntLoopId !== null) {
      PlatformAdapter.cancelFrame(this._canvasNode, this._huntLoopId);
      this._huntLoopId = null;
    }
  },

  stopHuntLoop() {
    this.pauseHuntLoop();
    this._canvasNode = null;
    this._ctx = null;
  },

  tickHuntFrame() {
    const st = this._combat;
    if (!st || !this._ctx) return;

    const nowMs = Date.now();
    const prevTick = this.lastTickAt || this._lastTickMs || nowMs;
    const dtReal = Math.min(0.05, Math.max(0.001, (nowMs - prevTick) / 1000));
    this.lastTickAt = nowMs;
    this._lastTickMs = nowMs;

    if (!st.paused) {
      this.updateCombatWorld(st, dtReal);
    }
    this.renderCombatWorld(st);

    if (this.data.viewMode === 'hunt' && this._combat) {
      this.scheduleNextHuntFrame();
    }
  },

  updateCombatWorld(st, dtReal) {
    const rules = this._allData.scenes.rules;

    // 1. 凝神屏息内力消耗与微幅子弹时间计算
    if (st.aim.focusHeld) {
      st.qi -= (rules.focusQiDrainPerSec || 22) * dtReal;
      if (st.qi <= 0) {
        st.qi = 0;
        st.aim.focusHeld = false;
        this.setData({ hudFocusActive: false });
      }
    } else {
      const regen = (rules.naturalQiRegenPerSec || 9) + (st.playerStats.qiRegenBonus || 0);
      st.qi = Math.min(st.playerStats.qiCap, st.qi + regen * dtReal);
    }

    const timeScale = st.aim.focusHeld ? (rules.focusBulletTimeScale || 0.55) : 1.0;
    const dtWorld = dtReal * timeScale;

    st.env.clock += dtWorld;
    st.timeLeft = Math.max(0, st.timeLeft - dtReal);

    // 2. 横风动态演变与天气粒子更新
    st.env.windTimer -= dtReal;
    if (st.env.windTimer <= 0) {
      const wr = st.actCfg.windRange;
      const nextWind = wr[0] + Math.random() * (wr[1] - wr[0]);
      st.env.windForce = Math.round(nextWind * 100) / 100;
      st.env.windTimer = st.actCfg.windChangeIntervalSec || 5.0;
    }

    const dots = st.env.weatherDots;
    for (let i = 0; i < dots.length; i += 1) {
      const d = dots[i];
      d.x += st.env.windForce * 38 * dtWorld;
      d.y += d.speedY * dtWorld;
      if (d.y > st.height * 0.85) d.y = 0;
      if (d.x > st.width) d.x -= st.width;
      if (d.x < 0) d.x += st.width;
    }

    // 3. 更新手指上方 56px 准心与蓄力
    Ballistics.updateAimState(st.aim, dtReal, st.width, st.height, st.playerStats, this.data.safeTop);

    // 4. 刷怪与猎物位移（停留时长受装备猎物停留延长词缀加成）
    st.spawnTimer -= dtWorld;
    const aliveCount = st.monsters.filter((m) => m.alive).length;
    const maxCap = st.boss && st.boss.active ? 2 : (st.actCfg.maxConcurrentMonsters || 5);
    if (st.spawnTimer <= 0 && aliveCount < maxCap) {
      this.spawnMonsterInAct(st);
      st.spawnTimer = st.actCfg.spawnIntervalSec || 1.3;
    }

    for (let i = st.monsters.length - 1; i >= 0; i -= 1) {
      const m = st.monsters[i];
      if (!m.alive) {
        st.monsters.splice(i, 1);
        continue;
      }
      m.elapsed += dtWorld;
      m.animPhase += dtWorld * 7.5;
      m.x += m.dir * m.speed * dtWorld;
      if (m.silhouetteType === 'bird' || m.silhouetteType === 'bifang') {
        m.y = m.baseY + Math.sin(m.animPhase * 0.8) * 10;
      }
      if (m.x < 36) {
        m.x = 36;
        m.dir = 1;
      } else if (m.x > st.width - 36) {
        m.x = st.width - 36;
        m.dir = -1;
      }
      if (m.elapsed >= m.maxStaySec) {
        m.alive = false;
        st.monsters.splice(i, 1);
      }
    }

    // 5. 满 150 分召唤镇关首领；神农幽谷在凶兽境/荒神境下达成高分或已败三王可惊醒第40重【吞天饕餮】
    if (!st.bossSpawned && st.score >= (rules.bossSpawnScore || 150)) {
      const threeKingsDone = BossAI.hasDefeatedThreeKings(
        this._save.statsRecord.defeatedBossIds,
        this._save.statsRecord.bossesDefeated
      );
      if (
        threeKingsDone &&
        BossAI.shouldTriggerTaotie({
          actId: st.actCfg.id,
          difficulty: this._save.difficulty,
          score: st.score,
          defeatedBossIds: this._save.statsRecord.defeatedBossIds,
          bossesDefeatedCount: this._save.statsRecord.bossesDefeated
        })
      ) {
        this.summonWorldBoss(st);
      } else {
        this.summonActBoss(st);
      }
    } else if (
      !st.worldBossSpawned &&
      !(st.boss && st.boss.active) &&
      BossAI.shouldTriggerTaotie({
        actId: st.actCfg.id,
        difficulty: this._save.difficulty,
        score: st.score,
        defeatedBossIds: this._save.statsRecord.defeatedBossIds,
        bossesDefeatedCount: this._save.statsRecord.bossesDefeated
      })
    ) {
      this.summonWorldBoss(st);
    }

    // 6. 推进镇关王状态机与反击震屏打断拉弓
    if (st.boss && st.boss.active) {
      const bossEvent = BossAI.updateBossAI(st.boss, dtWorld, {
        canvasWidth: st.width,
        canvasHeight: st.height,
        aimState: st.aim,
        playerStats: st.playerStats
      });

      if (bossEvent.windImpulse !== null) {
        st.env.windForce = Math.round(bossEvent.windImpulse * 100) / 100;
      }
      if (bossEvent.evadeTriggered) {
        this.spawnFloatText(st, st.boss.x, st.boss.y - 45, '侧滚闪避！', '#ffd166', 15, true);
      }
      if (bossEvent.eventBanner) {
        st.bannerText = bossEvent.eventBanner;
        st.bannerTimer = 2.8;
      }
      if (bossEvent.counterAttackTriggered) {
        // 扑脸/俯冲/飞石未破招：震屏 + 强制打断拉弓 + 扣减剩余时间 4 秒
        st.aim.isAiming = false;
        st.aim.drawElapsed = 0;
        st.aim.chargeRatio = 0;
        st.timeLeft = Math.max(0, st.timeLeft - bossEvent.timePenaltySec);
        PlatformAdapter.vibrateShort('heavy');
        AudioManager.play('boss_roar');
        this.triggerHudShake();
        this.spawnFloatText(st, st.width * 0.5, st.height * 0.42, `震退打断 -${bossEvent.timePenaltySec.toFixed(1)}秒`, '#ff6b57', 18, true);
      }
    }

    // 7. 推进飞箭抛物线（含吞天饕餮二阶段旋涡吸箭偏折）并结算命中
    Ballistics.stepArrows(st.pools.arrowPool, dtWorld, this._landedScratch, st.boss);
    for (let i = 0; i < this._landedScratch.length; i += 1) {
      this.handleSingleArrowImpact(st, this._landedScratch[i]);
    }

    // 8. 更新粒子与飘字对象池生命周期
    const parts = st.pools.particlePool.getActiveList();
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const p = parts[i];
      p.life += dtReal;
      p.x += p.vx * dtReal;
      p.y += p.vy * dtReal;
      p.vy += 120 * dtReal;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        st.pools.particlePool.releaseAt(i);
      }
    }

    const texts = st.pools.floatTextPool.getActiveList();
    for (let i = texts.length - 1; i >= 0; i -= 1) {
      const ft = texts[i];
      ft.life += dtReal;
      ft.y += ft.vy * dtReal;
      if (ft.life >= ft.maxLife) {
        st.pools.floatTextPool.releaseAt(i);
      }
    }

    if (st.bannerTimer > 0) {
      st.bannerTimer = Math.max(0, st.bannerTimer - dtReal);
      if (st.bannerTimer <= 0) {
        st.bannerText = '';
      }
    }

    // 9. 检查羽箭耗尽救援提示或 60 秒结束结算
    if (st.timeLeft <= 0) {
      this.concludeHuntingRound();
      return;
    }

    if (st.arrowsLeft <= 0 && st.pools.arrowPool.activeCount() === 0 && !st.paused) {
      if (AdGuard.isUsingFreeHeroAssist()) {
        const remainNow = AdGuard.getRemainingFreeAssists(this._save);
        if (remainNow > 0) {
          this.onAssistRefillInHunt();
        } else {
          const maxCnt = ReleaseConfig.DAILY_FREE_ASSIST_MAX || 3;
          this.triggerHeroAssistBanner('lu_qingzhou', '箭囊已空，今日侠客援手已尽，先行收队归村！', `今日剩余免费援助 0/${maxCnt} 次`);
          this.concludeHuntingRound();
          return;
        }
      } else {
        st.paused = true;
        st.aim.isAiming = false;
        this.setData({
          outOfArrowsPrompt: true,
          freeAssistLeft: AdGuard.getRemainingFreeAssists(this._save)
        });
      }
    }

    // 10. 节流同步顶部/底部轻量 HUD（每 0.12s 一次，避免高频 setData 拖慢 60FPS）
    st.hudSyncAccum += dtReal;
    if (st.hudSyncAccum >= 0.12) {
      st.hudSyncAccum = 0;
      const bossActive = Boolean(st.boss && st.boss.active);
      const hasBanner = Boolean(st.bannerText);
      const hudPatch = {
        hudTimeLeft: st.timeLeft.toFixed(1),
        hudScore: st.score,
        hudArrowsLeft: st.arrowsLeft,
        hudQi: Math.round(st.qi),
        hudQiPct: Math.round((st.qi / st.playerStats.qiCap) * 100),
        hudBanner: st.bannerText,
        hudBoss: bossActive
          ? {
              active: true,
              rankLabel: st.boss.rankLabel || '镇关首领',
              name: st.boss.name,
              hp: st.boss.hp,
              maxHp: st.boss.maxHp,
              hpPct: Math.max(0, Math.round((st.boss.hp / st.boss.maxHp) * 100))
            }
          : { active: false, rankLabel: '镇关首领', name: '', hp: 0, maxHp: 1, hpPct: 0 }
      };
      if (bossActive !== this._lastHudBossActive || hasBanner !== this._lastHudHasBanner) {
        this._lastHudBossActive = bossActive;
        this._lastHudHasBanner = hasBanner;
        const nextLayout = PlatformAdapter.computeHuntHudLayout(
          this.data.safeTop,
          this.data.safeBottom,
          bossActive,
          hasBanner
        );
        hudPatch.hudAssistBannerTop = nextLayout.assistBannerTop;
      }
      this.setData(hudPatch);
    }
  },

  renderCombatWorld(st) {
    const ctx = this._ctx;
    if (!ctx) return;

    HuntingRenderer.renderSceneBackground(ctx, st.actCfg, st.env, st.width, st.height, this._canvasNode);
    HuntingRenderer.renderWindVane(ctx, st.env.windForce, st.width, this.data.hudWindVaneY);

    // 按远到近深度排序绘制猎物精怪
    st.monsters.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < st.monsters.length; i += 1) {
      HuntingRenderer.renderMonsterEntity(ctx, st.monsters[i], st.playerStats, this._canvasNode, null);
    }

    if (st.boss && st.boss.active) {
      HuntingRenderer.renderBossEntity(ctx, st.boss, st.playerStats, this._canvasNode);
    }

    HuntingRenderer.renderForegroundCombat(ctx, st, st.width, st.height, this._canvasNode);
  },

  spawnMonsterInAct(st) {
    const table = st.actCfg.spawnTable || [];
    const pickedId = StoryEngine.pickWeightedMonsterFromTable(
      table,
      this._allData.scenes.monsters || [],
      st.playerStats
    );
    if (!pickedId) return;

    const cfg = (this._allData.scenes.monsters || []).find((m) => m.id === pickedId);
    if (!cfg) return;

    const diffHpScale = this._save.difficulty === 'hell' ? 1.45 : (this._save.difficulty === 'nightmare' ? 1.2 : 1.0);
    const depth = cfg.depthRange[0] + Math.random() * (cfg.depthRange[1] - cfg.depthRange[0]);
    const isFlying = cfg.silhouetteType === 'bird' || cfg.silhouetteType === 'bifang';
    const baseY = isFlying
      ? st.height * (0.24 + (1 - depth) * 0.14)
      : st.height * (0.68 - depth * 0.25);
    const pScale = 1.15 - depth * 0.48;
    const fromLeft = Math.random() < 0.5;
    const maxHp = Math.round(cfg.hp * diffHpScale);

    st.monsters.push({
      uid: `m_${Date.now()}_${Math.random()}`,
      id: cfg.id,
      name: cfg.name,
      isElite: Boolean(cfg.isElite),
      silhouetteType: cfg.silhouetteType,
      color: cfg.color,
      drops: cfg.drops || [],
      score: cfg.score || 20,
      maxHp,
      hp: maxHp,
      armor: cfg.armor || 0,
      speed: cfg.speed * (0.85 + Math.random() * 0.3),
      depth,
      perspectiveScale: pScale,
      x: fromLeft ? 42 : st.width - 42,
      y: baseY,
      baseY,
      dir: fromLeft ? 1 : -1,
      bodyRadius: cfg.bodyRadius || 28,
      weakspotRadius: cfg.weakspotRadius || 11,
      weakOffsetX: (cfg.weakspotOffset && cfg.weakspotOffset.x) || 0,
      weakOffsetY: (cfg.weakspotOffset && cfg.weakspotOffset.y) || -8,
      elapsed: 0,
      maxStaySec: (cfg.staySec || 5.5) * (1 + (st.playerStats.stayExtend || 0)),
      animPhase: Math.random() * 6.28,
      alive: true
    });
  },

  summonActBoss(st) {
    st.bossSpawned = true;
    const bossCfg = (this._allData.scenes.bosses || []).find((b) => b.id === st.actCfg.bossId);
    if (!bossCfg) return;
    st.boss = BossAI.createBossInstance(bossCfg, this._save.difficulty, st.width, st.height);
    st.bannerText = `警报！镇关首领【${bossCfg.name}】震地登场！`;
    st.bannerTimer = 3.5;
    AudioManager.play('boss_roar');
    PlatformAdapter.vibrateShort('heavy');
    this.triggerHudShake();
  },

  summonWorldBoss(st) {
    st.bossSpawned = true;
    st.worldBossSpawned = true;
    const bossCfg = (this._allData.scenes.bosses || []).find((b) => b.id === 'taotie_world_boss');
    if (!bossCfg) return;
    st.boss = BossAI.createBossInstance(bossCfg, this._save.difficulty, st.width, st.height);
    st.timeLeft = Math.min(60, st.timeLeft + 16);
    st.bannerText = '荒古凶威降世！第40重终极首领【吞天饕餮】三阶段试炼开启！';
    st.bannerTimer = 4.0;
    AudioManager.play('boss_roar');
    PlatformAdapter.vibrateShort('heavy');
    this.triggerHudShake();
  },

  handleSingleArrowImpact(st, impactPoint) {
    const res = Ballistics.resolveArrowImpact(impactPoint, st, st.playerStats);

    if (res.hitType === 'miss') {
      this.spawnBurstParticles(st, res.x, res.y, '#9aa5b1', 4);
      return;
    }

    if (res.hitType === 'boulder_shatter') {
      BossAI.shatterBossBoulder(st.boss);
      st.score += 35;
      AudioManager.play('hit_crit');
      PlatformAdapter.vibrateShort('heavy');
      this.spawnBurstParticles(st, res.x, res.y, '#ffb347', 14);
      this.spawnFloatText(st, res.x, res.y, '凌空碎石！首领喘息破绽！', '#ffd166', 16, true);
      st.bannerText = '飞石已破！赤焰雪怪王陷入喘息硬直，速射头部红圈！';
      st.bannerTimer = 2.6;
      return;
    }

    if (res.hitType === 'boss') {
      AudioManager.play(res.isCrit ? 'hit_crit' : 'hit_meat');
      PlatformAdapter.vibrateShort(res.isCrit ? 'heavy' : 'light');
      this.spawnBurstParticles(st, res.x, res.y, res.isCrit ? '#ffd166' : '#e07a5f', res.isCrit ? 12 : 6);
      this.spawnFloatText(
        st,
        res.x,
        res.y - 10,
        res.isCrit ? `破绽暴击 -${res.damage}` : `-${res.damage}`,
        res.isCrit ? '#ffd452' : '#f2e8dc',
        res.isCrit ? 19 : 15,
        res.isCrit
      );
      if (res.isCrit && CampMinigames.rollBestiaryScrollOnCrit(this._save, st.boss.id, true)) {
        st.scrollsDropped = (st.scrollsDropped || 0) + 1;
        this.spawnFloatText(st, st.boss.x, st.boss.y - 34, `拓得【${st.boss.name}残卷】`, '#7ef5dd', 14, true);
      }

      const bossOutcome = BossAI.applyBossHit(st.boss, res.damage, res.isCrit);
      if (bossOutcome.brokeSkill) {
        st.score += 40;
        this.spawnFloatText(st, st.boss.x, st.boss.y - 52, '破招震退！硬直大破绽！', '#6ef2d6', 17, true);
      }
      if (bossOutcome.defeated) {
        st.bossDefeated = true;
        if (st.defeatedBossIdList && !st.defeatedBossIdList.includes(st.boss.id)) {
          st.defeatedBossIdList.push(st.boss.id);
        }
        st.score += st.boss.score || 200;
        this.processKillLoot(st, st.boss, true, st.boss.x, st.boss.y);
        st.bannerText = `成功震退镇关首领【${st.boss.name}】！继续射猎冲刺330分双倍丰收！`;
        st.bannerTimer = 3.8;
      }
      return;
    }

    if (res.hitType === 'monster') {
      const m = res.target;
      m.hp = Math.max(0, m.hp - res.damage);
      AudioManager.play(res.isCrit ? 'hit_crit' : 'hit_meat');
      PlatformAdapter.vibrateShort(res.isCrit ? 'medium' : 'light');
      this.spawnBurstParticles(st, res.x, res.y, res.isCrit ? '#ffd166' : '#d9a066', res.isCrit ? 10 : 5);
      this.spawnFloatText(
        st,
        res.x,
        res.y - 8,
        res.isCrit ? `要害! -${res.damage}` : `-${res.damage}`,
        res.isCrit ? '#ffd452' : '#ffffff',
        res.isCrit ? 18 : 14,
        res.isCrit
      );
      if (res.isCrit && CampMinigames.rollBestiaryScrollOnCrit(this._save, m.id, Boolean(m.isElite))) {
        st.scrollsDropped = (st.scrollsDropped || 0) + 1;
        this.spawnFloatText(st, m.x, m.y - 28, `拓得【${m.name}残卷】`, '#7ef5dd', 13, true);
      }

      if (m.hp <= 0) {
        m.alive = false;
        st.score += m.score + (res.isCrit ? 8 : 0);
        this.processKillLoot(st, m, false, m.x, m.y);
      }
    }
  },

  processKillLoot(st, target, isBoss, dropX, dropY) {
    const dropRes = LootEngine.rollKillDrops({
      target,
      isBoss,
      difficulty: this._save.difficulty,
      totalMF: st.playerStats.mf,
      unlockedBlueprints: this._save.unlockedBlueprints
    });

    for (let i = 0; i < dropRes.materials.length; i += 1) {
      const mat = dropRes.materials[i];
      st.lootBag.materials[mat.itemId] = (st.lootBag.materials[mat.itemId] || 0) + mat.qty;
    }

    if (dropRes.charm) {
      st.lootBag.charms.push(dropRes.charm);
      this.spawnFloatText(st, dropX, dropY - 26, `掉落【${dropRes.charm.name}】`, '#7ef5dd', 14, true);
    }

    if (dropRes.blueprint) {
      st.lootBag.blueprints.push(dropRes.blueprint);
      this.spawnFloatText(st, dropX, dropY - 42, `秘卷【${dropRes.blueprint.name}】`, '#ffd166', 15, true);
    }

    if (dropRes.equipment) {
      if (dropRes.spawnSkyBeam) {
        // 爆出暗金神兵！渲染暗黑3三层琥珀金通天光柱 + 圣钟重锣共鸣！
        const beam = st.pools.skyBeamPool.acquire();
        beam.id = dropRes.equipment.instanceId;
        beam.x = Math.max(68, Math.min(st.width - 68, dropX));
        beam.y = Math.max(st.height * 0.36, Math.min(st.height * 0.72, dropY + 14));
        beam.itemData = dropRes.equipment;
        beam.label = dropRes.equipment.name;
        beam.collected = false;
        AudioManager.play('sky_beam');
        PlatformAdapter.vibrateShort('heavy');
        st.bannerText = `琥珀金光冲霄！爆出传世暗金【${dropRes.equipment.name}】！点击光柱拾取！`;
        st.bannerTimer = 4.5;
      } else {
        st.lootBag.equipments.push(dropRes.equipment);
        if (dropRes.equipment.rarity !== 'white') {
          const col = dropRes.equipment.rarity === 'rare' ? '#ffd666' : '#69b1ff';
          this.spawnFloatText(st, dropX, dropY - 24, `猎获 ${dropRes.equipment.name}`, col, 14, true);
        }
      }
    }
  },

  spawnBurstParticles(st, x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const p = st.pools.particlePool.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 30;
      p.size = 2 + Math.random() * 2.5;
      p.color = color;
      p.maxLife = 0.32 + Math.random() * 0.22;
    }
  },

  spawnFloatText(st, x, y, text, color, fontSize, isCrit) {
    const ft = st.pools.floatTextPool.acquire();
    ft.x = Math.max(46, Math.min(st.width - 46, x));
    ft.y = y;
    ft.vy = isCrit ? -48 : -34;
    ft.text = text;
    ft.color = color;
    ft.fontSize = fontSize || 15;
    ft.isCrit = Boolean(isCrit);
    ft.maxLife = isCrit ? 0.95 : 0.72;
  },

  triggerHudShake() {
    this.setData({ hudShake: true });
    setTimeout(() => {
      this.setData({ hudShake: false });
    }, 300);
  },

  // ==================== 猎场画布多点触控与光柱点击拾取 ====================
  onCanvasTouchStart(e) {
    const st = this._combat;
    if (!st || st.paused) return;
    const touch = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
    if (!touch) return;
    const tx = touch.x !== undefined ? touch.x : touch.clientX;
    const ty = touch.y !== undefined ? touch.y : touch.clientY;

    // 优先检验是否点击了地面暗金通天光柱
    const collectedBeam = LootEngine.tryCollectSkyBeamAt(st.pools.skyBeamPool.getActiveList(), tx, ty);
    if (collectedBeam && collectedBeam.itemData) {
      st.lootBag.equipments.unshift(collectedBeam.itemData);
      AudioManager.play('sky_beam');
      PlatformAdapter.vibrateShort('medium');
      this.spawnFloatText(st, collectedBeam.x, collectedBeam.y - 36, `已收入行囊：${collectedBeam.label}`, '#ffb84d', 16, true);
      return;
    }

    if (st.arrowsLeft <= 0) return;

    st.aim.isAiming = true;
    st.aim.touchId = touch.identifier;
    st.aim.rawTouchX = tx;
    st.aim.rawTouchY = ty;
    st.aim.drawElapsed = 0;
    st.aim.chargeRatio = 0;
    Ballistics.updateAimState(st.aim, 0.001, st.width, st.height, st.playerStats, this.data.safeTop);
    AudioManager.play('bow_draw');
  },

  onCanvasTouchMove(e) {
    const st = this._combat;
    if (!st || st.paused || !st.aim.isAiming) return;
    const touches = e.touches || e.changedTouches || [];
    let matched = touches[0];
    for (let i = 0; i < touches.length; i += 1) {
      if (touches[i].identifier === st.aim.touchId) {
        matched = touches[i];
        break;
      }
    }
    if (!matched) return;
    st.aim.rawTouchX = matched.x !== undefined ? matched.x : matched.clientX;
    st.aim.rawTouchY = matched.y !== undefined ? matched.y : matched.clientY;
  },

  onCanvasTouchEnd() {
    const st = this._combat;
    if (!st || st.paused || !st.aim.isAiming) return;

    if (st.arrowsLeft > 0) {
      Ballistics.spawnArrowShot(st.pools.arrowPool, st.aim, st.width, st.height, st.env.windForce, st.playerStats);
      st.arrowsLeft -= 1;
      SaveContract.consumeInFlightArrow(this._save);
      AudioManager.play('arrow_shot');
    }
    st.aim.isAiming = false;
    st.aim.drawElapsed = 0;
    st.aim.chargeRatio = 0;
  },

  onFocusTouchStart() {
    const st = this._combat;
    if (!st || st.paused) return;
    if (st.aim.focusHeld && this._focusToggleLocked) {
      st.aim.focusHeld = false;
      this._focusToggleLocked = false;
      this.setData({ hudFocusActive: false });
      return;
    }
    if (st.qi <= 4) {
      showToast('丹田内力不足，稍候回气或回村服食蛇胆熊胆');
      return;
    }
    this._focusTouchDownMs = Date.now();
    this._focusToggleLocked = false;
    st.aim.focusHeld = true;
    this.setData({ hudFocusActive: true });
  },

  onFocusTouchEnd() {
    const st = this._combat;
    if (!st) return;
    const heldMs = Date.now() - (this._focusTouchDownMs || 0);
    if (st.aim.focusHeld && heldMs > 0 && heldMs < 240) {
      this._focusToggleLocked = true;
      return;
    }
    this._focusToggleLocked = false;
    st.aim.focusHeld = false;
    this.setData({ hudFocusActive: false });
  },

  onAssistRefillInHunt() {
    const st = this._combat;
    if (!st) return;
    const assistHeroes = ['lu_qingzhou', 'xiao_hanyi', 'heroine_archer'];
    const pickedHero = assistHeroes[(this._save.dailyAssist ? this._save.dailyAssist.usedCount : 0) % assistHeroes.length];
    AdGuard.requestRewardedAction(
      this._save,
      '猎场紧急补箭',
      (res) => {
        if (!this._combat || this._combat !== st) return;
        st.arrowsLeft += 18;
        SaveContract.addInFlightArrows(this._save, 18);
        st.paused = false;
        SaveContract.persistSave(this._save);
        const assistState = AdGuard.ensureDailyAssistState(this._save);
        const maxCnt = assistState.maxCount || ReleaseConfig.DAILY_FREE_ASSIST_MAX;
        const remainCnt = res.remaining !== null && res.remaining !== undefined
          ? res.remaining
          : AdGuard.getRemainingFreeAssists(this._save);
        const quotaLine = res.mode === 'free_hero_assist'
          ? `今日剩余免费援助 ${remainCnt}/${maxCnt} 次`
          : '侠客飞援羽箭已入囊';
        this.setData({
          outOfArrowsPrompt: false,
          hudArrowsLeft: st.arrowsLeft,
          freeAssistLeft: remainCnt,
          freeAssistMax: maxCnt
        });
        AudioManager.play('hit_crit');
        this.triggerHeroAssistBanner(pickedHero, '侠客仗义援手（猎场紧急补箭 +18支）！', quotaLine);
      },
      (errMsg, code) => {
        showToast(errMsg);
        if (code !== 'user_cancelled' && this._combat === st && st.arrowsLeft <= 0) {
          this.setData({ outOfArrowsPrompt: false });
          this.concludeHuntingRound();
        }
      }
    );
  },

  onFinishHuntNow() {
    this.setData({ outOfArrowsPrompt: false });
    this.concludeHuntingRound();
  },

  onAbortHuntToCamp() {
    this.concludeHuntingRound();
  },

  // ==================== 狩猎结算、330分野味双倍、战败安慰与18%名士奇遇 ====================
  concludeHuntingRound() {
    if (this._isConcludingHunt) return;
    const st = this._combat;
    if (!st) return;
    this._isConcludingHunt = true;
    this._combat = null;
    try {
      this.stopHuntLoop();
      this.clearAssistBannerTimer();

    // 自动拾取地面未手点的暗金光柱，绝不让玩家漏掉神兵！
    const activeBeams = st.pools.skyBeamPool.getActiveList();
    for (let i = 0; i < activeBeams.length; i += 1) {
      if (!activeBeams[i].collected && activeBeams[i].itemData) {
        activeBeams[i].collected = true;
        st.lootBag.equipments.unshift(activeBeams[i].itemData);
      }
    }

    // 安全归还本局尚未消耗的在途托管羽箭并清零托管值（不含装备免费赠送的临时额外箭矢）
    SaveContract.refundInFlightArrows(this._save, { skipPersist: true });

    // 满 330 分：猎肉与药材产物自动双倍（装备、图纸、护身符不翻倍）！
    const rules = this._allData.scenes.rules;
    const doubleApplied = st.score >= (rules.doubleHarvestScore || 330);
    const mult = doubleApplied ? 2 : 1;

    const prices = this._allData.equipment.lootPrices || {};
    const materialLines = [];
    const matKeys = Object.keys(st.lootBag.materials);
    for (let i = 0; i < matKeys.length; i += 1) {
      const k = matKeys[i];
      const finalQty = st.lootBag.materials[k] * mult;
      this._save.materials[k] = (this._save.materials[k] || 0) + finalQty;
      materialLines.push({
        name: (prices[k] && prices[k].name) || k,
        qty: finalQty
      });
    }

    const gearLines = [];
    for (let i = 0; i < st.lootBag.equipments.length; i += 1) {
      const eq = st.lootBag.equipments[i];
      const bagRes = SaveContract.addEquipmentToBag(this._save, eq);
      if (bagRes.added) {
        gearLines.push({
          rarity: eq.rarity,
          label: `[器械] ${eq.name}（${formatStatsLine(eq.stats)}）`
        });
      }
      if (bagRes.notice) {
        gearLines.push({
          rarity: 'magic',
          label: `[折算] ${bagRes.notice}`
        });
      }
    }

    for (let i = 0; i < st.lootBag.charms.length; i += 1) {
      const ch = st.lootBag.charms[i];
      const chRes = SaveContract.addCharmToStash(this._save, ch);
      if (chRes.added) {
        gearLines.push({
          rarity: 'rare',
          label: `[灵符] ${ch.name}`
        });
      }
      if (chRes.notice) {
        gearLines.push({
          rarity: 'magic',
          label: `[折算] ${chRes.notice}`
        });
      }
    }

    for (let i = 0; i < st.lootBag.blueprints.length; i += 1) {
      const bp = st.lootBag.blueprints[i];
      if (!this._save.unlockedBlueprints.includes(bp.blueprintId)) {
        this._save.unlockedBlueprints.push(bp.blueprintId);
      }
      gearLines.push({
        rarity: 'unique',
        label: `[新图谱] ${bp.name}`
      });
    }

    if (st.scrollsDropped && st.scrollsDropped > 0) {
      gearLines.push({
        rarity: 'magic',
        label: `[博物] 本局要害拓得山海兽谱残卷 ×${st.scrollsDropped}`
      });
    }

    // 按苏月娘羁绊绝学递减或清除单局茶韵增益持续回合
    SaveContract.consumeRoundBuffAfterHunt(this._save);

    // 更新生涯统计
    this._save.statsRecord.roundsPlayed = (this._save.statsRecord.roundsPlayed || 0) + 1;
    if (st.bossDefeated) {
      this._save.statsRecord.bossesDefeated = (this._save.statsRecord.bossesDefeated || 0) + 1;
      if (!Array.isArray(this._save.statsRecord.defeatedBossIds)) {
        this._save.statsRecord.defeatedBossIds = [];
      }
      const defeatedIds = st.defeatedBossIdList || [];
      for (let i = 0; i < defeatedIds.length; i += 1) {
        if (!this._save.statsRecord.defeatedBossIds.includes(defeatedIds[i])) {
          this._save.statsRecord.defeatedBossIds.push(defeatedIds[i]);
        }
      }
    }
    if (st.score > (this._save.statsRecord.highestScore || 0)) {
      this._save.statsRecord.highestScore = st.score;
    }

    // 判定回村后是否衔接苏月娘战败安慰、18% 首领奇遇或「青松篝火夜话」名士邀约
    this._postSettleFollowup = null;
    if (st.bossDefeated && this._save.difficulty !== 'normal') {
      const encCfg = this._allData.dialogues.encounters;
      if (Math.random() < (encCfg.triggerChanceOnBossWin || 0.18)) {
        const pool = encCfg.pool || [];
        this._postSettleFollowup = {
          type: 'encounter',
          data: pool[Math.floor(Math.random() * pool.length)]
        };
        this._save.statsRecord.encountersMet = (this._save.statsRecord.encountersMet || 0) + 1;
      }
    } else if (!st.bossDefeated && st.timeLeft <= 0.05) {
      this._postSettleFollowup = { type: 'comfort' };
    }
    if (!this._postSettleFollowup) {
      const bfTalk = StoryEngine.rollPostHuntBonfire(this._save);
      if (bfTalk) {
        this._postSettleFollowup = {
          type: 'bonfire',
          data: Object.assign({}, bfTalk, {
            artMeta: AssetManifest.getPortraitRenderMeta(bfTalk.charId)
          })
        };
      }
    }

    SaveContract.persistSave(this._save);

    this.setData({
      viewMode: 'camp',
      outOfArrowsPrompt: false,
      modalType: 'settlement',
      settlement: {
        score: st.score,
        bossDefeated: st.bossDefeated,
        doubleApplied,
        materialLines,
        gearLines,
        bountyClaimed: false
      }
    });
    this.refreshCampViewModel();
    } finally {
      this._isConcludingHunt = false;
    }
  },

  onClaimSettlementBounty() {
    if (!this.data.settlement || this.data.settlement.bountyClaimed) return;
    AdGuard.requestRewardedAction(
      this._save,
      '陆轻舟猎场犒赏',
      (res) => {
        this._save.gold += 45;
        SaveContract.persistSave(this._save);
        this.setData({ 'settlement.bountyClaimed': true });
        this.refreshCampViewModel();
        AudioManager.play('hit_crit');
        showToast(res.message);
      },
      (errMsg) => showToast(errMsg)
    );
  },

  onCloseSettlement() {
    const follow = this._postSettleFollowup;
    this._postSettleFollowup = null;
    if (follow && follow.type === 'encounter' && follow.data) {
      this.setData({
        modalType: 'encounter',
        activeEncounter: follow.data
      });
      return;
    }
    if (follow && follow.type === 'comfort') {
      this.setData({ modalType: 'comfort' });
      return;
    }
    if (follow && follow.type === 'bonfire' && follow.data) {
      this.setData({
        modalType: 'bonfire',
        activeBonfire: follow.data
      });
      return;
    }
    this.setData({ modalType: '' });
  }
});
