---
name: handoff-ingestor
description: 跨节点视听包与纯按钮剧本交接验收本地技能
---

# Handoff Ingestor — 跨节点资产热插拔验收规范

## 1. 接收 Muse 侧聊交付的 `data/dialogues_v1.json`
- 校验 UTF-8 无 BOM 严格 JSON 格式。
- 递归校验全部对话分支均为纯按钮选项（`options` 数组），确认零文本录入字段。
- 校验所有 `speakerId` 与 `data/characters_10.json` 中的十位定妆角色 ID 一致。

## 2. 接收云端 Bot 交付的 `sprite_manifest.json` 与 `audio_manifest.json`
- 校验每项资产的 `sha256`、`bytes` 与 CDN 键名完整性。
- 校验本地主包音频总大小严格 `< 1.2 MB`（原生核心音效 `< 250 KB`），单曲 CDN 切片 `< 380 KB`。
- 验证通过后，将 `core/ReleaseConfig.js` 中的 `ENABLE_CLOUD_CDN` 切换为 `true`，执行 `python tools/gate_deploy_ready.py` 复核主包净体积 `<= 2.5 MB`。
