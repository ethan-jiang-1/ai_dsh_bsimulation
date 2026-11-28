## ADDED Requirements

### Requirement: Non-SaaS cases may explicitly disclose when closed derived formulas do not apply

When none of the closed `calc.*` formulas matches a case's unit or model, `checkScenario` and `bsim calc` SHALL accept an empty `## Derived Metrics` table only if `scenarios/model.json` sets `derived: []` with a non-empty, non-placeholder `derived_not_applicable_reason` AND `## Derived Metrics` in `SCENARIOS.md` includes a non-placeholder disclosure line. Any declared derived row SHALL still undergo strict `computeMetric` verification.

#### Scenario: Disclosed non-applicable derived metrics pass while placeholders fail

- **WHEN** a CNY industrial case sets `derived: []`, sets a substantive `derived_not_applicable_reason`, and explains why under `## Derived Metrics` in `SCENARIOS.md`
- **THEN** `bsim calc` exits `0` and `runGate(runDir, 'scenario')` returns `{ ok: true }`
- **AND** omitting the explanation, using a placeholder (`TBD`/`N/A`), or keeping `derived` non-empty without table rows fails `checkScenario`
