# 《山海猎魂录》v1.0.0 手机竖屏 UI 深度优化正式设计规格书（方案 B）

> **文档状态**：待用户确认（Design Spec — 审批通过前严禁修改业务代码）  
> **基准版本**：`v1.0.0`（Git 基准：`0a1016c`；主包基线：`571.37 KB` / 门禁上限 `590 KB`）  
> **目标形态**：微信小程序 9:16 竖屏沉浸式形态（同时保证纯 JS 布局算子可零改动复用至微信小游戏壳）  
> **合规红线**：零全局 MCP / H 盘落盘 / 零触碰本机浏览器端口 / 国内直连去代理 / 零违规生图 / 个人主体零 UGC 零英文零敏感词

---

## 1. 设计意图与现状痛点（Intent & Why）

当前 v1.0.0 已闭环核心射猎玩法、暗黑 2 寻宝体系与 60 FPS 渲染，但在真实手机竖屏（320px～430px 宽度、刘海屏/灵动岛/全面屏手势条）体验中存在 6 类结构性 UI 痛点：

1. **顶部「大黑头」与窄屏胶囊碰撞风险**：当前 `.camp-screen` 与 `.hunt-hud-top` 统一使用 `padding-top: {{safeTop}}px`（`menuRect.bottom + 8`），顶部空出 88～96px 死区；若直接上提对齐胶囊，现有两行标题 + 宽文本胶囊按钮（`音效开`、`指南`）在 320～375px 机型必然与微信原生右上角胶囊碰撞或截断《山海猎魂录》。
2. **营地首屏折叠过深、缺乏全局状态外显**：当前顶部栏 + 双行资源条 + 含长简介与双行封印提示的主角卡 + 难度条合计占据 420～470px，小屏首屏仅露 2～4 张建筑卡；且建筑待办（茶韵/药露/解兽/行囊将满）缺少视觉引导，已生效的「茶韵增益」与「护身符状态」在猎场不可见。
3. **居中弹窗不符合单手操作热区，且三大营地小游戏存在滚动抖动与热区偏小**：当前二级面板为屏幕居中 `.modal-card`（`max-height: 82vh`）；「庖丁解兽」气门节点当前高度仅约 48rpx（远低于 44px 防误触标准），「文武煎茶」三键拥挤于单行，连点时容易误滑 `<scroll-view>`。
4. **猎场 HUD 多处硬编码像素叠压**：实测现存 7 处固定像素偏移（`index.js` 中风向标 `safeTop + 42`、`index.wxss` 中首领血条 `margin-top: 58rpx`、`index.wxml` 中侠客横幅 `safeTop + 74`、底部 `bottom: 34rpx / 168rpx`、`HuntingRenderer.js` 猎弓 `h - 54`、`Ballistics.js` `minY / maxY / bowOriginY`），多状态并存或全面屏下会互相叠压或贴底撞击 Home 条。
5. **真机切后台体验缺口**：当前 `onHide()` 挂起主循环，`onShow()` 直接恢复战斗计时，玩家切回微信瞬间容易被首领突袭；同时【音】静音图标与 `AudioManager.isMuted()` 缺少 `onShow` 强制同步。
6. **结算抽屉底部扩展位未预留**：当前胜负结算抽屉底部紧贴边缘，日后在非提审纯净模式下若需挂载底部结算槽位，将被迫二次调整【返回营地】防误触间距。

---

## 2. 目标、非目标与反目标（Goals / Non-Goals / Anti-Goals）

### 2.1 目标（Goals）
- 落地**方案 B**：营地紧凑单手布局（顶部胶囊平齐 + 压缩主角卡 + 全局增益常驻条 + 建筑待办点标 + 底部拇指区常驻出猎 CTA）+ 统一底部抽屉（Bottom Sheet）+ 猎场全动态 Y 轴流式 HUD。
- 100% 锁死下文 **第 4 节全部 6 条硬性约束**，并把可量化指标写入 `tools/gate_deploy_ready.py` 自动化门禁单测。
- 严守主包瘦身门禁（净体积 `<= 590 KB`，目标 `<= 585 KB`，本轮代码净增量控制在 `<= +14 KB`）。
- 保持猎场 60 FPS 零 GC 铁律，所有布局算子仅在初始化及显隐状态跳变时重算并缓存，绝不在帧循环内分配临时对象。

### 2.2 非目标（Non-Goals）
- 不修改战斗数值公式、暗黑 2 掉率曲线、羁绊数值或 `data/*.json` 文案数据内容。
- 不引入任何第三方 UI 组件库或新增图片/音频资源（维持零额外二进制包体开销）。
- 不修改 `AUDIT_SAFE_MODE: true` 与 `ENABLE_CLOUD_CDN: false` 首版提审默认开关。

### 2.3 反目标（Anti-Goals）
- 严禁在猎场 WXML/WXSS/Canvas 中保留或新增任何固定像素硬编码叠压偏移。
- 严禁在玩家可见文本或含中文 JS 字面量中引入任何英文字母（如 `ATK`、`MF`、`HP`、`HUD`、`px`、`ON/OFF` 等）。
- 严禁破坏既有 Round-2 门禁契约（在途羽箭托管、文武煎茶原子结算、行囊软上限、奇遇 Buff 保留、DataBundle 同源一致）。

---

## 3. 架构方案对比与选型结论（Approaches）

| 维度 | 方案 A：轻量边距修补 | **方案 B：单手紧凑营地 + Bottom Sheet + 纯 JS 布局算子（已选定）** | 方案 C：营地全 Canvas 重写 |
|---|---|---|---|
| 顶部胶囊与窄屏适配 | 仅加宽右侧留白，仍保留大黑头或挤占标题 | 顶栏精准对齐 `menuRect.top/height` + 紧凑国风圆图标，彻底消除大黑头且 320px 零截断 | 需自研全部排版与滚动惯性 |
| 单手操作与小游戏防抖 | 沿用居中弹窗，单手拇指够不着且易误滑 | 全部二级面板统一 80vh 底部抽屉，小游戏进行态锁滚锁遮罩，高频热区 `>= 88rpx (44px)` | 开发成本极高，易引入触控回归 |
| 猎场与双端复用 | 局部调 WXSS 魔数，小游戏壳无法复用 | 全部安全区与猎场 Y 轴流式坐标收拢至 `PlatformAdapter.js`，小程序/小游戏直接共享 | 迁移成本高，包体与回归风险大 |
| 门禁与包体风险 | 低，但无法根治首屏折叠与叠压 | **可控（净增 <= 14 KB），完整守住 590 KB 与全部 9 词条/零英文门禁** | 高，容易误伤 WXML 词条门禁 |

