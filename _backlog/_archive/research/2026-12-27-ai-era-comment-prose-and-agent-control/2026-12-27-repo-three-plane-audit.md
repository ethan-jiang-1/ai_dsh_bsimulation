---
topic: ai-era-comment-prose-and-agent-control
intent: 记录 HEAD f35ca518 经独立 AST 标定、逐行源码核验与 800+ 历史逃逸缺陷考古后的三层实证基线台账（v2），纠偏 v1 启发式计数偏差
---

# 三层资产只读体检与逃逸考古台账（v2 · 2026-12-27）

> 基线提交：`f35ca5187d53ee12760b235394b363d55496abf8`（2026-12-27，紧接同日 `4156c26b` `agent-surface-budget`）。
> 测量方法：TypeScript Compiler API 真实 AST 扫描 + 逐行源码核验 + `defect-families.json`/`escape-stats.json` 历史逃逸考古 + `surface-audit`/`rule-enforcement`/`backlog:gc --dry-run` 只读执行；未改动任何产品源码，未跑带 key L3.5 live 模型。

---

## 1. 逃逸缺陷历史考古（Counterfactual Archaeology）

数据源：`probes/analyze/defect-families.json`（42 个注册缺陷家族）+ `_backlog/_archive/escape-stats.json`（800+ 历史已修缺陷分日桶）。

| 资产面 / 缺陷机制 | 历史实测逃逸规模 | 代表家族 / 证据 | 对本次决策的含义 |
|---|---:|---|---|
| **Plane 1：传统代码低质量注释** | **0 起** | 无任何缺陷家族或 bug 归因于代码注释冗长/格式问题 | 证实绿方 ROI 判断：绝不为假想痛点新造自然语言注释门禁或全仓扫荡 |
| **Plane 2：模型可见提示词/手册与运行态脱节** | **22+ 起** | `doc-command-truth`（12 起，2026-12-09）、`preset-instruction-truth`（8 起，2026-12-09）、`doc-runtime-parity-gap`（`BUG-1061`，2026-12-23）、`BUG-1211`（2026-12-26，`skill-and-scaffold-order-method-journal-drift`） | **已证实的活跃复发缺陷类**，且 `HEAD` 仍存在 6 处未拦截活体冲突与 6 处发版符号外泄，值得做精准确定性止血与闭集防线加固 |

---

## 2. 第一层：传统代码 AST 注释、抑制、悬空 JSDoc 与撒谎类型实测

### 2.1 六大代码根汇总与真实 AST 校准

| 代码根 | 文件数 | 总行数 | 注释行数（占比） | 真实 AST 行内抑制 | 真实 `used to` 变更旁白 | 说明 |
|---|---:|---:|---:|---:|---:|---|
| `packages/bizsim-pack/src` | 169 | 67,416 | 4,060 (6.0%) | **0** | **7** (0.01%) | 剔除 `"used to <verb>"` 被动用途与 `no longer exists` 运行态误报 |
| `packages/bizsim-pack/scripts` | 30 | 4,794 | 337 (7.0%) | **0** | 0 | 含 1 处 `reviewer4 finding 5`（`lifecycle.ts:321`） |
| `checks` | 80 | 20,833 | 1,178 (5.7%) | **0** | 0 | `static-shapes.ts:157-163` 为正则字面量，非注释；含 2 处 CI `run <id>` |
| `tools` | 48 | 14,550 | 1,158 (8.0%) | **0** | 1 | `defect-class.ts:1` |
| `probes` | 42 | 18,758 | 1,388 (7.4%) | **0** | 0 | 含 2 处 `reviewer5`（`dom-replay.ts:2077,2140`） |
| `tests` | 436 | 138,084 | 4,067 (2.9%) | **4**（负向类型测试） | — | 唯一 4 处 `@ts-expect-error` 位于 `tests/contracts/state-truthful-types.spec.ts:81-87` |
| **合计** | **805** | **264,435** | **12,188 (4.6%)** | **0（非测试）** | — | 非测试 5 根 TS AST 注释节点总数 = **1,780**（JSDoc 1,386、`//` 374、`/*` 20） |

### 2.2 v1 误判纠偏记录（`BUG-NNN` 可解析性与 `trust-proof.ts`）

