const PlatformAdapter = require('./PlatformAdapter');
const AssetLoader = require('./AssetLoader');
const DataRegistry = require('./DataRegistry');
const ReleaseConfig = require('./ReleaseConfig');
const SpotHash = require('./SpotHash');
const collectionMemCache = new Map();
let activeResidentState = {
levelId: '',
assetKeys: [],
compositedRightCanvas: null,
proceduralLeftCanvas: null,
proceduralRightCanvas: null
};
function getCatalogIndex() {
return DataRegistry.getCatalogIndex() || { schemaVersion: 2, collections: [], levelIndex: [] };
}
function filterCatalogLevels(filters) {
const idx = getCatalogIndex();
const list = Array.isArray(idx.levelIndex) ? idx.levelIndex : [];
if (!filters || typeof filters !== 'object') return list.slice();
const kw = String(filters.keyword || '').trim().toLowerCase();
return list.filter((item) => {
if (filters.pillar && item.category !== filters.pillar && item.pillar !== filters.pillar) return false;
if (filters.museum && item.museum !== filters.museum) return false;
if (filters.dynasty && item.dynasty !== filters.dynasty) return false;
if (filters.difficulty && Number(item.difficulty) !== Number(filters.difficulty)) return false;
if (kw && !String(item.kw || item.title || '').toLowerCase().includes(kw)) return false;
return true;
});
}
function getLoadedCollection(colId) {
const targetId = String(colId || 'col_porc_01');
if (collectionMemCache.has(targetId)) {
const cached = collectionMemCache.get(targetId);
if (cached && Array.isArray(cached.levels) && cached.levels[0] && Array.isArray(cached.levels[0].diffs) && cached.levels[0].diffs.length > 0) {
return cached;
}
}
const subExp = AssetLoader.getSubpackageExport('pkg_porcelain');
if (targetId === 'col_porc_01' && subExp && subExp.collection) {
collectionMemCache.set(targetId, subExp.collection);
return subExp.collection;
}
if (!PlatformAdapter.hasWx() && targetId === 'col_porc_01') {
try {
const localCol = eval('require')('../subpackages/pkg_porcelain/col_porc_01.json');
if (localCol) {
collectionMemCache.set(targetId, localCol);
return localCol;
}
} catch (e) {}
}
return DataRegistry.getPorcelainLevels();
}
function loadCollection(colId, canvasNode, onDone) {
const targetId = String(colId || 'col_porc_01');
if (targetId === 'col_porc_01') {
AssetLoader.loadSingleSubpackage('pkg_porcelain', canvasNode, (res) => {
const data = getLoadedCollection(targetId);
if (typeof onDone === 'function') {
onDone({ ok: true, source: res && res.ok ? 'subpackage' : 'bundled_fallback', data });
}
});
return;
}
if (PlatformAdapter.hasWx() && wx.env && wx.env.USER_DATA_PATH && typeof wx.getFileSystemManager === 'function') {
const fsm = wx.getFileSystemManager();
const localJsonPath = `${wx.env.USER_DATA_PATH}/packs/${targetId}/${targetId}.json`;
try {
const raw = fsm.readFileSync(localJsonPath, 'utf8');
const parsed = JSON.parse(raw);
collectionMemCache.set(targetId, parsed);
if (typeof onDone === 'function') onDone({ ok: true, source: 'user_data_cache', data: parsed });
return;
} catch (e) {}
if (ReleaseConfig.ENABLE_CLOUD_CDN && ReleaseConfig.REMOTE_CATALOG_URL && typeof wx.downloadFile === 'function') {
const remoteUrl = `${ReleaseConfig.REMOTE_CATALOG_URL}/packs/${targetId}.json`;
wx.downloadFile({
url: remoteUrl,
success(res) {
if (res.statusCode === 200 && res.tempFilePath) {
try {
const txt = fsm.readFileSync(res.tempFilePath, 'utf8');
const parsed = JSON.parse(txt);
parsed._verifiedHash = SpotHash.fnv1aHash32(txt);
collectionMemCache.set(targetId, parsed);
if (typeof onDone === 'function') onDone({ ok: true, source: 'cdn', data: parsed });
return;
} catch (err) {}
}
if (typeof onDone === 'function') onDone({ ok: false, source: 'cdn_error', data: null });
},
fail() {
if (typeof onDone === 'function') onDone({ ok: false, source: 'offline', data: null });
}
});
return;
}
}
if (typeof onDone === 'function') onDone({ ok: false, source: 'not_installed', data: null });
}
function releaseActiveLevelTextures(keepLevelId) {
if (keepLevelId && activeResidentState.levelId === keepLevelId) return;
const canvases = ['compositedRightCanvas', 'proceduralLeftCanvas', 'proceduralRightCanvas'];
for (let i = 0; i < canvases.length; i += 1) {
const k = canvases[i];
if (activeResidentState[k]) {
try { activeResidentState[k].width = 1; activeResidentState[k].height = 1; } catch (e) {}
activeResidentState[k] = null;
}
}
if (activeResidentState.assetKeys.length > 0 && typeof AssetLoader.unloadAssetKeys === 'function') {
AssetLoader.unloadAssetKeys(activeResidentState.assetKeys);
}
activeResidentState.levelId = '';
activeResidentState.assetKeys = [];
}
function buildDeltaPatchedRightCanvas(leftImg, patchImg, levelDef) {
const w = 768;
const h = 1152;
const oc = PlatformAdapter.createOffscreenCanvas(w, h);
if (!oc || typeof oc.getContext !== 'function') return null;
const octx = oc.getContext('2d');
if (!octx) return null;
octx.clearRect(0, 0, w, h);
octx.drawImage(leftImg, 0, 0, w, h);
if (patchImg && Array.isArray(levelDef.diffs)) {
for (let i = 0; i < levelDef.diffs.length; i += 1) {
const d = levelDef.diffs[i];
if (Array.isArray(d.patchRect) && Array.isArray(d.atlasPos) && d.patchRect.length === 4) {
const [dx, dy, dw, dh] = d.patchRect;
const [sx, sy] = d.atlasPos;
octx.drawImage(patchImg, sx, sy, dw, dh, dx, dy, dw, dh);
}
}
}
return oc;
}
function buildProceduralPorcelainFallback(levelDef, isRightVariant) {
const w = 384;
const h = 576;
const oc = PlatformAdapter.createOffscreenCanvas(w, h);
if (!oc || typeof oc.getContext !== 'function') return null;
const ctx = PlatformAdapter.polyfillCanvas2DContext(oc.getContext('2d'));
if (!ctx) return null;
const grad = ctx.createLinearGradient(0, 0, 0, h);
grad.addColorStop(0, '#0B1D22');
grad.addColorStop(0.6, '#102830');
grad.addColorStop(1, '#091519');
ctx.fillStyle = grad;
ctx.fillRect(0, 0, w, h);
ctx.fillStyle = '#221812';
ctx.fillRect(72, 398, 210, 34);
ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
ctx.lineWidth = 1.5;
ctx.strokeRect(72, 398, 210, 34);
const paletteByKiln = {
porc_01_qinghua: { body: '#E8EEF2', accent: '#1F4E8C' },
porc_02_ru: { body: '#8FB2BA', accent: '#6B8F99' },
porc_03_jun: { body: '#7CA8C4', accent: '#8E2F5B' },
porc_04_ge: { body: '#D9C79E', accent: '#3B2F26' },
porc_05_ding: { body: '#F2ECDC', accent: '#C9B482' },
porc_06_guan: { body: '#7FA39E', accent: '#4C6663' }
};
const pal = paletteByKiln[levelDef.id] || paletteByKiln.porc_01_qinghua;
ctx.fillStyle = pal.body;
ctx.beginPath();
ctx.ellipse(184, 260, 76, 128, 0, 0, Math.PI * 2);
ctx.fill();
ctx.fillRect(154, 108, 60, 42);
ctx.strokeStyle = pal.accent;
ctx.lineWidth = 3;
ctx.beginPath();
ctx.ellipse(184, 260, 52, 82, 0, 0, Math.PI * 2);
ctx.stroke();
ctx.fillStyle = pal.body;
ctx.beginPath();
ctx.arc(282, 450, 52, 0, Math.PI * 2);
ctx.fill();
ctx.strokeStyle = pal.accent;
ctx.lineWidth = 2.5;
ctx.beginPath();
ctx.arc(282, 450, 32, 0, Math.PI * 2);
ctx.stroke();
if (isRightVariant && Array.isArray(levelDef.diffs)) {
for (let i = 0; i < levelDef.diffs.length; i += 1) {
const d = levelDef.diffs[i];
ctx.fillStyle = i % 2 === 0 ? 'rgba(142, 47, 91, 0.55)' : 'rgba(26, 48, 56, 0.65)';
ctx.beginPath();
ctx.arc(d.cx * w, d.cy * h, Math.max(10, d.r * w * 0.72), 0, Math.PI * 2);
ctx.fill();
}
}
return oc;
}
function prepareLevelAssets(canvasNode, levelDef, onReady) {
if (!levelDef) {
if (typeof onReady === 'function') onReady({ ok: false });
return;
}
if (activeResidentState.levelId && activeResidentState.levelId !== levelDef.id) {
releaseActiveLevelTextures(levelDef.id);
}
activeResidentState.levelId = levelDef.id;
const keys = [levelDef.baseImg];
if (levelDef.rightImg) keys.push(levelDef.rightImg);
if (levelDef.patchImg) keys.push(levelDef.patchImg);
activeResidentState.assetKeys = keys;
loadCollection(levelDef.colId || 'col_porc_01', canvasNode, () => {
AssetLoader.resolveSprite(canvasNode, levelDef.baseImg);
if (levelDef.rightImg) AssetLoader.resolveSprite(canvasNode, levelDef.rightImg);
if (levelDef.patchImg) AssetLoader.resolveSprite(canvasNode, levelDef.patchImg);
if (typeof onReady === 'function') onReady({ ok: true, levelId: levelDef.id });
});
}
function resolveLevelPair(canvasNode, levelDef) {
if (!levelDef) return { left: null, right: null, usingFallback: true };
const leftSprite = AssetLoader.resolveSprite(canvasNode, levelDef.baseImg);
let rightSprite = null;
if (leftSprite && levelDef.patchImg) {
const patchSprite = AssetLoader.resolveSprite(canvasNode, levelDef.patchImg);
if (patchSprite) {
if (!activeResidentState.compositedRightCanvas) {
activeResidentState.compositedRightCanvas = buildDeltaPatchedRightCanvas(leftSprite, patchSprite, levelDef);
}
rightSprite = activeResidentState.compositedRightCanvas;
}
}
if (!rightSprite && levelDef.rightImg) {
rightSprite = AssetLoader.resolveSprite(canvasNode, levelDef.rightImg);
}
if (leftSprite && rightSprite) {
return { left: leftSprite, right: rightSprite, usingFallback: false };
}
if (!activeResidentState.proceduralLeftCanvas) {
activeResidentState.proceduralLeftCanvas = buildProceduralPorcelainFallback(levelDef, false);
}
if (!activeResidentState.proceduralRightCanvas) {
activeResidentState.proceduralRightCanvas = buildProceduralPorcelainFallback(levelDef, true);
}
return {
left: leftSprite || activeResidentState.proceduralLeftCanvas,
right: rightSprite || activeResidentState.proceduralRightCanvas,
usingFallback: true
};
}
module.exports = {
getCatalogIndex,
filterCatalogLevels,
getLoadedCollection,
loadCollection,
prepareLevelAssets,
resolveLevelPair,
releaseActiveLevelTextures,
buildDeltaPatchedRightCanvas
};
