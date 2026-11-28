'use strict';

/**
 * 《山海猎魂录》V1.0 武艺心法系统（三宗九招 · 满级三十二点 · 单技十重 · 猎金洗髓重修）
 * 纯 CommonJS / 零 DOM 依赖 / 点数守恒与防篡改校验
 */

const MAX_SKILL_LEVEL = 10;
const MAX_BOSS_BONUS_POINTS = 3;
const MAX_MARTIAL_POINTS = 32; // 30级: (30 - 1) + 3 = 32
const RESPEC_GOLD_COST = 120;
const THREE_ACT_BOSS_IDS = ['iron_bear_king', 'sky_eagle_king', 'flame_yeti_king'];

const MARTIAL_SCHOOLS = Object.freeze([
  { id: 'archery', name: '百步穿杨·攻', shortName: '穿杨', accent: '#ff9f43', desc: '专精连珠齐射、弱点贯云与漫天箭雨' },
  { id: 'defense', name: '金钟身法·防', shortName: '金钟', accent: '#7bdcb5', desc: '借风缓矢、残影避险与金色战魂护法' },
  { id: 'arcane', name: '山海玄术·法', shortName: '玄术', accent: '#8ab4f8', desc: '火鸦爆燃、玄冥冰封与九天紫金雷罚' }
]);

const MARTIAL_SKILLS = Object.freeze([
  // 一、【百步穿杨·攻】
  {
    id: 'fan_volley',
    school: 'archery',
    name: '扇影连珠',
    shortName: '扇影',
    unlockLevel: 1,
    kind: 'active_arrow',
    qiCost: 4,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '齐射三至七支扇形矢横扫群怪弹幕，单怪同次至多承一矢'
  },
  {
    id: 'soul_pierce',
    school: 'archery',
    name: '追魂穿云',
    shortName: '追魂',
    unlockLevel: 10,
    kind: 'active_arrow',
    qiCost: 6,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '微调追踪破绽红圈，三成半至八成半概率贯穿前后排'
  },
  {
    id: 'gale_arrow_rain',
    school: 'archery',
    name: '疾风箭雨',
    shortName: '箭雨',
    unlockLevel: 20,
    kind: 'ultimate',
    qiCost: 12,
    cooldownSec: 12,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'physical',
    summary: '全屏降下金色箭雨清扫弹幕并群削全场护甲'
  },
  // 二、【金钟身法·防】
  {
    id: 'wind_evade',
    school: 'defense',
    name: '迎风破妄',
    shortName: '破妄',
    unlockLevel: 1,
    kind: 'passive',
    qiCost: 0,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'wind',
    summary: '敌方弹幕飞行减速一成半至三成半，近战受击有概率残影免伤'
  },
  {
    id: 'dantian_rejuvenate',
    school: 'defense',
    name: '丹田回春',
    shortName: '回春',
    unlockLevel: 10,
    kind: 'passive',
    qiCost: 0,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'qi',
    summary: '妙手连珠或射爆弹幕回内力并叠护盾，平射命中稳回内力'
  },
  {
    id: 'shanhai_war_soul',
    school: 'defense',
    name: '山海战魂',
    shortName: '战魂',
    unlockLevel: 20,
    kind: 'ultimate',
    qiCost: 25,
    cooldownSec: 18,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'gold',
    summary: '前排召出金色武将护法虚影，独立厚气血替身硬扛重击扑咬'
  },
  // 三、【山海玄术·法】
  {
    id: 'explosive_fire_crow',
    school: 'arcane',
    name: '爆裂火鸦',
    shortName: '火鸦',
    unlockLevel: 1,
    kind: 'active_arrow',
    qiCost: 5,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'fire',
    summary: '范围火环爆燃克制雪山寒兽，射爆剧毒囊泡触发双倍连爆'
  },
  {
    id: 'xuanming_freeze',
    school: 'arcane',
    name: '玄冥冰封',
    shortName: '冰封',
    unlockLevel: 10,
    kind: 'active_arrow',
    qiCost: 8,
    cooldownSec: 0,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'ice',
    summary: '寒环冻结小怪与弹幕一点二至二点四秒，首领大幅迟缓'
  },
  {
    id: 'nine_heavens_thunder',
    school: 'arcane',
    name: '九天雷罚',
    shortName: '雷罚',
    unlockLevel: 20,
    kind: 'ultimate',
    qiCost: 10,
    cooldownSec: 9,
    maxLevel: MAX_SKILL_LEVEL,
    element: 'thunder',
    summary: '迸发四至九道紫金闪电链全场弹射麻痹并削减蓄力'
  }
]);

const SKILL_MAP = {};
for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
  SKILL_MAP[MARTIAL_SKILLS[i].id] = MARTIAL_SKILLS[i];
}

function clampInt(val, min, max) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function lerpLevel(level, minVal, maxVal) {
  const lv = clampInt(level, 1, MAX_SKILL_LEVEL + 4);
  const t = Math.min(1.25, (lv - 1) / (MAX_SKILL_LEVEL - 1));
  return minVal + (maxVal - minVal) * t;
}

function getSkillMeta(skillId) {
  return SKILL_MAP[skillId] || null;
}

