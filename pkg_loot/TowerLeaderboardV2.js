'use strict';

/**
 * pkg_loot/TowerLeaderboardV2.js
 * 《山海猎魂录》V2.0 通天塔 50 层好友榜与全服前 100 名世界榜（下沉 pkg_loot，0 KB 主包增量）
 * - 支持微信开放数据域好友同玩榜上报与展示
 * - 支持云开发 tower_world_rank 全服前 100 名世界榜同步（离线/未配云环境时提供确定性种子英雄榜兜底，零阻塞）
 * - 点击任意上榜玩家可展开查看通关层数、耗时及全身 10 槽装备词缀快照
 */

const PlatformAdapter = require('../core/PlatformAdapter');
const SaveContract = require('../core/SaveContract');

const SLOT_LABELS_CN = Object.freeze({
  mainHand: '正手',
  offHand: '副手',
  head: '头部',
  amulet: '玉佩',
  chest: '胸部',
  gloves: '手部',
  belt: '腰带',
  ringLeft: '左戒',
  ringRight: '右戒',
  boots: '脚部'
});

function buildPlayerTenSlotSnapshot(saveState) {
  const snap = [];
  const slots = SaveContract.EQUIPMENT_SLOTS || [];
  const eqMap = (saveState && saveState.equipped) || {};
  for (let i = 0; i < slots.length; i += 1) {
    const sk = slots[i];
    const it = eqMap[sk];
    if (!it) {
      snap.push({ slot: sk, slotLabel: SLOT_LABELS_CN[sk] || sk, itemName: '空置', rarity: 'white', affixSummary: '未穿戴' });
      continue;
    }
    const afs = Array.isArray(it.affixes) ? it.affixes.slice(0, 3).map((a) => a.text || a.label || '').filter(Boolean) : [];
    snap.push({
      slot: sk,
      slotLabel: SLOT_LABELS_CN[sk] || sk,
      itemName: String(it.name || '古器'),
      rarity: String(it.rarity || 'rare'),
      affixSummary: afs.length > 0 ? afs.join(' · ') : (it.legendaryEffectName || '基础护体')
    });
  }
  return snap;
}

function buildFallbackWorldTop100(saveState) {
  const names = [
    '云梦射雕客', '北冥折柳人', '苍梧老猎户', '流波追雷者', '不周守山人',
    '赤焰破阵郎', '青松听风客', '寒江孤影箭', '昆仑寻炉使', '太虚穿杨手'
  ];
  const weaponNames = ['破军·穿云弓', '金乌落日弓', '镇岳·落星弓', '流火·射日弓', '惊鸿·惊雷弓'];
  const armorNames = ['夔王苍皮甲', '猿猱疾风衣', '瑶池羽衣', '苍穹·明光铠', '玄冥·玄鳞甲'];
  const list = [];

  for (let rank = 1; rank <= 100; rank += 1) {
    const floor = Math.max(12, 50 - Math.floor((rank - 1) * 0.38));
    const clearSec = 18 + ((rank * 17) % 39);
    const wName = weaponNames[rank % weaponNames.length];
    const cName = armorNames[(rank * 3) % armorNames.length];
    const snapshot = [
      { slot: 'mainHand', slotLabel: '正手', itemName: wName, rarity: rank <= 15 ? 'rare' : 'unique', affixSummary: '箭矢伤害增强+56 · 拉弓攻速+20%' },
      { slot: 'offHand', slotLabel: '副手', itemName: '公输神机囊', rarity: 'unique', affixSummary: '神机弩卫上限+1 · 攻速+15%' },
      { slot: 'head', slotLabel: '头部', itemName: '夔王独角冠', rarity: 'set', affixSummary: '冰缓减半 · 受损转灵30%' },
      { slot: 'amulet', slotLabel: '玉佩', itemName: '神农百草佩', rarity: 'unique', affixSummary: '神农护体 · 全元素抗性+15%' },
      { slot: 'chest', slotLabel: '胸部', itemName: cName, rarity: 'set', affixSummary: '全元素抗性+16% · 气血+35' },
      { slot: 'gloves', slotLabel: '手部', itemName: '赤鳞血拳护手', rarity: 'unique', affixSummary: '拉弓攻速+10% · 受创恢复+30%' },
      { slot: 'belt', slotLabel: '腰带', itemName: '穿山裂石带', rarity: 'unique', affixSummary: '箭矢穿透几率+33% · 身法+15' },
      { slot: 'ringLeft', slotLabel: '左戒', itemName: '玄冰乌鸦戒', rarity: 'unique', affixSummary: '无法被冰冻 · 冰冷吸收15%' },
      { slot: 'ringRight', slotLabel: '右戒', itemName: '辟劫之闪电扳指', rarity: 'magic', affixSummary: '闪电抗性+28% · 气血+12' },
      { slot: 'boots', slotLabel: '脚部', itemName: '火鼠轻皮靴', rarity: 'unique', affixSummary: '火焰抗性+45% · 火抗上限+10%' }
    ];
    list.push({
      rank,
      playerId: `world_hero_${rank}`,
      nickname: `${names[(rank - 1) % names.length]}·${rank}号`,
      level: Math.max(32, 60 - Math.floor(rank * 0.22)),
      floorCleared: floor,
      clearTimeSec: clearSec,
      equipmentSnapshot: snapshot
    });
  }

  // 将当前玩家真实成绩并入榜单排序
  const myFloor = Math.max(0, Math.floor(Number(saveState && saveState.tower && saveState.tower.highestFloorCleared) || 0));
  if (myFloor > 0) {
    const myEntry = {
      rank: 0,
      playerId: 'self_local_hunter',
      nickname: '本尊·山海神射',
      level: Math.max(1, Number(saveState.progression && saveState.progression.level) || 1),
      floorCleared: myFloor,
      clearTimeSec: Math.max(8, Math.floor(Number(saveState.tower && saveState.tower.bestFloorClearSec) || 26)),
      isSelf: true,
      equipmentSnapshot: buildPlayerTenSlotSnapshot(saveState)
    };
    list.push(myEntry);
    list.sort((a, b) => (b.floorCleared - a.floorCleared) || (a.clearTimeSec - b.clearTimeSec));
    if (list.length > 100) list.length = 100;
    for (let i = 0; i < list.length; i += 1) {
      list[i].rank = i + 1;
    }
  }
  return list;
}