**选型结论**：采用**方案 B**，以最小且高内聚的改动同时解决真机单手手感、窄屏防撞、猎场零叠压、小游戏防抖与未来双端/结算位扩展。

---

## 4. 六条锁定硬性约束详细规格（The 6 Locked Hard Constraints）

---

### 约束 1：窄屏胶囊绝对防撞与提审合规

#### 1.1 顶栏几何对齐规则（营地 & 猎场统一）
- 顶部外边距：`padding-top: {{layout.topbarTop}}px`，严格等于 `menuRect.top`（兜底 `statusBarHeight + 4`）。
- 顶栏内容行高：`height: {{layout.topbarHeight}}px`，严格等于 `menuRect.height`（通常为 `32px`，兜底 `32px`）。
- 右侧胶囊避让：`padding-right: {{layout.capsuleRightReserve}}px`，公式严格锁死为：
  ```js
  capsuleRightReserve = Math.ceil(windowWidth - menuRect.left + 10)
  ```
  （当运行环境无 `wx.getMenuButtonBoundingClientRect` 或返回非法值时，按标准胶囊宽 87px + 右边距 10px + 安全间隙 10px 兜底为 `107px`）。
- 左侧留白：`10px`（窄屏 `windowWidth <= 340`）/ `12px`（常规屏）。
- 取消原 `.brand-sub`（「青松村营地 · 大荒射猎」）占高行，使顶栏严格保持单行与微信胶囊水平中线齐平。

#### 1.2 紧凑国风圆图标与 `>= 80rpx` 触控热区设计
- 将原宽文本按钮【音效开/静音中】【指南】改造为两枚紧凑国风圆印图标：
  - **触控热区容器** `.topbar-icon-hit`：`width: 80rpx; height: 80rpx; display: flex; align-items: center; justify-content: center; flex-shrink: 0;`（热区严格 `>= 80rpx × 80rpx`）。
  - **视觉圆印本体** `.topbar-icon-seal`：`width: 56rpx; height: 56rpx; border-radius: 50%;`（在 375px 下约 `28px`，视觉完全落在 `32px` 胶囊高度内；外层 `.camp-topbar` 设 `overflow: visible; align-items: center;`，热区上下仅各对称外延 4px，不侵入系统状态栏且不撑高布局）。
  - **图标文案与状态区分（100% 纯中文）**：
    - 音效键：开启态显示单字 `音`（暖金描边 + 微亮金底）；静音态显示单字 `静`（灰青描边 + CSS 对角斜杠 `.seal-muted-slash`，视觉反差明确）。
    - 指南键：显示紧凑双字 `指南`（`font-size: 18rpx; line-height: 1; letter-spacing: 0;` 居中落于 56rpx 圆印内，清晰可辨）。

#### 1.3 320px～375px 真机《山海猎魂录》零截断数学证明
- 严格保留门禁必需原标签：`<text class="brand-title">《山海猎魂录》</text>`，强制 `white-space: nowrap; flex-shrink: 0;`，严禁出现版本号。

| 屏幕宽度 | `1rpx` 换算 | `capsuleRightReserve` | 左留白 | 胶囊左侧可用净宽 | 两枚 80rpx 图标 + 4rpx 间距 | 标题字号 & 实占宽（7字） | 富裕安全余量 |
|---|---:|---:|---:|---:|---:|---:|---:|
| **320px** (SE1/极窄机) | 0.427px | ~107px | 10px | **203px** | `34.1×2 + 1.7 = 70px` | `32rpx`(13.65px) × 7 + 字距 ≈ **98px** | **+35px（零截断）** |
| **360px** (主流窄安卓) | 0.480px | ~105px | 12px | **243px** | `38.4×2 + 2.0 = 79px` | `34rpx`(16.32px) × 7 + 字距 ≈ **117px** | **+47px（零截断）** |
| **375px** (SE2/mini) | 0.500px | ~104px | 12px | **259px** | `40.0×2 + 2.0 = 82px` | `34rpx`(17.00px) × 7 + 字距 ≈ **122px** | **+55px（零截断）** |

- **猎场顶栏胶囊防撞同步**：猎场第 0 层（与胶囊平齐）同样施加 `padding-right: {{layout.capsuleRightReserve}}px`，仅放置轻量单行三控件：`[回村]`（`>=80rpx` 触控区）+ `[剩余 60.0秒]` 核心倒计时胶囊 + `[暂歇]`/`[音]` 圆图标（320px 实占 `<= 186px < 203px`），将关卡名、积分、`野味×2` 与茶韵/灵符状态移至胶囊下方全宽第 1 层副条，彻底杜绝猎场顶栏撞胶囊。

---

### 约束 2：手机系统状态栏反差、全局增益常驻外显与真机生命周期状态同步

#### 2.1 系统状态栏（时间 / 电量 / 信号）白色前景三重锁死
取消顶部「大黑头」后，通过三层保险确保深色营地与三境猎场背景下的白色状态栏高反差清晰可读：
1. **静态配置双重锁定**：`app.json` 与 `pages/index/index.json` 均显式声明：
   ```json
   "navigationBarTextStyle": "white",
   "navigationBarBackgroundColor": "#0c0f14",
   "backgroundColor": "#0c0f14",
   "backgroundColorTop": "#0c0f14",
   "backgroundColorBottom": "#0c0f14"
   ```
