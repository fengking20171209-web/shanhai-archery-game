'use strict';

/**
 * pkg_loot/KuiOxValleySystem.js
 * 《山海猎魂录》V2.0 射箭定制隐藏关【流波秘境 · 荒古夔牛谷】（下沉 pkg_loot，0 KB 主包增量）
 * 典出《山海经·大荒东经》流波山独足雷兽：
 * - 出生点半径 5 码（140 像素）强制安全留白防堵门，全图零远程怪
 * - 【玄甲重戟蛮牛】3×4 楔形近战阵列推进（碰撞框 +35%，近身 0.6 秒哞叫红线冲锋前摇）
 * - 对象池流式补怪锁死同屏上限 <= 32 头保 60 帧
 * - 单局 140 秒四波次演进 + 关底首领【雷霆夔牛王】（受击 35% 充能白电球 + 9 秒独足踏地雷环；击败牛王绝不锁门，无限重开）
 * - 五阶宝石/骷髅、52 级+白色天工底材、玄铁精粹 3 倍掉率；独家产出【荒古夔王战衣】；牛王暗金掉率压低至 4.5%
 */

const ShanhaiLootCatalogV2 = require('./ShanhaiLootCatalogV2');
const CampaignFourActsV2 = require('./CampaignFourActsV2');

const KUI_OX_ACT_ID = 'kui_ox_valley';
const KUI_OX_ROUND_SEC = 140;
const SPAWN_SAFE_RADIUS_PX = 140; // 5 码安全留白半径
const MAX_ACTIVE_BULLS = 32; // 锁死同屏上限 <= 32 头保 60 帧
const BULL_HITBOX_SCALE = 1.35; // 碰撞框放大 35%
const CHARGE_TELEGRAPH_SEC = 0.6; // 近身 0.6 秒哞叫红线冲锋前摇
const BULL_KING_UNIQUE_DROP_CAP = 0.045; // 牛王暗金掉率封顶 4.5%

const CHIEFTAIN_AFFIXES = Object.freeze([
  { id: 'stone_skin', label: '硬化石肤', armorAdd: 28, speedMult: 0.95 },
  { id: 'fanatic_drum', label: '狂热战鼓', armorAdd: 8, speedMult: 1.32 },
  { id: 'frost_shock', label: '寒霜震击', armorAdd: 12, speedMult: 1.10, applyChill: true }
]);

const FOUR_WAVES_SPEC = Object.freeze([
  { wave: 1, label: '第一波·双路热身牛阵', normalBulls: 24, blueSwiftBulls: 0, goldChieftainPacks: 0, spawnBoss: false },
  { wave: 2, label: '第二波·疾风领头牯突进', normalBulls: 36, blueSwiftBulls: 3, goldChieftainPacks: 0, spawnBoss: false },
  { wave: 3, label: '第三波·荒古金酋重阵', normalBulls: 48, blueSwiftBulls: 0, goldChieftainPacks: 2, spawnBoss: false },
  { wave: 4, label: '第四波·雷霆夔牛王亲卫', normalBulls: 32, blueSwiftBulls: 0, goldChieftainPacks: 0, spawnBoss: true }
]);

function buildKuiOxActConfig() {
  return {
    id: KUI_OX_ACT_ID,
    order: 5,
    name: '流波秘境·荒古夔牛谷',
    subtitle: '独足雷兽 · 楔阵狂潮',
    desc: '全图零远程怪！玄甲重戟蛮牛以三乘四楔形阵列冲锋，独家产出【荒古夔王战衣】与三倍宝石天工底材，击败牛王可无限重开！',
    recommendedAtk: 62,
    defaultStage: 30,
    roundDurationSec: KUI_OX_ROUND_SEC,
    windRange: [-0.25, 0.25],
    windChangeIntervalSec: 8.0,
    spawnIntervalSec: 0.85,
    maxConcurrentMonsters: MAX_ACTIVE_BULLS,
    palette: {
      skyTop: '#160b0e',
      skyBottom: '#2d161b',
      farRidge: '#241216',
      midForest: '#1b0d10',
      nearGround: '#11080a',
      fogColor: 'rgba(255, 92, 76, 0.14)',
      sunBeamColor: 'rgba(220, 236, 255, 0.12)',
      accent: '#ff6b57'
    },
    spawnTable: [],
    bossId: 'thunder_kui_ox_king'
  };
}

