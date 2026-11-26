# V1 UI Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement UI optimization for v1.0.0 based on Design Spec (Plan B) with 6 strict boundary constraints.

**Architecture:** Refactor UI for 320px screen, fix PlatformAdapter, update hunt pause mechanics, adjust camp list padding, update settlement height and enforce no-English characters.

**Tech Stack:** JavaScript, WXML, WXSS, Python (for tests).

**Spec:** docs/superpowers/specs/2026-11-24-ui-optimization-spec.md

## Global Constraints

- Max main bundle size: 585 KB (Hard limit: 590 KB).
- No English characters in visible text/JS literals (except necessary identifiers).
- PlatformAdapter must handle `wx.getMenuButtonBoundingClientRect` failures.
- All 6 boundary constraints from spec Section 7 must be implemented and verified.
- Must pass `tools/gate_deploy_ready.py`.

## Review Focus

- **320px窄屏下的顶栏显示：** Ensure no truncation or wrap of [回村], [倒计时], [暂歇/音].
- **PlatformAdapter冷启动容错：** Ensure no UI crash on invalid menuRect values.
- **猎场手动暂歇复位：** Ensure no ghost arrow or stuck state on pause.
- **底部Dock避让：** Ensure末排卡片零遮挡 on 320x568.
- **结算留白与英文符号：** Ensure settlement spacer height and zero English literals.
- **主包体积：** Verify < 585 KB.

---

### Task 1: PlatformAdapter and Global Constraints

**Files:**
- Modify: `core/PlatformAdapter.js`
- Test: `tools/gate_deploy_ready.py` (update for constraints)

**Interfaces:**
- Produces: `PlatformAdapter.getLayoutInsets()`, `PlatformAdapter.enforceStatusBarStyle()`

- [ ] **Step 1: Implement robust getLayoutInsets() with error handling**
- [ ] **Step 2: Wrap enforceStatusBarStyle() in try-catch**
- [ ] **Step 3: Update gate_deploy_ready.py to include new constraints checks**
- [ ] **Step 4: Run gate_deploy_ready.py**

### Task 2: Hunting HUD and Pause Logic

**Files:**
- Modify: `pages/index/index.wxml`, `index.wxss`, `core/HuntingRenderer.js`

**Interfaces:**
- Consumes: `PlatformAdapter.getLayoutInsets()`
- Produces: `onPauseHunt()` (with state reset)

- [ ] **Step 1: Refactor top HUD for 320px width**
- [ ] **Step 2: Implement onPauseHunt() with state reset**
- [ ] **Step 3: Add catchtouchmove/catchtap to pause overlay**
- [ ] **Step 4: Verify HUD layout on 320px (manual test or mock)**

### Task 3: Camp List and Settlement

**Files:**
- Modify: `pages/index/index.wxss`, `core/LootEngine.js`

**Interfaces:**
- Produces: `computeSettlementSpacerHeight()`

- [ ] **Step 1: Apply dynamic padding to camp list container**
- [ ] **Step 2: Update settlement spacer height logic**
- [ ] **Step 3: Remove English characters in WXML/JS**
- [ ] **Step 4: Run gate_deploy_ready.py**

### Task 4: Final Verification

**Files:**
- Test: `tools/gate_deploy_ready.py`

- [ ] **Step 1: Perform full scan of codebase for English literals**
- [ ] **Step 2: Run tools/gate_deploy_ready.py**
- [ ] **Step 3: Verify final bundle size < 585 KB**
- [ ] **Step 4: Final Commit**
