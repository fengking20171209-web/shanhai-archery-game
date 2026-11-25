# Shan Hai Lie Hun Lu v1.0.0 Implementation Plan

**Goal:** Initialize "Shan Hai Lie Hun Lu" v1.0.0, a vertical, 60 FPS combat miniapp.

**Architecture:** Modular architecture with `core/` for business logic, `data/` for configuration, `pages/` for UI, and `operations/` for deliverables.

**Tech Stack:** JavaScript (ES6+), WeChat Miniapp API, Canvas 2D, Python (for SFX synthesis).

**Spec:** [docs/superpowers/specs/2026-11-24-shanhai-archery-v1.0.0-design.md]

## Global Constraints
- 0 MCP services.
- No D: disk writes.
- No forbidden ports.
- TCB_SITE=domestic.
- No forbidden cloud image generation endpoints.
- Zero UGC inputs (no input, textarea, etc.).
- Main package <= 2.5 MB.

## Review Focus
- UGC compliance (scan for `input`, `textarea`).
- Resource packaging (scan for large wav/psd).
- Redline adherence (scan for D: path, forbidden AI calls).

---

### Task 1: Scaffolding and Core Logic
**Files:**
- Create: `core/PlatformAdapter.js`, `core/ObjectPool.js`, `core/Ballistics.js`, `core/BossAI.js`, `core/LootEngine.js`, `core/SaveContract.js`, `core/AudioManager.js`, `core/AdGuard.js`, `core/ReleaseConfig.js`

- [ ] **Step 1: Implement core logic files as per spec.**
- [ ] **Step 2: Commit.**

### Task 2: Data Configuration
**Files:**
- Create: `data/scenes_3acts.json`, `data/equipment_seed.json`, `data/characters_10.json`, `data/dialogues_v1.json`

- [ ] **Step 1: Write JSON data contracts.**
- [ ] **Step 2: Commit.**

### Task 3: UI and Camp System
**Files:**
- Create: `pages/index/index.wxml`, `pages/index/index.wxss`, `pages/index/index.js`, `pages/index/index.json`

- [ ] **Step 1: Implement responsive 9:16 canvas UI.**
- [ ] **Step 2: Commit.**

### Task 4: Audio and Deployment Tools
**Files:**
- Create: `tools/synth_core_sfx.py`, `tools/gate_deploy_ready.py`

- [ ] **Step 1: Implement Python scripts for SFX and verification.**
- [ ] **Step 2: Execute SFX synthesis.**
- [ ] **Step 3: Execute deployment readiness verification.**
- [ ] **Step 4: Commit.**