function buildBullQueueForWave(waveNum, rand) {
  const r = typeof rand === 'function' ? rand : Math.random;
  const spec = FOUR_WAVES_SPEC[Math.max(0, Math.min(3, Math.floor(Number(waveNum) || 1) - 1))];
  const queue = [];

  for (let i = 0; i < spec.blueSwiftBulls; i += 1) {
    queue.push({ bullKind: 'blue_swift', name: '疾风领头牯', isElite: true, hp: 165, armor: 12, speed: 96, color: '#4DA6FF', affix: null });
  }
  for (let g = 0; g < spec.goldChieftainPacks; g += 1) {
    const af = CHIEFTAIN_AFFIXES[Math.floor(r() * CHIEFTAIN_AFFIXES.length)];
    queue.push({
      bullKind: 'gold_chieftain',
      name: `荒古牛酋·${af.label}`,
      isElite: true,
      hp: 260,
      armor: 16 + (af.armorAdd || 0),
      speed: Math.round(72 * (af.speedMult || 1)),
      color: '#FFD84D',
      affix: af
    });
  }
  for (let n = 0; n < spec.normalBulls; n += 1) {
    queue.push({ bullKind: 'normal', name: '玄甲重戟蛮牛', isElite: false, hp: 98, armor: 10, speed: 68, color: '#6E5244', affix: null });
  }
  return { spec, queue };
}

function createKuiOxSession(width, height, saveDifficulty, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const w1 = buildBullQueueForWave(1, rand);
  return {
    active: true,
    wave: 1,
    totalWaves: 4,
    waveLabel: w1.spec.label,
    pendingQueue: w1.queue,
    spawnCooldown: 0.25,
    formationIndex: 0,
    bullsSpawnedTotal: 0,
    bullsKilledTotal: 0,
    maxConcurrentObserved: 0,
    bossSummoned: false,
    bossThunderRingCd: 9.0,
    portalLockedOnKill: false, // 铁律：击杀牛王绝不锁门，回城可无限重开！
    safeSpawnCenter: {
      x: (Number(width) || 390) * 0.5,
      y: Math.min((Number(height) || 844) * 0.74, (Number(height) || 844) - 110)
    },
    difficulty: saveDifficulty || 'hell'
  };
}

/**
 * 计算 3×4 楔形阵列坐标，并强制排斥出生点 5 码（140px）安全留白圈
 */
function computeWedgeSpawnPosition(session, slotInWedge, width, height) {
  const w = Number(width) || 390;
  const h = Number(height) || 844;
  const col = slotInWedge % 3; // 3 列
  const row = Math.floor(slotInWedge / 3) % 4; // 4 排楔形
  const flank = (Math.floor(slotInWedge / 12) % 2 === 0) ? -1 : 1;
  const baseCenterX = w * 0.5 + flank * (w * 0.22);
  const wedgeOffsetX = (col - 1) * 34;
  const wedgeDepthZ = Math.max(0.62, Math.min(0.92, 0.70 + row * 0.055 + Math.abs(col - 1) * 0.02));
  let x = Math.max(34, Math.min(w - 34, Math.round(baseCenterX + wedgeOffsetX)));
  let y = Math.round(h * (0.52 - wedgeDepthZ * 0.24));

  // 强制 5 码安全留白校验：绝不在玩家脚下半径 140px 内刷怪堵门
  const sx = session.safeSpawnCenter.x;
  const sy = session.safeSpawnCenter.y;
  const dist = Math.hypot(x - sx, y - sy);
  if (dist < SPAWN_SAFE_RADIUS_PX) {
    y = Math.max(96, Math.round(sy - SPAWN_SAFE_RADIUS_PX - 16));
  }
  return { x, y, depthZ: wedgeDepthZ };
}

