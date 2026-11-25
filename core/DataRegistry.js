const DataBundle = require('../data/DataBundle');

let cachedData = null;

function tryReadJsonInNode(relPath) {
  if (typeof wx !== 'undefined') {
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

function tryReadJsonInWeChat(relPath) {
  if (typeof wx === 'undefined' || typeof wx.getFileSystemManager !== 'function') {
    return null;
  }
  const candidates = [`/data/${relPath}`, `data/${relPath}`];
  const fsm = wx.getFileSystemManager();
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      const raw = fsm.readFileSync(candidates[i], 'utf8');
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (err) {
      // Fallback to bundled mirror when packaged code hides raw json
    }
  }
  return null;
}

function loadSingleConfig(fileName, fallbackObj) {
  if (typeof wx !== 'undefined') {
    return fallbackObj;
  }
  const fromNode = tryReadJsonInNode(fileName);
  if (fromNode) return fromNode;
  const fromWx = tryReadJsonInWeChat(fileName);
  if (fromWx) return fromWx;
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
    dialogues: loadSingleConfig('dialogues_v1.json', DataBundle.dialogues)
  };
  return cachedData;
}

module.exports = {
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
  }
};
