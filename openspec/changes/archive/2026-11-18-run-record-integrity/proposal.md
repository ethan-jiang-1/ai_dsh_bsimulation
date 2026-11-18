# Proposal: run-record-integrity

## Why

A run keeps its own records: `state.json` (mutable, one writer), `CURRENT.md` (a derived
compass), `RUN_RECORD.md` (write-once identity), `input/BP.source.json` (the frozen BP
note), and the `D-*` decision register. Four of them can disagree with `state.json` and
the gates stay green:

- `structure` checks only `- phase:` in the compass; `status`, `language`, `iteration`,
  `schema`, `run_type`, and the active decision/candidate can drift.
- deleting `run_schema_version` from a v11 `state.json` makes `record` report `legacy` and
  seven gates skip, even though `RUN_RECORD.md` still declares v11.
- a present `BP.source.json` is never compared with `state.bp_sha256` or checked for a
  path, so a tampered note passes `structure`.
- `assessment/DECISIONS.md` accepts a duplicate `D-*` id, and the settlement map silently
  keeps the last row.

Cards: [`BUG-142`](../../../_backlog/bugs/BUG-142-current-md-partial-derived-check.md)
(primary), [`BUG-143`](../../../_backlog/bugs/BUG-143-schema-downgrade-skips-gates.md),
[`BUG-153`](../../../_backlog/bugs/BUG-153-bp-source-identity-ungated.md),
[`BUG-154`](../../../_backlog/bugs/BUG-154-assessment-duplicate-d-ids.md).

## 可观察断言

- 入口: `bsim check --gate structure|record|assessment` and `pnpm test:spec`.
- 看到: a compass field that differs from state fails `structure` naming the field; a
  v11 record with a version-less state fails `record`/`structure` instead of skipping; a
  tampered or path-carrying `BP.source.json` fails `structure`; a duplicate `D-*` id fails
  `assessment`; valid runs and true legacy runs stay green.
- 反例: restore any one check; its named regression goes red.

## What Changes

- `src/lib/gates/structure.mjs`: every state-derived compass field is compared; the record
  cross-check runs even when the state version is missing; a present `BP.source.json` must
  match (`sha256`, basename `name`, `schema: 1`).
- `src/lib/gates/record.mjs`: a version-less state is legacy only when `RUN_RECORD.md` does
  not declare a version.
- `src/lib/gates/assessment.mjs`: the register rejects a duplicated `D-*` id.
- Four regressions in `tests/lib/run/{state.e2e,run-record.spec,bp-source.spec,run.spec}.mjs`.
- 明确不做：changing the record's fields, the compass's content, the legacy reading of a
  truly old case, or the settlement rules.

## Capabilities

### New Capabilities

- none: the records and gates existing contracts already describe.

### Modified Capabilities

- `run-protocol`: the compass must agree with state field by field; a version-declaring
  record means the state is not legacy; a present BP note must match state and stay
  relative.
- `run-gates`: a row register may not carry one id twice.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/{structure,record,assessment}.mjs`,
  `tests/lib/run/{state.e2e,run-record.spec,bp-source.spec,run.spec}.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: a correctly derived compass, a matching record, an untouched note, and a
  unique register are unchanged; a genuinely legacy run (no record, no note) keeps its
  legacy reading.
- Acceptance: the four regressions red before the change and green after; `pnpm test:spec`,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-142-current-md-partial-derived-check`
- change_count: 1
- this_change: none
- carried_issues: `BUG-143-schema-downgrade-skips-gates`,
  `BUG-153-bp-source-identity-ungated`, `BUG-154-assessment-duplicate-d-ids`
- why_this_many: one cross-check rule over the records a run writes about itself.
- not_split_because: the four are the same "the record is data to verify, not a header to
  trust" rule in one gate family; splitting would copy the comparison style four times.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the record cross-checks in `structure`/`record` and the register check in
  `assessment`
- seam: gate
- bounded question: Which of a run's own records are trusted instead of verified?
- adjacent contracts: `RUN_RECORD.md` fields, the compass's derived fields, the BP note's
  three facts, the `D-*` register.
- evidence seam: the four named regressions over valid runs mutated one fact at a time.
- not in scope: the record's fields, the compass's content, or the settlement rules.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `structure.mjs`/`record.mjs`/`assessment.mjs`'s cross-checks
- discovery entry: `bsim check --gate …` and `pnpm test:spec`
- earliest capture layer: the record read
