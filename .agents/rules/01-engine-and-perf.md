---
trigger: always_on
description: 《山海猎魂录》V2.0 渲染零GC、商周青铜十槽存档契约、四抗养成与数值守恒工程规范
---

# 01-engine-and-perf — V2.0 渲染与数值工程规范

1. **双端适配层 (`core/PlatformAdapter.js`)**：统一封装画布上下文、DPR 缩放、右上角胶囊安全区 `getSafeTopInset()`、震感反馈、本地存储（含 `_bak` 双槽原子备份与只读损坏熔断）及 CDN 持久缓存，支持微信小程序与微信小游戏平滑切换。
2. **60 FPS 零 GC 铁律 (`core/ObjectPool.js`)**：帧循环 `update` / `render` 内严禁高频分配临时大对象、每帧 `createLinearGradient`（统一采用 `WeakMap` 有界缓存）或字符串拼接；飞箭、粒子、伤害飘字、通天光柱与碎石切片一律通过对象池复用。
3. **数据与逻辑解耦 (`data/*.json` -> `data/DataBundle.js`)**：四幕三境参数、精怪与首领配置、装备词条池、角色纯按钮对话与通天塔 50 层配置均由 `data/*.json` 驱动并经 `python -B tools/sync_data_bundle.py` 紧凑同步至 `data/DataBundle.js`。
4. **60 级四维成长、四元素抗性与等比锁血 (`core/CharacterProgression.js`)**：
   - 等级上限 `60` 级（每级 `+5` 自由潜能 + 主线三境共 `15` 点 = `310` 点，`30` 级前无限免费洗点）；
   - 四系抗性（火焰、冰冷、闪电、毒素）默认上限 `75%`、提上限装备最高 `95%`、下限 `-100%`、物免上限 `50%`，三境递进惩罚 `0% / -35% / -85%`；
   - 一切改变最大气血的操作强制执行 `Math.max(1, Math.round((hp / oldMaxHp) * newMaxHp))` 百分比锁血防刷回血，零值取反写 `v > 0 ? -v : 0` 防 `-0`。
5. **商周青铜错金十槽与防吞装契约 (`pkg_loot/ShanhaiSlateSystem.js` & `core/SaveContract.js`)**：
   - 统一十槽枚举 `head / chest / mainHand / offHand / gloves / belt / boots / amulet / ringLeft / ringRight`（自动执行旧五槽及 `legs -> gloves` 无损迁移，保持 `saveState.equipped` 原地引用并落盘 FNV-1a + `_bak` 校验）；
   - 左右双戒强制校验唯一 `uid`；行囊判满统一调 `getEffectiveBagCap(saveState)`；双手武器 1 换 2 须校验行囊与大箱余量杜绝 `240` 上限截断丢装；`aggregateEffectiveAttributesBySource` 以 `10` 轮加 `!progressed` 求不动点，不兼容副手时传双槽排除。
6. **零手动药水、8 技能树与工坊防刷铁锁 (`core/MartialArts.js` & `pkg_loot/`)**：
   - 彻底取消手动喝药按钮与行囊药瓶，战利品磁吸赤血珠/青灵珠续航；
   - 重构为 `4` 主动 + `4` 被动（单技上限 `20` 级，总 `68` 点）；【神机弩卫】锁定 `20s` 解体、`8s` 充能存 2 发、`1.0 发/秒` 零双吸且满编 3 座总伤占比 `< 30%`；
   - 铁匠铺打孔严控仅限 `head / chest / mainHand` 单孔（其余 7 槽 `maxSockets: 0`）；昆仑乾坤炉重铸保留原装备精确底材 `templateId`、镶孔 `sockets` 与 `socketedGems`；鬼市盲匠锁死约 `5%` 天工升阶率且绝不泄露【荒古夔王战衣】。