function instantiatePooledBull(template, session, width, height) {
  const pos = computeWedgeSpawnPosition(session, session.formationIndex, width, height);
  session.formationIndex += 1;
  session.bullsSpawnedTotal += 1;
  const diffMult = session.difficulty === 'hell' ? 1.45 : (session.difficulty === 'nightmare' ? 1.20 : 1.0);
  const maxHp = Math.round(template.hp * diffMult);
  const baseRadius = 30;
  return {
    uid: `kui_bull_${session.wave}_${session.bullsSpawnedTotal}`,
    id: 'armored_halberd_bull',
    artKey: 'fierce_boar',
    name: template.name,
    bullKind: template.bullKind,
    isElite: Boolean(template.isElite),
    archetype: 'heavy',
    combatTier: 'melee', // 100% 纯近战，零远程弹幕
    silhouetteType: 'boar',
    alive: true,
    maxHp,
    hp: maxHp,
    armor: template.armor,
    armorHp: template.isElite ? Math.round(maxHp * 0.25) : 0,
    maxArmorHp: template.isElite ? Math.round(maxHp * 0.25) : 0,
    speed: template.speed,
    score: template.isElite ? 45 : 22,
    x: pos.x,
    y: pos.y,
    depthZ: pos.depthZ,
    depth: 1 - pos.depthZ,
    bodyRadius: Math.round(baseRadius * BULL_HITBOX_SCALE), // 碰撞框放大 35%
    weakspotRadius: Math.round(13 * BULL_HITBOX_SCALE),
    weakspotOffset: { x: 0, y: -10 },
    color: template.color,
    chieftainAffix: template.affix || null,
    chargeTelegraphTimer: 0,
    chargeTelegraphMax: CHARGE_TELEGRAPH_SEC,
    hasCharged: false,
    drops: []
  };
}

function buildThunderKuiOxKingConfig() {
  return {
    id: 'thunder_kui_ox_king',
    artKey: 'boss_xiong_berserk',
    actId: KUI_OX_ACT_ID,
    name: '雷霆夔牛王',
    title: '流波山独足雷兽之主',
    aiPattern: 'bear_zigzag_pounce',
    hp: 920,
    armor: 20,
    speed: 88,
    score: 460,
    bodyRadius: 64,
    weakspotRadius: 22,
    enrageThreshold: 0.45,
    telegraphDurationSec: 3.0,
    breakHitsRequired: 2,
    staggerDurationSec: 2.8,
    color: '#20324A',
    accentColor: '#9CE8FF',
    guaranteedDrops: [
      { itemId: 'item_xuantie_essence', name: '玄铁精粹', qty: 3 }
    ]
  };
}

/**
 * 专属掉落结算：
 * - 五阶宝石/骷髅、52级+白色天工底材、玄铁精粹掉率设为常规图的 3 倍
 * - 独家掉落绿色套装【荒古夔王战衣】
 * - 牛王暗金掉率严格封顶 4.5%
 */
