const DataRegistry = require('./DataRegistry');
const LootEngine = require('./LootEngine');

const BOND_THRESHOLDS = {
  INITIAL: 0,
  CONFIDANT: 30,
  SOULMATE: 70,
  MAX: 100
};

const TIER_LABELS = {
  1: '初识 · 青松相逢',
  2: '知己 · 把酒论猎',
  3: '同心 · 大荒共武'
};

/**
 * 十位名士「知己」与「同心」两阶实质数值绝学配置表
 */
const BOND_PASSIVE_EFFECTS = {
  heroine_archer: {
    confidant: { weakspotScale: 0.06 },
    soulmate: { weakspotScale: 0.12, swayMultFactor: 0.85 }
  },
  su_yueniang: {
    confidant: { teaBuffExtraRounds: 1 },
    soulmate: { teaBuffExtraRounds: 2, meatSellBonusPct: 0.15 }
  },
  shen_qingming: {
    confidant: { qiRegenBonus: 2.5 },
    soulmate: { qiRegenBonus: 5.0, extraArrows: 3 }
  },
  bai_zhi: {
    confidant: { qiCapBonus: 12 },
    soulmate: { qiCapBonus: 26, herbYieldMult: 1.25 }
  },
  qingqiu_fox: {
    confidant: { eliteSpawnWeightMult: 1.35, mf: 8 },
    soulmate: { eliteSpawnWeightMult: 1.75, mf: 18 }
  },
  hero_hunter: {
    confidant: { atk: 5 },
    soulmate: { atk: 11, armorPen: 3 }
  },
  lu_qingzhou: {
    confidant: { windDriftReduction: 0.22 },
    soulmate: { windDriftReduction: 0.40, armoryDiscount: 0.10 }
  },
  xiao_hanyi: {
    confidant: { critBonus: 0.20 },
    soulmate: { critBonus: 0.42, armorPen: 4 }
  },
  tieshou_laohu: {
    confidant: { smithGoldDiscount: 0.20 },
    soulmate: { smithGoldDiscount: 0.35, salvageBonusEssence: 1 }
  },
  river_fisher: {
    confidant: { baitDoubleChance: 0.35 },
    soulmate: { baitDoubleChance: 0.65, jerkyBonusAtk: 4 }
  }
};

function computeTierFromAffinity(affinity) {
  const val = Number(affinity) || 0;
  if (val >= BOND_THRESHOLDS.SOULMATE) return 3;
  if (val >= BOND_THRESHOLDS.CONFIDANT) return 2;
  return 1;
}

function ensureBondSaveState(saveState) {
  if (!saveState || typeof saveState !== 'object') return {};
  if (!saveState.bonds || typeof saveState.bonds !== 'object') {
    saveState.bonds = {};
  }
  const chars = (DataRegistry.getCharacters() && DataRegistry.getCharacters().characters) || [];
  for (let i = 0; i < chars.length; i += 1) {
    const cid = chars[i].id;
    const cur = saveState.bonds[cid];
    if (!cur || typeof cur !== 'object') {
      saveState.bonds[cid] = {
        affinity: 0,
        talksMet: 0
      };
    } else {
      cur.affinity = Math.max(0, Math.min(BOND_THRESHOLDS.MAX, Number(cur.affinity) || 0));
      cur.talksMet = Math.max(0, Number(cur.talksMet) || 0);
    }
  }
  if (typeof saveState.charmFragments !== 'number' || Number.isNaN(saveState.charmFragments)) {
    saveState.charmFragments = 0;
  }
  return saveState.bonds;
}

function getCharacterBondView(saveState, charId) {
  ensureBondSaveState(saveState);
  const chars = (DataRegistry.getCharacters() && DataRegistry.getCharacters().characters) || [];
  const cfg = chars.find((c) => c.id === charId);
  const bState = (saveState.bonds && saveState.bonds[charId]) || { affinity: 0, talksMet: 0 };
  const affinity = Number(bState.affinity) || 0;
  const tier = computeTierFromAffinity(affinity);
  const nextThreshold = tier === 1 ? BOND_THRESHOLDS.CONFIDANT : (tier === 2 ? BOND_THRESHOLDS.SOULMATE : BOND_THRESHOLDS.MAX);
  const passives = (cfg && cfg.bondPassives) || { confidant: '', soulmate: '' };
  const stories = ((cfg && cfg.bondStories) || []).map((st) => ({
    stage: st.stage,
    unlockAffinity: st.unlockAffinity,
    title: st.title,
    narrative: st.narrative,
    unlocked: affinity >= (Number(st.unlockAffinity) || 0)
  }));

  return {
    charId,
    name: cfg ? cfg.name : '',
    title: cfg ? cfg.title : '',
    affinity,
    tier,
    tierLabel: TIER_LABELS[tier],
    nextThreshold,
    confidantUnlocked: tier >= 2,
    soulmateUnlocked: tier >= 3,
    confidantDesc: passives.confidant || '',
    soulmateDesc: passives.soulmate || '',
    stories
  };
}

