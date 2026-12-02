# 需求文件：《鉴宝找茬》v1.1 规格与后续收尾

## 简介

本文件描述《鉴宝找茬》微信竖屏小游戏 v1.1.0 已实现的核心行为，以及 v1.1 之后的收尾与复核需求。第 1–13 条依据 GDD v1.1（含 §8 双模式更新）与现有程序码整理，用来约束后续工作不得改变这些行为；第 14–15 条是收尾与排期需求。

规则数值（60 秒、200 分/处、连击 50、时间奖 20/秒、火眼金睛 200、扣 5 秒、星级 1500/2000、热区冷却 450ms 等）只在 GDD §3 与 §8 指定的位置出现，本文件引用时一律注明出处，复核方不得单方面加码或改写。

需求采用 EARS 格式（WHEN / IF / WHILE / THEN / SHALL）。

两项状态标注：

- **待先生确认的裁定**：GDD §8.2 的「主线最高 2 星」。本文件只记录其内容与影响，不定案，也不作为 FAIL 依据。
- **未提供**：`second-app-design-v2.md`（v2.0 排期来源）未提供，相关内容只记录简报中的里程碑日期。

复核结论另见同目录的 `review-v1.1.md`（若已产出）。

## 术语

- **运行时**：`game.js` 中 `bootstrapMiniGame()` 建立的游戏实例（canvas、controller、renderer、vfx）。
- **SpotController**：`core/SpotController.js`，驱动状态机、倒计时、命中、计分、星级与开箱结算。
- **规则表 porcelain_levels**：`data/porcelain_levels.js`，6 关元数据、12 图键、30 处热区与知识卡、战利品池。
- **存档契约 SpotSaveAdapter**：`core/SpotSaveAdapter.js`，独立本地键 `jianbao_spot_v1`，含签名校验与损坏兜底。
- **挑战存档 ChallengeArchive**：`core/ChallengeArchive.js`，独立键 `jianbao_spot_v1_challenge`（含 `_bak` 轮换）。
- **SpotHash**：`core/SpotHash.js`，由旧 `SaveContract.js` 抽出的 4 个杂凑函数＋1 个 RNG（`createMulberry32`）＋常量（见复核 P7）。
- **热区**：每处差异以归一化 `(cx, cy, r)` 表示的命中区域，左右图镜像共用。
- **主线掌眼（story）**：不限时模式，GDD §8.1。
- **限时挑战（challenge）**：沿用 §3.2 至 §3.4 全部规则的模式，GDD §8.1。
- **分包加载器**：`core/AssetLoader.js`，加载 `subpackages/pkg_porcelain` 等分包。
- **主包**：未被 `packOptions.ignore` 排除、且不在 `game.json` 分包根目录下的档案。

---

## 需求 1：启动与帧循环

**用户故事**：作为玩家，我希望打开小游戏就看到选关页，并且画面流畅。

### 验收标准

1. WHEN 小游戏启动 THEN 运行时 SHALL 依序建立根画布、调用 `SpotSaveAdapter.loadSpotSave()`、初始化 `AudioManager`、预热主包资源并加载合集 `col_porc_01`。
2. WHEN 存档中 `settings.muted` 与 `settings.bgmMuted` 皆非真 THEN 运行时 SHALL 播放营地 BGM `camp`。
3. WHEN 每帧回调触发 THEN 运行时 SHALL 将帧间隔限制在 0.001–0.1 秒再更新控制器、音频混音与渲染。
4. WHEN `wx.onHide` 触发 THEN 运行时 SHALL 调用 `SpotSaveAdapter.persistSpotSave()` 落盘。
5. WHEN `wx.onShow` 触发 THEN 运行时 SHALL 重取系统尺寸、重设 Canvas，并在未静音时恢复 BGM。
6. WHEN 触摸事件间隔小于 14ms THEN 运行时 SHALL 丢弃该事件以防抖。

## 需求 2：状态机

**用户故事**：作为玩家，我希望每局流程清晰：选关、准备、掌眼、读知识卡、结算、开箱。

### 验收标准

