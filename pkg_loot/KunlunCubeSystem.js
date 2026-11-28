'use strict';

/**
 * pkg_loot/KunlunCubeSystem.js
 * 《山海猎魂录》V2.0【昆仑乾坤炉】12格独立储物与六大无药水炼化配方系统（下沉 pkg_loot，0 KB 主包增量）
 * 配方清单：
 * 1. 3 颗同种同阶宝石/骷髅 -> 1 颗高一阶宝石（碎裂->裂开->标准->无瑕->完美）
 * 2. 3 枚魔法戒指 ⇄ 1 条魔法玉佩（ilvl = Math.floor(0.75 * clvl)）
 * 3. 1 枚魔法戒指 + 1 颗完美四色宝石 -> 必出 21%~30% 对应单系抗性戒指
 * 4. 6 颗完美骷髅 + 1 件黄装 -> 重随同底材黄装词缀
 * 5. 1 张破界回城符 + 1 颗碎裂宝石 + 已镶嵌装备 -> 销毁孔内旧宝石无损腾空凹槽
 * 6. 通关当前难度第四幕后，在第一幕营地放入 雷兽残骨 + 破界符册 -> 撕裂开启赤色秘境【流波夔牛谷】
 */

const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const ShanhaiLootCatalogV2 = require('./ShanhaiLootCatalogV2');
const CampaignFourActsV2 = require('./CampaignFourActsV2');

const CUBE_GRID_COLS = 3;
const CUBE_GRID_ROWS = 4;
const CUBE_CAPACITY = 12;

function ensureKunlunCubeState(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return { unlocked: false, storageItems: [], kuiOxPortalOpen: false };
  }
  const prog = CharacterProgression.ensureProgressionState(saveState);
  if (!saveState.kunlunCube || typeof saveState.kunlunCube !== 'object') {
    saveState.kunlunCube = {
      unlocked: Boolean(prog.hasKunlunCube || (saveState.materials && saveState.materials.relic_kunlun_cube > 0)),
      storageItems: [],
      kuiOxPortalOpen: Boolean(prog.kuiOxPortalOpen)
    };
  }
  const cube = saveState.kunlunCube;
  if (prog.hasKunlunCube || (saveState.materials && saveState.materials.relic_kunlun_cube > 0)) {
    cube.unlocked = true;
  }
  if (!Array.isArray(cube.storageItems)) cube.storageItems = [];
  if (cube.storageItems.length > CUBE_CAPACITY) {
    cube.storageItems.length = CUBE_CAPACITY;
  }
  return cube;
}

// 配方 1：3 颗同种同阶宝石/骷髅 -> 升阶为 1 颗高一阶宝石
function transmuteUpgradeGems(saveState, gemItemId) {
  const mats = (saveState && saveState.materials) || {};
  let targetId = gemItemId;
  if (!targetId) {
    const keys = Object.keys(mats);
    for (let i = 0; i < keys.length; i += 1) {
      const p = CampaignFourActsV2.parseGemItemId(keys[i]);
      if (p && p.tier < 5 && Math.floor(Number(mats[keys[i]]) || 0) >= 3) {
        targetId = keys[i];
        break;
      }
    }
  }
  const parsed = CampaignFourActsV2.parseGemItemId(targetId);
  if (!parsed || parsed.tier >= 5) {
    return { ok: false, message: '未找到满3颗的可升阶同种宝石（完美宝石已至顶阶）' };
  }
  const curQty = Math.floor(Number(mats[targetId]) || 0);
  if (curQty < 3) {
    return { ok: false, message: `需3颗【${parsed.name}】方可升阶（当前${curQty}颗）` };
  }
  const nextId = CampaignFourActsV2.getGemItemId(parsed.kind, parsed.tier + 1);
  const nextMeta = CampaignFourActsV2.parseGemItemId(nextId);
  mats[targetId] = curQty - 3;
  if (mats[targetId] <= 0) delete mats[targetId];
  mats[nextId] = Math.min(9999, Math.floor(Number(mats[nextId]) || 0) + 1);
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    recipe: 'gem_upgrade',
    outputItemId: nextId,
    outputName: nextMeta ? nextMeta.name : nextId,
    message: `乾坤凝粹！三颗${parsed.name}升阶为【${nextMeta ? nextMeta.name : nextId}】×1！`
  };
}

