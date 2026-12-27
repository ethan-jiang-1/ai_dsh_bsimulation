---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:73faa552-9218-4159-99b1-f8034821a81c
review_note: AC1: checks/gates/static-shapes.ts + tests/checks/gates/static-shapes.test.ts (12 stacked + 2 displaced JSDocs relocated, AST check added); AC2: packages/bizsim-pack/src/lib/brief-core.ts + tests/contracts/state-truthful-types.spec.ts; AC3: checks/gates/static-shapes.ts + checks/gates/verify-no-unknown-casts.ts + packages/bizsim-pack/src/host/typed-tools.ts + packages/bizsim-pack/src/lib/{decisions,pack-id}.ts + packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts + probes/e2e/dom-replay.ts + checks/release/vendor-artifacts.ts; AC4: openspec/rejected/repo.md (R-052 + R-062) + openspec/triggers.md (T-034) + docs/architecture/{run-state,roles-and-pev}.md + docs/engineering/{surfaces,code-discipline,testing}.md + tests/contracts/doc-contract.spec.ts
---

# Issue: 代码 AST 悬空 JSDoc / 撒谎类型与工程文档硬事实纠偏及机械防复发

> 来源研究：[2026-12-27-ai-era-comment-prose-and-agent-control](../../research/2026-12-27-ai-era-comment-prose-and-agent-control/README.md) · 三层实证台账：[2026-12-27-repo-three-plane-audit.md](../../research/2026-12-27-ai-era-comment-prose-and-agent-control/2026-12-27-repo-three-plane-audit.md)

## 问题与期望结果

经全仓 805 个 TS 文件 AST 标定、`PM-4` 爆破半径核查与 Plane 3 逐行核验，仓库存在一批确定的“结构性假注释、撒谎类型与文档硬事实漂移”；同时历史逃逸考古确认传统代码注释逃逸为 **0 起**，因此必须严守反过纠底线（不造自然语言正则门禁、不写第二套散文规范、不封杀可经 `ledger.json` 解析的 `(BUG-NNN)` 溯源标签）。

期望结果同时覆盖 **(a) 存量真问题修复** 与 **(b) 往后机械防复发与诚实边界**：

### (a) 存量真问题修复

1. **a1. 代码层确定性假注释与撒谎类型清理**：
   - 归位全仓 **12 处堆叠错挂 JSDoc**（`packages/bizsim-pack/src/hitl/egress.ts` L737–747、`packages/bizsim-pack/src/lib/document.ts` L734–739、`packages/bizsim-pack/src/lib/gates/structure.ts` L60–62、`packages/bizsim-pack/src/lib/ledger.ts` L128–137、`packages/bizsim-pack/src/lib/research.ts` L168–170、`packages/bizsim-pack/src/lib/state.ts` L500–509、`packages/bizsim-pack/src/lib/trace.ts` L299–301、`tools/backlog/defect-class.ts` L164–169、`tools/openspec/delta.ts` L4–8、`tools/release/dist-refresh.ts` L5–13、`probes/e2e/dom-replay.ts` L633–642、`tests/checks/gates/surface.test.ts` L72–74）与 **1 处错位 1,260 行的孤立 JSDoc**（`packages/bizsim-pack/src/hitl/egress.ts` L46–56 归位至 `webEgressDecision`）。
   - 修实 `packages/bizsim-pack/src/lib/brief-core.ts`（L31–35, L57–60, L108）：保持 `ProjectionBrief` 全局兼容与 `R-030` 全部运行时 fail-closed 校验不动，将 `adoptionGuardsOpen` 入参类型改实为 `unknown`（或联合未校验输入类型）、修正虚假“唯一产出者” JSDoc 并删掉 L59 供词。
   - 修正其余 9 处已核实静态错位：`packages/bizsim-pack/src/host/typed-tools.ts` L818（3→4 个工具）、`checks/gates/verify-no-unknown-casts.ts` L154（死 `--prune` 提示）、5 处审稿/CI 私号（`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` L321、`probes/e2e/dom-replay.ts` L2077/L2140、`checks/gates/static-shapes.ts` L52、`checks/release/vendor-artifacts.ts` L17）、2 处死 `.mjs` 注释（`packages/bizsim-pack/src/lib/decisions.ts` L228、`packages/bizsim-pack/src/lib/pack-id.ts` L128）。
2. **a2. 工程与治理文档 6 处硬事实漂移对齐（净减字节）**：
   - `openspec/rejected/repo.md` L62–64（`R-052` 历史后缀 `.spec.mjs` / `.e2e.mjs` / `.entry.mjs` 对齐现行 `.ts` 后缀，不改规则实质）。
   - `docs/architecture/run-state.md` L50–53（对齐同页 L140 多候选 `comparisonSet` 规则）。
   - `docs/architecture/roles-and-pev.md` L21, L56（补齐 4 个 `bizsim_*` 工具并修正 PEV-A 耗尽走 `human_review_required` + `bsim block`）。
   - `docs/engineering/surfaces.md` L23（删除过时的 `21-gate` 硬编码计数）。
   - `docs/engineering/code-discipline.md` L45（对齐 `R-053` / `AGENTS.md` 已禁用 `test:coverage` 的现实，移除过时 `coverage-baseline.json` 维护要求）。
   - `docs/engineering/testing.md` L36–49（删除相邻重复段落）。

