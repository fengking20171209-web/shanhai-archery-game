# 《山海猎魂录》v2.0.0 运维与研发状态基线（STATE）

- **项目仓库**：`shanhai-archery-miniapp`（`H:/Projects/wechat-miniapps/shanhai-archery-miniapp`）
- **首版提审不可变基线标签**：`v1.1.0-audit-ready`（对应 `master` 分支提交 `55cc870`，纯净提审主包 `1.756 MB`）
- **当前活跃开发分支**：`feat/v2.0-diablo-online`（v2.0 暗黑三周目养成 × 四大副业闭环 × 五幕宿命剧本 × 轻联机周种子底座）
- **发布版本**：`v2.0.0`（微信小游戏 `compileType: "game"`，提审纯净模式 `AUDIT_SAFE_MODE: true`，联机热配安全回退模式 `ONLINE_MODE: true`）
- **更新时间**：`2026-11-28T12:53:00-05:00`
- **当前门禁阶段**：V1.2 暗黑2（重制版）十槽物品栏·人物状态五抗石板·乾坤大箱 1:1 复刻封版（六道自动化硬门禁 100% 全绿 + 四图双分辨率视觉核验 PASS + 双轮 `codex exec --sandbox read-only` 复核终审 `VERDICT: ZERO_P0_P1`）。主包实测 **`2397.63 KB`（`2.341 MB <= 2400 KB`，0 KB 主包贴图/音频增量，距 2560 KB 硬顶余量 `162.37 KB`）**，正式回执已更新至 `operations/receipts/v1_deploy_ready.receipt.json`。

---

## 1. 当前终检包体与分包度量（与 `operations/receipts/v1_deploy_ready.receipt.json` 一致）

| 指标 | 实测值 | 红线要求 | 状态 |
| :--- | :--- | :--- | :--- |
| 主包净体积（Main Package） | **2.341 MB**（`2397.63 KB`，70 文件，余量 **`162.37 KB`**） | `<= 2400 KB`（硬顶 `< 2560 KB`） | PASS |
| 分包 `pkg_art_hd` | **2.181 MB**（`2233.77 KB`，36 文件） | 独立按需加载 + PNG8 洗图真透明 | PASS |
| 分包 `pkg_audio` | **0.999 MB**（`1023.47 KB`，10 文件） | 独立按需加载（总并发 `<= 9~10` 路） | PASS |
| 分包 `pkg_tavern` | **0.437 MB**（`447.59 KB`，20 文件） | 含 `TavernSystem.js` + `TavernVoiceSpriteManager.js` 单实例语音通道 | PASS |
| 分包 `pkg_loot` | **0.595 MB**（`609.51 KB`，16 文件） | 含 `DiabloSlateSystem.js` + `atlas_diablo_slots_4x4_png8.png` + `CampModalRenderers.js` + `ShanhaiGuideSystem.js` + `LootLockerCeremony.js` + `HearthstonePortraitSystem.js` | PASS |
| 章节预载 `ChapterPackLoader` | 第 7–11 关 `pkg_ch2_beiming` / 第 12–15 关 `pkg_ch3_kunlun` | 提前 1 关静默预载 + Canvas 程序化剪影零白屏兜底 | PASS |
| 全包总计（主包 + 四分包） | **6.555 MB** | `<= 30.0 MB` | PASS |
| 运行时唯一数据源 `data/DataBundle.js` | 纳管 7 张 JSON 源表深度强一致 | 原始 `data/*.json` 已排除 | PASS |
| `packOptions.ignore` 排除清单 | 已完整包含 `.agents/**`、`operations/**`、`governance/**`、`tools/**`、`docs/**`、`assets_source/**`、`raw_art/**`、`raw_loot_downloads/**`、`data/*.json`、`*.md` | 严禁打入运维/工具/原图/原始 JSON | PASS |

---

## 2. v2.0 核心系统落盘清单

