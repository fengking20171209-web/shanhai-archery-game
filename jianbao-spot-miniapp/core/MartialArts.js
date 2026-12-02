module.exports = {
  createDefaultMartialState() { return { unlocked: {}, ranks: {}, sig: '' }; },
  ensureMartialState(s) { if (!s.martial) s.martial = { unlocked: {}, ranks: {}, sig: '' }; return s.martial; },
  countActBossFirstClears() { return 0; },
  validateMartialInvariant() { return true; },
  buildCanonicalMartialPayload() { return '0'; },
  computeMartialCombatProfile() { return { bonusDmgPct: 0 }; }
};
