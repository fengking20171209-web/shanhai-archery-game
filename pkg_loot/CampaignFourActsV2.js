'use strict';

/**
 * pkg_loot/CampaignFourActsV2.js
 * 《山海猎魂录》正统四幕战役里程碑奖励、古卷任务、碎魂神炉敲石与五阶宝石表（下沉 pkg_loot，0 KB 主包增量）
 */

const CharacterProgression = require('../core/CharacterProgression');
const MartialArts = require('../core/MartialArts');

// 五阶宝石与骷髅晶核元数据（碎裂 -> 裂开 -> 标准 -> 无瑕 -> 完美）
const GEM_TIERS = Object.freeze([
  { tier: 1, prefix: '碎裂', key: 'chipped' },
  { tier: 2, prefix: '裂开', key: 'flawed' },
  { tier: 3, prefix: '标准', key: 'normal' },
  { tier: 4, prefix: '无瑕', key: 'flawless' },
  { tier: 5, prefix: '完美', key: 'perfect' }
]);

const GEM_KINDS = Object.freeze([
  {
    kind: 'ruby',
    color: 'red',
    nameCore: '赤炎红玉',
    weaponStats: [4, 7, 11, 16, 24], // 武器加火焰箭伤
    armorStats: [12, 20, 30, 42, 58], // 头/胸加最大气血
    ringResistKey: 'fireResist',
    ringResistLabel: '火焰抗性'
  },
  {
    kind: 'sapphire',
    color: 'blue',
    nameCore: '沧溟蓝玉',
    weaponStats: [3, 6, 10, 15, 22], // 武器加冰冷箭伤
    armorStats: [10, 18, 26, 36, 50], // 头/胸加丹田灵力
    ringResistKey: 'iceResist',
    ringResistLabel: '冰冷抗性'
  },
  {
    kind: 'topaz',
    color: 'yellow',
    nameCore: '惊雷黄玉',
    weaponStats: [5, 9, 14, 20, 30], // 武器加闪电箭伤
    armorStats: [8, 12, 16, 20, 26], // 头/胸加装备寻珍率
    ringResistKey: 'lightningResist',
    ringResistLabel: '闪电抗性'
  },
  {
    kind: 'emerald',
    color: 'green',
    nameCore: '碧毒翠玉',
    weaponStats: [4, 7, 11, 16, 24], // 武器加毒素箭伤
    armorStats: [3, 5, 7, 10, 14], // 头/胸加身法
    ringResistKey: 'poisonResist',
    ringResistLabel: '毒素抗性'
  },
  {
    kind: 'amethyst',
    color: 'purple',
    nameCore: '紫府晶玉',
    weaponStats: [35, 60, 95, 135, 185], // 武器加命中值
    armorStats: [3, 5, 7, 10, 14], // 头/胸加臂力
    ringResistKey: '',
    ringResistLabel: ''
  },
  {
    kind: 'diamond',
    color: 'white',
    nameCore: '太白金刚钻',
    weaponStats: [3, 5, 8, 11, 15], // 武器加破甲穿透
    armorStats: [5, 8, 11, 15, 19], // 头/胸加全元素抗性
    ringResistKey: 'allResist',
    ringResistLabel: '全元素抗性'
  },
  {
    kind: 'skull',
    color: 'skull',
    nameCore: '骷髅晶核',
    weaponStats: [1, 2, 3, 4, 5], // 武器加双吸百分比
    armorStats: [2, 3, 5, 7, 10], // 头/胸加每秒回血
    ringResistKey: '',
    ringResistLabel: ''
  }
]);

function getGemItemId(kind, tier) {
  const t = Math.max(1, Math.min(5, Math.floor(Number(tier) || 1)));
  return `gem_${kind}_t${t}`;
}

