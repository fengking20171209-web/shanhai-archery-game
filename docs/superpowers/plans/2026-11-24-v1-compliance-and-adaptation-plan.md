# 《山海猎魂录》v1.0.0 合规与适配优化计划（选项 B：平衡版）

> **定位**：v1.0.0 上线前收敛计划 — 放弃大范围 UI 架构重构（原方案 B 规格书及计划已归档至 `docs/archive/` 留作 v1.1 储备），聚焦 **合规固化 + 真机 API 容错 + 窄屏适配 + 猎场防叠压保坐标 + 结算静默降级闭环**。  
> **基准**：当前主包 `571.37 KB`（门禁上限 `590 KB`，本轮目标 `<= 585 KB`，预计净增量 `<= +4 KB`）。  
> **状态**：已完成 T1～T4 落码并通过全量门禁验收（`python tools/gate_deploy_ready.py`）。

---

## 全局红线（Global Constraints）

1. **文档归档零体积占包**：原方案 B 规格/计划已移入 `docs/archive/`；`project.config.json` 已忽略 `docs/`，不占小程序主包。
2. **门禁脚本严禁降级**：`tools/gate_deploy_ready.py` 既有 6 项检查与全部断言 **100% 保留、零删减、零放宽**；仅新增选项 B 对应的合规与适配加固断言。
3. **猎场防叠压保坐标**：严禁修改 `.hunt-canvas` 尺寸与定位（保持 `100vw × 100vh`），严禁将 `.hunt-hud-top` / `.hero-assist-banner` / `.hunt-hud-bottom` / `.hunt-refill-dock` 从 `absolute`/`fixed` 改为文档流 `relative`。
4. **营地微调不动结构**：`.camp-topbar` 补齐 `< 375px` 窄屏 `@media` 与右侧胶囊安全预留且强制单行不换行（标题严格保留 `<text class="brand-title">《山海猎魂录》</text>`）；`.hero-card` 仅精简非核心文案与压缩纵向间距，**严禁增删或挪动任何 `wx:if` 分支**。
5. **零英文与结算闭环**：`ReleaseConfig.AUDIT_SAFE_MODE` 运行期冻结为 `true`；全仓 WXML / `data/*.json` / `DataBundle.js` / JS 动态文案零英文残留；无广告位 ID 或广告拉起失败时，复活/补箭/营地援助/结算犒赏静默降级走通，不卡遮罩、不抛未捕获异常。

---

## 变更文件清单（最小影响面）

| 文件 | 改动职责 | 触及风险 |
|---|---|---|
| `core/ReleaseConfig.js` | `Object.freeze(ReleaseConfig)` 运行期固化 `AUDIT_SAFE_MODE: true`、`DEBUG_SKY_BEAM: false`、`REWARDED_VIDEO_AD_UNIT_ID: ''` | 极低 |
| `core/AdGuard.js` | 加固 `requestRewardedAction`：无广告 ID / 缺失 API / `createRewardedVideoAd` 异常 / `onError` / `show`/`load` 失败时静默降级至免费侠客援助（额度耗尽则安全返回拒绝码，绝不抛未捕获异常） | 低 |
| `core/PlatformAdapter.js` | 校验 `menuRect` 非零正几何兜底；补齐 `safeBottom`、`capsuleRightReserve`、`isCompactScreen`；新增 `computeHuntHudLayout(safeTop, safeBottom, hasBoss, hasBanner)` 纯算子与 `try/catch + fail:()=>{}` 容错的 `enforceStatusBarStyle()` | 低 |
| `pages/index/index.js` | `onLoad`/`onReady`/`onShow` 同步布局指标与 `AudioManager.isMuted()`；用 `computeHuntHudLayout` 动态刷新风向标/首领条/侠客横幅/底部留白偏移（仅状态变化时 `setData`）；加固 `onAssistRefillInHunt` 失败/耗尽时清理 `outOfArrowsPrompt` 自动走通结算不卡遮罩 | 低 |
| `pages/index/index.wxml` | `.camp-topbar` 绑定 `padding-right: {{capsuleRightReserve}}px`；`.hero-card` 仅精简 `.seal-notice` 文案（不动任何 `wx:if`）；`.building-grid` 绑定底部避让；猎场 `.boss-hud-bar`/`.combat-banner`/`.hero-assist-banner`/`.hunt-hud-bottom`/`.hunt-refill-dock` 改绑动态 `px` 偏移 | 低 |
| `pages/index/index.wxss` | 新增 `@media (max-width: 374px)` 窄屏微调；`.camp-topbar`/`.brand-title`/`.hud-row` 单行不换行与 `tabular-nums`；压缩 `.hero-card` 纵向间距与 `.hero-bio` 单行省略；清除 `.boss-hud-bar` `margin-top: 58rpx` 与底部固定偏移，保持全部层级 `absolute`/`fixed` 且 Canvas 零改动 | 低 |
| `tools/gate_deploy_ready.py` | 零删减既有断言；新增 4 组加固校验（`AUDIT_SAFE_MODE` 与广告失败静默降级闭环、`PlatformAdapter` 零值胶囊与状态栏容错、窄屏与猎场防叠压保坐标、零英文动态拼接专项校验） | 无业务风险 |

---

## 分步任务清单（Tasks）

