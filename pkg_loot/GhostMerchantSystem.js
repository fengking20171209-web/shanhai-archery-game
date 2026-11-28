'use strict';

/**
 * pkg_loot/GhostMerchantSystem.js
 * 《山海猎魂录》V2.0【鬼市盲匠 · 陆千金】盲选鉴宝与三道防崩盘铁锁（下沉 pkg_loot，0 KB 主包增量）
 * 合规注意：全模块文案统一使用“盲选 / 鉴宝 / 探珍”，零涉敏字眼。
 */

const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const ShanhaiLootCatalogV2 = require('./ShanhaiLootCatalogV2');

const VENDOR_SELL_CAP_COPPER = 35000;
const STASH_GOLD_CAP_COPPER = 10000000;
const FIXED_RING_PRICE = 45000;
const FIXED_AMULET_PRICE = 58000;
const TOWN_REFRESH_TAX = 2500;

// 概率公示常量：蓝装 86.0% / 黄装 12.0% / 基础绿套 1.5%（不产夔王套）/ 暗金传奇 0.5%
const BLIND_PROBABILITY_DISCLOSURE = Object.freeze([
  { rarity: 'magic', label: '魔法蓝装', pctText: '86.0%', rate: 0.86 },
  { rarity: 'rare', label: '亮金黄装', pctText: '12.0%', rate: 0.12 },
  { rarity: 'set', label: '基础绿色套装（不含夔王套）', pctText: '1.5%', rate: 0.015 },
  { rarity: 'unique', label: '暗金传奇（未满30级按等级折算）', pctText: '0.5%', rate: 0.005 }
]);

const RANDOM_SILHOUETTE_POOL = Object.freeze([
  { slot: 'mainHand', silhouetteName: '古旧弓胎剪影', basePrice: 68000 },
  { slot: 'offHand', silhouetteName: '玄皮箭袋剪影', basePrice: 52000 },
  { slot: 'head', silhouetteName: '覆面冠胄剪影', basePrice: 48000 },
  { slot: 'chest', silhouetteName: '重甲猎衣剪影', basePrice: 72000 },
  { slot: 'gloves', silhouetteName: '赤铜射韝剪影', basePrice: 44000 },
  { slot: 'belt', silhouetteName: '兽纹束带剪影', basePrice: 42000 },
  { slot: 'boots', silhouetteName: '疾风战靴剪影', basePrice: 46000 }
]);

function rollFourArmorWeaponSilhouettes(rand) {
  const r = typeof rand === 'function' ? rand : Math.random;
  const out = [];
  for (let i = 0; i < 4; i += 1) {
    const spec = RANDOM_SILHOUETTE_POOL[Math.floor(r() * RANDOM_SILHOUETTE_POOL.length)];
    const jitter = Math.round((r() - 0.5) * 4000);
    const price = Math.max(42000, Math.min(72000, spec.basePrice + jitter));
    out.push({
      slotIndex: i + 2,
      slot: spec.slot,
      name: spec.silhouetteName,
      price,
      isFixedJewelry: false,
      soldOut: false
    });
  }
  return out;
}

function ensureGhostMerchantState(saveState, rand) {
  if (!saveState || typeof saveState !== 'object') {
    return { freeRefreshAvailable: true, shelf: [] };
  }
  if (!saveState.ghostMerchant || typeof saveState.ghostMerchant !== 'object') {
    saveState.ghostMerchant = {
      freeRefreshAvailable: true,
      refreshCount: 0,
      shelf: []
    };
  }
  const gm = saveState.ghostMerchant;
  if (!Array.isArray(gm.shelf) || gm.shelf.length !== 6) {
    gm.shelf = [
      { slotIndex: 0, slot: 'ringLeft', name: '未鉴古铜扳指', price: FIXED_RING_PRICE, isFixedJewelry: true, soldOut: false },
      { slotIndex: 1, slot: 'amulet', name: '未鉴玄玉佩饰', price: FIXED_AMULET_PRICE, isFixedJewelry: true, soldOut: false },
      ...rollFourArmorWeaponSilhouettes(rand)
    ];
  } else {
    // 铁锁 1：前两格固定常驻扳指与玉佩，买完即补免刷新费
    gm.shelf[0] = { slotIndex: 0, slot: 'ringLeft', name: '未鉴古铜扳指', price: FIXED_RING_PRICE, isFixedJewelry: true, soldOut: false };
    gm.shelf[1] = { slotIndex: 1, slot: 'amulet', name: '未鉴玄玉佩饰', price: FIXED_AMULET_PRICE, isFixedJewelry: true, soldOut: false };
  }
  return gm;
}

function markPostHuntFreeRefresh(saveState) {
  const gm = ensureGhostMerchantState(saveState);
  gm.freeRefreshAvailable = true;
}

