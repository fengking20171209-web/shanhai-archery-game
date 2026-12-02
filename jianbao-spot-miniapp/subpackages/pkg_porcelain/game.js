const AssetLoader = require('../../core/AssetLoader');
const colData = require('./col_porc_01.json');
const SpotArchiveModals = require('./SpotArchiveModals');
const exported = { colId: 'col_porc_01', collection: colData, SpotArchiveModals };
if (AssetLoader && typeof AssetLoader.registerSubpackageExport === 'function') {
  AssetLoader.registerSubpackageExport('pkg_porcelain', exported);
}
module.exports = exported;