1. 控制器 SHALL 使用 GDD §3 的状态序列：`LEVEL_SELECT` → `ROUND_READY`（0.8 秒）→ `PLAYING` → `CARD_MODAL` → `ROUND_CLEAR` 或 `ROUND_TIMEOUT` → `CHEST_REWARD` → 下一关、重鉴或返回选关。
2. WHEN 命中一处差异 THEN 控制器 SHALL 进入 `CARD_MODAL` 并冻结倒计时。
3. WHEN 知识卡弹出后尚未满 400ms THEN `dismissCardModal()` SHALL 回传 `locked_400ms` 且不关闭弹窗。
4. WHEN 5 处差异全部找出 THEN 控制器 SHALL 进入 `ROUND_CLEAR` 并生成结算资料。
5. IF 当前状态不是 `PLAYING` THEN `handleBoardTap()` SHALL 忽略点击。

## 需求 3：镜像命中与冷却

**用户故事**：作为玩家，我希望点左图或右图的差异处都能算命中，误点有明确反馈。

### 验收标准

1. WHEN 玩家点击左图或右图 THEN `handleBoardTap(side, u, v, nowMs)` SHALL 用同一组归一化热区判断命中。
2. WHEN 点击落在已找到的热区 THEN 控制器 SHALL 不扣时，只给轻震提示「此破绽已鉴明」（GDD §3）。
3. WHEN 点击未命中任何热区 THEN 控制器 SHALL 归零连击、显示红叉飘字并触发重震动（GDD §3）。
4. WHEN 两次误点间隔小于 450ms THEN 控制器 SHALL 回传 `debounced` 且不重复处罚（GDD §3）。
5. WHILE 每局未使用免费「掌眼提示」 THEN `usePalmEyeHint()` SHALL 以金光脉冲框出一处未发现差异且不计分（GDD §3）。

## 需求 4：计分、连击与星级

**用户故事**：作为玩家，我希望连续找准、快速通关能得到更高评价。

### 验收标准

1. 总分 SHALL 依 GDD §3 公式计算：每处基础分 + 连击加成，通关时再加时间奖励，且 `wrongTaps === 0` 时加火眼金睛奖励。具体数值只取自 GDD §3，不在程序其他位置另设。
2. WHEN 通关结算 THEN 控制器 SHALL 依 GDD §3 星级阈值给出 1、2、3 星，并以历史最高值写入本地存档。
3. WHEN 结算 THEN 通关页 SHALL 显示三颗瓷星与四行计分明细（基础、连击、时间奖、火眼金睛）。
4. IF 局未通关（`ROUND_TIMEOUT`） THEN 控制器 SHALL 不结算星级与时间奖励。

## 需求 5：关卡解锁

**用户故事**：作为玩家，我希望由易到难逐窑解锁。

### 验收标准

1. 控制器 SHALL 默认解锁第 1 关。
2. WHEN 通关第 N 关且至少 1 星 THEN 控制器 SHALL 解锁第 N+1 关。
3. `isLevelUnlocked(levelId)` SHALL 依存档进度回传，不依赖 UI 状态。

## 需求 6：开箱奖励与品质色

**用户故事**：作为玩家，我希望通关后有山海式开箱掉宝，星级越高奖励越丰。

### 验收标准

1. WHEN 进入 `CHEST_REWARD` THEN 控制器 SHALL 依 GDD §3 的星级对应件数与保底品质生成战利品，铜钱数额同取自 GDD §3。
2. WHEN 某关首次达成 3 星 THEN 控制器 SHALL 触发「暗金通天光束」并掉落该窑镇馆重器。
3. 战利品 SHALL 使用 5 档品质色：凡品 `#E6E2D8`、魔法蓝 `#59B2FF`、亮金黄 `#FFD84D`、翠绿套装 `#38E065`、暗金传奇 `#D49B38`。
4. 战利品栏位 SHALL 与山海护符、藏品栏位同源相容，并由 `SpotSaveAdapter.addLootItemsToVault()` 写入存档。

## 需求 7：双模式系统（GDD §8.1）

**用户故事**：作为新手，我希望能不限时慢慢看；作为老手，我希望有 60 秒挑战。

### 验收标准

