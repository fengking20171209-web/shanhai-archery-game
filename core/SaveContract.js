const PlatformAdapter = require('./PlatformAdapter');
const DataRegistry = require('./DataRegistry');
const ReleaseConfig = require('./ReleaseConfig');
const StoryEngine = require('./StoryEngine');

const EQUIPMENT_SLOTS = ['mainHand', 'offHand', 'armor', 'helm', 'ring'];
const MAX_BAG_EQUIPMENT = 40;
const MAX_CHARM_STASH = 30;
const PERSIST_WARN_COOLDOWN_MS = 4000;
const RARITY_RANK = {
  white: 1,
  common: 1,
  magic: 2,
  rare: 3,
  unique: 4
};

let lastPersistWarnAt = 0;

function resetPersistWarnCooldown() {
  lastPersistWarnAt = 0;
}

function showThrottledStorageToast(title) {
  const now = Date.now();
  if (now - lastPersistWarnAt < PERSIST_WARN_COOLDOWN_MS) {
    return false;
  }
  lastPersistWarnAt = now;
  if (PlatformAdapter.hasWx() && typeof wx.showToast === 'function') {
    try {
      wx.showToast({
        title: String(title).slice(0, 64),
        icon: 'none',
        duration: 2400
      });
      return true;
    } catch (err) {
      return false;
    }
  }
  return false;
}

function getEquipmentConvertValue(item) {
  const r = item && item.rarity;
  if (r === 'unique') return { gold: 45, essence: 12 };
  if (r === 'rare') return { gold: 16, essence: 4 };
  if (r === 'magic') return { gold: 8, essence: 2 };
  return { gold: 4, essence: 1 };
}

function getCharmQualityScore(charm) {
  if (!charm) return 0;
  return (Number(charm.mf) || 0) * 2 + (Number(charm.atk) || 0) + (Number(charm.armorPen) || 0);
}

function getCharmConvertGold(charm) {
  return Math.max(10, 8 + (Number(charm && charm.mf) || 0) * 2);
}

function findLowestOldestIndex(list, scoreFn) {
  let victimIdx = list.length - 1;
  let minVal = Infinity;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const val = scoreFn(list[i]);
    if (val < minVal) {
      minVal = val;
      victimIdx = i;
    }
  }
  return { victimIdx, minVal };
}

function getEquipmentRank(item) {
  return RARITY_RANK[item && item.rarity] || 1;
}

function addEquipmentToBag(saveState, newItem) {
  if (!saveState || !newItem) {
    return { added: false, overflowConverted: null, goldGain: 0, essenceGain: 0, notice: '' };
  }
  if (!Array.isArray(saveState.bagEquipment)) {
    saveState.bagEquipment = [];
  }
  if (saveState.bagEquipment.length < MAX_BAG_EQUIPMENT) {
    saveState.bagEquipment.unshift(newItem);
    return { added: true, overflowConverted: null, goldGain: 0, essenceGain: 0, notice: '' };
  }

  const { victimIdx, minVal } = findLowestOldestIndex(saveState.bagEquipment, getEquipmentRank);
  if (getEquipmentRank(newItem) < minVal) {
    const conv = getEquipmentConvertValue(newItem);
    saveState.gold = (Number(saveState.gold) || 0) + conv.gold;
    saveState.essence = (Number(saveState.essence) || 0) + conv.essence;
    return {
      added: false,
      overflowConverted: newItem,
      goldGain: conv.gold,
      essenceGain: conv.essence,
      notice: `随身行囊已满，低品器械【${newItem.name}】已自动折算猎金+${conv.gold}`
    };
  }

  const evicted = saveState.bagEquipment.splice(victimIdx, 1)[0];
  const conv = getEquipmentConvertValue(evicted);
  saveState.gold = (Number(saveState.gold) || 0) + conv.gold;
  saveState.essence = (Number(saveState.essence) || 0) + conv.essence;
  saveState.bagEquipment.unshift(newItem);
  return {
    added: true,
    overflowConverted: evicted,
    goldGain: conv.gold,
    essenceGain: conv.essence,
    notice: `随身行囊已满，旧藏【${evicted.name}】已自动折算猎金+${conv.gold}`
  };
}

function addCharmToStash(saveState, newCharm) {
  if (!saveState || !newCharm) {
    return { added: false, overflowConverted: null, goldGain: 0, notice: '' };
  }
  if (!saveState.charms || typeof saveState.charms !== 'object') {
    saveState.charms = { smallEquipped: [], largeEquipped: [], stash: [] };
  }
  if (!Array.isArray(saveState.charms.stash)) {
    saveState.charms.stash = [];
  }
  const stash = saveState.charms.stash;
  if (stash.length < MAX_CHARM_STASH) {
    stash.unshift(newCharm);
    return { added: true, overflowConverted: null, goldGain: 0, notice: '' };
  }

  const { victimIdx, minVal } = findLowestOldestIndex(stash, getCharmQualityScore);
  if (getCharmQualityScore(newCharm) < minVal) {
    const goldGain = getCharmConvertGold(newCharm);
    saveState.gold = (Number(saveState.gold) || 0) + goldGain;
    return {
      added: false,
      overflowConverted: newCharm,
      goldGain,
      notice: `灵符备用袋已满，低品【${newCharm.name}】已自动折算猎金+${goldGain}`
    };
  }

  const evicted = stash.splice(victimIdx, 1)[0];
  const goldGain = getCharmConvertGold(evicted);
  saveState.gold = (Number(saveState.gold) || 0) + goldGain;
  stash.unshift(newCharm);
  return {
    added: true,
    overflowConverted: evicted,
    goldGain,
    notice: `灵符备用袋已满，旧藏【${evicted.name}】已自动折算猎金+${goldGain}`
  };
}

