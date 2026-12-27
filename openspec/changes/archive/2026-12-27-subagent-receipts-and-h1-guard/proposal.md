# Proposal: subagent-receipts-and-h1-guard

## Why

The final slice (3/3) of `2026-12-27-shape-agent-delivery` closes three proven-compatible gaps without bumping `RUN_SCHEMA_VERSION` or breaking historical `v7..v14` runs: `journal.md` had a lock-safe `appendJournal()` helper in `src/lib/ledger.ts` with no CLI verb or write-fence entry, worker subagent handoffs lacked a strict zero-dependency receipt schema and presence-triggered `work/` minimal check, and `probe:trajectory` did not reuse `findBriefAnchoringErrors` to diagnose anchored `panelist` dispatch prompts.

Per Design §3 and the read-only `v7..v14` compatibility spike, `EXECUTE.md` retirement, optional empty `DISPOSITION.md`, and H1 / `PLAN.md` criterion hash freeze remain explicitly DEFERRED to a future schema change.

## 可观察断言

- 入口: `bsim journal <runDir> --text <text> [--actor <actor>]`, `answersWriteDecision` write/shell fence on `journal.md`, `validateSubagentReceipt` / `parseSubagentReceipt`, `bsim check <runDir> --gate trace` on `v14+` full runs with present `work/*.md`, and `probe:trajectory --run <runDir> --json --strict`.
- 看到: `bsim journal` appends dated entries under the run lock and is permitted by `caseCliVerdict`; direct write/shell mutations to `journal.md` fail with `BIZSIM_JOURNAL_WRITE_DENIED`; `subagent-receipt.ts` validates the six required fields strictly with zero runtime deps; `v14+` `checkTrace` validates any present non-template `work/*.md` (ignoring `*.template.md`, absent `work/`, `v7..v13`, and `quick_review`); `probe:trajectory` flags anchored `panelist` dispatch prompts with `panelist-dispatch-anchoring` without altering gate allow/deny.
- 反例: Removing `journal.md` from `PROTECTED_WRITE_FILES` turns `tests/hitl/egress.spec.ts` red; dropping a key or adding `bogus` fails `subagent-receipt.spec.ts`; placing an empty/placeholder `work/finance.md` or blank-table `work/red-team.md` on a `v14` full run turns `review-tamper-audit-v14.spec.ts` red; passing `Recommendation: conditional_go` to `panelist` turns `trajectory-dispatch-anchoring.test.ts` red.

## What Changes

