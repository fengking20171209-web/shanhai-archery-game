---
inclusion: always
---

# 产品概览 — 《山海猎魂录》Shanhai Archery Game

微信小游戏（`project.config.json` 的 `compileType: "game"`，竖屏），灵感来自《山海经》的国风射猎刷宝 RPG。Kiroween 2026 Skeleton Crew 参赛作品。当前版本 `core/ReleaseConfig.js` 中的 `VERSION: '2.0.0'`。

## 核心玩法（以代码为准）

- **营地 → 猎场双态**：`game.js` 用 `ui.viewMode` 在 `'camp'` 与 `'hunt'` 之间切换；营地内的面板通过 `ui.modalType` 叠加渲染。没有独立的场景状态机。
- **四幕猎场**（`data/scenes_3acts.json` 的 `acts`）：
  - `forest_mist` 第一幕·青松迷雾林，首领 `iron_bear_king` 玄铁黑熊王
  - `snow_peak` 第二幕·北冥玄冰原，首领 `sky_eagle_king` 苍穹金雕王
  - `shennong_gorge` 第三幕·云梦巫沼泽，首领 `flame_yeti_king` 赤焰雪怪王
  - `kunlun_abyss` 第四幕·昆仑赤焰渊，首领 `chaos_devourer_beast` 混沌吞天兽
  - 普通难度下按击败上一幕首领逐幕解锁；`kui_ox_valley` 夔牛秘境在 `progression.kuiOxPortalOpen` 且 `pkg_loot` 已加载时出现。
- **射猎规则**（`scenes_3acts.json` 的 `rules`）：单局 60 秒；得分 150 召唤镇关首领；得分 330 触发野味双倍（`doubleHarvestScore`）；满弦 0.34 秒；凝神缓时倍率 0.55，每秒耗气 22；暴击倍率 2.2。
- **难度**（`game.js` 的 `DIFFICULTY_OPTIONS`）：`normal` 凡境（1–27 级）、`nightmare` 劫境（28–46 级）、`hell` 绝境（47–60 级）。
- **成长**（`core/CharacterProgression.js`）：等级上限 60，每级 5 点潜能，主线额外 15 点，合计 310 点；四系抗性默认上限 75%、装备最高 95%。
- **装备十槽**：`head / chest / mainHand / offHand / gloves / belt / boots / amulet / ringLeft / ringRight`，由 `pkg_loot/ShanhaiSlateSystem.js` 管理。
- **通天塔**（`core/TowerController.js`）：`MAX_TOWER_FLOOR = 50`，每层 60 秒，每日 3 次；`data/tower_10floors.json` 只配置 10 层，其余层按模运算复用。
- **主线剧情**（`data/quests_5acts.json`）：5 幕 15 个任务，9 位名士证言；全部为按钮点选分支。
- **角色**（`data/characters_10.json`）：10 名角色（云惊鸿、苏月娘、沈清茗、白芷、青丘灵狐、秦烈、陆轻舟、萧寒衣、铁手老胡、江畔渔翁）。
- **营地设施**：V2 营地底栏由 `getUnlockedCampBuildings` 给出铁匠铺、鬼市盲匠、昆仑乾坤炉；酒肆在 `pkg_tavern` 分包中。

## 功能开关（`ReleaseConfig.MVP_FEATURES`，`MVP_MODE: true`）

开启：新手首射教学、渐进解锁、乾坤大箱、手动加点、武学树、任务卷轴、通天塔、山海兽谱。
关闭：挖矿、炼丹、射柳戏、每日三签、后续剧情。新增功能前先确认对应开关。

## 不可违反的产品约束

- 纯按钮点选交互：零文本输入框、零可编辑弹窗（个人主体提审要求）。
- 纯本地存储（`wx.setStorageSync`），不收集个人信息；`AUDIT_SAFE_MODE: true` 时无真实广告，改用每日 3 次免费侠客援助。
- 全部文案为简体中文武侠用语（猎获、击败、震退、破绽），不夹杂英文缩写。
- 不改动核心玩法数值与美术资源，除非任务明确要求。