1. **暗黑 2 式三周目成长与四维自由加点 (`core/CharacterProgression.js` + `core/SaveContract.js` + `core/Ballistics.js`)**
   - 修行 `1–60` 重三段平滑经验曲线 + `60` 重封顶「封圣巅峰印记」（每 `10,000` 历练 `+1%` 寻宝吉运，上限 `+30%`）。
   - 三周目境界门禁与抗性惩罚：凡尘境（1–20 重，0%）→ 凶兽境（21–40 重，-25% 全抗 + 精英单词缀）→ 荒神境（41–60 重，-50% 全抗 + 精英双词缀 +「躯干玄甲」80% 非要害物理减伤）。
   - 四维基础属性自由加点（臂力/身法/根骨/神识），每重 +5 潜能点，古宝穿戴门槛校验（后羿落日弓臂力85、昆仑寒霜弩神识80、百步穿杨壶身法90、青丘九尾佩神识75），【洗髓易筋丹】100% 无损守恒退点 + 未达标已穿戴古宝标红暂封且不吞装备；潜能守恒不变量纳入 FNV-1a + Murmur3Mix 签名与 `shanhai_save_shadow_v1` 影子防篡改。
2. **四大营地休闲副业 × 主线战力咬合 (`core/CampProfessions.js` + `data/professions_v2.json`)**
   - 古渡垂钓（碧波溜鱼条 2.5s 绿区起竿 -> 灵鱼 + 伴生灵珠直入护身符专袋 + 写入 `guofeng_matrix_save_v1`）、灵脉挖矿（40s 九宫裂隙光圈暴击 + 震山石鼠扣 3s -> 20/40/60 重阶梯宝弓 / 破甲陨铁箭簇 / 不周陨铁重铸词条）、御膳烹饪（文武黄金温区颠勺 -> 3 局 +25%~+45% 全抗与临时气血 + 4 道名菜首尝极品永久 +10 气血幂等防刷）、本草炼金（八卦丹炉寒热四转 -> 赤焰/寒霜/惊雷涂矢膏 100% 击穿躯干玄甲 + 太虚紫金丹猎场腰带瞬回 60% 气血内力 + 洗髓易筋丹）。
   - 每日 90 秒休闲靶场「百步穿杨·射柳戏」与「今日山海三签 → 守山日俸匣」3 分钟活跃闭环；全部计时器采用 `Date.now()` 真实时间差驱动并在 `wx.onHide` / `wx.onShow` 安全挂起与恢复。
3. **五幕 15 主线宿命剧本与九杰证言 (`data/quests_5acts.json` + `core/QuestEngine.js`)**
   - 完整围绕「苍梧子之谜」编写五幕 15 主线任务（每节点 3 句冷峻克制古风对白 + 2 个纯点选分支，单句均 `<= 32` 字，零英文零敏感词）及 9 位驻守名士 3 阶段碎片证言。
   - 严格幂等发放暗黑式永久奖励（累计 +15 自由潜能、金雕霜心 +20 永久气血、百草辟邪 +10% 永久全抗、九尾窥天 +15% 永久寻宝与通天塔劫度契约、玄火破妄涂矢箭数 +25%、天柱封圣暗金流光动态称号【山海封圣·守山神羿】）。
4. **通天塔「不周劫数 1–10 劫」、轻联机周种子与微信隐私自审 (`core/TowerController.js` + `core/OnlineSeedSync.js` + `tools/scan_wx_privacy_api.py`)**
   - 通天塔新增劫度契约（朔风乱流 / 幻影迷踪三段 80%/55%/30% 分身 / 玄甲护体）与劫数掉宝加权。
   - `OnlineSeedSync.js` 支持远程热配拉取与 UTC 自然周确定性种子零报错静默回退，开放数据域仅上报 `{ maxLevel, maxTowerFloor, maxJieDu, weeklyBestScore }`。
   - 隐私静态扫描清单落盘至 `operations/manifests/wx_privacy_api_audit.json`（扫描 25 个运行源码文件，共 34 个合规 `wx.*` 接口，`forbiddenPrivacyHits: []`，`undeclaredApiHits: []`，`AdManager.js` 真机无假广告倒计时弹窗校验全绿）。

---

## 3. 五大自动化验证测试全绿记录