// 配方 2：3 枚魔法戒指 ⇄ 1 条魔法玉佩（ilvl = Math.floor(0.75 * clvl)）
function transmuteMagicJewelrySwap(saveState, mode, rngFn) {
  const bag = Array.isArray(saveState && saveState.bagEquipment) ? saveState.bagEquipment : [];
  const wantAmulet = mode !== 'amulet_to_ring';
  const matchIndices = [];
  for (let i = 0; i < bag.length; i += 1) {
    const it = bag[i];
    if (!it || it.locked || String(it.rarity || '').toLowerCase() !== 'magic') continue;
    const isRing = SaveContract.isRingLikeItem(it);
    const isAmul = SaveContract.isAmuletLikeItem(it);
    if ((wantAmulet && isRing) || (!wantAmulet && isAmul)) {
      matchIndices.push(i);
      if (matchIndices.length === 3) break;
    }
  }
  if (matchIndices.length < 3) {
    return {
      ok: false,
      message: wantAmulet
        ? '行囊内需至少3枚未加锁【魔法蓝装戒指】方可合炼魔法玉佩'
        : '行囊内需至少3条未加锁【魔法蓝装玉佩】方可合炼魔法戒指'
    };
  }
  for (let k = matchIndices.length - 1; k >= 0; k -= 1) {
    bag.splice(matchIndices[k], 1);
  }
  const clvl = Math.max(1, Number(saveState.progression && saveState.progression.level) || 1);
  const ilvl = Math.max(1, Math.min(60, Math.floor(0.75 * clvl)));
  const created = ShanhaiLootCatalogV2.generateMagicEquipmentV2({
    alvl: ilvl,
    slot: wantAmulet ? 'amulet' : 'ringLeft',
    rngFn
  });
  bag.push(created);
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    recipe: 'magic_jewelry_swap',
    ilvl,
    item: created,
    message: `乾坤互易！炼成物等${ilvl}【${created.name}】！`
  };
}

// 配方 3：1 枚魔法戒指 + 1 颗完美四色宝石 -> 必出 21%~30% 对应单系抗性戒指
function transmutePrismaticSingleResistRing(saveState, gemKind, rngFn) {
  const bag = Array.isArray(saveState && saveState.bagEquipment) ? saveState.bagEquipment : [];
  const mats = (saveState && saveState.materials) || {};
  const ringIdx = bag.findIndex((it) => it && !it.locked && String(it.rarity || '').toLowerCase() === 'magic' && SaveContract.isRingLikeItem(it));
  if (ringIdx < 0) {
    return { ok: false, message: '行囊内缺少未加锁的【魔法蓝装戒指】' };
  }
  const fourElemKinds = ['ruby', 'sapphire', 'topaz', 'emerald'];
  let chosenKind = fourElemKinds.includes(gemKind) ? gemKind : '';
  if (!chosenKind) {
    for (let i = 0; i < fourElemKinds.length; i += 1) {
      const gid = CampaignFourActsV2.getGemItemId(fourElemKinds[i], 5);
      if (Math.floor(Number(mats[gid]) || 0) >= 1) {
        chosenKind = fourElemKinds[i];
        break;
      }
    }
  }
  if (!chosenKind) {
    return { ok: false, message: '需1颗完美四色宝石（红/蓝/黄/绿完美玉）方可炼制单抗戒指' };
  }
  const perfId = CampaignFourActsV2.getGemItemId(chosenKind, 5);
  if (Math.floor(Number(mats[perfId]) || 0) < 1) {
    return { ok: false, message: '所选完美四色宝石数量不足' };
  }
  const parsed = CampaignFourActsV2.parseGemItemId(perfId);
  const resKey = parsed.kindDef.ringResistKey;
  const resLabel = parsed.kindDef.ringResistLabel;
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const rollRes = 21 + Math.floor(rand() * 10); // 21%~30%

  mats[perfId] -= 1;
  if (mats[perfId] <= 0) delete mats[perfId];
  const oldRing = bag[ringIdx];
  const newRing = {
    instanceId: `cube_res_ring_${Date.now()}_${Math.floor(rand() * 10000)}`,
    uid: `cube_res_ring_${Date.now()}_${Math.floor(rand() * 10000)}`,
    templateId: oldRing.templateId || 'base_ring_t1',
    name: `辟劫之${resLabel.slice(0, 2)}扳指`,
    slot: 'ringLeft',
    subType: 'ring',
    rarity: 'magic',
    reqLevel: Math.max(12, Number(oldRing.reqLevel) || 12),
    maxSockets: 0,
    sockets: 0,
    stats: { [resKey]: rollRes, maxHp: 12 },
    affixes: [{ key: resKey, label: resLabel, value: rollRes, text: `${resLabel}+${rollRes}%` }]
  };
  bag[ringIdx] = newRing;
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    recipe: 'single_resist_ring',
    resistKey: resKey,
    resistValue: rollRes,
    item: newRing,
    message: `乾坤辟劫！炼成【${newRing.name}】（${resLabel} +${rollRes}%）！`
  };
}

