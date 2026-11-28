'use strict';

/**
 * tests/verify_v2_shanhai_loot_and_balance.js
 * 《山海猎魂录》V2.0 全链路 5 大硬断言与隐藏关/通天塔自动化验收套件
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');

const SaveContract = require('../core/SaveContract');
const CharacterProgression = require('../core/CharacterProgression');
const MartialArts = require('../core/MartialArts');
const TowerController = require('../core/TowerController');
const ShanhaiLootCatalogV2 = require('../pkg_loot/ShanhaiLootCatalogV2');
const GhostMerchantSystem = require('../pkg_loot/GhostMerchantSystem');
const PureBlacksmithV2 = require('../pkg_loot/PureBlacksmithV2');
const KunlunCubeSystem = require('../pkg_loot/KunlunCubeSystem');
const KuiOxValleySystem = require('../pkg_loot/KuiOxValleySystem');
const TowerLeaderboardV2 = require('../pkg_loot/TowerLeaderboardV2');

function walkFiles(dirPath, exts, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (let i = 0; i < entries.length; i += 1) {
    const ent = entries[i];
    const full = path.join(dirPath, ent.name);
    if (ent.isDirectory()) {
      walkFiles(full, exts, out);
    } else if (exts.includes(path.extname(ent.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function runSuite() {
  const report = {};

  // =========================================================================
  // 断言 ①：10,000 次绝境 alvl=60 黄装 6 步生成压测
  // =========================================================================
  const N_RARE = 10000;
  let t1Count = 0;
  let t2Count = 0;
  let dupGroupItems = 0;
  let invalidCounts = 0;
  const bucketCounts = { fodder: 0, transitional: 0, near_bis: 0, godly: 0 };

  for (let i = 0; i < N_RARE; i += 1) {
    const item = ShanhaiLootCatalogV2.generateRareEquipmentV2({
      alvl: 60,
      subSeed: (20261129 + i * 7919) >>> 0
    });
    const afs = item.affixes || [];
    if (afs.length < 3 || afs.length > 6) invalidCounts += 1;
    let pCnt = 0;
    let sCnt = 0;
    const seenGroups = new Set();
    for (let k = 0; k < afs.length; k += 1) {
      const a = afs[k];
      if (a.kind === 'prefix') pCnt += 1;
      if (a.kind === 'suffix') sCnt += 1;
      if (a.tier === 1) t1Count += 1;
      if (a.tier === 2) t2Count += 1;
      if (seenGroups.has(a.group)) dupGroupItems += 1;
      seenGroups.add(a.group);
    }
    if (pCnt > 3 || sCnt > 3) invalidCounts += 1;
    const cls = ShanhaiLootCatalogV2.classifyRareQuality(item);
    bucketCounts[cls] = (bucketCounts[cls] || 0) + 1;
  }

  const nearBisPct = (bucketCounts.near_bis / N_RARE) * 100;
  const godlyPct = (bucketCounts.godly / N_RARE) * 100;
  const fodderPct = (bucketCounts.fodder / N_RARE) * 100;
  const transPct = (bucketCounts.transitional / N_RARE) * 100;

  assert(t1Count > 0 && t2Count > 0, `T1/T2 low-tier affixes must never be pruned at alvl=60: T1=${t1Count}, T2=${t2Count}`);
  assert.strictEqual(dupGroupItems, 0, `Duplicate affix group detected: ${dupGroupItems}`);
  assert.strictEqual(invalidCounts, 0, `Invalid prefix/suffix count detected: ${invalidCounts}`);
  assert(nearBisPct >= 3.5 && nearBisPct <= 5.5, `near_bis rate ${nearBisPct.toFixed(2)}% out of [3.5%, 5.5%]`);
  assert(godlyPct < 0.15, `6-affix godly rate ${godlyPct.toFixed(3)}% must be < 0.15%`);

  report.rare10k = {
    samples: N_RARE,
    t1Count,
    t2Count,
    dupGroupItems,
    fodderPct: Number(fodderPct.toFixed(2)),
    transitionalPct: Number(transPct.toFixed(2)),
    nearBisPct: Number(nearBisPct.toFixed(2)),
    godlyPct: Number(godlyPct.toFixed(3))
  };

  // =========================================================================
  // 断言 ②：3,000 人鬼市盲匠压力测试校验（5% 天工锁 + 零量产神弓 + 零夔王套泄露）
  // =========================================================================
  const ghostSim = GhostMerchantSystem.simulateGhostMerchantStressTest(3000, 4);
  assert(ghostSim.tiangongPct >= 3.0 && ghostSim.tiangongPct <= 7.0, `Ghost Merchant Tiangong rate ${ghostSim.tiangongPct}% must center around 5%`);
  assert.strictEqual(ghostSim.kuiOxLeakCount, 0, `Ghost Merchant leaked Kui Ox set: ${ghostSim.kuiOxLeakCount}`);
  assert(ghostSim.nearBisTiangongBows <= 15, `Ghost Merchant mass-produced near-BiS Tiangong bows: ${ghostSim.nearBisTiangongBows}`);

  // 额外核验三部位打孔铁锁 + 6 颗完美骷髅重铸保留同底材与已镶嵌宝石（Codex P1 回归锁）
  for (const sl of SaveContract.EQUIPMENT_SLOTS) {
    const fakeRare = { instanceId: `sock_${sl}`, name: '测试黄装', slot: sl, rarity: 'rare', sockets: 0 };
    const allow = ['head', 'chest', 'mainHand'].includes(sl);
    assert.strictEqual(Boolean(PureBlacksmithV2.canItemEverSocket(fakeRare).allowed), allow, `Socket lock mismatch on slot ${sl}`);
  }
  const cubeSave = SaveContract.createDefaultSave();
  cubeSave.progression.level = 58;
  cubeSave.materials.gem_skull_t5 = 6;
  cubeSave.materials.gem_ruby_t5 = 1;
  cubeSave.materials.item_tiangong_chisel = 1;
  const baseRareBow = ShanhaiLootCatalogV2.generateRareEquipmentV2({ alvl: 58, slot: 'mainHand', forcedTier: 'tiangong', subSeed: 777777 });
  const origBaseTpl = baseRareBow.templateId;
  cubeSave.bagEquipment.push(baseRareBow);
  assert.strictEqual(PureBlacksmithV2.punchSocketOnItem(cubeSave, { location: 'bag', instanceId: baseRareBow.instanceId }).ok, true);
  assert.strictEqual(PureBlacksmithV2.socketGemIntoItem(cubeSave, { location: 'bag', instanceId: baseRareBow.instanceId }, 'gem_ruby_t5').ok, true);
  const rerollOut = KunlunCubeSystem.transmuteRerollRareWithSkulls(cubeSave, baseRareBow.instanceId);
  assert.strictEqual(rerollOut.ok, true);
  assert.strictEqual(rerollOut.item.templateId, origBaseTpl, '6-skull reroll must preserve exact base templateId');
  assert.strictEqual(rerollOut.item.sockets, 1, '6-skull reroll must preserve punched socket');
  assert(rerollOut.item.socketedGem && rerollOut.item.socketedGems.length === 1, '6-skull reroll must preserve socketed gem');
  report.ghostMerchant3000 = ghostSim;

  // =========================================================================
  // 断言 ③：3 座满编【神机弩卫】20秒解体/8秒充能循环 < 30% 总伤占比 & 零双吸触发
  // =========================================================================
  const sentry2 = MartialArts.simulateMohistSentryCycle({ level: 20, hasGongshuQuiver: false, durationSec: 120 });
  const sentry3 = MartialArts.simulateMohistSentryCycle({ level: 20, hasGongshuQuiver: true, durationSec: 120 });
  assert(sentry3.sentrySharePct < 30.0 && sentry3.sentrySharePct >= 20.0, `3-turret sentry share ${sentry3.sentrySharePct}% must stay < 30% (~27%)`);
  assert.strictEqual(sentry3.sentryLeechTriggers, 0, 'Mohist sentry must trigger 0 life/mana leech');

  // 核验满级 60 级总属性点 310 与总技能点 68
  const fullSave = SaveContract.createDefaultSave();
  fullSave.progression.level = 60;
  fullSave.progression.permanentQuestPoints = 15;
  fullSave.martial = MartialArts.createDefaultMartialState();
  fullSave.martial.questSkillPoints = 9; // 三境第1幕(+3) + 三境第4幕刑渊(+6) = 9，连同59升级点共68点
  fullSave.progression.unspentPoints = 0;
  CharacterProgression.backfillLegacyUnspentPoints(fullSave);
  assert.strictEqual(CharacterProgression.MAX_TOTAL_ALLOCATABLE, 310, 'Lv60 + Act3 quests must total 310 attr points');
  assert.strictEqual(fullSave.progression.unspentPoints, 310, 'Lv60 + 15 quest points backfill must yield 310 unspent points');
  assert.strictEqual(MartialArts.computeTotalMartialPoints(fullSave), 68, 'Lv60 + quest skill points must total 68');

  report.mohistSentry = {
    twoTurretsSharePct: sentry2.sentrySharePct,
    threeTurretsSharePct: sentry3.sentrySharePct,
    leechTriggers: sentry3.sentryLeechTriggers
  };

  // =========================================================================
  // 断言 ④：全量运行时代码、数据表与 UI 文案去外部 IP 指纹与零英文缩写扫描
  // =========================================================================
  const scanFiles = [
    path.join(ROOT, 'game.js'),
    ...walkFiles(path.join(ROOT, 'core'), ['.js']),
    ...walkFiles(path.join(ROOT, 'pkg_loot'), ['.js']),
    ...walkFiles(path.join(ROOT, 'pkg_tavern'), ['.js']),
    ...walkFiles(path.join(ROOT, 'subpackages'), ['.js']),
    ...walkFiles(path.join(ROOT, 'pages'), ['.js', '.wxml']),
    ...walkFiles(path.join(ROOT, 'data'), ['.json'])
  ];

  const ipRegex = /\b(diablo|d2|amazon|horadric|charsi|gheed|anya|izual|wirts|cow_king)\b|diablo|d2_/i;
  const legacyShaRegex = /煞压|煞气抗性/;
  const simpleStringLiteral = /(['"`])([^'"`\n]{1,240})\1/g;
  const hasChineseChar = /[\u4e00-\u9fff]/;
  const enAbbrToken = /\b(HP|MP|STR|DEX|LV|CRIT|MF|GF|SOJ)\b/;

  const ipViolations = [];
  const abbrViolations = [];
  const shaViolations = [];

  for (const fp of scanFiles) {
    const rel = path.relative(ROOT, fp).replace(/\\/g, '/');
    const txt = fs.readFileSync(fp, 'utf8');
    const lines = txt.split(/\r?\n/);
    for (let li = 0; li < lines.length; li += 1) {
      const ln = lines[li];
      if (ipRegex.test(ln)) {
        ipViolations.push(`${rel}:${li + 1}: ${ln.trim().slice(0, 100)}`);
      }
      if (legacyShaRegex.test(ln)) {
        shaViolations.push(`${rel}:${li + 1}: ${ln.trim().slice(0, 100)}`);
      }
      let m;
      simpleStringLiteral.lastIndex = 0;
      while ((m = simpleStringLiteral.exec(ln)) !== null) {
        if (hasChineseChar.test(m[2]) && enAbbrToken.test(m[2])) {
          abbrViolations.push(`${rel}:${li + 1}: ${m[2].slice(0, 80)}`);
        }
      }
    }
  }

  assert.strictEqual(ipViolations.length, 0, `External IP terms detected -> ${ipViolations.slice(0, 15).join(' | ')}`);
  assert.strictEqual(abbrViolations.length, 0, `English UI abbreviations detected -> ${abbrViolations.slice(0, 15).join(' | ')}`);
  assert.strictEqual(shaViolations.length, 0, `Legacy resist copy detected -> ${shaViolations.slice(0, 15).join(' | ')}`);

  report.complianceScan = {
    filesScanned: scanFiles.length,
    ipViolations: ipViolations.length,
    abbrViolations: abbrViolations.length,
    shaViolations: shaViolations.length
  };

  // =========================================================================
  // 断言 ⑤：旧版 5 槽及含 legs 存档 100% 无损升迁 + 百分比锁血恒等式校验
  // =========================================================================
  const legacy5Save = SaveContract.createDefaultSave();
  legacy5Save.equipped = {
    weapon: { instanceId: 'old_bow_1', uid: 'uid_old_bow_1', name: '古松猎弓', slot: 'weapon', subType: 'two_hand_bow', rarity: 'rare', stats: { atk: 28 } },
    armor: { instanceId: 'old_arm_1', uid: 'uid_old_arm_1', name: '犀皮猎甲', slot: 'armor', rarity: 'magic', stats: { maxHp: 40 } },
    helm: { instanceId: 'old_hlm_1', uid: 'uid_old_hlm_1', name: '苍鹰皮冠', slot: 'helm', rarity: 'magic', stats: { atk: 5 } },
    ring: { instanceId: 'old_rng_1', uid: 'uid_old_rng_1', name: '青玉扳指', slot: 'ring', rarity: 'rare', stats: { mf: 15 } },
    legs: { instanceId: 'old_leg_1', uid: 'uid_old_leg_1', templateId: 'u_qilin_legguards', name: '麒麟镇岳胫甲', slot: 'legs', rarity: 'unique', stats: { maxHp: 56 } }
  };
  SaveContract.migrateEquipped5To10(legacy5Save);
  assert.strictEqual(legacy5Save.equipped.legs, undefined, 'Legacy legs key must be removed after migration');
  assert(legacy5Save.equipped.mainHand && legacy5Save.equipped.mainHand.uid === 'uid_old_bow_1', 'weapon -> mainHand lossless');
  assert(legacy5Save.equipped.chest && legacy5Save.equipped.chest.uid === 'uid_old_arm_1', 'armor -> chest lossless');
  assert(legacy5Save.equipped.head && legacy5Save.equipped.head.uid === 'uid_old_hlm_1', 'helm -> head lossless');
  assert(legacy5Save.equipped.ringLeft && legacy5Save.equipped.ringLeft.uid === 'uid_old_rng_1', 'ring -> ringLeft lossless');
  assert(legacy5Save.equipped.gloves && legacy5Save.equipped.gloves.slot === 'gloves' && legacy5Save.equipped.gloves.uid === 'uid_old_leg_1', 'legs -> gloves 100% lossless');

  // 百分比锁血恒等式：hp = Math.max(1, Math.round((hp / oldMaxHp) * newMaxHp))
  const lockCases = [
    [150, 300, 420],
    [99, 240, 180],
    [1, 500, 120],
    [300, 300, 560]
  ];
  for (const [hp, oldMax, newMax] of lockCases) {
    const expected = Math.max(1, Math.round((hp / oldMax) * newMax));
    const actual = SaveContract.scaleHpProportionally(hp, oldMax, newMax);
    assert.strictEqual(actual, expected, `HP lock mismatch for (${hp}, ${oldMax} -> ${newMax}): ${actual} !== ${expected}`);
  }

  report.migrationAndHpLock = {
    migratedGlovesSlot: legacy5Save.equipped.gloves.slot,
    migratedGlovesStatsHp: legacy5Save.equipped.gloves.stats.maxHp,
    fnv1aSample: SaveContract.fnv1aHash32('shanhai_v2_save_integrity'),
    hpLockVerifiedCases: lockCases.length
  };

  // 附带核验 Epoch 7 夔牛谷与 50 层双榜
  const kuiSession = KuiOxValleySystem.createKuiOxSession(390, 844, 'hell');
  assert.strictEqual(KuiOxValleySystem.MAX_ACTIVE_BULLS, 32);
  assert.strictEqual(kuiSession.portalLockedOnKill, false);
  assert.strictEqual(TowerController.MAX_TOWER_FLOOR, 50);
  assert.strictEqual(TowerLeaderboardV2.getWorldRankTop100(fullSave).length, 100);

  console.log(JSON.stringify({ allFiveHardAssertionsPassed: true, report }, null, 2));
}

runSuite();