1. **存档契约与 L1–L5 防作弊单测 (`node tools/test_anticheat_save_contract.js`)**：**6/6 PASS**（5C-1/5C-2/5C-3/L1–L5/v1.0.2 迁移与矩阵兼容/真机无广告位安全降级）。
2. **v2.0 暗黑养成与剧本副业专项单测 (`node tools/test_v2_diablo_systems.js`)**：**5/5 PASS**（1–60 重潜能穿装洗点防篡改、三周目抗性与躯干玄甲元素破防、四大副业与射柳三签、五幕 15 任务字数合规与永久奖励防重领、v1.1.0 迁移与通天塔劫度/周种子）。
3. **微信隐私接口静态扫描 (`python tools/scan_wx_privacy_api.py`)**：**`auditPassed: true`**（25 文件、34 个合规 `wx.*` 接口、0 违规隐私调用、AdManager 真机安全守卫 3/3 PASS）。
4. **无头浏览器全链路 Playwright 冒烟 (`PYTHONIOENCODING=utf-8 python -B tools/smoke_web_preview.py`)**：**`smokePassed: true`**（`consoleErrors: 0`、`pageErrors: 0`、`failedRequests: 0`、`imagesLoaded: 54/54`，375×667 与 390×844 双画幅潜能加点抽屉、主线对白点选、四大副业交互、射柳戏、今日三签、通天塔劫数面板、双生巴尔与 6 项防作弊全绿）。
5. **微信发版门禁终检 (`PYTHONIOENCODING=utf-8 python -B tools/gate_deploy_ready.py`)**：**`all_passed: true`**（6/6 全绿、`parityTablesVerified: 7`、主包 `2.469 MB < 2.50 MB`，正式回执落盘于 `operations/receipts/v1_deploy_ready.receipt.json`）。

---

## 3B. 本轮 Codex 阻断清零 + 暗黑3玄铁秘窟巨箱与共享底座合入记录（2026-11-27）

1. **第一阶段（清零 Codex 5 项阻断与 Task 1~3 偏差）**：
   - `core/AudioManager.js`：废除先写后判全局时间戳，改用按音效 ID 隔离的 `_lastPlayedAtById = new Map()`（先读后判、仅放行实际播音后写入并触发 L1 BGM 瞬态闪避），实装 7 路池同类 `sfxId` 优先抢占复用与满池低优先级槽位抢占，新增 `tavern_dice_hit.wav` / `tavern_cup_slam.wav` 分包音频。
   - `pkg_tavern/TavernSystem.js`：补齐 Layer 1 底部至中部暗黑线性渐变遮挡层与胡桃木案台面，对三位酒客立绘底沿实装离屏 `destination-in` 羽化与下沉校准骰盘；锁定摇盅标准时长 `0.60s`（`>= 0.55s`），对齐 `0.00s/0.18s/0.36s` 撞壁与 `0.55s` 落案重扣声画时序及 `0.48s~0.60s` 二阶阻尼弹跳挤压回弹。
   - `core/MeleeAttackVfxSystem.js` & `core/HuntController.js`：世界主循环严格拆分 `rawDt` 与 `worldDt = (hitStopMs > 0) ? 0 : rawDt * timeScale`，怪物/首领与 `stage2_frost_boss` 寒冰预警状态机统一收口在 `HuntController.advance/update` 同步步进，刀光/箭轨/碎屏爪痕/石化碎石吃 `rawDt` 保持 60 帧丝滑；废除曲线描边，重构为 3 道双端收锋多顶点柳叶多边形（血煞 `#c92a2a` + 熔金 `#ffd89b`）+ 每道两侧折线玻璃冰裂侧刺 + 四周暗红径向雾边。
