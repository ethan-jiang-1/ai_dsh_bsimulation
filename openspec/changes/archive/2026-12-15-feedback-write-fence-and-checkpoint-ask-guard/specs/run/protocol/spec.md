# Delta Specification: run/protocol

## MODIFIED Requirements

### Requirement: Feedback carries a finite route

Recording human feedback (`bsim feedback`) SHALL accept only finite declared routing options and reject unknown routes without mutating the feedback ledger. Host write and shell egress fences SHALL forbid agents from directly writing or mutating `human/FEEDBACK.md` (`BIZSIM_FEEDBACK_WRITE_DENIED`), allowing read-only inspection only.

#### Scenario: Unknown feedback route is refused

- **WHEN** `bsim feedback` receives an undeclared route value
- **THEN** it exits non-zero without appending a row

#### Scenario: Direct agent writes to human/FEEDBACK.md fail closed

- **WHEN** an agent invokes structured write tools or mutating shell commands targeting `human/FEEDBACK.md`
- **THEN** the invocation is denied with `BIZSIM_FEEDBACK_WRITE_DENIED` without modifying `human/FEEDBACK.md`, while read-only views stay permitted
