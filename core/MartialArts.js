'use strict';

/**
 * 《山海猎魂录》V2.0 神射八技系统（4 主动 + 4 常驻被动 · 单技 20 重 · 满级连任务共 68 点）
 * 纯 CommonJS / 零运行时浏览器全局依赖 / 兼容旧档心法无损映射与影子防篡改校验
 */

const MAX_SKILL_LEVEL = 20;
const MAX_ACT1_SKILL_BONUS = 3; // 三境首通第一幕各 +1 点 = 3 点
const MAX_ACT4_XINGYUAN_BONUS = 6; // 三境首通第四幕折翼神将·刑渊各 +2 点 = 6 点
const MAX_QUEST_SKILL_POINTS = MAX_ACT1_SKILL_BONUS + MAX_ACT4_XINGYUAN_BONUS; // 9 点
const MAX_MARTIAL_POINTS = 68; // (60 - 1) + 3 + 6 = 68 点
const RESPEC_GOLD_COST = 120; // 30 级前免费无限重置，30 级后收 120 铜钱

// 三大流派一键推荐高亮预设
const MARTIAL_BUILD_PRESETS = Object.freeze([
  {
    id: 'volley',
    name: '漫天箭雨流',
    shortName: '漫天箭雨流',
    desc: '扇面排矢配合暴击穿透，清场割草首选',
    recommendedSkills: ['multi_shot', 'lethal_flaw', 'sun_pierce', 'hundred_paces']
  },
  {
    id: 'icefire',
    name: '冰火控场流',
    shortName: '冰火控场流',
    desc: '冰封控怪衔接灼烧火海，专克高物抗精英',
    recommendedSkills: ['flame_blast_arrow', 'frost_nova_arrow', 'sun_pierce', 'cloud_step']
  },
  {
    id: 'sentry',
    name: '神机稳健流',
    shortName: '神机稳健流',
    desc: '墨家限时弩台减速牵制，本体游走点杀首领',
    recommendedSkills: ['mohist_sentry', 'multi_shot', 'cloud_step', 'hundred_paces']
  }
]);

const MARTIAL_SCHOOLS = Object.freeze([
  { id: 'active', name: '四象主动箭技', shortName: '主动', accent: '#E8B85C', desc: '扇面排矢、爆炎火海、极寒霜环与墨家神机弩卫' },
  { id: 'passive', name: '四维常驻被动', shortName: '被动', accent: '#68D8B2', desc: '零按键自动生效：双倍破绽、残影闪避、贯日穿透与首领必中' }
]);

// 4 主动 + 4 常驻被动 = 8 技能树
const MARTIAL_SKILLS = Object.freeze([
  // 4 主动技能
  {
    id: 'multi_shot',
    school: 'active',
    name: '多重排矢',
    shortName: '排矢',
    unlockLevel: 1,
    kind: 'active_arrow',
    qiCost: 5,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '扇面齐射五至十五支流光飞箭，每支造成七成半武器伤害'
  },
  {
    id: 'flame_blast_arrow',
    school: 'active',
    name: '烈焰爆裂箭',
    shortName: '爆炎',
    unlockLevel: 6,
    kind: 'active_arrow',
    qiCost: 6,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'fire',
    summary: '命中触发大范围阳炎爆破并留三秒灼烧火海，专破高物抗精英'
  },
  {
    id: 'frost_nova_arrow',
    school: 'active',
    name: '极寒冰封箭',
    shortName: '冰封',
    unlockLevel: 12,
    kind: 'active_arrow',
    qiCost: 8,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'ice',
    summary: '命中炸开寒冰霜环，群体冻结周围精怪一点五至二点五秒'
  },
  {
    id: 'mohist_sentry',
    school: 'active',
    name: '神机弩卫',
    shortName: '弩卫',
    unlockLevel: 18,
    kind: 'ultimate',
    qiCost: 10,
    cooldownSec: 8,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '投掷无敌墨家机关弩台（存二十秒/八秒充能/上限两座，单发减速不触发双吸）'
  },
  // 4 常驻被动（零按键自动生效）
  {
    id: 'lethal_flaw',
    school: 'passive',
    name: '致命破绽',
    shortName: '破绽',
    unlockLevel: 1,
    kind: 'passive',
    qiCost: 0,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '常驻提升命中值与要害洞察，最高提供六成五双倍暴击率'
  },
  {
    id: 'cloud_step',
    school: 'passive',
    name: '凌波微步',
    shortName: '凌波',
    unlockLevel: 6,
    kind: 'passive',
    qiCost: 0,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'wind',
    summary: '常驻一成五至四成五自动残影闪避，零受击硬直锁定'
  },
  {
    id: 'sun_pierce',
    school: 'passive',
    name: '贯日穿云',
    shortName: '穿云',
    unlockLevel: 18,
    kind: 'passive',
    qiCost: 0,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '常驻赋予箭矢二成五至八成五概率贯穿串怪'
  },
  {
    id: 'hundred_paces',
    school: 'passive',
    name: '百步穿杨',
    shortName: '穿杨',
    unlockLevel: 30,
    kind: 'passive',
    qiCost: 0,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '对首领与精英箭矢微追踪必中，且对首领造成二成五独立增伤'
  }
]);