- **`BUG-NNN` 注释 100% 在 `HEAD` 可解析，0 裸卡号**：非测试 5 根共 191 处提及（126 个去零填充唯一 ID）：3 处位于磁盘热窗 `_backlog/_archive/bugs/`，其余 **188/188 全部命中 `_backlog/_archive/ledger.json`**，可经 `pnpm backlog:history <id>` 从 Git L2 还原；且 **0/174** 条注释块属于无正文裸卡号（v1 误筛出的 3 条 `helpers.tsx:98`、`final.ts:50`、`dom-replay.ts:1598` 实查均为多行 `//` 连续注释的末行，正文完整自洽）。
- **`src/client/contract/trust-proof.ts:360-379` 纠偏**：实查 4 个函数均为客户端 Layer-1 公共契约目录的 `export function`，非内部私有助手，撤回 v1 将其标为冗余内部 JSDoc 的评价。

### 2.3 实证正反标定实验：AI 时代悬空/错挂 JSDoc（AST 探针）

用 TS Compiler API 遍历非测试 5 根所有声明节点的前置 `/** ... */` 连续块（`ranges.length >= 2`）：
- **未标定原始命中**：17 处，其中 **8 处为近邻反例（假阳性）**——无前置 `import` 的文件把合法模块头 JSDoc 紧贴在首个 `export` 的 JSDoc 上方（`src/shared/methods/types.ts:1->8`、`checks/quality/lint-ruleset.ts:4->15`、`checks/release/boot-page.ts:1->6`、`checks/release/vendor-artifacts.ts:5->34`、`tools/openspec/delta.ts:4->9`、`tools/release/dist-refresh.ts:5->14`、`probes/analyze/cli-io.ts:5->15`、`probes/e2e/dom-replay-geometry.ts:1->11`；注：蓝方亦误将其中 2 处算入了悬空清单）。
- **排除首条顶层语句（`sf.statements[0]`）模块头后**：精确命中 **9/9 真阳性、0 误报**：
  1. `packages/bizsim-pack/src/hitl/egress.ts:737->747`（**3 块叠罗汉**挂在 `expansionProbe` 上）
  2. `packages/bizsim-pack/src/lib/document.ts:734->739`（`registerRows` 文档挂在 `registerTable` 上）
  3. `packages/bizsim-pack/src/lib/gates/structure.ts:60->62`（`compassValue` 文档挂在 `visibleText` 上）
  4. `packages/bizsim-pack/src/lib/ledger.ts:128->137`（`Next free DEC-NNN` 挂在 `archivedDecisionLines` 上）
  5. `packages/bizsim-pack/src/lib/research.ts:168->170`（`Validate a draft research/plan.json` 挂在 `interface ResearchApproval` 上）
  6. `packages/bizsim-pack/src/lib/state.ts:500->509`（`Mutate state.json` 挂在 `interface AuditAppend` 上）
  7. `packages/bizsim-pack/src/lib/trace.ts:299->301`（`Read-only facts behind the trace` 挂在 `tailWorkingDirectory` 上）
  8. `tools/backlog/defect-class.ts:164->169`（`A repo-relative path` 挂在 `classAssetTokens` 上）
  9. `probes/e2e/dom-replay.ts:633->642`（`Mount the registered composer entry` 挂在 `interface ReplayOptions` 上）
- **独立孤立错位 JSDoc（非堆叠，AST 堆叠检查不覆盖，须人工归位）**：
  - `packages/bizsim-pack/src/hitl/egress.ts:46-56`：`The v2+ public-research guard...` 错挂在 `const SHELL_BARE_CLI` 上，距真正归属 `webEgressDecision`（L1317）错位 **1,260 行**。

### 2.4 Plane 1 其余已逐行确认的确定性错位

- **撒谎类型 + 虚假 JSDoc**：`packages/bizsim-pack/src/lib/brief-core.ts:31-35` 宣称 `DecisionBrief` 仅由校验解析器产出，但因 `ProjectionBrief` 字段全可选，`brief-core.ts:108` 直接把 `readJsonObject` 返回的未校验 `Record<string, unknown>` 传入 `adoptionGuardsOpen(brief)` 静默通过编译，迫使 L59 写下 `declared type is a claim` 供词。
- **公开导出过期计数**：`packages/bizsim-pack/src/host/typed-tools.ts:818-824` 宣称注册 3 个工具，实际 L834-839 注册 4 个（漏 `bizsim_enter_case`）。
- **死门禁修复指令**：`checks/gates/verify-no-unknown-casts.ts:154` 提示运行 `--prune`，但 L178-183 CLI 不解析 `--prune` 且 L164 已彻底退役该 baseline 文件。
- **死 `.mjs` 代码注释（2 处）**：`packages/bizsim-pack/src/lib/decisions.ts:228`（引用已迁移的 "commands/lifecycle.mjs"）、`packages/bizsim-pack/src/lib/pack-id.ts:128`（引用已迁移的 "checks/terms.mjs"）。
- **审稿编号 / CI Run ID CoT 泄漏（5 处）**：`scripts/bsim/commands/lifecycle.ts:321`（`reviewer4 finding 5`）、`probes/e2e/dom-replay.ts:2077,2140`（`reviewer5`）、`checks/gates/static-shapes.ts:52`（`run 49026865409`）、`checks/release/vendor-artifacts.ts:17`（`run 48720831164`）。