2. **第二阶段（共享底座 + 暗黑3玄铁秘窟巨箱与乾坤储物格）**：
   - 共享底座 `QuestNarrativeDirector.js` + `PetrifyShatterSystem.js`（gzip 压缩合计 `6.67 KB < 18 KB`）落盘 `H:/Projects/wechat-game/shared/matrix-core/` 并经 `sync_matrix_core.py` 同步至本仓 `core/`，支持胶囊避让呼吸眨眼打字机传音条（2.4s 自动收起）与首领/精英三段式玄石石化爆裂（`0~180ms` `#595f69` 锁帧、`180~400ms` 12 道熔金裂纹 + `±3px` 微颤、`400~820ms` 12 片凸多边形 `ctx.clip()` 碎石单次反弹后 100% 归还 `ObjectPool`）。
   - `core/LootLockerCeremony.js` + `tools/build_loot_chest_asset.py` + `pkg_loot/images/chest_diablo_relic.webp`（`16.25 KB <= 42 KB`）：下层 `63%~96%` 完整无遮挡暗黑3玄铁秘窟巨箱（纯 Canvas 3D 黑曜陨铁+古青铜兽首重锁+垂直橙金/太古红圣光柱兜底），中上层 `14%~62%` `easeOutBack(c1=1.62)` 弹簧跃出「上古秘匣·乾坤储物格」（支持 `3×2` / 首领大爆 `4×2`、`65ms` 逐格弹入、严格四分区与顶部右侧「甲等大捷」固定槽位），双钮支持一键直收与对接 `AdManager.showRewardedVideo`（含 `noAdFallbackMode` 先锋双倍兜底）整柜双倍全收，结算迸发对应品质流光球吸入左上角随身行囊，全程联动 `GameClubManager.hideForBattleOrModal()`。
3. **本轮六项实测门禁全绿摘要（全部 Exit Code = 0）**：
   - `node tools/test_v1_1_polish_and_tavern.js`：5/5 PASS（含独立冷却/槽位抢占与 0.60s 摇盅时序）
   - `node tools/test_v2_diablo_systems.js`：10/10 PASS（`telegraph` 与 `advance` 严格同步，原断言零削弱）
   - `node tools/test_melee_combat_vfx.js` & `node tools/test_shanhai_fusion_upgrade.js`：4/4 & 15/15 PASS（世界顿帧解耦、柳叶多边形碎屏、传音导演、石化爆裂、暗黑玄铁宝箱储物柜、真实结算账目/兽谱残卷按目标双倍入账与 `game.js` 过期广告回调隔离全绿）
   - `python tools/scan_wx_privacy_api.py`：`auditPassed: true`（36 文件、34 合规 API、0 违规）
   - `python tools/gate_deploy_ready.py`：`all_passed: true`（主包 `2.469 MB < 2.50 MB`，100% 纯简体中文）
   - `python tools/smoke_web_preview.py --phase mvp`：PASS（`consoleErrors=0`、`pageErrors=0`、`failedRequests=0`、`englishViolations=0`，实机截图 `tools/web_preview/_smoke_shots/mvp_03_diablo_chest_locker.png` 已落盘）
4. **Codex 复核发现的秘匣奖励账目与广告竞态阻断全量清零（2026-11-27）**：
   - `core/HuntController.js`：普通出猎与通天塔结算的 `materialLines` / `gearLines` 全部补齐真实 `itemId` / `kind` / `entryType` / `goldAmount` / `essenceAmount` / `ironGain`；战斗要害拓得的山海兽谱残卷按 `targetId` 逐目标计入 `scrollsDroppedByTarget`，并在普通与通天塔结算时逐目标产出带 `targetId` 的 `entryType: 'scroll'` 条目。
   - `core/LootLockerCeremony.js` & `game.js`：彻底移除未入账的虚构 `relic_gold` / `relic_amber` / `relic_jade`；保留未截断的 `session.allItems` 并在结算与双倍发放时全量入账（含超过 `3×2`/`4×2` 可见格的超格奖励，标题栏以纯中文提示另含件数）；支持带 `targetId` 的山海兽谱残卷独立归格与双倍补发写入 `save.bestiary.scrolls[targetId]`；修复 `directGrantFull=false` 真实结算双倍时 `gear`/`charm` 被 `m > 1` 排除的缺陷，按 `doubled` 精准补发淬火锻造精华；在 `adBusy` 期间封锁背景点击、禁用单倍按钮并在 `claimLockerRewards` 逻辑层拦截；当底层 `claimLockerRewards` 失败或会话被外部取消时，广告回调绝不误报 `ok: true` 且严格幂等防重入；`game.js` 所有弹窗/出猎/重置/销毁路径均取消未领秘匣会话，且 `onSettled` 入口严格校验会话身份与活跃状态，过期失败/取消/成功回调绝不触发 `showToast` 或污染无关界面。