1. 选关页 SHALL 提供双 pill 切换「主线掌眼」与「限时挑战」，全局默认主线掌眼。
2. WHEN 玩家切换模式 THEN `setPlayMode()` SHALL 即时写入 `settings.playMode` 并持久化。
3. IF 旧存档无 `settings.playMode` THEN 控制器 SHALL 回落为 `story`。
4. WHILE 模式为 `story` THEN 控制器 SHALL 不倒计时、不显示 10 秒警告、误点不扣秒只断连击、结算不计时间奖励。
5. WHILE 模式为 `challenge` THEN 控制器 SHALL 沿用 GDD §3 的倒计时、误点扣秒、最后 10 秒警告、时间奖励与星级规则。
6. 分享文案 SHALL 依模式区分：`story` 为「你能找出 5 处破绽吗？」，`challenge` 保留「60 秒能找出 5 处破绽吗？」。

## 需求 8：主线最高 2 星（GDD §8.2，待先生确认的裁定）

**用户故事**：作为先生，我希望模式与星级的关系由我最终拍板。

### 验收标准

1. 本需求 SHALL 标注为「待先生确认的裁定」，WHEN 先生未确认 THEN 任何文件 SHALL 不将其定案。
2. 现行实作 SHALL 保持：两模式共用同一组星级阈值；主线无时间奖励，计分上限 1700，因此主线不可达 3 星；3 星与首通三星传奇只在 `challenge` 可得。
3. IF 先生推翻该裁定 THEN 变更范围 SHALL 仅限星级阈值或主线计分，不影响其他需求。
4. 复核与测试 SHALL 不以本裁定判 FAIL，只记录为待确认项。

## 需求 9：挑战存档与异步榜单骨架（GDD §8.3）

**用户故事**：作为玩家，我希望挑战成绩被保存并能看到自己的周榜。

### 验收标准

1. `ChallengeArchive` SHALL 使用独立键 `jianbao_spot_v1_challenge` 与备份键 `jianbao_spot_v1_challenge_bak`。
2. WHEN `recordChallengeResult()` 被调用 THEN 存档 SHALL 更新该关挑战最佳（分、星、余时）、最近 20 场战绩与周榜。
3. 周榜键 SHALL 以北京时间周一日期生成（`beijingWeekKey`）。
4. WHEN 载入主槽签名失败 THEN `loadChallengeArchive()` SHALL 回退备份槽，两者皆失败时 SHALL 重置为预设值。
5. 选关页 SHALL 提供榜单入口与周榜、好友榜弹窗；好友榜 SHALL 为本地桩，空态文案为「传成绩功能待服务端上线」，不编造假好友。
6. 实时联网对战 SHALL 不实作，并标为陷阱。

## 需求 10：存档与哈希隔离（GDD §8.4）

**用户故事**：作为玩家，我希望升级后旧进度完好。

### 验收标准

1. `SpotSaveAdapter` SHALL 使用 `jianbao_spot_v1`（含 `_bak`），签名由 `SpotHash.fnv1aMurmur3Sig` 计算。
2. 挑战存档 SHALL 不并入 v1 存档签名，旧存档验签不受影响。
3. `SpotHash.js` SHALL 只导出 `fnv1aUint32`、`murmur3Mix32`、`fnv1aHash32`、`fnv1aMurmur3Sig`、`createMulberry32`，并与已删除的 `SaveContract.js` 位级一致。
4. 包内 SHALL 不再存在 `core/SaveContract.js`，且 README 与其他文件 SHALL 不再引用它。
5. `migrateV1ToV2Shards()` SHALL 只为 v2.0 预留分片键 `jianbao_spot_v2_*`，v1.1 不依赖它。

## 需求 11：UI 与安全区

**用户故事**：作为玩家，我希望在各种手机上操作都不被刘海或胶囊遮挡。

### 验收标准