### (b) 往后机械防复发（合入既有门禁/契约测试，`GATE_LIST` 保持 32）与诚实边界

1. 将经全仓 805 文件标定 **12/12 真阳、0 误报** 的 TS AST 连续堆叠 JSDoc 检查（排除 `firstNonImport` 处带空行分隔的合法模块头）合入既有 `checks/gates/verify-export-jsdoc.ts` 或 `checks/gates/static-shapes.ts`，并配正反双标定单测（实现提示：遍历源码根时切勿按目录 basename `"lib"` 全局跳过，因为 `packages/bizsim-pack/src/lib/` 是源码，只有 `packages/bizsim-pack/lib/` 是构建产物）。
2. 在既有 `checks/gates/static-shapes.ts` 中对非测试注释增加封闭令牌拦截：`\breviewer\d+\b`、`\brun\s+\d{9,}\b` 与封闭例外清单外的死 `.mjs` 模块引用（**绝不拦截**可经 `ledger.json` 解析的 `(BUG-NNN)`，**绝不添加**自然语言正则）。
3. 在 `tests/contracts/state-truthful-types.spec.ts` 补齐 `brief-core.ts` `adoptionGuardsOpen` 的类型边界契约测试。
4. 在 `tests/contracts/doc-contract.spec.ts` 导入真实 `BIZSIM_TYPED_TOOL_NAMES` + `BIZSIM_CASE_ENTRY_TOOL_NAME` 校验 `docs/architecture/roles-and-pev.md` 的 Lead 工具表，防止新增工具再次漏文档。
5. **诚实边界**：单块孤立错位 JSDoc 与自由文本语义漂移不造自然语言正则门禁（守 `R-050`），评审阶段直接复用 `vendor/dsh` 既有的 `dsh-prose-standard` 与 `dsh-trim-cot-leakage` 抽审 + `T-028` 周期巡检，不在 `docs/engineering/code-discipline.md` 新写第二套散文规范。

## 当前情况

- `PM-2` 全仓 805 文件 / 264,435 行 AST 标定完成：排除 `firstNonImport` 处带空行分隔的合法模块头后，精确命中 12 处堆叠错挂 JSDoc，人工逐条复核 12/12 真阳性、0 误报。
- `PM-4` 已确认 `adoptionGuardsOpen` 全仓只有 `packages/bizsim-pack/src/lib/brief-core.ts` L111 这 1 个调用点，不动 `ProjectionBrief` 全局 9 处引用即可锁死 1 文件爆破半径。
- 红蓝对抗双方 100% 一致驳回 Track 0 项：不在 `docs/engineering/code-discipline.md` 新写散文注释规范、不扩 `FORBIDDEN_SUPPRESSION` 到零复发的 `checks/` / `tools/` / `probes/`、不封杀可解析的 `(BUG-NNN)` 注释尾巴。

## 未决问题

- none（红蓝对抗、`PM-2` 805 文件 AST 标定与 `PM-4` 爆破半径核查已在来源研究中定性）

## 下一步

通过 `pnpm openspec:new code-ast-jsdoc-truth-and-doc-fact-sync --issue 2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync --conforms-to "artifacts/decision-brief::Current cases author DECISION.json as the sole brief source" --conforms-to "platform/host-runtime::The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()"` 开单个 OpenSpec change（`skip_specs: true` + `x-conforms-to`，`seam: gate`，须独立审查 `reviewer: subagent:<id>` 或 `review: user`），按 RED→GREEN 落地并收口归档。建议优先于 `2026-12-27-agent-surface-truth-and-leak-guard` 落地（纯静态零模型与录像风险）。

## 方案与取舍

- 已核对 `openspec/rejected/` 相关域禁区（`platform` / `repo`）：
  - `R-001`：严守 `vendor/dsh/` 只读边界，仅引用其既有评审技能而不修改宿主源码。
  - `R-030`：完整保留 `brief-core.ts` 运行时 fail-closed 校验，不启动全仓 `strictNullChecks` 巨震。
  - `R-047` / `R-048`：不在 `docs/` 造第二份规范账本，不在 `openspec/specs/` 写入仓内 linter 规则。
  - `R-049`：默认单 change，使用 `x-conforms-to` 承载不改外部产品行为的静态契约修复。
  - `R-050`：绝不引入自然语言正则门禁，仅封闭拦截确定性 AST 结构与会话私号/死 `.mjs` 令牌。
  - `R-052`：仅同步已迁 `.ts` 的历史后缀笔误，不改变测试分层规则实质。
  - `R-053`：同步禁用 `test:coverage` 的现实，不放宽任何有效基线。
  - `R-061`：不新增第 33 道门禁或慢门禁，零额外收尾税。
