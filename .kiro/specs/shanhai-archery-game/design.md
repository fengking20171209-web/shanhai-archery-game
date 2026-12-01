# 设计文档 — 《山海猎魂录》V2.0 收尾打磨

## 1. 现有架构

```
game.js  (createGameApp, 帧循环, 触摸, onHide/onShow, 营地/猎场渲染)
  ├─ core/PlatformAdapter   画布 / DPR / 胶囊安全区 / 存储 / requestFrame
  ├─ core/DataRegistry ──── data/DataBundle.js (由 data/*.json 生成)
  ├─ core/SaveContract      存档读写、_bak、影子、签名、营地经济
  ├─ core/HuntController    猎局与塔战状态机
  │    ├─ core/Ballistics   拉弓、弹道、命中
  │    ├─ core/BossAI       首领行为
  │    ├─ core/TowerController  50 层通天塔
  │    └─ core/HuntingRenderer  猎场绘制
  ├─ core/AudioManager      BGM / SFX 总线、6 路 SFX 池、fallbackSrc
  ├─ core/AssetLoader ───── wx.loadSubpackage → registerSubpackageExport
  │    ├─ pkg_loot/game.js      13 个系统模块（十槽、铁匠、乾坤炉、鬼市…）
  │    ├─ pkg_tavern/game.js    酒肆与语音
  │    ├─ subpackages/pkg_art_hd  高清图集（仅资源）
  │    └─ subpackages/pkg_audio   扩展 BGM（仅资源）
  └─ core/ReleaseConfig     版本、MVP 开关、存档键
```

### 1.1 视图状态

`ui.viewMode` 取 `'camp'` 或 `'hunt'`。`renderFrame()` 每帧清空 `ui.hitTargets`，根据视图分别调用 `renderHuntView()` 或 `renderCampView()` + `renderActiveModal()`，最后绘制飞珠与提示层。通天塔复用 `'hunt'` 视图，由 `huntController.startTower()` 进入。

### 1.2 输入

- 猎场：`activeHuntTouches[touchId]` 记录每个触点的角色（`aim` / `focus` / `ui`），分发给 `huntController.handleAimMove / handleAimEnd / handleFocusEnd`。
- 营地：单指针 `pointerState`，移动超过 10px 视为滚动，否则在抬起时倒序命中 `ui.hitTargets` 并调用 `onTap()`。

### 1.3 存档

`loadSave()` 读主槽与 `_bak` 槽 → 选择较新的有效槽 → 迁移与校验。两个槽都损坏时进入 `_corruptRecoveryBlocked` 只读熔断。`persistSave()` 按“主槽 → 回读校验 → `_bak` → 影子”的顺序写入，失败返回 `false`。

### 1.4 分包

`loadSingleSubpackage` 维护每个分包的状态（`loading` / `ready` / `fallback`）与等待队列。`pkg_loot` 与 `pkg_tavern` 需要代码导出，就绪时会校验 `getSubpackageExport(name)` 不为空。调用方在导出缺失时使用兜底渲染。

## 2. 本轮改动设计

### 2.1 切后台存档防护（需求 9）

**问题**：`wx.onHide` 回调按顺序调用 `cancelAllInputs`、五次 `pauseSessionForHide`、`AudioManager.stopAll`，最后才 `persistSave`。前面任一调用抛错，存档就会被跳过。

**方案**：在回调内定义 `safeStep(fn)`，用 `try/catch` 包住每一步，捕获后 `console.error` 记录。五个副业会话改为数组遍历，存档放在最后一步。`wx.onShow` 用同样方式处理。

**取舍**：可以只把 `persistSave` 移到最前面，但存档前需要先暂停副业会话，让计时状态正确落盘。所以保留原顺序，只加隔离。

### 2.2 分包音效失败兜底（需求 10）

**问题**：`.gitignore` 中的 `*.wav` 规则把 `pkg_tavern/audio/*.wav` 排除在版本库外，仓库里只有 `bgm_tavern_dice.mp3`。`pkg_tavern` 加载后，`AudioManager.play()` 会使用 `pkg_tavern/audio/roar_bear.wav` 等不存在的路径。SFX 槽的 `onError` 原本只把槽位设为空闲，结果熊吼、爪击、近战、酒肆骰子等 13 个音效全部静音。

**方案**：
- 模块级 `BROKEN_SFX_SRC = new Set()`。
- SFX 槽的 `onError` 改为 `onSlotError`：读取 `slot.lastSrc` 与 `SFX_CONFIG[slot.lastSfxId]`，如果失败的源不是兜底源且之前没有记过，就加入集合，把 `ctx.src` 改为 `fallbackSrc` 后重播一次。
- `play()` 计算 `effectiveSrc` 时，如果 `cfg.src` 已在集合中，就直接使用 `fallbackSrc`。

**取舍**：
- 不补录 wav 文件。用户要求不动美术与音频资源，而且这些文件的生成脚本依赖本地 TTS 与合成环境。
- 不修改 `.gitignore`。等资源真正入库时再加 `!pkg_tavern/audio/*.wav`。
- 兜底只重试一次，避免兜底源也失败时进入循环。

### 2.3 打包排除（需求 11）

`tools/gate_deploy_ready.py` 的预算检查发现无后缀的 `LICENSE` 会进入主包，它不在小游戏的后缀白名单内。处理方法是在 `packOptions.ignore` 中加入 `LICENSE`（file），并加入 `.kiro`（folder 与 glob），防止规范文档进包。

### 2.4 文档与测试（需求 12）

- `README.md` 按代码重写玩法描述：四幕名称与首领、330 分的真实含义、难度名称、60 级、50 层通天塔、实测主包体积。
- `tools/test_diablo_vfx_kernel.js` 把 `fx_diablo_fire_nether_4x4.png` 改为 `fx_shanhai_fire_nether_4x4.png`，与 `core/ShanhaiWeChatVfxKernel.js` 和 `tools/canvas_asset_gate.py` 保持一致。
- 断言 V1 行为的旧测试不改动，在 `.kiro/steering/tech.md` 中标为过期。

### 2.5 不做的事

- 不对压缩过的 `core/` 模块做整体格式化：主包余量约 49 KB，格式化会超出预算。
- 不移除 `appRuntime` 上的预览调试钩子：`tools/web_preview` 与多个测试依赖它们。这里只记录风险。
- 不修改任何玩法数值、关卡数据或美术音频资源。

## 3. 验证策略

| 项目 | 方法 |
| --- | --- |
| 语法 | 对所有运行时 JS 执行 `node --check` |
| V2 回归 | `tests/verify_v2_shanhai_loot_and_balance.js`、`test_shanhai_fusion_upgrade.js`、`test_melee_combat_vfx.js`、`test_diablo_vfx_kernel.js` |
| 音效兜底 | 用 mock `wx.createInnerAudioContext` 触发 `onError`，确认改播 `assets_main/sfx/boss_roar.wav`，再次播放直接走兜底 |
| 切后台 | 用 mock `wx` 注册 `onHide`，让 `pauseSessionForHide` 抛错，确认 `setStorageSync` 仍被调用 |
| 包体 | 调用 `gate_deploy_ready.check_main_package_budget()`，确认主包 `<= 2400 KB` 且无白名单错误 |
| 隐私 | `python -B tools/scan_wx_privacy_api.py` 结果为 `auditPassed: true` |