---

## 3. 第二层：模型可见提示词、Skill、配置与硬围栏对照实测

### 3.1 规模、双轨预算分裂与 `surface-audit` 基线

- `packages/bizsim-pack/presets/`：17 文件 / 719 行 / 51,005 B；`packages/bizsim-pack/scaffold/`：54 文件 / 1,630 行 / 63,985 B。
- `snapshots/surface/assembled.json` 真实常驻总预算（`tests/contracts/presets.spec.ts:259-268` 与 `openspec/rejected/agent.md:19` `R-015` 强制锁死）：
  - `totals.patchBytes` = **`16,404 / 16,500 B`（99.4% 满载，全 5 角色合计仅余 96 B）**
  - `lead.patchBytes` = `5,926 / 6,200 B`（余 274 B）；`totals.skillCatalogBytes` = `1,853 / 2,200 B`（余 347 B）。
- **双轨预算分裂**：`checks/gates/surface-source.ts:40` 写了 `lead/preset.patch.yml: 6800`（比 `presets.spec.ts:259` 的 `6200` 宽松 600 B），且 L41 残留已低于 4,096 B 的 `basis/SKILL.md: 4730`（实际 3,742 B）。
- `4156c26b` 上下文纠偏：`start/SKILL.md`（6,240 / 6,270 B）与 `AGENTS.md`（7,820 / 7,900 B）为同日 04:48 刻意紧贴当前体积设定的反膨胀棘轮，并同步拆分了 `<4KB` 主题页 `COMMUNICATION-*.md` / `OPERATIONS-*.md`。
- 单行高密压块实测：`simulate/SKILL.md:11` 单行 1,126 B、`synthesize/SKILL.md:34` 720 B、`lead/preset.patch.yml:23` 576 B、`start/SKILL.md:36` 512 B。

### 3.2 逐行核实的 6 处活体矛盾（手册/模板 vs 硬代码围栏/同载规则）

| # | 冲突双方（均已逐行核验） | 实际运行态后果 |
|---|---|---|
| **C1** | `scaffold/templates/run/reference/OWNERS.md:20-21`（写 Lead 写 `decisions/DECISIONS.md` 与 `journal.md`；L17 漏列 `assessment/DECISION.json`） vs `src/hitl/egress.ts:219-223,232-237`（硬拒 `JOURNAL_WRITE_DENIED` / `DECISIONS_WRITE_DENIED`） | 诱导 Lead 直接改受保护文件并撞硬围栏 |
| **C2** | `src/hitl/egress.ts:228-229` 围栏报错本身写 `bsim research plan\|approve` + `OPERATIONS-HITL.md:20` 写 `record research approve` vs `egress.ts:539-546` 硬拒代理运行 `bsim research approve`（`intake/SKILL.md:31-35` 明文禁止） | 围栏报错反过来诱导代理执行另一个必被拒的命令 |
| **C3** | `presets/lead/preset.patch.yml:21`（`再写 FINAL.md、present 声明、过 brief/final 门禁后 publish`） vs `deliver/SKILL.md:42-46` & `publish.ts`（先过 `brief`/`final` → `advance --to closed` → `present` → `publish`） | 常驻人设给出错误交付工序并漏掉 `advance --to closed` |
| **C4** | `presets/lead/skills/multi-period-cashflow/SKILL.md:8`（`./bin/bsim init ...`） vs `start/SKILL.md:8-9`（建案前 `./bin/bsim` 不存在，须走 profile `cli.mjs`） | 建案前执行直接 ENOENT 失败 |
| **C5** | 每轮同载的 `scaffold/AGENTS.md:17-18`（`Only H0/H1/H2... recommended first`） vs `lead/preset.patch.yml:19`（`H2 不加 (Recommended)`） & `basis/SKILL.md:33`（`basis_authorize` 独立问卡） | 同回合系统提示词互相否决 |
| **C6** | `COMMUNICATION-RULES.md:14-15`（面向用户正文禁出现 `H0/H1/H2`） vs `COMMUNICATION-ZH.md:48`（`进入 H2 采纳决定`）& `COMMUNICATION-EN.md:57`（`go to the H2 adoption decision`）；且 `COMMUNICATION-ZH.md:35,48` 全角 `（Recommended）` 矛盾 L77 半角 `(Recommended)` | 示范模板自带规则禁词 |

