# Proposal: calc-numeric-strictness-and-scenario-gate

## Why

Three deterministic calculator and scenario-gate defects (`BUG-343`, `BUG-421`, `BUG-422`, Family F4) share one structural root cause: `calc.mjs::numericBasisValues` and `gates/scenario.mjs` bypassed strict decimal parsing and skipped machine-view / exact-header / scenario-uniqueness enforcement:

- `BUG-343`: `calc.mjs::numericBasisValues` and `gates/scenario.mjs::numberFrom` blindly strip all `,` characters before `Number(...)`, turning European comma-decimal values like `"1.234,56"` into `1.23456` (silent 1000× rescaling) and letting the wrong number pass `bsim check --gate scenario`.
- `BUG-421`: `numericBasisValues` calls `String(item.value).replaceAll(',', '')` on arbitrary JSON types before `computeMetric`, silently turning JSON arrays (`[10, 20]` -> `1020`, `[100]` -> `100`) and non-decimal radix strings (`"0x10"` -> `16`) into valid inputs, violating `artifacts/scenarios::Deterministic calculator validates numeric Basis inputs`.
- `BUG-422`: `gates/scenario.mjs` never validates `scenarios/model.json`'s `formula_ref` or `unit` against Markdown / the formula registry, uses substring `columnIndex` matching that accepts `CHARTER.md §3`-prohibited `not_<column>` headers (`not_formula`, `not_scenario`, `non_human_owner`), and allows duplicate `base` rows or placeholder `no_alternative_reason` (`TBD`, `-`, `待定`) to bypass the alternative-scenario contract.

## 可观察断言

- 入口: `bsim calc <runDir>`, `bsim check <runDir> --gate scenario`
- 看到:
  - `calc.mjs::parseStrictNumeric` (shared by `numericBasisValues`, `computeMetric`, and `gates/scenario.mjs::numberFrom`) accepts finite numbers, canonical decimals, and valid English thousands grouping (`1,234.56`), and fails closed (`null`) on European comma-decimal formats (`1.234,56`, `12,34`), malformed grouping (`1,23,456`), JSON arrays (`[100]`, `[10, 20]`), booleans, objects, and hex/octal/binary literals (`0x10`, `0o10`, `0b10`).
  - `gates/scenario.mjs` checks `model.json` `formula_ref` and `unit`, enforces exact header matching (`driver_id`, `formula` / `formula / relation`, `input_basis_refs`, `scenario`, `trigger`, `human_owner`), rejects duplicate scenario rows (`base`), and rejects placeholder `no_alternative_reason` values (`TBD`, `TBD.`, `-`, `待定`, `待定。`).
- 反例: `bsim calc` and `bsim check --gate scenario` refuse `1.234,56`, `[10, 20]`, `0x10`, `model.json` `formula_ref`/`unit` drift, `not_<column>` headers, duplicate `base` rows, and placeholder `no_alternative_reason`.

## What Changes

- `packages/bizsim-pack/src/lib/calc.mjs`: export single-owner `parseStrictNumeric(raw)` with strict decimal + English thousands regex validation, and route `numericBasisValues` and `computeMetric` through it.
- `packages/bizsim-pack/src/lib/gates/scenario.mjs` and `packages/bizsim-pack/src/cockpit/studio.mjs`: route `numberFrom` and studio numeric reads through `parseStrictNumeric` (deleting duplicate `parseFiniteNumber`); validate `entry.formula_ref` and `entry.unit` in `checkDerivedRow`; replace substring `columnIndex` with exact header matching (`checkDriverTree`, `checkScenarioMatrix`); reject empty/duplicate scenario rows and placeholder `no_alternative_reason` via `isPlaceholderReason`.
- `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `checks/test/suite-census.json`: add 3 dedicated regression tests covering `BUG-343`, `BUG-421`, and `BUG-422`.
- 明确不做：No edits to `vendor/dsh`, no changes to pinned module surfaces, and no unconfirmed currency/sign/precision domain policy changes (`_backlog/issues/2026-12-03-calc-unit-consistency-and-sign-domain-contract.md` remains held for human ruling).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`
- Tests: `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Valid decimal and English thousands-grouped numbers (`1234.56`, `1,234.56`, `-0.5`, `0`), standard `Driver Tree` (`formula` and `formula / relation`) and `Scenario Matrix` templates, and honest non-placeholder `no_alternative_reason` / `derived_not_applicable_reason` disclosures remain intact.
- Acceptance: 3/3 regressions RED before fix and GREEN after; 3/3 cards pass `pnpm backlog:prove-red`; 84/84 calc/scenario/studio/defensive tests GREEN; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-343-numeric-basis-locale-format-silently-rescales`
- change_count: 1
- this_change: none
- carried_issues: `BUG-421-calc-numeric-basis-coerces-arrays-and-hex`, `BUG-422-scenario-gate-ignores-model-ref-unit-and-accepts-not-columns-dup-base`
- why_this_many: All 3 cards enforce the `artifacts/scenarios` numeric calculator and scenario gate contract across the same two files (`calc.mjs` and `gates/scenario.mjs`).
- not_split_because: `BUG-343` and `BUG-421` are fixed by the exact same `parseStrictNumeric` single-owner parser shared by `calc.mjs` and `gates/scenario.mjs`, and `BUG-422` closes the remaining machine-view and matrix contract checks in `gates/scenario.mjs`.
- landing_order: 2/3

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`
- seam: gate
- bounded question: Fail closed on ambiguous European comma-decimal formats, JSON arrays, non-decimal radix literals, `model.json` drift, `not_<column>` headers, duplicate `base` rows, and placeholder `no_alternative_reason` across calculator and scenario gate.
- adjacent contracts: `artifacts/scenarios::Derived metrics use a registered formula`, `artifacts/scenarios::Scenarios include a base and an alternative`
- evidence seam: `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`
- not in scope: Currency/sign/precision domain policy (`2026-12-03-calc-unit-consistency-and-sign-domain-contract`), brief/pack/structure rendering (`BUG-415`/`416`/`423`).
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/calc.mjs`
- discovery entry: `bsim calc <runDir>`, `bsim check <runDir> --gate scenario`
- earliest capture layer: `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`
