# 《山海猎魂录》v2.0.0 运维与研发状态基线（STATE）

- **项目仓库**：`shanhai-archery-miniapp`（`H:/Projects/wechat-miniapps/shanhai-archery-miniapp`）
- **首版提审不可变基线标签**：`v1.1.0-audit-ready`（对应 `master` 分支提交 `55cc870`，纯净提审主包 `1.756 MB`）
- **当前活跃开发分支**：`feat/v2.0-diablo-online`（v2.0 暗黑三周目养成 × 四大副业闭环 × 五幕宿命剧本 × 轻联机周种子底座）
- **发布版本**：`v2.0.0`（微信小游戏 `compileType: "game"`，提审纯净模式 `AUDIT_SAFE_MODE: true`，联机热配安全回退模式 `ONLINE_MODE: true`）
- **更新时间**：`2026-11-26T17:30:00+08:00`
- **当前门禁阶段**：v2.0 全套引擎、剧本与四大自动化验收脚本全绿（等待人工于 `project.config.json` 填入专用小游戏 AppID 后上传提审）

---

## 1. v2.0 终检包体与分包度量（与正式回执一致）

| 指标 | 实测值 | 红线要求 | 状态 |
| :--- | :--- | :--- | :--- |
| 主包净体积（Main Package） | **1.956 MB**（`2003.15 KB`，61 文件） | `<= 2.5 MB`（稳控 `< 2.0 MB`） | PASS |
| 分包 `pkg_art_hd` | **1.723 MB**（`1764.77 KB`，29 文件） | 独立按需加载（零新增大图） | PASS |
| 分包 `pkg_audio` | **0.999 MB**（`1023.47 KB`，10 文件） | 独立按需加载 | PASS |
| 全包总计（主包 + 双分包） | **4.679 MB** | `<= 30.0 MB` | PASS |
| 运行时唯一数据源 `data/DataBundle.js` | **126,619 bytes**（纳管 7 张 JSON 源表深度强一致） | 原始 `data/*.json` 已排除 | PASS |
| `packOptions.ignore` 排除清单 | 已完整包含 `.agents/**`、`operations/**`、`governance/**`、`tools/**`、`docs/**`、`assets_source/**`、`raw_art/**`、`data/*.json`、`*.md` | 严禁打入运维/工具/原始 JSON | PASS |

---

## 2. v2.0 核心系统落盘清单

1. **暗黑 2 式三周目成长与四维自由加点 (`core/CharacterProgression.js` + `core/SaveContract.js` + `core/Ballistics.js`)**
   - 修行 `1–60` 重三段平滑经验曲线 + `60` 重封顶「封圣巅峰印记」（每 `10,000` 历练 `+1%` 寻宝吉运，上限 `+30%`）。
   - 三周目境界门禁与抗性惩罚：凡尘境（1–20 重，0%）→ 凶兽境（21–40 重，-25% 全抗 + 精英单词缀）→ 荒神境（41–60 重，-50% 全抗 + 精英双词缀 +「躯干玄甲」80% 非要害物理减伤）。
   - 四维基础属性自由加点（臂力/身法/根骨/神识），每重 +5 潜能点，古宝穿戴门槛校验（后羿落日弓臂力85、昆仑寒霜弩神识80、百步穿杨壶身法90、青丘九尾佩神识75），【洗髓易筋丹】100% 无损守恒退点 + 未达标已穿戴古宝标红暂封且不吞装备；潜能守恒不变量纳入 FNV-1a + Murmur3Mix 签名与 `shanhai_save_shadow_v1` 影子防篡改。
2. **四大营地休闲副业 × 主线战力咬合 (`core/CampProfessions.js` + `data/professions_v2.json`)**
   - 古渡垂钓（碧波溜鱼条 2.5s 绿区起竿 -> 灵鱼 + 伴生灵珠直入护身符专袋 + 写入 `guofeng_matrix_save_v1`）、灵脉挖矿（40s 九宫裂隙光圈暴击 + 震山石鼠扣 3s -> 20/40/60 重阶梯宝弓 / 破甲陨铁箭簇 / 不周陨铁重铸词条）、御膳烹饪（文武黄金温区颠勺 -> 3 局 +25%~+45% 全抗与临时气血 + 4 道名菜首尝极品永久 +10 气血幂等防刷）、本草炼金（八卦丹炉寒热四转 -> 赤焰/寒霜/惊雷涂矢膏 100% 击穿躯干玄甲 + 太虚紫金丹猎场腰带瞬回 60% 气血内力 + 洗髓易筋丹）。
   - 每日 90 秒休闲靶场「百步穿杨·射柳戏」与「今日山海三签 → 守山日俸匣」3 分钟活跃闭环；全部计时器采用 `Date.now()` 真实时间差驱动并在 `wx.onHide` / `wx.onShow` 安全挂起与恢复。