### Task 1：固化提审纯净模式与广告失败静默降级闭环
- **Files**: `core/ReleaseConfig.js`, `core/AdGuard.js`, `pages/index/index.js`
- **Steps**:
  - [x] 1.1 在 `core/ReleaseConfig.js` 导出 `Object.freeze(ReleaseConfig)`，确保运行期无法篡改 `AUDIT_SAFE_MODE: true`。
  - [x] 1.2 在 `core/AdGuard.js` 抽出 `grantFreeHeroAssistFallback(saveState, reasonLabel, onGranted, onRejected, fallbackMode)`：当 `isUsingFreeHeroAssist()` 为真，或广告路径遇 `!wx.createRewardedVideoAd` / 初始化抛错 / `onError` / `show().catch` / `load().catch` / 非 Promise 返回时，均静默降级走免费侠客援助；若当日免费额度已耗尽则安全调用 `onRejected(msg, 'quota_exhausted')`，杜绝未捕获异常；区分用户主动中途关闭广告 `onRejected(msg, 'user_cancelled')`。
  - [x] 1.3 在 `pages/index/index.js` 加固 `onAssistRefillInHunt()`：当回调触发 `onRejected(errMsg, code)` 且 `code !== 'user_cancelled'`（如额度耗尽或异常降级失败）且 `st.arrowsLeft <= 0` 时，自动关闭 `outOfArrowsPrompt: false` 并走通 `this.concludeHuntingRound()`，绝不让玩家卡死在暂停态或遮罩上；确保 `onClaimSettlementBounty()` 拒绝或异常时不阻断 `onCloseSettlement()`。

### Task 2：加固 `PlatformAdapter` 真机冷启动兜底与猎场动态偏移算子
- **Files**: `core/PlatformAdapter.js`, `pages/index/index.js`
- **Steps**:
  - [x] 2.1 在 `core/PlatformAdapter.js` 新增 `getValidMenuRect()`，严格校验 `rect && rect.width > 0 && rect.height > 0 && rect.top > 0 && rect.bottom > rect.top && rect.left > 0`，异常或零值矩形自动回退至 `statusBarHeight` 安全几何。
  - [x] 2.2 扩展 `getSystemMetrics()`（100% 兼容原有返回字段），补充 `safeBottom`（基于 `safeArea.bottom`，钳制 `[0, 44]`）、`capsuleRightReserve`（基于 `windowWidth - menuRect.left + 8` 扣除容器右内边距，下限 `88px`）、`isCompactScreen`（`windowWidth < 375`）。
  - [x] 2.3 新增 `enforceStatusBarStyle()`：包裹 `try/catch` 调用 `wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: '#0c0f14', fail: () => {} })`。
  - [x] 2.4 新增纯函数 `computeHuntHudLayout(safeTop, safeBottom, hasBoss, hasBanner)`，返回 `{ windVaneY, windReservePx, assistBannerTop, bottomHudPx, refillBottomPx }`，保证在任意 `hasBoss × hasBanner` 组合下 `safeTop < windVaneY - 13`、`windVaneY + 13 < bossOrBannerTop < assistBannerTop` 且 `bottomHudPx < refillBottomPx`。
  - [x] 2.5 在 `pages/index/index.js` 的 `onLoad` / `onReady` / `onShow` 中调用 `syncLayoutMetrics()` 刷新布局并调用 `PlatformAdapter.enforceStatusBarStyle()`，同时在 `onShow` 同步 `muted: AudioManager.isMuted()`；在 `renderCombatWorld` 中将 `renderWindVane` 的 Y 轴从硬编码 `safeTop + 42` 改为 `this.data.hudWindVaneY`，仅在 `hudBoss.active` 或 `Boolean(hudBanner)` 跳变时重算 `hudAssistBannerTop`（帧循环零分配）。

### Task 3：营地窄屏/防遮挡微调与猎场防叠压样式更新
- **Files**: `pages/index/index.wxml`, `pages/index/index.wxss`
- **Steps**:
  - [x] 3.1 营地顶栏 `.camp-topbar` 绑定 `style="padding-right: {{capsuleRightReserve}}px;"`，强制 `flex-wrap: nowrap`，`.brand-title` 与 `.pill-btn` 强制 `white-space: nowrap`；保留 `<text class="brand-title">《山海猎魂录》</text>` 原文不动。
  - [x] 3.2 新增 `@media (max-width: 374px)` 窄屏微调：压缩 `.camp-screen` 左右内边距、`.brand-title`（`13px` 无字距）、`.pill-btn`（`11px`）与 `.hud-row` 控件字号/内边距，确保 `320px` 宽下总宽留有余量、零折行、零碰撞胶囊。
  - [x] 3.3 营地 `.hero-card` 仅精简 `.seal-notice` 为单行精炼文案（`凡尘境暂封词缀与灵符（不丢失），切高境立复。`），`.hero-bio` 单行省略，适度压缩卡片与头像纵向高度，**严禁增删或挪动任何 `wx:if`**；`.building-grid` 绑定 `padding-bottom: {{campBottomPadPx}}px` 避免矮屏/全面屏底部遮挡末排卡片。
  - [x] 3.4 猎场 HUD 严格保留 `.hunt-canvas`（`100vw × 100vh`）及全部 HUD 的 `position: absolute` 定位不动；移除 `.boss-hud-bar` 硬编码 `margin-top: 58rpx`、`index.wxml` 中 `top: {{safeTop + 74}}px` 及固定 `bottom: 34rpx / 168rpx`，统一改绑 `hudWindReservePx` / `hudAssistBannerTop` / `hudBottomPx` / `hudRefillBottomPx`，并为倒计时数字添加 `font-variant-numeric: tabular-nums`。

### Task 4：门禁加固校验与全量验收
- **Files**: `tools/gate_deploy_ready.py`
- **Steps**:
  - [x] 4.1 按下方「断言对比清单」向 `tools/gate_deploy_ready.py` 增量追加合规与适配单测（零删除、零放宽任何既有项）。
  - [x] 4.2 运行 `python tools/gate_deploy_ready.py`，验收全部 6 大项 `true`、主包体积 `<= 585 KB`（远低于 `590 KB` 上限），输出最新回执 `operations/receipts/v1_deploy_ready.receipt.json`。