function enforceInventoryCaps(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return { convertedCount: 0, totalGoldGain: 0, notice: '' };
  }
  let convertedCount = 0;
  let totalGoldGain = 0;
  if (Array.isArray(saveState.bagEquipment)) {
    while (saveState.bagEquipment.length > MAX_BAG_EQUIPMENT) {
      const { victimIdx } = findLowestOldestIndex(saveState.bagEquipment, getEquipmentRank);
      const evicted = saveState.bagEquipment.splice(victimIdx, 1)[0];
      const conv = getEquipmentConvertValue(evicted);
      saveState.gold = (Number(saveState.gold) || 0) + conv.gold;
      saveState.essence = (Number(saveState.essence) || 0) + conv.essence;
      convertedCount += 1;
      totalGoldGain += conv.gold;
    }
  }
  if (saveState.charms && Array.isArray(saveState.charms.stash)) {
    const stash = saveState.charms.stash;
    while (stash.length > MAX_CHARM_STASH) {
      const { victimIdx } = findLowestOldestIndex(stash, getCharmQualityScore);
      const evicted = stash.splice(victimIdx, 1)[0];
      const goldGain = getCharmConvertGold(evicted);
      saveState.gold = (Number(saveState.gold) || 0) + goldGain;
      convertedCount += 1;
      totalGoldGain += goldGain;
    }
  }
  const notice = convertedCount > 0
    ? `行囊超出容量上限，已自动折算 ${convertedCount} 件旧藏低品物，得猎金+${totalGoldGain}`
    : '';
  return { convertedCount, totalGoldGain, notice };
}

function createDefaultSave() {
  const nowMs = Date.now();
  const starterBow = {
    instanceId: 'starter_pine_bow',
    templateId: 'base_pine_bow',
    name: '青松长弓',
    slot: 'mainHand',
    subType: 'two_hand_bow',
    rarity: 'white',
    stats: { atk: 16 }
  };
  const starterQuiver = {
    instanceId: 'starter_willow_quiver',
    templateId: 'w_willow_quiver',
    name: '白柳叶箭囊',
    slot: 'offHand',
    subType: 'quiver',
    rarity: 'white',
    stats: { atk: 6, extraArrows: 4 }
  };

  return {
    schemaVersion: '1.0.0',
    heroId: 'hero_hunter',
    difficulty: 'normal',
    onboardingSeen: false,
    gold: 85,
    arrows: 38,
    inFlightArrows: 0,
    essence: 2,
    qiCap: 100,
    equipped: {
      mainHand: starterBow,
      offHand: starterQuiver,
      armor: null,
      helm: null,
      ring: null
    },
    bagEquipment: [],
    materials: {
      meat_hare: 2,
      herb_snake_gall: 1
    },
    charms: {
      smallEquipped: [],
      largeEquipped: [],
      stash: []
    },
    unlockedBlueprints: ['bp_gold_wolf_quiver'],
    charmFragments: 0,
    bonds: {},
    bestiary: {
      scrolls: {},
      unlocked: {}
    },
    nextRoundBuff: {
      teaId: '',
      teaName: '',
      swayMult: 1.0,
      qiRegenBonus: 0,
      critBonus: 0,
      mfBonus: 0,
      atkBonus: 0,
      armorPenBonus: 0,
      extraArrows: 0,
      remainingRounds: 0
    },
    herbGarden: {
      lastClaimMs: nowMs - 25 * 60 * 1000,
      totalClaims: 0
    },
    statsRecord: {
      roundsPlayed: 0,
      bossesDefeated: 0,
      defeatedBossIds: [],
      highestScore: 0,
      encountersMet: 0
    },
    dailyAssist: {
      dateKey: PlatformAdapter.getBeijingIsoNow().slice(0, 10),
      usedCount: 0,
      maxCount: ReleaseConfig.DAILY_FREE_ASSIST_MAX
    },
    settings: {
      muted: false
    }
  };
}

