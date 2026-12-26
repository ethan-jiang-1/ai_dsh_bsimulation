# Proposal: independent-review-tamper-audit

## Why

On `v13` and earlier runs, independent review still had four bypasses: `checkPev` accepted any non-empty `Hook results.evidence` (e.g., `"ok"` / `"已检查通过"`), `validator_provenance` was only unstructured prose in `note`, `checkTrace` checked only for `>= 1` `panelist` child session (allowing a single seat or Lead to ghostwrite multiple `panel/verdicts/*.json` files) without reconciling human decision proofs, and `publishRun` never checked `validator_provenance` even when the session log was readable. Extracting shared `tamper-audit.ts` closes all four gaps on `v14+` while preserving `R-021` offline receipt-only `publish` and `v7–v13` compatibility.

## 可观察断言

- 入口: `bsim check --gate pev`, `bsim check --gate trace`, `bsim publish`, and cockpit `RunProjection.has_deterministic_calc`
- 看到: `v14+` `checkPev` requires anchored `Hook results.evidence` (`>= 8` non-space chars, non-fluff) and emits `validator_provenance` (`session_verified | unverified_no_home | unverified_no_session`); `checkTrace` enforces `>= max(3, verdicts)` independent `panelist` sessions, zero Lead/single-seat verdict ghostwriting, human proof reconciliation, and `session_verified`; `publishRun` enforces `session_verified` only when a session log is readable; `RunProjection` exposes `has_deterministic_calc`
- 反例: `"已检查通过"` passes v14 `checkPev`; Lead or single `panelist` writes multiple verdicts and passes v14 `checkTrace`; readable-log v14 non-`quick_review` publishes without `session_verified`; offline receipt-only `publish` breaks when `DSH_HOME` is unset

## What Changes

- Create `packages/bizsim-pack/src/lib/tamper-audit.ts` extracting shared write/shell target attribution from `gates/pev.ts` for both `VALIDATE.md` (preserving BUG-586/741/750 read exemption) and `panel/verdicts/*.json`.
- Update `src/lib/gates/read-state.ts` (`ValidatorProvenance` + `GateCheckResult.validator_provenance`) and `src/lib/gates/pev.ts` (use `tamper-audit.ts`, track `logPresent`, enforce v14+ anchored `Hook results.evidence`, emit `validator_provenance`).
- Update `src/lib/gates/trace.ts` (`v14+`: `verifyRecordedHumanDecisions`, independent `panelist` count `>= max(3, verdictFiles.length)`, zero Lead verdict writes, `<= 1` verdict per `panelist`, and `validator_provenance === 'session_verified'` when PEV lanes exist / phase `>= reviewed`).
- Update `src/lib/publish.ts` (`publishFromSessionLog` only, after confirming readable log: enforce `session_verified` on `v14+` non-`quick_review` while keeping `R-021` offline receipt-only publish intact).
- Update `src/cockpit/projection.ts` (and optional field on `src/shared/contracts.ts` `ProjectionData`) to expose read-only `has_deterministic_calc: boolean`.
- Migrate stub PEV evidence fixtures (`tests/helpers/bundle/panel.ts`, `tests/contracts/presets.spec.ts`) and add `tests/lib/gates/review-tamper-audit-v14.spec.ts`.
- 明确不做：不改 `vendor/dsh/`，不拷日志进案（`R-021`），不破坏无日志/无 `DSH_HOME` 离线 `publish` 与 `v7–v13` 历史夹具。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: shared tamper audit for `VALIDATE.md` and `panel/verdicts/*.json`, v14+ anchored PEV `evidence` with `validator_provenance`, and v14+ `checkTrace` panelist independence and human receipt reconciliation.
- `run/evidence`: `bsim publish` enforces `validator_provenance === 'session_verified'` on readable v14+ non-`quick_review` session logs while preserving `R-021` offline receipt-only publishing.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/tamper-audit.ts`, `packages/bizsim-pack/src/lib/gates/read-state.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/trace.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/shared/contracts.ts`
- Compatibility: `v7–v13` cases, `quick_review`, and offline receipt-only `publish` remain compatible (`R-021`, `R-028`).
- Acceptance: L0/L1 deterministic suites + `pnpm test:checks` + `pnpm probe:eval -- --self-check` + `pnpm verify --strict-warnings` + independent auditor review + Checkpoint 2 `review: user`.

## Decomposition

- source_issue: `2026-12-26-03-human-receipts-and-review-audit-v14`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: isolates v14 gate/evidence tamper auditing (`run/gates` + `run/evidence`) from Change 1/2 (`human-ask-receipts-v14`).
- not_split_because: `checkTrace`, `checkPev`, and `publishRun` share `tamper-audit.ts`, `validator_provenance`, and `verifyRecordedHumanDecisions`.
- landing_order: human-ask-receipts-v14 → independent-review-tamper-audit

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/tamper-audit.ts` + `packages/bizsim-pack/src/lib/gates/pev.ts` + `packages/bizsim-pack/src/lib/gates/trace.ts`
- seam: gate
- bounded question: how to eliminate PEV evidence fluff and single-seat/Lead verdict ghostwriting on `v14+` using one shared tamper auditor without breaking `R-021` offline publish or `v7–v13` runs.
- adjacent contracts: `run/gates`, `run/evidence`, `cockpit/projection` (read-only `has_deterministic_calc` field)
- evidence seam: `tests/lib/gates/review-tamper-audit-v14.spec.ts` + `bsim check --gate pev|trace` + `bsim publish`
- not in scope: `panel/brief.md` anti-anchoring and `checkPanel` `basis_refs` (Issue `04`), client trust-proof UI cards (Issue `06`)
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-26
- decision: approved
- conditions: partial-archive without `--close`; consolidated `review: user` closeout at Checkpoint 2 alongside Issue `02`.
- rejected_impact: R-021, R-023, R-028

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/tamper-audit.ts`
- discovery entry: `bsim check --gate pev|trace` / `bsim publish`
- earliest capture layer: `tests/lib/gates/review-tamper-audit-v14.spec.ts`
