const DataRegistry = require('./DataRegistry');
const SaveContract = require('./SaveContract');
const AssetManifest = require('./AssetManifest');

/**
 * 青松村营地三大《武林群侠传》式国风养成小游戏与山海兽谱引擎
 * 1. 老胡铁匠铺 ·「炉火百炼」三锤赤金控温锻造/精炼（支持一键跳过保底凡品）
 * 2. 郑庖丁鲜肉案 ·「庖丁解兽」五秒四气门连击解兽 & 沈清茗茶馆 ·「文武煎茶」候汤定茶
 * 3. 大荒博物 ·「山海兽谱」残卷掉落、九宫格拓印拼合与永久「破绽看破」（要害半径+10%，伤害+8%）
 */

// ==================== 壹 · 老胡铁匠铺「炉火百炼」 ====================
const FORGE_AFFIX_PROFILES = {
  armorPen: {
    key: 'armorPen',
    label: '破甲锋芒',
    masterPrefix: '百炼破甲',
    masterStats: { armorPen: 6, atk: 3 },
    finePrefix: '良工破甲',
    fineStats: { armorPen: 3, atk: 2 }
  },
  steady: {
    key: 'steady',
    label: '稳弦洞微',
    masterPrefix: '百炼稳弦',
    masterStats: { weakspotScale: 0.08, atk: 4 },
    finePrefix: '良工稳弦',
    fineStats: { weakspotScale: 0.04, atk: 2 }
  },
  mf: {
    key: 'mf',
    label: '寻珍瑞气',
    masterPrefix: '百炼寻珍',
    masterStats: { mf: 12, atk: 3 },
    finePrefix: '良工寻珍',
    fineStats: { mf: 6, atk: 2 }
  }
};

function createForgeGame(targetId, affixKey, mode) {
  const chosenKey = FORGE_AFFIX_PROFILES[affixKey] ? affixKey : 'armorPen';
  return {
    active: true,
    mode: mode || 'blueprint',
    targetId: targetId || '',
    affixKey: chosenKey,
    cursor: 18,
    dir: 1,
    speedPerSec: 94,
    sweetMin: 40,
    sweetMax: 62,
    sweetCenter: 51,
    maxStrikes: 3,
    strikes: [],
    completed: false,
    grade: '',
    gradeLabel: '',
    prefixLabel: '',
    bonusStats: null,
    summaryText: ''
  };
}

function stepForgeGame(game, dtSec) {
  if (!game || !game.active || game.completed) return game;
  const dt = Math.max(0.001, Math.min(1.0, Number(dtSec) || 0.06));
  game.cursor += game.dir * game.speedPerSec * dt;
  while (game.cursor > 96 || game.cursor < 4) {
    if (game.cursor > 96) {
      game.cursor = 96 - (game.cursor - 96);
      game.dir = -1;
    } else if (game.cursor < 4) {
      game.cursor = 4 + (4 - game.cursor);
      game.dir = 1;
    }
  }
  return game;
}

function finalizeForgeEvaluation(game, avgScore) {
  const profile = FORGE_AFFIX_PROFILES[game.affixKey] || FORGE_AFFIX_PROFILES.armorPen;
  game.completed = true;
  game.active = false;

  if (avgScore >= 82) {
    game.grade = 'master';
    game.gradeLabel = '巧夺天工';
    game.prefixLabel = profile.masterPrefix;
    game.bonusStats = Object.assign({}, profile.masterStats);
    game.summaryText = `三锤皆入赤金火候！评定【巧夺天工】，额外铭刻极品【${profile.masterPrefix}】词缀！`;
  } else if (avgScore >= 50) {
    game.grade = 'fine';
    game.gradeLabel = '良工';
    game.prefixLabel = profile.finePrefix;
    game.bonusStats = Object.assign({}, profile.fineStats);
    game.summaryText = `炉温稳健落锤有声！评定【良工】，额外赋予【${profile.finePrefix}】词缀！`;
  } else {
    game.grade = 'common';
    game.gradeLabel = '凡品';
    game.prefixLabel = '淬火';
    game.bonusStats = { atk: 2 };
    game.summaryText = '炉火平顺出炉，评定【凡品】，获保底淬火伤害+2。';
  }
  return game;
}

