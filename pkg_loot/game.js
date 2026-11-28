/**
 * pkg_loot/game.js
 * 《山海猎魂录》通关宝箱战利品结算与炉石级破框立绘独立分包入口（零主包占用）
 * - 美术资产：宝箱背景 + 装备/材料双图集 + 秦烈/司巫立绘与表情贴片
 * - 核心模块：LootLockerCeremony + HearthstonePortraitSystem
 */
const AssetLoader = require('../core/AssetLoader');
const LootLockerCeremony = require('./LootLockerCeremony');
const HearthstonePortraitSystem = require('./HearthstonePortraitSystem');
const ShanhaiGuideSystem = require('./ShanhaiGuideSystem');
const ShanhaiSlateSystem = require('./ShanhaiSlateSystem');
const CampModalRenderers = require('./CampModalRenderers');
const ShanhaiLootCatalogV2 = require('./ShanhaiLootCatalogV2');
const CutscenePlayer25D = require('./CutscenePlayer25D');
const CampaignFourActsV2 = require('./CampaignFourActsV2');
const PureBlacksmithV2 = require('./PureBlacksmithV2');
const KunlunCubeSystem = require('./KunlunCubeSystem');
const GhostMerchantSystem = require('./GhostMerchantSystem');
const KuiOxValleySystem = require('./KuiOxValleySystem');
const TowerLeaderboardV2 = require('./TowerLeaderboardV2');

if (typeof LootLockerCeremony.resetFailedSprites === 'function') {
  LootLockerCeremony.resetFailedSprites();
}
if (typeof HearthstonePortraitSystem.resetFailedSprites === 'function') {
  HearthstonePortraitSystem.resetFailedSprites();
}

const LOOT_PACK_EXPORT = {
  ready: true,
  bgAssetPath: 'pkg_loot/images/bg_loot_chest_victory.webp',
  equipAtlasPath: 'pkg_loot/images/atlas_loot_equip_4x4.webp',
  materialAtlasPath: 'pkg_loot/images/atlas_loot_materials_3x3.webp',
  tileSize: 128,
  LootLockerCeremony,
  HearthstonePortraitSystem,
  ShanhaiGuideSystem,
  ShanhaiSlateSystem,
  CampModalRenderers,
  ShanhaiLootCatalogV2,
  CutscenePlayer25D,
  CampaignFourActsV2,
  PureBlacksmithV2,
  KunlunCubeSystem,
  GhostMerchantSystem,
  KuiOxValleySystem,
  TowerLeaderboardV2
};

if (AssetLoader && typeof AssetLoader.registerSubpackageExport === 'function') {
  AssetLoader.registerSubpackageExport('pkg_loot', LOOT_PACK_EXPORT);
}

module.exports = LOOT_PACK_EXPORT;
