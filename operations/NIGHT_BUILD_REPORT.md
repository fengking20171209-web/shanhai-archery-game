# 《山海猎魂录》夜间无人值守构建晨间汇报（NIGHT BUILD REPORT）

- **构建状态**：全部 4 个 Stage 门禁全绿通过（`all_passed: true`）
- **当前微信主包净体积**：**`637.97 KB`**（共 34 个入包文件，其中 6 枚合成音效合计 `147.54 KB`，距夜间 `1.2 MB` 预算尚余 **`590.8 KB`**，距微信提审 `2.5 MB` 红线尚余 **`1,922 KB`**，为明日压制入包的 `assets/art/*.webp` 预留充裕空间）
- **护栏铁律核验**：
  1. `core/AdGuard.js` 保持原状只读未做任何修改；`project.config.json` 的 `compileType` 严格保持 `"miniprogram"`，并已在 `packOptions.ignore` 中加入 `raw_art` 与 `raw_art/**`。
  2. 全量新增剧情、名士绝学、三大营地小游戏、山海兽谱列传与结算横幅严格执行 **100% 纯中文、零英文缩写、零敏感词**（统一使用凡尘境 / 凶兽境 / 荒神境、气血、寻宝率、茶韵增益、镇关首领、郑庖丁）。
  3. 完整兼容原有 `normal` / `nightmare` / `hell` 内部键名与 `guofeng_matrix_save_v1` 共享鱼篓及御膳冰窖存储契约；旧版存档加载自动补齐 `bonds`、`bestiary`、`charmFragments` 缺省值。

---

## 一、新增与核心更新文件清单

### 新增核心模块与工具
1. `core/AssetManifest.js`：统一美术贴图热插拔注册表（覆盖主角 `hero_hunter`、第一人称持弓 `bow_fp`、五美五杰 + 郑庖丁共 11 人立绘、全量山海精怪、三大镇关首领、`boss_taotie` 及三境背景），未放入原图时零报错自动回退国风朱砂圆印铭牌与改良矢量剪影。
2. `tools/build_art_assets.py`：定妆原图宫格自动切分、`#FFFFFF` 纯白背景边缘漫水填充 + 封闭白底孔洞清理 + 羽化透明通道抠图及 WebP 压缩构建脚本（内置 `--self-test` 自检通过）。
3. `core/StoryEngine.js`：五美五杰三阶递进羁绊系统（初识·青松相逢 / 知己·把酒论猎 / 同心·大荒共武）、十位名士知己与同心实质被动绝学汇总管线、猎后随机「青松篝火夜话」及三枚护身符碎片自动凝符逻辑。
4. `core/CampMinigames.js`：青松村三大《武林群侠传》式国风养成小游戏（炉火百炼、庖丁解兽、文武煎茶）及「山海兽谱」残卷掉落、九宫格拓印拼合与永久「破绽看破」引擎。

### 扩充更新的数据与页面模块
- `project.config.json`：`packOptions.ignore` 新增 `raw_art` 与 `raw_art/**` 忽略规则。
- `data/characters_10.json`：十位名士全量补齐三阶国风羁绊传记与知己 / 同心中文绝学词条。
- `data/dialogues_v1.json`：新增十位名士猎后随机触发的「青松篝火夜话」（每名角色 3 个侠义性格对话选项，奖励羁绊值及猎金、特产灵饵或护身符碎片）。
- `data/scenes_3acts.json`：新增 `bestiaryLore`（完整收录全部山海精怪、三大镇关首领与第 40 重吞天饕餮共 17 篇志怪考据列传、出没秘境、掉落物与要害说明）。
- `data/DataBundle.js`：已由 `tools/sync_data_bundle.py` 自动同步最新数据。
- `core/SaveContract.js`、`core/Ballistics.js`、`core/HuntingRenderer.js`：接入十大名士被动绝学（抗横风、暴击加成、茶韵跨局延续、赤狸精英刷新权重、铁匠折扣、灵饵双倍产出等）、山海兽谱「破绽看破」（要害红圈判定半径 `+10%`、对其伤害 `+8%`）及画布贴图热切换。
- `pages/index/index.js`、`pages/index/index.wxml`、`pages/index/index.wxss`：
  - 修复 `showToast` 26 字截断导致 `今日剩余免费援助 1/` 丢失分母的问题，统一补全为 `今日剩余免费援助 X/3 次` 完整格式；
  - 移除猎场正中央遮挡拉弓视野的耗尽遮罩弹窗，重构为屏幕顶部偏左滑入式 **「侠客援手横幅」**（强制 `pointer-events: none`、`64x64` 国风圆印头像槽 + 侠客名号、停留 `1.8` 秒自动淡出，免费模式下箭尽自动无缝飞援补箭绝不断弓）；
  - 接入名士三阶羁绊卷轴、青松篝火夜话、三大营地养成小游戏与山海兽谱交互界面。
- `tools/gate_deploy_ready.py` & `operations/receipts/v1_deploy_ready.receipt.json`：新增 Stage 1~4 全套自动化单元测试与合规断言。

---

## 二、营地小游戏与新增玩法实机入口路径