function strikeForgeHammer(game) {
  if (!game || game.completed) return game;
  const c = Number(game.cursor) || 0;
  let score = 26;
  if (c >= game.sweetMin && c <= game.sweetMax) {
    const dist = Math.abs(c - game.sweetCenter);
    score = Math.round(100 - dist * 1.1);
  } else if (c >= 24 && c <= 78) {
    const edgeDist = c < game.sweetMin ? (game.sweetMin - c) : (c - game.sweetMax);
    score = Math.max(48, Math.round(80 - edgeDist * 1.8));
  }
  game.strikes.push(score);
  // 每落一锤微提游标速度，增强节奏爽感
  game.speedPerSec = Math.min(132, game.speedPerSec + 14);

  if (game.strikes.length >= game.maxStrikes) {
    let sum = 0;
    for (let i = 0; i < game.strikes.length; i += 1) sum += game.strikes[i];
    const avg = sum / game.strikes.length;
    return finalizeForgeEvaluation(game, avg);
  }
  return game;
}

function skipForgeGame(game) {
  if (!game) return null;
  game.strikes = [40, 40, 40];
  return finalizeForgeEvaluation(game, 40);
}

/**
 * 精炼行囊内现有兵器（耗 1 枚玄铁精粹 + 20 猎金，赋予或升级百炼词缀）
 */
function temperBagEquipment(saveState, instanceId, forgedMeta) {
  const item = (saveState.bagEquipment || []).find((it) => it.instanceId === instanceId);
  if (!item) return { ok: false, message: '未在行囊找到待精炼器械' };
  if ((saveState.essence || 0) < 1) {
    return { ok: false, message: '玄铁精粹不足1枚，请先拆解闲置装备' };
  }
  if ((saveState.gold || 0) < 20) {
    return { ok: false, message: '猎金不足20，无法开启精炼炉火' };
  }
  if (item.temperedOnce) {
    return { ok: false, message: '该器械已完成过炉火百炼精炼' };
  }

  saveState.essence -= 1;
  saveState.gold -= 20;
  item.temperedOnce = true;
  if (!item.stats) item.stats = {};
  const bonus = (forgedMeta && forgedMeta.bonusStats) || { atk: 2 };
  const keys = Object.keys(bonus);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    item.stats[k] = Math.round(((item.stats[k] || 0) + bonus[k]) * 100) / 100;
  }
  if (forgedMeta && forgedMeta.prefixLabel) {
    item.name = `${forgedMeta.prefixLabel}·${item.name}`;
  }
  // 三锤完美控温【巧夺天工】：将凡品/灵品升格为亮黄色精英装（珍品）并附带复合词条
  if (forgedMeta && forgedMeta.grade === 'master' && (item.rarity === 'white' || item.rarity === 'common' || item.rarity === 'magic')) {
    item.rarity = 'rare';
    item.rarityTier = 'rare';
    item.qualityLabel = '珍品';
    item.stats.bossDmgBonus = Math.round(((item.stats.bossDmgBonus || 0) + 0.14) * 100) / 100;
    item.stats.weakCritBonus = Math.round(((item.stats.weakCritBonus || 0) + 0.18) * 100) / 100;
    if (!Array.isArray(item.affixes)) item.affixes = [];
    item.affixes.push(
      { key: 'bossDmgBonus', label: '首领增伤', value: 0.14, text: '首领增伤+14%' },
      { key: 'weakCritBonus', label: '弱点暴伤', value: 0.18, text: '弱点暴伤+18%' }
    );
  }
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    item,
    message: `${forgedMeta ? forgedMeta.summaryText : ''}【${item.name}】精炼完成！`
  };
}

// ==================== 贰 · 郑庖丁「庖丁解兽」 ====================
const DISSECTABLE_MEATS = [
  'meat_boss_prime',
  'meat_boss_paw',
  'meat_boss_wing',
  'meat_deer',
  'meat_boar'
];

const DISSECT_NODES_TEMPLATE = [
  { order: 1, title: '壹·肩井', leftPct: 24, topPct: 30 },
  { order: 2, title: '贰·脊髓', leftPct: 52, topPct: 22 },
  { order: 3, title: '叁·胁窍', leftPct: 68, topPct: 56 },
  { order: 4, title: '肆·命门', leftPct: 36, topPct: 64 }
];