function loadSave() {
  const saved = PlatformAdapter.getStorage(ReleaseConfig.LOCAL_SAVE_KEY, null);
  const def = createDefaultSave();
  if (!saved || typeof saved !== 'object') {
    PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, def);
    return def;
  }
  const mergedStats = Object.assign(def.statsRecord, saved.statsRecord || {});
  if (!Array.isArray(mergedStats.defeatedBossIds)) {
    mergedStats.defeatedBossIds = [];
  }
  const mergedBestiary = Object.assign(
    { scrolls: {}, unlocked: {} },
    saved.bestiary || {},
    {
      scrolls: Object.assign({}, (saved.bestiary && saved.bestiary.scrolls) || {}),
      unlocked: Object.assign({}, (saved.bestiary && saved.bestiary.unlocked) || {})
    }
  );
  const outSave = Object.assign(def, saved, {
    equipped: Object.assign(def.equipped, saved.equipped || {}),
    materials: Object.assign({}, saved.materials || {}),
    charms: Object.assign(def.charms, saved.charms || {}),
    bonds: Object.assign({}, saved.bonds || {}),
    bestiary: mergedBestiary,
    nextRoundBuff: Object.assign(def.nextRoundBuff, saved.nextRoundBuff || {}),
    herbGarden: Object.assign(def.herbGarden, saved.herbGarden || {}),
    statsRecord: mergedStats,
    settings: Object.assign(def.settings, saved.settings || {})
  });
  outSave.inFlightArrows = Math.max(0, Math.floor(Number(saved.inFlightArrows) || 0));
  StoryEngine.ensureBondSaveState(outSave);
  const refundedArrows = refundInFlightArrows(outSave, { skipPersist: true });
  const capSweep = enforceInventoryCaps(outSave);
  if (refundedArrows > 0 || capSweep.convertedCount > 0) {
    PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, outSave);
  }
  return outSave;
}

function persistSave(saveState) {
  const capSweep = enforceInventoryCaps(saveState);
  const success = PlatformAdapter.setStorage(ReleaseConfig.LOCAL_SAVE_KEY, saveState);
  if (!success) {
    console.error('Critical: Failed to persist save!');
    showThrottledStorageToast('本地存储空间已满，存档写入失败，请清理闲置缓存');
    return false;
  }
  if (capSweep.convertedCount > 0 && PlatformAdapter.hasWx() && typeof wx.showToast === 'function') {
    try {
      wx.showToast({ title: capSweep.notice, icon: 'none', duration: 2200 });
    } catch (err) {
      // Ignore toast failure
    }
  }
  return true;
}

function refundInFlightArrows(saveState, options) {
  if (!saveState || typeof saveState !== 'object') return 0;
  const pending = Math.max(0, Math.floor(Number(saveState.inFlightArrows) || 0));
  if (pending <= 0) {
    saveState.inFlightArrows = 0;
    return 0;
  }
  saveState.arrows = Math.max(0, Math.floor(Number(saveState.arrows) || 0)) + pending;
  saveState.inFlightArrows = 0;
  if (!(options && options.skipPersist)) {
    persistSave(saveState);
  }
  return pending;
}

function reserveHuntArrows(saveState, maxCount) {
  if (!saveState || typeof saveState !== 'object') return 0;
  refundInFlightArrows(saveState, { skipPersist: true });
  const avail = Math.max(0, Math.floor(Number(saveState.arrows) || 0));
  const cap = maxCount !== undefined ? Math.max(0, Math.floor(Number(maxCount) || 0)) : 36;
  const locked = Math.min(avail, cap);
  saveState.arrows = avail - locked;
  saveState.inFlightArrows = locked;
  persistSave(saveState);
  return locked;
}

function consumeInFlightArrow(saveState) {
  if (!saveState || typeof saveState !== 'object') return false;
  const cur = Math.max(0, Math.floor(Number(saveState.inFlightArrows) || 0));
  if (cur > 0) {
    saveState.inFlightArrows = cur - 1;
    return true;
  }
  saveState.inFlightArrows = 0;
  return false;
}

function addInFlightArrows(saveState, count) {
  if (!saveState || typeof saveState !== 'object') return 0;
  const add = Math.max(0, Math.floor(Number(count) || 0));
  saveState.inFlightArrows = Math.max(0, Math.floor(Number(saveState.inFlightArrows) || 0)) + add;
  return saveState.inFlightArrows;
}

/**
 * 难度切换：普通难度自动封印魔法/精品/暗金词缀与护身符但保留不丢失；切回恶魔/地狱立即恢复
 */
function setDifficulty(saveState, nextDiff) {
  if (['normal', 'nightmare', 'hell'].includes(nextDiff)) {
    saveState.difficulty = nextDiff;
    persistSave(saveState);
  }
  return saveState.difficulty;
}

/**
 * 暗黑3猎魔人式主副手槽位规则校验：
 * - 主手装 two_hand_bow（双手弓）或 heavy_crossbow（重弩）：副手仍可装 quiver（箭囊），不可装 hand_crossbow
 * - 主手装 hand_crossbow（单手轻弩）：副手可双持第二把 hand_crossbow，也可装 quiver
 */
function validateSlotCompatibility(mainItem, offItem) {
  if (!offItem) return true;
  if (offItem.subType === 'quiver') {
    return true;
  }
  if (offItem.subType === 'hand_crossbow') {
    return Boolean(mainItem && mainItem.subType === 'hand_crossbow');
  }
  return false;
}

