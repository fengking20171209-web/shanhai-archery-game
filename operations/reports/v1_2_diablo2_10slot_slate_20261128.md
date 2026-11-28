# 《山海猎魂录》V1.2 暗黑破坏神2（重制版）十槽石板·五抗·乾坤大箱 1:1 复刻验收报告

- **生成时间**：`2026-11-28T12:07:00-05:00`
- **仓库与分支**：`H:/Projects/wechat-miniapps/shanhai-archery-miniapp`（`feat/v2.0-diablo-online`）
- **本地实时预览台**：`http://127.0.0.1:18090/`（常驻运行，新增 `diablo_inventory`【暗黑十槽石板】与 `qiankun_stash`【乾坤大箱】一键灌装传送锚点）

---

## 一、核心工程红线与包体实测矩阵

| 门禁维度 | 实测指标 | 硬性红线 | 结论 |
| :--- | :--- | :--- | :--- |
| **主包净体积 (`packagedKB`)** | **`2396.44 KB`**（`2.340 MB`，70 文件） | `<= 2400.00 KB`（硬顶 `< 2560 KB`） | **PASS**（距硬顶余量 `163.56 KB`） |
| **主包贴图/音频增量** | **`0.00 KB`**（`artPngKB=638.66` / `sfxWavKB=159.65` / `bgmMp3KB=329.16`） | 严禁新增任何主包贴图或音频 | **PASS** |
| **分包 `pkg_loot` 体积** | **`607.99 KB`**（`0.594 MB`，16 文件，含 `DiabloSlateSystem.js` + `atlas_diablo_slots_4x4_png8.png`） | 100% 放入分包，PNG8 真透明（`alpha_min=0`） | **PASS**（40/40 透明精灵核验全绿） |
| **双分辨率自适应几何 (`u`)** | `390×844` -> **`u=33px`**；`375×667` -> **`u=31px`, `panelY=94px`, `panelBottom=516px`** | 避让右上 `(291,51)-(378,83)` 胶囊，`667px` 矮屏单屏零外滚动条 | **PASS** |
| **纯简体中文与合规文案** | 无头实采 `636` 条唯一画布文本，**`englishViolations = 0`** | 零英文字母、零多行裸转义、零违禁词 | **PASS** |
| **隐私与广告风控静态扫描** | 扫描 `42` 文件、`34` 个合规 `wx.*` API，违规/未声明均为 `0` | `auditPassed: true` | **PASS** |

---

## 二、三大石板界面 1:1 几何与系统实现摘要

### 1. 物品栏（`bag` -> `pkg_loot/DiabloSlateSystem.js`）
- **石板外框与顶檐**：`#1C1D22` 斑驳深灰石纹底板 + `#3E4149` 内斜切高光石棱 + 右上角暗红鎏金 `[✕]`（`modal_close_btn`）+ 顶檐三石签切换（`物品栏 | 人物状态 | 乾坤大箱`）+ 右侧边缘青铜浮雕圆章侧拉签（`slate_side_medallion_btn`，有未分配属性点时闪烁红底 `+`）。
- **上半截 `10列 × 6行` 不等比例十槽凹陷（左闭右开 `[colStart, colEnd) × [rowStart, rowEnd)`）**：
  - `mainHand`【正手】`0..2 × 0..4`（`2u×4u`） / `legs`【腿部】`0..2 × 4..6`（`2u×2u`）
  - `helm`【头部】`4..6 × 0..2`（`2u×2u`） / `amulet`【项链】`6..7 × 1..2`（`1u×1u`） / `armor`【胸部】`4..6 × 2..5`（`2u×3u`）
  - `ringLeft`【左戒】`3..4 × 5..6`（`1u×1u`） / `belt`【腰带】`4..6 × 5..6`（`2u×1u`） / `ringRight`【右戒】`6..7 × 5..6`（`1u×1u`）
  - `offHand`【副手】`8..10 × 0..4`（`2u×4u`） / `boots`【脚部】`8..10 × 4..6`（`2u×2u`）
  - 空槽绘低饱和器型暗影，已穿戴绘 `atlas_diablo_slots_4x4_png8.png` 与装备图集高清缩略图，暗金装备带 0-GC 呼吸内发光与 45° 镜面扫光。
- **下半截 `10列 × 4行` 行囊网格与底栏金库**：紧接 `8px` 石棱分隔线绘制 40 格纯黑凹槽（超 40 件支持平滑翻页），右侧 `col 8..10`（8 格）设为护身符符文生效区（溢出护身符标“未生效”）；底部居中凹陷石框显示 `猎金 XXXXX · 精铁 XX`，左右嵌 `【最佳披挂】` 与 `【熔炉】`（锁装免熔）；悬浮石框详情卡在双戒均满时并列提供 `【换左戒】` 与 `【换右戒】`，未达标项朱砂红高亮并附 `【去加点】` 快捷跳转。