// 配方 4：6 颗完美骷髅 + 1 件黄装 -> 重随同底材黄装词缀
function transmuteRerollRareWithSkulls(saveState, instanceId, rngFn) {
  const bag = Array.isArray(saveState && saveState.bagEquipment) ? saveState.bagEquipment : [];
  const mats = (saveState && saveState.materials) || {};
  const skullId = 'gem_skull_t5';
  const skullQty = Math.floor(Number(mats[skullId]) || 0);
  if (skullQty < 6) {
    return { ok: false, message: `重铸黄装需6颗【完美骷髅晶核】（当前${skullQty}/6颗）` };
  }
  const idx = instanceId
    ? bag.findIndex((it) => it && it.instanceId === instanceId)
    : bag.findIndex((it) => it && !it.locked && String(it.rarity || '').toLowerCase() === 'rare');
  if (idx < 0) {
    return { ok: false, message: '行囊中未找到未加锁的【亮金黄装】' };
  }
  const oldRare = bag[idx];
  const clvl = Math.max(1, Number(saveState.progression && saveState.progression.level) || 1);
  const newAlvl = Math.max(1, Math.min(60, Math.floor(0.4 * (oldRare.itemLevel || oldRare.alvl || clvl) + 0.4 * clvl) + 6));
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const origTplId = oldRare.templateId || oldRare.baseId || '';
  const exactBase = (Array.isArray(ShanhaiLootCatalogV2.THREE_TIER_BASES)
    ? ShanhaiLootCatalogV2.THREE_TIER_BASES.find((b) => (b.baseId || b.id) === origTplId)
    : null) || (origTplId ? {
    baseId: origTplId,
    name: oldRare.baseName || oldRare.name,
    tier: oldRare.baseTier || oldRare.tierGrade || 'fanpin',
    tierLabel: oldRare.baseTierLabel || '',
    slot: oldRare.slot || 'mainHand',
    subType: oldRare.subType || 'two_hand_bow',
    minLv: 1,
    maxSockets: Number(oldRare.maxSockets) || 0,
    baseStats: {},
    requirements: oldRare.requirements ? Object.assign({}, oldRare.requirements) : undefined
  } : null);
  const rerolled = ShanhaiLootCatalogV2.generateSixStepRareEquipment({
    alvl: newAlvl,
    slot: oldRare.slot || 'mainHand',
    forcedTier: oldRare.baseTier || oldRare.tierGrade || '',
    baseTemplate: exactBase || undefined,
    subSeed: Math.floor(rand() * 0x7fffffff) || 888888
  });
  rerolled.instanceId = oldRare.instanceId || rerolled.instanceId;
  rerolled.uid = oldRare.uid || rerolled.uid;
  rerolled.maxSockets = Math.max(Number(oldRare.maxSockets) || 0, Number(rerolled.maxSockets) || 0);
  rerolled.sockets = Math.max(0, Number(oldRare.sockets) || 0);
  rerolled.socketedGems = Array.isArray(oldRare.socketedGems) ? oldRare.socketedGems.slice() : [];
  rerolled.socketedGem = oldRare.socketedGem || null;
  if (oldRare.maxDurability !== undefined) rerolled.maxDurability = oldRare.maxDurability;
  if (oldRare.durability !== undefined) rerolled.durability = oldRare.durability;
  mats[skullId] = skullQty - 6;
  if (mats[skullId] <= 0) delete mats[skullId];
  bag[idx] = rerolled;
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    recipe: 'six_skulls_reroll_rare',
    item: rerolled,
    message: `六骷洗练！【${rerolled.name}】保留原底材与镶嵌重塑（${rerolled.affixes.length}词缀）！`
  };
}

