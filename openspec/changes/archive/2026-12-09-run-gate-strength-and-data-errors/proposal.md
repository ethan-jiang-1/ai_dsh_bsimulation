# Proposal: run-gate-strength-and-data-errors

## Why

Fourteen run gates were written against a fixture that never exercised the
shape the spec forbids: placeholders counted as content, a `- Gate:` line no
gate reads, a phantom `B-999` driver ref that resolves nowhere, a settings file
and a record identity that could disagree with themselves, a `strong_oppose`
verdict with no route, a directory swapped for an artifact reported as a kernel
errno, and a trajectory probe that calls an unread run clean. Each of them makes
a gate report green on a case a person would reject. One family: **a gate must go
red on the shape it claims to judge, and every gate failure is data.**

## 可观察断言

- 入口: `bsim check <run> --gate <name>` on a real bundle, plus
  `node probes/analyze/trajectory.ts --run <run> --json --strict`.
- 看到: a placeholder, a weakened `- Gate:` line, a phantom basis id, a
  disagreeing source view, a duplicated identity row, an unknown H2 option, a
  sketch plan at `validated`, a `strong_oppose` without an H1 option, and a
  directory artifact all go red with an artifact-named data message; every
  unchanged run keeps its current verdict.
- 反例: revert the structure change and the weakened-Gate test goes red; revert
  the record duplicate check and the duplicate-row test goes red.

## What Changes

- `structure` compares `CURRENT.md`'s `- Gate:` line with `phaseGates` (extracted
  to `gates/phase-gates.ts` to avoid an import cycle).
- `assessment`/`frame`/`basis` reject placeholder blocks (`isPlaceholderBlock`);
  `scenario` rejects placeholder cells and resolves every driver `B-*` id;
  `sources` compares all six declared fields across the two views; `record`
  rejects duplicate identity rows; `final` fails closed on an unknown H2 option;
  `plan` rejects `sketch` at `validated`/`closed`; `panel` requires an H1 option
  after `strong_oppose`.
- `caseFiles.read` names a wrong file kind and `evaluateGate` reports it as data.
- The strict trajectory probe reports `unreadable-session` instead of a clean
  report.
- 明确不做：不改变任何门禁的通过面（除新增的拒绝），不改 `vendor/dsh/`，不重写
  `bsim advance` 的相位表。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: the gate-strength rules (placeholders, fail-closed verdicts, the
  Gate line, wrong file kinds, unresolved references).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/check.ts`,
  `packages/bizsim-pack/src/lib/gates/{phase-gates,structure,assessment,frame,basis,scenario,sources,record,final,plan,panel}.ts`,
  `packages/bizsim-pack/src/lib/{read,document,trajectory-diagnose}.ts`,
  `tests/lib/gates/gate-strength.spec.ts`, `tests/helpers/bundle/{basis,assessment}.ts`,
  `tests/lib/gates/scenario.spec.ts`, `tests/lib/evidence/trace.spec.ts`,
  `checks/test/suite-census.json`, `tests/lib/README.md`.
- Compatibility: every previously-green case that violates one of these rules now
  fails (intended); no gate loses a rule; legacy runs without a version stay
  exempt from the record/Gate-line checks.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm test:spec`, `pnpm verify:fast`,
  `pnpm backlog:prove-red` per card.

## Decomposition

- source_issue: `BUG-655-structure-gate-never-checks-gate-line`
- change_count: 1
- this_change: none
- carried_issues: `BUG-656-assessment-gate-accepts-placeholder-prose`,
  `BUG-657-frame-gate-accepts-multiline-placeholders`,
  `BUG-658-basis-gate-freezes-placeholder-readiness`,
  `BUG-659-plan-gate-accepts-sketch-at-validated`,
  `BUG-660-panel-gate-ignores-strong-oppose-h1`,
  `BUG-661-scenario-gate-accepts-placeholder-owner`,
  `BUG-662-scenario-driver-phantom-basis`,
  `BUG-663-sources-gate-no-crossview-compare`,
  `BUG-664-record-gate-duplicate-identity-lastwins`,
  `BUG-665-gates-report-raw-eisdir`,
  `BUG-666-final-gate-unknown-h2-option-skips-outcome`,
  `BUG-667-trajectory-strict-ok-on-unread-log`
- why_this_many: one contract family — "a gate goes red on the shape it claims" —
  across the same gate registry and one shared test suite.
- not_split_because: the rules share `isPlaceholderBlock`, `phaseGates`, the
  artifact-read classification, and one regression file.
- landing_order: `run-gate-strength-and-data-errors`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/`
- seam: gate
- bounded question: Which gate shape claims are not actually detected, and how can
  every gate fail as data with one shared vocabulary?
- adjacent contracts: `openspec/specs/run/gates/spec.md`, `CHARTER.md` §3.
- evidence seam: `tests/lib/gates/gate-strength.spec.ts` (13 tests).
- not in scope: the advance state machine, the brief/FINAL content model.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: `gate` seam; closeout review is recorded with an independent reviewer.

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/`
- discovery entry: `bsim check <run> --gate <name>`
- earliest capture layer: the in-process gate suite with real fixtures
