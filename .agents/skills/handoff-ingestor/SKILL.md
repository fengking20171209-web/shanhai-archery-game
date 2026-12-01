---
name: handoff-ingestor
description: >-
  Ingest, sanitize, and verify cross-node dialogue JSON tables, PNG8/WebP subpackage art atlases,
  and audio sprites for shanhai-archery-miniapp V2.0, then run the V2.0 serial WeChat mini-game release gates.
  Use when importing data/*.json seeds, raw_loot_downloads/* icons, subpackage assets, or running pre-release verification.
---

# Handoff Ingestor — 《山海猎魂录》V2.0 跨节点资产洗图与发版门禁交接规范 (`v2.0`)

Use this skill whenever importing external JSON config tables, art/icon sprites, or audio bundles, or executing pre-audit release verification in `shanhai-archery-miniapp`.

## 1. JSON 源表与纯按钮文案交接 (`data/*.json` -> `data/DataBundle.js`)

1. **编码与纯中文结构核验**：确保所有 `data/*.json` 为 UTF-8 无 BOM 严格 JSON；全部分支对白必须为纯按钮点选（`options` 数组，零自由文本录入），单句简洁纯正简体中文，严禁英文缩写或旧版“煞压”等废弃词。
2. **V2.0 装备与十槽契约**：
   - 统一十槽枚举：`head / chest / mainHand / offHand / gloves / belt / boots / amulet / ringLeft / ringRight`（无 `legs`）；
   - 装备按三阶底材分级（凡品 `1~24` / 百炼 `25~48` / 天工 `49~60`，角色等级上限 `60` 级）；打孔严格仅限 `head / chest / mainHand` 单孔。
3. **强制同步运行时单包**：修改任意 `data/*.json` 后立即执行：
   ```powershell
   python -B tools/sync_data_bundle.py
   ```

## 2. 外部美术洗图、四分包隔离与音频声道门禁

1. **主包零增量与分包水位锁**：主包净体积严格锁死 `<= 2400 KB`（硬上限 `< 2560 KB`，主包贴图/音频增量 `0 KB`）；`pkg_loot`、`pkg_tavern`、`pkg_audio` 单包均须 `<= 2048 KB`；跨仓暂存文件（如 `pkg_loot/icons_3d/**`）禁止入包。
2. **外部图标真透明 PNG8 烘焙**：凡从 `raw_loot_downloads/` 接入新图标，严禁带入假透明灰白棋盘格（校验 `alpha_min == 0`），硬边去杂色后压制为暗黑青铜色板 **PNG8 图集**放入 `pkg_loot/images/` 或 `subpackages/pkg_art_hd/`（规避 iOS `wx.createImage` 加载 `.webp` 偶发空白）。
3. **四大真实分包职责边界**：
   - `pkg_art_hd`（高清场景/首领贴图，改动后运行 `python -B tools/sync_webp_subpackages.py`）
   - `pkg_audio`（主音频，全局 `InnerAudioContext` 硬上限 `<= 10` 路，预分配 `<= 8` / 活跃峰值 `<= 7`）
   - `pkg_tavern`（酒肆系统与单实例语音雪碧图）
   - `pkg_loot`（`ShanhaiSlateSystem.js` 商周青铜十槽、`ShanhaiLootCatalogV2.js`、`PureBlacksmithV2.js`、`KunlunCubeSystem.js`、`GhostMerchantSystem.js`、`KuiOxValleySystem.js`、`TowerLeaderboardV2.js`、`CutscenePlayer25D.js`、`LootLockerCeremony.js`、`CampModalRenderers.js`）

## 3. V2.0 自动化提审与数值压测硬门禁（串行标准命令）

Windows 4 核环境下必须显式注入 `PYTHONIOENCODING=utf-8` 与 `NO_PROXY=localhost,127.0.0.1,::1`，统一加 `-B` 防污染 `__pycache__`，重型门禁与无头冒烟**严格串行**：

```powershell
$env:PYTHONIOENCODING='utf-8'
$env:NO_PROXY='localhost,127.0.0.1,::1'

# 1) V2.0 五大数值压测、去指纹、十槽迁移与锁血硬断言
node --no-warnings tests/verify_v2_shanhai_loot_and_balance.js

# 2) 核心模块与防作弊专项回归（按改动面全跑）
node tools/test_shanhai_fusion_upgrade.js && `
node tools/test_v2_diablo_systems.js && `
node tools/test_v1_1_polish_and_tavern.js && `
node tools/test_melee_combat_vfx.js && `
node tools/test_anticheat_save_contract.js && `
node tools/test_diablo_defeat_heal_portrait_v2.js

# 3) 微信隐私 API 与真机无假广告安全守卫
python -B tools/scan_wx_privacy_api.py

# 4) 画布真透明精灵、主包 <=2400KB 与 30 关波浪难度门禁
python -B tools/canvas_asset_gate.py

# 5) 提审发版终检并刷新 operations/receipts/v1_deploy_ready.receipt.json
python -B tools/gate_deploy_ready.py

# 6) UI/画布改动时追加双分辨率 (390x844 & 375x667) 无头浏览器实屏冒烟
python -B tools/smoke_web_preview.py --phase mvp
```

4. **截图视觉复核（防主会话缓存失效）**：冒烟产出 `tools/web_preview/_smoke_shots/*.png` 后，委派只读子代理检查微信胶囊 `(291,51)-(378,83)` 避让、`375x667` 矮屏单屏零滚动条及零叠字/截断，主编码会话不直接读取大图。
