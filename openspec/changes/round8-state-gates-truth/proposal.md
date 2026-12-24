# Proposal: round8-state-gates-truth

## Why

Round 8 hunting (`BUG-1177..1184`) found eight verified state/gate/CLI defects: appending to a ledger without a trailing newline merges the row; `checkAssessment`/`checkPev`/`checkFinal` still use the raw state schema version instead of the RUN_RECORD fallback; `checkFinal` resolves D-IDs positionally; gates accept draft decision rows; `parseDecisionRows` ignores the header; the panel gate rejects the spec-named field name `must_answer_questions`; `bsim brief --write --json` exits 2 with empty stdout on failure; and `validateState` never validates `comparison_round`.

## 可观察断言

- 入口: `writeTransaction`, `checkAssessment`, `checkPev`, `checkFinal`, `checkFrame`, `checkAuthorize`, `checkReview`, `parseDecisionRows`, `checkPanel`, `runCliInProcess(['brief', …, '--write', '--json'])`, `readState`.
- 看到: appends start on a new line; gates see the effective schema and the header-named columns; draft rows do not satisfy gates; the spec field name passes the panel gate; `--write --json` failures emit JSON and exit 2; bad `comparison_round` is rejected.
- 反例: reverting any single fix turns its named test in `tests/lib/gates/round8-state-gates-truth.spec.ts` red.

## What Changes

- `packages/bizsim-pack/src/lib/write.ts`: append inserts a separator when the existing prefix lacks a trailing newline and uses the header for an empty existing ledger.
- `packages/bizsim-pack/src/lib/gates/{assessment,pev,final}.ts`: use `effectiveStateSchemaVersion(runDir, state)`.
- `packages/bizsim-pack/src/lib/gates/final.ts`: D-ID/status columns resolve from the register header; duplicate loop uses the same id column.
- `packages/bizsim-pack/src/lib/decisions.ts`: `latestDecision` / `comparisonSet` / `hasDecisionTypeAt` only count confirmed rows; `parseDecisionRows` reads the header columns.
- `packages/bizsim-pack/src/lib/gates/panel.ts`: accepts `must_answer_questions` as an alias for the legacy `must_answer` verdict field.
- `packages/bizsim-pack/scripts/bsim/commands/brief.ts`: `--write --json` failure emits structured JSON and returns 2.
- `packages/bizsim-pack/src/lib/state.ts`: validates optional `comparison_round` (positive integer).
- `tests/lib/gates/round8-state-gates-truth.spec.ts`.
- 明确不做：不改 `vendor/dsh/`，不修改 spec 的字段定义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/write.ts`, `decisions.ts`, `state.ts`, `gates/{assessment,pev,final,panel}.ts`, `scripts/bsim/commands/brief.ts`, `tests/lib/gates/round8-state-gates-truth.spec.ts`
- Compatibility: writer-confirmed rows and canonical column order behave as before; draft/unknown status rows are no longer counted as decisions.
- Acceptance: new state-gates suite, gate/state/CLI suites, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1177-decision-append-missing-newline-ledger-corrupt`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1178-gate-schema-version-residual-assessment-pev`, `BUG-1179-final-did-column-order-hardcoded`, `BUG-1180-decision-row-status-ignored-by-gates`, `BUG-1181-decision-rows-hardcoded-column-order`, `BUG-1182-panel-must-answer-field-name`, `BUG-1183-brief-write-json-empty-stdout`, `BUG-1184-comparison-round-unvalidated`
- why_this_many: All eight cards are one contract family — state writing, decision-ledger reading, and gates must share one truthful view of schema, status, headers, and error output.
- not_split_because: The ledger/gate readers and the one state writer share the same run-state fixtures; splitting would duplicate the gate-run setup and the same header/schema inputs.
- landing_order: 8 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/decisions.ts`
- seam: state
- bounded question: Do state writes and gate readers agree on schema version, column names, row status, required fields, and CLI error shape?
- adjacent contracts: `run/protocol`, `run/gates`, `run/lifecycle`
- evidence seam: `tests/lib/gates/round8-state-gates-truth.spec.ts`
- not in scope: `vendor/dsh/`, spec field rename
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-state-gates-truth/`
- discovery entry: `_backlog/bugs/BUG-1177..1184`
- earliest capture layer: in-process gate/state specs (`tests/lib/gates/`)