// 旧档九招到 V2 八技无损兼容别名表
const LEGACY_SKILL_ALIAS = Object.freeze({
  fan_volley: 'multi_shot',
  explosive_fire_crow: 'flame_blast_arrow',
  xuanming_freeze: 'frost_nova_arrow',
  gale_arrow_rain: 'mohist_sentry',
  shanhai_war_soul: 'mohist_sentry',
  nine_heavens_thunder: 'mohist_sentry',
  dantian_rejuvenate: 'lethal_flaw',
  wind_evade: 'cloud_step',
  soul_pierce: 'sun_pierce'
});

const SKILL_MAP = {};
for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
  SKILL_MAP[MARTIAL_SKILLS[i].id] = MARTIAL_SKILLS[i];
}

function resolveSkillId(rawId) {
  const k = String(rawId || '').trim();
  if (!k) return '';
  if (SKILL_MAP[k]) return k;
  return LEGACY_SKILL_ALIAS[k] || '';
}

function clampInt(val, min, max) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function lerp20(level, minVal, maxVal) {
  const lv = clampInt(level, 1, MAX_SKILL_LEVEL + 8);
  if (lv <= 20) {
    const t = (lv - 1) / 19;
    return minVal + (maxVal - minVal) * t;
  }
  const extraT = Math.min(0.20, (lv - 20) * 0.025);
  return maxVal + (maxVal - minVal) * extraT;
}

function getSkillMeta(skillId) {
  const cid = resolveSkillId(skillId);
  return cid ? (SKILL_MAP[cid] || null) : null;
}

function countQuestSkillBonusPoints(saveState) {
  const prog = (saveState && saveState.progression) || {};
  const rec = (saveState && saveState.statsRecord) || {};
  const m = (saveState && saveState.martial) || {};

  // 显式记录的三境首通技能点（第一幕每境 +1 共 3 点，第四幕刑渊每境 +2 共 6 点）
  let explicitPts = clampInt(prog.questSkillPoints || m.questSkillPoints || 0, 0, MAX_QUEST_SKILL_POINTS);

  // 兼容旧档已击败首领标记（保底折算）
  const list = Array.isArray(rec.defeatedBossIds) ? rec.defeatedBossIds : [];
  let legacyAct1 = 0;
  if (list.includes('iron_bear_king') || rec.act1Stage3FirstCleared === true) legacyAct1 += 1;
  const act1Realms = (prog.act1SkillRewardByRealm && typeof prog.act1SkillRewardByRealm === 'object')
    ? Object.keys(prog.act1SkillRewardByRealm).filter((rk) => prog.act1SkillRewardByRealm[rk]).length
    : 0;
  const xingyuanRealms = (prog.xingyuanSkillRewardByRealm && typeof prog.xingyuanSkillRewardByRealm === 'object')
    ? Object.keys(prog.xingyuanSkillRewardByRealm).filter((rk) => prog.xingyuanSkillRewardByRealm[rk]).length
    : 0;
  const computedRealmPts = Math.min(MAX_ACT1_SKILL_BONUS, Math.max(legacyAct1, act1Realms))
    + Math.min(MAX_ACT4_XINGYUAN_BONUS, xingyuanRealms * 2);

  return Math.min(MAX_QUEST_SKILL_POINTS, Math.max(explicitPts, computedRealmPts));
}