---

## 3C. 本轮 Codex 只读深度审计与 P0/P1 全量闭环记录（2026-11-27）

1. **P0-1 主包爆仓瘦身（`2554.03 KB` -> `2431.58 KB`，安全余量由 `5.97 KB` 扩至 `128.42 KB >= 120 KB`）**：
   - `tools/sync_data_bundle.py` 紧凑序列化 `data/DataBundle.js`（`190.52 KB -> 130.76 KB`，实省 `59.77 KB`）；
   - `LootLockerCeremony.js`（`45.46 KB`）与 `HearthstonePortraitSystem.js`（`21.97 KB`）下沉至 `pkg_loot/` 分包通过 `pkg_loot/game.js` 注册异步导出，`pkg_tavern/TavernSystem.js` 内联 0-GC 呼吸计算消除跨分包依赖，`game.js` 改用轻量异步代理 `createAsyncPortraitProxy()` 与代次隔离状态机 `openLootLockerOverlay`（保留挂起参数/加载态/错误重试/不丢奖退回），`core/AssetLoader.js` 合并并发 waiter、校验代码分包必需导出并在加载异常/缺导出时明确回报失败不误报成功；
   - `assets/ui/btn_game_club.png`（`13.55 KB -> 3.77 KB`）与 `assets_main/art/bg_act1_far.webp`（`106.45 KB -> 99.78 KB`，PSNR `40.13 dB`）压缩，主包净省 `122.45 KB`。
2. **P0-2 存档双槽 `.bak` 原子保护与首通状态契约闭环（`core/PlatformAdapter.js`、`core/ReleaseConfig.js`、`core/SaveContract.js`、`core/HuntController.js`）**：
   - 新增 `PlatformAdapter.getStorageResult(key)` 明确区分 `valid / missing / corrupt / io_error`，并在 `SaveContract` 引入语义载荷校验 `isValidSavePayload`（拒收 `[]` / `{}` 等非法或语义空载荷）；
   - 接入 `LOCAL_SAVE_BAK_KEY`（`shanhai_archery_save_v1_bak`）与 `_saveMeta.rev` 双槽提交：先写主档并读回校验（`status === 'valid' && isValidSavePayload && rev && gold` 一致），读回失败立刻中止并返回 `false` 保留原 `.bak` 与影档，`.bak` 写入失败显式返回 `false`；双槽均坏置 `_corruptRecoveryBlocked: true`、启动弹出只读保护提示并在 `persistSave` 入口硬阻断写入防止覆写原档与影档；
   - `statsRecord.clearedStageKeys` 正式纳入默认结构、旧档保守迁移链（`act1Stage3FirstCleared -> forest_mist_s3`、`floor10FirstCleared -> tower_f10`、`defeatedBossIds` 精准回填）及影子 `firstClearShadow` 防清零保卫；`HuntController.js` 将 `act1Stage3FirstCleared` 与 `clearedStageKeys` 合并至结算原子落盘。
3. **P1-1 音频硬上限 `<= 10` 闸门、优先级防逆向抢占与感知平方音量映射（`core/AudioManager.js`、`tools/web_preview/preview_app.js`）**：
   - 全仓静态核实 `wx.createInnerAudioContext` 唯一调用点为 `core/AudioManager.js`；全部 3 处分配点（BGM A/B、Stinger、SFX 池）均经 `_canAllocateManagedInstance()` 强制校验（`2 + 1 + 6 <= 9 <= 10`）；修复 `_acquireSfxSlot` 无论满池淘汰还是同 `sfxId` 正在播放均强制校验 `slot.priority <= incomingPrio` 严禁低优打断高优；在用户滑杆边界接入 `toPerceptualGain(v) = clamp01(v)^2`；保留 `obeyMuteSwitch: false` 并加固 `onAudioInterruptionEnd`；统一注释口径 `<= 6` 并输出逐总线 `channelBreakdown`。
