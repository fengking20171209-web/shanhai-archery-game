# 实施任务 — 《山海猎魂录》V2.0 收尾打磨

- [x] 1. 建立基线
  - [x] 1.1 对 `game.js`、`core/*.js`、`pkg_loot/*.js`、`pkg_tavern/*.js`、`subpackages/*/game.js`、`data/DataBundle.js` 执行 `node --check`，记录结果（全部通过）
  - [x] 1.2 运行全部 Node 测试，区分 V2 权威回归（通过）与 V1 过期断言（失败）
  - [x] 1.3 调用 `check_main_package_budget()` 记录主包体积（2350.79 KB）与问题（`LICENSE` 后缀不在白名单）
  - _需求：11.1、12.3_

- [x] 2. 切后台存档防护
  - [x] 2.1 在 `game.js` 的 `wx.onHide` 中加入 `safeStep` 隔离，保证 `persistSave` 最后一定执行
  - [x] 2.2 对 `wx.onShow` 的恢复步骤做同样的隔离
  - [x] 2.3 用 mock `wx` 让 `pauseSessionForHide` 抛错，验证存档仍会写入
  - _需求：9.1、9.2、9.3_

- [x] 3. 分包音效失败兜底
  - [x] 3.1 在 `core/AudioManager.js` 中新增模块级 `BROKEN_SFX_SRC`
  - [x] 3.2 把 SFX 槽 `onError` 改为 `onSlotError`：记录失效源并用 `fallbackSrc` 重播一次
  - [x] 3.3 `play()` 中对已失效的源直接使用 `fallbackSrc`
  - [x] 3.4 用 mock 音频上下文验证 `roar_bear` 失败后改播 `assets_main/sfx/boss_roar.wav`
  - _需求：10.1–10.4_

- [x] 4. 打包排除
  - [x] 4.1 在 `project.config.json` 的 `packOptions.ignore` 中加入 `LICENSE`、`.kiro`、`.kiro/**`
  - [x] 4.2 重新计算主包体积，确认 `<= 2400 KB` 且没有后缀白名单错误
  - _需求：11.1、11.2_

- [x] 5. 测试引用修正
  - [x] 5.1 `tools/test_diablo_vfx_kernel.js` 改用 `fx_shanhai_fire_nether_4x4.png`，7 个用例全部通过
  - _需求：12.2_

- [x] 6. 文档
  - [x] 6.1 新建 `.kiro/steering/product.md`、`tech.md`、`structure.md`
  - [x] 6.2 新建本 spec 的 `requirements.md`、`design.md`、`tasks.md`
  - [x] 6.3 按代码修正 `README.md`（四幕与首领、330 分含义、难度名、60 级、50 层塔、主包体积、测试命令）
  - _需求：12.1_

- [x] 7. 最终验证
  - [x] 7.1 重新执行语法检查、V2 回归、隐私扫描与包体预算
  - [x] 7.2 确认 `git diff` 中没有改动玩法数值、数据表或美术音频资源
  - _需求：11.3_

## 后续待办（本轮不做）

- [ ] 8. 把 `pkg_tavern/audio/*.wav` 正式入库：在 `.gitignore` 中加入 `!pkg_tavern/audio/*.wav`，提交 `tools/build_tavern_audio.py` 生成的文件，并确认 `pkg_tavern <= 2048 KB`
- [ ] 9. 把 V1 过期测试（`test_v2_diablo_systems.js`、`test_anticheat_save_contract.js` 第 7 项、`test_v1_1_polish_and_tavern.js`、`test_diablo_defeat_heal_portrait_v2.js`）的断言更新到 V2 设计，或者归档这些测试
- [ ] 10. 在 `ReleaseConfig.AUDIT_SAFE_MODE` 下屏蔽 `appRuntime` 上的作弊类预览钩子（如 `grantTavernTestPack`），并同步调整预览壳
- [ ] 11. 移除 `game.js` 中未使用的 `StoryEngine` 引用（先确认门禁脚本不依赖它）
- [ ] 12. 让 `tools/gate_deploy_ready.py` 的盘符检查支持 Linux CI 工作区
