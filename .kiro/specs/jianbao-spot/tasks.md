# 实施任务：《鉴宝找茬》v1.1 规格与后续收尾

- [x] 1. v1.1 基线（已交付，成品 zip 62 档 737,881 B）
  - [x] 1.1 6 关 30 处热区与 30 条知识卡（`data/porcelain_levels.js`）
  - [x] 1.2 `SpotController` 状态机、镜像命中、450ms 冷却、计分、星级、开箱
  - [x] 1.3 `SpotRenderer` HUD、双图、放大镜、知识卡、选关与开箱页
  - [x] 1.4 `SpotSaveAdapter` 独立签名存档与损坏兜底
  - [x] 1.5 12 张图置于 `subpackages/pkg_porcelain`，差分连通块 6/6 严格等于 5
  - _需求：1–6、11–14_

- [x] 2. 双模式
  - [x] 2.1 选关页双 pill，`setPlayMode()` 即时持久化
  - [x] 2.2 `story` 不限时、误点不扣秒、无时间奖励
  - [x] 2.3 `challenge` 60 秒、误点扣秒、最后 10 秒警告
  - [x] 2.4 旧存档无 `playMode` 回落 `story`；分享文案依模式区分
  - _需求：7.1–7.6_

- [x] 3. 挑战存档与榜单骨架
  - [x] 3.1 `core/ChallengeArchive.js`（独立键、`_bak` 轮换、最近 20 场、北京时间周榜）
  - [x] 3.2 选关页榜单入口与周榜、好友榜弹窗；好友榜为本地桩与空态文案
  - _需求：9.1–9.6_

- [x] 4. SaveContract 抽出 SpotHash
  - [x] 4.1 删除 `core/SaveContract.js`（159,564 B）
  - [x] 4.2 新增 `core/SpotHash.js`（1,426 B）
  - [x] 4.3 收据记录位级一致 46 项 PASS，主包 357,653 B
  - _需求：10.1–10.4、14.1_

- [x] 5. 规格三件套
  - [x] 5.1 建立 `.kiro/specs/jianbao-spot/requirements.md`、`design.md`、`tasks.md`
  - _需求：全部_

## 后续待办

