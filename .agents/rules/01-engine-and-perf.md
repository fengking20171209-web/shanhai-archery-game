---
trigger: always_on
description: 《山海猎魂录》渲染零GC、暗黑十槽存档契约与数值守恒工程规范
---

# 01-engine-and-perf — 渲染与数值工程规范

1. **双端适配层 (`core/PlatformAdapter.js`)**：统一封装画布上下文、DPR 缩放、右上角胶囊安全区 `getSafeTopInset()`、震感反馈、本地存储与 CDN 持久缓存，支持微信小程序与微信小游戏平滑切换。
2. **60 FPS 零 GC 铁律 (`core/ObjectPool.js`)**：帧循环 `update` / `render` 内严禁高频分配临时大对象、每帧 `createLinearGradient` 或字符串拼接；飞箭、粒子、伤害飘字、通天光柱一律通过对象池或静态缓存复用。
3. **数据与逻辑解耦 (`data/*.json` -> `data/DataBundle.js`)**：三境猎场参数、精怪与首领配置、十槽暗金装备与词条池、角色纯按钮对话均由 `data/*.json` 驱动并经 `tools/sync_data_bundle.py` 紧凑同步至 `data/DataBundle.js`。
4. **暗黑 2 寻宝递减与难度门禁 (`core/LootEngine.js` & `core/SaveContract.js`)**：严格按 `MF*250/(MF+250)`（暗金）与 `MF*600/(MF+600)`（珍品）计算有效寻宝率；凡尘境自动封印非凡品词缀与护身符且不吞装备，切回高阶境界立即恢复。
5. **十槽原地迁移、扩容上限与防吞装契约 (`core/SaveContract.js`)**：`loadSave` 合并默认档前先映射旧槽位（`weapon -> mainHand`），`migrateEquipped5To10` 原地修改 `saveState.equipped` 保持引用恒定；左右双戒强制校验唯一 `uid`；行囊判满统一调 `getEffectiveBagCap(saveState)`；双手武器 1 换 2 顶替主副手前，行囊披挂须校验行囊余量，大箱直穿须校验 `bagFree + stashFreeAfterTake >= displacedCount` 杜绝 `240` 上限截断丢装；大箱单仓 60 格必须配齐翻页状态机。
6. **十槽全长不动点收敛、双槽排除与等比锁血 (`core/CharacterProgression.js`)**：`aggregateEffectiveAttributesBySource` 须以 `TEN_EQUIP_SLOTS.length`（10 轮）加 `!progressed` 早停求最小不动点（全部古宝 `reqLevel <= 28`）；当候选主手武器与当前副手不兼容时，穿戴校验与 UI 预览必须传 `excludeSlots: ['mainHand', 'offHand']` 防止穿后自封；零值取反写 `v > 0 ? -v : 0` 防 `-0`；一切改变气血上限的操作强制按 `Math.round((hp / oldMaxHp) * newMaxHp)` 等比例锁血；新增一次性/日常领奖状态必入 `writeTowerShadow`。
7. **分包专属图标覆盖隔离 (`pkg_loot/`)**：新石板定制缩略图映射收敛于模块内 `D2_SLATE_ICON_OVERRIDES`，严禁改动 `LootLockerCeremony.resolveLootIconId` 历史返回契约。