function getDissectableList(saveState) {
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  const out = [];
  for (let i = 0; i < DISSECTABLE_MEATS.length; i += 1) {
    const mid = DISSECTABLE_MEATS[i];
    const qty = Number(saveState.materials && saveState.materials[mid]) || 0;
    const cfg = prices[mid];
    if (qty > 0 && cfg) {
      out.push({
        id: mid,
        name: cfg.name,
        qty,
        sellPrice: cfg.sellPrice,
        isBossMeat: mid.indexOf('meat_boss_') === 0
      });
    }
  }
  return out;
}

function createDissectGame(meatId) {
  const prices = DataRegistry.getEquipmentSeed().lootPrices || {};
  const cfg = prices[meatId] || { name: '大型猎获', sellPrice: 8 };
  return {
    active: true,
    meatId,
    meatName: cfg.name,
    basePrice: cfg.sellPrice || 8,
    isBossMeat: String(meatId).indexOf('meat_boss_') === 0,
    timeLeft: 5.0,
    nextOrder: 1,
    hitCount: 0,
    completed: false,
    gradeLabel: '',
    nodes: DISSECT_NODES_TEMPLATE.map((n) => Object.assign({}, n, { hit: false }))
  };
}

function stepDissectGame(game, dtSec) {
  if (!game || !game.active || game.completed) return game;
  const dt = Math.max(0.001, Math.min(2.0, Number(dtSec) || 0.1));
  const rawNext = (Number(game.timeLeft) || 0) - dt;
  game.timeLeft = rawNext <= 0.0001 ? 0 : Math.round(rawNext * 1000) / 1000;
  if (game.timeLeft <= 0) {
    game.active = false;
    game.completed = true;
    game.gradeLabel = game.hitCount >= 2 ? '熟能生巧' : '平刀直解';
  }
  return game;
}

function tapDissectNode(game, orderNum) {
  if (!game || !game.active || game.completed) return { ok: false, wrongOrder: false };
  const ord = Number(orderNum) || 0;
  if (ord !== game.nextOrder) {
    return { ok: false, wrongOrder: true };
  }
  const node = game.nodes.find((n) => n.order === ord);
  if (node) node.hit = true;
  game.hitCount += 1;
  game.nextOrder += 1;

  if (game.hitCount >= 4) {
    game.active = false;
    game.completed = true;
    game.gradeLabel = '游刃有余';
  }
  return { ok: true, completed: game.completed };
}

function applyDissectOutcome(saveState, game, skipped) {
  if (!game || !game.meatId) return { ok: false, message: '无待解猎物' };
  const curQty = Number(saveState.materials && saveState.materials[game.meatId]) || 0;
  if (curQty <= 0) {
    return { ok: false, message: `行囊中已无【${game.meatName}】` };
  }

  saveState.materials[game.meatId] = curQty - 1;
  if (saveState.materials[game.meatId] <= 0) {
    delete saveState.materials[game.meatId];
  }

  let goldGain = game.basePrice;
  let extraDesc = '';

  if (!skipped && game.hitCount >= 4) {
    goldGain = Math.round(game.basePrice * 1.6) + 6;
    if (game.isBossMeat) {
      saveState.materials.herb_bear_gall = (saveState.materials.herb_bear_gall || 0) + 1;
      saveState.essence = (saveState.essence || 0) + 1;
      extraDesc = '额外拆出【熊胆×1】与【玄铁精粹×1】';
    } else if (game.meatId === 'meat_deer') {
      saveState.materials.herb_bear_gall = (saveState.materials.herb_bear_gall || 0) + 1;
      extraDesc = '额外拆出珍稀【熊胆×1】';
    } else {
      saveState.materials.herb_snake_gall = (saveState.materials.herb_snake_gall || 0) + 1;
      extraDesc = '额外拆出【蛇胆×1】';
    }
    saveState.gold = (saveState.gold || 0) + goldGain;
    SaveContract.persistSave(saveState);
    return {
      ok: true,
      gradeLabel: '游刃有余',
      goldGain,
      message: `庖丁解兽【游刃有余】！售得猎金 +${goldGain}，且${extraDesc}！`
    };
  }

  if (!skipped && game.hitCount >= 2) {
    goldGain = Math.round(game.basePrice * 1.3) + 3;
    saveState.materials.herb_snake_gall = (saveState.materials.herb_snake_gall || 0) + 1;
    saveState.gold = (saveState.gold || 0) + goldGain;
    SaveContract.persistSave(saveState);
    return {
      ok: true,
      gradeLabel: '熟能生巧',
      goldGain,
      message: `操刀【熟能生巧】！得猎金 +${goldGain}，顺带剔出【蛇胆×1】！`
    };
  }

  goldGain = Math.max(game.basePrice + 2, Math.round(game.basePrice * 1.15));
  saveState.gold = (saveState.gold || 0) + goldGain;
  saveState.arrows = (saveState.arrows || 0) + 4;
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    gradeLabel: '平刀保底',
    goldGain,
    message: `快刀解讫【${game.meatName}】：保底换得猎金 +${goldGain}、雕翎羽箭 +4！`
  };
}