- [ ] 6. 完成 v1.1 复核跟进
  - [ ] 6.1 逐项处理 `review-v1.1.md`（同目录）中的问题清单，不改规则数值，不以「主线最高 2 星」判 FAIL
    - [ ] P1（中）右图热区外 41.6%–62.2% 像素与左图不同（最大差 20，阈值 22 余量 2）：出图改取 L 像素或无损编码并加热区外差异上限断言，或经先生同意改 GDD §6 措辞
      - [x] P1.a 代码已改（分支 `fix/appraisal-spot-difference-gdd6`，PR 见仓库）：
        - `tools/build_demo_right_pairs.py` 移除有损 WebP quality 搜索导出（`save_webp_under_84kb`），
          改为 `save_webp_lossless()`（WebP lossless=True），且热区外像素在导出前以联合热区蒙版强制
          取回解码后的左图原始像素（不依赖编码器正好无损回环）。不再保留任何有损导出路径。
        - `tools/verify_spot_pairs.py` 新增 `verify_outside_hotspot_zero_diff()` 硬门禁断言：
          diff_thresh=0、不做连通块/面积过滤，热区外任一像素差异即 FAIL；结果并入 `main()` 的
          summary 与 CLI 输出（`outside_hotspot_zero_diff` 字段），不影响既有连通块等检查语义。
      - [ ] P1.b 本机待办（聊天工作台无法编译/运行小游戏与重新编码图片，需 Kiro 或先生本机执行）：
        1. 在本机 Python 环境安装依赖：`pip install opencv-python numpy pillow`
        2. 重新生成 12 张右图：`python3 tools/build_demo_right_pairs.py`
           （需要先确认 `OUT_DIR`/`PROJ` 两个路径常量指向本机实际的正本左图输出目录与工程目录，
           该硬编码路径问题见下方 P7(b)，本次未处理，建议随 P7(b) 一起改为参数）
        3. 跑新增的硬门禁：`python3 tools/verify_spot_pairs.py subpackages/pkg_porcelain`，
           确认 CLI 输出的「GDD §6 热区外零差异断言」区块 6 对图全部 PASS、
           `outside_hotspot_diff_px` 均为 0
        4. 确认无损重出图后的 12 张 webp 总大小仍满足验收要求；若超出 1.0 MB 或单张 85 KB
           门槛，此为无损编码的已知代价，需先生决定是放宽体积门槛、降低分辨率，还是改 GDD
           措辞（本次改动未改 GDD 措辞，也未放宽体积门槛）
        5. 用 `node --check` 复查没有语法问题（两个脚本仅改了 Python，不影响 JS）
    - [ ] P2（低）`beijingWeekKey` 改用 `Date.UTC` 与 `getUTCDay()`，不依赖本机时区
    - [ ] P3（低）`porcelain_chime.wav` 为 12,204 B／16 kHz，与 GDD §5 的 ~22 KB／22 kHz 不符：重新导出或改文件
    - [ ] P4（低）`localSfxBudgetBytes` 256 KB 无对应设定或检查：在 `ReleaseConfig` 或 gate 脚本加预算检查
    - [ ] P5（低）`README.md` 过期（第 17 行 `SaveContract.js`、v1.0 标题、核心清单缺 `ChallengeArchive.js` 与 `SpotHash.js`）及 `project.config.json` 的 `description`
    - [ ] P6（低）`verify_wechat_launch_gate.py` 偏弱：PASS 栏位改依 `errors` 动态产生，gate 4/5 改逐行扫描字串字面量
    - [ ] P7（低）(a) 文件改为「4 个杂凑函数＋1 个 RNG」；(b) `build_demo_right_pairs.py` 绝对路径改参数或相对路径并记录正本左图来源；(c) 请先生确认「最近 20 场」是否含失败局
  - [ ] 6.2 重跑 `node --check`、`verify_spot_pairs.py`、`verify_wechat_launch_gate.py`，把结果补入复核报告
  - _需求：2、4、8、13、14_

- [ ] 7. 真机三项
  - [ ] 7.1 铭文小屏复核（大明宣德年制、奉华、三、官在小屏可辨）
  - [ ] 7.2 切后台返回：确认 `wx.onShow` 后 BGM 恢复、画布尺寸正确
  - [ ] 7.3 右图 Mask 精修：保持局部像素蒙版编辑，差分连通块仍严格等于 5，12 图仍不超过 1.0 MB
  - _需求：11.6、12.3、13.1–13.4、15.1_

- [ ] 8. 补回测试脚本
  - [ ] 8.1 若包内仍缺，补回 `tools/test_v11_modes.js`（收据称 56 项）
  - [ ] 8.2 若包内仍缺，补回 `tools/test_spothash_parity.js`（收据称 46 项）
  - [ ] 8.3 确认两者不被打入小游戏包（`packOptions.ignore` 已排除 `tools`）
  - _需求：7、10、15.2_

- [ ] 9. 文件更正
  - [ ] 9.1 `README.md` 第 17 行 `SaveContract.js` 残留引用改为 `SpotHash.js`
  - [ ] 9.2 确认 `core/AssetManifest.js` 等档案中无对 `SaveContract` 的引用
  - _需求：10.4、15.3_

- [ ] 10. 待先生确认的裁定
  - [ ] 10.1 向先生确认 GDD §8.2「主线最高 2 星」，确认前不定案
  - [ ] 10.2 若被推翻，另开任务调整星级阈值或主线计分
  - _需求：8.1–8.4_

- [ ] 11. v2.0 扩容排期（来源 `second-app-design-v2.md`：未提供）
  - [ ] 11.1 12-20 达 36 关
  - [ ] 11.2 2027-01-25 达 108 关
  - [ ] 11.3 2027-03-15 达 216 关
  - [ ] 11.4 取得 `second-app-design-v2.md` 后补齐每阶段的关卡构成、主包与分包预算、存档分片迁移策略
  - _需求：15.4、15.5_
