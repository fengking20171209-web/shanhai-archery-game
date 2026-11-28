const SC = require('./SaveContract');
const CP = require('./CharacterProgression');
const REPLACE_MARGIN = 0.5;
const MS = new Set(['melee','blade','sword','sabre','spear','axe','hammer','halberd','dagger','heavy_blade','melee_blade','melee_spear','melee_weapon']);
const MR = /[刀剑枪斧锤戟匕棍棒]/;
const WM = [['atk',1.55],['armorPen',3.8],['physReduction',4.4],['allResist',2.5],['fireResist',0.8],['iceResist',0.8],['lightningResist',0.8],['poisonResist',0.8],['shaResist',1.1],['critBonus',130],['weakCritBonus',75],['bossDmgBonus',135],['allMartialLevel',36],['freeFireCrowChance',45],['freeThunderChance',45]];
const WR = [['atk',1.25],['armorPen',2.4],['drawSpeedBonus',130],['bossTimeSave',12],['critBonus',115],['weakCritBonus',95],['weakspotScale',70],['bossDmgBonus',110],['allMartialLevel',32],['freeFireCrowChance',120],['freeThunderChance',120],['arrowRecoverChance',75],['physReduction',1.1],['allResist',0.9],['fireResist',0.5],['iceResist',0.5],['lightningResist',0.5],['poisonResist',0.5],['shaResist',0.7],['stayExtend',24]];
const DL = [['atk','伤害',''],['armorPen','破甲',''],['allMartialLevel','武艺',''],['physReductionPct','护体','%'],['maxHp','气血',''],['extraArrows','箭容',''],['mf','寻宝','%']];
const N = (v) => Number(v) || 0;

function isMeleeWeapon(it) {
  if (!it || typeof it !== 'object') return false;
  if (it.combatStyle === 'melee' || it.weaponClass === 'melee') return true;
  if (it.combatStyle === 'ranged' || it.weaponClass === 'ranged') return false;
  const sub = String(it.subType || '').toLowerCase();
  return MS.has(sub) || (sub.indexOf('bow') < 0 && sub !== 'quiver' && it.slot === 'mainHand' && MR.test(String(it.name || '')));
}

function isItemWearable(sv, it, excludeSlot) {
  if (!sv || !it || typeof it !== 'object' || it.sealed || it.isSealed) return false;
  if (N(it.reqLevel || it.minLevel || it.levelReq) > Math.max(1, N(CP.ensureProgressionState(sv).level))) return false;
  if (sv.difficulty === 'normal' && it.rarity !== 'white' && it.rarity !== 'common') return false;
  const dropOff = excludeSlot === 'mainHand' && sv.equipped && sv.equipped.offHand && !SC.validateSlotCompatibility(it, sv.equipped.offHand);
  const ex = dropOff ? { excludeSlots: ['mainHand', 'offHand'] } : (excludeSlot ? { excludeSlot } : undefined);
  const r = CP.checkItemRequirements(sv, it, ex);
  return Boolean(r && r.met);
}

function detectBuildArchetype(sv) {
  const cur = sv && sv.equipped ? sv.equipped.mainHand : null;
  if (cur && isItemWearable(sv, cur, 'mainHand')) return isMeleeWeapon(cur) ? 'melee' : 'ranged';
  const bag = (sv && Array.isArray(sv.bagEquipment)) ? sv.bagEquipment : [];
  let best = null;
  let ba = -1;
  bag.forEach((it) => {
    if (it && it.slot === 'mainHand' && isItemWearable(sv, it, 'mainHand')) {
      const a = N(it.stats && it.stats.atk);
      if (a > ba) {
        ba = a;
        best = it;
      }
    }
  });
  return best && isMeleeWeapon(best) ? 'melee' : 'ranged';
}

function scoreEquipmentItem(it, arch, ctx) {
  if (!it || typeof it !== 'object') return -9999;
  const s = it.stats || {};
  const p = ctx || { totalArrows: 10, difficulty: 'normal' };
  const isM = arch === 'melee';
  let sc = (it.legendaryEffectId ? 28 : 0) + N(s.maxHp || s.hpBonus || s.hp) * (isM ? 0.85 : 0.25);
  if (p.difficulty !== 'normal') sc += N(s.mf) * (isM ? 0.55 : 0.65);
  (isM ? WM : WR).forEach(([k, w]) => { sc += N(s[k]) * w; });
  if (!isM) sc += N(s.extraArrows) * 3.2 * ((p.totalArrows < 12 || (typeof p.bagArrows === 'number' && p.bagArrows < 12)) ? 1.45 : 1);
  return sc;
}

function scoreCharm(c) {
  if (!c) return -9999;
  return N(c.mf) * 2.5 + N(c.bonusAtk || c.atk) * 3 + N(c.bonusPhysReduction) * 2.5 + N(c.bonusResist || c.allResist) * 2;
}