function parseGemItemId(itemId) {
  const m = /^gem_([a-z]+)_t([1-5])$/.exec(String(itemId || ''));
  if (!m) return null;
  const kindDef = GEM_KINDS.find((k) => k.kind === m[1]);
  const tierNum = Number(m[2]);
  const tierDef = GEM_TIERS[tierNum - 1];
  if (!kindDef || !tierDef) return null;
  return {
    itemId,
    kind: kindDef.kind,
    color: kindDef.color,
    tier: tierNum,
    name: `${tierDef.prefix}${kindDef.nameCore}`,
    kindDef,
    tierDef
  };
}

function computeGemSocketBonus(gemItemId, targetSlot) {
  const parsed = parseGemItemId(gemItemId);
  if (!parsed) return null;
  const idx = parsed.tier - 1;
  const kd = parsed.kindDef;
  const isWeapon = targetSlot === 'mainHand';
  const bonusStats = {};
  let desc = '';
  if (isWeapon) {
    const val = kd.weaponStats[idx];
    if (kd.kind === 'amethyst') {
      bonusStats.attackRating = val;
      desc = `命中值 +${val}`;
    } else if (kd.kind === 'diamond') {
      bonusStats.armorPen = val;
      desc = `破甲穿透 +${val}`;
    } else if (kd.kind === 'skull') {
      bonusStats.lifeStealPct = val;
      bonusStats.manaStealPct = Math.max(1, val - 1);
      desc = `偷取生命 +${val}% · 偷取灵力 +${Math.max(1, val - 1)}%`;
    } else {
      bonusStats.atk = val;
      desc = `元素箭伤 +${val}`;
    }
  } else {
    const val = kd.armorStats[idx];
    if (kd.kind === 'ruby') {
      bonusStats.maxHp = val;
      desc = `最大气血 +${val}`;
    } else if (kd.kind === 'sapphire') {
      bonusStats.qiBonus = val;
      desc = `丹田灵力 +${val}`;
    } else if (kd.kind === 'topaz') {
      bonusStats.mf = val;
      desc = `装备寻珍率 +${val}%`;
    } else if (kd.kind === 'emerald') {
      bonusStats.shenfaBonus = val;
      desc = `身法 +${val}`;
    } else if (kd.kind === 'amethyst') {
      bonusStats.biliBonus = val;
      desc = `臂力 +${val}`;
    } else if (kd.kind === 'diamond') {
      bonusStats.allResist = val;
      desc = `全元素抗性 +${val}%`;
    } else if (kd.kind === 'skull') {
      bonusStats.hpRegenPerSec = val;
      desc = `每秒恢复生命 +${val}`;
    }
  }
  return {
    gemId: parsed.itemId,
    gemType: parsed.kind,
    color: parsed.color,
    tier: parsed.tier,
    name: parsed.name,
    bonusStats,
    desc
  };
}

function addMaterialSafe(saveState, itemId, qty) {
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  const add = Math.max(1, Math.floor(Number(qty) || 1));
  saveState.materials[itemId] = Math.min(9999, Math.max(0, Math.floor(Number(saveState.materials[itemId]) || 0)) + add);
}

/**
 * 结算四幕主线关键首领/节点首通奖励，并返回是否应播放 2.5D 首通彩绘过场
 */
