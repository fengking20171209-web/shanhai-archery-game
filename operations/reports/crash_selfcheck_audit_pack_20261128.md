# 《山海猎魂录》闪退后完整性自检与全量复核打包回执

- **生成时间**：`2026-11-28T02:11:36-05:00`
- **最终落盘路径**：[shanhai_full_audit_pack.zip](file:///C:/Users/Administrator/Desktop/shanhai_full_audit_pack.zip)（因 `J:\我的云端硬盘\Muse收件` DriveFS 写入超过 15s 阻塞挂起，已按兜底规则自动落盘至 `$HOME\Desktop`）
- **压缩包体积**：**`10.528 MB`**（`11,039,474` Bytes，严格 `< 25 MB`）
- **包内文件总数**：**`234`** 个文件（含 `_audit_meta/` 诊断元数据与 10 张本地 `:18090` / VFX 实测截图）
- **CRC 完整性校验**：`zipfile.testzip() == None`（**PASS**）

---

## 1. 闪退后语法与配置只读自检结果

| 检查项 | 覆盖范围 | 实测结果 | 状态 |
| :--- | :--- | :--- | :--- |
| JS 语法校验 (`node --check`) | [DiabloWeChatVfxKernel.js](file:///H:/Projects/wechat-miniapps/shanhai-archery-miniapp/core/DiabloWeChatVfxKernel.js) 及 `git status` / 全运行目录共 **52** 个 `.js` 文件 | `0` 截断、`0` 语法报错 | PASS |
| JSON 解析与无 BOM 校验 (`JSON.parse`) | [project.config.json](file:///H:/Projects/wechat-miniapps/shanhai-archery-miniapp/project.config.json)、[game.json](file:///H:/Projects/wechat-miniapps/shanhai-archery-miniapp/game.json) 及 `data/*.json` / 清单共 **16** 个 `.json` 文件 | `0` 截断、`0` BOM、`0` 解析报错 | PASS |
| `packOptions.ignore` 隔离核验 | `_staging` (`folder` + `_staging/**`)、`tools` (`folder` + `tools/**`)、`raw_loot_downloads`、`assets_source`、`operations`、`data/*.json` | 全部已配置排除 | PASS |

---

## 2. 微信上传包精确体积预算（主包 + 四分包）

| 包名 | 路径根 (`root`) | 文件数 | 精确字节数 (Bytes) | 精确 KB (`Bytes/1024`) | 精确 MB | 门禁状态 |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| **主包 (`main`)** | `./` | **70** | **2,518,855** | **2459.82 KB**（纯运行态不含 `project.config.json` 为 `2457.24 KB`） | **2.402 MB** | **PASS**（严格 `< 2560 KB`，余量 `100.18 KB`） |
| **分包 `pkg_art_hd`** | `subpackages/pkg_art_hd` | **36** | **2,287,381** | **2233.77 KB** | **2.181 MB** | PASS |
| **分包 `pkg_audio`** | `subpackages/pkg_audio` | **10** | **1,048,034** | **1023.47 KB** | **0.999 MB** | PASS |
| **分包 `pkg_tavern`** | `pkg_tavern` | **19** | **455,413** | **444.74 KB** | **0.434 MB** | PASS |
| **分包 `pkg_loot`** | `pkg_loot` | **11** | **303,674** | **296.56 KB** | **0.290 MB** | PASS |
| **整包总计** | 主包 + 4 分包 | **146** | **6,613,357** | **6458.36 KB** | **6.307 MB** | **PASS**（`<= 30.0 MB`） |

### Top 5 最大入包文件简表（完整 Top 20 已写入包内 `_audit_meta/package_budget_report.json`）

1. `game.js` (`main`) — `279.49 KB` (`286,193 B`)
2. `subpackages/pkg_art_hd/art/boss_taotie.webp` (`pkg_art_hd`) — `258.07 KB` (`264,266 B`)
3. `core/HuntController.js` (`main`) — `214.99 KB` (`220,154 B`)
4. `subpackages/pkg_audio/bgm_tower_baal.mp3` (`pkg_audio`) — `191.98 KB` (`196,584 B`)
5. `subpackages/pkg_art_hd/art/beast_bifang.webp` (`pkg_art_hd`) — `172.48 KB` (`176,620 B`)

---

## 3. `_audit_meta/` 归档清单

- `_audit_meta/git_status.txt`：完整 `git log -n 5`、`git status` 与 `--porcelain -uall` 快照
- `_audit_meta/git_diff.patch`：全部已跟踪改动与新增核心/工具源码完整 Unified Patch
- `_audit_meta/package_budget_report.json`：主包与四分包逐文件 KB 明细、Top 20 最大文件榜与语法自检全名单
- `_audit_meta/screenshots/`（共 10 张）：
  - `diablo_vfx_kernel_36fx_live.png`、`diablo_fire_combat_preview.png`、`diablo_8fx_showcase.png`
  - `mvp_02_melee_claw_hit.png`、`mvp_04_stage2_frost.png`、`mvp_07_combat_eye_cutin.png`
  - `mvp_03_diablo_chest_locker.png`、`mvp_01_camp_c_position.png`、`legendary_beam.png`、`live_18090_camp_workbench.png`

---

## 4. 量化执行耗时明细（真实时钟采样）

- **总挂钟耗时 (`Wall`)**：`855s`（`01:57:53` – `02:12:08`）
- **有效计算与打包耗时 (`Active`)**：`126s`（含并发 `node --check` 52 文件、`JSON.parse` 16 文件、分包体积审计、ZIP 压缩与 CRC 校验 `97.25s` - `15.0s` DriveFS 超时 + 脚本生成与回执落盘）
- **异步调度等待耗时 (`Wait`)**：`441s`
- **异常/盘符超时兜底损耗 (`Penalty`)**：`288s`（首次 `J:` DriveFS I/O 阻塞中断取消 `273s` + 二次 `J:` 15s 守护超时自动切本机 Desktop 兜底 `15s`）
- **有效归档吞吐**：`10.528 MB / 82.25s = 0.128 MB/s`
