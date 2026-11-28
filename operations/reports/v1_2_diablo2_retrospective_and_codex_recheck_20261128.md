# 《山海猎魂录》V1.2 暗黑2十槽重构工程复盘与 Codex 二次复核报告

- **复盘时间**：`2026-11-28T12:52:00-05:00`
- **仓库与分支**：`H:/Projects/wechat-miniapps/shanhai-archery-miniapp`（`feat/v2.0-diablo-online`）
- **基线包体与门禁状态**：主包 **`2397.63 KB`（`2.341 MB <= 2400.00 KB`，0 KB 主包贴图/音频增量）**，`pkg_loot` **`609.51 KB`**，六套 Node 单测 + 隐私扫描 + 画布贴图门禁 + 双分辨率无头冒烟 + 发版门禁全绿。

---

## 一、工程目标达成度对照复盘

1. **几何与视觉 1:1 复刻闭环**：
   - `pkg_loot/DiabloSlateSystem.js` 严格按 `10列×6行` 左闭右开区间绘制上半截 10 个不等比例深黑凹陷石槽（正手/副手 `2u×4u`、头/腿/脚 `2u×2u`、胸 `2u×3u`、腰 `2u×1u`、项链/左戒/右戒 `1u×1u`），紧接 `8px` 石棱分隔线与 `10列×4行` 行囊网格（右 2 列 8 格护身符生效区）及底部居中猎金框。
   - 自适应单元 `u` 在 `390×844` 下取 `33px`、`375×667` 下取 `31px`（`panelY=94px` 避让微信胶囊，`panelBottom=516px <= 667px` 单屏无外滚动条），经独立视觉子代理对 4 张实屏截图逐帧核验 0 叠字、0 截断、0 英文。
2. **数值守恒、防刷锁血与老档无损兼容**：
   - 实装老档 `5->10` 槽无损迁移、`(level - 1) * 5 + permanentQuestPoints - spent` 自由潜能点自动回填、双戒唯一 `uid` 防双穿、五抗 `75%` 硬顶亮金与负抗血红警示算式，以及穿脱/加点/洗髓全链路 `Math.round((hp / oldMaxHp) * newMaxHp)` 等比例锁血。

---

## 二、本轮五大实战踩坑与根因深度剖析

### 踩坑 1：`loadSave` 默认木弓覆盖旧五槽 `weapon` & 对象替换导致 `AutoEquipSystem` 引用悬空
- **失败现象**：单测 `Assertion 11A` 加载旧版 `{ equipped: { weapon: old_w1 } }` 后 `mainHand` 变成 `starter_pine_bow`；随后 `test_v1_1_polish_and_tavern.js` 中 `AutoEquipSystem` 自动换装后 `mainHand` 变回 `null`。
- **真实根因**：
  1. `createDefaultSave()` 自带非空 `def.equipped.mainHand = starter_pine_bow`，`Object.assign(def.equipped, saved.equipped)` 在 `migrateEquipped5To10` 之前执行，导致 `mainHand` 已有值而跳过了 `rawEq.weapon`；
  2. 初版 `migrateEquipped5To10` 每次构造新对象 `saveState.equipped = nextEq`，而 `AutoEquipSystem` 先取了局部变量 `const eq = sv.equipped` 再调 `computeEffectiveStats(sv)`（内部触发 `migrateEquipped5To10`），致使 `eq` 指向被丢弃的旧对象。
- **终局修复**：在 `loadSave` 合并前先将旧键 `weapon` 对齐至 `mainHand`，并将 `migrateEquipped5To10` 改为**原地修改 `saveState.equipped`**（同时消除了 `computeEffectiveStats` 中的一次临时对象分配）。

### 踩坑 2：JS `-0`（负零）触发 `assert.strictEqual` 严格相等断言失败
- **失败现象**：凡尘境 `shaPressurePct === 0` 时，`stNorm.resistPenalty` 实测为 `-0`，导致 `assert.strictEqual(stNorm.resistPenalty, 0)` 失败。
- **真实根因**：`const effResistPenalty = -shaPressurePct;` 在 `shaPressurePct === 0` 时生成 IEEE 754 `-0`，`Object.is(-0, 0)` 为 `false`。
- **终局修复**：统一改用显式三元守卫 `shaPressurePct > 0 ? -shaPressurePct : 0`。