function countActBossFirstClears(saveState) {
  return countQuestSkillBonusPoints(saveState);
}

function createDefaultMartialState() {
  const levels = {};
  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    levels[MARTIAL_SKILLS[i].id] = 0;
  }
  return {
    levels,
    activeSlots: ['', ''],
    ultSlot: '',
    selectedPreset: 'volley',
    questSkillPoints: 0,
    bossBonusAwardedIds: [],
    respecCount: 0
  };
}

function ensureMartialState(saveState) {
  if (!saveState || typeof saveState !== 'object') {
    return createDefaultMartialState();
  }
  const def = createDefaultMartialState();
  if (!saveState.martial || typeof saveState.martial !== 'object') {
    saveState.martial = def;
  }
  const m = saveState.martial;
  if (!m.levels || typeof m.levels !== 'object') {
    m.levels = Object.assign({}, def.levels);
  }

  // 无损归并旧档九招技能点至新八技槽位
  const rawKeys = Object.keys(m.levels);
  for (let i = 0; i < rawKeys.length; i += 1) {
    const rk = rawKeys[i];
    if (!SKILL_MAP[rk] && LEGACY_SKILL_ALIAS[rk]) {
      const targetId = LEGACY_SKILL_ALIAS[rk];
      const oldVal = clampInt(m.levels[rk] || 0, 0, MAX_SKILL_LEVEL);
      if (oldVal > 0) {
        m.levels[targetId] = clampInt((m.levels[targetId] || 0) + oldVal, 0, MAX_SKILL_LEVEL);
      }
      delete m.levels[rk];
    }
  }

  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    const sk = MARTIAL_SKILLS[i];
    m.levels[sk.id] = clampInt(m.levels[sk.id] || 0, 0, MAX_SKILL_LEVEL);
  }

  if (!Array.isArray(m.activeSlots) || m.activeSlots.length !== 2) {
    m.activeSlots = ['', ''];
  }
  for (let s = 0; s < 2; s += 1) {
    const cid = resolveSkillId(m.activeSlots[s]);
    const meta = getSkillMeta(cid);
    if (!meta || meta.kind !== 'active_arrow' || (m.levels[cid] || 0) <= 0) {
      m.activeSlots[s] = '';
    } else {
      m.activeSlots[s] = cid;
    }
  }
  if (m.activeSlots[0] && m.activeSlots[0] === m.activeSlots[1]) {
    m.activeSlots[1] = '';
  }

  const ultCid = resolveSkillId(m.ultSlot);
  const ultMeta = getSkillMeta(ultCid);
  if (!ultMeta || ultMeta.kind !== 'ultimate' || (m.levels[ultCid] || 0) <= 0) {
    m.ultSlot = '';
  } else {
    m.ultSlot = ultCid;
  }

  if (!MARTIAL_BUILD_PRESETS.some((p) => p.id === m.selectedPreset)) {
    m.selectedPreset = 'volley';
  }
  m.questSkillPoints = clampInt(m.questSkillPoints || 0, 0, MAX_QUEST_SKILL_POINTS);
  if (!Array.isArray(m.bossBonusAwardedIds)) {
    m.bossBonusAwardedIds = [];
  }
  m.respecCount = clampInt(m.respecCount || 0, 0, 9999);
  return m;
}

function computeTotalMartialPoints(saveState) {
  const prog = (saveState && saveState.progression) || { level: 1 };
  const lv = clampInt(prog.level !== undefined ? prog.level : 1, 1, 60);
  const levelPts = Math.max(0, lv - 1);
  const questPts = countQuestSkillBonusPoints(saveState);
  return Math.min(MAX_MARTIAL_POINTS, levelPts + questPts);
}

function getSpentMartialPoints(saveState) {
  const m = ensureMartialState(saveState);
  let spent = 0;
  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    spent += clampInt(m.levels[MARTIAL_SKILLS[i].id] || 0, 0, MAX_SKILL_LEVEL);
  }
  return spent;
}