2. **运行时 API 锁定**：在 `PlatformAdapter.enforceStatusBarStyle()` 中安全调用 `wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: '#0c0f14' })`，并在 `index.js` 的 `onLoad()` 与 `onShow()` 执行，防止系统弹窗/切后台返回后浅色前景色漂移。
3. **顶栏暗幕渐变护航（Status Bar Scrim）**：在营地与猎场顶层叠加 `pointer-events: none` 的顶部暗色渐变遮罩（高度 `{{layout.topbarBottom + 10}}px`，色阶 `rgba(8, 11, 16, 0.84) 0% -> rgba(8, 11, 16, 0.42) 65% -> rgba(8, 11, 16, 0) 100%`），即使未来热插拔较亮雪山背景贴图，白色状态栏图标依然保持高对比度。

#### 2.2 营地建筑卡右上角待办点标（`campBadges`）
在 `refreshCampViewModel()` 中基于真实存档状态纯计算 `campBadges`（零硬编码、零英文）：

| 建筑卡片 | 触发条件（精确判定逻辑） | 右上角点标样式与文案 |
|---|---|---|
| **沈清茗·清风茶馆** (`teahouse`) | `!(save.nextRoundBuff && save.nextRoundBuff.teaName)`（当前无下局茶韵增益，可点茶/煎茶/免费斗茶） | 翠玉亮点 + `可饮茶` |
| **白芷·山林药圃** (`herbarium`) | `Math.floor((Date.now() - (save.herbGarden.lastClaimMs \|\| 0)) / 60000) >= 2`（与 `claimOfflineHerbGarden` 2分钟门槛严格一致） | 翠玉亮点 + `可采露` |
| **山脚杂货铺** (`shop`) | `dissectableList.length > 0`（持有大型野味可执行「庖丁解兽」） | 琥珀亮点 + `可解兽` |
| **随身行囊** (`bag`) | `save.bagEquipment.length >= Math.floor(SaveContract.MAX_BAG_EQUIPMENT * 0.8)`（即 `>= 32 / 40`） | 满 `40` 显示赤红 `已满`；`32~39` 显示琥珀 `将满` |
| *（补充友好点标）* **大荒·山海兽谱** (`bestiary`) | 存在任一 `entry.canPuzzle === true`（未解锁且残卷 `>= 1`） | 淡金点 + `可拼卷` |
| *（补充友好点标）* **护身符专袋** (`charms`) | `save.difficulty !== 'normal'` 且 `save.charms.stash.length >= Math.floor(SaveContract.MAX_CHARM_STASH * 0.8)`（`>= 24 / 30`） | 琥珀点 + `符将满` |

#### 2.3 「茶韵增益」与「护身符状态」营地 + 猎场双端常驻外显
在 `refreshCampViewModel()` 与开局 `onStartHuntAct()` 中统一生成轻量视图对象 `globalBuffHud`：

1. **营地常驻外显条（嵌于紧凑主角卡底行，不新增独立大区块）**：
   - 左胶囊 **茶韵增益**（点击直达 `teahouse` 抽屉）：
     - 生效态：`茶韵·{短名}{余N局}`（翠绿高亮，长茶名自动截断至简明短称，如 `茶韵·云雾毛峰` / `茶韵·松风灵茗(余2局)`）
     - 未生效态：`茶韵·未饮`（淡灰，引导赴茶馆）
   - 右胶囊 **护身符状态**（点击在凶兽/荒神境直达 `charms` 抽屉，在凡尘境轻提示切境解锁）：
     - 生效态（`difficulty !== 'normal'` 且已装备数 `> 0`）：`灵符 {已配}/10 · 寻宝+{charmMF}%`（琥珀金高亮）
     - 凡尘封印态（`difficulty === 'normal'` 且有封印装备或护身符）：`灵符·凡尘封印`（暖灰警示，取代原两行 `.seal-notice` 省出垂直空间）
     - 未佩戴态（`difficulty !== 'normal'` 且已装备数 `=== 0`）：`灵符 0/10`
2. **猎场 HUD 轻量常驻外显（位于第 1 层全宽副条右侧，不遮挡视野）**：
   - **茶韵标签**：仅当本局携带茶韵增益生效时常驻显示紧凑翠绿徽章 `茶韵生效`（或短名 `<= 4` 字），清晰提醒本局享受稳弓/回气/暴击加成。
   - **护身符标签**：
     - 凶兽/荒神境且 `charmMF > 0`：琥珀徽章 `灵符+{{hudBuff.charmMF}}%`；
     - 凡尘境且存在封印灵符/装备：灰金徽章 `灵符封印`；
     - 其余无增益态不渲染占位，保持猎场画布通透。

#### 2.4 真机 `onHide` / `onShow` 猎场自动暂歇态与【音】静音图标真实状态同步
1. **`onHide()` 完整收口**：
   - 保持既有 Round-2 安全机制：置 `_pausedByHide = true`、调用 `pauseHuntLoop()`、强制复位 `aim.isAiming = false`、`aim.focusHeld = false`、`hudFocusActive = false`、清理营地小游戏/斗茶/横幅定时器。
   - **新增**：调用 `AudioManager.stopAll()` 防止切后台残留音效/配乐；若当前处于 `viewMode === 'hunt' && this._combat`，自动置 `this._combat.paused = true` 并更新 `hudHuntPaused: true`（进入**猎场自动暂歇态**）。
2. **`onShow()` 完整恢复与状态同步**：
   - 调用 `PlatformAdapter.enforceStatusBarStyle()` 重锁白色状态栏。
   - **【音】静音图标真实状态同步**：读取 `const realMuted = AudioManager.isMuted()`（以 `AudioManager` 实时状态为准并回写对齐 `this._save.settings.muted`），若 `this.data.muted !== realMuted` 立即 `this.setData({ muted: realMuted })`，确保冷启、切后台、营地/猎场切换后【音/静】图标 100% 反映真实音频开关。
   - 重置 `this.lastTickAt = now`、`this._lastTickMs = now`（严防后台时长引起巨大 `dt` 跳变）。
   - 若处于猎场且 `_combat` 存在：重新挂载 `scheduleNextHuntFrame()`（保持画布正常重绘不黑屏），同时保持 `this._combat.paused === true` 与 `hudHuntPaused: true`，向玩家呈现轻量居中半透明**「猎场已暂歇」**浮卡（非全屏破坏性弹窗），提供 3 枚 `>= 88rpx (44px)` 大热区按钮：
     - **【继续射猎】**（`onResumeHunt`）：重置 `lastTickAt = Date.now()`，置 `st.paused = false`、`hudHuntPaused: false`，无缝续战；
     - **【音 / 静】**（`onToggleMute`）：实时切换并同步静音图标；
     - **【收队回村】**（`onAbortHuntToCamp`）：安全结算回村并幂等归还在途羽箭。
   - 同时支持玩家在猎场顶栏点击紧凑【暂歇】图标主动进入同一暂歇态（`onPauseHuntManual`）。
