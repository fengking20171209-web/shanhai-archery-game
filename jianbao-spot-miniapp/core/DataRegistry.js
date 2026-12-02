const DataBundle = require('../data/DataBundle');
const PorcelainLevels = require('../data/porcelain_levels');

let cachedData = null;

function isWeChatRuntime() {
  return typeof wx !== 'undefined' && wx !== null;
}

function tryReadJsonInNode(relPath) {
  if (isWeChatRuntime()) {
    return null;
  }
  try {
    const fs = eval('require')('fs');
    const path = eval('require')('path');
    const full = path.join(__dirname, '..', 'data', relPath);
    const raw = fs.readFileSync(full, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function loadSingleConfig(fileName, fallbackObj) {
  // 微信环境直接读取预打包同源 DataBundle，零 readFileSync 异常开销
  if (isWeChatRuntime()) {
    return fallbackObj;
  }
  const fromNode = tryReadJsonInNode(fileName);
  if (fromNode) {
    return fromNode;
  }
  return fallbackObj;
}

function getAllData() {
  if (cachedData) {
    return cachedData;
  }
  cachedData = {
    scenes: loadSingleConfig('scenes_3acts.json', DataBundle.scenes),
    equipment: loadSingleConfig('equipment_seed.json', DataBundle.equipment),
    characters: loadSingleConfig('characters_10.json', DataBundle.characters),
    dialogues: loadSingleConfig('dialogues_v1.json', DataBundle.dialogues),
    tower: loadSingleConfig('tower_10floors.json', DataBundle.tower),
    quests: loadSingleConfig('quests_5acts.json', DataBundle.quests),
    professions: loadSingleConfig('professions_v2.json', DataBundle.professions),
    porcelainLevels: PorcelainLevels,
    catalogIndex: loadSingleConfig('catalog_index.json', DataBundle.catalogIndex)
  };
  return cachedData;
}

function resetCache() {
  cachedData = null;
}

module.exports = {
  isWeChatRuntime,
  resetCache,
  getAllData,
  getScenes() {
    return getAllData().scenes;
  },
  getEquipmentSeed() {
    return getAllData().equipment;
  },
  getCharacters() {
    return getAllData().characters;
  },
  getDialogues() {
    return getAllData().dialogues;
  },
  getTowerConfig() {
    return getAllData().tower;
  },
  getQuests() {
    return getAllData().quests;
  },
  getProfessions() {
    return getAllData().professions;
  },
  getPorcelainLevels() {
    return getAllData().porcelainLevels;
  },
  getCatalogIndex() {
    return getAllData().catalogIndex;
  }
};