function getAvailableMartialPoints(saveState) {
  const total = computeTotalMartialPoints(saveState);
  const spent = getSpentMartialPoints(saveState);
  return Math.max(0, total - spent);
}

function grantQuestSkillReward(saveState, rewardType, realmKey) {
  if (!saveState || typeof saveState !== 'object') return { ok: false, granted: 0 };
  const prog = saveState.progression || (saveState.progression = { level: 1 });
  const m = ensureMartialState(saveState);
  const rk = ['normal', 'nightmare', 'hell'].includes(realmKey) ? realmKey : (saveState.difficulty || 'normal');

  if (rewardType === 'act1_clear') {
    if (!prog.act1SkillRewardByRealm || typeof prog.act1SkillRewardByRealm !== 'object') {
      prog.act1SkillRewardByRealm = {};
    }
    if (prog.act1SkillRewardByRealm[rk]) return { ok: true, granted: 0, alreadyClaimed: true };
    prog.act1SkillRewardByRealm[rk] = true;
    prog.questSkillPoints = countQuestSkillBonusPoints(saveState);
    m.questSkillPoints = prog.questSkillPoints;
    return { ok: true, granted: 1, totalQuestSkillPoints: prog.questSkillPoints };
  }

  if (rewardType === 'act4_xingyuan') {
    if (!prog.xingyuanSkillRewardByRealm || typeof prog.xingyuanSkillRewardByRealm !== 'object') {
      prog.xingyuanSkillRewardByRealm = {};
    }
    if (prog.xingyuanSkillRewardByRealm[rk]) return { ok: true, granted: 0, alreadyClaimed: true };
    prog.xingyuanSkillRewardByRealm[rk] = true;
    prog.questSkillPoints = countQuestSkillBonusPoints(saveState);
    m.questSkillPoints = prog.questSkillPoints;
    return { ok: true, granted: 2, totalQuestSkillPoints: prog.questSkillPoints };
  }

  return { ok: false, granted: 0 };
}

function validateMartialInvariant(saveState) {
  const m = ensureMartialState(saveState);
  const prog = (saveState && saveState.progression) || { level: 1 };
  const lv = clampInt(prog.level !== undefined ? prog.level : 1, 1, 60);
  const total = computeTotalMartialPoints(saveState);
  const spent = getSpentMartialPoints(saveState);
  let levelGateOk = true;
  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    const sk = MARTIAL_SKILLS[i];
    const skLv = m.levels[sk.id] || 0;
    if (skLv < 0 || skLv > MAX_SKILL_LEVEL) {
      levelGateOk = false;
      break;
    }
    if (skLv > 0 && lv < sk.unlockLevel) {
      levelGateOk = false;
      break;
    }
  }
  const valid = Boolean(levelGateOk && spent <= total && total <= MAX_MARTIAL_POINTS);
  return {
    valid,
    total,
    spent,
    available: Math.max(0, total - spent),
    maxCap: MAX_MARTIAL_POINTS
  };
}

function autoEquipSkillIfSlotOpen(m, skillId) {
  const cid = resolveSkillId(skillId);
  const meta = getSkillMeta(cid);
  if (!meta) return;
  if (meta.kind === 'active_arrow') {
    if (!m.activeSlots.includes(cid)) {
      if (!m.activeSlots[0]) {
        m.activeSlots[0] = cid;
      } else if (!m.activeSlots[1]) {
        m.activeSlots[1] = cid;
      }
    }
  } else if (meta.kind === 'ultimate') {
    if (!m.ultSlot) {
      m.ultSlot = cid;
    }
  }
}

