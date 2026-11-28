# 《山海猎魂录》暗黑正统心流改造与全量验收报告

- **验收时间**：`2026-11-28 02:49`
- **验收环境**：本地 `:18090` 真代码预览台（Chromium Headless CDP）+ Node.js 全量 7 套单元测试
- **总体结论**：**PASS**（主包 **`2.453 MB` (`2512.26 KB`) < 2.50 MB**，`:18090` **0 Console / 0 Page / 0 HTTP 报错**，战斗左下角 **0 px 重叠**，7/7 单测全绿）

---

## 1. 四大核心改造清单

### 1.1 战败空箱子 Bug 根治 & 暗黑风「力竭归营激励结算幕」
- **硬门禁拦截**：在 `core/HuntController.js` (`concludeRound`) 与 `game.js` (`onConcluded` / `openLootLockerOverlay`) 双层封堵：凡战斗失败（`playerHp <= 0` 气血归零、`arrowsLeft <= 0` 箭尽未破关、`timeLeft <= 0` 超时未破关）或战利品总数为 `0`，严禁弹出空「通关秘匣 · 秘窟丰收」且绝不触发 `chest_open` 音效。
- **专属暗黑激励幕 (`defeatSettlement`)**：
  - 合规暗黑国风主标题：`气血枯竭 · 重创归营`
  - 激励副标题：`胜败乃猎魂常事，且返青松营地调息淬炼，卷土重来！`
  - **【差一点过关激励复盘】**：进度条与百分比精准显示本局已削去首领/波次气血比例（如 `78%`），按致败原因动态给出破招/护甲/箭囊短板提示。
  - **【保底猎获保留】**：完整保留本局已打落的基础碎铁与兽肉，不足时保底补足 `基础碎铁×2`、`山猪肉×1`（已安全入囊），贯通药圃煲汤与铁匠铺淬炼闭环。
  - **双出口按钮**：主按钮 `魂归青松营地` + 快捷入口 `前往铁匠铺淬炼`。

### 1.2 残血 25% 归营 + 时间戳自然回血 + 药圃沈清茗医馆闭环
- **时间戳回血 (`core/SaveContract.js`)**：
  - 新增 `save.campHealth` (`hp`, `wounded`, `lastRegenAtMs`) 与 `getCampHealthSnapshot` / `applyDefeatWoundedState` / `healCampByAcupuncture` / `brewCampVitalitySoup`。
  - 战败归营后主角气血设为最大气血 **25%**（重创态），基于真实时间戳 `lastRegenAtMs` 按 **1.8% 最大气血/秒** 实时跳动回升（约 **42 秒**自然回满）；未回满直接点击出猎时，`HuntController.startAct/startTower` 以当前实时气血入场。
- **营地 UI 与药圃高亮 (`game.js`)**：
  - 营地状态条下方新增实时跳动的气血调息栏（重创时脉冲显示 `重创调息中 · XX秒`，点击直达药圃），同时微调间距确保 `390×844` 与 `375×667` 均保持 `fitsSingleScreen = true`。
  - 残血期间底部【药圃】建筑高亮翠金边框并展示 `可调息` 角标。
- **药圃司巫·沈清茗医馆治愈交互 (`drawHerbariumModal` + `core/CharacterProgression.js`)**：
  - **请司巫施针调息（免费）**：播放翠金扩散光环+28枚治疗粒子与 `AudioManager.playLayeredSfx('herb_heal')`，瞬间回满 100% 气血并清除重创态。
  - **熬制固本灵汤（消耗山猪肉/鹿肉×1）**：瞬满气血并注入 `nextRoundBuff.tempMaxHpPct = 0.15`，下一局出猎护体气血上限提升 **+15%**（如 `148 -> 170`），并在战斗生存底座显示 `汤 · 固本+15%` 徽标。

### 1.3 人物表情系统零穿帮重构 + 战斗 HUD 排版修复 + 暗黑流光血/灵球
- **零穿帮整图状态切换 (`tools/build_hearthstone_portraits.py` + `pkg_loot/HearthstonePortraitSystem.js`)**：
  - 物理删除旧版局部矩形贴片 `hero_qin_patches_4x1.webp` 与 `guide_shen_patches_3x1.webp`；移除 `faceRoiNorm` 矩形覆写、`headSplitYRatio` 头肩横切阴影缝及 `sweepX/sweepY` 游走白圆斑（彻底根除秦烈人中黑线、耳侧白圆斑及沈清茗锁骨横切缝）。
  - 物理移除脱离玩法的 `portraitShowcase` 测试表情预览弹窗与预览台 `btn-preview-hero-portrait` 按钮。
  - 在 `pkg_loot/images/portraits/` 产出 6 张零主包占用整图立绘（总计 `96.39 KB`）：`hero_qin_master.webp`、`hero_qin_focus.webp`、`hero_qin_grit.webp`、`hero_cutin_eyes.webp`、`guide_shen_master.webp`、`guide_shen_solemn.webp`。
- **秦烈战斗实时情景驱动**：
  - 气血 > 60% 常态切 `idle`（沉稳青铜框）；拉满弓（`chargeRatio >= 0.72`）或按住凝神屏息切 `focus`（满弦怒目 + 金焰边框与火星）；受击 `0.8s` 或气血 `< 30%` 切 `grit`（咬牙重创 + 暗红裂纹脉动）；打出「重甲粉碎」或「破敌首领」后 `1.2s` 切 `warcry` 高光战吼气泡（`重甲粉碎！` / `破敌夺魁！`）。
