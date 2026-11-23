## ADDED Requirements

### Requirement: Adoption guard verification inspects brief.call.recommendation and fails closed on corrupt DECISION.json

H2 `candidate_disposition --option adopt` SHALL inspect `brief.call.recommendation` when evaluating critical guards in `assessment/DECISION.json` (`conditional_go` with unsatisfied `severity: critical` conditions), and SHALL reject adoption without mutating `state.json` or `decisions/DECISIONS.md` whenever `assessment/DECISION.json` is corrupt, escaped, unreadable, or non-object JSON (`null`, array, or scalar). An absent `assessment/DECISION.json` SHALL remain permitted for legacy compatibility.

#### Scenario: Valid conditional_go brief with unsatisfied critical guard blocks adoption

- **WHEN** `assessment/DECISION.json` is a schema-valid `decision-brief/1` with `call.recommendation: "conditional_go"` and an unsatisfied `severity: "critical"` condition
- **THEN** `bsim decide <runDir> --type candidate_disposition --option adopt --owner human` exits non-zero naming the unsatisfied guard and leaves `state.json` and `decisions/DECISIONS.md` unchanged

#### Scenario: Corrupt or non-object DECISION.json fails closed on adoption

- **WHEN** `assessment/DECISION.json` contains malformed JSON, `null`, `[]`, or an escaping symlink
- **THEN** `bsim decide <runDir> --type candidate_disposition --option adopt --owner human` exits non-zero and leaves `state.json` and `decisions/DECISIONS.md` unchanged