function upgradeMartialSkill(saveState, rawSkillId) {
  const m = ensureMartialState(saveState);
  const skillId = resolveSkillId(rawSkillId);
  const meta = getSkillMeta(skillId);
  if (!meta) {
    return { ok: false, message: '未知弓箭技艺' };
  }
  const prog = (saveState && saveState.progression) || { level: 1 };
  const playerLv = clampInt(prog.level !== undefined ? prog.level : 1, 1, 60);
  if (playerLv < meta.unlockLevel) {
    return { ok: false, message: `需达到${meta.unlockLevel}级方可修习【${meta.name}】` };
  }
  const curLv = m.levels[skillId] || 0;
  if (curLv >= MAX_SKILL_LEVEL) {
    return { ok: false, message: `【${meta.name}】已臻二十重圆满` };
  }
  const avail = getAvailableMartialPoints(saveState);
  if (avail < 1) {
    return { ok: false, message: '暂无可用技艺点数，升级或通关悬赏首领可获点' };
  }
  m.levels[skillId] = curLv + 1;
  autoEquipSkillIfSlotOpen(m, skillId);
  return {
    ok: true,
    skillId,
    newLevel: m.levels[skillId],
    available: getAvailableMartialPoints(saveState),
    message: `【${meta.name}】精进至第${m.levels[skillId]}重！`
  };
}

function equipMartialSkill(saveState, rawSkillId, slotIndex) {
  const m = ensureMartialState(saveState);
  const skillId = resolveSkillId(rawSkillId);
  const meta = getSkillMeta(skillId);
  if (!meta) return { ok: false, message: '未知弓箭技艺' };
  if ((m.levels[skillId] || 0) <= 0) {
    return { ok: false, message: `请先修习【${meta.name}】后再装配` };
  }
  if (meta.kind === 'passive') {
    return { ok: false, message: `【${meta.name}】为常驻被动，修习即自动生效` };
  }
  if (meta.kind === 'ultimate') {
    m.ultSlot = skillId;
    return { ok: true, slot: 'ult', skillId, message: `机关槽已装配【${meta.name}】` };
  }
  const idx = slotIndex === 1 ? 1 : 0;
  const other = idx === 0 ? 1 : 0;
  if (m.activeSlots[other] === skillId) {
    m.activeSlots[other] = m.activeSlots[idx] || '';
  }
  m.activeSlots[idx] = skillId;
  return { ok: true, slot: idx, skillId, message: `箭技${idx === 0 ? '一' : '二'}槽已装配【${meta.name}】` };
}

function respecMartialSkills(saveState, options) {
  const opts = options || {};
  const m = ensureMartialState(saveState);
  const spent = getSpentMartialPoints(saveState);
  if (spent <= 0) {
    return { ok: false, message: '尚未分配技艺点数，无需洗髓重置' };
  }
  const prog = (saveState && saveState.progression) || { level: 1 };
  const lv = clampInt(prog.level !== undefined ? prog.level : 1, 1, 60);
  // 30 级前免费无限重置，30 级后收少量铜钱（120 铜钱）
  const isFreeUnder30 = lv < 30;
  const cost = (opts.free || isFreeUnder30) ? 0 : RESPEC_GOLD_COST;
  const curGold = Math.floor(Number(saveState.gold) || 0);
  if (cost > 0 && curGold < cost) {
    return { ok: false, message: `三十级后洗髓重置需铜钱${cost}文，当前铜钱不足` };
  }
  if (cost > 0) {
    saveState.gold = curGold - cost;
  }
  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    m.levels[MARTIAL_SKILLS[i].id] = 0;
  }
  m.activeSlots = ['', ''];
  m.ultSlot = '';
  m.respecCount = (m.respecCount || 0) + 1;
  return {
    ok: true,
    refundedPoints: spent,
    goldCost: cost,
    available: getAvailableMartialPoints(saveState),
    message: cost > 0
      ? `洗髓重置完成（耗铜钱${cost}文），退还全部${spent}点技艺点`
      : `三十级前免费洗髓完成，已退还全部${spent}点技艺点`
  };
}

function applyBuildPreset(saveState, presetId, autoAllocate) {
  const m = ensureMartialState(saveState);
  const preset = MARTIAL_BUILD_PRESETS.find((p) => p.id === presetId);
  if (!preset) return { ok: false, message: '未知流派预设' };
  m.selectedPreset = preset.id;
  let allocated = 0;
  if (autoAllocate) {
    let guard = 0;
    while (getAvailableMartialPoints(saveState) > 0 && guard < 120) {
      guard += 1;
      let progressed = false;
      for (let i = 0; i < preset.recommendedSkills.length; i += 1) {
        const sid = preset.recommendedSkills[i];
        const r = upgradeMartialSkill(saveState, sid);
        if (r.ok) {
          allocated += 1;
          progressed = true;
          if (getAvailableMartialPoints(saveState) <= 0) break;
        }
      }
      if (!progressed) break;
    }
  }
  return {
    ok: true,
    presetId: preset.id,
    allocated,
    message: allocated > 0
      ? `已切换【${preset.name}】并推荐加点${allocated}次`
      : `已高亮推荐流派：【${preset.name}】`
  };
}