3. **五幕 15 主线宿命剧本与九杰证言 (`data/quests_5acts.json` + `core/QuestEngine.js`)**
   - 完整围绕「苍梧子之谜」编写五幕 15 主线任务（每节点 3 句冷峻克制古风对白 + 2 个纯点选分支，单句均 `<= 32` 字，零英文零敏感词）及 9 位驻守名士 3 阶段碎片证言。
   - 严格幂等发放暗黑式永久奖励（累计 +15 自由潜能、金雕霜心 +20 永久气血、百草辟邪 +10% 永久全抗、九尾窥天 +15% 永久寻宝与通天塔劫度契约、玄火破妄涂矢箭数 +25%、天柱封圣暗金流光动态称号【山海封圣·守山神羿】）。
4. **通天塔「不周劫数 1–10 劫」、轻联机周种子与微信隐私自审 (`core/TowerController.js` + `core/OnlineSeedSync.js` + `tools/scan_wx_privacy_api.py`)**
   - 通天塔新增劫度契约（朔风乱流 / 幻影迷踪三段 80%/55%/30% 分身 / 玄甲护体）与劫数掉宝加权。
   - `OnlineSeedSync.js` 支持远程热配拉取与 UTC 自然周确定性种子零报错静默回退，开放数据域仅上报 `{ maxLevel, maxTowerFloor, maxJieDu, weeklyBestScore }`。
   - 隐私静态扫描清单落盘至 `operations/manifests/wx_privacy_api_audit.json`（扫描 25 个运行源码文件，共 34 个合规 `wx.*` 接口，`forbiddenPrivacyHits: []`，`undeclaredApiHits: []`，`AdManager.js` 真机无假广告倒计时弹窗校验全绿）。

---

## 3. 五大自动化验证测试全绿记录

1. **存档契约与 L1–L5 防作弊单测 (`node tools/test_anticheat_save_contract.js`)**：**6/6 PASS**（5C-1/5C-2/5C-3/L1–L5/v1.0.2 迁移与矩阵兼容/真机无广告位安全降级）。
2. **v2.0 暗黑养成与剧本副业专项单测 (`node tools/test_v2_diablo_systems.js`)**：**5/5 PASS**（1–60 重潜能穿装洗点防篡改、三周目抗性与躯干玄甲元素破防、四大副业与射柳三签、五幕 15 任务字数合规与永久奖励防重领、v1.1.0 迁移与通天塔劫度/周种子）。
3. **微信隐私接口静态扫描 (`python tools/scan_wx_privacy_api.py`)**：**`auditPassed: true`**（25 文件、34 个合规 `wx.*` 接口、0 违规隐私调用、AdManager 真机安全守卫 3/3 PASS）。
4. **无头浏览器全链路 Playwright 冒烟 (`PYTHONIOENCODING=utf-8 python -B tools/smoke_web_preview.py`)**：**`smokePassed: true`**（`consoleErrors: 0`、`pageErrors: 0`、`failedRequests: 0`、`imagesLoaded: 54/54`，375×667 与 390×844 双画幅潜能加点抽屉、主线对白点选、四大副业交互、射柳戏、今日三签、通天塔劫数面板、双生巴尔与 6 项防作弊全绿）。
5. **微信发版门禁终检 (`PYTHONIOENCODING=utf-8 python -B tools/gate_deploy_ready.py`)**：**`all_passed: true`**（6/6 全绿、`parityTablesVerified: 7`、主包 `1.956 MB < 2.5 MB`，正式回执落盘于 `operations/receipts/v1_deploy_ready.receipt.json`）。

---

## 4. 待人工提审门禁项

1. **微信小游戏 AppID 替换（P0）**：上传前将 `project.config.json` 中 `"appid": "touristappid"` 替换为《山海猎魂录》正式小游戏 AppID。
2. **GBrain 远端同步状态**：见本轮终端实测回执（若本机已注入 `GBRAIN_WRITER_PI_AGENT` 则已自动同步 `projects/shanhai-archery/state`）。