- 已核对 `openspec/triggers.md`：Plane 3 纠偏与 `T-028` 周期巡检一致，不触发新机制。
- 明确拒绝候选项 B（新散文规范）、A2（零复发抑制扩面）与封杀可解析 `(BUG-NNN)`。

## OpenSpec 落点

- capability: none: skip_specs + x-conforms-to (artifacts/decision-brief::Current cases author DECISION.json as the sole brief source; platform/host-runtime::The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard())，纯代码注释/类型契约收紧、AST 门禁加固与工程文档硬事实纠偏，无外部产品行为变更
- 入口: `pnpm verify`（`static-shapes` / `export-jsdoc` 门禁）、`pnpm test:docs`、`docs/architecture/roles-and-pev.md`、`docs/architecture/run-state.md`、`docs/engineering/surfaces.md`
- 看到: 12+1 处错挂 JSDoc 归位；`brief-core.ts` 类型/JSDoc 诚实且运行时 fail-closed 不变；9 处过期注释/私号与 6 处文档硬事实错误清零；AST 堆叠 JSDoc 与封闭 CoT/死 `.mjs` 检查合入既有门禁且 `GATE_LIST` 维持 32；`roles-and-pev.md` 工具表受 `doc-contract.spec.ts` 锁定
- 反例: 在任意声明前堆叠两块无声明间隔的 JSDoc（非文件顶空行分隔模块头）、在非测试注释写入 `reviewer5` / `run 49026865409` / 死 `.mjs` 引用、或在 `roles-and-pev.md` 遗漏任意 `BIZSIM_TYPED_TOOL_NAMES` 工具时，对应门禁或契约测试必须变红
- 证据面: tests/checks/gates/static-shapes.test.ts, tests/checks/gates/verify-export-jsdoc.test.ts, tests/contracts/state-truthful-types.spec.ts, tests/contracts/doc-contract.spec.ts, tests/lib/brief/
- 明确不做: 不改 `vendor/dsh`；不新增第 33 道门禁；不在 `docs/engineering/code-discipline.md` 新增散文注释规范；不扩 `FORBIDDEN_SUPPRESSION` 到零复发的 `checks/` / `tools/` / `probes/`；不封杀可解析的 `(BUG-NNN)` 注释；不改动运行时模型提示词或快照

## 验收标准

- AC1: 全仓 12 处堆叠错挂 JSDoc 与 1 处错位 1,260 行的 `packages/bizsim-pack/src/hitl/egress.ts` 注释全部归位；经 805 文件标定零误报的 TS AST 堆叠 JSDoc 检查合入既有门禁（`GATE_LIST` 保持 32）并附正反标定单测。
- AC2: `packages/bizsim-pack/src/lib/brief-core.ts` 修正 `adoptionGuardsOpen` 参数类型与 `DecisionBrief` JSDoc、删除供词并完整保留 `R-030` 运行时 fail-closed 校验；`tests/contracts/state-truthful-types.spec.ts` 新增类型边界测试且全套 brief 测试通过。
- AC3: `typed-tools.ts`（3→4）、`verify-no-unknown-casts.ts`（删死 `--prune`）、5 处 `reviewer\d`/CI `run <id>` 与 2 处死 `.mjs` 代码注释全部清零，封闭令牌与死 `.mjs` 注释拦截合入既有 `static-shapes.ts`（不拦截合法 `(BUG-NNN)`）并附故障注入单测。
- AC4: 6 处 Plane 3 硬事实漂移（`openspec/rejected/repo.md` `R-052`、`docs/architecture/run-state.md`、`docs/architecture/roles-and-pev.md`、`docs/engineering/surfaces.md`、`docs/engineering/code-discipline.md`、`docs/engineering/testing.md`）全部修正且净减字节；`tests/contracts/doc-contract.spec.ts` 用真实源码工具常量锁定 `roles-and-pev.md` Lead 工具表。

## Change map

- change_count: 1
- changes: code-ast-jsdoc-truth-and-doc-fact-sync
- why_this_many: 单一静态质量与文档事实治理面（`skip_specs` + `x-conforms-to`，`seam: gate`），零运行时行为与模型快照变动。
- not_split_because: 存量 12 处悬空 JSDoc、CoT/死 `.mjs` 注释与文档漂移必须与对应的 AST 门禁和 `doc-contract` 锁在同一 change 落地，否则先合门禁会立即报红。
- landing_order: code-ast-jsdoc-truth-and-doc-fact-sync

## 落地关联

- change: `code-ast-jsdoc-truth-and-doc-fact-sync` (archived 2026-12-27)
