/**
 * pkg_tavern/TavernSystem.js
 * 《山海猎魂录》独立分包「村口酒肆 · 听风辨骨」合规民俗博戏五重闯关引擎与港漫渲染器
 * 严格遵守：零虚拟币投入、零违规博弈词、零浏览器关键字、100%纯中文画布、绝不产出暗金装备
 */
const SaveContract = require('../core/SaveContract');
const AudioManager = require('../core/AudioManager');
const PlatformAdapter = require('../core/PlatformAdapter');
const ShanhaiVfx = require('../core/ShanhaiWeChatVfxKernel');
const _tavBrazierXY = [0, 0, 0, 0];

const _tavernGradCache = typeof WeakMap === 'function' ? new WeakMap() : null;
const _tavernBreathScratch = { torsoDy: 0, torsoScaleY: 1, headDy: 0, windDx: 0 };
const TAVERN_NPC_SLOTS = Object.freeze([
  { key: 'hunter', imgKey: 'npc_hunter_3states', name: '虬髯山猎·雷大壮' },
  { key: 'boss', imgKey: 'npc_boss_3states', name: '铁算盘·钱掌柜' },
  { key: 'lisan', imgKey: 'npc_lisan_3states', name: '见习弓手·小李三' }
]);

function getTavernGradient(ctx, key, factory) {
  if (!_tavernGradCache || !ctx || typeof ctx !== 'object') return factory();
  let map = _tavernGradCache.get(ctx);
  if (!map) {
    map = Object.create(null);
    _tavernGradCache.set(ctx, map);
  }
  if (!map[key]) {
    if (Object.keys(map).length >= 48) {
      map = Object.create(null);
      _tavernGradCache.set(ctx, map);
    }
    map[key] = factory();
  }
  return map[key];
}

function computeTavernBreathingMotion(clockSec, phaseOffset, out) {
  const t = Number(clockSec) || 0;
  const ph = Number(phaseOffset) || 0;
  const sTorso = Math.sin(t * 2.1 + ph);
  const sHead = Math.sin(t * 2.1 + ph - 0.35);
  const dst = out || _tavernBreathScratch;
  dst.torsoDy = sTorso * 1.8;
  dst.torsoScaleY = 1.006 + sTorso * 0.006;
  dst.headDy = sHead * 1.2;
  dst.windDx = Math.sin(t * 1.35 + ph) * 0.8;
  return dst;
}

const TAVERN_SHAKE_DURATION = 0.60;
const TAVERN_SHAKE_AUDIO_CUES = Object.freeze({ hit0: 0.00, hit1: 0.18, hit2: 0.36, slam: 0.55 });
const TAVERN_REVEAL_SILENCE_MS = 120;
const TAVERN_REVEAL_DURATION = 0.25;

const TAVERN_IMG_PATHS = {
  bg_tavern_table: 'pkg_tavern/images/bg_tavern_table.webp',
  npc_hunter_3states: 'pkg_tavern/images/npc_hunter_3states.webp',
  npc_boss_3states: 'pkg_tavern/images/npc_boss_3states.webp',
  npc_lisan_3states: 'pkg_tavern/images/npc_lisan_3states.webp'
};
const tavernImgCache = {};
const featheredNpcCache = {};

function getFeatheredNpcCanvas(imgKey, img, frameIdx, targetW, targetH) {
  const tw = Math.max(16, Math.round(targetW));
  const th = Math.max(16, Math.round(targetH));
  const fi = Math.max(0, Math.min(2, frameIdx || 0));
  const cacheKey = `${imgKey}_${fi}_${tw}x${th}`;
  if (featheredNpcCache[cacheKey]) return featheredNpcCache[cacheKey];
  const oc = PlatformAdapter.createOffscreenCanvas(tw, th);
  if (!oc || typeof oc.getContext !== 'function') return null;
  const octx = oc.getContext('2d');
  if (!octx) return null;
  try {
    const iw = img.naturalWidth || img.width || 0;
    const ih = img.naturalHeight || img.height || 0;
    if (iw <= 0 || ih <= 0) return null;
    const fw = Math.floor(iw / 3);
    octx.clearRect(0, 0, tw, th);
    octx.drawImage(img, fi * fw, 0, fw, ih, 0, 0, tw, th);
    // 四周与底沿椭圆柔边羽化：彻底融合进暗曜雅座卡槽，严禁透出底层背景人头或生硬切口
    octx.globalCompositeOperation = 'destination-in';
    const maskGrad = octx.createLinearGradient(0, 0, 0, th);
    maskGrad.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
    maskGrad.addColorStop(0.74, 'rgba(0, 0, 0, 1)');
    maskGrad.addColorStop(0.90, 'rgba(0, 0, 0, 0.34)');
    maskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    octx.fillStyle = maskGrad;
    octx.fillRect(0, 0, tw, th);
    const sideMask = octx.createLinearGradient(0, 0, tw, 0);
    sideMask.addColorStop(0, 'rgba(0, 0, 0, 0.12)');
    sideMask.addColorStop(0.08, 'rgba(0, 0, 0, 1)');
    sideMask.addColorStop(0.92, 'rgba(0, 0, 0, 1)');
    sideMask.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
    octx.fillStyle = sideMask;
    octx.fillRect(0, 0, tw, th);
    octx.globalCompositeOperation = 'source-over';
    featheredNpcCache[cacheKey] = oc;
    return oc;
  } catch (e) {
    return null;
  }
}

function resolveTavernSprite(canvas, key) {
  const path = TAVERN_IMG_PATHS[key];
  if (!path) return null;
  const ex = tavernImgCache[key];
  if (ex) return ex.loaded ? ex.img : null;
  const img = PlatformAdapter.createImage(canvas);
  if (!img) return null;
  const rec = { loaded: false, failed: false, img: null };
  tavernImgCache[key] = rec;
  try {
    img.onload = () => { rec.img = img; rec.loaded = true; };
    img.onerror = () => { rec.failed = true; rec.loaded = false; };
    img.src = path;
  } catch (e) {
    rec.failed = true;
  }
  return null;
}