function countActBossFirstClears(saveState) {
  const rec = (saveState && saveState.statsRecord) || {};
  const list = Array.isArray(rec.defeatedBossIds) ? rec.defeatedBossIds : [];
  let count = 0;
  for (let i = 0; i < THREE_ACT_BOSS_IDS.length; i += 1) {
    const id = THREE_ACT_BOSS_IDS[i];
    if (list.includes(id) || (id === 'iron_bear_king' && rec.act1Stage3FirstCleared === true)) {
      count += 1;
    }
  }
  return Math.min(MAX_BOSS_BONUS_POINTS, count);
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
  for (let i = 0; i < MARTIAL_SKILLS.length; i += 1) {
    const sk = MARTIAL_SKILLS[i];
    m.levels[sk.id] = clampInt(m.levels[sk.id] || 0, 0, MAX_SKILL_LEVEL);
  }
  if (!Array.isArray(m.activeSlots) || m.activeSlots.length !== 2) {
    m.activeSlots = ['', ''];
  }
  for (let s = 0; s < 2; s += 1) {
    const sid = m.activeSlots[s];
    const meta = getSkillMeta(sid);
    if (!meta || meta.kind !== 'active_arrow' || (m.levels[sid] || 0) <= 0) {
      m.activeSlots[s] = '';
    }
  }
  if (m.activeSlots[0] && m.activeSlots[0] === m.activeSlots[1]) {
    m.activeSlots[1] = '';
  }
  const ultMeta = getSkillMeta(m.ultSlot);
  if (!ultMeta || ultMeta.kind !== 'ultimate' || (m.levels[m.ultSlot] || 0) <= 0) {
    m.ultSlot = '';
  }
  if (!Array.isArray(m.bossBonusAwardedIds)) {
    m.bossBonusAwardedIds = [];
  }
  m.respecCount = clampInt(m.respecCount || 0, 0, 999);
  return m;
}