// ==================== 叁 · 沈清茗「文武煎茶」 ====================
function describeTeaFoamStage(boilPct) {
  const b = Number(boilPct) || 0;
  if (b < 35) {
    return {
      stageKey: 'crab_eye',
      stageTitle: '一沸 · 蟹眼初生',
      stageHint: '微泡如蟹眼徐升，可点【催武火】加快候汤'
    };
  }
  if (b < 55) {
    return {
      stageKey: 'fish_eye',
      stageTitle: '渐沸 · 鱼目连珠',
      stageHint: '汤鸣渐清，即将步入最佳二沸茶韵区'
    };
  }
  if (b <= 78) {
    return {
      stageKey: 'spring_pearls',
      stageTitle: '二沸 · 涌泉连珠【最佳时机】',
      stageHint: '汤花鲜白咬盏！速点【投茶定汤】锁住极品茶韵！'
    };
  }
  return {
    stageKey: 'raging_waves',
    stageTitle: '三沸 · 腾波鼓浪',
    stageHint: '水气翻腾将老，请立即定汤收火'
  };
}

function createTeaBrewGame() {
  const initMeta = describeTeaFoamStage(8);
  return {
    active: true,
    fireMode: 'wu',
    boilPct: 8,
    timeLeft: 10.0,
    _rawBoilPct: 8,
    _rawTimeLeft: 10.0,
    stageKey: initMeta.stageKey,
    stageTitle: initMeta.stageTitle,
    stageHint: initMeta.stageHint,
    completed: false
  };
}

function stepTeaBrewGame(game, dtSec) {
  if (!game || !game.active || game.completed) return game;
  const dt = Math.max(0.001, Math.min(2.0, Number(dtSec) || 0.1));
  const rate = game.fireMode === 'wu' ? 16.5 : 8.5;
  const curBoil = (typeof game._rawBoilPct === 'number' && Math.abs(game._rawBoilPct - (Number(game.boilPct) || 0)) <= 0.15)
    ? game._rawBoilPct
    : (Number(game.boilPct) || 0);
  const curTime = (typeof game._rawTimeLeft === 'number' && Math.abs(game._rawTimeLeft - (Number(game.timeLeft) || 0)) <= 0.15)
    ? game._rawTimeLeft
    : (Number(game.timeLeft) || 0);
  game._rawBoilPct = Math.min(100, curBoil + rate * dt);
  game._rawTimeLeft = Math.max(0, curTime - dt);
  game.boilPct = Math.min(100, Math.round(game._rawBoilPct * 10) / 10);
  game.timeLeft = Math.max(0, Math.round(game._rawTimeLeft * 10) / 10);
  const meta = describeTeaFoamStage(game.boilPct);
  game.stageKey = meta.stageKey;
  game.stageTitle = meta.stageTitle;
  game.stageHint = meta.stageHint;
  if (game._rawBoilPct >= 100 || game._rawTimeLeft <= 0) {
    game.active = false;
    game.completed = true;
  }
  return game;
}

function toggleTeaFireMode(game) {
  if (!game || !game.active) return game;
  game.fireMode = game.fireMode === 'wu' ? 'wen' : 'wu';
  return game;
}