3. **既有门禁单测协同更新**：同步升级 `tools/gate_deploy_ready.py` 的 #5 生命周期单测，覆盖 `onHide -> hudHuntPaused === true -> onShow 保持暂歇且零黑屏零 dt 跳变 + muted 状态真实同步 -> onResumeHunt -> 正常射箭扣减 inFlightArrows`。

---

### 约束 3：门禁词条零误伤与零英文 / 包体校验

#### 3.1 `gate_deploy_ready.py` 9 个核心国风词条逐一核对表
主角卡紧凑化、建筑卡精简与抽屉重构后，`pages/index/index.wxml` 中以下全部 10 项必检字符串必须 **100% 原字保留**：

| 序号 | 门禁必检字面量 | 保留落点 | 状态 |
|---:|---|---|---|
| 0 | `<text class="brand-title">《山海猎魂录》</text>` | 营地顶栏左侧（原标签一字不改） | 锁死 |
| 1 | `凡尘境` | 营地三档境界切换条第 1 项 | 锁死 |
| 2 | `凶兽境` | 营地三档境界切换条第 2 项 | 锁死 |
| 3 | `荒神境` | 营地三档境界切换条第 3 项 | 锁死 |
| 4 | `郑庖丁` | 山脚杂货铺卡描述 & 杂货铺鲜肉案面板 | 锁死 |
| 5 | `古渡鱼篓` | 江畔渔翁建筑卡标题 & 鱼篓抽屉标题 | 锁死 |
| 6 | `炉火百炼` | 老胡铁匠铺小游戏卡 & 词缀淬炼区 | 锁死 |
| 7 | `庖丁解兽` | 杂货铺鲜肉案解兽小游戏卡 & 入口区 | 锁死 |
| 8 | `文武煎茶` | 清风茶馆煎茶小游戏卡 & 入口区 | 锁死 |
| 9 | `山海兽谱` | 大荒兽谱建筑卡标题 & 兽谱抽屉标题 | 锁死 |

#### 3.2 主角卡紧凑化折叠与纯中文四维简称规范（零英文）
- **长文案折叠**：从营地首页 `.hero-card` 移除 `activeHero.bio`（2～3 行传记介绍）与 `.seal-notice`（2 行封印说明），传记完整保留于「五美五杰名士录」抽屉；点击主角圆印头像可直接打开名士录查看传记。
- **四维属性纯中文双字简称（严禁任何英文字母）**：
  - `总伤害` → **`伤害`**（值：`{{stats.atk}}`）
  - `破甲穿透` → **`破甲`**（值：`{{stats.armorPen}}`）
  - `要害放大` → **`要害`**（值：`+{{stats.weakspotPct}}%`）
  - `寻宝率` → **`寻宝`**（值：`{{save.difficulty === 'normal' ? '封印' : stats.mf + '%'}}`）
- **零英文与零敏感词护栏**：
  - 所有新增 WXML 可见文案、三元表达式分支字面量、以及 `core/` 与 `pages/` 内含中文的 JS 字符串，均**严禁**出现 `[A-Za-z]` 与敏感词（`恶魔`/`地狱`/`屠户`/`流血`/`扣血`/`血量`）。
- **侠客援手横幅既有门禁契约保持**：
  - `.hero-assist-banner` 保持 `pointer-events: none;` 与 `width: 64px; height: 64px;` 圆印头像槽；
  - `outOfArrowsPrompt` 继续独立置于 `hunt-screen` 内，绝不放入 `modal-mask`；
  - `index.js` 保持完整 toast 文案不出现 `.slice(0, 26)`。
- **主包体预算锁死**：当前 `571.37 KB`，门禁红线 `<= 590 KB`；采用**原位替换**重构（不保留废弃居中弹窗冗余样式），控制本轮净增量 `<= +14 KB`（目标总包体 `<= 585 KB`）。

---

### 约束 4：底部抽屉（Bottom Sheet）交互与三大营地小游戏防抖

#### 4.1 底部抽屉通用结构与高度约束
- 全部营地二级面板（新手指南、三境出猎选择、山脚杂货铺、随身行囊、护身符专袋、老胡铁匠铺、清风茶馆、山林药圃、古渡鱼篓、五美五杰名士录、三阶羁绊卷轴、山海兽谱、客栈慰问、名士奇遇、篝火夜话、胜负结算）统一升级为**底部滑出抽屉（Bottom Sheet）**：
  - 遮罩层 `.modal-mask`：`align-items: flex-end; justify-content: center; padding: 0;`，点击遮罩空白处触发 `onTapSheetMask` 关闭抽屉（单手友好）。
  - 抽屉本体 `.modal-card`：
    - `width: 100%;`
    - **`max-height: 80vh;`**（严格不超过 80vh，上方保留至少 20% 营地背景透出）
    - `border-radius: 28rpx 28rpx 0 0;`（仅顶部圆角，底部严密贴合屏幕底边）
    - 顶部内嵌居中拖曳视觉指示条 `.sheet-drag-bar`（`72rpx × 8rpx` 暖金淡条）
    - 抽屉本体绑定 `catchtap="onStopProp"` 阻断向遮罩层冒泡
    - 底部内边距动态绑定 `padding-bottom: {{layout.safeBottom + 10}}px` 完美避让全面屏底部手势条。