function computeTotalMartialPoints(saveState) {
  const prog = (saveState && saveState.progression) || { level: 1 };
  const lv = clampInt(prog.level !== undefined ? prog.level : 1, 1, 30);
  const levelPts = Math.max(0, lv - 1);
  const bossPts = countActBossFirstClears(saveState);
  return Math.min(MAX_MARTIAL_POINTS, levelPts + bossPts);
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

function validateMartialInvariant(saveState) {
  const m = ensureMartialState(saveState);
  const prog = (saveState && saveState.progression) || { level: 1 };
  const lv = clampInt(prog.level !== undefined ? prog.level : 1, 1, 30);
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
  const meta = getSkillMeta(skillId);
  if (!meta) return;
  if (meta.kind === 'active_arrow') {
    if (!m.activeSlots.includes(skillId)) {
      if (!m.activeSlots[0]) {
        m.activeSlots[0] = skillId;
      } else if (!m.activeSlots[1]) {
        m.activeSlots[1] = skillId;
      }
    }
  } else if (meta.kind === 'ultimate') {
    if (!m.ultSlot) {
      m.ultSlot = skillId;
    }
  }
}

function upgradeMartialSkill(saveState, skillId) {
  const m = ensureMartialState(saveState);
  const meta = getSkillMeta(skillId);
  if (!meta) {
    return { ok: false, message: '未知武艺心法' };
  }
  const prog = (saveState && saveState.progression) || { level: 1 };
  const playerLv = clampInt(prog.level !== undefined ? prog.level : 1, 1, 30);
  if (playerLv < meta.unlockLevel) {
    return { ok: false, message: `需达到修行${meta.unlockLevel}级方可参悟【${meta.name}】` };
  }
  const curLv = m.levels[skillId] || 0;
  if (curLv >= MAX_SKILL_LEVEL) {
    return { ok: false, message: `【${meta.name}】已臻十重圆满` };
  }
  const avail = getAvailableMartialPoints(saveState);
  if (avail < 1) {
    return { ok: false, message: '暂无可用心法点数，升级或首通三境首领可获点' };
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

function equipMartialSkill(saveState, skillId, slotIndex) {
  const m = ensureMartialState(saveState);
  const meta = getSkillMeta(skillId);
  if (!meta) return { ok: false, message: '未知武艺心法' };
  if ((m.levels[skillId] || 0) <= 0) {
    return { ok: false, message: `请先点亮【${meta.name}】后再装配` };
  }
  if (meta.kind === 'passive') {
    return { ok: false, message: `【${meta.name}】为常驻被动心法，点亮即自动生效` };
  }
  if (meta.kind === 'ultimate') {
    m.ultSlot = skillId;
    return { ok: true, slot: 'ult', skillId, message: `大招槽已装配【${meta.name}】` };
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
    return { ok: false, message: '尚未分配心法点数，无需洗髓重修' };
  }
  const cost = opts.free ? 0 : RESPEC_GOLD_COST;
  const curGold = Math.floor(Number(saveState.gold) || 0);
  if (cost > 0 && curGold < cost) {
    return { ok: false, message: `洗髓重修需猎金${cost}两，当前猎金不足` };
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
    message: `洗髓重修完成！已退还全部${spent}点心法点数`
  };
}

function getEffectiveSkillLevel(saveState, skillId, allMartialBonus) {
  const m = ensureMartialState(saveState);
  const baseLv = clampInt(m.levels[skillId] || 0, 0, MAX_SKILL_LEVEL);
  if (baseLv <= 0) return 0;
  const bonus = Math.max(0, Math.floor(Number(allMartialBonus) || 0));
  return baseLv + bonus;
}

/**
 * 汇总已点亮心法与装备【武艺全等级+N】叠加后的完整实战参数
 */
function computeMartialCombatProfile(saveState, allMartialBonus) {
  const m = ensureMartialState(saveState);
  const bonus = Math.max(0, Math.floor(Number(allMartialBonus) || 0));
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

  const fanLv = eff.fan_volley || 0;
  const pierceLv = eff.soul_pierce || 0;
  const rainLv = eff.gale_arrow_rain || 0;
  const evadeLv = eff.wind_evade || 0;
  const dantianLv = eff.dantian_rejuvenate || 0;
  const soulLv = eff.shanhai_war_soul || 0;
  const fireLv = eff.explosive_fire_crow || 0;
  const iceLv = eff.xuanming_freeze || 0;
  const thunderLv = eff.nine_heavens_thunder || 0;

  return {
    effectiveLevels: eff,
    learnedList,
    activeSlots: m.activeSlots.slice(),
    ultSlot: m.ultSlot || '',
    // 百步穿杨·攻
    fanArrowCount: fanLv > 0 ? clampInt(Math.round(lerpLevel(fanLv, 3, 7)), 3, 8) : 0,
    fanDmgScale: fanLv > 0 ? Math.round(lerpLevel(fanLv, 0.82, 1.18) * 100) / 100 : 0,
    soulPierceChance: pierceLv > 0 ? Math.min(0.95, Math.round(lerpLevel(pierceLv, 0.35, 0.85) * 100) / 100) : 0,
    soulPierceDmgBonus: pierceLv > 0 ? Math.round(lerpLevel(pierceLv, 1.12, 1.45) * 100) / 100 : 1,
    arrowRainDmgMult: rainLv > 0 ? Math.round(lerpLevel(rainLv, 1.35, 2.55) * 100) / 100 : 0,
    arrowRainArmorShred: rainLv > 0 ? clampInt(Math.round(lerpLevel(rainLv, 35, 90)), 35, 110) : 0,
    // 金钟身法·防
    projectileSlowPct: evadeLv > 0 ? Math.min(0.42, Math.round(lerpLevel(evadeLv, 0.15, 0.35) * 100) / 100) : 0,
    meleeDodgeChance: evadeLv > 0 ? Math.min(0.32, Math.round(lerpLevel(evadeLv, 0.08, 0.25) * 100) / 100) : 0,
    rejuvenateQiGain: dantianLv > 0 ? clampInt(Math.round(lerpLevel(dantianLv, 6, 15)), 6, 18) : 0,
    rejuvenateShieldGain: dantianLv > 0 ? clampInt(Math.round(lerpLevel(dantianLv, 12, 34)), 12, 42) : 0,
    warSoulHpRatio: soulLv > 0 ? Math.round(lerpLevel(soulLv, 0.55, 1.15) * 100) / 100 : 0,
    warSoulDurationSec: soulLv > 0 ? Math.round(lerpLevel(soulLv, 10, 16) * 10) / 10 : 0,
    // 山海玄术·法
    fireCrowRadius: fireLv > 0 ? clampInt(Math.round(lerpLevel(fireLv, 78, 122)), 78, 136) : 0,
    fireCrowDmgMult: fireLv > 0 ? Math.round(lerpLevel(fireLv, 1.15, 1.85) * 100) / 100 : 0,
    freezeRadius: iceLv > 0 ? clampInt(Math.round(lerpLevel(iceLv, 96, 146)), 96, 160) : 0,
    freezeDurationSec: iceLv > 0 ? Math.round(lerpLevel(iceLv, 1.2, 2.4) * 100) / 100 : 0,
    thunderChainCount: thunderLv > 0 ? clampInt(Math.round(lerpLevel(thunderLv, 4, 9)), 4, 10) : 0,
    thunderDmgMult: thunderLv > 0 ? Math.round(lerpLevel(thunderLv, 1.10, 1.90) * 100) / 100 : 0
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
  return parts.join(',');
}

module.exports = {
  MAX_SKILL_LEVEL,
  MAX_BOSS_BONUS_POINTS,
  MAX_MARTIAL_POINTS,
  RESPEC_GOLD_COST,
  MARTIAL_SCHOOLS,
  MARTIAL_SKILLS,
  getSkillMeta,
  countActBossFirstClears,
  createDefaultMartialState,
  ensureMartialState,
  computeTotalMartialPoints,
  getSpentMartialPoints,
  getAvailableMartialPoints,
  validateMartialInvariant,
  upgradeMartialSkill,
  equipMartialSkill,
  respecMartialSkills,
  getEffectiveSkillLevel,
  computeMartialCombatProfile,
  buildCanonicalMartialPayload
};