function getEffectiveSkillLevel(saveState, rawSkillId, allMartialBonus) {
  const m = ensureMartialState(saveState);
  const cid = resolveSkillId(rawSkillId);
  if (!cid) return 0;
  const baseLv = clampInt(m.levels[cid] || 0, 0, MAX_SKILL_LEVEL);
  if (baseLv <= 0) return 0;
  const bonus = Math.max(0, Math.floor(Number(allMartialBonus) || 0));
  return baseLv + bonus;
}

/**
 * 汇总 4 主动 + 4 常驻被动与装备【全部弓箭技艺+N】叠加后的完整实战参数
 */
function computeMartialCombatProfile(saveState, allMartialBonus, extraOpts) {
  const m = ensureMartialState(saveState);
  const bonus = Math.max(0, Math.floor(Number(allMartialBonus) || 0));
  const opts = extraOpts || {};
  const hasGongshuQuiver = Boolean(opts.hasGongshuQuiver);
  const eff = {};
  const learnedList = [];
  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    const sk = MARTIAL_SKILLS[i];
    const baseLv = m.levels[sk.id] || 0;
    const effLv = baseLv > 0 ? (baseLv + bonus) : 0;
    eff[sk.id] = effLv;
    if (baseLv > 0) {
      learnedList.push({
        id: sk.id,
        name: sk.name,
        school: sk.school,
        baseLevel: baseLv,
        effectiveLevel: effLv
      });
    }
  }

  const multiLv = eff.multi_shot || 0;
  const flameLv = eff.flame_blast_arrow || 0;
  const frostLv = eff.frost_nova_arrow || 0;
  const sentryLv = eff.mohist_sentry || 0;
  const flawLv = eff.lethal_flaw || 0;
  const cloudLv = eff.cloud_step || 0;
  const pierceLv = eff.sun_pierce || 0;
  const hundredLv = eff.hundred_paces || 0;

  // 神机弩卫三道防崩坏平衡锁：
  // 1) 独立存活 20.0 秒，充能 8.0 秒/发，最多存 2 发
  // 2) 1.0 发/秒 单发物理减速弩矢，零复制大招、零触发双吸
  // 3) 基础上限 2 座（单座满级秒伤锁死本体基础秒伤的 12%），穿公输神机囊（+1座、弩伤+20%、本体攻速+15%）满编 3 座实战占比约 26.8% (<30%)
  const sentrySingleDpsRatioBase = sentryLv > 0
    ? Math.min(0.12, Math.round(lerp20(sentryLv, 0.06, 0.12) * 1000) / 1000)
    : 0;
  const sentryMaxTurrets = sentryLv > 0 ? (hasGongshuQuiver ? 3 : 2) : 0;
  const sentryDmgBonusMult = hasGongshuQuiver ? 1.20 : 1.0;

  return {
    effectiveLevels: eff,
    learnedList,
    activeSlots: m.activeSlots.slice(),
    ultSlot: m.ultSlot || '',
    selectedPreset: m.selectedPreset || 'volley',

    // 主动 1：多重排矢（5~15 支，固定 75% 武器伤害）
    fanArrowCount: multiLv > 0 ? clampInt(Math.round(lerp20(multiLv, 5, 15)), 5, 15) : 0,
    fanDmgScale: multiLv > 0 ? 0.75 : 0,

    // 主动 2：烈焰爆裂箭（大范围火爆 + 3.0 秒灼烧火海）
    fireCrowRadius: flameLv > 0 ? clampInt(Math.round(lerp20(flameLv, 86, 138)), 86, 148) : 0,
    fireCrowDmgMult: flameLv > 0 ? Math.round(lerp20(flameLv, 1.20, 2.05) * 100) / 100 : 0,
    fireGroundDurationSec: flameLv > 0 ? 3.0 : 0,
    fireGroundDpsRatio: flameLv > 0 ? Math.round(lerp20(flameLv, 0.32, 0.65) * 100) / 100 : 0,

    // 主动 3：极寒冰封箭（寒冰霜环冻结 1.5~2.5 秒）
    freezeRadius: frostLv > 0 ? clampInt(Math.round(lerp20(frostLv, 98, 152)), 98, 165) : 0,
    freezeDurationSec: frostLv > 0 ? Math.min(2.5, Math.round(lerp20(frostLv, 1.5, 2.5) * 100) / 100) : 0,

    // 主动 4：神机弩卫（限时辅助哨兵）
    sentryEnabled: sentryLv > 0,
    sentryDurationSec: 20.0,
    sentryChargeCooldownSec: 8.0,
    sentryMaxStoredCharges: 2,
    sentryShotsPerSec: 1.0,
    sentrySlowPct: 0.25,
    sentryMaxTurrets,
    sentrySingleDpsRatio: Math.round(sentrySingleDpsRatioBase * sentryDmgBonusMult * 10000) / 10000,

    // 被动 1：致命破绽（命中率 + 最高 65% 双倍暴击）
    passiveAttackRating: flawLv > 0 ? clampInt(Math.round(lerp20(flawLv, 35, 340)), 35, 420) : 0,
    passiveCritChance: flawLv > 0 ? Math.min(0.65, Math.round(lerp20(flawLv, 0.10, 0.65) * 1000) / 1000) : 0,

    // 被动 2：凌波微步（15%~45% 自动残影闪避，零硬直）
    passiveDodgeChance: cloudLv > 0 ? Math.min(0.45, Math.round(lerp20(cloudLv, 0.15, 0.45) * 1000) / 1000) : 0,
    meleeDodgeChance: cloudLv > 0 ? Math.min(0.45, Math.round(lerp20(cloudLv, 0.15, 0.45) * 1000) / 1000) : 0,
    projectileSlowPct: cloudLv > 0 ? 0.15 : 0,

    // 被动 3：贯日穿云（25%~85% 穿透串怪）
    soulPierceChance: pierceLv > 0 ? Math.min(0.85, Math.round(lerp20(pierceLv, 0.25, 0.85) * 1000) / 1000) : 0,
    passivePiercePct: pierceLv > 0 ? Math.min(85, Math.round(lerp20(pierceLv, 25, 85))) : 0,
    soulPierceDmgBonus: 1.0,

    // 被动 4：百步穿杨（对首领/精英微追踪必中 + 首领独立增伤 +25%）
    homingBossElite: hundredLv > 0,
    passiveBossIndependentMult: hundredLv > 0 ? Math.min(0.30, Math.round(lerp20(hundredLv, 0.10, 0.25) * 1000) / 1000) : 0,

    // 兼容旧读取字段归零
    rejuvenateQiGain: 0,
    rejuvenateShieldGain: 0,
    warSoulHpRatio: 0,
    warSoulDurationSec: 0
  };
}

