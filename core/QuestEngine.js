const DataRegistry = require('./DataRegistry');
const LootEngine = require('./LootEngine');
const CharacterProgression = require('./CharacterProgression');

/**
 * 《山海猎魂录》v2.0 五幕 15 主线宿命任务引擎与九杰三阶段证言管理器
 * 严格幂等发放暗黑式永久角色属性与副业特权，严防重复领奖刷属性
 */

const STORY_STAGE_ORDER = ['stage1_arrival', 'stage2_truth', 'stage3_endgame'];

function getQuestData() {
  return DataRegistry.getQuests() || { acts: [], quests: [], npcTestimonies: {} };
}

function getAllQuests() {
  return getQuestData().quests || [];
}

function createDefaultQuestState() {
  return {
    currentQuestId: 'act1_q1',
    completedIds: [],
    claimedRewardIds: [],
    progress: {},
    unlockedFeatures: {},
    storyStage: 'stage1_arrival',
    lastChoiceByQuest: {},
    introSeenByQuest: {}
  };
}

function ensureQuestState(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return createDefaultQuestState();
  }
  const def = createDefaultQuestState();
  if (!saveState.quests || typeof saveState.quests !== 'object') {
    saveState.quests = def;
  } else {
    const q = saveState.quests;
    if (!Array.isArray(q.completedIds)) q.completedIds = [];
    if (!Array.isArray(q.claimedRewardIds)) q.claimedRewardIds = [];
    if (!q.progress || typeof q.progress !== 'object') q.progress = {};
    if (!q.unlockedFeatures || typeof q.unlockedFeatures !== 'object') q.unlockedFeatures = {};
    if (!q.lastChoiceByQuest || typeof q.lastChoiceByQuest !== 'object') q.lastChoiceByQuest = {};
    if (!q.introSeenByQuest || typeof q.introSeenByQuest !== 'object') q.introSeenByQuest = {};
    if (!STORY_STAGE_ORDER.includes(q.storyStage)) q.storyStage = 'stage1_arrival';
  }
  syncCurrentQuestPointer(saveState);
  return saveState.quests;
}

function syncCurrentQuestPointer(saveState) {
  const qState = saveState.quests;
  const all = getAllQuests();
  let nextId = '';
  for (let i = 0; i < all.length; i += 1) {
    if (!qState.claimedRewardIds.includes(all[i].id)) {
      nextId = all[i].id;
      break;
    }
  }
  qState.currentQuestId = nextId || 'all_cleared';
  if (qState.claimedRewardIds.includes('act4_q3')) {
    qState.storyStage = 'stage3_endgame';
  } else if (qState.claimedRewardIds.includes('act3_q3')) {
    qState.storyStage = 'stage2_truth';
  } else {
    qState.storyStage = 'stage1_arrival';
  }
}

function isFeatureUnlocked(saveState, featureKey) {
  const qState = ensureQuestState(saveState);
  if (qState.unlockedFeatures && qState.unlockedFeatures[featureKey]) {
    return true;
  }
  // 兼容：若已通关通天塔第 10 层或踏入荒神境，自动开放不周劫数契约
  if (featureKey === 'tower_jiedu') {
    if (saveState.tower && saveState.tower.floor10FirstCleared) return true;
    if (CharacterProgression.isDifficultyUnlocked(saveState, 'hell')) return true;
  }
  return false;
}

function getQuestById(questId) {
  const all = getAllQuests();
  return all.find((q) => q.id === questId) || null;
}