let cachedWorldRankList = null;

function submitAndFetchTowerWorldRank(saveState, runSummary, onDone) {
  const cb = typeof onDone === 'function' ? onDone : (() => {});
  const snapshot = buildPlayerTenSlotSnapshot(saveState);
  const record = {
    collection: 'tower_world_rank',
    floorCleared: Math.max(
      Number(runSummary && runSummary.floorReached) || 0,
      Number(saveState && saveState.tower && saveState.tower.highestFloorCleared) || 0
    ),
    clearTimeSec: Math.max(5, Math.round(Number(runSummary && runSummary.bestClearSec) || 24)),
    level: Math.max(1, Number(saveState && saveState.progression && saveState.progression.level) || 1),
    equipmentSnapshot: snapshot
  };

  // 同步通知微信开放数据域同玩好友榜
  if (PlatformAdapter.hasWx() && typeof wx.getOpenDataContext === 'function') {
    try {
      const openCtx = wx.getOpenDataContext();
      if (openCtx && typeof openCtx.postMessage === 'function') {
        openCtx.postMessage({
          type: 'shanhai_tower_50_friend_rank',
          floorCleared: record.floorCleared,
          clearTimeSec: record.clearTimeSec,
          level: record.level
        });
      }
    } catch (e) {
      // 忽略开放域沙箱异常
    }
  }

  // 若宿主已初始化微信云开发，则异步上报并拉取 tower_world_rank 前 100 名
  if (PlatformAdapter.hasWx() && typeof wx !== 'undefined' && wx.cloud && typeof wx.cloud.callFunction === 'function') {
    try {
      wx.cloud.callFunction({
        name: 'tower_world_rank',
        data: { action: 'upsertAndListTop100', record },
        success(res) {
          const remoteList = res && res.result && Array.isArray(res.result.top100) ? res.result.top100 : null;
          cachedWorldRankList = (remoteList && remoteList.length > 0) ? remoteList : buildFallbackWorldTop100(saveState);
          cb({ ok: true, source: remoteList ? 'wx_cloud' : 'local_seed', top100: cachedWorldRankList });
        },
        fail() {
          cachedWorldRankList = buildFallbackWorldTop100(saveState);
          cb({ ok: true, source: 'local_seed', top100: cachedWorldRankList });
        }
      });
      return cachedWorldRankList || buildFallbackWorldTop100(saveState);
    } catch (e) {
      // 降级本地榜单
    }
  }

  cachedWorldRankList = buildFallbackWorldTop100(saveState);
  cb({ ok: true, source: 'local_seed', top100: cachedWorldRankList });
  return cachedWorldRankList;
}

function getWorldRankTop100(saveState) {
  if (!cachedWorldRankList) {
    cachedWorldRankList = buildFallbackWorldTop100(saveState);
  }
  return cachedWorldRankList;
}

module.exports = {
  SLOT_LABELS_CN,
  buildPlayerTenSlotSnapshot,
  buildFallbackWorldTop100,
  submitAndFetchTowerWorldRank,
  getWorldRankTop100
};