#### 4.2 三大实时小游戏进行态双锁定（防滚 + 防遮罩误触关闭）
- 定义统一响应式锁定标志 `sheetMinigameLocked`：
  ```js
  sheetMinigameLocked = Boolean(
    (forgeMinigame && forgeMinigame.active) ||
    (dissectMinigame && dissectMinigame.active) ||
    (teaBrewMinigame && teaBrewMinigame.active)
  )
  ```
- 当 `sheetMinigameLocked === true` 时强制执行以下 4 项防抖锁定：
  1. **锁定抽屉滚动**：抽屉内 `<scroll-view class="modal-body" scroll-y="{{!sheetMinigameLocked}}">` 禁止垂直滚动；且三大实时小游戏卡片（炉火百炼 / 庖丁解兽 / 文武煎茶）在激活时直接渲染于抽屉标题下方的**固定非滚动舞台区**（同时隐藏下方列表 `<scroll-view wx:if="{{!sheetMinigameLocked}}">`），彻底根除「连点时内容已被滚出视口」或「快速连点触发惯性回弹抖动」的问题。
  2. **锁定遮罩误触关闭**：`onTapSheetMask()` 检测到 `this.data.sheetMinigameLocked || this.data.pendingUniqueSalvage || (this.data.teaQuiz && this.data.teaQuiz.active)` 时直接静默返回，绝不误关小游戏或丢失进度。
  3. **锁定底部返回按钮误触**：小游戏进行态时，抽屉底栏【返回营地】切换为置灰锁态提示（`小游戏进行中 · 可点上方一键保底退出`），仅允许玩家通过小游戏内显式的完成动作或【一键跳过/一键快解/一键保底】安全退出结算。
  4. **抽屉总高度复核**：锁定态舞台区紧凑排布，即使在 320×568 极矮屏（`80vh = 454px`）上，标题 + 舞台卡片 + 按钮组总高度 `<= 390px < 454px`，单屏完整呈现无需滚动。

#### 4.3 高频按钮与连点节点热区 `>= 88rpx (44px)` 量化标准
为同时满足 `>= 88rpx` 与窄屏（320px 下 `88rpx = 37.5px < 44px`）物理 `>= 44px`，所有连点节点与高频按钮统一声明 `min-height: 88rpx;` 并通过 CSS 双保底（`min-height: 44px;`——在 375px 下精确等于 `88rpx`，在 320px 下物理仍严格 `>= 44px`）：

- **炉火百炼（`smith`）**：
  - 主操作按钮【看准赤金 · 趁热落锤！】：`min-height: 48px`（96rpx），`flex: 1` 全宽主导热区；
  - 辅助按钮【一键跳过(保底)】：`min-height: 44px`（88rpx），独立次行或右侧明确间距 `16rpx` 防误触。
- **庖丁解兽（`shop`）**：
  - 气门舞台 `.dissect-arena` 高度由原 `220rpx` 扩容至 `height: 340rpx; min-height: 172px;`；
  - 4 枚气门连点节点 `.dissect-node` 扩容至 `min-width: 68px; min-height: 44px; padding: 0 18rpx; display: flex; align-items: center; justify-content: center;`（物理严格 `>= 44px`，375px 下 `>= 88rpx × 136rpx`）；
  - **零重叠验证（沿用 `CampMinigames.js` 原坐标 `24%/30%`、`52%/22%`、`68%/56%`、`36%/64%`，零改动玩法逻辑）**：
    - 375px 宽（舞台约 `330px × 172px`）：节点 1 与节点 2 水平净间隙 `>= 24px`；节点 1 与节点 4 垂直净间隙 `>= 14px`；节点 2 与节点 3 垂直净间隙 `>= 14px`；节点 4 与节点 3 水平净间隙 `>= 38px`，四节点两两零重叠。
    - 320px 宽（舞台约 `288px × 172px`）：节点 1 与节点 2 水平净间隙 `>= 9px`；节点 1/4 与节点 2/3 垂直净间隙均 `>= 14px`，四节点依然两两零重叠。
  - 【一键快解】按钮：`min-height: 44px`（88rpx）。
- **文武煎茶（`teahouse`）**：
  - 拆分为双行防误触排版：
    - 主行双大键并排（`gap: 16rpx`）：【切文火/催武火】与【投茶定汤！】各占 `flex: 1`，均 `min-height: 48px`（96rpx）；
    - 次行单键：【一键保底】`min-height: 44px`（88rpx）。
- **其他高频交互按钮统一达标**：
  - 抽屉底部主返回键 `.return-camp-btn`、营地底部出猎主 CTA、难度切换标签 `.diff-tab`、斗茶选项 `.quiz-opt-btn`、山海兽谱九宫格 `.nine-grid-tile`、主操作 `.action-btn`、暂歇浮卡三按钮：全部 `min-height: 44px`（`>= 88rpx`）。

---

### 约束 5：布局算子统一收拢至 `core/PlatformAdapter.js`（猎场零硬编码叠压）

#### 5.1 新增纯 JS 布局算子 API 契约（零 DOM 依赖，支持 Node 单测直跑与小游戏壳复用）

1. **`getLayoutInsets(overrideInput)`**
   - 读取 `wx.getWindowInfo()`（或 `wx.getSystemInfoSync()`）与 `wx.getMenuButtonBoundingClientRect()`；支持传入 `overrideInput = { windowWidth, windowHeight, pixelRatio, statusBarHeight, menuRect, safeArea }` 供单元测试与小游戏壳直接注入。
   - 返回不可变风格平面对象：
     ```js
     {
       windowWidth,          // 屏幕逻辑宽 (px)
       windowHeight,         // 屏幕逻辑高 (px)
       dpr,                  // clamp(pixelRatio, 1, 2.5)
       statusBarHeight,      // 系统状态栏高 (px)
       menuRect: { top, left, right, bottom, width, height },
       topbarTop,            // === menuRect.top（兜底 statusBarHeight + 4）
       topbarHeight,         // === menuRect.height（兜底 32）
       topbarBottom,         // === topbarTop + topbarHeight
       safeTop,              // === topbarBottom + 8（完全兼容既有字段）
       capsuleRightReserve,  // === Math.ceil(windowWidth - menuRect.left + 10)（兜底 107）
       safeBottom,           // === Math.max(0, windowHeight - safeArea.bottom)（缺省按全面屏启发式兜底）
       screenClass,          // 'narrow' (<=340) | 'compact' (<=375) | 'standard' (>375)
       settlementSlotHeight  // 由 computeSettlementSpacerHeight 计算并挂载
     }
     ```
   - 保持 `getSystemMetrics()` 向后兼容：内部复用 `getLayoutInsets()` 并返回全部原字段 + 新增布局字段。