function addBondAffinity(saveState, charId, delta) {
  ensureBondSaveState(saveState);
  if (!saveState.bonds[charId]) {
    saveState.bonds[charId] = { affinity: 0, talksMet: 0 };
  }
  const entry = saveState.bonds[charId];
  const prevTier = computeTierFromAffinity(entry.affinity);
  entry.affinity = Math.max(0, Math.min(BOND_THRESHOLDS.MAX, entry.affinity + (Number(delta) || 0)));
  const newTier = computeTierFromAffinity(entry.affinity);
  return {
    charId,
    affinity: entry.affinity,
    prevTier,
    newTier,
    leveledUp: newTier > prevTier,
    tierLabel: TIER_LABELS[newTier]
  };
}

/**
 * 汇总十位名士当前已激活的知己/同心绝学加成（同一角色取最高已解锁档位，不重复叠加低阶）
 */
function computeAggregateBondPassives(saveState) {
  ensureBondSaveState(saveState);
  const totals = {
    atk: 0,
    armorPen: 0,
    weakspotScale: 0,
    swayMultFactor: 1.0,
    qiCapBonus: 0,
    qiRegenBonus: 0,
    extraArrows: 0,
    critBonus: 0,
    mf: 0,
    windDriftReduction: 0,
    armoryDiscount: 0,
    teaBuffExtraRounds: 0,
    meatSellBonusPct: 0,
    eliteSpawnWeightMult: 1.0,
    smithGoldDiscount: 0,
    salvageBonusEssence: 0,
    baitDoubleChance: 0,
    jerkyBonusAtk: 0,
    herbYieldMult: 1.0
  };

  const charIds = Object.keys(BOND_PASSIVE_EFFECTS);
  for (let i = 0; i < charIds.length; i += 1) {
    const cid = charIds[i];
    const aff = (saveState.bonds[cid] && saveState.bonds[cid].affinity) || 0;
    const tier = computeTierFromAffinity(aff);
    if (tier < 2) continue;

    const eff = tier >= 3 ? BOND_PASSIVE_EFFECTS[cid].soulmate : BOND_PASSIVE_EFFECTS[cid].confidant;
    if (!eff) continue;

    totals.atk += eff.atk || 0;
    totals.armorPen += eff.armorPen || 0;
    totals.weakspotScale += eff.weakspotScale || 0;
    if (eff.swayMultFactor) {
      totals.swayMultFactor *= eff.swayMultFactor;
    }
    totals.qiCapBonus += eff.qiCapBonus || 0;
    totals.qiRegenBonus += eff.qiRegenBonus || 0;
    totals.extraArrows += eff.extraArrows || 0;
    totals.critBonus += eff.critBonus || 0;
    totals.mf += eff.mf || 0;
    totals.windDriftReduction = Math.min(0.65, totals.windDriftReduction + (eff.windDriftReduction || 0));
    totals.armoryDiscount = Math.min(0.4, totals.armoryDiscount + (eff.armoryDiscount || 0));
    totals.teaBuffExtraRounds += eff.teaBuffExtraRounds || 0;
    totals.meatSellBonusPct += eff.meatSellBonusPct || 0;
    if (eff.eliteSpawnWeightMult && eff.eliteSpawnWeightMult > 1) {
      totals.eliteSpawnWeightMult *= eff.eliteSpawnWeightMult;
    }
    totals.smithGoldDiscount = Math.min(0.5, totals.smithGoldDiscount + (eff.smithGoldDiscount || 0));
    totals.salvageBonusEssence += eff.salvageBonusEssence || 0;
    totals.baitDoubleChance = Math.min(0.85, totals.baitDoubleChance + (eff.baitDoubleChance || 0));
    totals.jerkyBonusAtk += eff.jerkyBonusAtk || 0;
    if (eff.herbYieldMult && eff.herbYieldMult > 1) {
      totals.herbYieldMult *= eff.herbYieldMult;
    }
  }

  return totals;
}

/**
 * 青丘灵狐羁绊被动：动态放大猎场「奇珍·招财赤狸」与精英精怪刷新权重
 */
function computeAdjustedSpawnWeights(spawnTable, monstersList, playerStats) {
  const mult = (playerStats && Number(playerStats.eliteSpawnWeightMult)) || 1.0;
  const monsterMap = {};
  const mArr = monstersList || [];
  for (let i = 0; i < mArr.length; i += 1) {
    monsterMap[mArr[i].id] = mArr[i];
  }
  return (spawnTable || []).map((row) => {
    const mCfg = monsterMap[row.monsterId];
    const isSpecial = row.monsterId === 'treasure_red_fox' || Boolean(mCfg && mCfg.isElite);
    const adjWeight = isSpecial ? Math.round(row.weight * mult * 100) / 100 : row.weight;
    return {
      monsterId: row.monsterId,
      weight: adjWeight
    };
  });
}

