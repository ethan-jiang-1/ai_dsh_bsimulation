## ADDED Requirements

### Requirement: HITL web egress guard fails closed on non-object research/plan.json

`webEgressDecision` SHALL read `research/plan.json` via `readJsonObject` and return `{ kind: 'deny', reason }` without throwing when the plan is missing, corrupt, escaped, or non-object JSON (`null`, array, scalar).

#### Scenario: research/plan.json containing null JSON denies web_fetch cleanly

- **WHEN** `research/plan.json` contains `null` or `[]` in a v2+ run without restricted sources
- **THEN** `webEgressDecision(runDir, 'web_fetch', { url: 'https://example.com' })` returns `{ kind: 'deny', reason }` without throwing `TypeError`
