# 《山海猎魂录》V1.2 实包精品收官与微信提审封版技术验收报告

- **封版时间**：`2026-11-28T06:22:00-05:00`
- **目标分支**：`feat/v2.0-diablo-online`（纯 IAA 零内购免版号路线，维持微信联机备案态）
- **总体结论**：**PASS（六道自动化硬门禁 100% 全绿 + 原位只读 `codex exec` 深度审计闭环）**

---

## 1. 包体水位与分包精算表（对标 `v1_deploy_ready.receipt.json`）

| 包名 | 文件数 | 精确体积 (KB) | 精确体积 (MB) | 红线阈值 | 结果与说明 |
| :--- | ---: | ---: | ---: | :--- | :--- |
| **主包 (`main`)** | 70 | **2379.48 KB** | **2.324 MB** | `<= 2400.00 KB`（硬顶 `2560 KB`） | **PASS**（较基线净降 `-132.78 KB`，腾出 **`180.52 KB`** 安全余量，新增贴图/音频 `0 KB`） |
| `subpackages/pkg_art_hd` | 36 | 2233.77 KB | 2.181 MB | 独立按需加载 | PASS（PNG8 暗黑青铜图集真透明校验通过） |
| `subpackages/pkg_audio` | 10 | 1023.47 KB | 0.999 MB | 独立按需加载 | PASS（SFX `<=6` + BGM `2` + Stinger/语音 `1` 锁死 `<= 9~10` 路） |
| `pkg_tavern` | 20 | 447.59 KB | 0.437 MB | 独立按需加载 | PASS（新增 `TavernVoiceSpriteManager.js` 单实例语音通道） |
| `pkg_loot` | 14 | 494.29 KB | 0.483 MB | 独立按需加载 | PASS（下沉 `CampModalRenderers.js` + `ShanhaiGuideSystem.js` + `LootLockerCeremony.js` + `HearthstonePortraitSystem.js`） |
| **全包合计** | 150 | 6578.60 KB | **6.424 MB** | `<= 30.00 MB` | **PASS** |

---

## 2. P0–P3 里程碑交付明细

### 2.1 P0 · 主包安全瘦身与 V1.2 六大防回退锁
- **非首屏重渲染模块异步下沉**：将 `game.js` 内 19 个营地弹窗与战败激励结算层剥离至 `pkg_loot/CampModalRenderers.js`，`game.js` 通过轻量加载占位与分包就绪自动重绘无缝衔接，主包单步腾出 `>130 KB` 空间。
- **司南灵使·苏九黎与章节预载**：在 `pkg_loot/ShanhaiGuideSystem.js` 落地苏九黎三态全彩程序化半身立绘（`温婉指迷 / 司南窥破 / 凛然示警`）与 24 条 100% 简体中文山海百晓词条；在 `core/AssetLoader.js` 实装 `ChapterPackLoader`（第 7–11 关 `pkg_ch2_beiming`、第 12–15 关 `pkg_ch3_kunlun` 提前 1 关后台静默预载，未就绪走 Canvas 剪影零白屏兜底）。
- **UI 防撞、合规文案与掉率公示锁**：全仓清零血腥禁敏词与裸转义多行按钮字符串；紧凑战斗态秦烈战吼气泡固定在左侧技能栈上方 `warcryTopY`（与换箭钮 0 重叠）；`renderToastOverlay` 严格按弹窗态沉底、猎场态中景悬浮、营地态避让胶囊分层；`LootLockerCeremony.js` 坚持唯一【尽数收入行囊】按钮并与铁匠铺同步提供 `？` 品质掉率公示表。

### 2.2 P1 · `:18090` 右屏伴侣调试壳升级（零包体污染）
- 严格隔离于 `tools/web_preview/companion_shell.js` 与 `tools/serve_web_preview.py`（已被 `packOptions.ignore` 排除）：
  - `window.load` 后延后挂载 `/api/dev/sse_watch` 源码保存自动热刷新（无头自动化浏览器自动静默防阻塞）；
  - `window.__shanhaiTeleport(sceneId)` 支持 `camp`、`qiankun_stash`、`prologue_sunbow`、`stage2_frost`、`loot_locker`、`su_guide`、`desperate_rescue`、`defeat_settlement` 场景锚点 `sessionStorage` 记忆直达；
  - 支持右上角 `(291,51)-(378,83)` 微信胶囊红框显隐开关、画布点按复制逻辑坐标 JSON 与 `window.__shanhaiCopyErrorsJson()`。