function equipFromBag(saveState, instanceId, preferOffHandForHandbow) {
  const idx = saveState.bagEquipment.findIndex((it) => it.instanceId === instanceId);
  if (idx === -1) {
    return { ok: false, reason: '未在行囊中找到该装备' };
  }
  const item = saveState.bagEquipment[idx];
  let targetSlot = item.slot;

  // 单手轻弩支持主副手双持：若主手已有单手轻弩且要求挂副手（或主手已满且副手为空/非轻弩）
  if (item.subType === 'hand_crossbow') {
    const curMain = saveState.equipped.mainHand;
    if (preferOffHandForHandbow && curMain && curMain.subType === 'hand_crossbow') {
      targetSlot = 'offHand';
    } else if (!preferOffHandForHandbow && curMain && curMain.subType === 'hand_crossbow' && !saveState.equipped.offHand) {
      targetSlot = 'offHand';
    } else {
      targetSlot = 'mainHand';
    }
  } else if (item.subType === 'quiver') {
    targetSlot = 'offHand';
  }

  saveState.bagEquipment.splice(idx, 1);
  const replaced = saveState.equipped[targetSlot];
  if (replaced) {
    saveState.bagEquipment.push(replaced);
  }
  saveState.equipped[targetSlot] = item;

  // 若主手换成了双手弓或重弩，检查副手是否装着单手轻弩（若是则自动卸回行囊；若是箭囊则保留生效！）
  if (targetSlot === 'mainHand' && !validateSlotCompatibility(saveState.equipped.mainHand, saveState.equipped.offHand)) {
    const incompatibleOff = saveState.equipped.offHand;
    saveState.equipped.offHand = null;
    if (incompatibleOff) {
      saveState.bagEquipment.push(incompatibleOff);
    }
  }

  persistSave(saveState);
  return { ok: true, slot: targetSlot, item };
}

function unequipSlot(saveState, slotName) {
  if (!EQUIPMENT_SLOTS.includes(slotName)) return false;
  const cur = saveState.equipped[slotName];
  if (!cur) return false;
  if (Array.isArray(saveState.bagEquipment) && saveState.bagEquipment.length >= MAX_BAG_EQUIPMENT) {
    return false;
  }
  saveState.equipped[slotName] = null;
  saveState.bagEquipment.push(cur);
  // 若卸下主手单手轻弩，而副手还挂着第二把单手轻弩，则将副手轻弩自动移至主手
  if (slotName === 'mainHand' && saveState.equipped.offHand && saveState.equipped.offHand.subType === 'hand_crossbow') {
    saveState.equipped.mainHand = saveState.equipped.offHand;
    saveState.equipped.offHand = null;
  }
  persistSave(saveState);
  return true;
}

/**
 * 汇总玩家当前真实生效战斗与寻宝面板
 * 严格遵守：
 * 1. 难度本身绝不白送 MF，全靠生效装备词缀 + 生效护身符 + 单局茶馆/奇遇临时 Buff
 * 2. 普通难度下，非白装（magic/rare/unique）全部标记封印不生效（仅给保底木弓攻击防止卡死，随机词缀与MF归零），护身符全部封印不生效，但原物完好保留
 */
function applyNextRoundBuff(saveState, buffPayload, options) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const defaultRounds = 1 + (bondTotals.teaBuffExtraRounds || 0);
  const prev = (saveState && saveState.nextRoundBuff) || {};
  const hasActivePrev = Boolean(prev.teaName && (Number(prev.remainingRounds) || 0) > 0);
  const finalRounds = (buffPayload && buffPayload.remainingRounds !== undefined)
    ? Math.max(1, Number(buffPayload.remainingRounds) || defaultRounds)
    : (hasActivePrev ? Math.max(defaultRounds, Number(prev.remainingRounds) || 0) : defaultRounds);
  const finalExtraArrows = (buffPayload && buffPayload.extraArrows !== undefined)
    ? (Number(buffPayload.extraArrows) || 0)
    : (hasActivePrev ? (Number(prev.extraArrows) || 0) : 0);

  saveState.nextRoundBuff = Object.assign(
    {
      teaId: '',
      teaName: '',
      swayMult: 1.0,
      qiRegenBonus: 0,
      critBonus: 0,
      mfBonus: 0,
      atkBonus: 0,
      armorPenBonus: 0,
      extraArrows: 0
    },
    buffPayload || {},
    {
      extraArrows: finalExtraArrows,
      remainingRounds: finalRounds
    }
  );
  if (!(options && options.skipPersist)) {
    persistSave(saveState);
  }
  return saveState.nextRoundBuff;
}

function consumeRoundBuffAfterHunt(saveState) {
  const cur = saveState.nextRoundBuff;
  if (!cur || !cur.teaName) return;
  const rem = (Number(cur.remainingRounds) || 1) - 1;
  if (rem > 0) {
    cur.remainingRounds = rem;
  } else {
    saveState.nextRoundBuff = {
      teaId: '',
      teaName: '',
      swayMult: 1.0,
      qiRegenBonus: 0,
      critBonus: 0,
      mfBonus: 0,
      atkBonus: 0,
      armorPenBonus: 0,
      extraArrows: 0,
      remainingRounds: 0
    };
  }
  persistSave(saveState);
}

