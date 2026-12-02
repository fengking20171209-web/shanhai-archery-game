module.exports = {
  createDefaultQuestState() { return { activeId: '', completedIds: [] }; },
  ensureQuestState(s) { if (!s.quests) s.quests = { activeId: '', completedIds: [] }; return s.quests; }
};
