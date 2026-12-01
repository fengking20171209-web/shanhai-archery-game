---
inclusion: always
---

# 技术栈与工程约束

## 运行时

- 微信小游戏，`libVersion 2.32.3`，入口 `game.js` + `game.json`。纯 CommonJS（`require` / `module.exports`），无打包器、无 npm 依赖。
- 渲染：单张 Canvas 2D 根画布（`PlatformAdapter.createGameRootCanvas()`），帧循环用 `PlatformAdapter.requestFrame`（依次回退 `canvas.requestAnimationFrame`、全局 `requestAnimationFrame`、`setTimeout(16)`），`dt` 夹在 0.004–0.05 秒。
- 所有 `wx.*` 调用必须先判断 `PlatformAdapter.hasWx()` 或 `typeof wx.xxx === 'function'`，并包在 `try/catch` 中；`core/` 模块要能在 Node 中直接 `require` 跑单测。

## 关键模块约定

- **存储**：只经 `PlatformAdapter.getStorageResult / setStorage` 访问。存档键在 `ReleaseConfig`：`shanhai_archery_save_v1`（主槽）、`_bak`（备份槽）、`shanhai_save_shadow_v1`（影子）、`guofeng_matrix_save_v1`（跨游戏冰窖）。
- **存档**：`SaveContract.loadSave()` / `persistSave(save)`。存档损坏时 `_corruptRecoveryBlocked` 会阻止覆盖写入，不要绕过。签名使用 FNV-1a + Murmur3 混合。
- **分包**：只经 `AssetLoader.loadSingleSubpackage(name, canvas, onDone)` 与 `AssetLoader.getSubpackageExport(name)`；失败时状态为 `'fallback'`，调用方必须有兜底渲染。
- **音频**：`AudioManager` 单例，`MAX_AUDIO_INSTANCES = 10`，SFX 池 6 路。每个分包音效都要配 `fallbackSrc`（指向 `assets_main/sfx/*.wav`）；分包文件加载失败后自动改走兜底。
- **数据**：编辑 `data/*.json` 后必须运行 `python -B tools/sync_data_bundle.py` 重新生成 `data/DataBundle.js`；真机只读取 DataBundle。
- **性能**：帧循环内禁止每帧创建渐变、大对象或拼接字符串；飞箭、粒子、飘字走 `core/ObjectPool.js`。

## 包体预算

- 主包 `<= 2400 KB`（硬顶 `< 2560 KB`）；`pkg_loot`、`pkg_tavern`、`pkg_audio` 各 `<= 2048 KB`；全包 `<= 30 MB`。
- 不进包的文件靠 `project.config.json` 的 `packOptions.ignore` 排除（`tools/`、`tests/`、`docs/`、`operations/`、`governance/`、`.agents/`、`.kiro/`、`_staging/`、`*.md`、`data/*.json`、`LICENSE` 等）。新增非运行时目录时同步加入。

## 常用命令

```bash
# 数据同步
python -B tools/sync_data_bundle.py

# V2 权威回归（应全部通过）
node --no-warnings tests/verify_v2_shanhai_loot_and_balance.js
node tools/test_shanhai_fusion_upgrade.js
node tools/test_melee_combat_vfx.js
node tools/test_diablo_vfx_kernel.js

# 语法检查
for f in game.js core/*.js pkg_loot/*.js pkg_tavern/*.js subpackages/*/game.js; do node --check "$f"; done

# 隐私接口扫描
python -B tools/scan_wx_privacy_api.py

# 发版门禁（需要 Pillow；工作区盘符检查仅适用于 Windows H 盘工作站）
python -B tools/canvas_asset_gate.py
python -B tools/gate_deploy_ready.py
```

已知过期的 V1 时代测试（断言 30 级上限、旧营地建筑、未入库的 `pkg_tavern/audio/*.wav`）：`tools/test_v2_diablo_systems.js`、`tools/test_anticheat_save_contract.js`（第 7 项起）、`tools/test_v1_1_polish_and_tavern.js`、`tools/test_diablo_defeat_heal_portrait_v2.js`。修改相关代码前先阅读断言，不要为通过这些测试去改动 V2 玩法。