function computeEffectiveStats(saveState) {
  StoryEngine.ensureBondSaveState(saveState);
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const isNormal = saveState.difficulty === 'normal';
  const buff = saveState.nextRoundBuff || {};

  let atk = 8 + (Number(buff.atkBonus) || 0) + bondTotals.atk;
  let armorPen = (Number(buff.armorPenBonus) || 0) + bondTotals.armorPen;
  let extraArrows = (Number(buff.extraArrows) || 0) + bondTotals.extraArrows;
  let weakspotScale = bondTotals.weakspotScale;
  let mf = isNormal ? 0 : ((Number(buff.mfBonus) || 0) + bondTotals.mf);
  let bossTimeSave = 0;
  let stayExtend = 0;
  const slotStates = {};

  for (let i = 0; i < EQUIPMENT_SLOTS.length; i += 1) {
    const slot = EQUIPMENT_SLOTS[i];
    const eq = saveState.equipped[slot];
    if (!eq) {
      slotStates[slot] = { item: null, sealed: false };
      continue;
    }
    const sealed = isNormal && eq.rarity !== 'white';
    slotStates[slot] = { item: eq, sealed };

    if (sealed) {
      // 封印态：魔法/精品/暗金词缀冻结不生效，若为主武器仅提供基础木弓保底拉力 12
      if (slot === 'mainHand') {
        atk += 12;
      }
      continue;
    }

    const st = eq.stats || {};
    atk += Number(st.atk) || 0;
    armorPen += Number(st.armorPen) || 0;
    extraArrows += Number(st.extraArrows) || 0;
    weakspotScale += Number(st.weakspotScale) || 0;
    if (!isNormal) {
      mf += Number(st.mf) || 0;
    }
    bossTimeSave += Number(st.bossTimeSave) || 0;
    stayExtend += Number(st.stayExtend) || 0;
  }

  let charmMF = 0;
  if (!isNormal && saveState.charms) {
    const smalls = (saveState.charms.smallEquipped || []).slice(0, 8);
    const larges = (saveState.charms.largeEquipped || []).slice(0, 2);
    for (let i = 0; i < smalls.length; i += 1) {
      charmMF += Number(smalls[i].mf) || 0;
      atk += Number(smalls[i].atk) || 0;
    }
    for (let i = 0; i < larges.length; i += 1) {
      charmMF += Number(larges[i].mf) || 0;
      armorPen += Number(larges[i].armorPen) || 0;
    }
    mf += charmMF;
  }

  const unlockedBestiary = (saveState.bestiary && saveState.bestiary.unlocked) || {};

  return {
    atk: Math.round(atk),
    armorPen: Math.round(armorPen),
    extraArrows: Math.round(extraArrows),
    weakspotScale: Math.min(0.85, Math.round(weakspotScale * 100) / 100),
    mf: Math.round(mf),
    charmMF: Math.round(charmMF),
    bossTimeSave: Math.min(2.8, Math.round(bossTimeSave * 100) / 100),
    stayExtend: Math.min(0.65, Math.round(stayExtend * 100) / 100),
    qiCap: (saveState.qiCap || 100) + bondTotals.qiCapBonus,
    swayMult: Math.round(((Number(buff.swayMult) || 1.0) * bondTotals.swayMultFactor) * 1000) / 1000,
    qiRegenBonus: Math.round(((Number(buff.qiRegenBonus) || 0) + bondTotals.qiRegenBonus) * 10) / 10,
    critBonus: Math.round(((Number(buff.critBonus) || 0) + bondTotals.critBonus) * 100) / 100,
    windDriftReduction: bondTotals.windDriftReduction,
    eliteSpawnWeightMult: bondTotals.eliteSpawnWeightMult,
    armoryDiscount: bondTotals.armoryDiscount,
    smithGoldDiscount: bondTotals.smithGoldDiscount,
    bestiaryUnlockedMap: unlockedBestiary,
    slotStates,
    charmsSealed: isNormal
  };
}

/**
 * 护身符专袋管理（上限：8格小符 SC + 2格大符 BC，满配 68% MF）
 */
function equipCharmFromStash(saveState, charmId) {
  const stash = saveState.charms.stash || [];
  const idx = stash.findIndex((c) => c.charmId === charmId);
  if (idx === -1) return { ok: false, message: '未找到该护身符' };

  const charm = stash[idx];
  if (charm.charmType === 'small_charm') {
    if (saveState.charms.smallEquipped.length >= 8) {
      return { ok: false, message: '小护身符槽已满（上限8格），请先卸下一枚' };
    }
    stash.splice(idx, 1);
    saveState.charms.smallEquipped.push(charm);
  } else {
    if (saveState.charms.largeEquipped.length >= 2) {
      return { ok: false, message: '大护身符槽已满（上限2格），请先卸下一枚' };
    }
    stash.splice(idx, 1);
    saveState.charms.largeEquipped.push(charm);
  }
  persistSave(saveState);
  return { ok: true, message: `已装入【${charm.name}】` };
}

function unequipCharm(saveState, charmId) {
  if (Array.isArray(saveState.charms.stash) && saveState.charms.stash.length >= MAX_CHARM_STASH) {
    return false;
  }
  let idx = saveState.charms.smallEquipped.findIndex((c) => c.charmId === charmId);
  if (idx !== -1) {
    const [removed] = saveState.charms.smallEquipped.splice(idx, 1);
    saveState.charms.stash.push(removed);
    persistSave(saveState);
    return true;
  }
  idx = saveState.charms.largeEquipped.findIndex((c) => c.charmId === charmId);
  if (idx !== -1) {
    const [removed] = saveState.charms.largeEquipped.splice(idx, 1);
    saveState.charms.stash.push(removed);
    persistSave(saveState);
    return true;
  }
  return false;
}

