# Proposal: rule-enforcer-column-and-subtraction

## Why

1. **The rule ↔ enforcer column did not exist, so "this rule has no detector" was invisible.**
   `CHARTER.md` names an `Owner` and a `Detector` for each of its 17 invariants, but nothing checked
   that a named detector resolves: 6 of the 17 named only prose ("the decisions ledger and human
   review", "the manual-drift warning and the run audit"), and §4 had no `Detector` line at all. A
   rule carried by prose can fail twice without anyone noticing.
2. **`CHARTER.md` has no room for a hand-written table.** It sits at 134/135 lines and R-058 refuses
   verbose multi-column tables inside it, so a second "rule ↔ enforcer" document would be a second
   source of truth (R-061) rather than the column itself.
3. **Exemptions had no expiry and no owner.** The coverage schema was `{reason, remove}`; the one live
   debt, `complexity-budget.json`'s `pev.ts::checkPev: 57`, was a bare number. `BSIM_ALLOW_BASELINE_RELAX`
   downgraded **every** relaxation at once from a single free-text reason.
4. **Subtraction was prose.** `docs/engineering/testing.md` requires a class change to delete the
   duplicated fact, and `dev-loop.md` requires every rule to record the condition under which it can be
   deleted — neither had a mechanical consumer, so 14 gates became 37 and docs grew 3131 → 5052 lines
   while git history shows only 2 gates ever removed.

## 可观察断言

- 入口: `pnpm verify` (`process` gate), `pnpm probe:rule-enforcement`, `pnpm check:baseline-guard`,
  `pnpm backlog:move <bug> --status 修就绪`, `pnpm openspec:check`
- 看到: every charter invariant's detector either resolves (gate / script / repo path / `tests/` file)
  or declares `无（<reason>）`, and `probe:rule-enforcement` prints that column with the two iron
  rules; an exemption without `owner` + `expires` is red and an expired one is red with the date; a
  bare-number complexity allowlist entry is red; a relax grant only waives the baseline it names; a
  `x-schema-rev: 4` change without `Delivery Record.删除项` is red.
- 反例: a detector line naming only prose → red; a reference that resolves to nothing → red; `无（）`
  without a reason → red; an unknown relax grant → red; a grant for `mutants/baseline.json` must not
  waive a `coverage-baseline.json` relaxation; an expired exemption → red.

## What Changes

- Add `checks/gates/charter-detectors.ts`: the derived rule ↔ enforcer reader (`charterDetectorRows`,
  `charterDetectorProblems`), wired into the existing `process` gate — no new gate.
- Add `probes/analyze/rule-enforcement.ts` (`show`) printing the same column, plus
  `probe:rule-enforcement` in `package.json`.
- Rewrite 6 `CHARTER.md` detector lines in place (same line count) so each names a resolvable
  detector or declares `无（reason）`; §6 is the honest `无`; fix 3 stale references.
- Exemption locks: `owner` + `expires` on coverage `ignore`/`exempt` and on complexity allowlist
  entries (`{limit, reason, owner, expires}`), validated by `coverage-gate.ts`, `baseline-guard.ts`,
  and `complexity.ts`, with an injected clock; a pushed-out expiry counts as a relaxation.
- `BSIM_ALLOW_BASELINE_RELAX` / `--allow-relax` become per-baseline grants
  (`<path>: <reason>[; …]`); an unknown path is an error, not a silent no-op.
- `Delivery Record.删除项` becomes required for `x-schema-rev: 4` changes (template + gate).
- Document the two iron rules in `docs/engineering/dev-loop.md`.
- 明确不做：不改 `packages/bizsim-pack/src/`、不改 `vendor/dsh/`、不加第 33 道门禁、不新增台账、
  不改 `CHARTER.md` 的行数、不重排 `CHARTER.md` 的结构、不把 `probe:rule-enforcement` 变成门禁。

## Capabilities

### New Capabilities

- none: repo governance only; no shipped product capability changes.

### Modified Capabilities

- none: `skip_specs: true`.

## Impact

- Owner files: `checks/gates/{charter-detectors,process,complexity}.ts`,
  `checks/quality/{baseline-guard,coverage-gate,complexity-budget.json}`,
  `probes/analyze/{rule-enforcement,cli-io}.ts`, `CHARTER.md`, `docs/engineering/dev-loop.md`,
  `openspec/schemas/bizsim/templates/tasks.md`, `checks/gates/openspec.ts`, `package.json`, plus tests.
- Compatibility: `CHARTER.md` keeps its 134 lines; a relaxation grant changes shape (free text is no
  longer a grant); a complexity allowlist entry changes shape (bare number → object); a rev-4 change
  needs one more Delivery Record line.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:spec`,
  `pnpm openspec:check`, `pnpm probe:rule-enforcement`, `pnpm check:baseline-guard`.

## Decomposition

- source_issue: `2026-12-23-rule-enforcer-column-and-subtraction`
- change_count: 1
- this_change: rule-enforcer-column-and-subtraction
- carried_issues: none
- why_this_many: one governance change over the charter column, the exemption locks, the relax grants,
  and the subtraction obligation; they share one semantic ("a rule must say what enforces it, when it
  expires, and what it deleted") and splitting them would let each half degrade into pure addition
- not_split_because: the column without the subtraction obligation is a new table nobody has to act
  on; the obligation without the column has nothing to act on
- landing_order: 1/1

## Change Focus

- primary owner: `checks/gates/charter-detectors.ts`
- seam: gate
- bounded question: can "this rule has no detector", "this exemption never expires", and "this change
  deleted nothing" become visible without adding a gate or a ledger?
- adjacent contracts: `CHARTER.md` §3/§8, R-058, R-061, R-053, `GATE_LIST <= 32`
- evidence seam: `pnpm verify` (`process`, `complexity`, `baseline-guard`) and
  `pnpm probe:rule-enforcement`
- not in scope: product code, vendor, doc ablation, a rule↔enforcer table in `docs/`
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract
- single home: `checks/gates/charter-detectors.ts`
- discovery entry: `pnpm probe:rule-enforcement`
- earliest capture layer: `pnpm verify` (`process` gate) on every commit that touches `CHARTER.md`