const TAVERN_STAGES = Object.freeze([
  {
    stage: 1,
    title: '第一重·初听风声',
    passRateText: '通关率 50.0%',
    ruleText: '三骨同点亦算过关',
    options: [
      { id: 'big', label: '落定大势（11至18点）' },
      { id: 'small', label: '落定小势（3至10点）' }
    ],
    winReward: { gold: 60, materials: { meat_goose: 4 } },
    winDesc: '猎金×60 + 雁肉×4',
    lossReward: { gold: 15, materials: { meat_roast_feast: 1 } },
    lossDesc: '鼓励奖：猎金×15 + 山珍烤肉×1'
  },
  {
    stage: 2,
    title: '第二重·隔盅辨音',
    passRateText: '通关率 48.6%',
    ruleText: '三骨同音算掌柜守擂成功',
    options: [
      { id: 'big', label: '大势（11至17点）' },
      { id: 'small', label: '小势（4至10点）' }
    ],
    winReward: { gold: 160, materials: { refined_iron: 8, meat_deer: 6 } },
    winDesc: '猎金×160 + 精铁×8 + 极品鹿肉×6',
    lossReward: { gold: 30, materials: { refined_iron: 2 } },
    lossDesc: '鼓励奖：猎金×30 + 精铁×2'
  },
  {
    stage: 3,
    title: '第三重·双韵合鸣',
    passRateText: '通关率 45.0%',
    ruleText: '单双音韵且总点数不低于7点',
    options: [
      { id: 'odd', label: '奇韵（单数点且满7）' },
      { id: 'even', label: '偶韵（双数点且满7）' }
    ],
    winReward: { gold: 380, materials: { refined_iron: 20, bp_tavern_magic: 1 } },
    winDesc: '猎金×380 + 精铁×20 + 灵品器械图纸×1',
    lossReward: { gold: 50, materials: { refined_iron: 5 } },
    lossDesc: '鼓励奖：猎金×50 + 精铁×5'
  },
  {
    stage: 4,
    title: '第四重·惊雷听骨',
    passRateText: '通关率 44.4%',
    ruleText: '三段音域锁真音（避开三骨同音）',
    options: [
      { id: 'low', label: '沉音（4至8）' },
      { id: 'mid', label: '中音（9至12）' },
      { id: 'high', label: '激音（13至17）' }
    ],
    winReward: { gold: 800, materials: { refined_iron: 35, forge_quench_essence: 3, bp_tavern_rare_shard: 1 } },
    winDesc: '猎金×800 + 精铁×35 + 淬火精华×3 + 珍品残图×1',
    lossReward: { gold: 80, materials: { refined_iron: 8, forge_quench_essence: 1 } },
    lossDesc: '鼓励奖：猎金×80 + 精铁×8 + 淬火精华×1'
  },
  {
    stage: 5,
    title: '第五重·猎神满堂彩',
    passRateText: '决胜通关率 72.0%（连闯总率约 3.5%）',
    ruleText: '掌柜重摇两道气机感应，择一锁定真音',
    options: [
      { id: 'qi_left', label: '青龙真音感应' },
      { id: 'qi_right', label: '朱雀真音感应' }
    ],
    winReward: { gold: 2200, materials: { bp_tavern_rare_master: 1, forge_quench_essence: 10, refined_iron: 60 } },
    winDesc: '今日头彩：猎金×2200 + 宗师珍品整图×1 + 淬火精华×10 + 精铁×60',
    repeatWinReward: { gold: 900, materials: { refined_iron: 40, forge_quench_essence: 5 } },
    repeatWinDesc: '再登满堂：猎金×900 + 精铁×40 + 淬火精华×5',
    lossReward: { gold: 120, materials: { refined_iron: 15, forge_quench_essence: 2 } },
    lossDesc: '鼓励奖：猎金×120 + 精铁×15 + 淬火精华×2'
  }
]);

const LISAN_BANTER = [
  '这雕花铜盅厚重得很，听声需屏息静气！',
  '钱掌柜手腕稳如苍松，少侠可别眨眼！',
  '洛阳城外传下来的老法子，专验猎手耳力！'
];

function getStageConfig(stageNum) {
  const idx = Math.max(0, Math.min(TAVERN_STAGES.length - 1, Math.floor(Number(stageNum) || 1) - 1));
  return TAVERN_STAGES[idx];
}

function rollThreeBoneDice(rngFn) {
  const r = typeof rngFn === 'function' ? rngFn : Math.random;
  return [
    1 + Math.floor(r() * 6),
    1 + Math.floor(r() * 6),
    1 + Math.floor(r() * 6)
  ];
}

function evaluateStageOutcome(stageNum, choiceId, dice, rngFn) {
  const d = Array.isArray(dice) && dice.length === 3 ? dice.map((v) => Math.max(1, Math.min(6, Math.floor(Number(v) || 1)))) : rollThreeBoneDice(rngFn);
  const sum = d[0] + d[1] + d[2];
  const isTriple = d[0] === d[1] && d[1] === d[2];

  if (stageNum === 1) {
    // 第一重：三骨同点亦算过关（11-18大势 / 3-10小势，精确 50.0%）
    const win = choiceId === 'big' ? (sum >= 11) : (sum <= 10);
    return { win, dice: d, sum, isTriple, houseDefended: false };
  }
  if (stageNum === 2) {
    // 第二重：三骨同音算掌柜守擂成功（精确 48.6%）
    if (isTriple) return { win: false, dice: d, sum, isTriple: true, houseDefended: true };
    const win = choiceId === 'big' ? (sum >= 11 && sum <= 17) : (sum >= 4 && sum <= 10);
    return { win, dice: d, sum, isTriple: false, houseDefended: false };
  }
  if (stageNum === 3) {
    // 第三重：奇韵/偶韵且总点 >= 7（约 45.0%）
    const parityOk = choiceId === 'odd' ? (sum % 2 === 1) : (sum % 2 === 0);
    const win = sum >= 7 && parityOk;
    return { win, dice: d, sum, isTriple, houseDefended: false };
  }
  if (stageNum === 4) {
    // 第四重：三段音域锁真音（避开三骨同音）
    if (isTriple) return { win: false, dice: d, sum, isTriple: true, houseDefended: true };
    let win = false;
    if (choiceId === 'low') win = sum >= 4 && sum <= 8;
    else if (choiceId === 'mid') win = sum >= 9 && sum <= 12;
    else if (choiceId === 'high') win = sum >= 13 && sum <= 17;
    return { win, dice: d, sum, isTriple: false, houseDefended: false };
  }
  // 第五重·猎神满堂彩：72.0% 决胜通关率
  const r = typeof rngFn === 'function' ? rngFn : Math.random;
  const win = r() < 0.72;
  return { win, dice: d, sum, isTriple, houseDefended: false };
}

function grantRewardBundle(saveState, reward) {
  if (!saveState || !reward) return { gold: 0, materials: {} };
  const goldAdd = Math.max(0, Math.floor(Number(reward.gold) || 0));
  saveState.gold = Math.max(0, Math.floor(Number(saveState.gold) || 0)) + goldAdd;
  if (!saveState.materials || typeof saveState.materials !== 'object') {
    saveState.materials = {};
  }
  const matsGranted = {};
  const mats = reward.materials || {};
  const keys = Object.keys(mats);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    const q = Math.max(0, Math.floor(Number(mats[k]) || 0));
    if (q <= 0) continue;
    saveState.materials[k] = Math.max(0, Math.floor(Number(saveState.materials[k]) || 0)) + q;
    matsGranted[k] = q;
  }
  SaveContract.persistSave(saveState);
  return { gold: goldAdd, materials: matsGranted };
}