- **司巫·沈清茗双实战情景驱动**：
  - 战斗中首次跌破 30% 残血或首领进入蓄力大招前摇时，右上安全区滑出 `1.5s` 不挡准星半透明破招传音条（`solemn` 凝重嘱托整图态）。
  - 营地药圃内治疗前显示 `solemn` 关切态，施针或煲汤满血后瞬间切换 `idle` 温润展颜态。
- **战斗左下排版零重叠修复 & 暗黑流光血/灵球 (`game.js` + `core/HuntingRenderer.js`)**：
  - 重排战斗左下区域：秦烈实时情景头像锚定左下底角 (`x=10, y=safeFloorY-68, w=60, h=68`)，右侧紧邻紧凑内力/破甲盒与【换箭】钮；上方严密分层排布 `[平射][技一][技二]` 与 `侠客援手补箭` / `收队结算` / `紫金丹`，在 `390×844` 与 `375×667` 均通过全对矩形交叠检查（**0 px 重叠**）。
  - 气血条两侧「血 / 灵」升级为 18px 暗黑风玻璃灵球：青铜凹槽底座、双层动态正弦液面波纹、弯月面高光、液内上浮微气泡、斜角玻璃反光月牙及残血脉冲光晕。

---

## 2. 精确体积预算核验（`project.config.json` 规则）

| 包体 | 文件数 | 精确字节数 | 精确 KB | 精确 MB | 门禁结果 |
| :--- | ---: | ---: | ---: | ---: | :--- |
| **主包 (`main`)** | 70 | 2,572,551 | **2512.26 KB** | **2.4534 MB** | **PASS**（`< 2.50 MB`，余量 `47.74 KB`） |
| 分包 `subpackages/pkg_art_hd` | 36 | 2,287,381 | 2233.77 KB | 2.1814 MB | PASS |
| 分包 `subpackages/pkg_audio` | 10 | 1,048,034 | 1023.47 KB | 0.9995 MB | PASS |
| 分包 `pkg_tavern` | 19 | 455,413 | 444.74 KB | 0.4343 MB | PASS |
| 分包 `pkg_loot` | 12 | 325,851 | 318.21 KB | 0.3108 MB | PASS |
| **总计** | 147 | 6,689,230 | 6532.45 KB | **6.3793 MB** | **PASS**（`<= 30.0 MB`） |

---

## 3. 自动化测试与 `:18090` 实机验收矩阵

| 验收项 | 执行命令 / 探测 | 结果 | 关键证据 |
| :--- | :--- | :--- | :--- |
| 新增专项回归单测 | `node tools/test_diablo_defeat_heal_portrait_v2.js` | **3/3 PASS** | 战败防空箱、0战利品硬拦、25%残血与1.8%/s回血、施针/固本灵汤+15%、390×844 & 375×667 零重叠 |
| 融合升级与立绘单测 | `node tools/test_shanhai_fusion_upgrade.js` | **20/20 PASS** | 6张整图立绘落盘、旧贴片清除、无 `renderShowcaseOverlay`、1.5s传音与0.85s眼神Cut-in |
| 防刷存档契约 | `node tools/test_anticheat_save_contract.js` | **9/9 PASS** | `campHealth` 字段无缝兼容双槽备份与影子防篡改校验 |
| V2 暗黑系统 / V1.1 酒肆 / VFX / 近战 | 其余 4 套核心测试脚本 | **全部 PASS** | 0 回归破坏 |
| `:18090` 实时浏览器验收 | `python tools/verify_18090_diablo_overhaul.py` | **PASS** | `consoleErrors=0`, `pageErrors=0`, `badResponses=0`, 6/6 整图 WebP `200 OK`, 2.2s 真实时钟回血 `+10.17 HP`, 固本灵汤 `148 -> 170 (+15%)`, `hudOverlapCount=0` |

---

## 4. `:18090` 实测截图归档清单

1. **战败力竭归营激励页**：
   - `H:\Projects\wechat-miniapps\shanhai-archery-miniapp\tools\web_preview\_smoke_shots\verify_01_defeat_settlement.png`
2. **营地残血跳动恢复与药圃沈清茗施针/煲汤页**：
   - `H:\Projects\wechat-miniapps\shanhai-archery-miniapp\tools\web_preview\_smoke_shots\verify_02a_camp_wounded_regen.png`
   - `H:\Projects\wechat-miniapps\shanhai-archery-miniapp\tools\web_preview\_smoke_shots\verify_02b_herbarium_shen_solemn.png`
   - `H:\Projects\wechat-miniapps\shanhai-archery-miniapp\tools\web_preview\_smoke_shots\verify_02c_herbarium_shen_healed_soup.png`
3. **修复遮挡与黑线后的战斗实时情景头像与流光血灵球**：
   - `H:\Projects\wechat-miniapps\shanhai-archery-miniapp\tools\web_preview\_smoke_shots\verify_03a_combat_focus_refill_orbs.png`
   - `H:\Projects\wechat-miniapps\shanhai-archery-miniapp\tools\web_preview\_smoke_shots\verify_03b_combat_warcry_shen_whisper.png`
   - `H:\Projects\wechat-miniapps\shanhai-archery-miniapp\tools\web_preview\_smoke_shots\verify_03c_combat_grit_lowhp.png`
