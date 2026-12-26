## MODIFIED Requirements

### Requirement: Scenarios include a base and an alternative

`scenarios/SCENARIOS.md` SHALL include a `base` scenario plus either an alternative scenario or a non-placeholder `no_alternative_reason`, with `B-*` drivers, triggers, and human owners. On `v13+` runs with derived metrics (or any run with non-empty `scenarios[]`), `scenarios/model.json.scenarios[]` SHALL match `## Scenario Matrix` 1-to-1 (case-insensitive); `base` omits `overrides`, and alternatives declare `overrides` or non-placeholder `uncomputed_reason`.

#### Scenario: Base plus alternative or explained base-only matrix passes while unexplained base-only fails

- **WHEN** `SCENARIOS.md` contains a base plus alternative (or base with `no_alternative_reason`), triggers, human owners, and `B-*` drivers versus a base-only matrix lacking `no_alternative_reason`
- **THEN** the complete matrix passes `bsim check --gate scenario`, while missing reasons, drivers, triggers, or owners fail naming the gap

#### Scenario: v13 Scenario Matrix reconciles 1-to-1 with model.json scenarios while v12 stays exempt

- **WHEN** a `v13` `what-if` run omits `scenarios[]`, mismatches Matrix names, declares `base.overrides`, mixes `overrides` with `uncomputed_reason`, or writes a fabricated `downside` output/delta versus a `v12` run with empty `scenarios[]`
- **THEN** `v13` fails `bsim check --gate scenario` naming the mismatch while `v12` remains exempt

### Requirement: Derived metrics use a registered formula

Every `## Derived Metrics` row SHALL use a registered `formula_ref` and matching `scenarios/model.json` entry; `bsim calc` and the scenario gate SHALL recompute `derived[]` and each declared `scenarios[]` entry's `outputs`, `deltas` vs `base`, and `conditional_refs`. Non-finite `calc.static_payback_months.v1` on non-`base` scenarios records `null` (unrecoverable); other non-finite results, unknown refs, arbitrary expressions, or Markdown/JSON mismatches SHALL fail.

#### Scenario: Registered formula matches computed output while unknown ref or narrated mismatch fails

- **WHEN** a row uses a registered formula (`calc.runway.v1`, `calc.human_efficiency.v1`, or unit-payback formulas) versus an unknown `calc.nope.v1` or mismatched Markdown output
- **THEN** matching registered calculations pass, while unknown refs or output mismatches fail naming the ref and values

#### Scenario: Multi-scenario calc writes deterministic outputs, deltas, and unrecoverable downside payback

- **WHEN** `bsim calc` runs on `base`, `upside`, and stressed `downside` `overrides` (plus a qualitative `uncomputed_reason` scenario) and `checkScenario` inspects `model.json` and `SCENARIOS.md`
- **THEN** `outputs`, `deltas`, `conditional_refs`, and unrecoverable `null` downside payback match across JSON, stdout, and Matrix cells, while tampered values fail closed