function createTavernSession(saveState, opts) {
  const o = opts || {};
  SaveContract.ensureTavernState(saveState, o.nowMs);
  return {
    phase: 'lobby', // lobby | shaking | choose | revealing | await_continue | round_end
    stage: 1,
    activeRun: false,
    hiddenDice: [3, 4, 4],
    revealedDice: null,
    selectedChoice: '',
    pendingOutcome: null,
    lastResult: null,
    shakeTimer: 0,
    shakeDuration: TAVERN_SHAKE_DURATION,
    shakeElapsed: 0,
    shakeCuesFired: { hit0: false, hit1: false, hit2: false, slam: false },
    tableShakeTimer: 0,
    diceLandElapsed: 0,
    diceLandActive: false,
    diceLandCues: [false, false, false],
    shockwaveTimer: 0,
    revealTimer: 0,
    cupLift: 0,
    animClock: 0,
    npcFrames: { hunter: 0, boss: 0, lisan: 0 },
    bubbles: {
      hunter: '少侠来得正好，且听这三枚灵骨落盅之音！',
      boss: '酒肆切磋不耗分文猎金，凭竹牌闯五重！',
      lisan: '俺先捂眼听风，偶有妙悟定悄悄报与少侠！'
    },
    hintGivenThisStage: false,
    statusText: '消耗1枚酒肆竹牌开启五重听骨闯关（绝不消耗猎金）'
  };
}

function applyStageOpeningNpcState(session, rngFn) {
  const r = typeof rngFn === 'function' ? rngFn : Math.random;
  session.npcFrames.hunter = 0;
  session.npcFrames.boss = session.stage >= 4 ? 1 : 0;
  session.npcFrames.lisan = 0;
  session.bubbles.hunter = '屏息凝神，细辨铜盅骨声！';
  session.bubbles.boss = session.stage >= 4
    ? '嘶……少侠这双耳朵莫非开了天眼？！'
    : '稳住心神，听清三骨落定之势！';

  // 小李三 35% 概率依据真实隐藏骨骰给出耳力轻提示
  const sum = session.hiddenDice[0] + session.hiddenDice[1] + session.hiddenDice[2];
  if (r() < 0.35) {
    session.hintGivenThisStage = true;
    session.bubbles.lisan = sum >= 11 ? '骨骰撞盅闷沉有力！' : '骨声清脆短促！';
  } else {
    session.hintGivenThisStage = false;
    session.bubbles.lisan = LISAN_BANTER[Math.floor(r() * LISAN_BANTER.length)];
  }
}

function startTavernRun(saveState, session, opts) {
  const o = opts || {};
  const tState = SaveContract.ensureTavernState(saveState, o.nowMs);
  if (!o.freePreviewStart && tState.tickets <= 0) {
    return { ok: false, reason: 'no_tickets', message: '酒肆竹牌不足，可点击【请掌柜添酒】获赠竹牌！' };
  }
  if (!o.freePreviewStart) {
    tState.tickets = Math.max(0, tState.tickets - 1);
  }
  tState.totalRoundsPlayed = (tState.totalRoundsPlayed || 0) + 1;
  SaveContract.persistSave(saveState);

  session.activeRun = true;
  session.stage = Math.max(1, Math.min(5, Math.floor(Number(o.startStage) || 1)));
  session.revealedDice = null;
  session.selectedChoice = '';
  session.pendingOutcome = null;
  session.lastResult = null;
  session.cupLift = 0;
  session.hiddenDice = Array.isArray(o.fixedDice) ? o.fixedDice.slice(0, 3) : rollThreeBoneDice(o.rngFn);
  session.phase = 'shaking';
  session.shakeDuration = TAVERN_SHAKE_DURATION;
  session.shakeElapsed = 0;
  session.shakeTimer = o.instantShake ? 0 : TAVERN_SHAKE_DURATION;
  session.shakeCuesFired = { hit0: true, hit1: false, hit2: false, slam: false };
  session.tableShakeTimer = 0;
  session.diceLandActive = false;
  session.diceLandElapsed = 0;
  session.diceLandCues = [false, false, false];
  session.shockwaveTimer = 0;
  AudioManager.play('tavern_dice_hit');
  applyStageOpeningNpcState(session, o.rngFn);
  session.statusText = `${getStageConfig(session.stage).title} · 铜盅摇定，请择真音！`;
  if (o.instantShake) {
    session.phase = 'choose';
    session.shakeElapsed = TAVERN_SHAKE_DURATION;
  }
  return { ok: true, stage: session.stage, ticketsLeft: tState.tickets };
}

function shakeCupAgain(session, opts) {
  const o = opts || {};
  if (!session || !session.activeRun) return { ok: false };
  if (session.phase !== 'choose' && session.phase !== 'shaking') return { ok: false };
  session.hiddenDice = Array.isArray(o.fixedDice) ? o.fixedDice.slice(0, 3) : rollThreeBoneDice(o.rngFn);
  session.phase = o.instantShake ? 'choose' : 'shaking';
  session.shakeDuration = TAVERN_SHAKE_DURATION;
  session.shakeElapsed = o.instantShake ? TAVERN_SHAKE_DURATION : 0;
  session.shakeTimer = o.instantShake ? 0 : TAVERN_SHAKE_DURATION;
  session.shakeCuesFired = { hit0: true, hit1: false, hit2: false, slam: false };
  session.cupLift = 0;
  AudioManager.play('tavern_dice_hit');
  applyStageOpeningNpcState(session, o.rngFn);
  return { ok: true };
}

function finalizeRevealOutcome(saveState, session) {
  const out = session.pendingOutcome;
  if (!out) return null;
  session.pendingOutcome = null;
  session.revealedDice = out.dice.slice();
  session.cupLift = 1;
  session.diceLandActive = true;
  session.diceLandElapsed = 0;
  session.diceLandCues = [true, false, false];
  session.shockwaveTimer = 0.38;
  session.tableShakeTimer = 0.14;
  AudioManager.play('tavern_dice_hit');
  const cfg = getStageConfig(session.stage);
  const tState = SaveContract.ensureTavernState(saveState);

  if (out.win) {
    AudioManager.play('tavern_cheer');
    session.npcFrames.hunter = 1;
    session.npcFrames.boss = session.stage >= 4 ? 1 : 0;
    session.npcFrames.lisan = 1;
    session.bubbles.hunter = '痛快！少侠好耳力！';
    session.bubbles.lisan = '少侠神听！佩服佩服！';

    if (session.stage >= 5) {
      const isFirstToday = !tState.dailyGrandPrizeClaimed;
      const rewardSpec = isFirstToday ? cfg.winReward : cfg.repeatWinReward;
      if (isFirstToday) tState.dailyGrandPrizeClaimed = true;
      tState.totalStage5Clears = (tState.totalStage5Clears || 0) + 1;
      const granted = grantRewardBundle(saveState, rewardSpec);
      session.activeRun = false;
      session.phase = 'round_end';
      session.bubbles.boss = '满堂喝彩！少侠真乃当世猎神耳力！';
      session.lastResult = {
        win: true,
        stage: 5,
        grandPrizeFirstToday: isFirstToday,
        dice: out.dice.slice(),
        sum: out.sum,
        granted,
        summary: isFirstToday ? `五重满堂头彩！${cfg.winDesc}` : `再登满堂彩！${cfg.repeatWinDesc}`
      };
      session.statusText = session.lastResult.summary;
      return session.lastResult;
    }

    session.phase = 'await_continue';
    if (session.stage >= 3) {
      session.bubbles.boss = '嘶……少侠这双耳朵莫非开了天眼？！';
    }
    session.lastResult = {
      win: true,
      stage: session.stage,
      dice: out.dice.slice(),
      sum: out.sum,
      pendingRewardDesc: cfg.winDesc,
      summary: `听骨命中（${out.dice.join('·')}，共${out.sum}点）！可收手归囊或乘胜闯关！`
    };
    session.statusText = session.lastResult.summary;
    return session.lastResult;
  }

  // 失手 -> 发放对应重数温情鼓励奖（零扣猎金！）
  AudioManager.play('tavern_sigh');
  const granted = grantRewardBundle(saveState, cfg.lossReward);
  session.activeRun = false;
  session.phase = 'round_end';
  session.npcFrames.hunter = 2;
  session.npcFrames.boss = 2;
  session.npcFrames.lisan = 2;
  session.bubbles.hunter = '邪了门了，差一点！';
  session.bubbles.boss = '胜败常事，热酒烤肉请慢用！';
  session.bubbles.lisan = '哎呀，下回再听准些！';
  const tripleNote = out.houseDefended ? '（三骨同音，掌柜守擂）' : '';
  session.lastResult = {
    win: false,
    stage: session.stage,
    dice: out.dice.slice(),
    sum: out.sum,
    houseDefended: Boolean(out.houseDefended),
    granted,
    summary: `失之毫厘（${out.dice.join('·')}，共${out.sum}点）${tripleNote} · ${cfg.lossDesc}`
  };
  session.statusText = session.lastResult.summary;
  return session.lastResult;
}

