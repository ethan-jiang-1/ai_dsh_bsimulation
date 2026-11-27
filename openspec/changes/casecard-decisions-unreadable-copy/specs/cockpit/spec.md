## ADDED Requirements

### Requirement: CaseCard attributes unreadable DECISIONS.md errors to DECISIONS.md rather than state.json

When `CaseCard` renders a case row whose `error` begins with `decisions/DECISIONS.md:`, it SHALL display `cases.unreadableDecisionsHint` naming `decisions/DECISIONS.md` in both `zh` and `en` instead of `cases.unreadableHint`, while continuing to display `cases.unreadableHint` for `state.json` errors.

#### Scenario: Corrupt DECISIONS.md renders DECISIONS.md hint and leaves state.json unblamed

- **WHEN** `readCases` reads a case with valid `state.json` and unreadable `decisions/DECISIONS.md`
- **THEN** `CaseCard` renders `cases.unreadableDecisionsHint` (containing `decisions/DECISIONS.md`) and does not display `state.json` in the card body, while a corrupt `state.json` row still displays `cases.unreadableHint`
