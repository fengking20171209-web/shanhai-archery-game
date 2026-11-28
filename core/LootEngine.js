const DataRegistry = require('./DataRegistry');
const ReleaseConfig = require('./ReleaseConfig');
const AssetLoader = require('./AssetLoader');

function getLootCatalogV2() {
  const exp = AssetLoader && typeof AssetLoader.getSubpackageExport === 'function'
    ? AssetLoader.getSubpackageExport('pkg_loot')
    : null;
  return (exp && exp.ShanhaiLootCatalogV2) ? exp.ShanhaiLootCatalogV2 : null;
}

const RARITY_META = Object.freeze({
  common: { id: 'common', label: '凡品', color: '#E6E2D8', borderColor: '#E6E2D8', rank: 1 },
  white: { id: 'common', label: '凡品', color: '#E6E2D8', borderColor: '#E6E2D8', rank: 1 },
  magic: { id: 'magic', label: '魔法蓝装', color: '#59B2FF', borderColor: '#59B2FF', rank: 2 },
  rare: { id: 'rare', label: '亮金黄装', color: '#FFD84D', borderColor: '#FFD84D', rank: 3 },
  set: { id: 'set', label: '翠绿套装', color: '#38E065', borderColor: '#2ECC71', rank: 4 },
  legendary: { id: 'legendary', label: '暗金传奇', color: '#D49B38', borderColor: '#D49B38', rank: 5 },
  unique: { id: 'legendary', label: '暗金传奇', color: '#D49B38', borderColor: '#D49B38', rank: 5 }
});

const BOSS_LEGENDARY_PITY_THRESHOLD = 5;

function getRarityMeta(rarity) {
  return RARITY_META[rarity] || RARITY_META.common;
}

function isLegendaryRarity(rarity) {
  return rarity === 'legendary' || rarity === 'unique' || rarity === 'set';
}

function isCommonRarity(rarity) {
  return !rarity || rarity === 'common' || rarity === 'white';
}

function formatAffixText(af, val) {
  if (!af) return '';
  if (af.key === 'bossTimeSave') {
    return `${af.label}${val}秒`;
  }
  if (af.key === 'freeFireCrowChance') {
    return `平射${Math.round(val * 100)}%免费触发爆裂火鸦`;
  }
  if (af.key === 'freeThunderChance') {
    return `平射${Math.round(val * 100)}%免费触发九天雷罚`;
  }
  if (af.key === 'allMartialLevel') {
    return `${af.label}+${val}`;
  }
  if (
    af.key === 'physReduction'
    || af.key === 'allResist'
    || af.key === 'fireResist'
    || af.key === 'iceResist'
    || af.key === 'lightningResist'
    || af.key === 'poisonResist'
    || af.key === 'fhr'
    || af.key === 'piercePct'
    || af.key === 'dodgePct'
    || af.key === 'mf'
    || af.key === 'goldFindPct'
  ) {
    return `${af.label}+${val}%`;
  }
  if (af.isFloat) {
    return `${af.label}+${Math.round(val * 100)}%`;
  }
  return `${af.label}+${val}`;
}

/**
 * 1~30级武器伤害目标曲线：1级凡品弓 18 -> 15级珍品弓 85 -> 30级暗金弓 260
 */
function computeTargetWeaponAtk(itemLevel, rarity) {
  const lv = Math.max(1, Math.min(30, Math.floor(Number(itemLevel) || 1)));
  if (rarity === 'legendary' || rarity === 'unique') {
    return Math.round(92 + (lv / 30) * 168);
  }
  if (rarity === 'rare') {
    return Math.round(32 + ((lv - 1) / 14) * 53);
  }
  if (rarity === 'magic') {
    return Math.round(22 + ((lv - 1) / 14) * 32);
  }
  return Math.round(18 + (lv - 1) * 2.2);
}

/**
 * 基础成色掉率表（0 MF 基准，严格对齐暗黑2寻宝模型定论）
 * 普通难度：100% 白装，0% 魔法/精品/暗金，0% 护身符与图纸
 * 恶魔难度：暗金 0.6%，精品 8%，魔法 45%；小符 7%，大符 6%
 * 地狱难度：暗金 2.5%，精品 12%，魔法 55%；小符 4%，大符 3%（地狱符词缀只掷上半段高值）
 */