/**
 * 郑屠户一键卖野味（默认保留药材蛇胆/熊胆供白鹤药篓服食二选一）
 */
function sellAllMeats(saveState) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  let earned = 0;
  let soldCount = 0;
  const keys = Object.keys(saveState.materials || {});
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    const qty = Number(saveState.materials[k]) || 0;
    const cfg = prices[k];
    if (qty > 0 && cfg && cfg.category === 'meat') {
      earned += qty * cfg.sellPrice;
      soldCount += qty;
      delete saveState.materials[k];
    }
  }
  if (earned > 0) {
    earned = Math.round(earned * (1 + (bondTotals.meatSellBonusPct || 0)));
    saveState.gold += earned;
    persistSave(saveState);
  }
  return { earned, soldCount };
}

/**
 * 白鹤药篓：蛇胆/熊胆支持“服食永久涨丹田内力上限”或“卖钱”二选一
 */
function useOrSellHerb(saveState, herbId, mode) {
  const qty = Number(saveState.materials[herbId]) || 0;
  if (qty <= 0) return { ok: false, message: '行囊中暂无此药胆' };
  const cfg = (DataRegistry.getEquipmentSeed().lootPrices || {})[herbId];
  if (!cfg) return { ok: false, message: '未知药材' };

  saveState.materials[herbId] = qty - 1;
  if (saveState.materials[herbId] <= 0) {
    delete saveState.materials[herbId];
  }

  if (mode === 'consume_qi') {
    const addQi = Number(cfg.qiCapBonus) || 8;
    saveState.qiCap = (saveState.qiCap || 100) + addQi;
    persistSave(saveState);
    return { ok: true, message: `服食【${cfg.name}】，丹田内力上限永久 +${addQi}（当前 ${saveState.qiCap}）！` };
  }

  saveState.gold += cfg.sellPrice;
  persistSave(saveState);
  return { ok: true, message: `售出【${cfg.name}】，获得 ${cfg.sellPrice} 猎金！` };
}

/**
 * 苏月娘御膳冰窖：写入跨游戏共享协议 guofeng_matrix_save_v1
 * 标准字段：{ itemId, name, qty, rarity, sourceGame: "shanhai_archery", updatedAt }
 */
function loadMatrixIceCellar() {
  const list = PlatformAdapter.getStorage(ReleaseConfig.MATRIX_SAVE_KEY, []);
  return Array.isArray(list) ? list : [];
}

function depositMeatsToIceCellar(saveState, specificItemId) {
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  const cellar = loadMatrixIceCellar();
  const nowIso = PlatformAdapter.getBeijingIsoNow();
  let movedTotal = 0;

  const keys = specificItemId ? [specificItemId] : Object.keys(saveState.materials || {});
  for (let i = 0; i < keys.length; i += 1) {
    const itemId = keys[i];
    const qty = Number(saveState.materials[itemId]) || 0;
    const cfg = prices[itemId];
    if (qty <= 0 || !cfg || cfg.category !== 'meat') continue;

    let entry = cellar.find((row) => row.itemId === itemId && row.sourceGame === 'shanhai_archery');
    if (!entry) {
      entry = {
        itemId,
        name: cfg.name,
        qty: 0,
        rarity: cfg.rarity || 'common',
        sourceGame: 'shanhai_archery',
        updatedAt: nowIso
      };
      cellar.push(entry);
    }
    entry.qty += qty;
    entry.updatedAt = nowIso;
    movedTotal += qty;
    delete saveState.materials[itemId];
  }

  if (movedTotal > 0) {
    PlatformAdapter.setStorage(ReleaseConfig.MATRIX_SAVE_KEY, cellar);
    persistSave(saveState);
  }

  return { movedTotal, cellar };
}

/**
 * 江畔渔翁·古渡鱼篓：
 * 1. 用狩猎副产兑换行军鱼干茶韵增益（下一局生效）
 * 2. 将特产饵料按 guofeng_matrix_save_v1 契约写入共享存储（sourceGame: "shanhai_archery"），联动《黄河古渡垂钓》
 */
function exchangeFishJerkyBuff(saveState, jerkyId) {
  const fishery = (DataRegistry.getDialogues() && DataRegistry.getDialogues().riverFisherFishery) || {};
  const recipe = (fishery.jerkyRecipes || []).find((r) => r.id === jerkyId);
  if (!recipe) return { ok: false, message: '未找到该行军鱼干配方' };

  const haveQty = Number(saveState.materials[recipe.costItemId]) || 0;
  if (haveQty < recipe.costQty) {
    return {
      ok: false,
      message: `【${recipe.costItemName}】不足（需 ${recipe.costQty} 份，当前 ${haveQty} 份）`
    };
  }

  saveState.materials[recipe.costItemId] = haveQty - recipe.costQty;
  if (saveState.materials[recipe.costItemId] <= 0) {
    delete saveState.materials[recipe.costItemId];
  }

  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const mergedEffects = Object.assign({}, recipe.effects);
  mergedEffects.atkBonus = (Number(mergedEffects.atkBonus) || 0) + (bondTotals.jerkyBonusAtk || 0);
  applyNextRoundBuff(
    saveState,
    Object.assign(
      {
        teaId: recipe.id,
        teaName: recipe.name
      },
      mergedEffects
    )
  );
  return {
    ok: true,
    recipe,
    message: `渔翁炙好【${recipe.name}】，下一局出猎茶韵增益已备妥！`
  };
}

