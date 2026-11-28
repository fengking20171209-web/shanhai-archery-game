'use strict';

/**
 * pkg_loot/PureBlacksmithV2.js
 * 《山海猎魂录》V2.0 纯粹化铁匠铺系统（下沉 pkg_loot，0 KB 主包增量）
 * 彻底移除一切装备锻造图纸逻辑，仅保留：
 * 1. 全身修理与装备拆解（产出【玄铁精粹】）
 * 2. 【神炉注灵】（每境首通第一幕赠 1 次，将白色底材点化为 ilvl = clvl + 4 的 3~6 词缀随机黄装）
 * 3. 严苛三部位打孔与五阶宝石镶嵌（仅头部冠胄、胸部身甲、正手弓弩可打 1 孔；副手箭袋与其余 6 槽锁死 0 孔）
 */

const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const ShanhaiLootCatalogV2 = require('./ShanhaiLootCatalogV2');
const CampaignFourActsV2 = require('./CampaignFourActsV2');

const STRICT_SOCKET_SLOTS = Object.freeze(['head', 'chest', 'mainHand']);
const FORBIDDEN_SOCKET_SLOTS = Object.freeze(['offHand', 'gloves', 'belt', 'boots', 'amulet', 'ringLeft', 'ringRight']);

function canItemEverSocket(item) {
  if (!item || typeof item !== 'object') return { allowed: false, reason: '无效装备' };
  const slot = String(item.slot || '');
  if (!STRICT_SOCKET_SLOTS.includes(slot)) {
    return { allowed: false, reason: '仅头部冠胄、胸部身甲与正手弓弩允许打孔镶嵌' };
  }
  const rar = String(item.rarity || 'white').toLowerCase();
  if (!['rare', 'set', 'unique', 'legendary'].includes(rar)) {
    return { allowed: false, reason: '仅亮金黄装、翠绿套装与暗金传奇允许打孔（限1孔）' };
  }
  return { allowed: true, maxSockets: 1 };
}

function repairAllEquipment(saveState) {
  if (!saveState || typeof saveState !== 'object') return { ok: false, message: '存档未就绪' };
  SaveContract.migrateEquipped5To10(saveState);
  let missingDur = 0;
  const slots = SaveContract.EQUIPMENT_SLOTS || [];
  for (let i = 0; i < slots.length; i += 1) {
    const it = saveState.equipped && saveState.equipped[slots[i]];
    if (!it) continue;
    const maxD = Math.max(20, Number(it.maxDurability) || 48);
    const curD = it.durability !== undefined ? Number(it.durability) : maxD;
    it.maxDurability = maxD;
    if (curD < maxD) {
      missingDur += (maxD - curD);
    }
  }
  if (missingDur <= 0) {
    for (let i = 0; i < slots.length; i += 1) {
      const it = saveState.equipped && saveState.equipped[slots[i]];
      if (it) {
        it.maxDurability = Math.max(20, Number(it.maxDurability) || 48);
        it.durability = it.maxDurability;
      }
    }
    return { ok: true, goldCost: 0, message: '全身披挂完好如初，无需修缮' };
  }
  const eff = SaveContract.computeEffectiveStats(saveState);
  const disc = Math.max(0.5, 1 - (Number(eff.smithGoldDiscount) || 0));
  const cost = Math.max(5, Math.round(missingDur * 4 * disc));
  if ((Number(saveState.gold) || 0) < cost) {
    return { ok: false, message: `修缮全身披挂需铜钱${cost}文，当前铜钱不足` };
  }
  saveState.gold -= cost;
  for (let i = 0; i < slots.length; i += 1) {
    const it = saveState.equipped && saveState.equipped[slots[i]];
    if (it) {
      it.durability = it.maxDurability || 48;
    }
  }
  SaveContract.persistSave(saveState);
  return { ok: true, goldCost: cost, repairedPoints: missingDur, message: `耗铜钱${cost}文，全身披挂已修缮完好！` };
}

