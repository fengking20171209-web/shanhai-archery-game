# 需求文档 — 《山海猎魂录》V2.0 收尾打磨

## 简介

本文档描述《山海猎魂录》微信小游戏 V2.0 已实现的核心行为，以及本轮收尾打磨的需求。第 1–8 条依据现有代码整理（引用的模块与数值都可以在仓库中找到），用来约束打磨工作不得改变这些行为；第 9–12 条是本轮新增的修复与文档需求。

需求采用 EARS 格式（WHEN / IF / WHILE / THEN / SHALL）。

## 术语

- **运行时**：`game.js` 中 `createGameApp()` 返回的游戏实例。
- **猎局**：`core/HuntController.js` 驱动的一次射猎回合。
- **规则表**：`data/scenes_3acts.json` 的 `rules` 对象，运行时经 `data/DataBundle.js` 读取。
- **存档契约**：`core/SaveContract.js`。
- **分包加载器**：`core/AssetLoader.js` 的 `loadSingleSubpackage`。
- **主包**：未被 `packOptions.ignore` 排除、且不在 `game.json` 分包根目录下的文件。

---

## 需求 1：启动与帧循环

**用户故事**：作为玩家，我希望打开小游戏就进入营地或新手开场，并且画面流畅。

### 验收标准

1. WHEN 小游戏启动 THEN 运行时 SHALL 依次创建根画布、加载数据、调用 `SaveContract.loadSave()`、初始化音频并播放营地 BGM。
2. WHEN `GodBowTrialPrologue.shouldTriggerOnBoot()` 为真 THEN 运行时 SHALL 直接以 `forest_mist`、`stageLevel: 1` 开启神弓开场猎局。
3. WHEN 每帧回调触发 THEN 运行时 SHALL 把帧间隔 `dt` 限制在 0.004–0.05 秒之间再更新计时器与渲染。
4. WHILE 小游戏处于后台（`isHidden` 为真）THEN 运行时 SHALL 跳过更新与渲染，只重置帧时间并继续调度下一帧。

## 需求 2：射猎回合

**用户故事**：作为玩家，我希望在 60 秒内拉弓射猎精怪、召唤并击败首领。

### 验收标准

1. WHEN 普通猎局开始 THEN 猎局 SHALL 使用规则表的 `roundDurationSec`（默认 60 秒）作为倒计时；首射教学局 SHALL 使用 30 秒。
2. WHEN 玩家按住画布拉弓 THEN 弹道模块 SHALL 按 `fullDrawSec`（默认 0.34 秒，受装备与侠客加成缩短，最短 0.14 秒）计算蓄力比例。
3. WHEN 猎局得分达到 `bossSpawnScore`（默认 150）THEN 猎局 SHALL 召唤该幕镇关首领。
4. WHEN 猎局结算且得分 `>= doubleHarvestScore`（默认 330）THEN 猎局 SHALL 将本局材料数量乘以 2 计入存档。
5. WHILE 玩家按住凝神按钮且内力充足 THEN 猎局 SHALL 以 `focusBulletTimeScale`（0.55）放慢时间，并按 `focusQiDrainPerSec`（22/秒）消耗内力。

## 需求 3：幕次解锁与难度

### 验收标准

1. WHEN 难度为 `normal` THEN 营地 SHALL 始终开放 `forest_mist`，并在分别击败 `iron_bear_king`、`sky_eagle_king`、`flame_yeti_king` 后开放 `snow_peak`、`shennong_gorge`、`kunlun_abyss`。
2. WHEN 难度不是 `normal` THEN 营地 SHALL 开放全部四幕。
3. WHEN `progression.kuiOxPortalOpen` 为真且 `pkg_loot` 已加载 THEN 营地 SHALL 额外显示 `kui_ox_valley` 夔牛秘境。

## 需求 4：角色成长与装备

### 验收标准

1. 角色成长模块 SHALL 把等级上限定为 60，每升一级发放 5 点潜能。
2. IF 旧存档等级高于 60 THEN 角色成长模块 SHALL 把等级夹到 60，且不清除资产与装备。
3. WHEN 任何操作改变最大气血 THEN 系统 SHALL 按 `Math.max(1, Math.round((hp / oldMaxHp) * newMaxHp))` 等比保留当前气血。
4. 装备系统 SHALL 只使用十槽枚举 `head / chest / mainHand / offHand / gloves / belt / boots / amulet / ringLeft / ringRight`，WHEN 读取含 `legs` 的旧存档 THEN SHALL 无损迁移到 `gloves`。

## 需求 5：通天塔

### 验收标准

1. 通天塔 SHALL 支持 1–50 层（`MAX_TOWER_FLOOR = 50`），每层限时 60 秒。
2. WHEN 楼层号大于配置表中的 10 层 THEN 通天塔 SHALL 按 `floors[(f - 1) % 9]` 复用楼层模板。
3. IF 当日挑战次数已达 `SaveContract.TOWER_DAILY_LIMIT`（3）THEN 存档契约 SHALL 拒绝开始新的通天塔挑战。
4. IF `ENABLE_TOWER` 开关关闭 THEN 运行时 SHALL 不允许从营地进入通天塔。

