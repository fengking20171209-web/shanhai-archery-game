const POINTS_PER_LEVEL = 5;
const MAX_TOTAL_ALLOCATABLE = 310;
function createDefaultProgressionState() {
  return { level: 1, exp: 0, unspentPoints: 0, str: 0, dex: 0, vit: 0, spi: 0, sig: '' };
}
function ensureProgressionState(s) {
  if (!s.progression || typeof s.progression !== 'object') s.progression = createDefaultProgressionState();
  return s.progression;
}
module.exports = {
  POINTS_PER_LEVEL,
  MAX_TOTAL_ALLOCATABLE,
  createDefaultProgressionState,
  ensureProgressionState,
  backfillLegacyUnspentPoints(p) { return p; },
  downgradeLegacyProgressionIfNeeded(p) { return p; },
  validatePotentialInvariant() { return true; },
  computeProgressionIntegritySig() { return '00000000'; },
  prepareProgressionSignature(p) { return p; },
  isMatchingAnyLegacySig() { return true; },
  checkItemRequirements() { return { ok: true, reason: '' }; },
  computeDerivedFromProgression() { return { bonusAtk: 0, bonusMaxHp: 0, critRate: 0, mf: 0 }; }
};