function settleFourActMilestoneRewards(saveState, payload) {
  if (!saveState || !payload) return { rewardMessages: [], triggerCutsceneActId: '' };
  const realm = ['normal', 'nightmare', 'hell'].includes(saveState.difficulty) ? saveState.difficulty : 'normal';
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const defeatedBossIds = Array.isArray(payload.defeatedBossIds) ? payload.defeatedBossIds : [];
  const actId = String(payload.actId || '');
  const rewardMessages = [];
  let triggerCutsceneActId = '';

  if (!prog.imbueChargesByRealm || typeof prog.imbueChargesByRealm !== 'object') {
    prog.imbueChargesByRealm = {};
  }
  if (!prog.act3TomeClaimedByRealm || typeof prog.act3TomeClaimedByRealm !== 'object') {
    prog.act3TomeClaimedByRealm = {};
  }
  if (!prog.soulforgeUnlockedByRealm || typeof prog.soulforgeUnlockedByRealm !== 'object') {
    prog.soulforgeUnlockedByRealm = {};
  }
  if (!prog.cutscenePlayedMap || typeof prog.cutscenePlayedMap !== 'object') {
    prog.cutscenePlayedMap = {};
  }

  // 第一幕 · 青松迷雾林首通：+1 技能点、解锁铁匠【神炉注灵】1次、预埋彩蛋信物【雷兽残骨】
  if (defeatedBossIds.includes('iron_bear_king')) {
    const skOut = MartialArts.grantQuestSkillReward(saveState, 'act1_clear', realm);
    if (skOut && skOut.granted > 0) {
      prog.imbueChargesByRealm[realm] = (Number(prog.imbueChargesByRealm[realm]) || 0) + 1;
      addMaterialSafe(saveState, 'relic_thunder_beast_bone', 1);
      addMaterialSafe(saveState, 'tome_realm_portal', 1);
      rewardMessages.push('首通第一幕：获赠技艺点+1、神炉注灵×1 与古迹遗物【雷兽残骨】！');
    }
    if (!prog.cutscenePlayedMap[`forest_mist_${realm}`]) {
      prog.cutscenePlayedMap[`forest_mist_${realm}`] = true;
      triggerCutsceneActId = 'forest_mist';
    }
  }

  // 第二幕 · 北冥玄冰原首通：必掉唯一圣物【昆仑乾坤炉】
  if (defeatedBossIds.includes('sky_eagle_king')) {
    if (!prog.hasKunlunCube) {
      prog.hasKunlunCube = true;
      addMaterialSafe(saveState, 'relic_kunlun_cube', 1);
      addMaterialSafe(saveState, 'scroll_realm_portal', 2);
      rewardMessages.push('首通第二幕前哨地宫：获唯一炼器圣物【昆仑乾坤炉】！');
    }
    if (!prog.cutscenePlayedMap[`snow_peak_${realm}`]) {
      prog.cutscenePlayedMap[`snow_peak_${realm}`] = true;
      triggerCutsceneActId = 'snow_peak';
    }
  }

  // 第三幕 · 云梦巫沼泽首通：完成古卷任务赠 +5 自由属性点（三境共 +15 点）
  if (defeatedBossIds.includes('flame_yeti_king')) {
    if (!prog.act3TomeClaimedByRealm[realm]) {
      prog.act3TomeClaimedByRealm[realm] = true;
      if (typeof CharacterProgression.grantQuestPermPoints === 'function') {
        CharacterProgression.grantQuestPermPoints(saveState, 5);
      } else {
        prog.permanentQuestPoints = Math.min(15, (Number(prog.permanentQuestPoints) || 0) + 5);
        prog.unspentPoints = (Number(prog.unspentPoints) || 0) + 5;
      }
      rewardMessages.push('参悟云梦古卷：永久奖励自由属性点 +5！');
    }
    if (!prog.cutscenePlayedMap[`shennong_gorge_${realm}`]) {
      prog.cutscenePlayedMap[`shennong_gorge_${realm}`] = true;
      triggerCutsceneActId = 'shennong_gorge';
    }
  }

  // 第四幕第1~2关小首领【折翼神将·刑渊】：每境首通永久奖励 +2 技能点（三境共 +6 点）
  if (defeatedBossIds.includes('fallen_general_xingyuan')) {
    const xyOut = MartialArts.grantQuestSkillReward(saveState, 'act4_xingyuan', realm);
    if (xyOut && xyOut.granted > 0) {
      rewardMessages.push('击败折翼神将·刑渊：永久奖励弓箭技艺点 +2！');
    }
  }

  // 第四幕第3~4关【守炉巨匠】：解锁【碎魂神炉】敲碎魔石交互
  if (defeatedBossIds.includes('hellforge_guardian') || (actId === 'kunlun_abyss' && Number(payload.stageLevel) >= 4 && payload.bossDefeated)) {
    if (!prog.soulforgeUnlockedByRealm[realm]) {
      prog.soulforgeUnlockedByRealm[realm] = true;
      rewardMessages.push('攻克赤焰冥河：已夺回【碎魂神炉】，可回营或于铁匠铺敲碎魔石！');
    }
  }

  // 第四幕第5关终极凶兽【混沌吞天兽】：每境首通永久奖励 +10% 全元素抗性（三境共 +30%）并解锁下一境界
  if (defeatedBossIds.includes('chaos_devourer_beast')) {
    const blOut = CharacterProgression.grantRealmAct4ClearBlessing(saveState, realm);
    if (blOut && blOut.granted) {
      rewardMessages.push(blOut.message);
    }
    if (!prog.soulforgeUnlockedByRealm[realm]) {
      prog.soulforgeUnlockedByRealm[realm] = true;
    }
    if (!prog.cutscenePlayedMap[`kunlun_abyss_${realm}`]) {
      prog.cutscenePlayedMap[`kunlun_abyss_${realm}`] = true;
      triggerCutsceneActId = 'kunlun_abyss';
    }
  }

  CharacterProgression.prepareProgressionSignature(saveState);
  return { rewardMessages, triggerCutsceneActId };
}