function canFitSlot(sv, it, sl) {
  if (!it || !isItemWearable(sv, it, sl)) return false;
  if (sl === 'ringLeft' || sl === 'ringRight') {
    if (!SC.isRingLikeItem(it)) return false;
    const otherSlot = sl === 'ringLeft' ? 'ringRight' : 'ringLeft';
    const otherRing = sv.equipped && sv.equipped[otherSlot];
    const uid = String(it.uid || it.instanceId || '');
    if (otherRing && uid && String(otherRing.uid || otherRing.instanceId || '') === uid) return false;
    return true;
  }
  if (sl === 'amulet') return SC.isAmuletLikeItem(it);
  if (sl !== 'offHand') return it.slot === sl;
  const m = sv.equipped ? sv.equipped.mainHand : null;
  if (it.subType === 'hand_crossbow') return Boolean(m && m.subType === 'hand_crossbow');
  return (it.slot === 'offHand' || it.subType === 'quiver') && SC.validateSlotCompatibility(m, it);
}

function applyAutoBestEquip(sv) {
  if (!sv || typeof sv !== 'object') return { ok: false, changed: false, changedSlots: [], changedCharms: 0, message: '存档未就绪' };
  SC.migrateEquipped5To10(sv);
  const bag = Array.isArray(sv.bagEquipment) ? sv.bagEquipment : (sv.bagEquipment = []);
  const preHpSnap = typeof SC.getCampHealthSnapshot === 'function' ? SC.getCampHealthSnapshot(sv) : null;
  const bef = SC.computeEffectiveStats(sv);
  const eq = sv.equipped;
  const ctx = { totalArrows: Math.max(0, N(bef.extraArrows)) + 6, bagArrows: Math.max(0, N(sv.arrows)), difficulty: sv.difficulty || 'normal', charmsSealed: Boolean(bef.charmsSealed) };
  const arch = detectBuildArchetype(sv);
  const ch = [];
  SC.EQUIPMENT_SLOTS.forEach((sl) => {
    const cur = eq[sl];
    const cOk = Boolean(cur && isItemWearable(sv, cur, sl));
    const cSc = cOk ? scoreEquipmentItem(cur, arch, ctx) : -9999;
    let bi = -1;
    let bs = -9999;
    bag.forEach((c, i) => {
      if (!canFitSlot(sv, c, sl) || (sl === 'mainHand' && cOk && ((arch === 'melee') !== isMeleeWeapon(c)))) return;
      const sc = scoreEquipmentItem(c, arch, ctx);
      if (sc > bs) { bs = sc; bi = i; }
    });
    if (bi >= 0 && (!cOk || bs > cSc + REPLACE_MARGIN)) {
      if (cur) bag.push(cur);
      eq[sl] = bag.splice(bi, 1)[0];
      if (sl === 'mainHand' && !SC.validateSlotCompatibility(eq.mainHand, eq.offHand)) {
        if (eq.offHand) bag.push(eq.offHand);
        eq.offHand = null;
      }
      ch.push(sl);
    }
  });
  let cc = 0;
  if (!ctx.charmsSealed && sv.charms && Array.isArray(sv.charms.stash)) {
    const st = sv.charms.stash;
    [['small_charm', sv.charms.smallEquipped || (sv.charms.smallEquipped = []), 8], ['large_charm', sv.charms.largeEquipped || (sv.charms.largeEquipped = []), 2]].forEach(([tp, arr, cap]) => {
      for (;;) {
        let bi = -1, bs = -9999, wi = -1, ws = Infinity;
        st.forEach((x, i) => { if (x && x.charmType === tp) { const sc = scoreCharm(x); if (sc > bs) { bs = sc; bi = i; } } });
        if (bi < 0) break;
        if (arr.length < cap) { arr.push(st.splice(bi, 1)[0]); cc += 1; continue; }
        arr.forEach((x, j) => { const sc = scoreCharm(x); if (sc < ws) { ws = sc; wi = j; } });
        if (wi >= 0 && bs > ws + REPLACE_MARGIN) { st.push(arr.splice(wi, 1, st.splice(bi, 1)[0])[0]); cc += 1; } else break;
      }
    });
  }
  if (!ch.length && !cc) return { ok: true, changed: false, archetype: arch, changedSlots: [], changedCharms: 0, summaryText: '当前已是最佳披挂', message: '当前已是最佳披挂' };
  if (preHpSnap && typeof SC.syncProportionalHpOnMaxHpChange === 'function') {
    SC.syncProportionalHpOnMaxHpChange(sv, preHpSnap, Date.now(), { skipPersist: true });
  }
  SC.persistSave(sv);
  const aft = SC.computeEffectiveStats(sv);
  const dl = (k) => Math.round((aft[k] || 0) - (bef[k] || 0));
  const pts = DL.map(([k, l, u]) => (dl(k) > 0 ? `${l}+${dl(k)}${u}` : '')).filter(Boolean);
  const txt = pts.length ? `披挂精进：${pts.slice(0, 4).join(' · ')}` : '披挂精进：流派最优换装';
  return { ok: true, changed: true, archetype: arch, changedSlots: ch, changedCharms: cc, summaryText: txt, message: txt, delta: { atk: dl('atk'), armorPen: dl('armorPen'), allMartialLevel: dl('allMartialLevel'), physReductionPct: dl('physReductionPct'), maxHp: dl('maxHp') } };
}

module.exports = { REPLACE_MARGIN, isMeleeWeapon, isItemWearable, detectBuildArchetype, scoreEquipmentItem, applyAutoBestEquip };
