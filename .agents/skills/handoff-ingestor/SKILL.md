---
name: handoff-ingestor
description: 跨节点视听包与纯按钮剧本交接验收本地技能
---

# Handoff Ingestor — 跨节点资产热插拔验收规范

Use when:
- Receiving new Muse dialogues (`data/dialogues_v1.json`).
- Receiving new art/audio assets (`sprite_manifest.json`, `audio_manifest.json`).
- Preparing for deployment (must run `gate0_doctor.py` and `gate_deploy_ready.py`).

## 1. 接收 Muse 侧聊交付的 `data/dialogues_v1.json`
- 校验 UTF-8 无 BOM 严格 JSON 格式。
- 递归校验全部对话分支均为纯按钮选项（`options` 数组），确认零文本录入字段。
- 校验所有 `speakerId` 与 `data/characters_10.json` 中的十位定妆角色 ID 一致。
- **必须执行**: `python tools/sync_data_bundle.py` 以同步 `data/DataBundle.js`。

## 2. 接收云端 Bot 交付的 `sprite_manifest.json` 与 `audio_manifest.json`
- 校验每项资产的 `sha256`、`bytes` 与 CDN 键名完整性。
- **必须执行**: `python tools/sync_webp_subpackages.py` 以更新分包。
- 校验本地主包总大小（包括 art/bgm/sfx）严格满足 WebP 体积红线：
  - 主包（main package）净体积 <= 2.5 MB。
  - 分包（`pkg_art_hd` + `pkg_audio`）保持独立加载。
- **重要**: Windows 环境执行门禁必须前置 `PYTHONIOENCODING=utf-8` (如: `PYTHONIOENCODING=utf-8 python tools/gate_deploy_ready.py --no-write-receipt`)。
- 验证通过后，将 `core/ReleaseConfig.js` 中的 `ENABLE_CLOUD_CDN` 切换为 `true`，执行 `python tools/gate_deploy_ready.py` 复核。
