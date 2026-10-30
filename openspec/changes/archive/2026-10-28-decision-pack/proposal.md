# Proposal: decision-pack

## Why

管理者会前需要一页纸，能独立读懂、能带到会上、能打印。当前只有 162 行的 `FINAL.md` 和机器可读的 `DECISION.json`：前者适合审计，不适合 30 分钟阅读；后者不是给成人读的。Cockpit 的 Brief 解决"在系统里看"，但没有"离开系统也能带走"的形态。

触发来自 [issue 2026-10-28-executive-ux](../../../../_backlog/_archive/issues/2026-10-28-executive-ux.md) 与 [方案第 5.6 节](../../../../_backlog/_archive/research/2026-10-28-executive-ux/2026-10-28-executive-ux.md)。本 change 只新增一个只读导出命令，不改状态、不改 gate、不改 FINAL 的权威地位。

## What Changes

- 新增 `bsim pack <runDir> [--out <file>] [--json]`：从 `DECISION.json`、`state.json`、`RUN.md` 与现有证据文件渲染一页纸决策包（Markdown）。
- 一页纸固定结构：问题、建议、三条理由、最大风险、还不知道的、你的决定、复查；附录给证据、情景、评审、验证；页脚给 `FINAL`、run id、数据截止、brief digest。
- 旧案件（`legacy`）与 `not_ready` 明确降级：只给 FINAL 链接和"缺什么"，不伪造结论。
- 明确不做：不改 `DECISION.json`、不改 gate、不写案件文件、不引 PDF 库、不做多案件合并、不复制 DSH session log。

## Capabilities

### New Capabilities

- none: `decision-brief` owns the authored brief and the terminal deliverable.

### Modified Capabilities

- `decision-brief`: a read-only one-page decision pack derived from the brief, with explicit degradation.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack.mjs` (new); `packages/bizsim-pack/scripts/bsim/commands/pack.mjs` (new); `packages/bizsim-pack/scripts/bsim/cli.mjs`; `tests/lib/pack/pack.test.mjs`.
- Compatibility: additive command; reads only known case files; no state, schema, or gate change; old cases get a degraded pack.
- Acceptance: `tests/lib/pack/pack.test.mjs` proves the one-page shape, the appendix, and the legacy/not_ready degradation; one real case renders a page that reads on its own.

## Decomposition

- source_issue: `2026-10-28-executive-ux`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the issue spans three capability contracts — `run-protocol` (what the run says), `cockpit` (how the surfaces render), and `decision-brief` (the portable one-pager).
- not_split_because: the pack consumes the brief contract and the reliability wording; splitting the renderer from the command would create a second owner for the same page.
- landing_order: executive-language -> executive-cockpit -> decision-pack

## Change Focus

- primary owner: the `bsim pack` command and its one-page renderer
- seam: distribution
- bounded question: can a manager take one Markdown page to a meeting and decide without opening the system?
- adjacent contracts: `decision-brief` authored brief and readiness, `cockpit` reliability wording, the single state writer (`bsim`)
- evidence seam: `tests/lib/pack/pack.test.mjs` plus one real case render
- not in scope: PDF generation, multi-case merge, editing the case, host shell chrome
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/decision-brief/spec.md`
- discovery entry: `bsim --help` and the case `reference/OPERATIONS.md` command list
- earliest capture layer: `readBrief` plus `state.json`; the renderer never invents a missing field
