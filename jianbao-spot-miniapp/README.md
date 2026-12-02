# 《鉴宝找茬》微信小游戏工程 (v1.0 初稿)

Kiroween 2026 Skeleton Crew 赛道国风古瓷掌眼找茬小游戏，与《山海猎魂录》共用同一套纯 JS Canvas 2D 微内核骨架。

## 快速运行与验收

1. **微信开发者工具运行**：打开微信开发者工具 → 导入项目 → 选择本目录（测试号 `touristappid` 即可直接运行，零登录零权限）。
2. **离线双图差分连通域质检（研发期脚本，已配置 `packOptions.ignore` 不入包）**：
   ```bash
   python3 tools/verify_spot_pairs.py subpackages/pkg_porcelain
   ```

## 目录结构

- `game.js` / `game.json` / `app.js` / `project.config.json`：竖屏小游戏主入口与分包配置
- `core/`：
  - 复用同源骨架：`PlatformAdapter.js`、`AssetLoader.js`、`AssetManifest.js`、`AudioManager.js`、`DataRegistry.js`、`LootEngine.js`、`SaveContract.js`、`ShanhaiWeChatVfxKernel.js`
  - 新增找茬核心：`SpotController.js`、`SpotRenderer.js`、`SpotSaveAdapter.js`（`jianbao_spot_v1` 独立签名存档 + v2.0 四分片迁移预留）、`CollectionLoader.js`（v2.0 合集动态加载与单关纹理防 OOM 驻留）
- `data/`：`porcelain_levels.js`（6 关 30 处五维差异与 40–65 字一级信源知识卡）、`DataBundle.js`、`catalog_index.json`（v2.0 总目预留）
- `subpackages/pkg_porcelain/`：12 张 `768×1152` WebP 瓷器图、`col_porc_01.json`、`SpotArchiveModals.js`
- `tools/`：`verify_spot_pairs.py`（像素差分连通块严格 `== 5` 质检门禁）、`build_demo_right_pairs.py`（确定性局部蒙版 3px 羽化贴回示范脚本）