function evaluateQuestStatus(saveState, quest) {
  const qState = ensureQuestState(saveState);
  const prog = CharacterProgression.ensureProgressionState(saveState);
  if (qState.claimedRewardIds.includes(quest.id)) {
    return { status: 'claimed', progressCount: quest.targetCount, targetCount: quest.targetCount, canClaim: false };
  }
  const curProgress = Math.max(0, Math.floor(Number(qState.progress[quest.id]) || 0));
  const targetCount = Math.max(1, Math.floor(Number(quest.targetCount) || 1));
  const levelMet = prog.level >= (Number(quest.requiredLevel) || 1);

  // 检查前置顺序：上一任务须已领取（第一个任务除外）
  const all = getAllQuests();
  const idx = all.findIndex((x) => x.id === quest.id);
  const prevClaimed = idx <= 0 ? true : qState.claimedRewardIds.includes(all[idx - 1].id);

  if (!prevClaimed) {
    return { status: 'locked', progressCount: curProgress, targetCount, canClaim: false, levelMet };
  }
  if (curProgress >= targetCount && levelMet) {
    return { status: 'ready_to_claim', progressCount: curProgress, targetCount, canClaim: true, levelMet: true };
  }
  return {
    status: levelMet ? 'active' : 'level_locked',
    progressCount: curProgress,
    targetCount,
    canClaim: false,
    levelMet
  };
}

function getCurrentQuestView(saveState) {
  const qState = ensureQuestState(saveState);
  const all = getAllQuests();
  if (qState.currentQuestId === 'all_cleared') {
    return {
      allCleared: true,
      quest: null,
      act: getQuestData().acts[4] || null,
      status: 'all_cleared',
      completedCount: qState.claimedRewardIds.length,
      totalCount: all.length
    };
  }
  const quest = getQuestById(qState.currentQuestId) || all[0];
  const act = (getQuestData().acts || []).find((a) => a.actId === quest.actId) || null;
  const evalRes = evaluateQuestStatus(saveState, quest);
  const introLines = Array.isArray(quest.introLines) ? quest.introLines : ((quest.dialogue && quest.dialogue.lines) || []);
  const choices = Array.isArray(quest.choices) ? quest.choices : ((quest.dialogue && quest.dialogue.choices) || []);
  const outroLines = Array.isArray(quest.outroLines) ? quest.outroLines : ((quest.dialogue && quest.dialogue.outroLines) || []);
  return {
    allCleared: false,
    quest,
    act,
    status: evalRes.status,
    progressCount: evalRes.progressCount,
    targetCount: evalRes.targetCount,
    canClaim: evalRes.canClaim,
    levelMet: evalRes.levelMet,
    introLines,
    choices,
    outroLines,
    introSeen: Boolean(qState.introSeenByQuest && qState.introSeenByQuest[quest.id]),
    completedCount: qState.claimedRewardIds.length,
    totalCount: all.length
  };
}

function getQuestIntroDialog(saveState, questId) {
  const qState = ensureQuestState(saveState);
  const quest = getQuestById(questId || qState.currentQuestId);
  if (!quest) return null;
  const introLines = Array.isArray(quest.introLines) ? quest.introLines.slice() : ((quest.dialogue && quest.dialogue.lines) || []).slice();
  const choices = Array.isArray(quest.choices) ? quest.choices.slice() : ((quest.dialogue && quest.dialogue.choices) || []).slice();
  return {
    questId: quest.id,
    title: quest.title,
    npcId: quest.npcId,
    npcName: quest.npcName,
    introLines,
    choices,
    introSeen: Boolean(qState.introSeenByQuest && qState.introSeenByQuest[quest.id])
  };
}

function markQuestIntroSeen(saveState, questId, choiceIndex) {
  const qState = ensureQuestState(saveState);
  const quest = getQuestById(questId || qState.currentQuestId);
  if (!quest) return { ok: false, message: '未找到该主线任务' };
  qState.introSeenByQuest[quest.id] = true;
  const choices = Array.isArray(quest.choices) ? quest.choices : ((quest.dialogue && quest.dialogue.choices) || []);
  const idx = choiceIndex !== undefined ? Math.max(0, Math.floor(Number(choiceIndex) || 0)) : -1;
  const picked = idx >= 0 ? (choices[idx] || choices[0] || null) : null;
  if (picked) {
    qState.lastChoiceByQuest[quest.id] = picked.id;
  }
  return {
    ok: true,
    questId: quest.id,
    introSeen: true,
    choice: picked,
    reply: picked ? picked.reply : quest.objectiveText
  };
}