function salvageBagItemForEssence(saveState, instanceId) {
  if (!saveState || !Array.isArray(saveState.bagEquipment)) return { ok: false, message: '行囊为空' };
  let idx = -1;
  if (instanceId) {
    idx = saveState.bagEquipment.findIndex((it) => it && it.instanceId === instanceId);
  } else {
    idx = saveState.bagEquipment.findIndex((it) => it && !it.locked && ['white', 'common', 'magic'].includes(String(it.rarity || 'white').toLowerCase()));
  }
  if (idx < 0) return { ok: false, message: '行囊中暂无可拆解的未加锁凡品或魔法装备' };
  const target = saveState.bagEquipment[idx];
  if (target.locked) return { ok: false, message: '该装备已加锁，请先解锁再拆解' };
  saveState.bagEquipment.splice(idx, 1);
  const rar = String(target.rarity || 'white').toLowerCase();
  const essGain = rar === 'unique' || rar === 'legendary' ? 4 : (rar === 'set' || rar === 'rare' ? 2 : 1);
  if (!saveState.materials) saveState.materials = {};
  saveState.materials.item_xuantie_essence = Math.min(9999, (Number(saveState.materials.item_xuantie_essence) || 0) + essGain);
  saveState.materials.refined_iron = Math.min(9999, (Number(saveState.materials.refined_iron) || 0) + essGain);
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    salvagedName: target.name,
    essenceGain: essGain,
    message: `拆解【${target.name}】，获得玄铁精粹×${essGain}！`
  };
}

function getAvailableImbueCharges(saveState) {
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const map = (prog && prog.imbueChargesByRealm) || {};
  const rk = ['normal', 'nightmare', 'hell'].includes(saveState.difficulty) ? saveState.difficulty : 'normal';
  return Math.max(0, Math.floor(Number(map[rk]) || 0));
}

function imbueWhiteEquipmentToRare(saveState, instanceId, rngFn) {
  if (!saveState || !Array.isArray(saveState.bagEquipment)) return { ok: false, message: '行囊为空' };
  const rk = ['normal', 'nightmare', 'hell'].includes(saveState.difficulty) ? saveState.difficulty : 'normal';
  const prog = CharacterProgression.ensureProgressionState(saveState);
  if (!prog.imbueChargesByRealm) prog.imbueChargesByRealm = {};
  const charges = Math.max(0, Math.floor(Number(prog.imbueChargesByRealm[rk]) || 0));
  if (charges < 1) {
    return { ok: false, message: '当前境界暂无【神炉注灵】次数（首通第一幕可获赠1次）' };
  }
  const idx = instanceId
    ? saveState.bagEquipment.findIndex((it) => it && it.instanceId === instanceId)
    : saveState.bagEquipment.findIndex((it) => it && ['white', 'common'].includes(String(it.rarity || 'white').toLowerCase()));
  if (idx < 0) {
    return { ok: false, message: '请先在行囊中准备一件凡品白色底材装备' };
  }
  const whiteItem = saveState.bagEquipment[idx];
  if (!['white', 'common'].includes(String(whiteItem.rarity || 'white').toLowerCase())) {
    return { ok: false, message: '神炉注灵仅限作用于凡品白色底材' };
  }

  const clvl = Math.max(1, Math.min(60, Number(prog.level) || 1));
  const ilvl = Math.max(1, Math.min(60, clvl + 4));
  const subSeed = Math.floor((typeof rngFn === 'function' ? rngFn() : Math.random()) * 0x7fffffff) || 20261129;
  const imbued = ShanhaiLootCatalogV2.generateSixStepRareEquipment({
    alvl: ilvl,
    slot: whiteItem.slot || 'mainHand',
    subSeed
  });
  imbued.maxSockets = STRICT_SOCKET_SLOTS.includes(imbued.slot) ? 1 : 0;
  imbued.sockets = 0;
  saveState.bagEquipment[idx] = imbued;
  prog.imbueChargesByRealm[rk] = charges - 1;
  CharacterProgression.prepareProgressionSignature(saveState);
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    ilvl,
    item: imbued,
    remainingCharges: prog.imbueChargesByRealm[rk],
    message: `神炉注灵圆满！化生亮金【${imbued.name}】（物等${ilvl}，${imbued.affixes.length}词缀）！`
  };
}