### 2. 人物状态（`potential` -> `core/CharacterProgression.js` + `pkg_loot/DiabloSlateSystem.js`）
- **顶部身份与煞压拆解**：凹槽并排展示 `【秦烈】 | 【山海猎手】 | 【等级 XX】 | 【经验值 当前/下级】`，附实时 `受创` 与可点击 `煞压 -XX%` 来源浮窗。
- **中左红十字四维加点 & 中右攻防凹槽**：`臂力 / 身法 / 根骨 / 灵识` 四行均配暗红浮雕鎏金十字 `[+]`（`attr_add1_*`）、`+1 / ×5` 步进切换、`【洗髓】` 与暗红剩余点框；老档在 `loadSave` 时自动按 `(level - 1) * 5 + permanentQuestPoints - spent` 无损追溯回填自由属性点；右侧凹槽展示 `正手箭伤`、`要害暴击/破甲`、`护体减伤`、`气血上限`、`丹田灵力` 与 `凝神延长`。
- **底部五抗石槽**：并排展示 `烈焰抗性 / 寒霜抗性 / 雷殛抗性 / 毒瘴抗性 / 煞气抗性`（上限 `75%` 亮金 `#FFD84D`、正值米白 `#ECE3D0`、`<0%` 血红 `#FF4D4F`），点击展示 `披挂总抗 X% − 当前煞压 Y% = 生效净抗 Z%`。

### 3. 乾坤大箱与十槽存档契约（`qiankunStash` -> `core/SaveContract.js`）
- **四分仓 240 格**：`壹·神兵 / 贰·奇珍 / 叁·灵符 / 肆·残卷` 四枚石刻标签 + `10列×6行` 储物格（单仓超出 60 件自动显示 `仓页X/Y` 翻页，绝不隐藏溢出藏品）+ `10列×2行` 行囊快捷入箱带（支持翻页，战斗中强制只读浏览）。
- **契约与防刷锁**：`migrateEquipped5To10` 原地无损升级旧五槽并清洗 `百炼·百炼` 重复前缀；左右双戒校验唯一 `uid` 严禁同件双穿；`canEquip` 按 `sourceId` 去重并执行 4 轮不动点收敛（支持 `戒 -> 带 -> 弓` 链式属性达标，全部古宝 `reqLevel <= 28`）；穿脱装备、最佳披挂、加点、洗髓全链路严格执行 `Math.round((hp / oldMaxHp) * newMaxHp)` 等比例锁血。

---

## 三、六道自动化验证、四图视觉复核与 Codex 只读审计闭环

1. **六套 Node 单元回归（全部 PASS）**：
   - `node tools/test_shanhai_fusion_upgrade.js`（20/20 PASS）
   - `node tools/test_v2_diablo_systems.js`（11/11 大类断言 PASS，新增 11A–11F 覆盖 5->10 槽迁移、21 级百点回填、双戒 `uid` 防重、后羿弓 85 臂力解锁、等比例锁血、五抗 75% 封顶与负抗警示、双屏几何、链式属性收敛与满包双退拦截）
   - `node tools/test_v1_1_polish_and_tavern.js`、`node tools/test_melee_combat_vfx.js`、`node tools/test_anticheat_save_contract.js`、`node tools/test_diablo_defeat_heal_portrait_v2.js`（全数 PASS）
2. **无头浏览器冒烟与四图视觉质检（`smokePassed: true`，4/4 PASS）**：
   - `tools/web_preview/_smoke_shots/mvp_09_diablo_10slot_390x844.png`
   - `tools/web_preview/_smoke_shots/mvp_10_diablo_10slot_375x667.png`
   - `tools/web_preview/_smoke_shots/mvp_11_diablo_status_5resists.png`
   - `tools/web_preview/_smoke_shots/mvp_12_diablo_horadric_stash.png`
   - 独立视觉审计子代理核验确认：微信胶囊下方净空充足、`375×667` 单屏无滚动条、十槽 PNG8 透明无白边/棋盘格、零叠字/截断/豆腐块/英文。
3. **原位 `codex exec --sandbox read-only` 审计闭环**：
   - 0 P0；检出的 1 项 P1（单仓超 60 件翻页可达性）与 3 项 P2（40 格满包换双手防溢出、链式属性不动点收敛、`requirements: null` 不绕过等级门禁）已 100% 修复并补充单测回归。