### 3.3 逐行核实的 6 处发版仓内符号外泄（绕过既有 `carrier-consistency.spec.ts:44` `REPO_LEAK_RE`）

1. `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md:11`：`(R-033)`
2. `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-STATE.md:38`：`D89/D90 record this; T-006 was re-scoped`（已删除旧账本号 + 仓内触发器）
3. `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md:11`：`comparisonSet(runDir)`（内部 TS 函数签名）
4. `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md:18`：`the decision-brief spec`（发版包不存在的 OpenSpec 规格名）
5. `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md:73`：`check.mjs`（+ `tests/contracts/doc-contract.spec.ts:66`）
6. `packages/bizsim-pack/src/host/typed-tools.ts:888,898`：运行时工具拒绝提示返回 `(R-014)`

### 3.4 `gate-hints.ts` 现状实查

- `packages/bizsim-pack/src/lib/gate-hints.ts`（357 行）已落地并零影子导入各门禁常量，接入 `typed-tools.ts:520` 与 `scripts/bsim/commands/check.ts:83`（`--json` 模式）。
- 现存 3 处结构短板：`BASIS_HINT_RULES` 等规则将多字段枚举拍扁进单一 `allowed_values` 数组（如 L62 混拼 `ROLES + MATERIALITIES + USE_MODES + STATUSES`）；非 `--json` 的 `bsim check` 与 `bsim advance` 失败路径未输出 hints；`bizsim_check` 尚无写前 `explain` 查询模式。

---

## 4. 第三层：流程、规范与归档基线及实锤事实错误

- 体量汇总：根入口 4 文件 / 36.6 KB；`docs/` 33 文件 / 539.0 KB；`openspec/` 活区 39 文件 / 380.4 KB（含 `specs/` 232 KB、`rejected/` 70.9 KB、`policies/` + `methods/` + 顶层 77.5 KB）；归档区 700 文件 / 5.54 MB（已被 `.rgignore` 屏蔽，远低于 `T-033` 4,000 文件 / 30 MB 阈值）。
- `pnpm tsx probes/analyze/rule-enforcement.ts`：`charter invariants: 17; enforced by a resolving detector: 17; 无: 0`。
- `pnpm backlog:gc --dry-run`：默认仅清理 14/279 个文件（`bugs=3, issues=11, research=0`），占比 66.4% 的归档 `research/`（2.56 MB / 170 文件）默认跳过。
- **已逐行核实的 5+ 处权威区与衍生区硬事实漂移**：
  1. `openspec/rejected/repo.md:62-64`（`R-052`）：仍写 `.spec.mjs` / `.e2e.mjs` / `.entry.mjs`（实已全面迁 `.ts` 并禁新建 `.mjs`）；
  2. `openspec/specs/agent/orchestration/spec.md:218`：写所有 `bizsim_*` 落在 `BIZSIM_TYPED_TOOL_NAMES`（实缺 `bizsim_enter_case`）；
  3. `docs/architecture/run-state.md:50-53`：仍写 PEV-C 仅查单个 `state.active_candidate` 且 `candidates` 无 `active_candidate` 即失败（与 L140 多候选 `comparisonSet` 冲突）；
  4. `docs/architecture/roles-and-pev.md:21,56`：Lead 工具表缺 4 个 `bizsim_*` 工具，且 L56 写 PEV-A 耗尽升 H1（实走 `human_review_required` + `bsim block`）；
  5. `docs/engineering/surfaces.md:23`：写 `21-gate aggregate`（`GATE_LIST` 实为 32 门禁）；`docs/engineering/code-discipline.md:45` 仍要求维护 `coverage-baseline.json`（与已禁用 `test:coverage` 的 `R-053`/`AGENTS.md` 矛盾）；`docs/engineering/testing.md:36-49` 相邻两段重复。