function craftAndDepositRiverBait(saveState, baitRecipeId, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const fishery = (DataRegistry.getDialogues() && DataRegistry.getDialogues().riverFisherFishery) || {};
  const recipe = (fishery.baitRecipes || []).find((r) => r.id === baitRecipeId);
  if (!recipe) return { ok: false, message: '未找到该古渡钓饵秘方' };

  const haveQty = Number(saveState.materials[recipe.costItemId]) || 0;
  if (haveQty < recipe.costQty) {
    return {
      ok: false,
      message: `【${recipe.costItemName}】不足（需 ${recipe.costQty} 份，当前 ${haveQty} 份）`
    };
  }

  saveState.materials[recipe.costItemId] = haveQty - recipe.costQty;
  if (saveState.materials[recipe.costItemId] <= 0) {
    delete saveState.materials[recipe.costItemId];
  }

  const critDouble = bondTotals.baitDoubleChance > 0 && rand() < bondTotals.baitDoubleChance;
  const finalQty = critDouble ? recipe.outputQty * 2 : recipe.outputQty;

  const matrixList = loadMatrixIceCellar();
  const nowIso = PlatformAdapter.getBeijingIsoNow();
  let entry = matrixList.find((row) => row.itemId === recipe.outputBaitId && row.sourceGame === 'shanhai_archery');
  if (!entry) {
    entry = {
      itemId: recipe.outputBaitId,
      name: recipe.outputName,
      qty: 0,
      rarity: recipe.rarity || 'magic',
      sourceGame: 'shanhai_archery',
      updatedAt: nowIso
    };
    matrixList.push(entry);
  }
  entry.qty += finalQty;
  entry.updatedAt = nowIso;

  PlatformAdapter.setStorage(ReleaseConfig.MATRIX_SAVE_KEY, matrixList);
  persistSave(saveState);
  return {
    ok: true,
    critDouble,
    addedQty: finalQty,
    baitId: recipe.outputBaitId,
    matrixList,
    message: critDouble
      ? `渔翁巧手暴击双倍！揉制【${recipe.outputName}】×${finalQty} 封入共享鱼篓！`
      : `揉制【${recipe.outputName}】×${finalQty} 封入共享鱼篓，可赴《黄河古渡垂钓》直接开竿！`
  };
}

function depositBaitsToMatrix(saveState, specificItemId) {
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  const matrixList = loadMatrixIceCellar();
  const nowIso = PlatformAdapter.getBeijingIsoNow();
  let movedTotal = 0;

  const keys = specificItemId ? [specificItemId] : Object.keys(saveState.materials || {});
  for (let i = 0; i < keys.length; i += 1) {
    const itemId = keys[i];
    const qty = Number(saveState.materials[itemId]) || 0;
    const cfg = prices[itemId];
    if (qty <= 0 || !cfg || cfg.category !== 'bait') continue;

    let entry = matrixList.find((row) => row.itemId === itemId && row.sourceGame === 'shanhai_archery');
    if (!entry) {
      entry = {
        itemId,
        name: cfg.name,
        qty: 0,
        rarity: cfg.rarity || 'magic',
        sourceGame: 'shanhai_archery',
        updatedAt: nowIso
      };
      matrixList.push(entry);
    }
    entry.qty += qty;
    entry.updatedAt = nowIso;
    movedTotal += qty;
    delete saveState.materials[itemId];
  }

  if (movedTotal > 0) {
    PlatformAdapter.setStorage(ReleaseConfig.MATRIX_SAVE_KEY, matrixList);
    persistSave(saveState);
  }
  return { movedTotal, matrixList };
}

/**
 * 铁手老胡铁匠铺：拆解蓝黄暗金装备得玄铁精粹 + 高级图纸合成
 */
function getEffectiveBlueprintGoldCost(saveState, rawGoldCost) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const disc = bondTotals.smithGoldDiscount || 0;
  return Math.max(1, Math.round((Number(rawGoldCost) || 0) * (1 - disc)));
}

function salvageBagEquipment(saveState, instanceId) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const idx = saveState.bagEquipment.findIndex((it) => it.instanceId === instanceId);
  if (idx === -1) return { ok: false, message: '未找到待拆解装备' };
  const item = saveState.bagEquipment[idx];
  let essenceGain = 1;
  let goldGain = 4;
  if (item.rarity === 'magic') {
    essenceGain = 2;
    goldGain = 8;
  } else if (item.rarity === 'rare') {
    essenceGain = 4;
    goldGain = 16;
  } else if (item.rarity === 'unique') {
    essenceGain = 12;
    goldGain = 45;
  }
  essenceGain += bondTotals.salvageBonusEssence || 0;
  saveState.bagEquipment.splice(idx, 1);
  saveState.essence = (saveState.essence || 0) + essenceGain;
  saveState.gold += goldGain;
  persistSave(saveState);
  return {
    ok: true,
    essenceGain,
    goldGain,
    message: `熔炼【${item.name}】，得玄铁精粹 ×${essenceGain}、碎银 +${goldGain}`
  };
}

