# 工程 Agent「Skills 与 Rules 库」全量盘点、去重瘦身与升级报告

- **执行时间**：`2026-11-28T13:36:00-05:00`
- **覆盖范围**：
  1. 当前工作区 `H:/Projects/wechat-miniapps/shanhai-archery-miniapp/.agents/`（2 份 Rules + 1 份 Skill）
  2. 全局跨端目录 `C:/Users/Administrator/.agents/skills/`（Orca / Codex / Pi / Claude / Antigravity 共用）
  3. 全局 AGY 目录 `C:/Users/Administrator/.gemini/config/skills/` 与 `C:/Users/Administrator/.gemini/skills/`
- **无损回滚备份目录**：`C:/Users/Administrator/.gemini/backups/deduped_skills_20261128/`

---

## 一、盘点发现的核心问题清单

1. **项目级 `.agents/` 落后于 V1.2 基线**：
   - `.agents/skills/handoff-ingestor/SKILL.md` 仍停留在 V1.0 口径（引用已淘汰的 `gate0_doctor.py`，仅记录 2 个旧分包，未纳入 `pkg_loot`、`pkg_tavern`、PNG8 真透明 `alpha_min == 0` 洗图规范与 `<= 2400 KB` 新红线）。
   - `.agents/rules/00-studio-redlines.md` 与 `01-engine-and-perf.md` 缺少标准 `trigger: always_on` YAML frontmatter，且尚未合入十槽重构与双轮 Codex 复核提炼的 7 项硬护栏。
2. **全局 Skills 存在 5 组跨目录重复挂载（含 2 组异名双注入）**：
   - `enhance-prompt` 与 `taste-design` 在 `.agents/skills/` 与 `.gemini/config/skills/` 各存一份字节级完全一致副本（SHA-256 `822E45444F61` / `B8D06276272D`）。
   - `stitch-extract-design-md` 与 `stitch-manage-design-system` 在 `.gemini/config/skills/` 使用了违规命名 `stitch::*`（违反小写连字符规范），导致与 `.agents/skills/` 下的 `stitch-*` 在每轮系统提示词中**双份重复注入**。
   - `devtools-gemini-decision-loop` 在 `.gemini/skills/` 与 `.gemini/config/skills/` 各存一份完全相同副本（SHA-256 `5E6A2A25B3B4`），而脚本 `$ARBITER` 路径固定指向 `.gemini/config/skills/`。
3. **失效软链接与配置目录残留**：
   - `.agents/skills/superpowers` 为指向不存在目录的失效 Windows Junction（悬空断链）。
   - `.gemini/config/` 残留 13 个历史临时文件 `hooks.json.bak.*.tmp`。
4. **Frontmatter 描述词膨胀**：
   - 全局 3 个目录 Frontmatter 累计达 **12,132 字符**（其中 `.agents/skills` 单目录 9,564 字符，`stitch-extract-design-md` 单条 801 字符、`orca-pi-gemini-bridge` 695 字符），每轮对话持续挤占系统提示词前缀配额。

---

## 二、本次升级与去重落盘明细

### 1. 本仓 `.agents/` 规则与技能升级（3 项）
- **`.agents/rules/00-studio-redlines.md`**：补齐 `trigger: always_on` frontmatter；新增 V1.2 主包 `<= 2400 KB` 与分包 PNG8 真透明锁、门禁纯中文字符串防嵌套反引号/盘符误报规范、Windows 4 核串行门禁与单引号管道规范。
- **`.agents/rules/01-engine-and-perf.md`**：补齐 `trigger: always_on` frontmatter；新增十槽原地迁移（保持 `saveState.equipped` 引用恒定）、双戒唯一 `uid`、扩容包 `getEffectiveBagCap`、满包+满 240 大箱 1 换 2 防截断丢装、十槽 10 轮精确不动点收敛、不兼容副手双槽前置排除、负零守卫与分包图标覆盖隔离规范。
- **`.agents/skills/handoff-ingestor/SKILL.md`**：升级至 `v1.2` 跨节点 JSON/PNG8/四分包交接与六道串行提审门禁标准流水线（剔除废弃 `gate0_doctor.py`，对齐 6 套单测 + `scan_wx_privacy_api.py` + `canvas_asset_gate.py` + `smoke_web_preview.py --phase mvp` + `gate_deploy_ready.py`）。

### 2. 全局 Skills 去重归档与断链清理
- **归档 4 组 Stitch 重复目录**：将 `.gemini/config/skills/{enhance-prompt,taste-design,stitch-extract-design-md,stitch-manage-design-system}` 移入备份仓，统一保留 `.agents/skills/` 下符合连字符规范的唯一真源（同时兼容 Antigravity、Orca、Codex、Pi 与 Claude）。
- **归档 1 组 DevTools 重复目录**：将 `.gemini/skills/devtools-gemini-decision-loop` 移入备份仓，统一保留与 `$ARBITER` 脚本同源的 `.gemini/config/skills/devtools-gemini-decision-loop`。
- **摘除悬空断链与清理临时文件**：记录并安全解绑失效 Junction `.agents/skills/superpowers`（保留 Orca 原生 `computer-use -> orca-computer-use` 别名不动）；将 13 个 `hooks.json.bak.*.tmp` 归档至备份仓。
- **精简 12 份全局 Skill Frontmatter 描述词**：在不丢失任何触发关键词、`allowed-tools` 与路由边界的前提下压缩冗余长句，全局活跃 Frontmatter 总体积由 **12,132 字符降至 7,385 字符（净减 39.1%，其中 `.agents/skills` 由 9,564 降至 7,121 字符，净减 25.5%）**。

---

## 三、自动化验证结果

| 校验项 | 实测结果 | 状态 |
| :--- | :--- | :--- |
| **全量 YAML Frontmatter 与全局唯一性扫描** | 校验 `21` 份 `SKILL.md` + `2` 份项目 `rules/*.md`，`uniqueGlobalSkills = 19`，`0` 重复、`0` `::` 违规命名 | **PASS** |
| **`devtools-gemini-decision-loop` 沙箱仲裁器自测** | `gemini_devtools_arbiter.py --self-test`：`13/13` 安全与端口隔离断言通过 | **PASS** |
| **《山海猎魂录》微信提审发版门禁 (`gate_deploy_ready.py`)** | `all_passed: true`，主包 **`2397.63 KB <= 2400.00 KB`**（`.agents/**` 严格排除零入包污染） | **PASS** |