function finalizeTeaBrew(saveState, game, skipped) {
  const pct = game ? Number(game.boilPct) || 0 : 0;
  if (game) {
    game.active = false;
    game.completed = true;
  }

  // [#1] 严格按「校验 gold >= 16 -> 扣除 16 猎金 -> 发放茶韵 -> 单次 persistSave」原子顺序结算
  if (!saveState || (Number(saveState.gold) || 0) < 16) {
    return {
      ok: false,
      gradeLabel: '',
      buff: null,
      message: '猎金不足16，无法结算文武煎茶'
    };
  }

  saveState.gold = (Number(saveState.gold) || 0) - 16;

  let buffPayload = null;
  let gradeLabel = '';

  if (!skipped && pct >= 55 && pct <= 78) {
    gradeLabel = '松风玉露 · 极品';
    buffPayload = {
      teaId: 'wenwu_master_tea',
      teaName: '文武极品·松风灵茗',
      swayMult: 0.55,
      qiRegenBonus: 9,
      extraArrows: 8,
      atkBonus: 8,
      critBonus: 0.20,
      mfBonus: 0,
      armorPenBonus: 4
    };
  } else if (!skipped && ((pct >= 38 && pct < 55) || (pct > 78 && pct <= 88))) {
    gradeLabel = '清泉浮雪 · 上品';
    buffPayload = {
      teaId: 'wenwu_fine_tea',
      teaName: '文武上品·竹露清茗',
      swayMult: 0.72,
      qiRegenBonus: 6,
      extraArrows: 5,
      atkBonus: 4,
      critBonus: 0.10,
      mfBonus: 0,
      armorPenBonus: 2
    };
  } else {
    gradeLabel = '平火浅煎 · 保底';
    buffPayload = {
      teaId: 'wenwu_base_tea',
      teaName: '文武保底·暖胃清茗',
      swayMult: 0.88,
      qiRegenBonus: 3,
      extraArrows: 3,
      atkBonus: 2,
      critBonus: 0,
      mfBonus: 0,
      armorPenBonus: 0
    };
  }

  SaveContract.applyNextRoundBuff(saveState, buffPayload, { skipPersist: true });
  SaveContract.persistSave(saveState);
  return {
    ok: true,
    spentGold: 16,
    gradeLabel,
    buff: saveState.nextRoundBuff,
    message: `文武煎茶评定【${gradeLabel}】！获【${buffPayload.teaName}】（回气+${buffPayload.qiRegenBonus}/秒 · 羽箭+${buffPayload.extraArrows}）！`
  };
}

