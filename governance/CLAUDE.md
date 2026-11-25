# CLAUDE.md — 多模型对齐入口

本仓库为国风矩阵 2 号位项目《山海猎魂录》（`shanhai-archery-miniapp`）。
所有协作与代码审查模型必须 100% 遵循 `governance/AGENTS.md`、`.agents/rules/00-studio-redlines.md` 与 `.agents/rules/01-engine-and-perf.md`：

1. **架构分层**：`core/` 纯逻辑引擎 + `data/*.json` 数值配置 + `pages/index/` 营地与 `<canvas type="2d">` 猎场视图。
2. **六条红线**：零全局 MCP、禁写 D 盘、禁碰本机已有浏览器端口、国内直连去代理、禁挪用生图资源包接口、零文本录入框且主包 <= 2.5 MB。
3. **跨游契约**：保持 `guofeng_matrix_save_v1` 字段契约稳定，普通难度冻结非白装与护身符词缀但绝不丢失物品。
4. **准入制度**：任何发版变更须运行 `tools/gate_deploy_ready.py` 产出全绿 `.receipt.json` 回执。
