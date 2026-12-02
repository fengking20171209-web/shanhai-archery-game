# 设计文件：《鉴宝找茬》v1.1 规格与后续收尾

## 1. 现有架构

```
game.js  (bootstrapMiniGame, 帧循环, 触摸, onHide/onShow, 调试钩子 __gameState/__autoplay)
  ├─ core/PlatformAdapter     画布 / DPR / 胶囊安全区 / 存储 / requestFrame / 合规钩子
  ├─ core/SpotSaveAdapter ─── 存档 jianbao_spot_v1 (+_bak)，签名、损坏兜底、v2 分片迁移预留
  │    └─ core/SpotHash       fnv1a / murmur3 / 签名 / mulberry32 (由 SaveContract 抽出)
  ├─ core/ChallengeArchive    挑战存档 jianbao_spot_v1_challenge (+_bak)，周榜、好友榜桩
  │    └─ core/SpotHash
  ├─ core/SpotController ──── 状态机、倒计时、镜像命中、计分、星级、开箱结算
  │    ├─ data/porcelain_levels.js   6 关 / 30 热区 / 知识卡 / 战利品池
  │    ├─ core/SpotSaveAdapter / core/ChallengeArchive
  │    ├─ core/LootEngine             战利品生成（与山海同源）
  │    └─ core/AdManager              激励视频（续香、双倍鉴定）
  ├─ core/SpotRenderer        HUD、双图、放大镜、金圈/红叉、知识卡、选关页、榜单、开箱页
  ├─ core/AudioManager        BGM / SFX 总线、10 实例池、Ducking
  ├─ core/AssetLoader ─────── 分包加载
  │    ├─ core/CollectionLoader   合集 col_porc_01 动态加载、单关纹理防 OOM 驻留
  │    ├─ subpackages/pkg_porcelain  12 张 768×1152 webp、col_porc_01.json、SpotArchiveModals.js
  │    ├─ subpackages/pkg_art_hd / pkg_audio   仅资源
  │    └─ pkg_loot / pkg_tavern      山海骨架遗留分包
  ├─ core/ShanhaiWeChatVfxKernel   特效内核
  └─ core/ReleaseConfig       版本 1.1.0、存档键、AUDIT_SAFE_MODE
tools/ (研发期，已被 packOptions.ignore 排除)
  verify_spot_pairs.py / build_demo_right_pairs.py / verify_wechat_launch_gate.py
```

### 1.1 视图与状态

`SpotController.state` 取自 `STATES` 常量：`LEVEL_SELECT`、`ROUND_READY`、`PLAYING`、`CARD_MODAL`、`ROUND_CLEAR`、`ROUND_TIMEOUT`、`CHEST_REWARD`。`SpotRenderer.render(dtSec, nowMs)` 每帧依状态绘制对应页面，并叠加 `overlayModal`（设定、概率披露、榜单等）。`SpotController.update()` 在 `ROUND_READY` 用 `READY_UNFURL_SEC`（0.8）展开卷轴，转入 `PLAYING`。

### 1.2 输入

`game.js` 以 `wx.onTouchStart/Move/End/Cancel` 取第一个触点，经 14ms 防抖后交给 `renderer.handleTouchStart/Move/End`。渲染器负责 UI 命中与放大镜长按，棋盘点击转为归一化座标后调用 `controller.handleBoardTap(side, u, v, nowMs)`。左右图共用同一组热区，因此镜像命中。常量 `WRONG_TAP_COOLDOWN_MS`（450）与 `CARD_MODAL_LOCK_MS`（400）定义在 `SpotController.js` 顶部，数值出处为 GDD §3。

### 1.3 存档

两个独立存档键，互不影响签名：

| 键 | 模组 | 内容 |
|---|---|---|
| `jianbao_spot_v1`（+`_bak`） | `SpotSaveAdapter` | 关卡进度、星级、图鉴、战利品库、`settings`（含 `playMode`） |
| `jianbao_spot_v1_challenge`（+`_bak`） | `ChallengeArchive` | 每关挑战最佳、最近 20 场、周榜、好友榜桩 |

两者读取流程相同：主槽验签，失败回退 `_bak`，备份命中时回写主槽，两者皆失败则重置为预设。写入前先把旧主槽值轮换到 `_bak`。签名由 `SpotHash.fnv1aMurmur3Sig` 对标准化 payload（键排序）计算。`SpotSaveAdapter.migrateV1ToV2Shards()` 预留 `jianbao_spot_v2_{meta,progress,loot,cache_lru}` 四分片，v1.1 不启用。

### 1.4 分包

`game.json` 声明 `pkg_porcelain`、`pkg_art_hd`、`pkg_audio`、`pkg_tavern`、`pkg_loot`。12 张图与 `col_porc_01.json` 在 `pkg_porcelain`，由 `CollectionLoader.loadCollection('col_porc_01', canvas)` 在启动时触发加载。

## 2. v1.1 改动设计