// ==================== 肆 · 大荒博物「山海兽谱」 ====================
const NINE_GRID_KANJI = ['壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];

function ensureBestiarySave(saveState) {
  if (!saveState.bestiary || typeof saveState.bestiary !== 'object') {
    saveState.bestiary = { scrolls: {}, unlocked: {} };
  }
  if (!saveState.bestiary.scrolls || typeof saveState.bestiary.scrolls !== 'object') {
    saveState.bestiary.scrolls = {};
  }
  if (!saveState.bestiary.unlocked || typeof saveState.bestiary.unlocked !== 'object') {
    saveState.bestiary.unlocked = {};
  }
  return saveState.bestiary;
}

function getBestiaryViewList(saveState) {
  const bState = ensureBestiarySave(saveState);
  const loreList = (DataRegistry.getScenes() && DataRegistry.getScenes().bestiaryLore) || [];
  return loreList.map((entry) => {
    const unlocked = Boolean(bState.unlocked[entry.id]);
    const scrollQty = Number(bState.scrolls[entry.id]) || 0;
    return Object.assign({}, entry, {
      unlocked,
      scrollQty,
      canPuzzle: !unlocked && scrollQty >= 1,
      canInstantUnlock: !unlocked && scrollQty >= 3,
      artMeta: AssetManifest.getPortraitRenderMeta(entry.id),
      bonusLabel: '破绽看破：对该异兽要害红圈判定半径+10%，对其伤害+8%'
    });
  });
}

function rollBestiaryScrollOnCrit(saveState, targetId, isBossOrElite, rngFn) {
  const bState = ensureBestiarySave(saveState);
  if (!targetId || bState.unlocked[targetId]) {
    return false;
  }
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const chance = isBossOrElite ? 0.72 : 0.45;
  if (rand() < chance) {
    bState.scrolls[targetId] = (Number(bState.scrolls[targetId]) || 0) + 1;
    return true;
  }
  return false;
}

function createNineGridPuzzle(targetId) {
  const loreList = (DataRegistry.getScenes() && DataRegistry.getScenes().bestiaryLore) || [];
  const cfg = loreList.find((e) => e.id === targetId) || { id: targetId, name: '山海异兽' };
  const tiles = NINE_GRID_KANJI.map((kanji, idx) => ({
    correctIdx: idx,
    label: `${kanji}·卷印`
  }));

  // 固定两步邻位打乱，确保 100% 可在 2~4 次点选内爽快还原
  const swapA = tiles[1];
  tiles[1] = tiles[4];
  tiles[4] = swapA;

  const swapB = tiles[5];
  tiles[5] = tiles[8];
  tiles[8] = swapB;

  return {
    active: true,
    targetId,
    targetName: cfg.name,
    selectedIdx: -1,
    moves: 0,
    solved: false,
    tiles
  };
}

function tapNineGridTile(puzzle, idx) {
  if (!puzzle || puzzle.solved) return puzzle;
  const pos = Number(idx);
  if (Number.isNaN(pos) || pos < 0 || pos >= 9) return puzzle;

  if (puzzle.selectedIdx === -1) {
    puzzle.selectedIdx = pos;
    return puzzle;
  }
  if (puzzle.selectedIdx === pos) {
    puzzle.selectedIdx = -1;
    return puzzle;
  }

  const prev = puzzle.selectedIdx;
  const tmp = puzzle.tiles[prev];
  puzzle.tiles[prev] = puzzle.tiles[pos];
  puzzle.tiles[pos] = tmp;
  puzzle.selectedIdx = -1;
  puzzle.moves += 1;

  let allMatch = true;
  for (let i = 0; i < 9; i += 1) {
    if (puzzle.tiles[i].correctIdx !== i) {
      allMatch = false;
      break;
    }
  }
  puzzle.solved = allMatch;
  return puzzle;
}

function unlockBestiaryEntry(saveState, targetId, mode) {
  const bState = ensureBestiarySave(saveState);
  if (bState.unlocked[targetId]) {
    return { ok: false, message: '该异兽图鉴已点亮看破' };
  }
  const loreList = (DataRegistry.getScenes() && DataRegistry.getScenes().bestiaryLore) || [];
  const cfg = loreList.find((e) => e.id === targetId);
  const name = cfg ? cfg.name : '山海异兽';
  const curScrolls = Number(bState.scrolls[targetId]) || 0;

  if (mode === 'puzzle_solved') {
    if (curScrolls < 1) {
      return { ok: false, message: '尚缺该物种兽谱残卷，猎场射中其要害可拓得残卷' };
    }
    bState.scrolls[targetId] = curScrolls - 1;
    bState.unlocked[targetId] = true;
    SaveContract.persistSave(saveState);
    return {
      ok: true,
      message: `残卷归位点亮【${name}】兽谱！永久激活破绽看破（要害半径+10% · 伤害+8%）！`
    };
  }

  // 一键跳过拼合：集齐 3 卷免费直点，或持有 1 卷 + 20 猎金请书生装裱点亮
  if (curScrolls >= 3) {
    bState.scrolls[targetId] = curScrolls - 3;
    bState.unlocked[targetId] = true;
    SaveContract.persistSave(saveState);
    return {
      ok: true,
      message: `集齐三卷直接点亮【${name}】兽谱！永久要害半径+10%、对其伤害+8%！`
    };
  }

  if (curScrolls >= 1 && (saveState.gold || 0) >= 20) {
    bState.scrolls[targetId] = curScrolls - 1;
    saveState.gold -= 20;
    bState.unlocked[targetId] = true;
    SaveContract.persistSave(saveState);
    return {
      ok: true,
      message: `装裱残卷点亮【${name}】兽谱！永久要害半径+10%、对其伤害+8%！`
    };
  }

  return {
    ok: false,
    message: '需持有3卷残卷，或1卷残卷加20猎金方可一键装裱点亮'
  };
}

module.exports = {
  FORGE_AFFIX_PROFILES,
  createForgeGame,
  stepForgeGame,
  strikeForgeHammer,
  skipForgeGame,
  temperBagEquipment,
  DISSECTABLE_MEATS,
  getDissectableList,
  createDissectGame,
  stepDissectGame,
  tapDissectNode,
  applyDissectOutcome,
  describeTeaFoamStage,
  createTeaBrewGame,
  stepTeaBrewGame,
  toggleTeaFireMode,
  finalizeTeaBrew,
  ensureBestiarySave,
  getBestiaryViewList,
  rollBestiaryScrollOnCrit,
  createNineGridPuzzle,
  tapNineGridTile,
  unlockBestiaryEntry
};