function rollKuiOxDrop(options) {
  const opts = options || {};
  const rand = typeof opts.rngFn === 'function' ? opts.rngFn : Math.random;
  const isBoss = Boolean(opts.isBoss);
  const isElite = Boolean(opts.isElite);
  const materials = [];
  let equipment = null;

  // 1. 3 倍五阶宝石/骷髅掉率（小怪 24%、精英 65%、牛王必掉 2 颗）
  const gemChance = isBoss ? 1.0 : (isElite ? 0.65 : 0.24);
  const gemRolls = isBoss ? 2 : 1;
  for (let gi = 0; gi < gemRolls; gi += 1) {
    if (rand() < gemChance) {
      const kd = CampaignFourActsV2.GEM_KINDS[Math.floor(rand() * CampaignFourActsV2.GEM_KINDS.length)];
      const tierRoll = rand();
      const tier = tierRoll < 0.08 ? 5 : (tierRoll < 0.26 ? 4 : (tierRoll < 0.55 ? 3 : 2));
      const gid = CampaignFourActsV2.getGemItemId(kd.kind, tier);
      const gMeta = CampaignFourActsV2.parseGemItemId(gid);
      materials.push({ itemId: gid, name: gMeta ? gMeta.name : gid, qty: 1, rarity: tier >= 4 ? 'rare' : 'magic' });
    }
  }

  // 2. 3 倍【玄铁精粹】打孔素材掉率
  if (isBoss || rand() < (isElite ? 0.60 : 0.21)) {
    materials.push({ itemId: 'item_xuantie_essence', name: '玄铁精粹', qty: isBoss ? 3 : 1, rarity: 'rare' });
  }

  // 3. 装备掉落：牛王暗金封顶 4.5%，高权重独家掉落【荒古夔王战衣】与 52级+白色天工底材（常规 3 倍）
  if (isBoss) {
    const r = rand();
    if (r < BULL_KING_UNIQUE_DROP_CAP) {
      equipment = ShanhaiLootCatalogV2.rollV2UniqueItem({ alvl: 58, rngFn: rand });
    } else if (r < BULL_KING_UNIQUE_DROP_CAP + 0.38) {
      equipment = ShanhaiLootCatalogV2.rollV2SetPiece({ alvl: 58, inKuiOxValley: true, rngFn: rand });
    } else {
      equipment = ShanhaiLootCatalogV2.generateSixStepRareEquipment({ alvl: 58, forcedTier: 'tiangong', subSeed: Math.floor(rand() * 0x7fffffff) || 585858 });
    }
  } else if (rand() < (isElite ? 0.42 : 0.14)) {
    const r = rand();
    if (r < 0.16) {
      // 独家产出【荒古夔王战衣】
      const kuiSet = ShanhaiLootCatalogV2.getSetDefinition('set_kui_ox_king');
      const piece = kuiSet.pieces[Math.floor(rand() * kuiSet.pieces.length)];
      equipment = ShanhaiLootCatalogV2.instantiateSetPieceV2(piece, rand);
    } else if (r < 0.62) {
      // 3 倍 52 级+ 白色天工底材（供神炉注灵与三部位打孔）
      const tiangongPool = ShanhaiLootCatalogV2.THREE_TIER_BASES.filter((b) => b.tierGrade === 'tiangong' && b.minLv >= 52);
      const chosenBase = tiangongPool.length > 0
        ? tiangongPool[Math.floor(rand() * tiangongPool.length)]
        : ShanhaiLootCatalogV2.pickBaseForAlvl(56, '', 'tiangong', rand);
      const instId = `white_tg_${Date.now()}_${Math.floor(rand() * 10000)}`;
      equipment = {
        instanceId: instId,
        uid: instId,
        templateId: chosenBase.id,
        name: chosenBase.name,
        slot: chosenBase.slot,
        subType: chosenBase.subType,
        tierGrade: 'tiangong',
        rarity: 'white',
        rarityTier: 'common',
        qualityLabel: '凡品天工坯',
        alvl: 56,
        reqLevel: Math.max(52, chosenBase.minLv || 52),
        maxSockets: ['head', 'chest', 'mainHand'].includes(chosenBase.slot) ? 1 : 0,
        sockets: 0,
        affixes: [],
        stats: Object.assign({}, chosenBase.baseStats)
      };
    } else {
      equipment = ShanhaiLootCatalogV2.generateSixStepRareEquipment({ alvl: 56, subSeed: Math.floor(rand() * 0x7fffffff) || 565656 });
    }
  }

  return { materials, equipment };
}

module.exports = {
  KUI_OX_ACT_ID,
  KUI_OX_ROUND_SEC,
  SPAWN_SAFE_RADIUS_PX,
  MAX_ACTIVE_BULLS,
  BULL_HITBOX_SCALE,
  CHARGE_TELEGRAPH_SEC,
  BULL_KING_UNIQUE_DROP_CAP,
  FOUR_WAVES_SPEC,
  buildKuiOxActConfig,
  buildBullQueueForWave,
  createKuiOxSession,
  computeWedgeSpawnPosition,
  instantiatePooledBull,
  buildThunderKuiOxKingConfig,
  rollKuiOxDrop
};
