module.exports = {
  ensureBondSaveState(s) { if (s && !s.bonds) s.bonds = {}; return (s && s.bonds) || {}; },
  computeAggregateBondPassives() { return { atkPct: 0, hpFlat: 0, mf: 0, goldFindPct: 0 }; }
};