function refreshGhostMerchantShelf(saveState, options) {
  const opts = options || {};
  const gm = ensureGhostMerchantState(saveState, opts.rngFn);
  const isFree = Boolean(gm.freeRefreshAvailable || opts.forceFree);
  const fee = isFree ? 0 : TOWN_REFRESH_TAX;
  if (fee > 0 && (Number(saveState.gold) || 0) < fee) {
    return { ok: false, message: `站城连续刷新鬼市货架需铜钱${fee}文，当前铜钱不足` };
  }
  if (fee > 0) {
    saveState.gold -= fee;
  }
  gm.freeRefreshAvailable = false;
  gm.refreshCount = (Number(gm.refreshCount) || 0) + 1;
  const four = rollFourArmorWeaponSilhouettes(opts.rngFn);
  gm.shelf = [
    { slotIndex: 0, slot: 'ringLeft', name: '未鉴古铜扳指', price: FIXED_RING_PRICE, isFixedJewelry: true, soldOut: false },
    { slotIndex: 1, slot: 'amulet', name: '未鉴玄玉佩饰', price: FIXED_AMULET_PRICE, isFixedJewelry: true, soldOut: false },
    ...four
  ];
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    fee,
    shelf: gm.shelf,
    message: fee > 0 ? `耗铜钱${fee}文换一批盲选古器！` : '每战回营免费换新盲选货架！'
  };
}

function collectOwnedUniqueIds(saveState) {
  const owned = new Set();
  if (!saveState || typeof saveState !== 'object') return owned;
  const addFrom = (it) => {
    if (!it || typeof it !== 'object') return;
    const uid = it.uniqueId || it.templateId || '';
    if (uid && ['unique', 'legendary'].includes(String(it.rarity || '').toLowerCase())) {
      owned.add(String(uid));
    }
  };
  const eq = saveState.equipped || {};
  Object.keys(eq).forEach((k) => addFrom(eq[k]));
  (saveState.bagEquipment || []).forEach(addFrom);
  if (saveState.qiankunStash && Array.isArray(saveState.qiankunStash.equipment)) {
    saveState.qiankunStash.equipment.forEach(addFrom);
  }
  return owned;
}

/**
 * 执行单次盲选购买（寻珍率对盲选严格无效，完整执行三道防崩盘铁锁）
 */
function blindSelectPurchase(saveState, shelfIndex, rngFn, opts) {
  if (!saveState || typeof saveState !== 'object') return { ok: false, message: '存档未就绪' };
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const gm = ensureGhostMerchantState(saveState, rand);
  const idx = Math.floor(Number(shelfIndex));
  const entry = gm.shelf[idx];
  if (!entry) return { ok: false, message: '无效的鬼市货位' };
  if (!entry.isFixedJewelry && entry.soldOut) {
    return { ok: false, message: '该剪影古器已售罄，请回营或付费刷新货架' };
  }
  const bagCap = SaveContract.getEffectiveBagCap(saveState);
  if (Array.isArray(saveState.bagEquipment) && saveState.bagEquipment.length >= bagCap) {
    return { ok: false, message: '随身行囊已满，请先清理空位再鉴宝' };
  }
  if ((Number(saveState.gold) || 0) < entry.price) {
    return { ok: false, message: `盲选此器需铜钱${entry.price}文，当前铜钱不足` };
  }

  saveState.gold -= entry.price;
  if (!entry.isFixedJewelry) {
    entry.soldOut = true;
  }
  // 铁锁 1：扳指与玉佩买完即补免刷新费（保持 soldOut = false）

  const prog = CharacterProgression.ensureProgressionState(saveState);
  const clvl = Math.max(1, Math.min(60, Number(prog.level) || 1));
  const delta = -5 + Math.floor(rand() * 10); // rand(-5, 4)
  const ilvl = Math.max(1, Math.min(60, clvl + delta));

  // 铁锁 2：防具与弓弩默认凡品底材(70%)，买下时升为百炼概率 25%、升为天工概率锁死 5%！
  let forcedTier = 'fanpin';
  if (!entry.isFixedJewelry) {
    const tierRoll = rand();
    if (tierRoll < 0.05) forcedTier = 'tiangong';
    else if (tierRoll < 0.30) forcedTier = 'bailian';
    else forcedTier = 'fanpin';
  }

  // 铁锁 3：未满 30 级暗金率乘 (clvl / 30)；同名已持有暗金自动降级为双倍耐久亮金黄装！
  const uniqueChance = 0.005 * (clvl < 30 ? (clvl / 30) : 1.0);
  const setChance = 0.015;
  const rareChance = 0.120;
  const rRoll = rand();
  let rolledRarity = 'magic';
  if (rRoll < uniqueChance) rolledRarity = 'unique';
  else if (rRoll < uniqueChance + setChance) rolledRarity = 'set';
  else if (rRoll < uniqueChance + setChance + rareChance) rolledRarity = 'rare';

  let created = null;
  let downgradedDuplicateUnique = false;

  if (rolledRarity === 'unique') {
    const cand = ShanhaiLootCatalogV2.rollV2UniqueItem({ alvl: ilvl, slot: entry.slot, rngFn: rand });
    const ownedSet = collectOwnedUniqueIds(saveState);
    if (cand && ownedSet.has(String(cand.uniqueId || cand.templateId))) {
      downgradedDuplicateUnique = true;
      created = ShanhaiLootCatalogV2.generateSixStepRareEquipment({
        alvl: ilvl,
        slot: entry.slot,
        forcedTier,
        subSeed: Math.floor(rand() * 0x7fffffff) || 13579
      });
      const baseDur = Math.max(30, Number(created.maxDurability) || 48);
      created.maxDurability = baseDur * 2;
      created.durability = baseDur * 2;
    } else {
      created = cand;
    }
  } else if (rolledRarity === 'set') {
    // 严格锁死：鬼市绝不产出【荒古夔王战衣】（inKuiOxValley: false）
    created = ShanhaiLootCatalogV2.rollV2SetPiece({ alvl: ilvl, slot: entry.slot, inKuiOxValley: false, rngFn: rand });
  } else if (rolledRarity === 'rare') {
    created = ShanhaiLootCatalogV2.generateSixStepRareEquipment({
      alvl: ilvl,
      slot: entry.slot,
      forcedTier,
      subSeed: Math.floor(rand() * 0x7fffffff) || 24680
    });
  } else {
    created = ShanhaiLootCatalogV2.generateMagicEquipmentV2({
      alvl: ilvl,
      slot: entry.slot,
      forcedTier,
      rngFn: rand
    });
  }

  created.tierGrade = created.tierGrade || forcedTier;
  if (!Array.isArray(saveState.bagEquipment)) saveState.bagEquipment = [];
  saveState.bagEquipment.push(created);
  if (!(opts && opts.skipPersist)) {
    SaveContract.persistSave(saveState);
  }

  return {
    ok: true,
    ilvl,
    forcedTier,
    downgradedDuplicateUnique,
    item: created,
    message: downgradedDuplicateUnique
      ? `同名暗金化生双倍耐久亮金：【${created.name}】！`
      : `鬼市盲选开匣：获得【${created.name}】！`
  };
}