2. **`computeHuntingHudLayout(insets, stateFlags)`**
   - 输入：`insets`（`getLayoutInsets()` 返回值）、`stateFlags = { hasBoss, hasBanner, hasAssistBanner, hasRefillDock }`。
   - 严格自上而下单调递增流式计算（`gap = 6px`），彻底消除任何图层叠压可能：

   ```text
   Y = 0                  ┌──────────────────────────────────────────────────┐
                          │ [系统状态栏白色前景 + 顶层暗幕渐变]                 │
   topBarTop (=menu.top)  │ [回村] [60.0秒] [暂歇/音]      ┃ 微信原生胶囊 ┃  │  <- padding-right: capsuleRightReserve
   topBarBottom           ├──────────────────────────────────────────────────┤
   subStripTop (+6)       │ 第一境·迷雾深林 · 积分 180   [茶韵生效] [灵符+28%] │  (高 28px，全宽)
   windVaneTop (+6)       │            [ Canvas 实时横风风向标 ]               │  (高 26px，centerY = windVaneTop + 13)
   bossBarTop (+6,条件)   │ [【镇关首领】玄铁黑熊王    气血 420/600 ████░░]    │  (有首领时高 44px，无首领时 0px)
   combatBannerTop (+6,条件)│ [ 警报！镇关首领震地登场！ ]                       │  (有横幅时高 30px，无横幅时 0px)
   assistBannerTop (+6,条件)│ [64×64圆印] 陆轻舟：箭囊空矣，速接此十八支！       │  (有援手时，严格位于上方全部图层之下！)
   playfieldTopY          ├ ─ ─ ─ ─ ─ ─ ─ ─ 有效射猎视野安全上界 ─ ─ ─ ─ ─ ─ ─ ┤
                          │                                                  │
                          │              3D 透视山海猎场主视野                 │
                          │                                                  │
   playfieldBottomY       ├ ─ ─ ─ ─ ─ ─ ─ ─ 有效射猎视野安全下界 ─ ─ ─ ─ ─ ─ ─ ┤
   refillDockBottom       │ [补箭+18] [收队结算]   (位于底部 HUD 之上 +10px)   │
   hudBottomOffset        │ [羽箭 / 内力条]      [猎弓中心]      (凝神屏息键)  │  <- 距底 safeBottom + 14px
   windowHeight           └──────────────────────────────────────────────────┘
   ```

   - 返回字段清单：
     - 顶部流式：`topBarTop`, `topBarHeight`, `topBarBottom`, `topBarRightReserve`, `subStripTop`, `subStripHeight`, `windVaneTop`, `windVaneHeight`, `windVaneCenterY`, `bossBarTop`, `bossBarHeight`, `combatBannerTop`, `combatBannerHeight`, `assistBannerTop`, `scrimHeight`
     - 底部流式：`hudBottomOffset`（`safeBottom + 14`）, `bottomHudHeight`（`78`）, `refillDockBottom`（`hudBottomOffset + bottomHudHeight + 10`）, `bowOriginY`（`windowHeight - (hudBottomOffset + 34)`）
     - 弹道与刷怪边界：`playfieldTopY`, `playfieldBottomY`
   - **60 FPS 零 GC 保障**：`pages/index/index.js` 在开局 `onStartHuntAct` 时计算初始 `hudLayout` 并存入 `this._combat.hudLayout` 与 `data.hudLayout`；运行中仅当 `hasBoss / hasBanner / hasAssistBanner / hasRefillDock` 四个布尔态任一发生变化时才重算一次并随节流 HUD 补丁同步，绝不在每帧 `renderCombatWorld` 中构造新对象。

3. **`computeSettlementSpacerHeight(insets, auditSafeMode, configuredSlotPx)`**
   - 见约束 6，纯 JS 计算。

4. **`enforceStatusBarStyle()`**
   - 见约束 2.1，安全封装 `wx.setNavigationBarColor`。

#### 5.2 全仓 7 处硬编码清零清单（零遗留审计表）
| 现存硬编码位置 | 原实现（叠压隐患） | 方案 B 改造目标 |
|---|---|---|
| `pages/index/index.js` `renderCombatWorld` | `this.data.safeTop + 42` 传给 `renderWindVane` | 改传 `st.hudLayout.windVaneCenterY` |
| `pages/index/index.wxss` `.boss-hud-bar` | `margin-top: 58rpx;` | 改为绝对流式定位 `top: {{hudLayout.bossBarTop}}px` |
| `pages/index/index.wxml` `.combat-banner` | 相对堆叠于 `.boss-hud-bar` 下 | 改为绝对流式定位 `top: {{hudLayout.combatBannerTop}}px` |
| `pages/index/index.wxml` `.hero-assist-banner` | `style="top: {{safeTop + 74}}px;"` | 改为 `style="top: {{hudLayout.assistBannerTop}}px;"` |
| `pages/index/index.wxss` `.hunt-hud-bottom` | `bottom: 34rpx;`（无视全面屏底条） | 改为 `style="bottom: {{hudLayout.hudBottomOffset}}px;"` |
| `pages/index/index.wxss` `.hunt-refill-dock` | `bottom: 168rpx;` | 改为 `style="bottom: {{hudLayout.refillDockBottom}}px;"` |
| `core/HuntingRenderer.js` & `core/Ballistics.js` | `bowY = h - 54`、`bowOriginY = h - 66`、`minY = safeTop + 38`、`maxY = h - 135` | 优先读取 `hudLayout.bowOriginY / playfieldTopY / playfieldBottomY`（向后兼容旧参数签名供旧单测直跑） |

