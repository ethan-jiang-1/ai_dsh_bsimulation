## ADDED Requirements

### Requirement: Calc, research, and archive import readers reject non-object JSON explicitly

`bsim calc`, `research.mjs`, and `importCase` SHALL parse case and archive JSON documents via `readJsonObject` or `parseJsonObject`, surfacing an explicit JSON-object diagnostic instead of an uncaught `TypeError` on `null`, array, or scalar JSON.

#### Scenario: null JSON inputs fail with must be a JSON object diagnostics

- **WHEN** `scenarios/model.json`, `research/results.json`, or an imported archive's `state.json` contains `null`
- **THEN** `bsim calc`, `bsim research record`, and `importCase` fail with diagnostics matching `/must be a JSON object/` rather than `Cannot read properties of null`