- Add `bsim journal <runDir> --text <text> [--actor <actor>]` in `scripts/bsim/commands/ledger.ts` (registered in `cli-main.ts`, documented in `scripts/bsim/README.md` and `scaffold/templates/run/reference/OPERATIONS-COMMANDS.md`) calling lock-safe `appendJournal()` with `assertAgentPack(runDir)` and `validateFlags`.
- Add `JOURNAL_WRITE_DENIED` (`BIZSIM_JOURNAL_WRITE_DENIED`) to `src/shared/contracts.ts` and register `journal.md` in `PROTECTED_WRITE_FILES` in `src/hitl/egress.ts`, while keeping `Lead` + `bsim` + `bottom` wording in `scaffold/templates/run/journal.md` and `reference/OWNERS.md`.
- Add zero-dependency `packages/bizsim-pack/src/lib/subagent-receipt.ts` (registered in `src/README.md` under `evidence`) validating `artifact_path`, `status`, `basis_refs`, `gaps`, `dropped`, and `stop_reason` strictly (`R-003`).
- Add presence-triggered `checkPresentWorkArtifacts()` inside `checkV14TraceIntegrity()` in `src/lib/gates/trace.ts` (`effectiveStateSchemaVersion >= 14`, full review runs only), validating non-template `work/*.md` with `parseDocument`/`sectionBody`/`sectionContentLines`/`isPlaceholderText`.
- Reuse `findBriefAnchoringErrors` from `src/lib/gates/panel.ts` inside `src/lib/trajectory-diagnose.ts` (`detectPanelistDispatchAnchoring`) and re-export `findDispatchAnchoringFindings` from `probes/analyze/trajectory.ts` as a read-only diagnostic check.
- 明确不做：不提升 `RUN_SCHEMA_VERSION`（保持 `14`）；不退役 `EXECUTE.md`；不引入可选空 `DISPOSITION.md`；不实施 H1 / `PLAN.md` criterion hash freeze（均按 Design §3 与 v7..v14 兼容性 spike 延后）；不触碰 `vendor/dsh/`；不修改 `agent-projection-levers` 或 `agent-surface-budget`；不提前向 `docs/reference/spec-trace.md` 写入尚未归档的 ADDED 行。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/protocol`: Govern `journal.md` as an append-only ledger via `bsim journal` and `BIZSIM_JOURNAL_WRITE_DENIED`; validate present non-template `work/*.md` on `v14+` full runs without breaking runs omitting `work/`, template-only `work/`, `v7..v13`, or `quick_review`.
- `agent/orchestration`: Define the strict zero-dependency structured subagent receipt schema and expose read-only `panelist` dispatch-prompt anti-anchoring diagnostics in `probe:trajectory`.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/scripts/bsim/{commands/ledger.ts,cli-main.ts,README.md}`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/{subagent-receipt.ts,trajectory-diagnose.ts,gates/trace.ts}`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-COMMANDS.md`, `probes/analyze/trajectory.ts`
- Compatibility: `RUN_SCHEMA_VERSION` stays `14`; existing `v7..v14` runs and `quick_review` runs without non-template `work/*.md` pass unchanged; `bsim journal` remains allowed by `caseCliVerdict`; `journal.md` and `OWNERS.md` keep `Lead` + `bsim` + `bottom`.
- Acceptance: `pnpm build:pack`, targeted vitest suites, `pnpm typecheck`, `pnpm lint`, `pnpm verify:fast`, plus pending human `protected` Approval and archive on master.

## Decomposition

- source_issue: `2026-12-27-shape-agent-delivery`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Three distinct seams under `2026-12-27-shape-agent-delivery`: `agent-projection-levers` (`bsim` levers + `check --json` hint parity), `agent-surface-budget` (surface gate + reference splits + worker instruction candidates + panelist quota + H0 copy), and `subagent-receipts-and-h1-guard` (protected `journal.md`/receipts/presence-triggered `work/` gate/dispatch anti-anchoring).
- not_split_because: All active items in this slice share the protected subagent-handoff & ledger-integrity seam verified together without bumping `RUN_SCHEMA_VERSION`.
- landing_order: `agent-projection-levers` -> `agent-surface-budget` -> `subagent-receipts-and-h1-guard`

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts`
- seam: protocol
- bounded question: Does `journal.md` have a single lock-safe CLI writer with write/shell protection, do worker receipts and present `v14+` `work/*.md` fail closed without breaking legacy/minimal runs, and does `probe:trajectory` catch anchored `panelist` dispatch prompts diagnostically?
- adjacent contracts: `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/trace.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `tests/contracts/preset-instruction-truth.spec.ts`
- evidence seam: `tests/hitl/egress.spec.ts`, `tests/cli/surface.e2e.ts`, `tests/lib/evidence/subagent-receipt.spec.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`, `tests/checks/analyze/trajectory-dispatch-anchoring.test.ts`
- not in scope: `EXECUTE.md` retirement, optional empty `DISPOSITION.md`, H1 / `PLAN.md` criterion hash freeze, `RUN_SCHEMA_VERSION` bump, `vendor/dsh/`, `docs/reference/spec-trace.md` pre-archive edits.
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/zero-approval-runtime.md`, `openspec/policies/human-decision-boundaries.md`

## Approval

- approver: human: bowhead
- date: 2026-12-27
- decision: approved
- conditions: Keep RUN_SCHEMA_VERSION at 14 (defer EXECUTE.md retirement, optional empty DISPOSITION.md, and H1/PLAN.md criterion hash freeze per v7..v14 compatibility spike) and pass full verify:closeout before archive.
- rejected_impact: none: reinforces R-003, R-019, R-023, and R-024 without superseding any active rejected route.

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/hitl/egress.ts`
- discovery entry: `bsim journal --help`, `bsim check <runDir> --gate trace`, and `pnpm probe:trajectory --run <runDir> --json --strict`
- earliest capture layer: `tests/hitl/egress.spec.ts`, `tests/lib/evidence/subagent-receipt.spec.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`, `tests/checks/analyze/trajectory-dispatch-anchoring.test.ts`
