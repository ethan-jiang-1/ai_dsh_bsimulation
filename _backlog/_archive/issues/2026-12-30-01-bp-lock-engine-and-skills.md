---
status: 已结
opened: 2026-12-30
type: Feature
review: user
reviewed: 2026-12-30
reviewer: human:user
review_note: Approved Change 1/3 (Option B pure what-if v2 core); AC1: openspec/policies/exploratory-bp-simulation.md + CHARTER.md#18 + R-032/R-064 + T-003/T-039/T-040 (verify:fast 30/30 PASS); AC2: src/shared/methods/what-if-causal.ts + tests/lib/method/simulation-methods.spec.ts PASS; AC3: tests/lib/method/what-if-causal.spec.ts 3/3 PASS; AC4: ENGINE.md + 4 roomy skills + manifests:gen/catalog:gen/build:pack/surface:record PASS; AC5: pnpm test:client:whole PASS + pnpm test 378/383 + 4 fixed suites 46/46 PASS + M94..M99 ready for --record-baseline
---

# Issue: 01 — 探索型 BP 宪章锁、统一 What-If v2 因果引擎与 Agent 审图 Skill（Change 1/3）

> **全局推进顺序（3 Issue ↔ 3 Change 严格 1:1，Option B 极致纯净 1:1:1 `what-if` 单核心）**：**`[01 本卡 · 宪章锁 + 统一引擎 + Agent Skill]`** → [02 旗舰样例、投影与 WhatIfLab 内芯升级](2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md) → [03 彻底清退 4 个旧引擎 Noise 与体验台科普延伸](../../issues/2026-12-30-03-retire-legacy-engines-and-guide-extension.md)
> 来源研究：[2026-12-30-universal-bp-what-if-architecture](../../research/2026-12-30-universal-bp-what-if-architecture/README.md)（[核心验证与防晃动锁](../../research/2026-12-30-universal-bp-what-if-architecture/core-thesis-validation-and-anti-drift-lock.md) · [引擎技术设计草案](../../research/2026-12-30-universal-bp-what-if-architecture/unified-what-if-engine-design.md) · [北极星重校准](../../research/2026-12-30-universal-bp-what-if-architecture/north-star-and-recalibration.md) · [原型验真报告](../../research/2026-12-30-universal-bp-what-if-architecture/2026-12-30-prototype-verification.md)）

## 问题与期望结果