## 需求 6：存档与防作弊

### 验收标准

1. WHEN 读取存档 THEN 存档契约 SHALL 同时读取主槽与 `_bak` 槽，且只有在 `_bak` 的 rev 比主槽更新、并且主槽 rev 大于 0 时才优先采用 `_bak`。
2. IF 两个槽都损坏或读取出错 THEN 存档契约 SHALL 返回默认存档并设置 `_corruptRecoveryBlocked`，THEN 后续 `persistSave` SHALL 拒绝覆盖写入（除非显式 `forceOverwriteCorrupt`）。
3. WHEN 写入存档 THEN 存档契约 SHALL 先写主槽并回读校验 rev 与金币，再写 `_bak` 与影子存档。
4. IF 写入失败 THEN 存档契约 SHALL 返回 `false` 并给出节流提示，不抛出异常。

## 需求 7：分包加载

### 验收标准

1. WHEN 启动完成 THEN 运行时 SHALL 预加载 `pkg_art_hd`、`pkg_audio`、`pkg_loot`；`pkg_tavern` SHALL 在首次打开酒肆时按需加载。
2. IF `wx.loadSubpackage` 失败或抛错 THEN 分包加载器 SHALL 把状态设为 `'fallback'`，通知所有等待回调 `{ ok: false }`，且不向调用方抛错。
3. IF 需要的分包导出不可用 THEN 运行时 SHALL 渲染兜底界面（如 `renderSubpackageModalFallback` 的“正在整理…”），不得白屏。

## 需求 8：合规

### 验收标准

1. 运行时 SHALL 不提供任何文本输入控件或可编辑弹窗。
2. WHILE `AUDIT_SAFE_MODE` 为真或未配置广告位 THEN 广告模块 SHALL 不展示真实广告，改为每日最多 `DAILY_FREE_ASSIST_MAX`（3）次免费援助。
3. 运行时 SHALL 只把存档写入本地存储，不上传个人信息。

---

## 需求 9：切后台存档可靠性（本轮修复）

**用户故事**：作为玩家，我希望切出微信时进度一定会被保存。

### 验收标准

1. WHEN 触发 `wx.onHide` THEN 运行时 SHALL 依次取消输入、暂停五个营地副业会话、停止音频，并且 SHALL 在最后调用 `SaveContract.persistSave(save)`。
2. IF 前面任一步骤抛出异常 THEN 运行时 SHALL 记录错误并继续执行后续步骤，存档步骤 SHALL 仍然执行。
3. WHEN 触发 `wx.onShow` THEN 运行时 SHALL 恢复副业会话、状态栏与视口；IF 任一步骤抛错 THEN 其余步骤 SHALL 继续执行。

## 需求 10：分包音效缺失兜底（本轮修复）

**用户故事**：作为玩家，即使某个分包音效文件缺失或解码失败，我也希望听到替代音效，而不是静音。

### 验收标准

1. WHEN 分包音效所属分包尚未就绪 THEN 音频管理器 SHALL 播放该音效的 `fallbackSrc`（现有行为）。
2. IF 分包音效在播放时触发 `onError` 且配置了不同的 `fallbackSrc` THEN 音频管理器 SHALL 记录该源已失效，并立即用 `fallbackSrc` 重播一次。
3. WHEN 再次播放已记为失效的音效 THEN 音频管理器 SHALL 直接使用 `fallbackSrc`。
4. IF `fallbackSrc` 本身也失败 THEN 音频管理器 SHALL 不再重试，只把槽位标为空闲。

## 需求 11：包体与打包排除（本轮修复）

### 验收标准

1. 主包 SHALL 保持 `<= 2400 KB`；`pkg_loot`、`pkg_tavern`、`pkg_audio` SHALL 各自 `<= 2048 KB`。
2. 打包配置 SHALL 排除不属于小游戏白名单后缀的仓库文件（如无后缀的 `LICENSE`）以及 `.kiro/` 目录。
3. 本轮修改 SHALL 不对 `tools/compact_main_js.py` 已压缩的模块做整体格式化。

## 需求 12：文档与测试一致性（本轮修复）

### 验收标准

1. `README.md` SHALL 只描述代码中存在的功能与数值（四幕、60 级、50 层通天塔、实际首领名与主包体积）。
2. 测试脚本 SHALL 引用仓库中实际存在的资源文件名（例如去指纹改名后的 `fx_shanhai_fire_nether_4x4.png`）。
3. IF 某测试断言的是已被 V2 设计取代的 V1 行为 THEN 文档 SHALL 把它标为过期测试，而不是为通过测试改动玩法。