4. **P1-2 667px 矮屏防挤压与 `> 8` 件战利品分页（`pkg_loot/LootLockerCeremony.js`）**：
   - 修复 `panelH` / `gridAvailH` / 矮屏入场弹簧幅值约束，经 `375×667`（`safeTop=20` 与 `safeTop=47`）+ 12 件掉落实测 `gridBottom < btnY`（间隙 `>= 6px`）、`btnBottom <= 667`、`chestShowcaseRatio >= 38%`；新增分页状态、标题栏翻页胶囊（`第1/2页`）及多页面板防误触热区护栏 `loot_locker_panel_guard`，底部坚持唯一一枚【尽数收入行囊】按钮一键全领全部页面奖励。
5. **P1-3 60fps 稳态低 GC、iOS WebP 兜底与真 3D 破框复核通过（`pkg_loot/HearthstonePortraitSystem.js`、`pkg_tavern/TavernSystem.js`）**：
   - 接入 `WeakMap` 有界（单 ctx 上限 48 条）静态渐变缓存、预分配呼吸/矩形/Cut-in 运动对象与静态粒子色+`globalAlpha`（稳态第 2 帧 0 新建渐变）；新增 WebP 失败程序化商周人物轮廓兜底（含闭唇与微表情）及分包就绪自动重置重试；重构高对比拱形徽章与头肩前景破框层（秦烈冠顶高于拱顶 `49px`、双肩甲压过左右金框、清除残留 Toast），2× 裁切视觉复核 3/3 全通过。
6. **最终自动化门禁实测全绿（Exit Code = 0）**：
   - `node tools/test_v1_1_polish_and_tavern.js`：**5/5 PASS**
   - `node tools/test_v2_diablo_systems.js`：**10/10 PASS**
   - `node tools/test_melee_combat_vfx.js`：**4/4 PASS**
   - `node tools/test_shanhai_fusion_upgrade.js`：**20/20 PASS**
   - `node tools/test_anticheat_save_contract.js`：**9/9 PASS**（含 9A `.bak` 恢复 / 9B 双损只读阻断 `persistSave` / 9C 旧档首通迁移 / 9D `[]` 与 `{}` 语义损毁、读回校验失败与 `.bak` 写失败传播）
   - `python tools/scan_wx_privacy_api.py`：**`auditPassed: true`**（37 文件、34 API、0 违规）
   - `python tools/gate_deploy_ready.py`：**`all_passed: true`**（主包 `2431.58 KB / 2.375 MB`，余量 `128.42 KB`）
   - `python tools/smoke_web_preview.py --phase mvp`：**`smokePassed: true`**（`consoleErrors=0`、`pageErrors=0`、`failedRequests=0`、`englishViolations=0`）

---

## 3D. V1.2 实包精品收官与 P0–P3 提审封版记录（2026-11-28）

1. **P0 主包安全瘦身（`2512.26 KB` -> `2379.48 KB <= 2400 KB`，净省 `132.78 KB`，余量 `180.52 KB`）**：
   - 将 `game.js` 中 19 个非首屏营地弹窗与战败复盘绘制器整体剥离至 `pkg_loot/CampModalRenderers.js`（零主包贴图/音频增量），新增 `pkg_loot/ShanhaiGuideSystem.js`（司南灵使·苏九黎三态与 24 条纯中文百晓知识库）、`pkg_tavern/TavernVoiceSpriteManager.js`（单实例语音雪碧图复用 `AudioManager` 池配额）及 `ChapterPackLoader` 提前 1 关预载与 Canvas 剪影兜底。
   - 全仓肃清血腥/敏感词与多行转义误报，锁定秦烈紧凑战吼气泡位于左侧技能栈上方（与换箭钮 0 重叠）、`renderToastOverlay` 三态分层避让、宝箱与铁匠铺 `?` 品质掉率公示表及唯一【尽数收入行囊】按钮。
