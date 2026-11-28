---
name: handoff-ingestor
description: >-
  Ingest, sanitize, and verify cross-node dialogue JSON tables, PNG8/WebP subpackage art atlases,
  and audio sprites for shanhai-archery-miniapp, then run the V1.2 6-gate WeChat mini-game release check.
  Use when importing data/*.json seeds, raw_loot_downloads/* icons, subpackage assets, or running pre-release verification.
---

# Handoff Ingestor — 《山海猎魂录》跨节点资产洗图与六道提审门禁交接规范 (`v1.2`)

Use this skill whenever importing external JSON config tables, art/icon sprites, or audio bundles, or executing pre-audit release verification in `shanhai-archery-miniapp`.

## 1. JSON 源表与纯按钮文案交接 (`data/*.json` -> `data/DataBundle.js`)

1. **编码与结构核验**：确保所有 `data/*.json` 为 UTF-8 无 BOM 严格 JSON；全部分支对白必须为纯按钮点选（`options` 数组，零文本输入框），单句对白简洁纯中文（零 `HP/MP/LV/STR/DEX/DPS` 英文缩写，零血腥或违规词）。
2. **装备与关卡契约**：新增装备须对齐十槽枚举（`mainHand/offHand/helm/amulet/armor/belt/ringLeft/ringRight/legs/boots`），所有传奇/暗金 `reqLevel <= 28`，词条声明合法的 `allowedSlots`。
3. **强制同步运行时单包**：修改任意 `data/*.json` 后立即执行：
   ```powershell
   python -B tools/sync_data_bundle.py
   ```

## 2. 外部美术洗图、四分包隔离与音频声道门禁

1. **主包零增量红线**：主包净体积严格锁死 `<= 2400 KB`（硬上限 `< 2560 KB`），主包贴图/音频增量必须为 **0 KB**。
2. **外部图标真透明 PNG8 烘焙**：凡从 `raw_loot_downloads/` 等目录接入新图标，严禁带入假透明灰白棋盘格（必须校验 `alpha_min == 0`），经硬边去杂色并压制为暗黑青铜色板 **PNG8 图集**放入 `pkg_loot/images/` 或 `subpackages/pkg_art_hd/`（规避 iOS `wx.createImage` 加载 `.webp` 偶发空白）。
3. **四大真实分包与章节预载**：
   - `pkg_art_hd`（高清场景/首领贴图，改动后运行 `python -B tools/sync_webp_subpackages.py`）
   - `pkg_audio`（主音频，全局并发池锁死 `SFX(<=6) + BGM(2) + VoiceSprite(1) <= 9~10` 路）
   - `pkg_tavern`（酒肆系统与单实例语音雪碧图）
   - `pkg_loot`（暗黑十槽石板 `DiabloSlateSystem.js`、开箱仪式、破框立绘、苏九黎百晓库与营地弹窗渲染器）

## 3. V1.2 六道自动化提审硬门禁（串行标准命令）

Windows 4 核环境下必须显式注入 `PYTHONIOENCODING=utf-8` 与 `NO_PROXY=localhost,127.0.0.1,::1`，且重型门禁与无头冒烟**严格串行**：

```powershell
$env:PYTHONIOENCODING='utf-8'
$env:NO_PROXY='localhost,127.0.0.1,::1'

# 1) 六套核心与防作弊 Node 单元回归
node tools/test_shanhai_fusion_upgrade.js && `
node tools/test_v2_diablo_systems.js && `
node tools/test_v1_1_polish_and_tavern.js && `
node tools/test_melee_combat_vfx.js && `
node tools/test_anticheat_save_contract.js && `
node tools/test_diablo_defeat_heal_portrait_v2.js

# 2) 微信隐私 API 与真机无假广告安全守卫
python -B tools/scan_wx_privacy_api.py

# 3) 画布真透明精灵、主包 <=2400KB 与 30 关波浪难度门禁
python -B tools/canvas_asset_gate.py

# 4) 双分辨率 (390x844 & 375x667) 无头浏览器冒烟与实屏截图
python -B tools/smoke_web_preview.py --phase mvp

# 5) 提审发版终检并刷新 operations/receipts/v1_deploy_ready.receipt.json
python -B tools/gate_deploy_ready.py
```

4. **截图视觉复核（防主会话缓存失效）**：冒烟产出 `tools/web_preview/_smoke_shots/*.png` 后，委派只读子代理检查微信胶囊 `(291,51)-(378,83)` 避让、`375x667` 矮屏单屏零滚动条及零叠字/截断，主编码会话不直接读取大图。
