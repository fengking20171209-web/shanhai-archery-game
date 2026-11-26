const DataRegistry = require('./DataRegistry');
const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');
const AdManager = require('./AdManager');
const CharacterProgression = require('./CharacterProgression');
const QuestEngine = require('./QuestEngine');

/**
 * 《山海猎魂录》v2.0 四大休闲副业 + 百步穿杨射柳戏 + 今日山海三签 核心闭环引擎
 * 所有倒计时均采用真实时间戳差值驱动，并在切后台/回前台安全挂起与恢复
 */

function getProfCfg() {
  return DataRegistry.getProfessions() || {};
}

function getTodayDateKey(nowMs) {
  const ms = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const bj = new Date(ms + 8 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${bj.getUTCFullYear()}-${pad(bj.getUTCMonth() + 1)}-${pad(bj.getUTCDate())}`;
}

function hashSeedFromString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function createLocalRng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createDefaultProfessionsState(nowMs) {
  const dateKey = getTodayDateKey(nowMs);
  return {
    fishing: {
      dateKey,
      totalCatches: 0,
      rareCatches: 0,
      pearlsFound: 0,
      goldenHookDailyUsed: 0
    },
    mining: {
      dateKey,
      dailyStamina: 3,
      maxDailyStamina: 3,
      pickaxeAdUsed: 0,
      purpleBoostActive: false,
      totalOres: 0
    },
    cooking: {
      dateKey,
      firstTastedDishes: {},
      totalDishesCooked: 0,
      royalAidAdUsed: 0
    },
    alchemy: {
      dateKey,
      totalBrewed: 0,
      purpleFireAdUsed: 0,
      activeCoating: {
        id: '',
        name: '',
        element: '',
        charges: 0
      }
    },
    willow: {
      dateKey,
      playedToday: false,
      clearedToday: false,
      bestScore: 0,
      extraArrowsUsed: false
    },
    dailyLots: {
      dateKey,
      lot_leisure: 0,
      lot_craft: 0,
      lot_weakspot: 0,
      claimed: false
    }
  };
}

function ensureProfessionsState(saveState, explicitNowMs) {
  const nowMs = typeof explicitNowMs === 'number' && Number.isFinite(explicitNowMs) ? explicitNowMs : Date.now();
  const dateKey = getTodayDateKey(nowMs);
  const def = createDefaultProfessionsState(nowMs);
  if (!saveState || typeof saveState !== 'object') return def;

  if (!saveState.professions || typeof saveState.professions !== 'object') {
    saveState.professions = def;
    return saveState.professions;
  }

  const pr = saveState.professions;
  pr.fishing = Object.assign(def.fishing, pr.fishing || {});
  if (pr.fishing.dateKey !== dateKey) {
    pr.fishing.dateKey = dateKey;
    pr.fishing.goldenHookDailyUsed = 0;
  }

  pr.mining = Object.assign(def.mining, pr.mining || {});
  if (pr.mining.dateKey !== dateKey) {
    pr.mining.dateKey = dateKey;
    pr.mining.dailyStamina = pr.mining.maxDailyStamina || 3;
    pr.mining.pickaxeAdUsed = 0;
    pr.mining.purpleBoostActive = false;
  }

  pr.cooking = Object.assign(def.cooking, pr.cooking || {});
  if (!pr.cooking.firstTastedDishes || typeof pr.cooking.firstTastedDishes !== 'object') {
    pr.cooking.firstTastedDishes = {};
  }
  if (pr.cooking.dateKey !== dateKey) {
    pr.cooking.dateKey = dateKey;
    pr.cooking.royalAidAdUsed = 0;
  }

  pr.alchemy = Object.assign(def.alchemy, pr.alchemy || {});
  if (!pr.alchemy.activeCoating || typeof pr.alchemy.activeCoating !== 'object') {
    pr.alchemy.activeCoating = { id: '', name: '', element: '', charges: 0 };
  }
  if (pr.alchemy.dateKey !== dateKey) {
    pr.alchemy.dateKey = dateKey;
    pr.alchemy.purpleFireAdUsed = 0;
  }

  pr.willow = Object.assign(def.willow, pr.willow || {});
  if (pr.willow.dateKey !== dateKey) {
    pr.willow.dateKey = dateKey;
    pr.willow.playedToday = false;
    pr.willow.clearedToday = false;
    pr.willow.extraArrowsUsed = false;
  }

  pr.dailyLots = Object.assign(def.dailyLots, pr.dailyLots || {});
  if (pr.dailyLots.dateKey !== dateKey) {
    pr.dailyLots.dateKey = dateKey;
    pr.dailyLots.lot_leisure = 0;
    pr.dailyLots.lot_craft = 0;
    pr.dailyLots.lot_weakspot = 0;
    pr.dailyLots.claimed = false;
  }

  return pr;
}

// ==================== 切后台/回前台时间戳安全挂起 ====================
function pauseSessionForHide(session, nowMs) {
  if (!session || !session.active || session.pausedAtMs) return;
  session.pausedAtMs = typeof nowMs === 'number' ? nowMs : Date.now();
}

function resumeSessionFromShow(session, nowMs) {
  if (!session || !session.active || !session.pausedAtMs) return;
  const cur = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const pausedAt = Number(session.pausedAtMs) || cur;
  session.pausedAtMs = 0;
  if (cur >= pausedAt) {
    const pausedDelta = cur - pausedAt;
    if (typeof session.lastTickMs === 'number') {
      session.lastTickMs += pausedDelta;
    }
    if (typeof session.startedAtMs === 'number') {
      session.startedAtMs += pausedDelta;
    }
  } else {
    // 系统时间异常回拨保护：校准游标至当前时间戳，杜绝负时间步长或计时器永久卡死
    session.lastTickMs = cur;
    if (typeof session.startedAtMs === 'number' && session.startedAtMs > cur) {
      session.startedAtMs = cur;
    }
  }
}

function computeElapsedStepSec(session, nowMs) {
  if (!session || !session.active || session.pausedAtMs) return 0;
  const cur = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const prev = typeof session.lastTickMs === 'number' ? session.lastTickMs : cur;
  session.lastTickMs = cur;
  if (cur < prev) return 0;
  return Math.max(0, Math.min(0.5, (cur - prev) / 1000));
}

function appendToMatrixStorage(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const raw = PlatformAdapter.getStorage(ReleaseConfig.MATRIX_SAVE_KEY, []);
  const matrixList = Array.isArray(raw) ? raw.slice() : [];
  const nowIso = PlatformAdapter.getBeijingIsoNow();

  for (let i = 0; i < entries.length; i += 1) {
    const it = entries[i];
    if (!it || !it.itemId || (Number(it.qty) || 0) <= 0) continue;
    let row = matrixList.find((r) => r.itemId === it.itemId && r.sourceGame === 'shanhai_archery');
    if (!row) {
      row = {
        itemId: it.itemId,
        name: it.name || it.itemId,
        qty: 0,
        rarity: it.rarity || 'magic',
        sourceGame: 'shanhai_archery',
        updatedAt: nowIso
      };
      matrixList.push(row);
    }
    row.qty += Math.floor(Number(it.qty) || 0);
    row.updatedAt = nowIso;
  }
  PlatformAdapter.setStorage(ReleaseConfig.MATRIX_SAVE_KEY, matrixList);
  return matrixList;
}

function recordDailyLotProgress(saveState, lotId, delta, nowMs) {
  const pr = ensureProfessionsState(saveState, nowMs);
  const d = Math.max(1, Math.floor(Number(delta) || 1));
  if (lotId === 'lot_leisure' || lotId === 'lot_craft' || lotId === 'lot_weakspot') {
    pr.dailyLots[lotId] = (Number(pr.dailyLots[lotId]) || 0) + d;
  }
  return pr.dailyLots;
}

function getDailyThreeLotsView(saveState, nowMs) {
  const pr = ensureProfessionsState(saveState, nowMs);
  const cfg = getProfCfg().dailyThreeLots || { title: '今日山海三签', chestName: '守山日俸匣', goals: [], rewards: {} };
  const goals = (cfg.goals || []).map((g) => {
    const cur = Math.min(g.target, Math.floor(Number(pr.dailyLots[g.id]) || 0));
    return {
      id: g.id,
      label: g.label,
      current: cur,
      target: g.target,
      done: cur >= g.target
    };
  });
  const doneCount = goals.filter((g) => g.done).length;
  const allDone = goals.length > 0 && doneCount === goals.length;
  return {
    title: cfg.title || '今日山海三签',
    chestName: cfg.chestName || '守山日俸匣',
    dateKey: pr.dailyLots.dateKey,
    goals,
    doneCount,
    totalCount: goals.length,
    allDone,
    claimed: Boolean(pr.dailyLots.claimed),
    canClaim: allDone && !pr.dailyLots.claimed
  };
}

function claimDailyThreeLotsReward(saveState, nowMs) {
  const view = getDailyThreeLotsView(saveState, nowMs);
  if (view.claimed) {
    return { ok: false, message: '今日守山日俸匣已领取，明日刷新' };
  }
  if (!view.allDone) {
    return { ok: false, message: `尚需达成全部三签（已完成 ${view.doneCount}/${view.totalCount}）` };
  }
  const pr = ensureProfessionsState(saveState, nowMs);
  const cfg = getProfCfg().dailyThreeLots || {};
  const rw = cfg.rewards || { gold: 80, materials: {} };
  saveState.gold = (Number(saveState.gold) || 0) + (Number(rw.gold) || 80);
  if (!saveState.materials || typeof saveState.materials !== 'object') saveState.materials = {};
  const mats = rw.materials || {};
  const mKeys = Object.keys(mats);
  for (let i = 0; i < mKeys.length; i += 1) {
    const k = mKeys[i];
    saveState.materials[k] = (Number(saveState.materials[k]) || 0) + Number(mats[k]);
  }
  pr.dailyLots.claimed = true;
  return {
    ok: true,
    goldGain: Number(rw.gold) || 80,
    materials: Object.assign({}, mats),
    message: `已开启【${view.chestName}】：猎金加${rw.gold || 80}、破甲灵箭、寒铁与晨露尽入行囊！`
  };
}

// ==================== 壹 · 古渡垂钓（江畔渔翁） ====================
function createFishingSession(saveState, options) {
  const opts = options || {};
  const nowMs = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
  const cfg = getProfCfg().fishing || {};
  if (!opts.bypassUnlock && !isProfessionUnlocked(saveState, 'fishing')) {
    return {
      ok: false,
      active: false,
      locked: true,
      requiredQuestId: cfg.unlockQuestId || 'act2_q1',
      message: '完成第二幕主线【冰江灵韵】后解锁古渡垂钓'
    };
  }
  return {
    ok: true,
    type: 'fishing',
    active: true,
    phase: 'reeling', // waiting -> reeling -> caught / escaped
    startedAtMs: nowMs,
    lastTickMs: nowMs,
    pausedAtMs: 0,
    timeLeftSec: Number(cfg.durationSec) || 35,
    holdTargetSec: Number(cfg.holdTargetSec) || 2.5,
    holdProgressSec: 0,
    holding: false,
    bobberPos: 50, // 0..100
    bobberVel: 0,
    zoneCenter: 50,
    zoneHalfWidth: 18,
    zoneDir: 1,
    zoneSpeed: 20,
    goldenHookActive: Boolean(opts.goldenHookActive),
    caughtFish: null,
    caughtPearl: null,
    summaryText: ''
  };
}

function stepFishingSession(session, nowMs, explicitDtSec) {
  if (!session || !session.active || session.phase !== 'reeling') return session;
  const dt = typeof explicitDtSec === 'number'
    ? Math.max(0.001, Math.min(0.5, explicitDtSec))
    : computeElapsedStepSec(session, nowMs);
  if (dt <= 0) return session;

  session.timeLeftSec = Math.max(0, session.timeLeftSec - dt);

  // 绿区鱼群平稳游弋
  session.zoneCenter += session.zoneDir * session.zoneSpeed * dt;
  if (session.zoneCenter > 78) {
    session.zoneCenter = 78;
    session.zoneDir = -1;
  } else if (session.zoneCenter < 22) {
    session.zoneCenter = 22;
    session.zoneDir = 1;
  }

  // 按住拉线上升，松开泄力下沉
  const accel = session.holding ? 85 : -75;
  session.bobberVel = Math.max(-46, Math.min(46, session.bobberVel + accel * dt));
  session.bobberPos = Math.max(4, Math.min(96, session.bobberPos + session.bobberVel * dt));
  if (session.bobberPos <= 4 || session.bobberPos >= 96) {
    session.bobberVel = 0;
  }

  const inGreenZone = Math.abs(session.bobberPos - session.zoneCenter) <= session.zoneHalfWidth;
  if (inGreenZone) {
    session.holdProgressSec = Math.min(session.holdTargetSec, session.holdProgressSec + dt);
  } else {
    session.holdProgressSec = Math.max(0, session.holdProgressSec - dt * 0.25);
  }

  if (session.holdProgressSec >= session.holdTargetSec) {
    session.phase = 'caught';
    session.active = false;
  } else if (session.timeLeftSec <= 0) {
    session.phase = 'escaped';
    session.active = false;
  }
  return session;
}

function resolveFishingCatch(saveState, session, rngFn, nowMs) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const cfg = getProfCfg().fishing || {};
  const pr = ensureProfessionsState(saveState, nowMs);
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }

  if (session && session.phase !== 'caught' && !session.goldenHookActive) {
    return { ok: false, escaped: true, message: '鱼线泄力跑鱼，可再投竿或借龙涎金钩必中大鱼' };
  }

  const fishPool = cfg.fishPool || [];
  let pickedFish = fishPool[0] || { id: 'fish_yellow_carp', name: '金鳞黄河鲤', rarity: 'rare' };
  if (session && session.goldenHookActive) {
    const rares = fishPool.filter((f) => f.rarity === 'rare');
    pickedFish = rares.length > 0 ? rares[Math.floor(rand() * rares.length)] : pickedFish;
  } else if (fishPool.length > 0) {
    const totalW = fishPool.reduce((s, f) => s + (Number(f.weight) || 10), 0);
    let r = rand() * totalW;
    for (let i = 0; i < fishPool.length; i += 1) {
      r -= (Number(fishPool[i].weight) || 10);
      if (r <= 0) {
        pickedFish = fishPool[i];
        break;
      }
    }
  }

  saveState.materials[pickedFish.id] = (Number(saveState.materials[pickedFish.id]) || 0) + 1;
  pr.fishing.totalCatches += 1;
  if (pickedFish.rarity === 'rare') pr.fishing.rareCatches += 1;

  // 伴生灵珠直接进入护身符专袋常驻生效（龙涎金钩必出，常规 45% 出珠）
  const pearlPool = cfg.pearlPool || [];
  let pearlAwarded = null;
  const shouldDropPearl = Boolean((session && session.goldenHookActive) || rand() < 0.45);
  if (shouldDropPearl && pearlPool.length > 0) {
    const tpl = pearlPool[Math.floor(rand() * pearlPool.length)];
    pearlAwarded = Object.assign({}, tpl, {
      charmId: `pearl_${tpl.pearlId}_${Date.now().toString(36)}_${Math.floor(rand() * 9999)}`
    });
    if (!saveState.charms || typeof saveState.charms !== 'object') {
      saveState.charms = { smallEquipped: [], largeEquipped: [], stash: [] };
    }
    if (saveState.charms.smallEquipped.length < 8) {
      saveState.charms.smallEquipped.push(pearlAwarded);
    } else {
      saveState.charms.stash.unshift(pearlAwarded);
    }
    pr.fishing.pearlsFound += 1;
  }

  // 鱼获与麝香肝饵按矩阵标准写入 guofeng_matrix_save_v1
  const matrixEntries = [
    { itemId: pickedFish.id, name: pickedFish.name, qty: 1, rarity: pickedFish.rarity || 'rare' },
    { itemId: 'bait_musk_liver', name: '山海麝香肝饵', qty: 1, rarity: 'magic' }
  ];
  const matrixList = appendToMatrixStorage(matrixEntries);
  recordDailyLotProgress(saveState, 'lot_leisure', 1, nowMs);

  if (session) {
    session.caughtFish = pickedFish;
    session.caughtPearl = pearlAwarded;
    session.summaryText = pearlAwarded
      ? `起竿大吉！钓获【${pickedFish.name}】并得伴生灵珠【${pearlAwarded.name}】入护身符专袋！`
      : `起竿大吉！钓获【${pickedFish.name}】，同步封入古渡共享鱼篓！`;
  }

  return {
    ok: true,
    fish: pickedFish,
    pearl: pearlAwarded,
    matrixList,
    message: session ? session.summaryText : `钓获【${pickedFish.name}】`
  };
}

function claimFishingGoldenHook(saveState, session, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  const cfg = getProfCfg().fishing || {};
  const opts = Object.assign({ saveState, reasonLabel: cfg.iaaRewardName || '龙涎金钩' }, options || {});
  return AdManager.showRewardedPlacement(cfg.iaaPlacementId || 'prof_fishing_golden_hook', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, message: (res && res.message) || '未完成观影' });
      return;
    }
    const targetSession = session || createFishingSession(saveState, { goldenHookActive: true });
    targetSession.goldenHookActive = true;
    targetSession.phase = 'caught';
    targetSession.active = false;
    const out = resolveFishingCatch(saveState, targetSession, opts.rngFn, opts.nowMs);
    cb(out);
  });
}

// ==================== 贰 · 灵脉挖矿、阶梯锻弓与不周陨铁重铸（铁手老胡） ====================
function createMiningSession(saveState, options) {
  const opts = options || {};
  const nowMs = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
  const pr = ensureProfessionsState(saveState, nowMs);
  const cfg = getProfCfg().mining || {};
  if (!opts.bypassUnlock && !isProfessionUnlocked(saveState, 'mining')) {
    return {
      ok: false,
      active: false,
      locked: true,
      requiredQuestId: cfg.unlockQuestId || 'act1_q1',
      message: '完成第一幕主线【断弦残铁】后解锁后山灵脉挖矿'
    };
  }
  if (!opts.bypassStamina && pr.mining.dailyStamina <= 0) {
    return {
      ok: false,
      active: false,
      message: '今日矿镐精力已尽，可借开山神镐增开一局且紫矿翻倍'
    };
  }
  if (!opts.bypassStamina) {
    pr.mining.dailyStamina = Math.max(0, pr.mining.dailyStamina - 1);
  }
  const purpleBoost = Boolean(pr.mining.purpleBoostActive || opts.purpleBoost);
  pr.mining.purpleBoostActive = false;

  const cells = [];
  for (let i = 0; i < 9; i += 1) {
    cells.push({
      idx: i,
      kind: 'empty', // empty | ore | mole
      oreId: '',
      oreName: '',
      color: '',
      ringRatio: 1.0,
      ttlSec: 0
    });
  }

  const session = {
    ok: true,
    type: 'mining',
    active: true,
    startedAtMs: nowMs,
    lastTickMs: nowMs,
    pausedAtMs: 0,
    timeLeftSec: Number(cfg.durationSec) || 40,
    purpleBoost,
    spawnTimerSec: 0.2,
    cells,
    harvested: {
      ore_cold_iron: 0,
      ore_crimson_copper: 0,
      ore_buzhou_meteor: 0
    },
    critHits: 0,
    moleHits: 0,
    finished: false
  };
  spawnMiningNode(session, opts.rngFn);
  spawnMiningNode(session, opts.rngFn);
  return session;
}

function spawnMiningNode(session, rngFn) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const empties = session.cells.filter((c) => c.kind === 'empty');
  if (empties.length === 0) return;
  const cell = empties[Math.floor(rand() * empties.length)];
  const cfg = getProfCfg().mining || {};

  if (rand() < 0.22) {
    cell.kind = 'mole';
    cell.oreId = 'rock_mole';
    cell.oreName = '震山石鼠';
    cell.color = '#ff6b6b';
    cell.ringRatio = 1.0;
    cell.ttlSec = 2.0;
    return;
  }

  const ores = cfg.ores || [];
  const weights = ores.map((o) => {
    const baseW = Number(o.weight) || 10;
    return (session.purpleBoost && o.id === 'ore_buzhou_meteor') ? baseW * 2 : baseW;
  });
  const totalW = weights.reduce((a, b) => a + b, 0);
  let r = rand() * totalW;
  let chosen = ores[0] || { id: 'ore_cold_iron', name: '寒铁矿', color: '#8be9fd' };
  for (let i = 0; i < ores.length; i += 1) {
    r -= weights[i];
    if (r <= 0) {
      chosen = ores[i];
      break;
    }
  }
  cell.kind = 'ore';
  cell.oreId = chosen.id;
  cell.oreName = chosen.name;
  cell.color = chosen.color || '#8be9fd';
  cell.ringRatio = 1.0;
  cell.ttlSec = 2.6;
}

function stepMiningSession(session, nowMs, explicitDtSec, rngFn) {
  if (!session || !session.active || session.finished) return session;
  const dt = typeof explicitDtSec === 'number'
    ? Math.max(0.001, Math.min(0.5, explicitDtSec))
    : computeElapsedStepSec(session, nowMs);
  if (dt <= 0) return session;

  session.timeLeftSec = Math.max(0, session.timeLeftSec - dt);
  for (let i = 0; i < session.cells.length; i += 1) {
    const c = session.cells[i];
    if (c.kind === 'empty') continue;
    c.ttlSec -= dt;
    c.ringRatio = Math.max(0, c.ttlSec / (c.kind === 'mole' ? 2.0 : 2.6));
    if (c.ttlSec <= 0) {
      c.kind = 'empty';
      c.oreId = '';
      c.oreName = '';
      c.ringRatio = 0;
    }
  }
  session.spawnTimerSec -= dt;
  if (session.spawnTimerSec <= 0) {
    spawnMiningNode(session, rngFn);
    session.spawnTimerSec = 0.85;
  }
  if (session.timeLeftSec <= 0) {
    session.active = false;
    session.finished = true;
  }
  return session;
}

function tapMiningCell(session, cellIdx) {
  if (!session || !session.active || session.finished) {
    return { ok: false, kind: 'inactive', message: '矿脉已收工' };
  }
  const c = session.cells[Number(cellIdx)];
  if (!c || c.kind === 'empty') {
    return { ok: false, kind: 'empty', message: '此裂隙暂无矿脉闪烁' };
  }
  if (c.kind === 'mole') {
    c.kind = 'empty';
    c.oreId = '';
    c.oreName = '';
    session.moleHits += 1;
    session.timeLeftSec = Math.max(0, session.timeLeftSec - 3);
    if (session.timeLeftSec <= 0) {
      session.active = false;
      session.finished = true;
    }
    return { ok: true, kind: 'mole', penaltySec: 3, message: '误触震山石鼠！余时扣除三秒' };
  }

  const isCrit = c.ringRatio <= 0.42;
  const qty = isCrit ? 2 : 1;
  const oreId = c.oreId;
  const oreName = c.oreName;
  session.harvested[oreId] = (Number(session.harvested[oreId]) || 0) + qty;
  if (isCrit) session.critHits += 1;
  c.kind = 'empty';
  c.oreId = '';
  c.oreName = '';
  return {
    ok: true,
    kind: 'ore',
    oreId,
    oreName,
    qty,
    isCrit,
    message: isCrit ? `光圈暴击！采得【${oreName}】双份！` : `采得【${oreName}】一份`
  };
}

function finishMiningSession(saveState, session, nowMs) {
  if (!session) return { ok: false, message: '无挖矿记录' };
  const pr = ensureProfessionsState(saveState, nowMs);
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  session.active = false;
  session.finished = true;
  let total = 0;
  const keys = Object.keys(session.harvested || {});
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    const q = Math.floor(Number(session.harvested[k]) || 0);
    if (q > 0) {
      saveState.materials[k] = (Number(saveState.materials[k]) || 0) + q;
      total += q;
    }
  }
  pr.mining.totalOres += total;
  return {
    ok: true,
    totalOres: total,
    harvested: Object.assign({}, session.harvested),
    message: total > 0
      ? `灵脉收镐！共采得矿石 ${total} 份（暴击 ${session.critHits} 次）`
      : '本轮灵脉未获矿石，可整顿后再凿'
  };
}

function claimMiningGodPickaxe(saveState, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  const cfg = getProfCfg().mining || {};
  const pr = ensureProfessionsState(saveState, options && options.nowMs);
  const maxDaily = Number(cfg.iaaDailyLimit) || 2;
  if (pr.mining.pickaxeAdUsed >= maxDaily) {
    cb({ ok: false, message: `今日开山神镐次数已用尽（${maxDaily}/${maxDaily}）` });
    return false;
  }
  const opts = Object.assign({ saveState, reasonLabel: cfg.iaaRewardName || '开山神镐' }, options || {});
  return AdManager.showRewardedPlacement(cfg.iaaPlacementId || 'prof_mining_mountain_pick', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, message: (res && res.message) || '未完成观影' });
      return;
    }
    pr.mining.pickaxeAdUsed += 1;
    pr.mining.dailyStamina += 1;
    pr.mining.purpleBoostActive = true;
    cb({
      ok: true,
      dailyStamina: pr.mining.dailyStamina,
      pickaxeAdUsed: pr.mining.pickaxeAdUsed,
      message: '开山神镐到手！矿镐精力加一且下局不周陨铁掉率翻倍！'
    });
  });
}

function forgeSteppedBow(saveState, recipeId, nowMs) {
  const cfg = getProfCfg().mining || {};
  const recipe = (cfg.steppedBows || []).find((r) => r.recipeId === recipeId);
  if (!recipe) return { ok: false, message: '未找到该阶梯宝弓图谱' };
  if (!saveState.materials) saveState.materials = {};

  if ((saveState.gold || 0) < recipe.costGold) {
    return { ok: false, message: `猎金不足，需 ${recipe.costGold} 猎金` };
  }
  const matKeys = Object.keys(recipe.costMaterials || {});
  for (let i = 0; i < matKeys.length; i += 1) {
    const k = matKeys[i];
    const need = recipe.costMaterials[k];
    if ((Number(saveState.materials[k]) || 0) < need) {
      return { ok: false, message: '所需灵脉矿石不足，请先下矿采集' };
    }
  }
  saveState.gold -= recipe.costGold;
  for (let i = 0; i < matKeys.length; i += 1) {
    const k = matKeys[i];
    saveState.materials[k] -= recipe.costMaterials[k];
    if (saveState.materials[k] <= 0) delete saveState.materials[k];
  }

  const item = Object.assign({}, recipe.item, {
    instanceId: `step_${recipeId}_${Date.now().toString(36)}`,
    stats: Object.assign({}, recipe.item.stats),
    requirements: Object.assign({}, recipe.item.requirements || {}),
    affixes: []
  });
  if (!Array.isArray(saveState.bagEquipment)) saveState.bagEquipment = [];
  saveState.bagEquipment.unshift(item);
  recordDailyLotProgress(saveState, 'lot_craft', 1, nowMs);
  return {
    ok: true,
    item,
    message: `炉火百炼告成！锻得${recipe.tierLevel}重阶梯宝弓【${item.name}】！`
  };
}

function craftMeteorPierceArrows(saveState, batchCount, nowMs) {
  const cfg = (getProfCfg().mining || {}).meteorArrowRecipe;
  if (!cfg) return { ok: false, message: '暂无陨铁箭簇配方' };
  const batches = Math.max(1, Math.floor(Number(batchCount) || 1));
  if (!saveState.materials) saveState.materials = {};
  const totalGold = (cfg.costGold || 25) * batches;
  if ((saveState.gold || 0) < totalGold) {
    return { ok: false, message: `猎金不足，需 ${totalGold} 猎金` };
  }
  const matKeys = Object.keys(cfg.costMaterials || {});
  for (let i = 0; i < matKeys.length; i += 1) {
    const k = matKeys[i];
    const need = cfg.costMaterials[k] * batches;
    if ((Number(saveState.materials[k]) || 0) < need) {
      return { ok: false, message: '寒铁矿或赤铜髓不足' };
    }
  }
  saveState.gold -= totalGold;
  for (let i = 0; i < matKeys.length; i += 1) {
    const k = matKeys[i];
    saveState.materials[k] -= cfg.costMaterials[k] * batches;
    if (saveState.materials[k] <= 0) delete saveState.materials[k];
  }
  const totalQty = (cfg.outputQty || 12) * batches;
  saveState.materials[cfg.outputItemId] = (Number(saveState.materials[cfg.outputItemId]) || 0) + totalQty;
  recordDailyLotProgress(saveState, 'lot_craft', 1, nowMs);
  return {
    ok: true,
    addedQty: totalQty,
    message: `搓制【${cfg.name}】${totalQty}支，可击穿凶兽与荒神境石肤！`
  };
}

function reforgeEquipmentAffixes(saveState, instanceId, rngFn, nowMs) {
  const rand = typeof rngFn === 'function' ? rngFn : Math.random;
  const cost = ((getProfCfg().mining || {}).reforgeCost) || { oreId: 'ore_buzhou_meteor', oreQty: 1, gold: 35 };
  const item = (saveState.bagEquipment || []).find((it) => it.instanceId === instanceId);
  if (!item) return { ok: false, message: '未在行囊中找到待重铸器械' };
  if (item.rarity !== 'rare' && item.rarity !== 'unique' && item.rarity !== 'legendary') {
    return { ok: false, message: '仅珍品与古宝支持消耗不周陨铁重铸词条' };
  }
  if (!saveState.materials || (Number(saveState.materials[cost.oreId]) || 0) < cost.oreQty) {
    return { ok: false, message: '不周陨铁不足，需先挖矿或碎印熔炉获取' };
  }
  if ((saveState.gold || 0) < cost.gold) {
    return { ok: false, message: `猎金不足，重铸需 ${cost.gold} 猎金` };
  }

  saveState.materials[cost.oreId] -= cost.oreQty;
  if (saveState.materials[cost.oreId] <= 0) delete saveState.materials[cost.oreId];
  saveState.gold -= cost.gold;

  const seed = DataRegistry.getEquipmentSeed() || {};
  const pool = (seed.affixPool || []).concat(seed.rareAffixPool || []);
  const pickCount = item.rarity === 'rare' ? 3 : 2;
  const avail = pool.slice();
  const newAffixes = [];
  const baseAtk = Math.max(12, Number(item.stats && item.stats.atk) || 18);
  let nextStats = { atk: baseAtk };

  // 若古宝有固有词条，锁定并从其不可变底板 baseStats 派生，严防反复重铸无限叠加词条属性
  if (item.rarity === 'unique' || item.rarity === 'legendary') {
    if (!item.baseStats || typeof item.baseStats !== 'object') {
      item.baseStats = Object.assign({}, item.stats || {});
    }
    nextStats = Object.assign({}, item.baseStats);
  }

  for (let i = 0; i < pickCount && avail.length > 0; i += 1) {
    const idx = Math.floor(rand() * avail.length);
    const af = avail.splice(idx, 1)[0];
    const lo = af.min + (af.max - af.min) * 0.35;
    const rawVal = lo + rand() * (af.max - lo);
    const val = af.isFloat ? Math.round(rawVal * 100) / 100 : Math.max(af.min, Math.round(rawVal));
    nextStats[af.key] = af.isFloat
      ? Math.round(((Number(nextStats[af.key]) || 0) + val) * 100) / 100
      : Math.round((Number(nextStats[af.key]) || 0) + val);
    newAffixes.push({
      key: af.key,
      label: af.label,
      value: val,
      text: af.isFloat ? `${af.label}+${Math.round(val * 100)}%` : `${af.label}+${val}`
    });
  }

  item.stats = nextStats;
  item.affixes = newAffixes;
  item.reforgeCount = (Number(item.reforgeCount) || 0) + 1;
  recordDailyLotProgress(saveState, 'lot_craft', 1, nowMs);

  return {
    ok: true,
    item,
    newAffixes,
    message: `不周陨铁重铸成功！【${item.name}】焕新 ${newAffixes.length} 条高阶词条！`
  };
}

// ==================== 叁 · 御膳烹饪与首尝名菜永久加血（郑庖丁） ====================
function getCookingRecipes() {
  return ((getProfCfg().cooking || {}).dishes) || [];
}

function createCookingSession(saveState, dishId, options) {
  const opts = options || {};
  const nowMs = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
  const cfg = getProfCfg().cooking || {};
  if (!opts.bypassUnlock && !isProfessionUnlocked(saveState, 'cooking')) {
    return {
      ok: false,
      active: false,
      locked: true,
      requiredQuestId: cfg.unlockQuestId || 'act2_q2',
      message: '完成第二幕主线【庖丁寻珍】后解锁御膳烹饪'
    };
  }
  const dish = getCookingRecipes().find((d) => d.id === dishId);
  if (!dish) return { ok: false, active: false, message: '未找到该道御膳方子' };

  const mats = saveState.materials || {};
  const canUsePrimary = Object.keys(dish.costMaterials || {}).every((k) => (Number(mats[k]) || 0) >= dish.costMaterials[k]);
  const canUseAlt = dish.altCostMaterials && Object.keys(dish.altCostMaterials).every((k) => (Number(mats[k]) || 0) >= dish.altCostMaterials[k]);
  if (!opts.bypassMaterials && !canUsePrimary && !canUseAlt) {
    return { ok: false, active: false, message: `烹饪【${dish.name}】食材不足，请先狩猎或垂钓备料` };
  }

  return {
    ok: true,
    type: 'cooking',
    active: true,
    dishId: dish.id,
    dishName: dish.name,
    usedCostMap: canUsePrimary ? dish.costMaterials : (dish.altCostMaterials || dish.costMaterials),
    startedAtMs: nowMs,
    lastTickMs: nowMs,
    pausedAtMs: 0,
    timeLeftSec: Number(cfg.durationSec) || 30,
    heat: 52, // 0..100
    sweetMin: Number(cfg.sweetMin) || 42,
    sweetMax: Number(cfg.sweetMax) || 68,
    progress: 0, // 0..100
    sweetSec: 0,
    totalSec: 0,
    burnt: false,
    completed: false
  };
}

function fanCookingFire(session, boost) {
  if (!session || !session.active || session.completed) return session;
  const delta = Number(boost) || 14;
  session.heat = Math.max(5, Math.min(98, session.heat + delta));
  return session;
}

function stepCookingSession(session, nowMs, explicitDtSec) {
  if (!session || !session.active || session.completed) return session;
  const dt = typeof explicitDtSec === 'number'
    ? Math.max(0.001, Math.min(0.5, explicitDtSec))
    : computeElapsedStepSec(session, nowMs);
  if (dt <= 0) return session;

  session.timeLeftSec = Math.max(0, session.timeLeftSec - dt);
  session.totalSec += dt;
  // 炉火自然衰减，须按扇锤维持文武黄金温区
  session.heat = Math.max(5, session.heat - 14 * dt);

  if (session.heat >= session.sweetMin && session.heat <= session.sweetMax) {
    session.sweetSec += dt;
    session.progress = Math.min(100, session.progress + 28 * dt);
  } else if (session.heat >= 90) {
    session.burnt = true;
    session.progress = Math.min(100, session.progress + 10 * dt);
  } else {
    session.progress = Math.min(100, session.progress + 8 * dt);
  }

  if (session.progress >= 100 || session.timeLeftSec <= 0) {
    session.active = false;
    session.completed = true;
  }
  return session;
}

function finishCookingSession(saveState, session, options) {
  const opts = options || {};
  if (!session) return { ok: false, message: '当前无烹制灶台' };
  const pr = ensureProfessionsState(saveState, opts.nowMs);
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const cfg = getProfCfg().cooking || {};
  const dish = getCookingRecipes().find((d) => d.id === session.dishId);
  if (!dish) return { ok: false, message: '未找到该道御膳' };

  if (!saveState.materials) saveState.materials = {};
  if (!opts.skipConsume) {
    const costMap = session.usedCostMap || dish.costMaterials || {};
    const keys = Object.keys(costMap);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if ((Number(saveState.materials[k]) || 0) < costMap[k]) {
        return { ok: false, message: '食材已变动不足，无法出锅' };
      }
    }
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      saveState.materials[k] -= costMap[k];
      if (saveState.materials[k] <= 0) delete saveState.materials[k];
    }
  }

  const ratio = session.totalSec > 0 ? (session.sweetSec / session.totalSec) : 0;
  const isMaster = Boolean(opts.forceMaster || (!session.burnt && ratio >= 0.55));
  const yieldQty = opts.doubleYield ? 2 : 1;

  saveState.materials[dish.id] = (Number(saveState.materials[dish.id]) || 0) + yieldQty;
  pr.cooking.totalDishesCooked += yieldQty;

  // 严格幂等防刷：每道名菜首次做出极品品尝时永久 +10 气血上限（共4道上限+40）
  let firstTasteHpAdded = 0;
  if (isMaster && !pr.cooking.firstTastedDishes[dish.id]) {
    const tastedCount = Object.keys(pr.cooking.firstTastedDishes).length;
    const perBonus = Number(cfg.firstTasteHpBonus) || 10;
    const maxTotal = Number(cfg.maxFirstTasteHpTotal) || 40;
    if (tastedCount * perBonus < maxTotal) {
      pr.cooking.firstTastedDishes[dish.id] = true;
      prog.permanentHpBonus += perBonus;
      firstTasteHpAdded = perBonus;
      CharacterProgression.prepareProgressionSignature(saveState);
    }
  }

  recordDailyLotProgress(saveState, 'lot_craft', 1, opts.nowMs);
  session.active = false;
  session.completed = true;

  const gradeLabel = isMaster ? '极品' : '上品';
  const hpTip = firstTasteHpAdded > 0 ? `，首尝极品名菜永久气血上限加${firstTasteHpAdded}！` : '！';
  return {
    ok: true,
    dishId: dish.id,
    dishName: dish.name,
    grade: isMaster ? 'master' : 'fine',
    gradeLabel,
    yieldQty,
    firstTasteHpAdded,
    message: `颠勺收汁成菜【${gradeLabel}·${dish.name}】${yieldQty}份${hpTip}`
  };
}

function consumeCookedDish(saveState, dishId, applyNextRoundBuffFn) {
  const dish = getCookingRecipes().find((d) => d.id === dishId);
  if (!dish) return { ok: false, message: '未找到该御膳' };
  const have = Math.floor(Number(saveState.materials && saveState.materials[dishId]) || 0);
  if (have < 1) return { ok: false, message: `行囊暂无【${dish.name}】，请先开灶烹制` };

  saveState.materials[dishId] = have - 1;
  if (saveState.materials[dishId] <= 0) delete saveState.materials[dishId];

  const payload = {
    teaId: dish.id,
    teaName: dish.name,
    resistBonus: Number(dish.resistBonus) || 25,
    tempMaxHpBonus: Number(dish.tempMaxHpBonus) || 20,
    atkBonus: Number(dish.atkBonus) || 0,
    qiRegenBonus: Number(dish.qiRegenBonus) || 0,
    remainingRounds: Number(dish.durationRounds) || 3
  };
  if (typeof applyNextRoundBuffFn === 'function') {
    applyNextRoundBuffFn(saveState, payload);
  } else {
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
        extraArrows: 0,
        resistBonus: 0,
        tempMaxHpBonus: 0,
        remainingRounds: 0
      },
      payload
    );
  }

  return {
    ok: true,
    dish,
    buff: saveState.nextRoundBuff,
    message: `已用御膳【${dish.name}】：连护${payload.remainingRounds}局全抗性加${payload.resistBonus}%、气血加${payload.tempMaxHpBonus}！`
  };
}

function claimCookingRoyalAid(saveState, session, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  const cfg = getProfCfg().cooking || {};
  const opts = Object.assign({ saveState, reasonLabel: cfg.iaaRewardName || '御厨神助' }, options || {});
  return AdManager.showRewardedPlacement(cfg.iaaPlacementId || 'prof_cooking_royal_aid', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, message: (res && res.message) || '未完成观影' });
      return;
    }
    if (session) {
      session.burnt = false;
      const out = finishCookingSession(saveState, session, { doubleYield: true, forceMaster: true, nowMs: opts.nowMs });
      cb(out);
    } else {
      cb({ ok: true, message: '御厨神助生效！' });
    }
  });
}

// ==================== 肆 · 本草炼金与元素涂矢膏（医女白芷） ====================
function getAlchemyRecipes() {
  return ((getProfCfg().alchemy || {}).recipes) || [];
}

function createAlchemySession(saveState, recipeId, options) {
  const opts = options || {};
  const nowMs = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
  const cfg = getProfCfg().alchemy || {};
  if (!opts.bypassUnlock && !isProfessionUnlocked(saveState, 'alchemy')) {
    return {
      ok: false,
      active: false,
      locked: true,
      requiredQuestId: cfg.unlockQuestId || 'act3_q1',
      message: '完成第三幕主线【茶药同源】后解锁丹炉炼金'
    };
  }
  const recipe = getAlchemyRecipes().find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, active: false, message: '未找到该丹方' };
  if (!saveState.materials) saveState.materials = {};

  if (!opts.bypassMaterials) {
    if ((saveState.gold || 0) < (recipe.costGold || 0)) {
      return { ok: false, active: false, message: `猎金不足，需 ${recipe.costGold} 猎金` };
    }
    const keys = Object.keys(recipe.costMaterials || {});
    for (let i = 0; i < keys.length; i += 1) {
      if ((Number(saveState.materials[keys[i]]) || 0) < recipe.costMaterials[keys[i]]) {
        return { ok: false, active: false, message: '药引胆材不足，请先入山采获' };
      }
    }
  }

  return {
    ok: true,
    type: 'alchemy',
    active: true,
    recipeId: recipe.id,
    recipeName: recipe.name,
    startedAtMs: nowMs,
    lastTickMs: nowMs,
    pausedAtMs: 0,
    timeLeftSec: Number(cfg.durationSec) || 32,
    phaseIdx: 0, // 0..3 共 4 轮寒热药性交替
    totalPhases: 4,
    neededAction: 'fan', // 'fan'(扇风增热) | 'dew'(凝露降温)
    stability: 70, // 0..100
    purpleFire: Boolean(opts.purpleFire),
    completed: false
  };
}

function actAlchemyCauldron(session, action) {
  if (!session || !session.active || session.completed) {
    return { ok: false, message: '丹炉尚未起火' };
  }
  const matched = action === session.neededAction;
  if (matched) {
    session.stability = Math.min(100, session.stability + 10);
    session.phaseIdx += 1;
    session.neededAction = session.phaseIdx % 2 === 0 ? 'fan' : 'dew';
    if (session.phaseIdx >= session.totalPhases) {
      session.active = false;
      session.completed = true;
    }
    return {
      ok: true,
      matched: true,
      completed: session.completed,
      message: session.completed ? '四转丹火圆满凝丹！' : '火候契合药性，丹气渐凝！'
    };
  }
  session.stability = Math.max(20, session.stability - 15);
  return {
    ok: true,
    matched: false,
    completed: false,
    message: session.neededAction === 'fan' ? '当前药性偏寒，宜点【扇风】提火！' : '当前炉火偏燥，宜点【凝露】镇火！'
  };
}

function stepAlchemySession(session, nowMs, explicitDtSec) {
  if (!session || !session.active || session.completed) return session;
  const dt = typeof explicitDtSec === 'number'
    ? Math.max(0.001, Math.min(0.5, explicitDtSec))
    : computeElapsedStepSec(session, nowMs);
  if (dt <= 0) return session;
  session.timeLeftSec = Math.max(0, session.timeLeftSec - dt);
  if (session.timeLeftSec <= 0) {
    session.active = false;
    session.completed = true;
  }
  return session;
}

function finishAlchemySession(saveState, session, options) {
  const opts = options || {};
  if (!session) return { ok: false, message: '无丹炉记录' };
  const pr = ensureProfessionsState(saveState, opts.nowMs);
  const recipe = getAlchemyRecipes().find((r) => r.id === session.recipeId);
  if (!recipe) return { ok: false, message: '未知丹方' };
  if (!saveState.materials) saveState.materials = {};

  if (!opts.skipConsume) {
    if ((saveState.gold || 0) < (recipe.costGold || 0)) {
      return { ok: false, message: `猎金不足，需 ${recipe.costGold} 猎金` };
    }
    const keys = Object.keys(recipe.costMaterials || {});
    for (let i = 0; i < keys.length; i += 1) {
      if ((Number(saveState.materials[keys[i]]) || 0) < recipe.costMaterials[keys[i]]) {
        return { ok: false, message: '药材不足，凝丹失败' };
      }
    }
    saveState.gold -= (recipe.costGold || 0);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      saveState.materials[k] -= recipe.costMaterials[k];
      if (saveState.materials[k] <= 0) delete saveState.materials[k];
    }
  }

  const yieldQty = (session.purpleFire || opts.purpleFire) ? 2 : 1;
  saveState.materials[recipe.id] = (Number(saveState.materials[recipe.id]) || 0) + yieldQty;
  pr.alchemy.totalBrewed += yieldQty;
  recordDailyLotProgress(saveState, 'lot_craft', 1, opts.nowMs);
  session.active = false;
  session.completed = true;

  return {
    ok: true,
    recipeId: recipe.id,
    recipeName: recipe.name,
    yieldQty,
    message: `丹炉启盖！炼成【${recipe.name}】${yieldQty}份！`
  };
}

function applyElementalCoating(saveState, coatingId, nowMs) {
  const pr = ensureProfessionsState(saveState, nowMs);
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const recipe = getAlchemyRecipes().find((r) => r.id === coatingId && r.kind === 'coating');
  if (!recipe) return { ok: false, message: '未找到该元素涂矢膏' };
  const have = Math.floor(Number(saveState.materials && saveState.materials[coatingId]) || 0);
  if (have < 1) return { ok: false, message: `行囊暂无【${recipe.name}】，请先赴丹炉炼制` };

  saveState.materials[coatingId] = have - 1;
  if (saveState.materials[coatingId] <= 0) delete saveState.materials[coatingId];

  const baseCharges = Number(recipe.baseCharges) || 12;
  const finalCharges = Math.round(baseCharges * (1 + (Number(prog.coatingChargeBonusPct) || 0)));
  pr.alchemy.activeCoating = {
    id: recipe.id,
    name: recipe.name,
    element: recipe.element || 'fire',
    charges: finalCharges
  };
  return {
    ok: true,
    activeCoating: Object.assign({}, pr.alchemy.activeCoating),
    message: `箭簇已涂【${recipe.name}】（可用 ${finalCharges} 支），可全额击穿荒神境躯干玄甲！`
  };
}

function consumeOneElementalCoatingCharge(saveState) {
  const pr = ensureProfessionsState(saveState);
  const ac = pr.alchemy.activeCoating;
  if (!ac || !ac.id || (Number(ac.charges) || 0) <= 0) {
    return null;
  }
  const used = { id: ac.id, name: ac.name, element: ac.element };
  ac.charges -= 1;
  if (ac.charges <= 0) {
    pr.alchemy.activeCoating = { id: '', name: '', element: '', charges: 0 };
  }
  return used;
}

function claimAlchemyPurpleFire(saveState, recipeId, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  const cfg = getProfCfg().alchemy || {};
  const opts = Object.assign({ saveState, reasonLabel: cfg.iaaRewardName || '太乙紫火' }, options || {});
  return AdManager.showRewardedPlacement(cfg.iaaPlacementId || 'prof_alchemy_purple_fire', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, message: (res && res.message) || '未完成观影' });
      return;
    }
    const targetId = recipeId || 'coat_crimson_flame';
    const sess = createAlchemySession(saveState, targetId, { bypassMaterials: true, purpleFire: true, nowMs: opts.nowMs });
    if (!sess.ok) {
      cb(sess);
      return;
    }
    const out = finishAlchemySession(saveState, sess, { skipConsume: true, purpleFire: true, nowMs: opts.nowMs });
    cb(out);
  });
}

// ==================== 伍 · 每日 90 秒休闲解压靶场「百步穿杨·射柳戏」 ====================
function createWillowArcherySession(saveState, nowMs) {
  const ts = typeof nowMs === 'number' ? nowMs : Date.now();
  const dateKey = getTodayDateKey(ts);
  const cfg = getProfCfg().willowArchery || {};
  const seed = hashSeedFromString(`willow_${dateKey}`);
  const rng = createLocalRng(seed);
  const targets = (cfg.challenges || []).map((c, idx) => ({
    id: c.id,
    name: c.name,
    hint: c.hint,
    points: c.points || 100,
    phase: rng() * Math.PI * 2,
    speed: 1.4 + idx * 0.35,
    posX: 50,
    hit: false
  }));
  return {
    type: 'willow',
    active: true,
    dateKey,
    dailySeed: seed,
    startedAtMs: ts,
    lastTickMs: ts,
    pausedAtMs: 0,
    timeLeftSec: Number(cfg.durationSec) || 90,
    arrowsLeft: Number(cfg.baseArrows) || 5,
    targets,
    score: 0,
    extraUsed: false,
    cleared: false,
    finished: false
  };
}

function stepWillowSession(session, nowMs, explicitDtSec) {
  if (!session || !session.active || session.finished) return session;
  const dt = typeof explicitDtSec === 'number'
    ? Math.max(0.001, Math.min(0.5, explicitDtSec))
    : computeElapsedStepSec(session, nowMs);
  if (dt <= 0) return session;

  session.timeLeftSec = Math.max(0, session.timeLeftSec - dt);
  for (let i = 0; i < session.targets.length; i += 1) {
    const t = session.targets[i];
    if (t.hit) continue;
    t.phase += dt * t.speed;
    t.posX = 50 + Math.sin(t.phase) * 32;
  }
  if (session.timeLeftSec <= 0) {
    session.active = false;
    session.finished = true;
  }
  return session;
}

function shootWillowTarget(saveState, session, targetIdx, options) {
  const opts = options || {};
  if (!session || !session.active || session.finished) {
    return { ok: false, message: '今日射柳局已结束' };
  }
  if (session.arrowsLeft <= 0) {
    return { ok: false, message: '五支柳箭已尽' };
  }
  const t = session.targets[Number(targetIdx)];
  if (!t || t.hit) {
    return { ok: false, message: '该巧靶已落' };
  }
  session.arrowsLeft -= 1;
  // 休闲解压靶场高容错判定（或传 forceHit 用于确定性验证）
  const hitSuccess = Boolean(opts.forceHit || Math.abs(t.posX - 50) <= 34);
  if (hitSuccess) {
    t.hit = true;
    session.score += t.points;
  }

  const remainingTargets = session.targets.filter((x) => !x.hit).length;
  const pr = ensureProfessionsState(saveState, opts.nowMs);
  pr.willow.playedToday = true;
  if (session.score > pr.willow.bestScore) {
    pr.willow.bestScore = session.score;
  }

  let rewarded = false;
  if (remainingTargets === 0) {
    session.cleared = true;
    session.active = false;
    session.finished = true;
    recordDailyLotProgress(saveState, 'lot_leisure', 1, opts.nowMs);
    if (!pr.willow.clearedToday) {
      pr.willow.clearedToday = true;
      const rw = (getProfCfg().willowArchery || {}).clearRewards || { gold: 45, materials: {} };
      saveState.gold = (Number(saveState.gold) || 0) + (Number(rw.gold) || 45);
      if (!saveState.materials) saveState.materials = {};
      const mKeys = Object.keys(rw.materials || {});
      for (let i = 0; i < mKeys.length; i += 1) {
        const k = mKeys[i];
        saveState.materials[k] = (Number(saveState.materials[k]) || 0) + Number(rw.materials[k]);
      }
      rewarded = true;
    }
    return {
      ok: true,
      hit: true,
      cleared: true,
      rewarded,
      message: rewarded
        ? '百步穿杨全中通关！获赠猎金四十五、晨露与麝香肝饵！'
        : '百步穿杨全中通关！（今日射柳赏银已入账）'
    };
  }

  if (session.arrowsLeft <= 0) {
    session.finished = remainingTargets > 1 || session.extraUsed;
    if (session.finished) {
      session.active = false;
      recordDailyLotProgress(saveState, 'lot_leisure', 1, opts.nowMs);
    }
  }

  return {
    ok: true,
    hit: hitSuccess,
    cleared: false,
    canClaimExtraArrows: remainingTargets === 1 && session.arrowsLeft === 0 && !session.extraUsed,
    message: hitSuccess ? `巧箭命中【${t.name}】！得分加${t.points}` : '差之毫厘，稳住再射！'
  };
}

function claimWillowExtraArrows(saveState, session, options, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  if (!session || session.extraUsed) {
    cb({ ok: false, message: '本局追风箭已补领' });
    return false;
  }
  const cfg = getProfCfg().willowArchery || {};
  const opts = Object.assign({ saveState, reasonLabel: '射柳戏补追风箭' }, options || {});
  return AdManager.showRewardedPlacement(cfg.iaaPlacementId || 'prof_willow_extra_arrows', opts, (res) => {
    if (!res || !res.rewarded) {
      cb({ ok: false, message: (res && res.message) || '未完成观影' });
      return;
    }
    session.extraUsed = true;
    session.arrowsLeft += (Number(cfg.iaaExtraArrows) || 2);
    session.active = true;
    session.finished = false;
    cb({ ok: true, arrowsLeft: session.arrowsLeft, message: '追风箭二支已补入箭囊，一鼓作气全中！' });
  });
}

function isProfessionUnlocked(saveState, profKey) {
  const cfg = getProfCfg()[profKey];
  if (!cfg || !cfg.unlockQuestId) return true;
  if (QuestEngine.isFeatureUnlocked(saveState, profKey)) return true;
  if (
    saveState &&
    saveState.quests &&
    Array.isArray(saveState.quests.claimedRewardIds) &&
    saveState.quests.claimedRewardIds.includes(cfg.unlockQuestId)
  ) {
    return true;
  }
  // 若已踏入凶兽境或荒神境则全部四大副业畅通开放
  if (CharacterProgression.isDifficultyUnlocked(saveState, 'nightmare')) return true;
  return false;
}

module.exports = {
  getTodayDateKey,
  createDefaultProfessionsState,
  ensureProfessionsState,
  pauseSessionForHide,
  resumeSessionFromShow,
  recordDailyLotProgress,
  getDailyThreeLotsView,
  claimDailyThreeLotsReward,
  isProfessionUnlocked,
  // Fishing
  createFishingSession,
  stepFishingSession,
  resolveFishingCatch,
  claimFishingGoldenHook,
  // Mining & Forging & Reforging
  createMiningSession,
  stepMiningSession,
  tapMiningCell,
  finishMiningSession,
  claimMiningGodPickaxe,
  forgeSteppedBow,
  craftMeteorPierceArrows,
  reforgeEquipmentAffixes,
  // Cooking
  getCookingRecipes,
  createCookingSession,
  fanCookingFire,
  stepCookingSession,
  finishCookingSession,
  consumeCookedDish,
  claimCookingRoyalAid,
  // Alchemy
  getAlchemyRecipes,
  createAlchemySession,
  actAlchemyCauldron,
  stepAlchemySession,
  finishAlchemySession,
  applyElementalCoating,
  consumeOneElementalCoatingCharge,
  claimAlchemyPurpleFire,
  // Willow Archery
  createWillowArcherySession,
  stepWillowSession,
  shootWillowTarget,
  claimWillowExtraArrows
};
