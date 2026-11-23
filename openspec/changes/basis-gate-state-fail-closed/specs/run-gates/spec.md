## ADDED Requirements

### Requirement: Basis gate fails closed on corrupt, missing, or escaped state.json

`checkBasis` SHALL read `state.json` via `readRunState` and append any `state:` error to `errors` rather than collapsing corrupt, missing, or symlink-escaped `state.json` to legacy schema version `0`.

#### Scenario: Corrupt or symlink-escaped state.json fails checkBasis even when BASIS artifacts are valid

- **WHEN** `basis/BASIS.md` and `basis/basis.json` exist and `state.json` contains malformed JSON or is an escaping symlink (`G18`)
- **THEN** `runGate(runDir, 'basis')` returns `ok: false` with a `state:` error in `errors`