### 踩坑 3：初版 `LootLockerCeremony` 映射改动破坏历史单测契约 & 非确定性暗金工厂
- **失败现象**：`test_shanhai_fusion_upgrade.js:464` 断言 `resolveLootIconId(青丘九尾佩) === 'eq_pendant_jade'` 失败；`generateEquipmentByRarity('unique', 'nightmare', 'u_shennong_ring')` 有 52% 概率随机返回穿云弓。
- **真实根因**：直接改动了开箱模块 `EXACT_ITEM_ICON_MAP` 的旧物品返回值；且 `LootEngine.js` 对 `rarity === 'unique'` 无差别套用了 `rand() < 0.48` 的首领掉落偏好概率。
- **终局修复**：保持 `LootLockerCeremony.resolveLootIconId` 历史映射 100% 不变，在 `DiabloSlateSystem.js` 内部独立维护 `D2_SLATE_ICON_OVERRIDES`；在 `LootEngine.js` 中区分无 `explicitRng` 的按 ID 精确构造（100% 命中 `preferredUniqueId`）与战斗随机掉落（保留 48% 权重）。

### 踩坑 4：门禁中文模板正则误报与 `MartialArts` 方法名拼写偏差
- **失败现象**：`gate_deploy_ready.py` 报 `DiabloSlateSystem.js:1210` 中文字符串混入英文；审查同段代码时顺带发现第 1217 行调用了不存在的 `MartialArts.investSkillPoint`。
- **真实根因**：嵌套反引号模板 `` `重数 ${curLv}${bonusLv > 0 ? `+${bonusLv}` : ''}/10` `` 被正则截断后将 `bonusLv` 识别为字面量文本；武艺子视图未核对 `MartialArts.upgradeMartialSkill` 导出签名。
- **终局修复**：拆出前置变量 `bonusSuffix` 消除嵌套反引号，并将技能参悟回调修正为 `MartialArts.upgradeMartialSkill(save, sk.id)`。

### 踩坑 5：Windows 4 核并发跑重型门禁争用超时与 CP936 控制台编码崩溃
- **失败现象**：`run_checks` 并发启动 `gate_deploy_ready.py` 与 `smoke_web_preview.py` 超时；未设 `PYTHONIOENCODING` 时输出中文触发异常。
- **真实根因**：两个脚本均会密集拉起 Node 子进程或争夺 `:18090` 预览端口与 Chromium 实例。
- **终局修复**：重型门禁与无头浏览器冒烟严格串行执行，固定携带 `PYTHONIOENCODING=utf-8` 与 `NO_PROXY=localhost,127.0.0.1,::1`。

---

## 三、首轮审计 4 项问题整改对账单（供二次 Codex 复核逐项核验）

| 编号 | 首轮等级 | 首轮定位 | 整改落点与实现机制 | 单测覆盖 |
| :--- | :--- | :--- | :--- | :--- |
| **F-1** | **P1** | `DiabloSlateSystem.js:1521` 单仓 `.slice(0, 60)` 无翻页，存入超 60 件器械后溢出项不可见 | `DiabloSlateSystem.js:1550-1636`：按分仓全量构建 `allVaultEntries`，新增 `ui.stashPageByTab[activeTab]` 与 `仓页X/Y` 翻页钮（快捷行囊带同步支持 `行囊X/Y` 20 格翻页），240 格藏品 100% 可达 | 二次复核已确认 |
| **F-2** | **P2** | `SaveContract.js:2410` 满包时用双手兵器替换双持手弩，移 1 退 2 溢出 | `SaveContract.js:2414-2418`：改用动态 `getEffectiveBagCap(saveState)`（兼容 `bagCapBonus`），前置拦截 1 换 2 行囊溢出 | `test_v2_diablo_systems.js` (11F/11G) |
| **F-3** | **P2** | `CharacterProgression.js:552` 单趟仅对比裸属性，且 4 轮上限在逆序 >4 跳依赖链下未达不动点 | `CharacterProgression.js:560-596`：上限扩至 `TEN_EQUIP_SLOTS.length`（10 轮 + `!progressed` 早停），数学保证任意十槽有向依赖链收敛至精确最小不动点 | `test_v2_diablo_systems.js` (11F/11G) |
| **F-4** | **P2** | `CharacterProgression.js:626` `requirements: null` 提前返回绕过 `reqLevel` | `CharacterProgression.js:626-628`：移除提前返回分支，所有装备统一先过 `reqLevel <= 28` 等级校验 | `test_v2_diablo_systems.js` (6/11F) |