1. 画面 SHALL 以 375×812 逻辑尺寸为基准，并通过 `PlatformAdapter.getSystemMetrics()` 避开 `safeTop`、`capsuleRightReserve`、`safeBottom`。
2. 双图 SHALL 并排，每图约 180px 宽（原图 768×1152，2:3）。
3. 放大镜 SHALL 以 1.8 倍同步放大双图。
4. 知识卡弹窗 SHALL 为 86% 宽宣纸九宫格，含类型印章、对比简述、40–65 字正文与「收鉴继续」按钮。
5. 通关页 SHALL 含可点击「镇窑秘匣」与「重鉴本窑」「下一名窑」双按钮。
6. WHEN 小屏上显示底款铭文 THEN 铭文 SHALL 可辨（真机复核项，见 tasks.md）。

## 需求 12：音频

**用户故事**：作为玩家，我希望音效有层次但不吵。

### 验收标准

1. 音频 SHALL 复用 `AudioManager`，并使用 GDD §5 指定的音效：`porcelain_chime`（连击升调）、`hit_crit`、`hit_meat`、`boss_roar`、`sky_beam`、`bow_draw`、`quiver_pickup`。
2. WHEN 开箱 THEN `AudioManager` SHALL 对 BGM 做 Ducking（GDD §5）。
3. WHEN `wx.onAudioInterruptionEnd` 或 `wx.onShow` 触发且未静音 THEN 运行时 SHALL 恢复 BGM。
4. 主包音效预算 SHALL 不超过 `localSfxBudgetBytes` 256 KB（GDD §5）。

## 需求 13：美术管线红线

**用户故事**：作为制作人，我希望图片管线可被机器验证且不踩 AI 红线。

### 验收标准

1. 右图 SHALL 由左图经局部像素蒙版编辑生成，严禁 AI 一次性双图并排。
2. 像素差分连通块 SHALL 严格等于 5；`tools/verify_spot_pairs.py` SHALL 对每关输出 5 个热区并在不等于 5 时失败。
3. 12 张图合计 SHALL 不超过 1.0 MB，单张不超过 85 KB，输出为 768×1152 `.webp`，置于 `subpackages/pkg_porcelain/`。
4. 单处差异外接圆直径 SHALL 占图宽 6%–14%，任两处中心距不小于 14% 图宽。
5. 底款字形（大明宣德年制、奉华、三、官）SHALL 清晰，无 AI 乱码。
6. `tools/` 下研发脚本 SHALL 不打入小游戏包（`packOptions.ignore` 排除 `tools`）。

## 需求 14：分包与体积预算、合规

**用户故事**：作为发布者，我希望包体合规并顺利过审。

### 验收标准

1. 主包 SHALL 小于 500,000 B 红线（v1.1 收据为 357,653 B）。
2. `game.json` SHALL 声明分包 `pkg_porcelain`、`pkg_art_hd`、`pkg_audio`、`pkg_tavern`、`pkg_loot`，其中 12 张图位于 `pkg_porcelain`。
3. 运行时 SHALL 使用竖屏（`deviceOrientation: portrait`），不申请任何用户权限，存档纯本地。
4. `ReleaseConfig.AUDIT_SAFE_MODE` SHALL 为 true，`ENABLE_CLOUD_CDN` SHALL 为 false。
5. 概率披露 SHALL 100% 覆盖，激励视频 SHALL 有防刷取，并通过中文 UI 与 CADPA 检查。
6. WHEN 发布 THEN `tools/verify_wechat_launch_gate.py` SHALL 全项通过。

## 需求 15：v1.1 后续收尾与 v2.0 排期

**用户故事**：作为制作人，我希望收尾项与扩容节奏有清单可追踪。

### 验收标准

1. 真机三项 SHALL 跟进：铭文小屏复核、切后台返回 BGM 恢复、右图 Mask 精修。
2. `tools/test_v11_modes.js` 与 `tools/test_spothash_parity.js` SHALL 补回成品包（收据称已存在，包内缺失）。
3. `README.md` 的 `SaveContract.js` 残留引用 SHALL 被更正为 `SpotHash.js`。
4. v2.0 扩容里程碑 SHALL 记录为：12-20 达 36 关，2027-01-25 达 108 关，2027-03-15 达 216 关；来源 `second-app-design-v2.md` 为未提供，细节待补。
5. v2.0 SHALL 只预留 108、216 关的资料结构（`catalog_index.json`、`CollectionLoader`、v2 分片键），v1.1 不实作。