/**
 * 交互点击【碎魂神炉】敲碎魔石：
 * - 绝境（hell）首敲必爆 2 颗完美宝石 + 1 枚免费天工凿！
 * - 劫境（nightmare）首敲必爆 2 颗无瑕宝石 + 1 枚天工凿！
 * - 凡境（normal）首敲必爆 2 颗标准宝石 + 1 枚天工凿！
 */
function smashSoulforgeStone(saveState, rngFn) {
  if (!saveState || typeof saveState !== 'object') return { ok: false, message: '存档未就绪' };
  const realm = ['normal', 'nightmare', 'hell'].includes(saveState.difficulty) ? saveState.difficulty : 'normal';
  const prog = CharacterProgression.ensureProgressionState(saveState);
  if (!prog.soulforgeUnlockedByRealm || !prog.soulforgeUnlockedByRealm[realm]) {
    return { ok: false, message: '需先通关当前境界第四幕【赤焰冥河】夺回碎魂神炉' };
  }
  if (!prog.soulforgeSmashedByRealm || typeof prog.soulforgeSmashedByRealm !== 'object') {
    prog.soulforgeSmashedByRealm = {};
  }
  if (prog.soulforgeSmashedByRealm[realm]) {
    return { ok: false, message: '当前境界的碎魂魔石已被敲碎领赏' };
  }

  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  prog.soulforgeSmashedByRealm[realm] = true;
  const gemTier = realm === 'hell' ? 5 : (realm === 'nightmare' ? 4 : 3);
  const droppedNames = [];
  for (let i = 0; i < 2; i += 1) {
    const kd = GEM_KINDS[Math.floor(rand() * GEM_KINDS.length)];
    const gid = getGemItemId(kd.kind, gemTier);
    const meta = parseGemItemId(gid);
    addMaterialSafe(saveState, gid, 1);
    droppedNames.push(meta ? meta.name : gid);
  }
  addMaterialSafe(saveState, 'item_tiangong_chisel', 1);
  droppedNames.push('天工凿×1');
  CharacterProgression.prepareProgressionSignature(saveState);

  return {
    ok: true,
    realm,
    gemTier,
    droppedNames,
    message: `重锤碎魔石！爆出：${droppedNames.join('、')}！`
  };
}

module.exports = {
  GEM_TIERS,
  GEM_KINDS,
  getGemItemId,
  parseGemItemId,
  computeGemSocketBonus,
  settleFourActMilestoneRewards,
  smashSoulforgeStone
};
