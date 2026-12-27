## ADDED Requirements

### Requirement: Structured subagent receipts obey a strict zero-dependency schema

Worker subagent handoff receipts validated by `src/lib/subagent-receipt.ts` SHALL use zero runtime dependencies and accept only objects with the exact keys `artifact_path`, `status`, `basis_refs`, `gaps`, `dropped`, and `stop_reason`, enforcing safe relative case paths, bounded strings/arrays, closed enums, unique `B-\d+` references, and consistency between `status === 'completed'` and `stop_reason === 'done'`.

#### Scenario: Valid receipts pass and malformed or extra-key shapes fail closed

- **WHEN** `validateSubagentReceipt` or `parseSubagentReceipt` evaluates valid completed/blocked receipts versus missing keys, extra keys, traversal paths, duplicate/invalid `basis_refs`, oversized entries, or mismatched `status`/`stop_reason`
- **THEN** valid receipts return `{ ok: true, value }` and every malformed shape returns `{ ok: false, errors }`

### Requirement: probe:trajectory diagnoses anchored panelist dispatch prompts read-only

`probes/analyze/trajectory.ts` (via `src/lib/trajectory-diagnose.ts`) SHALL reuse `findBriefAnchoringErrors` from `src/lib/gates/panel.ts` on `panelist` spawn prompt text to emit `panelist-dispatch-anchoring` diagnostic smells (exiting 1 under `--strict`) without altering product gate allow/deny decisions.

#### Scenario: Clean dispatch passes and anchored dispatch is flagged under strict diagnosis

- **WHEN** `probe:trajectory --run <runDir> --json --strict` inspects a neutral `panelist` prompt versus a prompt containing `Recommendation:` / leaked conclusion enums
- **THEN** the neutral prompt produces 0 `panelist-dispatch-anchoring` smells (exit 0) and the anchored prompt emits `panelist-dispatch-anchoring` smells (exit 1)