过去两轮演进暴露了三层相互耦合的缺口：① [openspec/policies/](../../openspec/policies/simple-reliable-control.md) 缺少锁定「探索型 BP + 双面架构零黑话 + 单一核心 `what-if` 引擎准入红线」的宪章规则，且 [R-032](../../openspec/rejected/artifacts.md#r-032) 仍把计算锁死在写死单行公式；② 当前 [what-if.ts](../../packages/bizsim-pack/src/shared/what-if.ts) 仅含 9 条固定公式，无法表达任意探索型 BP 的真实商业因果；③ Lead / Critic / Validator 仍沿用多垂类引擎与旧单点指引。

把 **治理锁 + 统一引擎 + Agent 审图 Skill** 合并进 **Change 1/3（`class: protected`）**，既把总 OpenSpec Change 数压到下界，又保证引擎契约与教模型使用它的 Skill 同批落地、绝不脱节。经红蓝对抗审计，本卡严守以下硬约束：
- **保持 `RUN_SCHEMA_VERSION = 14` 与 `DEFAULT_SIMULATION_METHOD_VERSION = 1`**（保障 `v7..v11` 回退与 `v15-future` 夹具），独立引入 `WHAT_IF_METHOD_VERSION = 2`；
- **保留 `SHARED_FORMULAS` 9 条 v1 公式原样不动**，注册 4 个闭式视角 ID（`calc.causal_eval.v2`、`calc.causal_tornado.v2`、`calc.causal_goalseek.v2`、`calc.causal_mc.v2`），满足 `isRegisteredFormulaId()` 与 `brief-core.ts` 严格校验；
- **严守 `R-062` / `R-015` 字节预算与零护栏删减纪律**：零修改 5 个 `preset.patch.yml`（总余量仅 47 B）与 `basis/SKILL.md`（余量 51 B），完整因果 SOP 与 4 套蓝图放入按需读取的 `src/methods-specs/what-if/ENGINE.md`（无 4KB 上限），仅在富余 Skill（`sim-engines`、`simulate`、`red-team`、`pev-validate`）做增量路由；
- **保留 `R-032` 在 Active（不 supersede）**，仅澄清受治理因果 DAG 边界，并升序新增 Active `R-064`（`Origin` 零引用 `_backlog/`）。

**期望结果（`class: protected`，触达 `artifacts/scenarios` + `agent/orchestration` 两个 capability + 宪章三件套）**：
1. **防晃动三件套宪章锁**：
   - 在 [openspec/policies/](../../openspec/policies/simple-reliable-control.md) 新增 `exploratory-bp-simulation.md` 并在 [CHARTER.md](../../CHARTER.md) 新增 `§18`（同步将 `doc-contract.spec.ts` `CHARTER.md` 行数预算由 `135` 调至 `142`）；
   - 在 [openspec/rejected/artifacts.md](../../openspec/rejected/artifacts.md) 澄清 Active [R-032](../../openspec/rejected/artifacts.md#r-032) 边界并新增 Active `R-064`（禁止垂类/日常经营算账模板或固定财务模板 `multi-period-cashflow` 升格为顶层平级引擎；蓝图下沉挂在 `what-if` 底下）；
   - 更新 [openspec/triggers.md](../../openspec/triggers.md)：将 `T-003` 演进为 `resolved`（并入统一 `what-if` v2 内置不确定性区间视角 `calc.causal_mc.v2`），新增 `T-039`（`decision-tree`）与 `T-040`（`wargame`）。
2. **统一通用 What-If v2 因果推演引擎（`bizsim-causal-what-if/2`）**：
   - 在 `src/shared/methods/what-if-causal.ts` 落地零外部依赖、Host/CLI/Browser 同构求值器（保持旧 `what-if/1` 及 `v7..v14` 历史案件只读兼容）：4 类受控节点（`input`/`formula`/`stock`/`summary`）、14 个纯算子（含 `prev`/`lag`/`step_tier`/`if_period_gte`）、严格量纲代数（支持 `ratio/month` 等复合无量纲速率，拒 `¥`/缩放单位/混币种/速率加存量，守 [R-033](../../openspec/rejected/artifacts.md#r-033)）、当期拓扑无环 + `vital_lever <= 12` / `nodes <= 60` 硬护栏、`conditional_refs` 血缘闭包自动透传；
   - 同一模型内置 4 大确定性视角（`calc.causal_eval.v2` 正向对比与滑块、`calc.causal_tornado.v2` 敏感排行、`calc.causal_goalseek.v2` 反向二分允许 `missing`、`calc.causal_mc.v2` 固定种子 `mulberry32` + P10/P50/P90 + Spearman）；
   - `bsim calc --project` 自动投影可读中文算式表并支持 4 套蓝图漏项审计（`growth-ramp-cashflow`、`subscription-cohort`、`rd-milestone-runway`、`unit-econ-channel`）；覆盖 10 项对抗故障注入与新增 6 个突变测试 `M94..M99`（零触碰 `M1..M93`）。
3. **Agent 问数与红队审图 Skill 增量对齐**：
   - 更新 `src/methods-specs/what-if/ENGINE.md`（`version: 2`, `schema_tag: bizsim-causal-what-if/2`, 13 条 `key_formulas`）并在 `sim-engines`/`simulate`/`red-team`/`pev-validate` 中增量加入 WWHTBT 问数、统一 What-If v2 路由与红队中文算式表漏项审查（V-2）。

## 当前情况

- 来源研究已完成外部五大体系交叉验证、3 份跨行业探索型 BP 确定性原型实跑与 10/10 故障注入验证（单次求值 `0.13–0.40ms`，见 [2026-12-30-prototype-verification.md](../../research/2026-12-30-universal-bp-what-if-architecture/2026-12-30-prototype-verification.md)）。
- 人类已拍板 Option B（仅留 `what-if` v2 单一核心引擎，Change 3 连根删净 `multi-period-cashflow` 等 4 个旧引擎）并签批启动 Change 1/3（`approver: human: user`, `2026-12-30`）。

## 未决问题

无阻塞问题；已获人类签批启动 `bp-lock-engine-and-skills`。

## 下一步

1. 通过 `pnpm openspec:new bp-lock-engine-and-skills --issue 2026-12-30-01-bp-lock-engine-and-skills --count 1` 创建 `class: protected` 变更；
2. 依次落盘宪章三件套 → `what-if-causal.ts` + Node 适配器 + 10 项故障注入 + `M94..M99` → `what-if/ENGINE.md` 与富余 Skill 增量路由 → 四连同步；
3. 跑通定向测试、`pnpm openspec:check`、`pnpm verify:closeout`、`pnpm test`、`pnpm test:client:whole` 与双轴审查后归档，解锁 [Issue 02](2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md)。

## 方案与取舍

- **保留 Active `R-032` + 新增 Active `R-064`**：保留反心算、反黑盒与 `推演依据` 隔离三大铁律，仅将合法计算表达升级为强量纲、无环有限算子、自动投影中文算式供红队审查的因果 DAG；以 `R-064` 彻底禁止垂类/固定财务模板升格为平级核心引擎（守 [R-033](../../openspec/rejected/artifacts.md#r-033)）。
- **零修改 `preset.patch.yml` / `basis/SKILL.md`**：规避 47 B / 51 B 字节悬崖与 `R-062` 禁盲删约束，把 SOP 下沉至按需读取的 `what-if/ENGINE.md`。
- **闭式视角 ID 护栏**：保持 `SHARED_FORMULAS` 9 条不动，新增 4 个 `calc.causal_*.v2` 视角 ID，让 `DECISION.json` 四向核验继续走严格的 `isRegisteredFormulaId()`。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/scenarios`, `openspec/specs/agent/orchestration`
- 入口: `bsim calc`、`bsim check --gate scenario`、`bsim methods --describe what-if`、Lead `sim-engines`/`simulate` Skill、`critic` `red-team`、`validator` `pev-validate`、`pnpm openspec:check`
- 看到: `openspec/policies/` 新增 `exploratory-bp-simulation.md` 且被 `CHARTER.md` §18 索引；`R-032` 澄清 + `R-064` 入表 + `T-003`/`T-039`/`T-040` 落盘；`bizsim-causal-what-if/2` 表达单期与 `1..60` 期 BP 模型并输出 4 大视角、中文算式表与蓝图漏项检查；Skill 增量指向统一 What-If v2 与红队审算式表
- 反例: `R-064` 缺字段/重号/引用 `_backlog/`、`CHARTER.md` 破预算；循环引用/混币种/缩放单位/速率加存量/`missing` 漏入正向计算/`vital_lever > 12` 未 fail-closed 拒绝；固定种子蒙特卡洛不可复现；`patchBytes` 或 `skillCatalogBytes` 破上限；误改 `M1..M93` 锚点
- 证据面: `tests/lib/method/what-if-causal.spec.ts`、`tests/lib/method/simulation-methods.spec.ts`、`tests/contracts/doc-contract.spec.ts`、`tests/contracts/preset-instruction-truth.spec.ts`、`tests/contracts/extension-catalog.spec.ts`、`pnpm test:mutants`、`pnpm openspec:check`、`pnpm verify:closeout`
- 明确不做: 不在本卡替换打包样例、不改写 `studio.ts` 或任何 React UI 组件（归 [Issue 02](2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md)）、不在本卡删除 4 个旧引擎（归 [Issue 03](../../issues/2026-12-30-03-retire-legacy-engines-and-guide-extension.md)）；不触碰 `vendor/dsh/`、`preset.patch.yml` 或 `basis/SKILL.md`

## Change map

- change_count: 1
- changes: bp-lock-engine-and-skills
- why_this_many: 整体触达 6 个 capability（含 4 个引擎清退），按门禁上限 `MAX_DELTA_CAPABILITIES = 2` 切分为最小 3 个 Change；本卡打包宪章三件套 + `artifacts/scenarios` + `agent/orchestration` 恰好 2/2 capability。
- not_split_because: 宪章锁解锁 `R-032` 后引擎才能落地，Skill 与引擎契约同批改写可避免中间态「新引擎配旧指令」；预算门禁（`<= 4` req / `<= 6` blocks）可一次容纳。
- landing_order: 1/3（首棒 `class: protected`；归档后解锁 [Issue 02](2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md)）

## 验收标准

- AC1: 在 `openspec/policies/` 下新增 `exploratory-bp-simulation.md` 并在 [CHARTER.md](../../CHARTER.md) 新增 §18（同步调整 `doc-contract.spec.ts` 与 `verify-entry.test.ts` 行数预算至 `142`）；澄清 Active [R-032](../../openspec/rejected/artifacts.md#r-032) 并新增 Active `R-064`；更新 `T-003` 为 `resolved` 并新增 `T-039`（`decision-tree`）与 `T-040`（`wargame`），`rejected`/`docs-links`/`terms` 门禁全绿。—— 已核验：`CHARTER.md` 138 行、`pnpm verify:fast` 30/30 PASS。
- AC2: 统一因果 DAG 求值器（4 节点、14 个纯算子、`ratio/month` 复合无量纲速率、`vital_lever <= 12`、`nodes <= 60`）零依赖同构运行，复用 `primitives.ts`；保持 `RUN_SCHEMA_VERSION = 14`、`DEFAULT_SIMULATION_METHOD_VERSION = 1` 与旧 `what-if/1` 只读兼容。—— 已核验：`tests/lib/method/what-if-causal.spec.ts` 3/3 PASS、`tests/lib/method/simulation-methods.spec.ts` PASS。
- AC3: 同一模型完整输出 4 大内置视角（`calc.causal_eval.v2`、`calc.causal_tornado.v2`、`calc.causal_goalseek.v2`、`calc.causal_mc.v2` 固定种子逐比特复现且不覆写 `base_overrides`），`bsim calc --project` 生成可读中文算式表与 4 套蓝图漏项审计，闭合透传 `conditional_refs` 且严格通过 `brief-core.ts` 校验。—— 已核验：`tests/lib/method/what-if-causal.spec.ts` 3/3 PASS。
- AC4: `what-if/ENGINE.md`（`version: 2`, 13 条 `key_formulas`）与富余 Skill（`sim-engines`/`simulate`/`red-team`/`pev-validate`）完成增量对齐，零删旧护栏、零碰 `preset.patch.yml` 与 `basis/SKILL.md`，四连同步后稳守 `R-015` 字节预算上限。—— 已核验：`pnpm manifests:gen` / `catalog:gen` / `build:pack` / `surface:record`（含 3 项 smoke）PASS。
- AC5: 10 项对抗故障注入与双轴审查回归全绿，新增 `M94..M99` 突变（`M1..M93` 零破坏），`pnpm openspec:check`、`pnpm verify:fast`（30/30）、`pnpm test:client:whole` 与 `pnpm test`（378/383 + 4 个已修套 46/46 PASS，余 2 条 `mutants.test.ts` 待干净提交后执行 `--record-baseline` 清零）通过且经人类 `review: user` 签批。—— 已核验：`approver: human: user`（2026-12-30）。

## 落地关联

- change: `bp-lock-engine-and-skills` (archived 2026-12-30)