2. **P1 `:18090` 右屏伴侣调试壳升级（零入包污染）**：
   - 仅在 `tools/web_preview/companion_shell.js` 与 `tools/serve_web_preview.py` 挂载 `load` 后延后启动的 `/api/dev/sse_watch` 源码热刷新（自动豁免无头自动化测试）、`window.__shanhaiTeleport(sceneId)` 场景锚点 `sessionStorage` 记忆、`(291,51)-(378,83)` 微信胶囊红框显隐开关及画布逻辑坐标/报错栈 JSON 一键复制。
3. **P2 30 关波浪难度与护肝刷宝闭环校准**：
   - 锁定凡尘 1–15 关 / 凶兽 16–30 关 / 10 层通天塔 / `3×3=9` 武艺心法（全抗硬顶 `<=60%`、零 100% 免疫 + 元素克制正收益）；实装五槽换装最大气血变更按 `Math.round((hp / oldMaxHp) * newMaxHp)` 等比例锁血防刷回血。
   - `tools/wave_pressure_calibrator.py --strict` 全绿锁死 25s 射日神弓序章（25% 锁血 + 赠【射日神弓残片·壹】）、第 2 关寒霜王削峰（常态 2 / 狂暴 3 冰球 + `0.65s` 预警）、进场基础箭壶 `48` 支，以及 14 个卡点关（`P_wave 0.88~0.96`）与 16 个喘息关（`P_wave 0.62~0.72`）严格交替。
4. **P3 高 ARPU 对症救场、我的小程序召回与 Codex 审计清零**：
   - 绝境弹窗升级为三选一对症处方（【金钟护体】满血+3秒无敌震晕 / 【五连追魂】半血+五连金箭 / 【破甲满壶】48支羽箭+20破甲箭）+ 右上角【问灵使破招】一键跳苏九黎对应首领词条 + 新号唯一 1 张免费救急券（永不自动恢复，`voucherShadow` 防篡改）。
   - 实装广告双态风控（前 60s 与前 15 关零开屏零插屏；未填真实 `adUnitId` 显示「限时免费救援」；填写真实 `adUnitId` 后收紧 `ad.onError` 每日最多 1 次兜底或核销救急券）及首通第 3 关/营地顶栏【添加到我的小程序】指引（赠【射日神弓残片·贰】+ 珍品神兵 + 180 猎金）与每日固定词缀挑战。
   - 原位运行 `codex exec --sandbox read-only` 深度审计（0 P0，捕获 1 项 P1 每日词缀通关态影档漏检），已将 `dailyChallengeDateKey` 与 `dailyChallengeCleared` 纳入 `recallShadow` 防重刷回滚并补充单测断言。
5. **V1.2 六道提审硬门禁全绿结果**：
   - ① 全套 6 组 Node 单测（`20/20`、`10/10`、`5/5`、`4/4`、`9/9`、`5/5`）全部 PASS；
   - ② `scan_wx_privacy_api.py`：`auditPassed: true`（41 文件、34 合规 API、0 违规未声明接口）；
   - ③ `gate_deploy_ready.py`：`all_passed: true`（主包 `2379.48 KB <= 2400 KB`，余量 `180.52 KB`）；
   - ④ `canvas_asset_gate.py` & `wave_pressure_calibrator.py --strict`：`allPassed: true`（39/39 贴图核验通过）；
   - ⑤ `smoke_web_preview.py --phase mvp`：`smokePassed: true`（`consoleErrors=0`、`pageErrors=0`、`englishViolations=0`、30 次连点活跃音频 `7/10` 且 BGM 零中断、`375x667` 矮屏单屏零重叠）；
   - ⑥ 封版详报已归档至 `operations/reports/v1_2_audit_freeze_closeout_20261128.md`。

---

## 3E. 暗黑破坏神2（重制版）十槽物品栏·人物状态五抗·乾坤大箱 1:1 复刻记录（2026-11-28）