function craftFromBlueprint(saveState, blueprintId, bonusForgedMeta) {
  if (!(saveState.unlockedBlueprints || []).includes(blueprintId)) {
    return { ok: false, message: '尚未猎获该锻造图谱' };
  }
  const bp = (DataRegistry.getEquipmentSeed().blueprints || []).find((b) => b.blueprintId === blueprintId);
  if (!bp) return { ok: false, message: '图谱不存在' };

  const effGoldCost = getEffectiveBlueprintGoldCost(saveState, bp.goldCost);
  if ((saveState.essence || 0) < bp.essenceCost) {
    return { ok: false, message: `玄铁精粹不足（需 ${bp.essenceCost}，当前 ${saveState.essence || 0}）` };
  }
  if (saveState.gold < effGoldCost) {
    return { ok: false, message: `猎金不足（需 ${effGoldCost}，当前 ${saveState.gold}）` };
  }

  saveState.essence -= bp.essenceCost;
  saveState.gold -= effGoldCost;

  const finalStats = Object.assign({}, bp.craftedItem.stats);
  let finalName = bp.craftedItem.name;
  let forgedTag = '';
  if (bonusForgedMeta && bonusForgedMeta.bonusStats) {
    const bKeys = Object.keys(bonusForgedMeta.bonusStats);
    for (let i = 0; i < bKeys.length; i += 1) {
      const k = bKeys[i];
      finalStats[k] = Math.round(((finalStats[k] || 0) + bonusForgedMeta.bonusStats[k]) * 100) / 100;
    }
    if (bonusForgedMeta.prefixLabel) {
      finalName = `${bonusForgedMeta.prefixLabel}·${finalName}`;
      forgedTag = bonusForgedMeta.gradeLabel || '';
    }
  }

  const crafted = {
    instanceId: `craft_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
    templateId: bp.blueprintId,
    name: finalName,
    slot: bp.craftedItem.slot,
    subType: bp.craftedItem.subType,
    rarity: bp.craftedItem.rarity,
    stats: finalStats,
    forgedGrade: forgedTag
  };
  const bagRes = addEquipmentToBag(saveState, crafted);
  persistSave(saveState);
  const suffix = bagRes.notice ? `（${bagRes.notice}）` : '';
  return {
    ok: true,
    crafted,
    spentGold: effGoldCost,
    overflowNotice: bagRes.notice,
    message: `老胡重锤出炉：【${crafted.name}】已收入行囊！${suffix}`
  };
}

function claimOfflineHerbGarden(saveState) {
  const bondTotals = StoryEngine.computeAggregateBondPassives(saveState);
  const yieldMult = bondTotals.herbYieldMult || 1.0;
  const now = Date.now();
  const last = (saveState.herbGarden && saveState.herbGarden.lastClaimMs) || (now - 15 * 60 * 1000);
  const elapsedMinutes = Math.max(0, Math.floor((now - last) / 60000));
  if (elapsedMinutes < 2) {
    return { ok: false, message: '药圃晨露尚在凝结，每满2分钟即可采收一次灵草津贴。' };
  }
  const cappedMin = Math.min(240, elapsedMinutes);
  const goldGain = Math.round(Math.max(8, Math.min(96, Math.floor(cappedMin * 0.8) + 6)) * yieldMult);
  const arrowsGain = Math.round(Math.max(3, Math.min(18, Math.floor(cappedMin / 10) + 3)) * yieldMult);
  saveState.gold += goldGain;
  saveState.arrows += arrowsGain;
  saveState.herbGarden.lastClaimMs = now;
  saveState.herbGarden.totalClaims = (saveState.herbGarden.totalClaims || 0) + 1;
  persistSave(saveState);
  return {
    ok: true,
    goldGain,
    arrowsGain,
    minutes: cappedMin,
    message: `采收白芷药圃晨露（累积 ${cappedMin} 分钟）：换得猎金 +${goldGain}、草药浸羽箭 +${arrowsGain}！`
  };
}

module.exports = {
  EQUIPMENT_SLOTS,
  MAX_BAG_EQUIPMENT,
  MAX_CHARM_STASH,
  PERSIST_WARN_COOLDOWN_MS,
  resetPersistWarnCooldown,
  addEquipmentToBag,
  addCharmToStash,
  enforceInventoryCaps,
  refundInFlightArrows,
  reserveHuntArrows,
  consumeInFlightArrow,
  addInFlightArrows,
  createDefaultSave,
  loadSave,
  persistSave,
  setDifficulty,
  validateSlotCompatibility,
  equipFromBag,
  unequipSlot,
  applyNextRoundBuff,
  consumeRoundBuffAfterHunt,
  computeEffectiveStats,
  getEffectiveBlueprintGoldCost,
  equipCharmFromStash,
  unequipCharm,
  sellAllMeats,
  useOrSellHerb,
  loadMatrixIceCellar,
  depositMeatsToIceCellar,
  exchangeFishJerkyBuff,
  craftAndDepositRiverBait,
  depositBaitsToMatrix,
  salvageBagEquipment,
  craftFromBlueprint,
  claimOfflineHerbGarden
};
