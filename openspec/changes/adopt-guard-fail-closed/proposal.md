# Proposal: adopt-guard-fail-closed

## Why

H2 `candidate_disposition adopt` is the publication gate, and it reads the brief's `conditional_go` critical guards before recording. Two malformed inputs slip past: a missing `assessment/DECISION.json` was treated as "no guards to check" and adoption was recorded (BUG-740), and a `conditions` array holding a non-object crashed the guard reader with a raw `TypeError` instead of naming the malformed brief.

## 可观察断言

- 入口: `bsim decide <run> --type candidate_disposition --option adopt --owner human` on a current-schema case whose brief is absent, or whose `instrument.validation.conditions` holds a non-object.
- 看到: the command exits with a named error; it never records an adoption and never surfaces a JavaScript `TypeError`; a well-formed brief with satisfied guards still adopts.
- 反例: restoring the absent-means-pass branch, or the unguarded property read, makes the named regression fail.

## What Changes

- The adopt guard treats an absent brief as missing evidence on a current-schema case at `simulated` or later (the `run/gates` rule), and keeps the legacy pass for a case that predates the brief contract.
- `adoptionGuardsOpen` validates every `conditions` element as an object and names the offending index/type instead of dereferencing it.
- 明确不做: no change to which guards block adoption, no brief-schema change, no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`
- Compatibility: a legacy run without the brief contract still adopts; a corrupt/escaped brief keeps its existing refusal; valid conditional_go cases with satisfied guards or an explicit `--override-guards --note` still adopt.
- Acceptance: `tests/cli/commands.spec.ts` (the named regression), `tests/lib/gates/artifact-gates.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`, `pnpm backlog:prove-red BUG-740`.

## Decomposition

- source_issue: `BUG-740-adopt-fails-open-on-missing-decision-json-and-crashes-on-null-condition`
- change_count: 1
- this_change: `adopt-guard-fail-closed`
- carried_issues: none
- why_this_many: one contract (the H2 adopt gate treats the brief as evidence) and one owner (the ledger's disposition guard).
- not_split_because: both inputs are the same guard reading a brief it did not validate; one reader fixes both.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ledger.ts`
- seam: gate
- bounded question: does the H2 adopt guard treat an absent or malformed brief as evidence about the guards, or as permission?
- adjacent contracts: `run/gates` (current-schema brief presence, adoption guards), `artifacts/decision-brief` (brief shape)
- evidence seam: in-process real CLI handler (`tests/cli/commands.spec.ts`)
- not in scope: the guard policy itself (`--override-guards`), brief schema validation, `DECISION.json` migration
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/ledger.ts`
- discovery entry: `bsim decide --type candidate_disposition --option adopt`
- earliest capture layer: in-process CLI handler (`tests/cli/commands.spec.ts`)