### 2.3 P2 · V1.0 30 关波浪难度与护肝刷宝闭环校准
- **体量与抗性收口**：锁定凡尘 1–15 关 / 凶兽 16–30 关 / 10 层通天塔 / `攻·防·法` 3×3 共 9 个核心武艺心法，废除 100% 物理免疫，双防全抗硬上限 `<=60%` 并保留火克冰/冰断蓄力/破甲克岩正向克制。
- **等比例锁血防白嫖**：`SaveContract.js`（`equipFromBag` / `unequipSlot` / `equipFromQiankunStash`）与 `AutoEquipSystem.applyAutoBestEquip` 换装改变最大气血时，严格执行 `Math.round((hp / oldMaxHp) * newMaxHp)` 等比例锁血。
- **波次压力校准 (`tools/wave_pressure_calibrator.py --strict`)**：锁死 25s 射日神弓序章（25% 锁血保底 + 赠【射日神弓残片·壹】）、第 2 关寒霜王削峰（常态 2 / 狂暴 3 冰球 + `0.65s` 地面预警）、进场基础箭壶 `48` 支（处于 `46–50` 靶心），1–30 关严格交替 14 个卡点关（`P_wave 0.88~0.96`）与 16 个喘息关（`P_wave 0.62~0.72`），零连续高压卡点。

### 2.4 P3 · 高 ARPU 对症救场、双态风控与我的小程序召回
- **对症后悔药三选一 + 问灵使破招**：战败绝境弹窗按致死原因自动推荐【金钟护体】（满血+3秒金钟无敌+震晕首领）、【五连追魂】（半血+五连金箭爆发）或【破甲满壶】（补满 48 羽箭+20 破甲神箭），右上角【问灵使破招】直跳苏九黎对应首领破招词条；新号赠送唯一 **1 张免费救急券**（消费后永不自动恢复）。
- **广告双态风控锁**：开局前 60 秒与前 15 关零开屏零插屏；未配置正式 `adUnitId` 时保持 `noAdFallbackMode: 'free'`（展示「限时免费救援」保微信审包零报错）；一旦配置正式 `adUnitId` 自动切入 `strict` 模式，`ad.onError` 每日最多兜底 1 次（超出仅允许核销救急券，彻底封堵断网无限刷奖）。
- **次留召回钩子**：首通第 3 关结算顶栏与营地顶栏接入【添加到我的小程序】指引弹窗，发放一次性珍品神兵 +【射日神弓残片·贰】+ 180 猎金，并配套每日固定词缀挑战关。

---

## 3. 原位只读 Codex 审计与六道门禁实测矩阵

- **Codex 只读审计结论**：在 `feat/v2.0-diablo-online` 原位执行 `codex exec --sandbox read-only`，**0 项 P0 缺陷**；唯一捕获的 1 项 P1 影子存档缺口（`SaveContract.js` 每日词缀挑战通关标记未写入 `recallShadow`）已当场修补闭环并补齐防重刷回归单测。

| 门禁序号 | 验证脚本 / 命令 | 实测结果 | 核心量化证据 |
| :--- | :--- | :--- | :--- |
| ① 单元测试矩阵 | 全套 6 组 Node 测试套件 | **PASS** | `20/20`、`10/10`、`5/5`、`4/4`、`9/9`、`5/5` 全绿 |
| ② 微信隐私扫描 | `python -B tools/scan_wx_privacy_api.py` | **PASS** | `auditPassed: true`，扫描 41 文件 / 34 合规接口，0 未声明调用 |
| ③ 微信发版总门禁 | `python -B tools/gate_deploy_ready.py` | **PASS** | `all_passed: true`，主包 **`2379.48 KB`**（余量 `180.52 KB`），7 表强一致 |
| ④ 画布贴图与波次门禁 | `canvas_asset_gate.py` & `wave_pressure_calibrator.py --strict` | **PASS** | `39/39` 贴图核验通过，开局箭壶 `48` 支，14 卡点 / 16 喘息严格交替 |
| ⑤ `:18090` 浏览器冒烟 | `python -B tools/smoke_web_preview.py --phase mvp` | **PASS** | `consoleErrors=0`、`pageErrors=0`、`englishViolations=0`（484 条纯中文）、30 连点音频 `7/10`、`375x667` 矮屏单屏零遮挡 |
| ⑥ 状态与回执归档 | `operations/STATE.md` & `v1_deploy_ready.receipt.json` | **PASS** | 状态账本、发版回执、画布回执与波次校准回执已全量落盘同步 |