const DIFFICULTY_DROP_TABLE = {
  normal: {
    unique: 0.005,
    set: 0.012,
    rare: 0.065,
    magic: 0.36,
    smallCharm: 0.04,
    largeCharm: 0.03,
    eliteBlueprint: 0,
    bossBlueprint: 0
  },
  nightmare: {
    unique: 0.010,
    set: 0.020,
    rare: 0.095,
    magic: 0.45,
    smallCharm: 0.07,
    largeCharm: 0.06,
    eliteBlueprint: 0,
    bossBlueprint: 0
  },
  hell: {
    unique: 0.025,
    set: 0.032,
    rare: 0.12,
    magic: 0.55,
    smallCharm: 0.05,
    largeCharm: 0.04,
    eliteBlueprint: 0,
    bossBlueprint: 0
  }
};

let seqCounter = 1;
function makeItemId(prefix, rngFn) {
  if (typeof rngFn === 'function') {
    const a = Math.floor(rngFn() * 0x100000000) >>> 0;
    const b = Math.floor(rngFn() * 0x100000000) >>> 0;
    return `${prefix}_${a.toString(36)}_${b.toString(36)}`;
  }
  seqCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${seqCounter.toString(36)}`;
}

/**
 * 暗黑破坏神2 寻宝率（MF）递减公式
 * uniqueEffectiveMF = mf * 250 / (mf + 250)
 * rareEffectiveMF   = mf * 600 / (mf + 600)
 * magicEffectiveMF  = mf
 */
function computeEffectiveMF(rawMF) {
  const mf = Math.max(0, Number(rawMF) || 0);
  if (mf <= 0) {
    return { rawMF: 0, uniqueMF: 0, setMF: 0, rareMF: 0, magicMF: 0 };
  }
  return {
    rawMF: mf,
    uniqueMF: (mf * 250) / (mf + 250),
    setMF: (mf * 500) / (mf + 500),
    rareMF: (mf * 600) / (mf + 600),
    magicMF: mf
  };
}

/**
 * 单次顺序成色判定：暗金 -> 翠绿套装 -> 亮金黄装 -> 魔法蓝装 -> 凡品白装
 */
function rollEquipmentRarity(difficulty, rawMF, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const diffKey = DIFFICULTY_DROP_TABLE[difficulty] ? difficulty : 'normal';
  if (!ReleaseConfig.AUDIT_SAFE_MODE && ReleaseConfig.DEBUG_SKY_BEAM) {
    return 'unique';
  }

  const base = DIFFICULTY_DROP_TABLE[diffKey];
  const eff = computeEffectiveMF(rawMF);

  const chanceUnique = Math.min(0.45, base.unique * (1 + eff.uniqueMF / 100));
  if (rand() < chanceUnique) {
    return 'unique';
  }

  const chanceSet = Math.min(0.40, (base.set || 0) * (1 + (eff.setMF || 0) / 100));
  if (chanceSet > 0 && rand() < chanceSet) {
    return 'set';
  }

  const chanceRare = Math.min(0.65, base.rare * (1 + eff.rareMF / 100));
  if (rand() < chanceRare) {
    return 'rare';
  }

  const chanceMagic = Math.min(0.88, base.magic * (1 + eff.magicMF / 100));
  if (rand() < chanceMagic) {
    return 'magic';
  }

  return 'white';
}

function randRange(min, max, isFloat, rngFn) {
  const r = (typeof rngFn === 'function' ? rngFn() : Math.random());
  const val = min + r * (max - min);
  if (isFloat) {
    return Math.round(val * 100) / 100;
  }
  return Math.floor(min + r * (max - min + 0.999));
}

function defaultAlvlForDifficulty(difficulty) {
  if (difficulty === 'hell') return 60;
  if (difficulty === 'nightmare') return 38;
  return 16;
}

function generateEquipmentByRarity(rarity, difficulty, preferredUniqueId, rngFn, extraOpts) {
  const explicitRng = typeof rngFn === 'function' ? rngFn : null;
  const rand = explicitRng || Math.random;
  const opts = extraOpts || {};
  const alvl = Math.max(1, Math.min(60, Math.floor(Number(opts.alvl || defaultAlvlForDifficulty(difficulty)))));
  const catalogV2 = getLootCatalogV2();
  const seed = DataRegistry.getEquipmentSeed();

  if (rarity === 'set' && catalogV2) {
    return catalogV2.rollV2SetPiece({
      alvl,
      inKuiOxValley: Boolean(opts.inKuiOxValley),
      slot: opts.slot || '',
      rngFn: rand
    });
  }

  if (rarity === 'legendary' || rarity === 'unique') {
    const legendaries = seed.legendaries || [];
    const uniques = seed.uniques || [];
    const combinedLegacy = legendaries.concat(uniques);
    const hasLegacyMatch = preferredUniqueId && combinedLegacy.some((u) => u.uniqueId === preferredUniqueId);
    if (catalogV2 && !hasLegacyMatch && rarity !== 'legendary') {
      return catalogV2.rollV2UniqueItem({
        alvl,
        preferredUniqueId: preferredUniqueId || '',
        slot: opts.slot || '',
        rngFn: rand
      });
    }
    let chosen = null;

    if (rarity === 'legendary' && legendaries.length > 0) {
      if (preferredUniqueId) {
        chosen = legendaries.find((u) => u.uniqueId === preferredUniqueId) || null;
      }
      if (!chosen) {
        chosen = legendaries[Math.floor(rand() * legendaries.length)];
      }
    } else {
      const combined = legendaries.concat(uniques);
      if (preferredUniqueId && (!explicitRng || rand() < 0.48)) {
        chosen = combined.find((u) => u.uniqueId === preferredUniqueId) || null;
      }
      if (!chosen && uniques.length > 0) {
        chosen = uniques[Math.floor(rand() * uniques.length)];
      }
      if (!chosen && legendaries.length > 0) {
        chosen = legendaries[Math.floor(rand() * legendaries.length)];
      }
    }

    const outRarity = rarity === 'legendary' ? 'legendary' : 'unique';
    const effectAffix = chosen.legendaryEffectId
      ? [{
        key: chosen.legendaryEffectId,
        label: chosen.legendaryEffectName || '古宝特效',
        value: 1,
        text: chosen.legendaryEffectDesc || ''
      }]
      : [];

    const instId = makeItemId(outRarity === 'legendary' ? 'eq_l' : 'eq_u', explicitRng);
    return {
      instanceId: instId,
      uid: instId,
      templateId: chosen.uniqueId,
      name: chosen.name,
      slot: chosen.slot,
      subType: chosen.subType,
      slotLabel: chosen.slotLabel || '',
      rarity: outRarity,
      rarityTier: 'legendary',
      qualityLabel: '古宝传奇',
      reqLevel: Math.min(60, Math.max(1, Math.floor(Number(chosen.reqLevel) || 16))),
      legendaryEffectId: chosen.legendaryEffectId || '',
      legendaryEffectName: chosen.legendaryEffectName || '',
      legendaryEffectDesc: chosen.legendaryEffectDesc || '',
      requirements: chosen.requirements ? Object.assign({}, chosen.requirements) : undefined,
      affixes: effectAffix,
      stats: Object.assign({}, chosen.stats),
      lore: chosen.lore || ''
    };
  }

  if (catalogV2 && !opts.legacyPool) {
    if (rarity === 'rare') {
      return catalogV2.generateSixStepRareEquipment({
        alvl,
        slot: opts.slot || '',
        forcedTier: opts.forcedTier || '',
        subSeed: opts.subSeed,
        rngFn: rand
      });
    }
    if (rarity === 'magic') {
      return catalogV2.generateMagicEquipmentV2({
        alvl,
        slot: opts.slot || '',
        forcedTier: opts.forcedTier || '',
        subSeed: opts.subSeed,
        rngFn: rand
      });
    }
    if (rarity === 'white' || rarity === 'common') {
      const b = catalogV2.pickBaseForAlvl(alvl, opts.slot || '', opts.forcedTier || '', rand);
      const wId = makeItemId('eq_w', explicitRng);
      return {
        instanceId: wId,
        uid: wId,
        templateId: b.baseId,
        baseTier: b.tier,
        baseTierLabel: b.tierLabel,
        name: b.name,
        slot: b.slot,
        subType: b.subType,
        rarity: rarity === 'common' ? 'common' : 'white',
        rarityTier: 'common',
        qualityLabel: '凡品',
        itemLevel: alvl,
        reqLevel: Math.max(1, b.minLv || 1),
        maxSockets: b.maxSockets || 0,
        sockets: 0,
        socketedGems: [],
        requirements: b.requirements ? Object.assign({}, b.requirements) : undefined,
        affixes: [],
        stats: Object.assign({}, b.baseStats || {})
      };
    }
  }

  const bases = seed.whiteBases || [];
  const base = bases[Math.floor(rand() * bases.length)];
  const stats = Object.assign({}, base.baseStats);

  if (rarity === 'white' || rarity === 'common') {
    const wId = makeItemId('eq_w', explicitRng);
    return {
      instanceId: wId,
      uid: wId,
      templateId: base.baseId,
      name: base.name,
      slot: base.slot,
      subType: base.subType,
      rarity: rarity === 'common' ? 'common' : 'white',
      rarityTier: 'common',
      qualityLabel: '凡品',
      reqLevel: 1,
      affixes: [],
      stats
    };
  }

  // 蓝装/亮黄精英装按品阶与 1~30 级曲线抬升基础攻击属性（15级珍品弓约 85）
  if (stats.atk) {
    if (base.slot === 'mainHand') {
      const refLv = difficulty === 'nightmare' || difficulty === 'hell' ? 18 : 15;
      stats.atk = rarity === 'rare'
        ? computeTargetWeaponAtk(refLv, 'rare')
        : Math.round(stats.atk * 1.45);
    } else {
      stats.atk = Math.round(stats.atk * (rarity === 'rare' ? 1.55 : 1.25));
    }
  }
  if (stats.maxHp) {
    stats.maxHp = Math.round(stats.maxHp * (rarity === 'rare' ? 1.50 : 1.22));
  }

  const slotMatches = (af) => !Array.isArray(af.allowedSlots) || af.allowedSlots.includes(base.slot);
  const baseAffixPool = (seed.affixPool || []).filter(slotMatches);
  const rareAffixPool = (seed.rareAffixPool || []).filter(slotMatches);
  const affixCount = rarity === 'rare' ? (rand() < 0.5 ? 3 : 4) : (rand() < 0.5 ? 1 : 2);
  const picked = [];

  if (rarity === 'rare' && rareAffixPool.length > 0) {
    const rareTake = Math.min(rareAffixPool.length, rand() < 0.45 ? 2 : 1);
    for (let r = 0; r < rareTake; r += 1) {
      const rIdx = Math.floor(rand() * rareAffixPool.length);
      picked.push(rareAffixPool.splice(rIdx, 1)[0]);
    }
  }

  const remainingPool = rarity === 'rare' ? baseAffixPool.concat(rareAffixPool) : baseAffixPool;
  while (picked.length < affixCount && remainingPool.length > 0) {
    const idx = Math.floor(rand() * remainingPool.length);
    picked.push(remainingPool.splice(idx, 1)[0]);
  }

  const diffScale = difficulty === 'hell' ? 1.0 : (difficulty === 'nightmare' ? 0.88 : 0.80);
  const affixes = [];
  for (let i = 0; i < picked.length; i += 1) {
    const af = picked[i];
    const maxScaled = af.isFloat
      ? Math.max(af.min, Math.round(af.max * diffScale * 100) / 100)
      : Math.max(af.min, Math.round(af.max * diffScale));
    const rolled = randRange(af.min, maxScaled, af.isFloat, rand);
    stats[af.key] = Math.round(((stats[af.key] || 0) + rolled) * 100) / 100;
    affixes.push({
      key: af.key,
      label: af.label,
      value: rolled,
      text: formatAffixText(af, rolled)
    });
  }

  const firstAf = picked[0];
  const secondAf = picked[1];
  let itemName = base.name;
  if (rarity === 'magic' && firstAf) {
    itemName = `${firstAf.prefix}${base.name}`;
  } else if (rarity === 'rare' && firstAf) {
    itemName = `${firstAf.prefix}${base.name}${secondAf ? secondAf.suffix : '·精锻'}`;
  }

  let requirements;
  if (rarity === 'rare') {
    if (base.subType === 'two_hand_bow' || base.subType === 'heavy_crossbow') {
      requirements = { bili: 45 };
    } else if (base.slot === 'chest' || base.slot === 'gloves' || base.slot === 'belt') {
      requirements = { gengu: base.slot === 'chest' ? 50 : 35 };
    } else if (base.subType === 'quiver' || base.subType === 'hand_crossbow' || base.slot === 'boots') {
      requirements = { shenfa: 38 };
    } else {
      requirements = { shenshi: 35 };
    }
  }

  const outId = makeItemId(rarity === 'rare' ? 'eq_r' : 'eq_m', explicitRng);
  return {
    instanceId: outId,
    uid: outId,
    templateId: base.baseId,
    name: itemName,
    slot: base.slot,
    subType: base.subType,
    rarity,
    rarityTier: rarity,
    qualityLabel: rarity === 'rare' ? '珍品' : '灵品',
    reqLevel: difficulty === 'nightmare' ? (rarity === 'rare' ? 14 : 10) : 1,
    requirements,
    affixes,
    stats
  };
}

function rollCharmDrop(difficulty, rngFn) {
  const explicitRng = typeof rngFn === 'function' ? rngFn : null;
  const rand = explicitRng || Math.random;
  const diffKey = DIFFICULTY_DROP_TABLE[difficulty] ? difficulty : 'normal';
  if (diffKey === 'normal') return null;

  const table = DIFFICULTY_DROP_TABLE[diffKey];
  const cfg = DataRegistry.getEquipmentSeed().charmsConfig;
  const isHell = diffKey === 'hell';

  if (rand() < table.smallCharm) {
    const sc = cfg.smallCharm;
    const range = isHell ? sc.mfRangeHellUpper : sc.mfRangeNormalRoll;
    const mfVal = randRange(range[0], range[1], false, rand);
    const atkVal = randRange(sc.subBonusAtkRange[0], sc.subBonusAtkRange[1], false, rand);
    return {
      charmId: makeItemId('sc', explicitRng),
      charmType: 'small_charm',
      name: isHell ? `太古小符 (寻宝率+${mfVal}%)` : `山海小符 (寻宝率+${mfVal}%)`,
      mf: mfVal,
      atk: atkVal,
      armorPen: 0
    };
  }

  if (rand() < table.largeCharm) {
    const bc = cfg.largeCharm;
    const range = isHell ? bc.mfRangeHellUpper : bc.mfRangeNormalRoll;
    const mfVal = randRange(range[0], range[1], false, rand);
    const penVal = randRange(bc.subBonusArmorPenRange[0], bc.subBonusArmorPenRange[1], false, rand);
    return {
      charmId: makeItemId('bc', explicitRng),
      charmType: 'large_charm',
      name: isHell ? `天命大符 (寻宝率+${mfVal}%)` : `太古大符 (寻宝率+${mfVal}%)`,
      mf: mfVal,
      atk: 0,
      armorPen: penVal
    };
  }

  return null;
}

function rollBlueprintDrop(difficulty, isBoss, unlockedBlueprints, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const diffKey = DIFFICULTY_DROP_TABLE[difficulty] ? difficulty : 'normal';
  if (diffKey === 'normal') return null;

  const table = DIFFICULTY_DROP_TABLE[diffKey];
  const chance = isBoss ? table.bossBlueprint : table.eliteBlueprint;
  if (rand() >= chance) return null;

  const allBps = DataRegistry.getEquipmentSeed().blueprints || [];
  if (allBps.length === 0) return null;
  const locked = allBps.filter((b) => !(unlockedBlueprints || []).includes(b.blueprintId));
  const pool = locked.length > 0 ? locked : allBps;
  return pool[Math.floor(rand() * pool.length)];
}

/**
 * 击杀结算总入口：
 * - 普通小怪：仅掉野味肉与蛇胆药材，绝不掉成品装备、图纸与护身符
 * - 精英怪与镇关王：独立执行 1 次装备成色顺序判定 + 独立护身符掷骰 + 独立高级图纸掷骰
 */
function rollKillDrops(params) {
  const {
    target,
    isBoss,
    difficulty,
    totalMF,
    unlockedBlueprints,
    isAct1Stage3FirstClear,
    enableBossLegendaryPity,
    bossKillsSinceLegendary,
    rngFn
  } = params;
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;

  const materials = [];
  if (isBoss && Array.isArray(target.guaranteedDrops)) {
    for (let i = 0; i < target.guaranteedDrops.length; i += 1) {
      const d = target.guaranteedDrops[i];
      materials.push({ itemId: d.itemId, name: d.name, qty: d.qty || 1 });
    }
  } else if (Array.isArray(target.drops)) {
    for (let i = 0; i < target.drops.length; i += 1) {
      const d = target.drops[i];
      if (rand() <= (d.chance !== undefined ? d.chance : 1.0)) {
        materials.push({ itemId: d.itemId, name: d.name, qty: d.qty || 1 });
      }
    }
  }

  let equipment = null;
  let charm = null;
  let blueprint = null;
  let guaranteedAct1Stage3Rare = false;
  let pityLegendaryTriggered = false;

  if (isBoss || target.isElite) {
    const worldBossBonusMF = (difficulty !== 'normal' && isBoss && target && target.bonusBossMF)
      ? Number(target.bonusBossMF)
      : 0;
    const effectiveTotalMF = (Number(totalMF) || 0) + worldBossBonusMF;

    if (isBoss && isAct1Stage3FirstClear) {
      guaranteedAct1Stage3Rare = true;
      equipment = generateEquipmentByRarity('rare', difficulty || 'normal', null, rand);
    } else if (isBoss && enableBossLegendaryPity) {
      const streak = Math.max(0, Math.floor(Number(bossKillsSinceLegendary) || 0));
      if (streak >= BOSS_LEGENDARY_PITY_THRESHOLD - 1) {
        pityLegendaryTriggered = true;
        equipment = generateEquipmentByRarity('legendary', difficulty || 'hell', null, rand);
      } else {
        const eff = computeEffectiveMF(effectiveTotalMF);
        const bossLegChance = Math.min(0.42, 0.12 * (1 + eff.uniqueMF / 100));
        if (rand() < bossLegChance) {
          equipment = generateEquipmentByRarity('legendary', difficulty || 'hell', null, rand);
        } else if (rand() < 0.65) {
          equipment = generateEquipmentByRarity('rare', difficulty || 'nightmare', null, rand);
        } else {
          const fallbackRarity = difficulty === 'normal' ? 'magic' : rollEquipmentRarity(difficulty, effectiveTotalMF, rand);
          equipment = generateEquipmentByRarity(fallbackRarity, difficulty, target.preferredUniqueId, rand);
        }
      }
    } else {
      const rarity = rollEquipmentRarity(difficulty, effectiveTotalMF, rand);
      equipment = generateEquipmentByRarity(
        rarity,
        difficulty,
        isBoss ? target.preferredUniqueId : null,
        rand
      );
    }

    charm = rollCharmDrop(difficulty, rand);
    if (!charm && worldBossBonusMF > 0 && difficulty !== 'normal') {
      charm = rollCharmDrop(difficulty, () => 0.01);
    }
    blueprint = rollBlueprintDrop(difficulty, Boolean(isBoss), unlockedBlueprints, rand);
  }

  return {
    materials,
    equipment,
    charm,
    blueprint,
    guaranteedAct1Stage3Rare,
    pityLegendaryTriggered,
    spawnSkyBeam: Boolean(equipment && isLegendaryRarity(equipment.rarity))
  };
}

/**
 * 暗黑3式三层琥珀金通天光柱特效渲染器
 */
function renderSkyBeams(ctx, activeBeams, nowSec) {
  if (!ctx || !activeBeams || activeBeams.length === 0) return;

  for (let i = 0; i < activeBeams.length; i += 1) {
    const beam = activeBeams[i];
    if (beam.collected) continue;

    const pulse = 0.85 + 0.15 * Math.sin(nowSec * 5.2 + i);
    const x = beam.x;
    const y = beam.y;

    ctx.save();

    // 第一层：宽幅琥珀金外晕通天光幕
    const outerGrad = ctx.createLinearGradient(x, y, x, 0);
    outerGrad.addColorStop(0, `rgba(255, 166, 48, ${0.46 * pulse})`);
    outerGrad.addColorStop(0.55, `rgba(255, 185, 76, ${0.22 * pulse})`);
    outerGrad.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(x - 24 * pulse, 0, 48 * pulse, y);

    // 第二层：炽白金核心高能光束
    const coreGrad = ctx.createLinearGradient(x, y, x, 18);
    coreGrad.addColorStop(0, 'rgba(255, 248, 214, 0.95)');
    coreGrad.addColorStop(0.5, `rgba(255, 214, 112, ${0.78 * pulse})`);
    coreGrad.addColorStop(1, 'rgba(255, 196, 82, 0.05)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(x - 7, 18, 14, Math.max(0, y - 18));

    // 第三层：地面椭圆透视符文波纹环 + 上升星屑
    const ripple = (nowSec * 1.4 + i * 0.37) % 1;
    ctx.strokeStyle = `rgba(255, 216, 120, ${0.9 * (1 - ripple)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 16 + ripple * 34, 6 + ripple * 12, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 240, 185, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y, 18, 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let s = 0; s < 4; s += 1) {
      const rise = ((nowSec * 90 + s * 55) % 220);
      const sx = x + Math.sin(nowSec * 3.5 + s * 1.7) * 11;
      const sy = y - rise;
      ctx.fillStyle = 'rgba(255, 244, 198, 0.88)';
      ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
    }

    // 铭牌提示点击拾取
    const tagText = `★ 暗金 · ${beam.label} [点击拾取]`;
    ctx.font = 'bold 12px sans-serif';
    const textWidth = Math.max(126, tagText.length * 11);
    const boxX = x - textWidth / 2;
    const boxY = y - 42;
    ctx.fillStyle = 'rgba(24, 15, 6, 0.88)';
    ctx.fillRect(boxX, boxY, textWidth, 24);
    ctx.strokeStyle = '#ffb84d';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(boxX, boxY, textWidth, 24);
    ctx.fillStyle = '#ffd479';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, x, boxY + 12);

    ctx.restore();
  }
}

