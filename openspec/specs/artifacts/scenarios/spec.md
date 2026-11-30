# artifacts/scenarios Specification

## Purpose

Define the deterministic driver tree, scenario comparison matrix (`scenarios/SCENARIOS.md`), and closed formula calculator (`scenarios/model.json`, `bsim calc`) separate from the Basis ledger (`artifacts/basis`).

## Requirements

### Requirement: Scenarios include a base and an alternative

`scenarios/SCENARIOS.md` SHALL include a `base` scenario. Either at least one decision-relevant alternative scenario SHALL be present, or the `base` row SHALL carry a non-empty `no_alternative_reason`. Every driver SHALL cite a `B-*` reference and formula, and every scenario row SHALL name an observable trigger and a human decision owner.

#### Scenario: Base plus alternative or explained base-only matrix passes while unexplained base-only fails

- **WHEN** `SCENARIOS.md` contains a base plus alternative (or base with `no_alternative_reason`), triggers, human owners, and `B-*` drivers versus a base-only matrix lacking `no_alternative_reason`
- **THEN** the complete matrix passes `bsim check --gate scenario`, while missing reasons, drivers, triggers, or owners fail naming the gap

### Requirement: Derived metrics are computed, not narrated

Numeric scenario outputs SHALL be computed deterministically and recorded in `## Derived Metrics` (`metric_id`, `formula`, `input_basis_refs`, `output`) citing at least one `B-*`; prose SHALL NOT invent numbers. When no closed `calc.*` formula fits a non-SaaS case, `scenarios/model.json` MAY set `derived: []` with a substantive `derived_not_applicable_reason` paired with a non-placeholder disclosure in `SCENARIOS.md`.

#### Scenario: Computed metrics or explicit non-applicable disclosure pass while fabricated numbers or placeholders fail

- **WHEN** derived metrics cite formulas and `B-*` inputs, or a non-SaaS case explicitly discloses non-applicability in both `model.json` and `SCENARIOS.md`, versus leaving placeholders (`TBD`/`N/A`) or missing `B-*` inputs
- **THEN** valid metrics and honest disclosures pass `bsim check --gate scenario`, while ungrounded numbers or placeholder disclosures fail

### Requirement: Derived metrics use a registered formula

Every declared `## Derived Metrics` row SHALL name a closed-registry `formula_ref` (including `calc.human_efficiency.v1` in `CNY/person`) and a matching `scenarios/model.json` entry mapping parameters to `B-*` inputs. The scenario gate SHALL recompute from numeric Basis values and verify Markdown output, JSON output, and unit match; unknown refs, invalid parameters, arbitrary expressions, or output mismatches SHALL fail.

#### Scenario: Registered formula matches computed output while unknown ref or narrated mismatch fails

- **WHEN** a row uses `calc.runway.v1` or `calc.human_efficiency.v1` (`revenue=200000000`, `headcount=800` → `250000 CNY/person`) versus an unknown `calc.nope.v1` or a mismatched Markdown output
- **THEN** matching registered calculations pass, while unknown refs or output mismatches fail naming the ref and values

### Requirement: Deterministic calculator validates numeric Basis inputs

`bsim calc` SHALL read only numeric `B-*` values from `basis/basis.json` (skipping qualitative rules, statements, and missing gaps) and SHALL accept only finite numbers or non-empty numeric strings, rejecting `null`, empty strings, booleans, arrays, non-finite values (`NaN`/`Infinity`), and missing/extra parameters with named errors rather than coercing to zero or `Infinity`.

#### Scenario: Non-numeric or missing Basis inputs fail with named parameter errors

- **WHEN** `bsim calc` runs against a `basis.json` containing rules/gaps or receives `null`, `""`, `true`, `[]`, or missing parameters
- **THEN** qualitative items are skipped safely during extraction and invalid formula parameters fail with explicit parameter diagnostics
