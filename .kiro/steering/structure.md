---
inclusion: always
---

# 目录结构

## 进入微信包的运行时文件

| 路径 | 说明 |
| --- | --- |
| `game.js` | 入口（约 4400 行）：启动、帧循环、营地与猎场渲染、触摸输入、`wx.onHide/onShow`、预览调试钩子。`module.exports` 导出运行时对象供 `tools/web_preview` 与测试使用 |
| `game.json` | 竖屏配置与四个分包声明 |
| `core/` | 主包引擎模块（零 DOM 依赖）：`HuntController` 猎场与塔战状态机、`HuntingRenderer`、`Ballistics` 弹道、`BossAI`、`SaveContract` 存档与防作弊、`PlatformAdapter` 平台适配、`AssetLoader` 资源与分包、`AudioManager`、`ObjectPool`、`TowerController`、`CharacterProgression`、`LootEngine`、`MartialArts`、`QuestEngine`、`CampProfessions`、`ReleaseConfig` 等 |
| `data/DataBundle.js` | 由 `tools/sync_data_bundle.py` 从 7 张 `data/*.json` 生成的运行时唯一数据源 |
| `assets_main/` | 主包美术（webp）、BGM（mp3）、SFX（wav） |
| `assets/ui/` | 游戏圈按钮图 |
| `pkg_loot/` | 分包：十槽石板、战利品目录、铁匠铺、乾坤炉、鬼市、夔牛秘境、塔排行、过场、宝箱仪式、营地面板渲染。入口 `pkg_loot/game.js` 通过 `AssetLoader.registerSubpackageExport('pkg_loot', …)` 注册 |
| `pkg_tavern/` | 分包：酒肆系统与语音雪碧图 |
| `subpackages/pkg_art_hd/` | 分包：高清场景、首领与 VFX 图集 |
| `subpackages/pkg_audio/` | 分包：第二、三幕与通天塔 BGM、首领与结算音效 |

## 不进包的开发文件

- `tools/`：构建、门禁、测试脚本与 `tools/web_preview/` 浏览器预览壳（`wx_shim.js` 模拟 `wx`）。
- `tests/`：V2 权威数值与存档回归。
- `data/*.json`：数据源表（编辑后同步到 DataBundle）。
- `docs/`、`operations/`、`governance/`、`.agents/`、`.kiro/`：文档、运维回执、规范。
- `_staging/`、`raw_loot_downloads/`、`assets_source/`、`pkg_loot/icons_3d/`：暂存与原始素材。
- `pages/`、`app.js`、`app.json`、`app.wxss`、`sitemap.json`：早期小程序形态遗留，不被 `game.js` 引用，但 `tools/gate_deploy_ready.py` 仍会检查它们。

## 约定

- 新增 UI 面板、图集与玩法模块放进 `pkg_loot/`，不要增加主包体积。
- `core/` 下的大型模块（`HuntController`、`SaveContract`、`AudioManager` 等，清单见 `tools/compact_main_js.py` 的 `TARGETS`）是刻意压缩过的格式：去掉行首缩进与独立注释行，以守住主包预算。不要对它们做整体格式化，否则主包会超出 2400 KB。`game.js`、`pkg_*` 与其余 `core/` 文件使用 2 空格缩进。修改时保持所在文件的现有风格。
- 文档与日志中不要出现 Windows 盘符加反斜杠的路径片段，门禁会把它当作红线命中。
