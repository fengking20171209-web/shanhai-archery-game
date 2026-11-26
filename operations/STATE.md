# 《山海猎魂录》v1.1.0 运维状态基线（STATE）

- **项目仓库**：`shanhai-archery-miniapp`（`H:/Projects/wechat-miniapps/shanhai-archery-miniapp`）
- **发布版本**：`v1.1.0`（微信小游戏 `compileType: "game"`，提审纯净模式 `AUDIT_SAFE_MODE: true`，纯离线本地包 `ENABLE_CLOUD_CDN: false`）
- **更新时间**：`2026-11-26T16:34:26+08:00`
- **当前门禁阶段**：代码与三大测试全绿，停在 **人工提审门禁**（等待填入专用小游戏 AppID 后由人工在微信开发者工具上传提审）

---

## 1. 终检包体与分包度量（与正式回执一致）

| 指标 | 实测值 | 红线要求 | 状态 |
| :--- | :--- | :--- | :--- |
| 主包净体积（Main Package） | **1.756 MB**（`1798.65 KB`，57 文件） | `<= 2.5 MB`（硬红线 `4.0 MB`） | PASS |
| 分包 `pkg_art_hd` | **1.723 MB**（`1764.77 KB`，29 文件） | 独立按需加载 | PASS |
| 分包 `pkg_audio` | **0.999 MB**（`1023.47 KB`，10 文件） | 独立按需加载 | PASS |
| 全包总计（主包 + 双分包） | **4.479 MB** | `<= 30.0 MB` | PASS |
| `packOptions.ignore` 排除清单 | 已完整包含 `.agents/**`、`operations/**`、`governance/**`、`tools/**`、`assets_source/**`、`raw_art/**`、`data/*.json`、`*.md` | 严禁打入运维/工具/旧资产 | PASS |

---

## 2. 三大验证测试全绿记录

1. **正式构建与提审门禁 (`PYTHONIOENCODING=utf-8 python -B tools/gate_deploy_ready.py`)**
   - `all_passed: true`（6/6：`all_core_modules_implemented`、`data_and_sfx_complete`、`zero_ugc_and_compliant_copy`、`main_package_under_2_5mb`、`save_contract_verified`、`redlines_clean` 均为 `true`；`parityTablesVerified: 5`）。
   - 正式落盘回执：`operations/receipts/v1_deploy_ready.receipt.json`
   - 回执时间戳：`2026-11-26T16:34:26.516210+08:00`
   - 回执 SHA256：`a5ec30a7e475dc214362326468f2af5167d3ef020d9d040eadad31f1022d86a2`
2. **存档契约与 L1-L5 防作弊专项单测 (`node tools/test_anticheat_save_contract.js`)**
   - **6/6 PASS**（5C-1 白名单规范签名、5C-2 影子整包回滚、5C-3 P4 单事务原子退票、L1-L5 五层防作弊、v1.0.2 迁移与 `guofeng_matrix_save_v1` 兼容、真机无流量主 `audit_safe_assist` 降级与防伪造核验）。
3. **Web 预览全链路 Playwright 冒烟测试 (`PYTHONIOENCODING=utf-8 python -B tools/smoke_web_preview.py`)**
   - `smokePassed: true`（`consoleErrors: 0`、`pageErrors: 0`、`failedRequests: 0`、`imagesLoaded: 54/54`、双分辨率零误差坐标与胶囊避让全过、6 项防作弊浏览器实跑全过、通天塔双生巴尔/吞天饕餮/暗金光束/跨游冰窖契约全过；临时截图目录已清理）。

---

## 3. 广告降级与提审配置核验

- **`core/AdManager.js`**：已将 `setPreviewMode` 与 `isPreviewRewardedAdAvailable` 严格绑定至 `wx.__isPreviewShim === true`；真机环境即使误触 `setPreviewMode(true)` 也绝不传入预览占位 `adunit-shanhai-boss-supply-preview` 或弹出模拟倒计时（模拟倒计时仅存在于已被 `packOptions.ignore` 排除的 `tools/web_preview/wx_shim.js`）。
- **`core/SaveContract.js` & `game.js` & `core/HuntController.js`**：
  - 未开流量主（`REWARDED_VIDEO_AD_UNIT_ID === ''` 且 `AUDIT_SAFE_MODE === true`）时，绝境续战按钮隐藏“观驿报”文案并显示「侠客聚魂续战 / 侠客急援补给」；全仓无任何“看视频”或误导角标。
  - 修复真机无广告位时 P4 早夭折戟护符 `audit_safe_assist` 通道被拦截的缺陷，所有 P1–P4 / 首领补给 / 侠客补箭入口在真机均可正常发奖且严格受局次与日限约束，无静默空跑。
- **`project.config.json`**：
  - `compileType`: `"game"`（PASS）
  - 禁用串号排查：全仓零其他矩阵小程序 AppID 残留（PASS）
  - **人工提审前必改项（P0 Blocker）**：当前 `appid` 仍为 `"touristappid"` 占位，上传前必须由人工替换为《山海猎魂录》专用微信小游戏正式 AppID。

---

## 4. 冷归档与 SHA256 核验凭据（两项 Ruling 已落地）

- **冷归档目录**：`H:\PiAgent_Cold_Archive\20261126\`
- **归档范围与实测体积（总计 963 文件，907.65 MB）**：
  - `assets_source/legacy_png/`：32 文件，`1.03 MB`（已从 Git 仓库 `git rm -r` 移除，WebP 为唯一资产真相源）
  - `raw_art/`：33 文件，`18.95 MB`（非 Git 追踪原画备份移出工作区）
  - `sessions/`：898 文件，`887.66 MB`（从 `C:\Users\Administrator\.pi\agent\sessions\` 筛选 `mtime > 30 天` 会话，按复制 -> 逐文件 SHA256 校验 -> 清理源路径执行，保留最近 30 天内 68 文件 / `456.41 MB`；释放 C 盘空间至可用 `37.42 GB`）
- **总校验清单**：`H:\PiAgent_Cold_Archive\20261126\SHA256SUMS.txt`（覆盖全部 963 个归档文件）
- **`SHA256SUMS.txt` 自身 SHA256 摘要**：`8cbd02f228cbf5afb212d106d8e8a4663829ff2cd2561bc8ca1c74a38e000e45`

---

## 5. 待人工门禁与外部同步项

1. **微信小游戏 AppID 替换（P0）**：将 `project.config.json` 中 `"appid": "touristappid"` 替换为《山海猎魂录》正式小游戏 AppID 后，再于微信开发者工具执行【上传】并前往公众平台提审。
2. **GBrain 远端双写同步（Blocked on local env）**：`http://100.92.38.117:8081/api/v1/health` 连通正常（`gbrain-lean-v4`, `status: ok`），但本机当前环境变量与注册表缺失 `GBRAIN_WRITER_PI_AGENT`（鉴权接口返回 `401`），需注入该环境变量后补写 `projects/shanhai-archery/state`、`projects/shanhai-archery/decisions`、`shared/wechat-minigame-matrix`。
