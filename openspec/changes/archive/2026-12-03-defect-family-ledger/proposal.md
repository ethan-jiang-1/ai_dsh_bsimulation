# Proposal: defect-family-ledger

## Why

- After `probe-evidence-rule` (1/3) and `family-oracle-pilot` (2/3), `BUG-337..BUG-424` (88 historical bugs) still have no machine-aggregated family view in `probes/analyze/escape-rate.mjs`, new bug cards in `tools/backlog/templates/bug.md` have no `family` field, and `checks/test/lanes.mjs::censusErrors()` only runs inside `suite-discovery.test.mjs` rather than `pnpm verify:fast`.
- Completing `defect-family-ledger` closes `_backlog/issues/2026-12-02-defect-family-loop.md` (3/3).

## 可观察断言

- 入口: `pnpm probe:escape-rate -- --families` and `pnpm verify:fast` (`checkHygiene`)
- 看到: `escape-rate --families` prints the 9 historical defect families covering `BUG-337..BUG-424` (`mapped >= 88`) plus any live card `family` frontmatter alongside `escaped barriers`; `checkHygiene` fails when `tests/` diverges from `checks/test/suite-census.json`.
- 反例: dropping `probes/analyze/defect-families.json` drops the 88 historical bugs into `unmapped` (`escape-rate.test.mjs` fails); adding an unregistered test case makes `checkHygiene` / `pnpm verify:fast` fail.

## What Changes

- Add `family: none` to `tools/backlog/templates/bug.md` frontmatter and document the `family` field in `_backlog/AGENTS.md`.
- Add committed static family mapping `probes/analyze/defect-families.json` for historical `BUG-337..BUG-424` (without mutating archived bug cards), aggregate live `family` + static ledger entries in `probes/analyze/escape-rate.mjs`, add `--families` CLI flag and `families` JSON payload, and document it in `probes/analyze/README.md`.
- Wire `censusErrors(root)` from `checks/test/lanes.mjs` into `checks/gates/hygiene.mjs::checkHygiene(root)` when `checks/test/suite-census.json` or `tests/` exists, and add deterministic unit tests in `tests/checks/analyze/escape-rate.test.mjs` and `tests/checks/gates/repo-gates.test.mjs`.
- 明确不做：do not edit archived bug cards `_backlog/_archive/bugs/*`, do not create a new gate file or second backlog state store, and do not modify `vendor/dsh` or `packages/bizsim-pack/`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/backlog/templates/bug.md`, `_backlog/AGENTS.md`, `probes/analyze/defect-families.json`, `probes/analyze/escape-rate.mjs`, `probes/analyze/README.md`, `checks/gates/hygiene.mjs`, `checks/test/suite-census.json`, `tests/checks/analyze/escape-rate.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`
- Compatibility: backward-compatible; default `escape-rate` text output stays unchanged without `--families`, and minimal `tempRoot()` fixtures without `tests/` or `suite-census.json` still pass `checkHygiene`.
- Acceptance: `pnpm openspec:check`, `pnpm verify:fast`, `tests/checks/analyze/escape-rate.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tests/checks/backlog/*.test.mjs`, and `tests/checks/gates/dependency-direction.test.mjs` pass.

## Decomposition

- source_issue: `2026-12-02-defect-family-loop`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Rule (`probe-evidence-rule`), test/probe pilot (`family-oracle-pilot`), and tooling/hygiene ledger (`defect-family-ledger`) each deliver one independently verifiable slice.
- not_split_because: All three operationalize "defect family as the unit" after R2 stabilized the product baseline.
- landing_order: `probe-evidence-rule` -> `family-oracle-pilot` -> `defect-family-ledger`

## Change Focus

- primary owner: `probes/analyze/escape-rate.mjs`, `tools/backlog/templates/bug.md`, `checks/gates/hygiene.mjs`
- seam: gate
- bounded question: How can defect families over historical R1/R2 waves and live bug cards be viewed on demand without creating a second state store, while enforcing suite census alignment inside `verify:fast`?
- adjacent contracts: `_backlog/AGENTS.md`, `docs/engineering/repo-hygiene.md`, `checks/gates/doc-maps.mjs`, `tests/checks/gates/dependency-direction.test.mjs`
- evidence seam: `tests/checks/analyze/escape-rate.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `pnpm probe:escape-rate -- --families`
- not in scope: `packages/bizsim-pack/`, `vendor/dsh/`, rewriting `_backlog/_archive/bugs/`
- triggered policies: none

## Approval

- none: not a protected surface (`skip_specs: true`, tooling/hygiene change; touches `checks/gates/`, reviewed independently by subagent)

## Routing

- class: contract
- single home: `_backlog/issues/2026-12-02-defect-family-loop.md`
- discovery entry: `pnpm probe:escape-rate -- --families` + `pnpm verify:fast`
- earliest capture layer: `tests/checks/analyze/escape-rate.test.mjs` + `tests/checks/gates/repo-gates.test.mjs`
