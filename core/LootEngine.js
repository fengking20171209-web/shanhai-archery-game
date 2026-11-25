const DataRegistry = require('./DataRegistry');
const ReleaseConfig = require('./ReleaseConfig');

/**
 * 基础成色掉率表（0 MF 基准，严格对齐暗黑2寻宝模型定论）
 * 普通难度：100% 白装，0% 魔法/精品/暗金，0% 护身符与图纸
 * 恶魔难度：暗金 0.6%，精品 8%，魔法 45%；小符 7%，大符 6%
 * 地狱难度：暗金 2.5%，精品 12%，魔法 55%；小符 4%，大符 3%（地狱符词缀只掷上半段高值）
 */
const DIFFICULTY_DROP_TABLE = {
  normal: {
    unique: 0,
    rare: 0,
    magic: 0,
    smallCharm: 0,
    largeCharm: 0,
    eliteBlueprint: 0,
    bossBlueprint: 0
  },
  nightmare: {
    unique: 0.006,
    rare: 0.08,
    magic: 0.45,
    smallCharm: 0.07,
    largeCharm: 0.06,
    eliteBlueprint: 0.06,
    bossBlueprint: 0.18
  },
  hell: {
    unique: 0.025,
    rare: 0.12,
    magic: 0.55,
    smallCharm: 0.04,
    largeCharm: 0.03,
    eliteBlueprint: 0.10,
    bossBlueprint: 0.28
  }
};

let seqCounter = 1;
function makeItemId(prefix) {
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
    return { rawMF: 0, uniqueMF: 0, rareMF: 0, magicMF: 0 };
  }
  return {
    rawMF: mf,
    uniqueMF: (mf * 250) / (mf + 250),
    rareMF: (mf * 600) / (mf + 600),
    magicMF: mf
  };
}

/**
 * 单次顺序成色判定：暗金 -> 精品 -> 魔法 -> 白装
 */
function rollEquipmentRarity(difficulty, rawMF, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const diffKey = DIFFICULTY_DROP_TABLE[difficulty] ? difficulty : 'normal';

  if (diffKey === 'normal') {
    if (!ReleaseConfig.AUDIT_SAFE_MODE && ReleaseConfig.DEBUG_SKY_BEAM) {
      return 'unique';
    }
    return 'white';
  }

  const base = DIFFICULTY_DROP_TABLE[diffKey];
  const eff = computeEffectiveMF(rawMF);

  const chanceUnique = Math.min(0.45, base.unique * (1 + eff.uniqueMF / 100));
  if (rand() < chanceUnique) {
    return 'unique';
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

function generateEquipmentByRarity(rarity, difficulty, preferredUniqueId, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const seed = DataRegistry.getEquipmentSeed();

  if (rarity === 'unique') {
    const uniques = seed.uniques || [];
    let chosen = null;
    if (preferredUniqueId && rand() < 0.48) {
      chosen = uniques.find((u) => u.uniqueId === preferredUniqueId) || null;
    }
    if (!chosen) {
      chosen = uniques[Math.floor(rand() * uniques.length)];
    }
    return {
      instanceId: makeItemId('eq_u'),
      templateId: chosen.uniqueId,
      name: chosen.name,
      slot: chosen.slot,
      subType: chosen.subType,
      rarity: 'unique',
      stats: Object.assign({}, chosen.stats),
      lore: chosen.lore || ''
    };
  }

  const bases = seed.whiteBases || [];
  const base = bases[Math.floor(rand() * bases.length)];
  const stats = Object.assign({}, base.baseStats);

  if (rarity === 'white') {
    return {
      instanceId: makeItemId('eq_w'),
      templateId: base.baseId,
      name: base.name,
      slot: base.slot,
      subType: base.subType,
      rarity: 'white',
      stats
    };
  }

  const affixPool = (seed.affixPool || []).slice();
  const affixCount = rarity === 'rare' ? (rand() < 0.5 ? 3 : 4) : (rand() < 0.5 ? 1 : 2);
  const picked = [];
  while (picked.length < affixCount && affixPool.length > 0) {
    const idx = Math.floor(rand() * affixPool.length);
    picked.push(affixPool.splice(idx, 1)[0]);
  }

  const diffScale = difficulty === 'hell' ? 1.0 : 0.82;
  for (let i = 0; i < picked.length; i += 1) {
    const af = picked[i];
    const maxScaled = af.isFloat
      ? Math.max(af.min, Math.round(af.max * diffScale * 100) / 100)
      : Math.max(af.min, Math.round(af.max * diffScale));
    const rolled = randRange(af.min, maxScaled, af.isFloat, rand);
    stats[af.key] = Math.round(((stats[af.key] || 0) + rolled) * 100) / 100;
  }

  const firstAf = picked[0];
  const secondAf = picked[1];
  let itemName = base.name;
  if (rarity === 'magic' && firstAf) {
    itemName = `${firstAf.prefix}${base.name}`;
  } else if (rarity === 'rare' && firstAf) {
    itemName = `${firstAf.prefix}${base.name}${secondAf ? secondAf.suffix : '·精锻'}`;
  }

  return {
    instanceId: makeItemId(rarity === 'rare' ? 'eq_r' : 'eq_m'),
    templateId: base.baseId,
    name: itemName,
    slot: base.slot,
    subType: base.subType,
    rarity,
    stats
  };
}

function rollCharmDrop(difficulty, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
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
      charmId: makeItemId('sc'),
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
      charmId: makeItemId('bc'),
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

  if (isBoss || target.isElite) {
    const worldBossBonusMF = (difficulty !== 'normal' && isBoss && target && target.bonusBossMF)
      ? Number(target.bonusBossMF)
      : 0;
    const effectiveTotalMF = (Number(totalMF) || 0) + worldBossBonusMF;
    const rarity = rollEquipmentRarity(difficulty, effectiveTotalMF, rand);
    equipment = generateEquipmentByRarity(
      rarity,
      difficulty,
      isBoss ? target.preferredUniqueId : null,
      rand
    );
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
    spawnSkyBeam: Boolean(equipment && equipment.rarity === 'unique')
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

module.exports = {
  DIFFICULTY_DROP_TABLE,
  computeEffectiveMF,
  rollEquipmentRarity,
  generateEquipmentByRarity,
  rollCharmDrop,
  rollBlueprintDrop,
  rollKillDrops,
  renderSkyBeams,
  tryCollectSkyBeamAt
};
