# Compliance and Engine Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement critical fixes for gold persistence, storage failure handling, clock synchronization, and data registry optimization.

**Architecture:** Refactor `DataRegistry` for `DataBundle.js` truth, fix lifecycle in `index.js`, add robust storage checks, and apply fixes to minigame payment logic.

**Tech Stack:** JavaScript (WeChat Mini Program), Python (gate check).

**Spec:** `docs/superpowers/specs/2026-11-24-shanhai-archery-v1.0.0-design.md`

## Global Constraints

- Main package budget <= 2.5 MB.
- Zero UGC input components.
- Preserve internal save keys.
- No modification of `core/AdGuard.js` or `project.config.json`'s `compileType`.

## Review Focus

1. Gold loss in brewing if modal closed.
2. Storage write failure ignored in `PlatformAdapter`.
3. Timer drift when backgrounded (no `onHide`).
4. Data divergence between Node and WeChat.
5. Incomplete arrow refund on interrupted hunts.

---

### Task 1: DataRegistry Optimization

**Files:**
- Modify: `core/DataRegistry.js`
- Modify: `tools/gate_deploy_ready.py`

**Interfaces:**
- Produces: `DataRegistry` uses `DataBundle.js` as single source of truth in WeChat.

- [ ] **Step 1: Modify `core/DataRegistry.js` to prioritize `DataBundle` for WeChat.**
- [ ] **Step 2: Update `tools/gate_deploy_ready.py` to assert data integrity.**
- [ ] **Step 3: Run `tools/gate_deploy_ready.py` to verify.**
- [ ] **Step 4: Commit.**

### Task 2: Core Persistence and Storage Handling

**Files:**
- Modify: `core/PlatformAdapter.js`
- Modify: `core/SaveContract.js`

- [ ] **Step 1: Update `core/PlatformAdapter.js` to return success status and handle write errors.**
- [ ] **Step 2: Update `core/SaveContract.js` callers to check persistence status.**
- [ ] **Step 3: Commit.**

### Task 3: Lifecycle and Timer Synchronization

**Files:**
- Modify: `pages/index/index.js`

- [ ] **Step 1: Implement `onHide`/`onShow` in `pages/index/index.js` to manage hunt state and timers.**
- [ ] **Step 2: Refactor `setInterval` loops to use `Date.now()`-based elapsed time calculations.**
- [ ] **Step 3: Commit.**

### Task 4: Minigame and Payment Fixes

**Files:**
- Modify: `pages/index/index.js`

- [ ] **Step 1: Fix `onStartWenwuTeaBrew` payment logic to ensure atomic settlement.**
- [ ] **Step 2: Implement arrow refund safety in `concludeHuntingRound` and `onUnload`.**
- [ ] **Step 3: Commit.**

### Task 5: Final Compliance and Verification

**Files:**
- Modify: `tools/gate_deploy_ready.py`

- [ ] **Step 1: Update `gate_deploy_ready.py` with any new compliance checks.**
- [ ] **Step 2: Execute `python tools/gate_deploy_ready.py`.**
- [ ] **Step 3: Run final verification.**
- [ ] **Step 4: Commit.**