/**
 * 3,000 人盲匠压力测试模拟：验证 5% 天工底材闸门、零夔王套泄露与毕业天工黄弓稀缺度
 */
function simulateGhostMerchantStressTest(options, pullsArg) {
  const opts = typeof options === 'number'
    ? { players: options, pullsPerPlayer: pullsArg || 4 }
    : (options || {});
  const players = Math.max(100, Number(opts.players) || 3000);
  const pullsPerPlayer = Math.max(1, Number(opts.pullsPerPlayer) || 4);
  const rand = ShanhaiLootCatalogV2.createMulberry32(opts.seed || 20261129);
  let totalArmorWeaponPulls = 0;
  let tiangongCount = 0;
  let bailianCount = 0;
  let fanpinCount = 0;
  let kuiOxLeakCount = 0;
  let nearBisTiangongBows = 0;

  for (let p = 0; p < players; p += 1) {
    const s = {
      gold: 9999999,
      difficulty: 'hell',
      progression: { level: 60 },
      equipped: {},
      bagEquipment: [],
      qiankunStash: { equipment: [] }
    };
    for (let k = 0; k < pullsPerPlayer; k += 1) {
      const gm = ensureGhostMerchantState(s, rand);
      gm.shelf[2] = { slotIndex: 2, slot: 'mainHand', name: '古旧弓胎剪影', price: 68000, isFixedJewelry: false, soldOut: false };
      s.bagEquipment.length = 0;
      const out = blindSelectPurchase(s, 2, rand, { skipPersist: true });
      if (out.ok) {
        totalArmorWeaponPulls += 1;
        if (out.forcedTier === 'tiangong') tiangongCount += 1;
        else if (out.forcedTier === 'bailian') bailianCount += 1;
        else fanpinCount += 1;
        if (out.item && out.item.setId === 'set_kui_ox_king') kuiOxLeakCount += 1;
        if (
          out.forcedTier === 'tiangong'
          && out.item
          && out.item.rarity === 'rare'
          && ['near_bis', 'godly'].includes(ShanhaiLootCatalogV2.classifyRareQuality(out.item))
        ) {
          nearBisTiangongBows += 1;
        }
      }
    }
  }

  const tiangongPct = totalArmorWeaponPulls > 0 ? (tiangongCount / totalArmorWeaponPulls) * 100 : 0;
  return {
    players,
    pullsPerPlayer,
    totalArmorWeaponPulls,
    tiangongCount,
    bailianCount,
    fanpinCount,
    tiangongPct: Math.round(tiangongPct * 100) / 100,
    kuiOxLeakCount,
    nearBisTiangongBows
  };
}

module.exports = {
  VENDOR_SELL_CAP_COPPER,
  STASH_GOLD_CAP_COPPER,
  FIXED_RING_PRICE,
  FIXED_AMULET_PRICE,
  TOWN_REFRESH_TAX,
  BLIND_PROBABILITY_DISCLOSURE,
  ensureGhostMerchantState,
  markPostHuntFreeRefresh,
  refreshGhostMerchantShelf,
  blindSelectPurchase,
  simulateGhostMerchantStressTest
};