---

## 四、Codex 二次独立复核深挖的 4 项联动边界与闭环修复

首轮整改后调用 `codex exec --sandbox read-only` 进行严格交叉复核，成功捕获并全量清零以下 4 项跨函数深层边界：

1. **R2-1（P1 · 满包+满 240 格大箱直穿双手重弩防截断丢装）**：
   - **检出根因**：`equipFromQiankunStash`（`core/SaveContract.js`）在行囊已满且大箱恰好存满 240 件时，若披挂双手兵器顶替主副手双持手弩，取出 1 件却退回大箱 2 件（升至 241 件），随后 `persistSave -> ensureQiankunStashState` 截断为 240 件导致静默吞装。
   - **闭环修复**：在 `SaveContract.js:3219-3226` 前置计算 `displacedCount` 与 `bagFree + stashFreeAfterTake`，空间不足时原子拒绝并提示腾出空位，零数据损毁。
2. **R2-2（P2 · 十槽逆序依赖链 10 轮精确不动点收敛）**：
   - **检出根因**：4 轮松弛在逆着 `TEN_EQUIP_SLOTS` 顺序排列的 5~9 跳合法装备链下无法收敛。
   - **闭环修复**：`CharacterProgression.js:560` 将迭代上界对齐为 `TEN_EQUIP_SLOTS.length`（10 轮 + 无新增即 `break`），常规 1~2 轮早停，极端逆序链 100% 精确收敛。
3. **R2-3（P2 · 不兼容副手属性前置双槽排除，防穿入后立刻自封）**：
   - **检出根因**：主副手双持手弩且副手提供属性加成（如 `+20 臂力`）时，穿戴双手重弩的门槛检查若仅排除 `mainHand`，会误借用即将被卸下的 `offHand` 属性放行穿戴，随后 `offHand` 退包导致新主手立刻沦为封印态。
   - **闭环修复**：在 `CharacterProgression.js` 支持 `excludeSlots` 数组，并在 `SaveContract.equipFromBag`、`equipFromQiankunStash`、`AutoEquipSystem.isItemWearable` 及 `DiabloSlateSystem.js` 背包格（`1032-1042`）/悬浮窗（`625-640`）中统一在 `!validateSlotCompatibility(item, offHand)` 时传入 `excludeSlots: ['mainHand', 'offHand']`。
4. **R2-4（P2 · 扩容行囊 `getEffectiveBagCap` 一致性）**：
   - **检出根因**：`equipFromBag` 与 `unequipSlot` 判满使用了静态常量 `MAX_BAG_EQUIPMENT (40)` 而非 `getEffectiveBagCap(saveState)`，误拦了拥有 `bagCapBonus` 扩容奖励的合法换装。
   - **闭环修复**：`SaveContract.js:2415` 与 `2444` 统一接入 `getEffectiveBagCap(saveState)`，并在 `test_v2_diablo_systems.js` (`Assertion 11G`) 增补全部 4 项回归断言。

---

## 五、Codex 终审签字回执（`VERDICT: ZERO_P0_P1`）

- **审计会话**：`codex exec --sandbox read-only`（Session `01a22344-f54d-77e2-bceb-c38ae2cd217c`）
- **终审结论**：**`VERDICT: ZERO_P0_P1`**（确认满包+满 240 大箱双退保护、十槽 10 轮不动点收敛、不兼容副手前置双槽排除、动态扩容上限及行囊格双持手弩判槽全部闭环，6 套单测与 `gate_deploy_ready.py` 100% 全绿）。
- **经验沉淀状态**：增量规则提案卡已同步至会话 Artifact `learning_proposal.md`（目标修补 `.agents/rules/00-studio-redlines.md` 与 `.agents/rules/01-engine-and-perf.md`，待用户确认后落盘）。