function findTargetEquipmentRef(saveState, targetSpec) {
  if (!saveState || !targetSpec) return null;
  if (targetSpec.slot && saveState.equipped && saveState.equipped[targetSpec.slot]) {
    return saveState.equipped[targetSpec.slot];
  }
  if (targetSpec.instanceId && Array.isArray(saveState.bagEquipment)) {
    return saveState.bagEquipment.find((it) => it && it.instanceId === targetSpec.instanceId) || null;
  }
  return null;
}

function punchSocketOnItem(saveState, targetSpec) {
  const item = findTargetEquipmentRef(saveState, targetSpec);
  if (!item) return { ok: false, message: '未找到待打孔装备' };
  const check = canItemEverSocket(item);
  if (!check.allowed) {
    item.maxSockets = 0;
    item.sockets = 0;
    return { ok: false, forbiddenSlot: true, message: check.reason };
  }
  if ((Number(item.sockets) || 0) >= 1) {
    return { ok: false, message: '该装备已打满1孔，不可重复凿孔' };
  }
  const mats = saveState.materials || (saveState.materials = {});
  const chiselQty = Math.floor(Number(mats.item_tiangong_chisel) || 0);
  const essQty = Math.floor(Number(mats.item_xuantie_essence) || 0);
  const eff = SaveContract.computeEffectiveStats(saveState);
  const disc = Math.max(0.5, 1 - (Number(eff.smithGoldDiscount) || 0));
  const goldCost = Math.round(1800 * disc);

  if (chiselQty >= 1) {
    mats.item_tiangong_chisel = chiselQty - 1;
    if (mats.item_tiangong_chisel <= 0) delete mats.item_tiangong_chisel;
  } else {
    if (essQty < 3 || (Number(saveState.gold) || 0) < goldCost) {
      return { ok: false, message: `打孔需【天工凿×1】或【玄铁精粹×3 + 铜钱${goldCost}文】` };
    }
    mats.item_xuantie_essence = essQty - 3;
    saveState.gold -= goldCost;
  }

  item.maxSockets = 1;
  item.sockets = 1;
  if (!Array.isArray(item.socketedGems)) item.socketedGems = [];
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    usedChisel: chiselQty >= 1,
    item,
    message: `天工开物！【${item.name}】成功凿开1枚镶孔！`
  };
}

function socketGemIntoItem(saveState, targetSpec, gemItemId) {
  const item = findTargetEquipmentRef(saveState, targetSpec);
  if (!item) return { ok: false, message: '未找到目标装备' };
  const check = canItemEverSocket(item);
  if (!check.allowed) {
    item.maxSockets = 0;
    return { ok: false, message: check.reason };
  }
  if ((Number(item.sockets) || 0) < 1) {
    return { ok: false, message: '该装备尚未打孔，请先凿开凹槽' };
  }
  if ((Array.isArray(item.socketedGems) && item.socketedGems.length >= 1) || item.socketedGem) {
    return { ok: false, message: '凹槽内已有宝石，可借昆仑乾坤炉退孔腾空' };
  }
  const mats = saveState.materials || {};
  const gemQty = Math.floor(Number(mats[gemItemId]) || 0);
  if (gemQty < 1) {
    return { ok: false, message: '行囊中缺少对应宝石或骷髅晶核' };
  }
  const gemSpec = CampaignFourActsV2.computeGemSocketBonus(gemItemId, item.slot);
  if (!gemSpec) {
    return { ok: false, message: '非法的镶嵌宝石类型' };
  }
  mats[gemItemId] = gemQty - 1;
  if (mats[gemItemId] <= 0) delete mats[gemItemId];
  item.maxSockets = 1;
  item.sockets = 1;
  item.socketedGems = [gemSpec];
  item.socketedGem = gemSpec;
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    gemSpec,
    item,
    message: `成功将【${gemSpec.name}】镶入【${item.name}】（${gemSpec.desc}）！`
  };
}

module.exports = {
  STRICT_SOCKET_SLOTS,
  FORBIDDEN_SOCKET_SLOTS,
  canItemEverSocket,
  repairAllEquipment,
  salvageBagItemForEssence,
  getAvailableImbueCharges,
  imbueWhiteEquipmentToRare,
  punchSocketOnItem,
  socketGemIntoItem
};
