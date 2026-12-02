module.exports = {
  createDefaultProfessionsState() { return { herbLevel: 1, lastHarvestAt: 0 }; },
  ensureProfessionsState(s) { if (!s.professions) s.professions = { herbLevel: 1, lastHarvestAt: 0 }; return s.professions; }
};