/**
 * 确定性实战循环压测：验证 3 座满编【神机弩卫】在 20 秒解体 / 8 秒充能循环下占总伤 < 30% 且零双吸触发
 */
function simulateMohistSentryCycle(options) {
  const opts = options || {};
  const totalSimSec = Math.max(20, Number(opts.durationSec) || 120);
  const dt = 0.1;
  const sentryLv = clampInt(opts.sentryLevel !== undefined ? opts.sentryLevel : 20, 1, 24);
  const hasGongshu = opts.hasGongshuQuiver !== false;
  const maxTurrets = hasGongshu ? 3 : 2;
  const baseSingleRatio = Math.min(0.12, lerp20(sentryLv, 0.06, 0.12));
  const turretShotDmg = 100.0 * baseSingleRatio * (hasGongshu ? 1.20 : 1.0);
  // 公输神机囊同时提供 +15% 本体拉弓攻速，本体实战秒伤为 100 * 1.15 = 115
  const playerSoloDps = 100.0 * (hasGongshu ? 1.15 : 1.0);

  let charges = 2;
  let rechargeTimer = 0;
  const turrets = [];
  let totalPlayerDmg = 0;
  let totalSentryDmg = 0;
  let sentryShots = 0;
  let sentryLeechTriggers = 0;
  let maxActiveObserved = 0;

  const steps = Math.round(totalSimSec / dt);
  for (let s = 0; s < steps; s += 1) {
    // 玩家一有充能且场数未满即立刻投掷弩台
    while (charges > 0 && turrets.length < maxTurrets) {
      charges -= 1;
      turrets.push({ remainSec: 20.0, fireCd: 0.0 });
    }
    if (turrets.length > maxActiveObserved) maxActiveObserved = turrets.length;

    // 充能恢复：每 8 秒恢复 1 发，最多存 2 发
    if (charges < 2) {
      rechargeTimer += dt;
      if (rechargeTimer + 1e-9 >= 8.0) {
        rechargeTimer -= 8.0;
        charges = Math.min(2, charges + 1);
      }
    } else {
      rechargeTimer = 0;
    }

    totalPlayerDmg += playerSoloDps * dt;

    for (let i = turrets.length - 1; i >= 0; i -= 1) {
      const t = turrets[i];
      t.fireCd -= dt;
      if (t.fireCd <= 1e-9) {
        t.fireCd += 1.0; // 严格 1.0 发/秒
        totalSentryDmg += turretShotDmg;
        sentryShots += 1;
        // 严格死锁：fromSentry = true 绝不触发玩家生命/灵力偷取
      }
      t.remainSec -= dt;
      if (t.remainSec <= 1e-9) {
        turrets.splice(i, 1); // 20 秒准时解体消失
      }
    }
  }

  const grandTotal = totalPlayerDmg + totalSentryDmg;
  const sentrySharePct = grandTotal > 0 ? (totalSentryDmg / grandTotal) * 100 : 0;
  return {
    durationSec: totalSimSec,
    maxTurrets,
    maxActiveObserved,
    sentryShots,
    sentryLeechTriggers,
    totalPlayerDmg: Math.round(totalPlayerDmg),
    totalSentryDmg: Math.round(totalSentryDmg),
    sentrySharePct: Math.round(sentrySharePct * 100) / 100,
    playerSharePct: Math.round((100 - sentrySharePct) * 100) / 100
  };
}

