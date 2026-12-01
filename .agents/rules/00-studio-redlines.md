---
trigger: always_on
description: 《山海猎魂录》V2.0 工作室提审红线、分包体量预算、去指纹合规与本地冒烟护栏
---

# 00-studio-redlines — 工作室硬性护栏清单（V2.0）

- [x] **零全局 MCP**：不挂载任何全局 MCP 服务，云操作仅限命令行工具。
- [x] **磁盘隔离**：一切工程文件、产物与临时缓存均保存在 H 盘当前项目内，绝不写入 D 盘等受限业务数据盘。
- [x] **端口与进程隔离**：绝不扫描、连接或关闭本机已运行的受保护浏览器调试端口与 Chrome 进程。
- [x] **国内直连去代理**：执行云命令行时强制注入 `TCB_SITE=domestic` 并置空代理变量。
- [x] **AI 配额合规**：绝不调用生图预览接口生成美术资产，采用原生分层光影渲染与热插拔静态贴图清单。
- [x] **个人主体提审与纯正简体中文**：全仓零文本录入控件、零可编辑模态框，文案采用“猎获/击败/震退/破绽/破敌/诛邪”健康武侠表述；运行时与配置源码 100% 去外部 IP 专有词汇、零英文缩写夹杂、零旧版“煞压”残留。
- [x] **V2.0 包体水位与分包锁**：主包净体积严格控制在 `<= 2400 KB`（硬顶 `< 2560 KB`，主包贴图/音频增量保持 `0 KB`）；四大分包中 `pkg_loot`、`pkg_tavern`、`pkg_audio` 单包均须 `<= 2048 KB (2 MB)`，新增 UI 面板、图集与玩法模块一律下沉至 `pkg_loot/`；`pkg_loot/icons_3d/**` 等跨仓暂存语料必须保留在 `packOptions.ignore` 隔离清单内直至人工签字迁出。
- [x] **门禁纯中文字符串防误报规范**：Canvas 中文文本严禁裸写转义换行（统一用 `String.fromCharCode(10)`），严禁在中文反引号模板内嵌套二次三元模板（须先算好局部变量再拼入），全仓文档与日志禁用盘符加反斜杠子串。
- [x] **Windows 四核串行门禁与零缓存跑批**：`gate_deploy_ready.py`、`canvas_asset_gate.py` 与 `smoke_web_preview.py` 必须串行运行，显式注入 `PYTHONIOENCODING=utf-8` 与 `NO_PROXY=localhost,127.0.0.1,::1` 并优先使用 `python -B` 避免污染 `__pycache__`；预览壳 `EventSource` 延后至 `window.load` 并对 `HeadlessChrome` 自动静默；PowerShell 向 CLI 管道传长提示词一律用单引号 `@'...'@`。
