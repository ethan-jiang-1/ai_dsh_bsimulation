# Proposal: artifact-settlement-integrity

## Why

The final and panel gates read aggregates, and an aggregate can cite something that does
not exist or disagree with what it aggregates:

- `FINAL`'s `## Human decision record` may cite any existing `DEC-*`, including one that
  contradicts the H2 `candidate_disposition` (a frame or basis decision).
- `FINAL`'s source map resolves `D-*` and `DEC-*` but never checks that a `B-*` exists in
  `basis/basis.json` or that a named evidence file exists.
- `panel/brief.md`'s `- Run:` is never compared with `state.run_id`; the stock helper even
  writes a fixture name, so every "panel green" run was bound to another run's id.
- `panel/PANEL.md`'s consensus and dissent are never reconciled with the verdicts, so a
  chair can write "approve, no dissent" over three `conditional` verdicts.

Cards: [`BUG-151`](../../../_backlog/bugs/BUG-151-final-human-decision-contradicts-h2.md)
(primary), [`BUG-152`](../../../_backlog/bugs/BUG-152-final-evidence-basis-unresolved.md),
[`BUG-155`](../../../_backlog/bugs/BUG-155-panel-brief-run-unbound.md),
[`BUG-156`](../../../_backlog/bugs/BUG-156-panel-report-verdict-consistency.md).

## 可观察断言

- 入口: `bsim check --gate final|panel` and `pnpm test:spec`.
- 看到: a human record citing another `DEC-*` fails naming the H2 row; a source-map row
  with an unknown `B-*` or a missing evidence file fails naming the row; a brief bound to
  another run id fails; a chair consensus that contradicts the verdicts (or hides dissent
  behind `none`) fails; the corrected fixtures stay green.
- 反例: remove any one check; its named regression goes red.

## What Changes

- `src/lib/gates/final.mjs`: the human record must cite the H2 decision; the source map
  resolves `B-*` in `basis/basis.json` and named evidence files in the case.
- `src/lib/gates/panel.mjs`: the brief's `- Run:` must equal `state.run_id`; the chair's
  consensus/dissent must agree with the verdict values.
- Fixtures: `writeFinal` cites the H2 id; `writePanel` writes the real run id.
- Four regressions in `tests/lib/gates/did-settlement.e2e.mjs` (two) and
  `tests/lib/gates/artifact-gates.spec.mjs` (two).
- 明确不做：changing the sections, the D-*/DEC-* rules, the four labels, or the verdict
  schema.

## Capabilities

### New Capabilities

- none: it tightens the existing final/panel contracts.

### Modified Capabilities

- `decision-brief`: the human record cites the H2 decision; the source map resolves basis
  ids and evidence files.
- `expert-panel`: the brief is bound to the run; the chair's consensus/dissent agree with
  the verdicts.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/final.mjs`,
  `packages/bizsim-pack/src/lib/gates/panel.mjs`,
  `tests/helpers/bundle/{final,panel}.mjs`,
  `tests/lib/gates/{did-settlement.e2e,artifact-gates.spec}.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: a FINAL that cites its H2 row and resolves its references, and a panel
  whose brief and chair agree with the verdicts, are unchanged; the fixture corrections
  make the stock aggregates honest.
- Acceptance: the four regressions red before the change and green after; `pnpm test:spec`,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-151-final-human-decision-contradicts-h2`
- change_count: 1
- this_change: none
- carried_issues: `BUG-152-final-evidence-basis-unresolved`,
  `BUG-155-panel-brief-run-unbound`, `BUG-156-panel-report-verdict-consistency`
- why_this_many: one "the aggregate must agree with what it aggregates" rule over the two
  aggregate gates.
- not_split_because: final and panel share the same cross-reference style and the same
  fixture helpers; splitting would copy the resolution helpers.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the cross-reference checks in `final.mjs` and `panel.mjs`
- seam: gate
- bounded question: When may an aggregate cite something the run does not contain?
- adjacent contracts: the H2 row, `basis/basis.json`, `basis/sources.json`, the brief's
  labels, the verdict JSONs.
- evidence seam: the four named regressions over a valid reviewed run mutated one fact at a
  time.
- not in scope: the section list, the D-*/DEC-* settlement rules, or the verdict schema.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `final.mjs`/`panel.mjs`'s cross-reference checks
- discovery entry: `bsim check --gate final|panel` and `pnpm test:spec`
- earliest capture layer: the aggregate row read