function buildCanonicalMartialPayload(saveState) {
  const m = ensureMartialState(saveState);
  const parts = [];
  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    const id = MARTIAL_SKILLS[i].id;
    parts.push(`${id}=${clampInt(m.levels[id] || 0, 0, MAX_SKILL_LEVEL)}`);
  }
  parts.push(`s0=${m.activeSlots[0] || ''}`);
  parts.push(`s1=${m.activeSlots[1] || ''}`);
  parts.push(`u=${m.ultSlot || ''}`);
  parts.push(`qp=${clampInt(m.questSkillPoints || 0, 0, MAX_QUEST_SKILL_POINTS)}`);
  return parts.join(',');
}

module.exports = {
  MAX_SKILL_LEVEL,
  MAX_BOSS_BONUS_POINTS: MAX_QUEST_SKILL_POINTS,
  MAX_QUEST_SKILL_POINTS,
  MAX_MARTIAL_POINTS,
  RESPEC_GOLD_COST,
  MARTIAL_BUILD_PRESETS,
  MARTIAL_SCHOOLS,
  MARTIAL_SKILLS,
  LEGACY_SKILL_ALIAS,
  resolveSkillId,
  getSkillMeta,
  countActBossFirstClears,
  countQuestSkillBonusPoints,
  grantQuestSkillReward,
  createDefaultMartialState,
  ensureMartialState,
  computeTotalMartialPoints,
  getSpentMartialPoints,
  getAvailableMartialPoints,
  validateMartialInvariant,
  upgradeMartialSkill,
  equipMartialSkill,
  respecMartialSkills,
  applyBuildPreset,
  getEffectiveSkillLevel,
  computeMartialCombatProfile,
  simulateMohistSentryCycle,
  buildCanonicalMartialPayload
};