// 配方 5：1 张破界回城符 + 1 颗碎裂宝石 + 已镶嵌装备 -> 销毁孔内旧宝石无损腾空凹槽
function transmuteUnsocketEquipment(saveState, targetSpec) {
  const mats = (saveState && saveState.materials) || {};
  const scrollQty = Math.floor(Number(mats.scroll_realm_portal) || 0);
  if (scrollQty < 1) {
    return { ok: false, message: '退孔需消耗1张【破界回城符】' };
  }
  let chippedId = '';
  const keys = Object.keys(mats);
  for (let i = 0; i < keys.length; i += 1) {
    const p = CampaignFourActsV2.parseGemItemId(keys[i]);
    if (p && p.tier === 1 && Math.floor(Number(mats[keys[i]]) || 0) >= 1) {
      chippedId = keys[i];
      break;
    }
  }
  if (!chippedId) {
    return { ok: false, message: '退孔需消耗1颗任意【碎裂宝石】' };
  }

  let targetItem = null;
  if (targetSpec && targetSpec.slot && saveState.equipped && saveState.equipped[targetSpec.slot]) {
    targetItem = saveState.equipped[targetSpec.slot];
  } else if (targetSpec && targetSpec.instanceId && Array.isArray(saveState.bagEquipment)) {
    targetItem = saveState.bagEquipment.find((it) => it && it.instanceId === targetSpec.instanceId) || null;
  } else {
    const eqSlots = SaveContract.EQUIPMENT_SLOTS || [];
    for (let si = 0; si < eqSlots.length; si += 1) {
      const eq = saveState.equipped && saveState.equipped[eqSlots[si]];
      if (eq && ((Array.isArray(eq.socketedGems) && eq.socketedGems.length > 0) || eq.socketedGem)) {
        targetItem = eq;
        break;
      }
    }
    if (!targetItem && Array.isArray(saveState.bagEquipment)) {
      targetItem = saveState.bagEquipment.find((it) => it && ((Array.isArray(it.socketedGems) && it.socketedGems.length > 0) || it.socketedGem)) || null;
    }
  }
  if (!targetItem || (!targetItem.socketedGem && (!Array.isArray(targetItem.socketedGems) || targetItem.socketedGems.length === 0))) {
    return { ok: false, message: '未找到已镶嵌宝石的装备' };
  }

  mats.scroll_realm_portal = scrollQty - 1;
  if (mats.scroll_realm_portal <= 0) delete mats.scroll_realm_portal;
  mats[chippedId] -= 1;
  if (mats[chippedId] <= 0) delete mats[chippedId];
  targetItem.socketedGems = [];
  targetItem.socketedGem = null;
  targetItem.sockets = 1;
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    recipe: 'unsocket_keep_hole',
    item: targetItem,
    message: `退孔圆满！【${targetItem.name}】旧宝石已化去，凹槽完好腾空！`
  };
}

// 配方 6：通关当前难度第四幕后，在第一幕营地放入 雷兽残骨 + 破界符册 -> 撕裂开启赤色秘境【流波夔牛谷】
function transmuteOpenKuiOxPortal(saveState, options) {
  const opts = options || {};
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const realm = ['normal', 'nightmare', 'hell'].includes(saveState.difficulty) ? saveState.difficulty : 'normal';
  const clearedAct4 = Boolean(
    (prog.realmClearBlessings && prog.realmClearBlessings[realm])
    || (saveState.statsRecord && Array.isArray(saveState.statsRecord.defeatedBossIds) && saveState.statsRecord.defeatedBossIds.includes('chaos_devourer_beast'))
  );
  if (!clearedAct4 && !opts.bypassClearCheck) {
    return { ok: false, message: '需先通关当前境界第四幕【混沌封魔殿】，方可撕裂流波秘境裂隙' };
  }
  const inAct1Camp = opts.inAct1Camp !== false;
  if (!inAct1Camp) {
    return { ok: false, message: '须在第一幕【青松迷雾林】古营方可共鸣雷兽残骨' };
  }
  const mats = (saveState && saveState.materials) || {};
  const boneQty = Math.floor(Number(mats.relic_thunder_beast_bone) || 0);
  const tomeQty = Math.floor(Number(mats.tome_realm_portal) || 0);
  if (boneQty < 1 || tomeQty < 1) {
    return { ok: false, message: '需齐备【雷兽残骨×1 + 破界符册×1】方可开启【流波夔牛谷】' };
  }
  const cube = ensureKunlunCubeState(saveState);
  cube.kuiOxPortalOpen = true;
  prog.kuiOxPortalOpen = true;
  CharacterProgression.prepareProgressionSignature(saveState);
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    recipe: 'open_kui_ox_valley',
    portalOpen: true,
    message: '赤色空间裂隙轰然洞开！隐藏秘境【流波夔牛谷】已就绪（击败牛王后回城仍可无限重开）！'
  };
}

module.exports = {
  CUBE_GRID_COLS,
  CUBE_GRID_ROWS,
  CUBE_CAPACITY,
  ensureKunlunCubeState,
  transmuteUpgradeGems,
  transmuteMagicJewelrySwap,
  transmutePrismaticSingleResistRing,
  transmuteRerollRareWithSkulls,
  transmuteUnsocketEquipment,
  transmuteOpenKuiOxPortal
};
