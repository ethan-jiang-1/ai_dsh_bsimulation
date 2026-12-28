# Proposal: brief-write-terminal-and-schema-guards

## Why

Two brief write entries leave terminal, blocked, and schema boundaries open:
1. `writeBrief` (`bsim brief --write`) has no guard rejecting terminal or blocked runs (`closed`, `blocked`, `superseded`, `accepted_working_view`, `closed_unpublished`), unlike `syncFinalSections`.
2. `syncBriefFacts` (`bsim brief --sync-facts`) omits `blocked` (and terminal published/unpublished statuses) and does not verify `raw.schema === 'decision-brief/1'` before rewriting `assessment/DECISION.json`.

## 可观察断言

- 入口: `bsim brief --write`, `bsim brief --sync-facts`
- 看到: 终态或阻塞态案（`closed`/`blocked`/`superseded`/`accepted_working_view`/`closed_unpublished`）调用 `writeBrief` 或 `syncBriefFacts` 时在写盘前拒绝并保持文件字节不变；非 `decision-brief/1` 或缺 `schema` 的 `DECISION.json` 调用 `syncBriefFacts` 时拒绝且不改写磁盘
- 反例: 若移除 `brief-render.ts` 中的终态/阻塞态守卫或 `brief-crosscheck.ts` 中的 `raw.schema !== BRIEF_SCHEMA` 校验，`tests/lib/gates/brief.e2e.ts` 与 `tests/lib/gates/brief-v13-crosscheck.e2e.ts` 立即变红

## What Changes

- Reject `closed`, `blocked`, `superseded`, `accepted_working_view`, and `closed_unpublished` runs before writing in `writeBrief`, wrapping `readState` failures as structured errors.
- Align `syncBriefFacts` with the same terminal/blocked refusal set and reject `assessment/DECISION.json` whose `schema` is not `decision-brief/1` before mutating disk.
- Guard `tests/helpers/bundle/final.ts` `syncEvidenceHeaders` so it invokes `writeBrief` only on open non-blocked runs (matching `syncBriefFacts`).
- 明确不做：不改变 `v9–v13` 只读简报摘要校验逻辑（Wave 1）、不改 `bsim pack`、不建统一 Schema 注册表（Wave 3）、不改 UI 组件（Wave 4）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/decision-brief`: refuse `bsim brief --write` on terminal/blocked runs and refuse `bsim brief --sync-facts` on blocked/terminal runs or non-`decision-brief/1` schema.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/brief-crosscheck.ts`, `tests/helpers/bundle/final.ts`
- Compatibility: blocks invalid writes on terminal/blocked runs and non-v1 brief files; open valid `v9+` runs behave identically.
- Acceptance: `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`, `pnpm typecheck`, `pnpm openspec:check`, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `2026-12-28-lifecycle-write-safety-and-compat-guards`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: isolates brief write-entry terminal/blocked and schema guards (`artifacts/decision-brief`) from lifecycle pack-compat guards (`run/lifecycle` + `run/protocol`)
- not_split_because: both `writeBrief` and `syncBriefFacts` share the single `DECISION.json` brief write contract
- landing_order: 1. `pack-compat-and-lifecycle-write-safety` -> 2. `brief-write-terminal-and-schema-guards`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-render.ts` & `packages/bizsim-pack/src/lib/brief-crosscheck.ts`
- seam: state
- bounded question: Which run states and brief schema headers may `writeBrief` and `syncBriefFacts` mutate?
- adjacent contracts: `artifacts/decision-brief`, `run/protocol`
- evidence seam: `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`
- not in scope: `syncFinalSections` (already guarded), `checkBrief`/`checkFinal` (Wave 1), Wave 3 schema registry, Wave 4 UI
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-28
- decision: approved
- conditions: preserve open `v9+` brief sync/render behavior and keep historical `v11` runs untouched on disk
- rejected_impact: R-028, R-034

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/brief-render.ts` and `packages/bizsim-pack/src/lib/brief-crosscheck.ts`
- discovery entry: `bsim brief --write` / `bsim brief --sync-facts`
- earliest capture layer: `tests/lib/gates/brief.e2e.ts` & `tests/lib/gates/brief-v13-crosscheck.e2e.ts`