function pickWeightedMonsterFromTable(spawnTable, monstersList, playerStats, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const adjusted = computeAdjustedSpawnWeights(spawnTable, monstersList, playerStats);
  if (adjusted.length === 0) return null;
  let totalW = 0;
  for (let i = 0; i < adjusted.length; i += 1) {
    totalW += adjusted[i].weight;
  }
  let roll = rand() * totalW;
  for (let i = 0; i < adjusted.length; i += 1) {
    roll -= adjusted[i].weight;
    if (roll <= 0) return adjusted[i].monsterId;
  }
  return adjusted[0].monsterId;
}

/**
 * 收队归村随机触发「青松篝火夜话」
 */
function rollPostHuntBonfire(saveState, rngFn) {
  ensureBondSaveState(saveState);
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const bfCfg = (DataRegistry.getDialogues() && DataRegistry.getDialogues().bonfireNightTalks) || {};
  const chance = bfCfg.triggerChance !== undefined ? bfCfg.triggerChance : 0.42;
  const pool = bfCfg.pool || [];
  if (pool.length === 0 || rand() >= chance) {
    return null;
  }
  const idx = Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  return pool[idx];
}

function tryCondenseCharmFragments(saveState, rngFn) {
  ensureBondSaveState(saveState);
  if (!saveState.charms) {
    saveState.charms = { smallEquipped: [], largeEquipped: [], stash: [] };
  }
  const condensed = [];
  const rollDiff = saveState.difficulty === 'hell' ? 'hell' : 'nightmare';
  while (saveState.charmFragments >= 3) {
    saveState.charmFragments -= 3;
    const newCharm = LootEngine.rollCharmDrop(rollDiff, () => (typeof rngFn === 'function' ? rngFn() * 0.02 : 0.01));
    if (newCharm) {
      saveState.charms.stash.unshift(newCharm);
      condensed.push(newCharm);
    }
  }
  return condensed;
}

function resolveBonfireChoice(saveState, charId, optionIdx, rngFn) {
  ensureBondSaveState(saveState);
  const bfCfg = (DataRegistry.getDialogues() && DataRegistry.getDialogues().bonfireNightTalks) || {};
  const talk = (bfCfg.pool || []).find((t) => t.charId === charId);
  if (!talk) return { ok: false, message: '篝火夜话已散场' };

  const opts = talk.options || [];
  const opt = opts[Number(optionIdx) || 0] || opts[0];
  if (!opt) return { ok: false, message: '未找到对话选项' };

  const bondRes = addBondAffinity(saveState, charId, opt.affinityGain || 15);
  saveState.bonds[charId].talksMet = (saveState.bonds[charId].talksMet || 0) + 1;

  if (opt.rewardGold) {
    saveState.gold = (saveState.gold || 0) + Number(opt.rewardGold);
  }
  if (opt.rewardBaitId && opt.rewardBaitQty) {
    if (!saveState.materials) saveState.materials = {};
    saveState.materials[opt.rewardBaitId] = (saveState.materials[opt.rewardBaitId] || 0) + Number(opt.rewardBaitQty);
  }
  let condensedCharms = [];
  if (opt.rewardCharmFrag) {
    saveState.charmFragments = (saveState.charmFragments || 0) + Number(opt.rewardCharmFrag);
    condensedCharms = tryCondenseCharmFragments(saveState, rngFn);
  }

  let msg = opt.reply || '把酒言欢，情义更深！';
  if (bondRes.leveledUp) {
    msg += ` 羁绊晋升【${bondRes.tierLabel}】！`;
  }
  if (condensedCharms.length > 0) {
    msg += ` 集齐三枚碎片凝成【${condensedCharms[0].name}】！`;
  }

  return {
    ok: true,
    bondRes,
    condensedCharms,
    message: msg
  };
}

/**
 * 营地名士录主动奉茶论道（耗 12 猎金 +12 羁绊值）
 */
function cordialVisitInCamp(saveState, charId) {
  ensureBondSaveState(saveState);
  const cur = saveState.bonds[charId] || { affinity: 0 };
  if (cur.affinity >= BOND_THRESHOLDS.MAX) {
    return { ok: false, message: '与该名士羁绊已臻圆满同心之境！' };
  }
  const cost = 12;
  if ((saveState.gold || 0) < cost) {
    return { ok: false, message: '猎金不足12，可先出猎或售卖野味' };
  }
  saveState.gold -= cost;
  const bondRes = addBondAffinity(saveState, charId, 12);
  const view = getCharacterBondView(saveState, charId);
  const tip = bondRes.leveledUp
    ? `与【${view.name}】清茶论道，晋升【${bondRes.tierLabel}】，绝学已激活！`
    : `与【${view.name}】把酒论猎，羁绊提升至 ${bondRes.affinity}/${view.nextThreshold}！`;
  return {
    ok: true,
    bondRes,
    message: tip
  };
}

module.exports = {
  BOND_THRESHOLDS,
  TIER_LABELS,
  BOND_PASSIVE_EFFECTS,
  computeTierFromAffinity,
  ensureBondSaveState,
  getCharacterBondView,
  addBondAffinity,
  computeAggregateBondPassives,
  computeAdjustedSpawnWeights,
  pickWeightedMonsterFromTable,
  rollPostHuntBonfire,
  tryCondenseCharmFragments,
  resolveBonfireChoice,
  cordialVisitInCamp
};