function getQuestListView(saveState) {
  ensureQuestState(saveState);
  const all = getAllQuests();
  return all.map((q) => {
    const ev = evaluateQuestStatus(saveState, q);
    return Object.assign({}, q, ev);
  });
}

/**
 * 接收猎场、首领战与通天塔真实事件推进主线任务目标
 */
function recordQuestEvent(saveState, eventType, payload) {
  const qState = ensureQuestState(saveState);
  const data = payload || {};
  const all = getAllQuests();
  const newlyReady = [];

  for (let i = 0; i < all.length; i += 1) {
    const q = all[i];
    if (qState.claimedRewardIds.includes(q.id)) continue;
    const prevCount = Math.floor(Number(qState.progress[q.id]) || 0);
    let nextCount = prevCount;

    if (q.targetType === 'hunt_act' && eventType === 'hunt_complete') {
      if (data.actId === q.targetKey) {
        nextCount += 1;
      }
    } else if (q.targetType === 'hunt_kills' && eventType === 'hunt_complete') {
      if (data.actId === q.targetKey) {
        nextCount += Math.max(1, Math.floor(Number(data.kills) || 1));
      }
    } else if (q.targetType === 'defeat_boss') {
      const bossIds = Array.isArray(data.defeatedBossIds) ? data.defeatedBossIds : (data.bossId ? [data.bossId] : []);
      if (bossIds.includes(q.targetKey) || (q.targetKey === 'taotie_world_boss' && bossIds.includes('boss_taotie'))) {
        nextCount += 1;
      }
    } else if (q.targetType === 'hunt_realm' && (eventType === 'hunt_complete' || eventType === 'tower_floor_cleared')) {
      if (data.difficulty === q.targetKey || (q.targetKey === 'hell' && eventType === 'tower_floor_cleared')) {
        nextCount += 1;
      }
    } else if (q.targetType === 'hunt_realm_boss' && (eventType === 'hunt_complete' || eventType === 'tower_floor_cleared')) {
      const defeatedAnyBoss = Boolean(data.bossDefeated || (Array.isArray(data.defeatedBossIds) && data.defeatedBossIds.length > 0));
      if (((data.difficulty === q.targetKey || data.difficulty === 'hell') && defeatedAnyBoss) || ((q.targetKey === 'hell' || q.targetKey === 'nightmare') && eventType === 'tower_floor_cleared')) {
        nextCount += 1;
      }
    } else if (q.targetType === 'hunt_realm_kills' && eventType === 'hunt_complete') {
      if (data.difficulty === q.targetKey) {
        nextCount += Math.max(1, Math.floor(Number(data.kills) || 1));
      }
    } else if (q.targetType === 'elemental_pierce_hell' && (eventType === 'elemental_pierce_kill' || eventType === 'hunt_complete')) {
      if ((data.difficulty === 'nightmare' || data.difficulty === 'hell') && (data.defeatedTorsoImmuneElite || data.usedElementalCoating)) {
        nextCount += 1;
      }
    } else if (q.targetType === 'tower_floor10_clear' && eventType === 'tower_floor_cleared') {
      if (Number(data.floor) >= 10 && data.cleared !== false) {
        nextCount += 1;
      }
    }

    if (nextCount > prevCount) {
      qState.progress[q.id] = Math.min(q.targetCount, nextCount);
      if (qState.progress[q.id] >= q.targetCount) {
        if (!qState.completedIds.includes(q.id)) {
          qState.completedIds.push(q.id);
        }
        newlyReady.push(q.id);
      }
    }
  }

  return { newlyReady };
}

/**
 * 原子且严格幂等领取主线任务奖励（严防重复刷永久潜能/气血/全抗）
 */