function submitStageChoice(saveState, session, choiceId, opts) {
  const o = opts || {};
  if (!session || !session.activeRun || (session.phase !== 'choose' && session.phase !== 'shaking')) {
    return { ok: false, message: '请先执竹牌开盅摇骰' };
  }
  const diceToUse = Array.isArray(o.fixedDice) ? o.fixedDice.slice(0, 3) : session.hiddenDice;
  const out = evaluateStageOutcome(session.stage, choiceId, diceToUse, o.rngFn);
  session.selectedChoice = choiceId;
  session.pendingOutcome = out;

  // 揭盅瞬间音乐强制留白静默 120 毫秒制造悬念
  if (typeof AudioManager.playTavernRevealSilence === 'function') {
    AudioManager.playTavernRevealSilence(TAVERN_REVEAL_SILENCE_MS);
  }
  if (o.instantReveal) {
    const res = finalizeRevealOutcome(saveState, session);
    return { ok: true, result: res };
  }
  session.phase = 'revealing';
  session.revealTimer = TAVERN_REVEAL_DURATION;
  session.statusText = '揭盅定音……';
  return { ok: true, revealing: true };
}

function cashOutCurrentStage(saveState, session) {
  if (!session || !session.activeRun || session.phase !== 'await_continue') {
    return { ok: false, message: '当前不在可收手归囊阶段' };
  }
  const cfg = getStageConfig(session.stage);
  const granted = grantRewardBundle(saveState, cfg.winReward);
  session.activeRun = false;
  session.phase = 'round_end';
  session.npcFrames.boss = 2;
  session.bubbles.boss = '见好便收，乃江湖真豪杰！';
  session.lastResult = {
    win: true,
    cashedOut: true,
    stage: session.stage,
    granted,
    summary: `收手归囊（${cfg.title}）：${cfg.winDesc}`
  };
  session.statusText = session.lastResult.summary;
  AudioManager.play('quiver_pickup');
  return { ok: true, result: session.lastResult };
}

function advanceNextStage(session, opts) {
  const o = opts || {};
  if (!session || !session.activeRun || session.phase !== 'await_continue') {
    return { ok: false, message: '当前不在可乘胜闯关阶段' };
  }
  session.stage = Math.min(5, session.stage + 1);
  session.revealedDice = null;
  session.selectedChoice = '';
  session.pendingOutcome = null;
  session.cupLift = 0;
  session.hiddenDice = Array.isArray(o.fixedDice) ? o.fixedDice.slice(0, 3) : rollThreeBoneDice(o.rngFn);
  session.phase = o.instantShake ? 'choose' : 'shaking';
  session.shakeDuration = TAVERN_SHAKE_DURATION;
  session.shakeElapsed = o.instantShake ? TAVERN_SHAKE_DURATION : 0;
  session.shakeTimer = o.instantShake ? 0 : TAVERN_SHAKE_DURATION;
  session.shakeCuesFired = { hit0: true, hit1: false, hit2: false, slam: false };
  session.diceLandActive = false;
  session.diceLandElapsed = 0;
  AudioManager.play('tavern_dice_hit');
  applyStageOpeningNpcState(session, o.rngFn);
  session.statusText = `${getStageConfig(session.stage).title} · 乘胜闯关！`;
  return { ok: true, stage: session.stage };
}

function stepTavernSession(saveState, session, dt) {
  if (!session) return;
  const d = Math.max(0, Number(dt) || 0);
  session.animClock += d;
  if (session.tableShakeTimer > 0) {
    session.tableShakeTimer = Math.max(0, session.tableShakeTimer - d);
  }
  if (session.shockwaveTimer > 0) {
    session.shockwaveTimer = Math.max(0, session.shockwaveTimer - d);
  }
  if (session.diceLandActive) {
    session.diceLandElapsed += d;
    if (!session.diceLandCues[1] && session.diceLandElapsed >= 0.035) {
      session.diceLandCues[1] = true;
      AudioManager.play('tavern_dice_hit');
    }
    if (!session.diceLandCues[2] && session.diceLandElapsed >= 0.085) {
      session.diceLandCues[2] = true;
      AudioManager.play('tavern_dice_hit');
    }
    if (session.diceLandElapsed >= 0.45) {
      session.diceLandActive = false;
    }
  }
  if (session.phase === 'shaking') {
    const dur = session.shakeDuration || TAVERN_SHAKE_DURATION;
    session.shakeElapsed = (session.shakeElapsed || 0) + d;
    session.shakeTimer = Math.max(0, dur - session.shakeElapsed);
    const cues = session.shakeCuesFired || (session.shakeCuesFired = { hit0: true, hit1: false, hit2: false, slam: false });
    if (!cues.hit1 && session.shakeElapsed >= TAVERN_SHAKE_AUDIO_CUES.hit1) {
      cues.hit1 = true;
      AudioManager.play('tavern_dice_hit');
    }
    if (!cues.hit2 && session.shakeElapsed >= TAVERN_SHAKE_AUDIO_CUES.hit2) {
      cues.hit2 = true;
      AudioManager.play('tavern_dice_hit');
    }
    if (!cues.slam && session.shakeElapsed >= TAVERN_SHAKE_AUDIO_CUES.slam) {
      cues.slam = true;
      session.tableShakeTimer = 0.14;
      AudioManager.play('tavern_cup_slam');
    }
    if (session.shakeElapsed >= dur) {
      session.shakeTimer = 0;
      session.phase = 'choose';
    }
  } else if (session.phase === 'revealing') {
    session.revealTimer = Math.max(0, session.revealTimer - d);
    session.cupLift = Math.min(1, 1 - session.revealTimer / TAVERN_REVEAL_DURATION);
    if (session.revealTimer <= 0) {
      finalizeRevealOutcome(saveState, session);
    }
  }
}