1. **分包零增重十槽石板与 PNG8 图集（`pkg_loot/DiabloSlateSystem.js` + `pkg_loot/images/atlas_diablo_slots_4x4_png8.png`）**：
   - 严格复刻深灰斑驳浮雕石板（`#1C1D22` 底板 + `#3E4149` 斜切石棱 + 右上角暗红鎏金 `[✕]` + 右侧青铜浮雕圆章侧拉签），自适应基准单元 `u`（`375×667 -> u=31px`、`390×844 -> u=33px`，`panelY >= 94px` 避让微信胶囊，矮屏 `panelBottom=516px <= 667px` 单屏无外滚动条）。
   - **物品栏 (`bag`)**：上半截 `10列×6行` 精确十槽凹陷（正手 `0..2×0..4`、腿部 `0..2×4..6`、头部 `4..6×0..2`、项链 `6..7×1..2`、胸部 `4..6×2..5`、左戒 `3..4×5..6`、腰带 `4..6×5..6`、右戒 `6..7×5..6`、副手 `8..10×0..4`、脚部 `8..10×4..6`），未穿戴绘器型暗影，暗金古宝带 0-GC 呼吸内发光与 45° 扫光；`8px` 石棱分隔下半截 `10列×4行` 40 格行囊（右 2 列 8 格护身符生效区，溢出标“未生效”）；底栏居中猎金/精铁石框，两侧嵌 `【最佳披挂】` 与 `【熔炉】`（含锁装保护）；悬浮详情卡支持双戒满槽并列 `【换左戒】`/`【换右戒】` 与未达标朱砂红提示+`【去加点】`。
   - **人物状态 (`potential`)**：顶部身份与可点击 `煞压` 拆解条；中左四行红十字 `[+]`（`臂力/身法/根骨/灵识`、`+1/×5` 步进、`【洗髓】`、暗红 `剩余属性点` 及老档 `(level-1)*5` 自动回填）+ 中右攻防凹槽；底部五抗石槽（`烈焰/寒霜/雷殛/毒瘴/煞气`，`75%` 亮金 `#FFD84D`、正值米白 `#ECE3D0`、`<0%` 血红 `#FF4D4F`，透明输出 `披挂总抗 − 当前煞压 = 生效净抗`）。
   - **乾坤大箱 (`qiankunStash`)**：四分仓石刻签（`壹·神兵 / 贰·奇珍 / 叁·灵符 / 肆·残卷`）+ `10×6` 储物格（超出 60 件自动开启仓页翻阅，总容量 `240` 格）+ `10×2` 快捷入箱带（支持翻页与战斗只读锁）。
2. **十槽存档无损迁移与 Codex 只读审计清零（`core/SaveContract.js` + `core/CharacterProgression.js`）**：
   - `SaveContract.migrateEquipped5To10` 原地无损迁移旧五槽（`weapon/chest/head/ring` -> `mainHand/armor/helm/amulet|ringLeft`），清洗 `百炼·百炼` 重复前缀，实装左右双戒唯一 `uid` 防双穿、扩容包 `getEffectiveBagCap` 与满包+满 240 格大箱 1 换 2 防截断丢装、不兼容副手前置双槽排除、穿脱与加点 `Math.round((hp / oldMaxHp) * newMaxHp)` 等比例锁血，以及 `sourceId` 去重 10 轮精确不动点收敛的链式装备属性校验。
   - 详报与双轮复核归档至 `operations/reports/v1_2_diablo2_10slot_slate_20261128.md` 与 `operations/reports/v1_2_diablo2_retrospective_and_codex_recheck_20261128.md`。

---

## 4. 待人工提审门禁项

1. **微信小游戏 AppID 替换（P0）**：上传前将 `project.config.json` 中 `"appid": "touristappid"` 替换为《山海猎魂录》正式小游戏 AppID。
2. **微信开发者工具 + iOS/Android 真机专项核验（提审前必做）**：在真实微信运行环境复验 `wx.loadSubpackage`（`pkg_loot`/`pkg_tavern` 入口执行与导出注册）、iOS `wx.createImage()` 加载 `.webp` 及中断恢复音频行为、以及 667px 真机安全区实机观感。
3. **GBrain 远端同步状态**：见本轮终端实测回执（若本机已注入 `GBRAIN_WRITER_PI_AGENT` 则已自动同步 `projects/shanhai-archery/state`）。