function tryCollectSkyBeamAt(activeBeams, tapX, tapY) {
  if (!activeBeams || activeBeams.length === 0) return null;
  for (let i = activeBeams.length - 1; i >= 0; i -= 1) {
    const b = activeBeams[i];
    if (b.collected) continue;
    const dx = Math.abs(tapX - b.x);
    const dy = tapY - b.y;
    if (dx <= 52 && dy >= -95 && dy <= 28) {
      b.collected = true;
      return b;
    }
  }
  return null;
}

function createMulberry32Local(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 主线三幕【兽皮箭袋】掉落判定：
 * 普通怪 22%、精英怪 60%、弱点必杀额外 +15%，残弹 < 6 支时普通怪基础率动态翻倍至 45%
 */
function rollMainlineLeatherQuiverDrop(monster, isWeakspotKill, arrowsLeft, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const isElite = Boolean(monster && (monster.isElite || monster.isTreasure));
  let prob = isElite ? 0.60 : 0.22;
  if (!isElite && Number(arrowsLeft) < 6) {
    prob = 0.45;
  }
  if (isWeakspotKill) {
    prob += 0.15;
  }
  prob = Math.min(0.98, prob);
  return {
    dropped: rand() < prob,
    probability: Math.round(prob * 1000) / 1000,
    kind: 'leather',
    name: '兽皮箭袋',
    ironArrowsGain: 5,
    armorPierceGain: 2
  };
}

/**
 * 通天塔【玄灵箭袋】掉落判定：
 * 小怪 30%、车轮战护卫 75%、幽冥触须 45%、魔神幻身 100%
 */
function rollTowerSpiritQuiverDrop(sourceKind, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const map = {
    minion: 0.30,
    gauntlet_guard: 0.75,
    tentacle: 0.45,
    clone: 1.0
  };
  const prob = map[sourceKind] !== undefined ? map[sourceKind] : 0.30;
  return {
    dropped: prob >= 1.0 ? true : (rand() < prob),
    probability: prob,
    kind: 'spirit',
    name: '玄灵箭袋',
    armorPierceGain: 6,
    tripleVolleyDurationSec: 5.0
  };
}

/**
 * 构造确定性 4 词条珍品（供 P3 太虚双倍鉴定匣保底）
 */
function generateRareWithMinAffixes(minAffixes, difficulty, rngFn) {
  const explicitRng = typeof rngFn === 'function' ? rngFn : null;
  const rand = explicitRng || Math.random;
  const seed = DataRegistry.getEquipmentSeed();
  const bases = seed.whiteBases || [];
  const base = bases[Math.floor(rand() * bases.length)];
  const stats = Object.assign({}, base.baseStats);
  const pool = (seed.affixPool || []).concat(seed.rareAffixPool || []).slice();
  const targetCount = Math.max(3, Math.min(pool.length, Number(minAffixes) || 4));
  const affixes = [];
  for (let i = 0; i < targetCount && pool.length > 0; i += 1) {
    const idx = Math.floor(rand() * pool.length);
    const af = pool.splice(idx, 1)[0];
    const lo = difficulty === 'hell' ? af.min + (af.max - af.min) * 0.45 : af.min;
    const val = randRange(lo, af.max, af.isFloat, rand);
    stats[af.key] = af.isFloat
      ? Math.round(((stats[af.key] || 0) + val) * 100) / 100
      : (stats[af.key] || 0) + val;
    affixes.push({ key: af.key, label: af.label, value: val, text: formatAffixText(af, val) });
  }
  const prefix = (affixes[0] && affixes[0].label) ? `${affixes[0].label.slice(0, 2)}·` : '太虚·';
  return {
    instanceId: makeItemId('eq_r4', explicitRng),
    templateId: base.baseId,
    name: `${prefix}${base.name}`,
    slot: base.slot,
    subType: base.subType,
    rarity: 'rare',
    rarityTier: 'rare',
    qualityLabel: '珍品',
    affixes,
    stats,
    lore: '太虚秘匣鉴定所出的极品四词条山海珍械。'
  };
}

/**
 * 通天塔确定性结算与 P3 太虚双倍鉴定匣掉落计算（Mulberry32 锁种防 S/L）
 */
function rollTowerSettlementLoot(options) {
  const opts = options || {};
  const floorReached = Math.max(1, Math.min(10, Math.floor(Number(opts.floorReached) || 1)));
  const floor10Cleared = Boolean(opts.floor10Cleared);
  const isDoubleAppraisal = Boolean(opts.isDoubleAppraisal);
  const runSeed = (Number(opts.runSeed) >>> 0) || 1337;
  const subSeed = isDoubleAppraisal ? ((runSeed ^ 0x9E3779B9) >>> 0) : ((runSeed ^ (floorReached * 2654435761)) >>> 0);
  const rand = createMulberry32Local(subSeed);

  const seedData = DataRegistry.getEquipmentSeed();
  const allLegendaries = seedData.legendaries || [];
  const ownedSet = new Set(Array.isArray(opts.ownedLegendaryIds) ? opts.ownedLegendaryIds : []);
  let currentPity = Math.max(0, Number(opts.towerBossPity) || 0);
  let pityDelta = 0;
  let pityReset = false;
  let legendaryItem = null;
  let guaranteedReason = '';

  const jieDu = Math.max(0, Math.min(10, Math.floor(Number(opts.jieDu) || 0)));
  const jieDuBonusRate = jieDu * 0.025;
  const baseEssence = Math.round((floorReached * 4 + (floor10Cleared ? 24 : 0)) * (1 + jieDu * 0.12));
  const essenceGain = isDoubleAppraisal ? baseEssence * 2 : baseEssence;
  const goldGain = Math.round((floorReached * 42 + (floor10Cleared ? 220 : 0)) * (1 + jieDu * 0.10));

  // 第 10 层首通 100% 必出 1 件未拥有暗金古宝
  if (floor10Cleared && !isDoubleAppraisal && !opts.floor10FirstCleared && allLegendaries.length > 0) {
    const unowned = allLegendaries.filter((l) => !ownedSet.has(l.uniqueId));
    const pickPool = unowned.length > 0 ? unowned : allLegendaries;
    const chosen = pickPool[Math.floor(rand() * pickPool.length)];
    legendaryItem = generateEquipmentByRarity('legendary', 'hell', chosen.uniqueId, rand);
    guaranteedReason = '第十层太虚真身首通必出未拥有暗金古宝';
    pityReset = true;
  } else {
    const addPity = isDoubleAppraisal ? 0.5 : (floor10Cleared ? 1.0 : (floorReached >= 6 ? 0.5 : 0));
    pityDelta = addPity;
    const nextPity = currentPity + addPity;

    if (nextPity >= 3.0) {
      const unowned = allLegendaries.filter((l) => !ownedSet.has(l.uniqueId));
      const pickPool = unowned.length > 0 ? unowned : allLegendaries;
      const chosen = pickPool[Math.floor(rand() * pickPool.length)];
      legendaryItem = generateEquipmentByRarity('legendary', 'hell', chosen ? chosen.uniqueId : null, rand);
      guaranteedReason = '通天塔满三点独立暗金保底触发';
      pityReset = true;
    } else {
      const baseLegRate = isDoubleAppraisal
        ? (floorReached >= 10 ? 0.35 : 0.16)
        : (floor10Cleared ? 0.25 : (floorReached >= 6 ? 0.08 : 0.02));
      const legRate = Math.min(0.65, baseLegRate + jieDuBonusRate);
      if (rand() < legRate) {
        const chosen = allLegendaries[Math.floor(rand() * allLegendaries.length)];
        legendaryItem = generateEquipmentByRarity('legendary', 'hell', chosen ? chosen.uniqueId : null, rand);
        guaranteedReason = isDoubleAppraisal ? '太虚双倍鉴定匣出金' : '通天塔天机暗金掉落';
        pityReset = true;
      }
    }
  }

  const equipments = [];
  if (legendaryItem) {
    equipments.push(legendaryItem);
  }
  if (isDoubleAppraisal) {
    // P3 太虚双倍鉴定匣保底 4 词条珍品
    equipments.push(generateRareWithMinAffixes(4, 'hell', rand));
  } else if (floorReached >= 6 || floor10Cleared) {
    equipments.push(generateRareWithMinAffixes(floor10Cleared ? 4 : 3, 'hell', rand));
  } else {
    equipments.push(generateEquipmentByRarity(floorReached >= 4 ? 'rare' : 'magic', 'nightmare', null, rand));
  }

  return {
    subSeed,
    floorReached,
    floor10Cleared,
    isDoubleAppraisal,
    essenceGain,
    goldGain,
    pityDelta,
    pityReset,
    guaranteedReason,
    equipments,
    hasLegendary: Boolean(legendaryItem)
  };
}

module.exports = {
  RARITY_META,
  BOSS_LEGENDARY_PITY_THRESHOLD,
  DIFFICULTY_DROP_TABLE,
  getRarityMeta,
  isLegendaryRarity,
  isCommonRarity,
  formatAffixText,
  computeTargetWeaponAtk,
  computeEffectiveMF,
  rollEquipmentRarity,
  generateEquipmentByRarity,
  generateRareWithMinAffixes,
  rollCharmDrop,
  rollBlueprintDrop,
  rollKillDrops,
  rollMainlineLeatherQuiverDrop,
  rollTowerSpiritQuiverDrop,
  rollTowerSettlementLoot,
  renderSkyBeams,
  tryCollectSkyBeamAt
};