### 2.1 双模式（需求 7、8）

**问题**：60 秒限时对新手过紧，影响鉴赏体验；但限时是产品卖点，不能取消。

**方案**：`SpotController` 增加 `playMode`（`story` 或 `challenge`），来源为 `saveState.settings.playMode`，缺失时回落 `story`。`update()` 与 `handleBoardTap()` 中所有倒计时、扣秒、最后 10 秒警告、超时分支都以 `playMode === 'challenge'` 为条件；`_finalizeRoundClear()` 中 `timeBonus` 在 `story` 下为 0。`setPlayMode()` 修改后立即持久化。

**取舍**：也可以复制一套控制器分别处理两模式，但会让计分与命中逻辑分叉，后续改规则要改两处。因此保留单一控制器加模式分支。

**待先生确认的裁定（GDD §8.2）**：星级阈值两模式共用，主线无时间奖励，计分上限 1700，达不到 3 星线，故主线最高 2 星。该结论是主聊裁定，可被推翻，设计不将其写死为独立规则，只是现有阈值与计分的自然结果。若被推翻，只需调整阈值或主线计分，不涉及状态机。

### 2.2 挑战存档 ChallengeArchive（需求 9、10）

**问题**：挑战成绩若写入 `jianbao_spot_v1`，会改变 v1 签名 payload，导致旧存档验签失败。

**方案**：新增 `core/ChallengeArchive.js`，使用独立键与独立签名，结构为 `best`（按关卡键）、`recent`（最多 20 场）、`weekly`（`weekKey` 为北京时间周一，由 `beijingWeekKey()` 产生；现况依本机时区计算，UTC-4 以西时区会算错，见复核 P2）、好友榜桩。公开介面：`loadChallengeArchive`、`persistChallengeArchive`、`recordChallengeResult`、`getWeeklyBoard`、`getFriendBoard`、`addFriendResult`。

**取舍**：隔离意味著两份存档可能不同步（例如只清其中一份），但挑战资料可重建、损失可接受，换来旧存档零风险。

### 2.3 SaveContract 抽出 SpotHash（需求 10）

**问题**：`core/SaveContract.js` 为 159,564 B，鉴宝只用其中 4 个杂凑函数与 1 个 RNG（复核 P7），拖大主包。

**方案**：删除该档，抽出 `fnv1aUint32`、`murmur3Mix32`、`fnv1aHash32`、`fnv1aMurmur3Sig` 与 `createMulberry32` 到 `core/SpotHash.js`（1,426 B）。以位级一致校验保证签名不变（收据称 46 项；测试脚本 `tools/test_spothash_parity.js` 不在成品包内，见 tasks.md）。

**取舍**：抽出后与山海源码不再共用同一档案，上游修复需手动同步；因算法已冻结（签名相容），可接受。

### 2.4 榜单骨架（需求 9）

**问题**：先生要求排行榜，但无服务端。

**方案**：选关页提供榜单入口，周榜读本地 `getWeeklyBoard()`，好友榜读 `getFriendBoard()`，空态显示「传成绩功能待服务端上线」。

**取舍**：不造假好友、不接实时对战，以免误导玩家并避开合规风险。

## 3. 不做的事

- 实时联网对战（标为陷阱，暂缓）。
- 伪造好友资料或假榜单。
- v2.0 的 108 与 216 关只预留资料结构（`catalog_index.json`、`CollectionLoader`、v2 分片键），v1.1 不实作；排期来源 `second-app-design-v2.md` 为未提供。
- 不修改关卡图片与关卡数据（与 v1.0 逐字节一致）。
- 不将 `tools/` 打入小游戏包。
- 不在规格或复核中将「主线最高 2 星」定案。

## 4. 验证策略

| 项目 | 验证方式 | 对应需求 |
|---|---|---|
| 语法 | 对 `game.js`、`app.js`、`core/*.js`、`data/*.js`、`pkg_*/*.js`、`subpackages/*/*.js` 执行 `node --check` | 1 |
| 双模式逻辑 | `tools/test_v11_modes.js`（收据称 56 项；需补回包内） | 7、8 |
| 哈希位级一致 | `tools/test_spothash_parity.js`（收据称 46 项；需补回包内） | 10 |
| 差分连通块 | `python3 tools/verify_spot_pairs.py subpackages/pkg_porcelain`（依赖 PIL、numpy、cv2） | 13 |
| 上线门禁 | `python3 tools/verify_wechat_launch_gate.py`（先读用法） | 14 |
| 存档隔离 | 以 mock `wx` 载入 `ChallengeArchive` 与 `SpotSaveAdapter`，写入挑战成绩后确认 v1 签名不变 | 9、10 |
| 主包体积 | 计算未被 `packOptions.ignore` 排除且不在分包内的档案总和，小于 500,000 B | 14 |
| 真机 | 铭文小屏、切后台 BGM 恢复、右图 Mask 精修，需先生本机执行 | 11、12、13 |