---

### 约束 6：预留合规结算底部留白槽

#### 6.1 配置项与纯 JS 算子契约
- 在 `core/ReleaseConfig.js` 中保持 `AUDIT_SAFE_MODE: true` 不变，新增可配置结算底部槽位高度参数：
  ```js
  // 非提审纯净模式（AUDIT_SAFE_MODE=false）时，胜负结算抽屉底部【返回营地】与 safeBottom 之间的预留留白槽高度（px）
  SETTLEMENT_BOTTOM_SLOT_HEIGHT: 56
  ```
- 在 `core/PlatformAdapter.js` 中实现纯计算方法 `computeSettlementSpacerHeight(insets, auditSafeMode, configuredSlotPx)`：
  - 当 `auditSafeMode` 为 `true`（或默认读取 `ReleaseConfig.AUDIT_SAFE_MODE === true`）时，**严格返回 `0`**；
  - 当 `auditSafeMode === false` 时，返回 `Math.max(0, Math.round(configuredSlotPx ?? ReleaseConfig.SETTLEMENT_BOTTOM_SLOT_HEIGHT))`（默认 `56px`），天然为【返回营地】与未来底部结算挂载位之间提供防误触缓冲。

#### 6.2 胜负结算抽屉（`modalType === 'settlement'`）底部精确栈序
```xml
<view class="modal-bottom-bar">
  <view class="return-camp-btn" bindtap="onCloseSettlement">整理猎获 · 返回营地</view>
</view>
<!-- 合规结算底部留白槽：AUDIT_SAFE_MODE=true 时高度严格为 0px，零多余占位 -->
<view class="settlement-reserved-slot" style="height: {{layout.settlementSlotHeight}}px;"></view>
```
- 紧随其后由抽屉外层 `padding-bottom: {{layout.safeBottom + 10}}px` 承载全面屏安全区；
- 当 `AUDIT_SAFE_MODE === true` 时，`settlement-reserved-slot` 高度为 `0px`，无边框、无背景、无任何敏感文案；未来切换 `AUDIT_SAFE_MODE = false` 接入底部结算位时，无需再动【返回营地】按钮间距或防误触布局。

---

## 5. 营地竖屏整体层级结构（方案 B 视觉与信息架构）

```text
┌──────────────────────────────────────────────────────────┐  <- 顶部暗幕渐变 + 白色状态栏锁定
│ 《山海猎魂录》                [音/静] [指南] ┃ 微信胶囊 ┃ │  <- top=menuRect.top, h=menuRect.height, right=capsuleRightReserve
├──────────────────────────────────────────────────────────┤
│ 猎金 85   |   羽箭 38+4   |   内力 100   |   玄铁 2      │  <- 紧凑单行资源条 (~32px)
├──────────────────────────────────────────────────────────┤
│ [圆印] 秦烈 [山林猎魁]                       [切换主角]   │  <- 紧凑主角卡（折叠长传记至名士录）
│ 伤害 22  |  破甲 0   |  要害 +0%   |  寻宝 封印          │  <- 纯中文双字四维（零英文）
│ [茶韵·松风灵茗(余2局)]         [灵符 3/10 · 寻宝+18%]     │  <- 全局常驻增益状态条（点击直达）
├──────────────────────────────────────────────────────────┤
│ [凡尘境·休闲]        [凶兽境·寻宝]        [荒神境·问鼎]   │  <- 三档境界门禁（min-height >= 44px）
├──────────────────────────────────────────────────────────┤
│  ┌────────────────────┐    ┌────────────────────┐        │
│  │ 山脚杂货铺  [可解兽]│    │ 随身行囊    [将满] │        │  <- 弹性滚动建筑双列网格
│  │ 郑庖丁卖肉·冰窖跨游 │    │ 双持轻弩·存装(34)  │        │     (右上角动态待办点标)
│  └────────────────────┘    └────────────────────┘        │
│  ┌────────────────────┐    ┌────────────────────┐        │
│  │ 沈清茗·清风茶馆[可饮]│    │ 白芷·山林药圃[可采]│        │
│  └────────────────────┘    └────────────────────┘        │
│   ... 老胡铁匠铺 / 护身符专袋 / 古渡鱼篓 / 名士录 / 兽谱  │
├──────────────────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────────────────┐ │  <- 底部拇指常驻主 CTA Dock
│ │ 进山出猎 · 三境猎场                            出猎 ▸ │ │     (min-height >= 50px, 紧贴 safeBottom)
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘  <- padding-bottom: safeBottom + 10px
```

---

## 6. 影响文件清单与自动化门禁扩充计划

### 6.1 预计触达文件（零新增依赖、零修改 `data/*.json`）
| 文件路径 | 改动职责 |
|---|---|
| `app.json` | 补齐 `backgroundColorTop` / `backgroundColorBottom` 深色防露白配置 |
| `pages/index/index.json` | 显式锁定 `navigationBarTextStyle: "white"`、`navigationBarBackgroundColor: "#0c0f14"` 及深色背景字段 |
| `core/ReleaseConfig.js` | 新增 `SETTLEMENT_BOTTOM_SLOT_HEIGHT: 56`（保持 `AUDIT_SAFE_MODE: true`） |
| `core/PlatformAdapter.js` | 收拢 `getLayoutInsets`、`computeHuntingHudLayout`、`computeSettlementSpacerHeight`、`enforceStatusBarStyle`，保持 `getSystemMetrics` 兼容 |
| `core/Ballistics.js` | `updateAimState` / `spawnArrowShot` 支持可选 `hudLayout` 参数读取动态 `playfieldTopY / playfieldBottomY / bowOriginY`（兼容旧签名） |
| `core/HuntingRenderer.js` | `renderForegroundCombat` 猎弓 Y 坐标改读 `state.hudLayout.bowOriginY`（带兜底） |
| `pages/index/index.js` | 接入 `layout` / `hudLayout` / `campBadges` / `globalBuffHud` / `sheetMinigameLocked` / `hudHuntPaused` / `onResumeHunt` / `onPauseHuntManual` / `onTapSheetMask` 及 `onHide/onShow` 自动暂歇与静音状态同步 |
| `pages/index/index.wxml` | 落地紧凑顶栏、纯中文四维、全局增益条、建筑待办点标、底部出猎 Dock、80vh Bottom Sheet、锁定态小游戏固定舞台、猎场流式 HUD、暂歇浮卡与结算预留槽 |
| `pages/index/index.wxss` | 重构紧凑样式、国风圆图标（80rpx 热区）、Bottom Sheet 样式、小游戏 `>= 44px (88rpx)` 热区与 `340rpx / 172px` 解兽舞台，清除全部猎场固定像素偏移 |
| `tools/gate_deploy_ready.py` | 新增 UI 方案 B 专项自动化单测与静态校验（覆盖全部 6 条约束），同步升级 #5 生命周期测试 |