function claimQuestReward(saveState, questId, choiceIndex, options) {
  const opts = options || {};
  const qState = ensureQuestState(saveState);
  const prog = CharacterProgression.ensureProgressionState(saveState);
  const quest = getQuestById(questId);
  if (!quest) {
    return { ok: false, code: 'unknown_quest', message: '未找到该主线任务' };
  }
  if (qState.claimedRewardIds.includes(quest.id)) {
    return { ok: false, code: 'already_claimed', message: '该主线任务奖励已领取，不可重复领赏' };
  }

  const evalRes = evaluateQuestStatus(saveState, quest);
  if (!evalRes.canClaim && !opts.forceComplete) {
    if (!evalRes.levelMet) {
      return { ok: false, code: 'level_unmet', message: `需达到修行${quest.requiredLevel}重方可交卷领赏` };
    }
    return { ok: false, code: 'objective_incomplete', message: `任务尚未达成（${evalRes.progressCount}/${evalRes.targetCount}）` };
  }

  // 记录完成与严格幂等锁
  qState.progress[quest.id] = quest.targetCount;
  if (!qState.completedIds.includes(quest.id)) {
    qState.completedIds.push(quest.id);
  }
  qState.claimedRewardIds.push(quest.id);

  const choices = Array.isArray(quest.choices) ? quest.choices : ((quest.dialogue && quest.dialogue.choices) || []);
  const pickedChoice = choices[Number(choiceIndex) || 0] || choices[0] || null;
  if (pickedChoice) {
    qState.lastChoiceByQuest[quest.id] = pickedChoice.id;
  }
  qState.introSeenByQuest[quest.id] = true;

  const rw = quest.rewards || {};
  const grantedItems = [];

  if (Array.isArray(rw.unlocks)) {
    for (let i = 0; i < rw.unlocks.length; i += 1) {
      qState.unlockedFeatures[rw.unlocks[i]] = true;
    }
  }
  if (rw.unlockRecipe) {
    qState.unlockedFeatures[`recipe_${rw.unlockRecipe}`] = true;
  }
  if (rw.freeRespecCount) {
    const addRespec = Math.max(0, Math.floor(Number(rw.freeRespecCount) || 0));
    prog.freeRespecRemaining = Math.min(3, (Number(prog.freeRespecRemaining) || 0) + addRespec);
  }
  if (rw.arrows) {
    saveState.arrows = (Number(saveState.arrows) || 0) + Number(rw.arrows);
  }
  if (rw.materials && typeof rw.materials === 'object') {
    if (!saveState.materials || typeof saveState.materials !== 'object') {
      saveState.materials = {};
    }
    const mk = Object.keys(rw.materials);
    for (let i = 0; i < mk.length; i += 1) {
      const k = mk[i];
      saveState.materials[k] = (Number(saveState.materials[k]) || 0) + Number(rw.materials[k]);
    }
  }
  if (rw.permanentAttrPoints) {
    const addPts = Math.floor(Number(rw.permanentAttrPoints) || 0);
    const room = Math.max(0, CharacterProgression.MAX_QUEST_PERM_POINTS - prog.permanentQuestPoints);
    const actualAdd = Math.min(addPts, room);
    prog.permanentQuestPoints += actualAdd;
    prog.unspentPoints += actualAdd;
  }
  if (rw.permanentHp) {
    prog.permanentHpBonus += Math.floor(Number(rw.permanentHp) || 0);
  }
  if (rw.permanentResist) {
    prog.permanentResistBonus += Math.floor(Number(rw.permanentResist) || 0);
  }
  if (rw.permanentMf) {
    prog.permanentMfBonus += Math.floor(Number(rw.permanentMf) || 0);
  }
  if (rw.coatingChargeBonusPct) {
    prog.coatingChargeBonusPct = Math.round((prog.coatingChargeBonusPct + Number(rw.coatingChargeBonusPct)) * 100) / 100;
  }
  if (rw.bagCapBonus) {
    prog.bagCapBonus += Math.floor(Number(rw.bagCapBonus) || 0);
  }
  if (rw.charmStashCapBonus) {
    prog.charmStashCapBonus += Math.floor(Number(rw.charmStashCapBonus) || 0);
  }
  if (rw.unlockRealm === 'nightmare') {
    prog.unlockedRealms.nightmare = true;
  }
  if (rw.unlockRealm === 'hell') {
    prog.unlockedRealms.nightmare = true;
    prog.unlockedRealms.hell = true;
  }
  if (rw.unlockTitle) {
    prog.titleUnlocked = true;
    prog.titleName = String(rw.unlockTitle);
  }
  if (rw.charm) {
    if (!saveState.charms || typeof saveState.charms !== 'object') {
      saveState.charms = { smallEquipped: [], largeEquipped: [], stash: [] };
    }
    const charmCopy = Object.assign({}, rw.charm);
    const isSmall = charmCopy.charmType === 'small_charm';
    if (isSmall && saveState.charms.smallEquipped.length < 8) {
      saveState.charms.smallEquipped.push(charmCopy);
    } else if (!isSmall && saveState.charms.largeEquipped.length < 2) {
      saveState.charms.largeEquipped.push(charmCopy);
    } else {
      saveState.charms.stash.unshift(charmCopy);
    }
    grantedItems.push(charmCopy.name);
  }
  if (rw.guaranteedRare) {
    const rareItem = LootEngine.generateEquipmentByRarity('rare', 'nightmare');
    if (!Array.isArray(saveState.bagEquipment)) saveState.bagEquipment = [];
    saveState.bagEquipment.unshift(rareItem);
    grantedItems.push(rareItem.name);
  }
  if (rw.guaranteedLegendary) {
    const legId = rw.guaranteedLegendaryId || 'leg_houyi_sun_bow';
    const legItem = LootEngine.generateEquipmentByRarity('legendary', 'hell', legId);
    if (!Array.isArray(saveState.bagEquipment)) saveState.bagEquipment = [];
    saveState.bagEquipment.unshift(legItem);
    grantedItems.push(legItem.name);
  }
  if (rw.advanceStoryStage && STORY_STAGE_ORDER.includes(rw.advanceStoryStage)) {
    qState.storyStage = rw.advanceStoryStage;
  }

  syncCurrentQuestPointer(saveState);
  CharacterProgression.prepareProgressionSignature(saveState);

  const outroLines = Array.isArray(quest.outroLines)
    ? quest.outroLines.slice()
    : ((quest.dialogue && Array.isArray(quest.dialogue.outroLines)) ? quest.dialogue.outroLines.slice() : []);

  return {
    ok: true,
    questId: quest.id,
    title: quest.title,
    npcId: quest.npcId,
    npcName: quest.npcName,
    outroLines,
    reply: outroLines.length > 0 ? outroLines.join(' ') : (pickedChoice ? pickedChoice.reply : quest.rewardSummary),
    choiceReply: pickedChoice ? pickedChoice.reply : '',
    rewardSummary: quest.rewardSummary,
    grantedItems,
    nextQuestId: qState.currentQuestId,
    storyStage: qState.storyStage,
    message: `主线【${quest.title}】告成！${quest.rewardSummary}`
  };
}

function getNpcTestimony(saveState, npcId) {
  const qState = ensureQuestState(saveState);
  const map = (getQuestData().npcTestimonies) || {};
  const entry = map[npcId];
  if (!entry) {
    return {
      npcId,
      stage: qState.storyStage,
      lines: ['青松村山风渐冷，小友出猎务必珍重。']
    };
  }
  const lines = entry[qState.storyStage] || entry.stage1_arrival || [];
  return {
    npcId,
    stage: qState.storyStage,
    lines
  };
}

module.exports = {
  STORY_STAGE_ORDER,
  createDefaultQuestState,
  ensureQuestState,
  isFeatureUnlocked,
  getAllQuests,
  getQuestById,
  evaluateQuestStatus,
  getCurrentQuestView,
  getQuestIntroDialog,
  markQuestIntroSeen,
  getQuestListView,
  recordQuestEvent,
  claimQuestReward,
  getNpcTestimony
};