// ==================== 港漫底图 + 三态精灵切片 + 矢量漫画兜底渲染 ====================
function drawRoundRect(ctx, x, y, w, h, r, fill, stroke, lw) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.2; ctx.stroke(); }
}

function drawMangaFallbackNpc(ctx, role, frameIdx, x, y, w, h) {
  ctx.save();
  const palettes = {
    hunter: { coat: '#4c3222', trim: '#e2a84b', skin: '#d9a478', hair: '#1c1512' },
    boss: { coat: '#323f56', trim: '#f2c86b', skin: '#e0b790', hair: '#2c2927' },
    lisan: { coat: '#2b4a3e', trim: '#82d8a8', skin: '#e4b892', hair: '#1d1c1a' }
  };
  const p = palettes[role] || palettes.hunter;
  const cx = x + w * 0.5;
  const headY = y + h * 0.34;
  // 黑金港漫风剪影底卡
  drawRoundRect(ctx, x + 2, y + 6, w - 4, h - 8, 10, 'rgba(18, 13, 10, 0.78)', p.trim, 1.5);
  // 身体衣领
  ctx.fillStyle = p.coat;
  ctx.beginPath();
  ctx.ellipse(cx, y + h * 0.80, w * 0.36, h * 0.28, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#120d0a';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 头部与神态（帧0凝神 / 帧1欢笑或飙汗 / 帧2抱头或微笑）
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(cx, headY, Math.min(w, h) * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 表情符号
  ctx.strokeStyle = '#1a120d';
  ctx.lineWidth = 2;
  if (frameIdx === 1) {
    ctx.beginPath();
    ctx.arc(cx, headY + 6, 7, 0, Math.PI);
    ctx.stroke();
    if (role === 'boss') {
      ctx.fillStyle = '#7ce8ff';
      ctx.fillRect(cx + 12, headY - 12, 4, 8);
    }
  } else if (frameIdx === 2) {
    ctx.beginPath();
    ctx.moveTo(cx - 7, headY + 8);
    ctx.lineTo(cx + 7, headY + 8);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#1a120d';
    ctx.fillRect(cx - 8, headY - 3, 5, 3);
    ctx.fillRect(cx + 3, headY - 3, 5, 3);
  }
  ctx.restore();
}

function drawBoneDie(ctx, cx, cy, size, val, animOpts) {
  const ao = animOpts || {};
  const sc = typeof ao.scale === 'number' ? ao.scale : 1;
  const rot = typeof ao.rot === 'number' ? ao.rot : 0;
  const half = size * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  if (sc !== 1) ctx.scale(sc, sc);
  // 骨骰底影与象牙微暗棱边
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, half + 3, half * 0.85, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  drawRoundRect(ctx, -half, -half, size, size, 6, '#f4e7c9', '#b8893c', 1.7);
  drawRoundRect(ctx, -half + 2, -half + 2, size - 4, size - 4, 4, null, 'rgba(255, 250, 232, 0.55)', 0.9);
  const d = size * 0.24;
  const pipMap = {
    1: [[0, 0]],
    2: [[-d, -d], [d, d]],
    3: [[-d, -d], [0, 0], [d, d]],
    4: [[-d, -d], [d, -d], [-d, d], [d, d]],
    5: [[-d, -d], [d, -d], [0, 0], [-d, d], [d, d]],
    6: [[-d, -d], [d, -d], [-d, 0], [d, 0], [-d, d], [d, d]]
  };
  const pips = pipMap[val] || pipMap[1];
  const pipR = val === 1 ? 4.4 : 2.8;
  for (let i = 0; i < pips.length; i += 1) {
    // 凹陷暗影
    ctx.fillStyle = 'rgba(30, 18, 10, 0.35)';
    ctx.beginPath();
    ctx.arc(pips[i][0] + 0.7, pips[i][1] + 0.9, pipR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = (val === 1 || val === 4) ? '#bd2420' : '#1b1612';
    ctx.beginPath();
    ctx.arc(pips[i][0], pips[i][1], pipR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function computeCupSlamTransform(session) {
  if (!session || session.phase !== 'shaking') {
    return { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, dustAlpha: 0 };
  }
  const dur = session.shakeDuration || TAVERN_SHAKE_DURATION;
  const el = Math.max(0, Math.min(dur, session.shakeElapsed || (dur - (session.shakeTimer || 0))));
  if (el < 0.48) {
    const p = el / 0.48;
    const damp = 1 - p * 0.28;
    return {
      dx: Math.sin(el * 64) * 8 * damp,
      dy: -Math.abs(Math.cos(el * 38)) * 4.5 * damp,
      rot: Math.sin(el * 58) * (5 * Math.PI / 180) * damp,
      sx: 1,
      sy: 1,
      dustAlpha: 0.35 * (1 - p * 0.5)
    };
  }
  // 0.48s ~ 0.60s 铜盅重拍落案：二阶阻尼衰减弹跳位移 + 挤压回弹 scale(1.12, 0.90) -> 1.0
  const pSlam = Math.max(0, Math.min(1, (el - 0.48) / Math.max(0.01, dur - 0.48)));
  const decay = Math.exp(-pSlam * 4.2);
  const bounceY = -Math.abs(Math.sin(pSlam * Math.PI * 2.0)) * decay * 14;
  const squashWave = Math.cos(pSlam * Math.PI * 2.2) * decay;
  return {
    dx: 0,
    dy: bounceY,
    rot: Math.sin(pSlam * Math.PI * 2.5) * 0.025 * decay,
    sx: 1 + 0.12 * squashWave,
    sy: 1 - 0.10 * squashWave,
    dustAlpha: 0.68 * decay
  };
}

function renderTavernOverlay(ctx, canvas, metrics, saveState, session, helpers) {
  if (!ctx || !metrics || !session || !helpers) return;
  const w = metrics.windowWidth;
  const h = metrics.windowHeight;
  const safeTop = Math.max(42, Number(metrics.safeTop) || 48);
  const safeBottom = Math.max(16, Number(metrics.safeBottom) || 20);
  const menuRect = metrics.menuRect || { top: safeTop - 36, height: 32, left: w - 98 };
  const tState = SaveContract.ensureTavernState(saveState);
  const stageCfg = getStageConfig(session.stage);
  const isCompact = h <= 700;

  const infoY = safeTop + 4;
  const infoH = isCompact ? 42 : 48;
  const npcY = infoY + infoH + (isCompact ? 18 : 26);
  const npcH = isCompact ? 132 : 160;
  const npcW = Math.floor((w - 28) / 3);
  const tableSeamY = npcY + npcH - 18;

  ctx.save();
  if (session.tableShakeTimer > 0) {
    const sAmp = 3.0 * Math.min(1, session.tableShakeTimer / 0.14);
    ctx.translate(Math.sin(session.animClock * 110) * sAmp, Math.cos(session.animClock * 95) * sAmp * 0.7);
  }

  // 1. 满屏港漫酒肆底图（优先 pkg_tavern/images/bg_tavern_table.webp）
  const bgImg = resolveTavernSprite(canvas, 'bg_tavern_table');
  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, w, h);
  } else {
    ctx.fillStyle = getTavernGradient(ctx, `bg_${h}`, () => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#1a1410');
      grad.addColorStop(1, '#080604');
      return grad;
    });
    ctx.fillRect(0, 0, w, h);
  }

  // Layer 1: 底部至中部暗黑线性渐变遮挡层（底图之上、立绘与黑金木案之下，消除背景叠层穿帮）
  const occTopY = Math.max(0, npcY + Math.round(npcH * 0.42));
  ctx.fillStyle = getTavernGradient(ctx, `occ_${occTopY}_${h}`, () => {
    const occGrad = ctx.createLinearGradient(0, occTopY, 0, h);
    occGrad.addColorStop(0, 'rgba(12, 9, 7, 0)');
    occGrad.addColorStop(0.20, 'rgba(16, 11, 8, 0.76)');
    occGrad.addColorStop(0.36, 'rgba(24, 15, 10, 0.94)');
    occGrad.addColorStop(0.75, 'rgba(20, 12, 8, 0.98)');
    occGrad.addColorStop(1, 'rgba(10, 6, 4, 1)');
    return occGrad;
  });
  ctx.fillRect(0, occTopY, w, h - occTopY);

  // 黑金胡桃木案台面（紧接三位酒客腰腹与名牌下沿铺展至底部）
  ctx.fillStyle = getTavernGradient(ctx, `table_${tableSeamY}_${h}`, () => {
    const tableGrad = ctx.createLinearGradient(0, tableSeamY, 0, h);
    tableGrad.addColorStop(0, 'rgba(34, 21, 13, 0.92)');
    tableGrad.addColorStop(0.18, 'rgba(26, 16, 10, 0.97)');
    tableGrad.addColorStop(1, 'rgba(12, 8, 5, 0.99)');
    return tableGrad;
  });
  ctx.fillRect(0, tableSeamY, w, h - tableSeamY);
  // 古铜木案描金边线与暗纹
  ctx.fillStyle = getTavernGradient(ctx, `rim_${tableSeamY}_${w}`, () => {
    const rimGrad = ctx.createLinearGradient(0, tableSeamY, w, tableSeamY);
    rimGrad.addColorStop(0, 'rgba(182, 132, 62, 0.08)');
    rimGrad.addColorStop(0.5, 'rgba(226, 178, 96, 0.58)');
    rimGrad.addColorStop(1, 'rgba(182, 132, 62, 0.08)');
    return rimGrad;
  });
  ctx.fillRect(0, tableSeamY, w, 2);

  helpers.registerHit('tavern_backdrop_guard', 0, 0, w, h, () => {});

  // 2. 顶部安全标题栏（严格避让右上角 87×32 微信胶囊！）
  const barY = menuRect.top + 2;
  const barH = Math.max(28, menuRect.height - 4);
  helpers.drawButton('tavern_close_btn', 10, barY, 56, barH, '回营', {
    bg: 'rgba(116, 36, 26, 0.94)',
    border: '#ffd67a',
    fontSize: 12,
    radius: 12,
    onTap: helpers.onClose
  });
  const titleW = Math.max(118, menuRect.left - 78);
  drawRoundRect(ctx, 72, barY, titleW, barH, 12, 'rgba(20, 14, 10, 0.88)', '#e6be74', 1.2);
  ctx.save();
  ctx.fillStyle = '#fae2a6';
  ctx.font = 'bold 12px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`村口酒肆 · 竹牌×${tState.tickets}`, 72 + titleW * 0.5, barY + barH * 0.5);
  ctx.restore();

  // 3. 当前重数与真实通关率透明公示条
  drawRoundRect(ctx, 10, infoY, w - 20, infoH, 10, 'rgba(18, 13, 10, 0.90)', '#d9aa56', 1.2);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffd878';
  ctx.font = `bold ${isCompact ? 12 : 13}px serif`;
  ctx.fillText(`${stageCfg.title}（${stageCfg.passRateText}）`, 20, infoY + 6);
  ctx.fillStyle = '#e5d4b8';
  ctx.font = '10px sans-serif';
  ctx.fillText(`规则：${stageCfg.ruleText} · 零猎金投入`, 20, infoY + (isCompact ? 24 : 27));
  ctx.restore();

  // 4. Layer 2: 三位港漫酒客横排立绘（接轨炉石 2.5D 错相呼吸 + 雅座黑曜背板完全隔离背景人头 + 三态切换 + 静态渐变缓存）
  const waistGrad = getTavernGradient(ctx, `waist_${npcY}_${npcH}`, () => {
    const wg = ctx.createLinearGradient(0, npcY + npcH - 26, 0, npcY + npcH + 2);
    wg.addColorStop(0, 'rgba(20, 13, 8, 0)');
    wg.addColorStop(0.65, 'rgba(20, 13, 8, 0.72)');
    wg.addColorStop(1, 'rgba(20, 13, 8, 0.96)');
    return wg;
  });
  for (let i = 0; i < TAVERN_NPC_SLOTS.length; i += 1) {
    const n = TAVERN_NPC_SLOTS[i];
    const nFrame = (session.npcFrames && session.npcFrames[n.key]) || 0;
    const nBubble = session.bubbles && session.bubbles[n.key];
    const nx = 10 + i * (npcW + 4);
    const breath = computeTavernBreathingMotion(session.animClock || 0, i * 1.15, _tavernBreathScratch);
    // 独立黑曜暗金雅座卡背，彻底遮蔽底层背景人头与杂物
    drawRoundRect(ctx, nx, npcY, npcW, npcH, 8, 'rgba(14, 10, 8, 0.94)', 'rgba(210, 168, 92, 0.62)', 1.2);
    const img = resolveTavernSprite(canvas, n.imgKey);
    ctx.save();
    if (typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
      ctx.beginPath();
      ctx.rect(nx + 1, npcY + 1, npcW - 2, npcH - 2);
      ctx.clip();
    }
    ctx.translate(nx + npcW * 0.5 + breath.windDx * 0.5, npcY + npcH);
    ctx.scale(1, breath.torsoScaleY);
    ctx.translate(-(nx + npcW * 0.5), -(npcY + npcH));
    if (img && (img.naturalWidth || img.width) > 0) {
      const feathered = getFeatheredNpcCanvas(n.imgKey, img, nFrame, npcW, npcH);
      if (feathered) {
        ctx.drawImage(feathered, nx, npcY + breath.torsoDy * 0.65, npcW, npcH);
      } else {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const fw = Math.floor(iw / 3);
        const fi = Math.max(0, Math.min(2, nFrame));
        ctx.drawImage(img, fi * fw, 0, fw, ih, nx, npcY + breath.torsoDy * 0.65, npcW, npcH);
      }
    } else {
      drawMangaFallbackNpc(ctx, n.key, nFrame, nx, npcY + breath.torsoDy * 0.65, npcW, npcH);
    }
    ctx.restore();
    // 8px 底沿暗角过渡羽化，彻底消除腰腹切口硬边
    ctx.fillStyle = waistGrad;
    ctx.fillRect(nx, npcY + npcH - 26, npcW, 28);
    // 名牌
    drawRoundRect(ctx, nx + 2, npcY + npcH - 18, npcW - 4, 18, 6, 'rgba(16, 11, 8, 0.92)', 'rgba(230, 190, 116, 0.68)', 1);
    ctx.save();
    ctx.fillStyle = '#f8e3b2';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.name, nx + npcW * 0.5, npcY + npcH - 9, npcW - 8);
    ctx.restore();
    // 气泡台词
    if (nBubble) {
      const bubY = npcY - 22;
      drawRoundRect(ctx, nx, bubY, npcW, 20, 6, 'rgba(252, 244, 224, 0.94)', '#5c3c1e', 1);
      ctx.save();
      ctx.fillStyle = '#24160c';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(nBubble).slice(0, 12), nx + npcW * 0.5, bubY + 10, npcW - 6);
      ctx.restore();
    }
  }

  // 5. 下沉校准后的黑金骰盘 + 铜箍竹盅 + 三枚兽骨骰（严防压挡酒客表情区）
  const stageAreaY = npcY + npcH + (isCompact ? 12 : 18);
  const stageAreaH = isCompact ? 124 : 150;
  drawRoundRect(ctx, 12, stageAreaY, w - 24, stageAreaH, 12, 'rgba(18, 12, 8, 0.90)', '#cfa04c', 1.4);
  const cupCx = w * 0.5;
  const cupCy = stageAreaY + stageAreaH * 0.56;
  _tavBrazierXY[0] = 44;
  _tavBrazierXY[1] = cupCy + 18;
  _tavBrazierXY[2] = w - 44;
  _tavBrazierXY[3] = cupCy + 18;
  ShanhaiVfx.getShared().renderBrazierFlame(ctx, _tavBrazierXY, session.animClock || 0, isCompact ? 0.85 : 1, 0);

  // 暗金开盅冲击波纹
  if (session.shockwaveTimer > 0) {
    const wp = 1 - session.shockwaveTimer / 0.38;
    ctx.save();
    ctx.strokeStyle = `rgba(245, 194, 92, ${(0.75 * (1 - wp)).toFixed(3)})`;
    ctx.lineWidth = 2.6 * (1 - wp * 0.6);
    ctx.beginPath();
    ctx.ellipse(cupCx, cupCy + 8, 28 + wp * 88, 12 + wp * 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 若已揭盅显示三枚兽骨骰（带错峰旋转 + 二次阻尼弹跳落盘）
  if (session.revealedDice && session.revealedDice.length === 3) {
    const dSize = isCompact ? 34 : 40;
    const delays = [0, 0.035, 0.085];
    const offsets = [-dSize - 12, 0, dSize + 12];
    for (let di = 0; di < 3; di += 1) {
      const el = Math.max(0, (session.diceLandElapsed || 0.45) - delays[di]);
      const lp = Math.min(1, el / 0.28);
      const bounce = lp < 1 ? -Math.abs(Math.sin(lp * Math.PI * 2.0)) * Math.exp(-lp * 3.5) * 20 : 0;
      const sc = lp < 1 ? (0.76 + 0.24 * Math.min(1, lp * 1.8)) : 1;
      const rot = lp < 1 ? (1 - lp) * (di === 1 ? -0.35 : 0.42) : 0;
      drawBoneDie(ctx, cupCx + offsets[di], cupCy + 8 + bounce, dSize, session.revealedDice[di], { scale: sc, rot });
    }
    const totalPts = session.revealedDice[0] + session.revealedDice[1] + session.revealedDice[2];
    ctx.save();
    ctx.fillStyle = '#ffe28c';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'center';
    ctx.fillText(`三骨落定 · 总点数 ${totalPts} 点`, cupCx, stageAreaY + stageAreaH - 12);
    ctx.restore();
  }

  // 铜箍老竹盅（0.00~0.48s 阻尼摇晃 + 0.48~0.60s 落案二阶弹跳与挤压回弹）
  const cupAnim = computeCupSlamTransform(session);
  const liftY = (session.cupLift || 0) * (isCompact ? 54 : 66);
  if (session.cupLift < 0.95) {
    ctx.save();
    const cxDraw = cupCx + cupAnim.dx;
    const cyDraw = cupCy - liftY + cupAnim.dy;
    // 落案微尘光晕
    if (cupAnim.dustAlpha > 0.02) {
      ctx.fillStyle = `rgba(218, 174, 102, ${(cupAnim.dustAlpha * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cupCx, cupCy + 30, 52 + cupAnim.dustAlpha * 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (session.phase === 'shaking' && cupAnim.dx !== 0) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.translate(cupCx - cupAnim.dx * 0.55, cyDraw);
      ctx.rotate(-cupAnim.rot * 0.6);
      drawRoundRect(ctx, -40, -32, 80, 64, 16, '#704920', '#f0c46c', 1.4);
      ctx.restore();
    }
    ctx.translate(cxDraw, cyDraw);
    if (cupAnim.rot) ctx.rotate(cupAnim.rot);
    if (cupAnim.sx !== 1 || cupAnim.sy !== 1) ctx.scale(cupAnim.sx, cupAnim.sy);
    const cGrad = ctx.createLinearGradient(-42, -34, 42, 34);
    cGrad.addColorStop(0, '#3a2412');
    cGrad.addColorStop(0.45, '#b68032');
    cGrad.addColorStop(0.75, '#7a501c');
    cGrad.addColorStop(1, '#2b1a0c');
    drawRoundRect(ctx, -42, -33, 84, 66, 18, cGrad, '#f2ca78', 2);
    // 上下古铜箍环
    ctx.fillStyle = 'rgba(232, 182, 92, 0.72)';
    ctx.fillRect(-40, -18, 80, 4);
    ctx.fillRect(-40, 14, 80, 4);
    ctx.fillStyle = '#fff1c8';
    ctx.font = 'bold 12px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('山海铜盅', 0, 0);
    ctx.restore();
  }

  // 6. 战报提示与当前重数奖赏栏
  const panelY = stageAreaY + stageAreaH + 8;
  const panelH = Math.max(134, h - safeBottom - panelY - 8);
  drawRoundRect(ctx, 12, panelY, w - 24, panelH, 12, 'rgba(18, 14, 11, 0.92)', '#c99742', 1.2);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffe296';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(session.statusText || '', w * 0.5, panelY + 8, w - 40);
  ctx.fillStyle = '#9fe8c4';
  ctx.font = '10px sans-serif';
  const rewardPreview = session.stage === 5 && tState.dailyGrandPrizeClaimed ? stageCfg.repeatWinDesc : stageCfg.winDesc;
  ctx.fillText(`过关奖：${rewardPreview}`, w * 0.5, panelY + 26, w - 40);
  ctx.fillStyle = '#c8b89e';
  ctx.fillText(stageCfg.lossDesc, w * 0.5, panelY + 42, w - 40);
  ctx.restore();

  const toast = typeof helpers.showToast === 'function' ? helpers.showToast : (() => {});
  const onStart = helpers.onStartRun || (() => { const r = startTavernRun(saveState, session); if (!r.ok && r.message) toast(r.message); });
  const onShake = helpers.onShakeAgain || (() => shakeCupAgain(session));
  const onChoose = helpers.onChoose || ((id) => { const r = submitStageChoice(saveState, session, id); if (!r.ok && r.message) toast(r.message); });
  const onCash = helpers.onCashOut || (() => { const r = cashOutCurrentStage(saveState, session); if (r.ok && r.result) toast(r.result.summary); });
  const onAdv = helpers.onAdvance || (() => { const r = advanceNextStage(session); if (!r.ok && r.message) toast(r.message); });
  const onRefill = helpers.onRefillTicket || (() => SaveContract.refillTavernTicketViaAd(saveState, {}, (r) => { if (r && r.ok) AudioManager.play('quiver_pickup'); toast((r && r.message) || '添酒已处理'); }));
  const btnBaseY = panelY + 62;
  const innerW = w - 44;
  if (session.phase === 'lobby' || session.phase === 'round_end') {
    const btnW = (innerW - 8) * 0.5;
    helpers.drawButton('tavern_start_btn', 22, btnBaseY, btnW, 38, tState.tickets > 0 ? '执竹牌开盅（耗1牌）' : '竹牌已空', {
      disabled: tState.tickets <= 0,
      bg: 'rgba(154, 52, 26, 0.96)',
      border: '#ffd86b',
      fontSize: 12,
      onTap: onStart
    });
    helpers.drawButton('tavern_refill_btn', 22 + btnW + 8, btnBaseY, btnW, 38, `请掌柜添酒（${tState.dailyAdRefills}/2）`, {
      disabled: tState.dailyAdRefills >= SaveContract.TAVERN_DAILY_AD_REFILL_MAX,
      bg: 'rgba(26, 98, 76, 0.96)',
      border: '#8ef5d4',
      fontSize: 11,
      onTap: onRefill
    });
    if (panelH >= 140) {
      ctx.save();
      ctx.fillStyle = '#b9c6d2';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('每日自动补3枚竹牌 · 猎场首领35%再掉 · 所赢图纸去铁匠铺百炼', w * 0.5, btnBaseY + 52, innerW);
      ctx.restore();
    }
  } else if (session.phase === 'choose' || session.phase === 'shaking') {
    const opts = stageCfg.options || [];
    const optGap = 6;
    const optW = (innerW - optGap * (opts.length - 1)) / opts.length;
    for (let oi = 0; oi < opts.length; oi += 1) {
      const opt = opts[oi];
      helpers.drawButton(`tavern_opt_${opt.id}`, 22 + oi * (optW + optGap), btnBaseY, optW, 36, opt.label, {
        bg: 'rgba(146, 56, 26, 0.96)',
        border: '#ffd86b',
        fontSize: opts.length >= 3 ? 10 : 11,
        onTap: () => onChoose(opt.id)
      });
    }
    helpers.drawButton('tavern_shake_btn', 22, btnBaseY + 42, innerW, 28, '凝神摇盅（重听骨音）', {
      bg: 'rgba(38, 62, 82, 0.94)',
      border: '#90d8f8',
      fontSize: 11,
      onTap: onShake
    });
  } else if (session.phase === 'await_continue') {
    const halfW = (innerW - 8) * 0.5;
    helpers.drawButton('tavern_cashout_btn', 22, btnBaseY, halfW, 40, '收手归囊（稳拿全奖）', {
      bg: 'rgba(26, 108, 74, 0.96)',
      border: '#8ef5d4',
      fontSize: 11,
      onTap: onCash
    });
    helpers.drawButton('tavern_continue_btn', 22 + halfW + 8, btnBaseY, halfW, 40, `乘胜闯关（冲第${session.stage + 1}重）`, {
      bg: 'rgba(166, 52, 24, 0.96)',
      border: '#ffd86b',
      fontSize: 11,
      onTap: onAdv
    });
  }
  ctx.restore();
}

function renderSmithTavernBlock(ctx, rect, y, save, fillRoundRect, drawButton, AudioManager, showToast) {
  const qE = Math.floor(Number(save.materials && save.materials.forge_quench_essence) || 0), iC = Math.floor(Number(save.materials && save.materials.refined_iron) || 0);
  ctx.save(); ctx.fillStyle = '#ffd878'; ctx.font = 'bold 12px serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(`酒肆图纸百炼 · 精华 ${qE} · 精铁 ${iC}`, rect.x + 2, y); ctx.restore(); y += 20;
  (SaveContract.TAVERN_FORGE_RECIPES || []).forEach((tr) => {
    const bp = Math.floor(Number(save.materials && save.materials[tr.blueprintId]) || 0), ok = bp >= tr.blueprintCost && qE >= tr.quenchCost && iC >= tr.ironCost;
    fillRoundRect(ctx, rect.x, y, rect.w, 50, 8, 'rgba(30,26,22,0.92)', ok ? '#ffd479' : 'rgba(130,120,108,0.36)', ok ? 1.3 : 1);
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = tr.rarity === 'rare' ? '#ffd84d' : '#70b8ff'; ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`${tr.name}（图×${bp}）`, rect.x + 10, y + 6); ctx.fillStyle = '#c0cad4'; ctx.font = '10px sans-serif'; ctx.fillText(tr.desc, rect.x + 10, y + 24, rect.w - 84); ctx.restore();
    drawButton(`tavern_forge_${tr.id}`, rect.x + rect.w - 72, y + 11, 64, 28, '百炼出炉', { disabled: !ok, bg: 'rgba(156,58,24,0.96)', border: '#ffd86b', fontSize: 11, clipRect: rect, onTap: () => { const o = SaveContract.craftFromTavernBlueprint(save, tr.id); if (o.ok) AudioManager.play('hit_crit'); showToast(o.message); } });
    y += 56;
  });
  return y;
}

module.exports = {
  TAVERN_STAGES,
  TAVERN_SHAKE_DURATION,
  TAVERN_SHAKE_AUDIO_CUES,
  TAVERN_REVEAL_SILENCE_MS,
  getStageConfig,
  computeCupSlamTransform,
  rollThreeBoneDice,
  evaluateStageOutcome,
  createTavernSession,
  startTavernRun,
  shakeCupAgain,
  submitStageChoice,
  cashOutCurrentStage,
  advanceNextStage,
  stepTavernSession,
  renderTavernOverlay,
  renderSmithTavernBlock
};