### 6.2 新增门禁自动化验收断言（纳入 `tools/gate_deploy_ready.py`）
1. **胶囊与窄屏算子单测**：注入 320×568、375×667、390×844、430×932 四组机型模拟 `menuRect` 与 `safeArea`，断言 `topbarTop === menuRect.top`、`topbarHeight === menuRect.height`、`capsuleRightReserve === Math.ceil(windowWidth - menuRect.left + 10)`，且 `320px` 下标题 + 双 `80rpx` 图标严格小于胶囊左侧可用宽度。
2. **猎场 Y 轴流式零叠压单测**：穷举 `hasBoss × hasBanner × hasAssistBanner × hasRefillDock` 16 种状态组合，严格断言：
   `topbarBottom < subStripTop < windVaneTop < (bossBarTop?) < (combatBannerTop?) < assistBannerTop`，且 `playfieldTopY < playfieldBottomY`、`refillDockBottom > hudBottomOffset + bottomHudHeight`、源码扫描确认已清除旧硬编码（`safeTop + 42`、`safeTop + 74`、`margin-top: 58rpx`、`bottom: 168rpx`）。
3. **结算预留槽单测**：断言 `computeSettlementSpacerHeight(insets, true) === 0`，且 `computeSettlementSpacerHeight(insets, false) === ReleaseConfig.SETTLEMENT_BOTTOM_SLOT_HEIGHT`（`> 0`）。
4. **生命周期自动暂歇与静音同步单测**：断言 `onHide()` 触发 `st.paused === true`、`data.hudHuntPaused === true`、`AudioManager.stopAll()`；后台经过 30s 后 `onShow()` 保持暂歇态不扣秒、重挂 RAF 不黑屏、且当 `AudioManager` 静音态变动时 `data.muted` 实时同步；调用 `onResumeHunt()` 后恢复正常射箭与 `inFlightArrows` 扣减。
5. **Bottom Sheet 与小游戏防抖单测**：校验 `index.wxss` 存在 `max-height: 80vh`、`min-height: 44px`（及 `>= 88rpx`）热区定义；在模拟页面中启动炉火百炼/庖丁解兽/文武煎茶，断言 `sheetMinigameLocked === true` 且调用 `onTapSheetMask()` 无法关闭抽屉，结束后 `sheetMinigameLocked === false` 恢复可关闭。
6. **红线与包体复检**：既有 9 个国风词条、`<text class="brand-title">《山海猎魂录》</text>`、零英文、零敏感词、`.hero-assist-banner` 规则与主包 `<= 590 KB` 全量通过。

---

## 7. 6 条加固边界约束（Boundary Hardening Constraints）

为确保 v1.0.0 稳定发布，以下约束为 v1.0.0 最终发布红线，自动化门禁 `tools/gate_deploy_ready.py` 将逐项校验：

1. **窄屏宽度预算校验**：
   - 在 `320px` 窄屏下，猎场第 0 层顶栏 `[回村]` + `[60.0秒倒计时]` + `[暂歇/音]` 三控件总宽严格锁死 `<= 195px`，以防挤压原生胶囊。
   - 倒计时需使用 `font-variant-numeric: tabular-nums` 消除刷新抖动。
   - 若 `screenClass === 'compact'`，动态收拢 UI：两键（暂歇+音效）合并或压缩内间距，确保顶栏不折行、不截断。

2. **主包体积严格守卫**：
   - 确保 `docs/` 等文档目录未被 `project.config.json` 的 `packOptions` 包含进主包。
   - 实测 v1.0.0 业务代码改动后，全量主包体积必须稳定 `<= 585 KB`（门禁红线 `590 KB`）。

3. **PlatformAdapter 异常容错与启动兜底**：
   - `getLayoutInsets()` 内部校验 `menuRect` 必须包含合法正值（width/height > 0），异常时自动回退至基于 `statusBarHeight` 的安全几何兜底。
   - `enforceStatusBarStyle()` 所有调用必须显式包裹 `try/catch`，且 `fail` 回调为空函数，杜绝任何 UI 异常冒泡。

4. **猎场手动暂歇的安全防御机制**：
   - 顶栏触发 `onPauseHunt()` 时，必须同步执行与 `onHide()` 一致的物理复位：清空拉弓态 (`isAiming=false`)、屏息态 (`focusHeld=false`)，防止续战瞬间异常射箭。
   - 「猎场已暂歇」浮卡遮罩层采用 `catchtouchmove` 与 `catchtap`，阻断所有向底层 `<canvas>` 的交互穿透。

5. **营地列表滚动区动态避让**：
   - 营地底部固定主 CTA 栏后，列表容器底部内边距动态绑定 `padding-bottom: {{bottomDockHeight + safeBottom + 16}}px`，确保矮屏 (`320×568`) 底部末排卡片零遮挡。

6. **全量结算守卫与零英文合规**：
   - `AUDIT_SAFE_MODE` 为 `true` 时 `settlementSpacer` 高度**绝对锁定为 0px**。
   - 全文严查，除 `data/*.json` 及必要逻辑 ID 外，所有 WXML 可见文本与 JS 动态文案强制中文化（如 `×2`、`第X重`、`秒`），彻底根除 `x2`、`60s`、`Lv` 等英文字符残留。
