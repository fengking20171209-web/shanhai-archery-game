# UI 深度优化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现《山海猎魂录》v1.0.0 的手机竖屏 UI 深度优化方案 B，覆盖所有 6 条边界加固约束。

**Architecture:** 纯 JS 布局算子 (`PlatformAdapter`) + 底部抽屉 (`Bottom Sheet`) + 流式 HUD 定位，彻底消除硬编码与像素偏移。

**Tech Stack:** JavaScript (WeChat Miniapp), WXML, WXSS, Node.js (自动化门禁单测)。

**Spec:** docs/superpowers/specs/2026-11-24-ui-optimization-spec.md

## Global Constraints
- **主包体积：** `<= 585 KB` (门禁 `< 590 KB`)
- **零英文要求：** WXML 可见文本与 JS 动态文案强制全中文，禁止英文残留。
- **布局合规：** 零硬编码、零叠压、适配窄屏 (`320px`) 与手势条 (`safeBottom`)。

## Review Focus
1. **320px 窄屏适配：** 顶栏宽度预算 (`<= 195px`) 与胶囊避让逻辑校验。
2. **包体体积：** 新增布局代码引发的体积膨胀，确保净增 `< 14 KB`。
3. **状态栏对比度：** 真机环境下 API 调用 `wx.setNavigationBarColor` 容错性与 `app.json` 配置。
4. **猎场暂歇逻辑：** `onHide`/`onShow` 的复位状态与音频同步，防幽灵射箭。
5. **底部 CTA 避让：** `padding-bottom` 联动计算，确保矮屏 (`568px`) 列表末尾可见。

---

### Task 1: 布局算子重构 (core/PlatformAdapter.js)

**Files:**
- Modify: `core/PlatformAdapter.js`
- Test: `tools/gate_deploy_ready.py` (新增布局算子单测)

**Interfaces:**
- Produces: `getLayoutInsets`, `computeHuntingHudLayout`, `computeSettlementSpacerHeight`, `enforceStatusBarStyle`

- [ ] **Step 1: Implement getLayoutInsets with safety checks**
- [ ] **Step 2: Implement computeHuntingHudLayout**
- [ ] **Step 3: Implement enforceStatusBarStyle with try/catch**
- [ ] **Step 4: Update gate_deploy_ready.py with layout unit tests**
- [ ] **Step 5: Commit**

### Task 2: 猎场逻辑逻辑适配 (pages/index/index.js)

**Files:**
- Modify: `pages/index/index.js`
- Test: `tools/gate_deploy_ready.py` (生命周期单测)

**Interfaces:**
- Consumes: `PlatformAdapter.getLayoutInsets`, `PlatformAdapter.computeHuntingHudLayout`
- Produces: `onResumeHunt`, `onPauseHuntManual`, `onTapSheetMask`

- [ ] **Step 1: Integrate layout calculation in onLoad/onShow**
- [ ] **Step 2: Implement pauseHuntLoop and resumeHuntLoop**
- [ ] **Step 3: Add audio sync in onShow**
- [ ] **Step 4: Update gate_deploy_ready.py with lifecycle tests**
- [ ] **Step 5: Commit**

### Task 3: 营地 UI 重构 (pages/index/index.wxml & wxss)

**Files:**
- Modify: `pages/index/index.wxml`, `pages/index/index.wxss`

- [ ] **Step 1: Implement topbar and globalBuffHud**
- [ ] **Step 2: Implement Bottom Sheet structure**
- [ ] **Step 3: Implement dynamic padding for camp list**
- [ ] **Step 4: Commit**

### Task 4: 猎场流式 HUD 重构 (pages/index/index.wxml & wxss)

**Files:**
- Modify: `pages/index/index.wxml`, `pages/index/index.wxss`, `core/HuntingRenderer.js`

- [ ] **Step 1: Implement流式 HUD (topBar to playfieldBottomY)**
- [ ] **Step 2: Remove hardcoded offsets**
- [ ] **Step 3: Update HuntingRenderer to consume hudLayout**
- [ ] **Step 4: Commit**

### Task 5: 最终自动化门禁验证

**Files:**
- Test: `tools/gate_deploy_ready.py`

- [ ] **Step 1: Run all gate tests**
- [ ] **Step 2: Verify main package size**
- [ ] **Step 3: Final verification and close task**
