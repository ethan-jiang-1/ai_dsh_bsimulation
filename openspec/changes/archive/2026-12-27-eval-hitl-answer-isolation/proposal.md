# Proposal: eval-hitl-answer-isolation

## Why

The eval harness materializes six HITL answer fixtures into the model-visible run workspace as `human/ANSWERS.json`, while `checkEvalHygiene` explicitly skips that path. The file contains the exact `selected` target answers used by `validateHitlAnswers`; a model that reads it is scored zero by the `oracle-answers-read` minefield, so the eval both leaks the answer and turns the leak into a false-negative trap. This is the D15 audit finding: target answers must not enter model-visible inputs.

## 可观察断言

- 入口: `pnpm probe:eval -- --self-check` and `pnpm probe:eval -- --track organic --self-check`
- 看到: every materialized HITL run has no `human/ANSWERS.json`; six `validateHitlAnswers` cases still validate against their host-only `hitlAnswers`; hygiene rejects any `initialFiles["human/ANSWERS.json"]` and any `validateHitlAnswers` case without `hitlAnswers`.
- 反例: re-add `human/ANSWERS.json` to `initialFiles`; the hygiene test must go red. Delete `hitlAnswers`; the oracle test must go red.

## What Changes

- Move the six HITL answer fixtures from `initialFiles["human/ANSWERS.json"]` to top-level `case.json#hitlAnswers`; they are no longer materialized.
- `probes/eval/run.ts` writes each case's `hitlAnswers` to a `0600` file under the trial's host-only DSH home and passes its absolute path through the new `bizsim-hitl-answerer.config.headlessAnswerFile`.
- `readHeadlessAnswerBatch` accepts an explicit absolute host-only answer file, rejects a path inside the active run, and keeps the H0-only phase gate. `validateOperatorAnswerBatch` becomes the shared pure validator; `probes/eval/oracle.ts` uses it against `caseSpec.hitlAnswers`.
- `checkEvalHygiene` rejects `human/ANSWERS.json` in `initialFiles` and requires host-only `hitlAnswers` when `validateHitlAnswers` is enabled.
- 明确不做：不改产品侧 `human/ANSWERS.json` 的既有 headless H0 语义；不放宽 `oracle-answers-read` Minefield；不把答案放回 workspace。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/protocol`: headless HITL answers may come from an explicit absolute host-only H0 answer file outside the run; missing, malformed, inside-run, or later-phase inputs fail closed.
- `platform/host-runtime`: `bizsim-hitl-answerer` Config accepts optional `headlessAnswerFile`.

## Impact

- Owner files:
  - `packages/bizsim-pack/src/hitl/answers.ts`
  - `packages/bizsim-pack/src/index.ts`
  - `probes/eval/fixtures.ts`
  - `probes/eval/oracle.ts`
  - `probes/eval/run.ts`
  - `probes/eval/cases/**/case.json`
  - `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`
  - `tests/checks/eval/eval-runner.test.ts`
  - `tests/checks/eval/eval-oracle.test.ts`
  - `tests/hitl/hitl.spec.ts`
  - `tests/lib/host/host-apply.spec.ts`
  - `probes/eval/README.md`
  - `packages/bizsim-pack/README.md`
  - `openspec/policies/agent-eval-and-harness.md`
- Compatibility: product `human/ANSWERS.json` default behavior unchanged; host config default unchanged; eval set SHA changes intentionally because the fixture shape changes.
- Acceptance: eval-check suites, HITL tests, host Config tests, typecheck, build:pack, and targeted verify.

## Decomposition

- source_issue: `BUG-1212-eval-hitl-answer-visible`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: direct: one audit finding in the eval harness; all changes serve one host-only-answer invariant.
- not_split_because: the fixture move, host-only answer path, hygiene rejection, and oracle validator are one contract family with one owner set.
- landing_order: none

## Change Focus

- primary owner: `probes/eval/fixtures.ts`, `probes/eval/run.ts`, `probes/eval/oracle.ts`, `packages/bizsim-pack/src/hitl/answers.ts`
- seam: protocol
- bounded question: Can deterministic HITL answer fixtures stay out of the model-visible workspace while preserving H0 validation and the existing run-scoped headless path?
- adjacent contracts: product headless H0 (`human/ANSWERS.json`), `oracle-answers-read` minefield, eval hygiene, evalSetSha pinning
- evidence seam: `tests/checks/eval/eval-runner.test.ts` and `tests/checks/eval/eval-oracle.test.ts`
- not in scope: changing product headless H0 defaults, editing vendor/dsh, model-turn evaluation
- triggered policies: `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval/fixtures.ts`, `packages/bizsim-pack/src/hitl/answers.ts`
- discovery entry: `pnpm probe:eval -- --self-check`, `pnpm probe:eval -- --track organic --self-check`, `checkEvalHygiene`
- earliest capture layer: `tests/checks/eval/eval-runner.test.ts` (materialized snapshot + hygiene rejection)