1. **老胡铁匠铺 ·「炉火百炼」控温落锤小游戏**：
   - **入口路径**：青松村营地顶栏切换至【凶兽境】或【荒神境】 -> 点击建筑卡片 **【老胡铁匠铺】** -> 选择词缀取向（破甲锋芒 / 稳弦洞微 / 寻珍瑞气） -> 点击任意已解锁图谱的 **【掌锤锻造】** 或行囊器械的 **【百炼精炼】**（支持看准赤金炉温区连落 3 锤评定凡品 / 良工 / 巧夺天工，或点【一键跳过(保底)】）。
2. **山脚杂货铺 ·「庖丁解兽」五秒四气门小游戏**：
   - **入口路径**：青松村营地 -> 点击 **【山脚杂货铺】** -> 默认 **【郑庖丁卖肉】** 页签 -> 持有山猪肉、极品鹿肉或首领熊掌/雕翅/异兽肉时，点击 **【操刀解兽】** -> 5 秒内按壹至肆顺序点破四处筋骨气门达成【游刃有余】拆出额外熊胆/蛇胆/玄铁精粹（支持【一键快解】保底）。
3. **清风茶馆 ·「文武煎茶」候汤定茶小游戏**：
   - **入口路径**：青松村营地 -> 点击 **【沈清茗·清风茶馆】** -> 点击顶部 **【开启文武煎茶（16猎金）】** -> 观察釜温由蟹眼、鱼目升至 **【二沸·涌泉连珠】** 最佳区间点按 **【投茶定汤！】** 熬出高阶回气增箭茶韵增益（支持切换文武火与【一键保底】）。
4. **大荒博物 ·「山海兽谱」九宫格残卷归位与破绽看破**：
   - **入口路径**：青松村营地主网格 -> 点击 **【大荒·山海兽谱】**（猎场命中异兽/首领要害红圈概率拓得对应残卷） -> 点击 **【九宫格残卷拼合】** 互换错位古印还原九宫格（或点【三卷直接点亮 / 耗1卷+20金点亮】），永久激活对该异兽 **要害红圈判定半径 +10%、对其伤害 +8%**。
5. **五美五杰三阶羁绊与青松篝火夜话**：
   - **入口路径**：营地点击 **【五美五杰名士录】** -> 查看知己/同心被动词条 -> 点击 **【品读三阶羁绊卷】** 可展读三段传记或奉茶论猎提升羁绊；每次狩猎收队回村结算后自动按概率触发名士 **【青松篝火夜话】**。

---

## 三、明日放入 `raw_art/` 后的单行美术构建与门禁命令

明日将 10 张定妆原图放入工程根目录下的 `raw_art/` 文件夹后，无需修改任何业务代码，直接在项目根目录执行以下单行命令即可自动完成宫格切分、`#FFFFFF` 纯白底羽化抠透明通道、WebP 压缩、贴图清单点亮及全量门禁复核：

```bash
python tools/build_art_assets.py && PYTHONIOENCODING=utf-8 python tools/gate_deploy_ready.py
```

### 附：10 张原图默认自动识别命名对照（亦支持按槽位名单独命名或 `raw_art/sheet_map.json` 自定义）
| 序号 | 推荐文件名关键词 | 默认宫格 | 自动切分输出至 `assets/art/*.webp` 槽位 |
| --- | --- | --- | --- |
| 01 | `01_beauties`（或含 `五美`） | `2x2`（白底抠图） | `heroine_archer`, `su_yueniang`, `shen_qingming`, `bai_zhi` |
| 02 | `02_heroes`（或含 `五杰`） | `2x2`（白底抠图） | `hero_hunter`, `lu_qingzhou`, `xiao_hanyi`, `tieshou_laohu` |
| 03 | `03_camp_bow`（或含 `庖丁`） | `2x2`（白底抠图） | `qingqiu_fox`, `river_fisher`, `zheng_paoding`, `bow_fp` |
| 04 | `04_monsters_a`（或含 `精怪一`） | `2x2`（白底抠图） | `wild_hare`, `spotted_deer`, `fierce_boar`, `emerald_mingshe` |
| 05 | `05_monsters_b`（或含 `精怪二`） | `2x2`（白底抠图） | `high_goose`, `snow_hare`, `cliff_bharal`, `crimson_bifang` |
| 06 | `06_monsters_c`（或含 `精怪三`） | `2x2`（白底抠图） | `nuomask_shansao`, `lantern_muke`, `obsidian_stone_elite`, `treasure_red_fox` |
| 07 | `07_bosses`（或含 `首领`） | `2x2`（白底抠图） | `iron_bear_king`, `sky_eagle_king`, `flame_yeti_king`, `boss_taotie` |
| 08 | `08_bg_forest`（或含 `迷雾深林`） | `1x1`（全幅背景） | `bg_forest_mist` |
| 09 | `09_bg_snow`（或含 `绝顶雪山`） | `1x1`（全幅背景） | `bg_snow_peak` |
| 10 | `10_bg_gorge`（或含 `神农幽谷`） | `1x1`（全幅背景） | `bg_shennong_gorge` |
