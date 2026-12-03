# Spec Delta

## MODIFIED Requirements

### Requirement: Lead maintains one durable run goal that yields at human checkpoints

A simulation run SHALL create one durable run goal once substantive business intake or framing begins (answering pure greetings or capability questions without creating a dangling goal), track the case through completion, and yield without advancing phases or writing human-owned decisions whenever a human checkpoint (`ask_user_question`) is pending.

#### Scenario: Durable goal tracks the run and yields at pending human checkpoints

- **WHEN** a Lead session enters substantive intake/framing and later hits a human checkpoint, versus receiving a pure greeting
- **THEN** one durable goal is active for the simulation run, pending human answers yield without advancing or fabricating decisions, and pure greetings do not leave an empty dangling goal

### Requirement: Start skill binds cwd and creates the case from the read BP at H0

The Lead `start` skill SHALL ingest binary Word/PDF/PPT attachments via `bsim ingest`, read staged workspace `_inbox-*` folders inside `<workspace>`, triage doc-only, idea-only, and doc+question paths via plain-language native `ask_user_question` cards, create the case at H0 (`bsim init --inbox` freezing `input/materials/` for case-relative `SRC-2..N`, or `--bp` for text), and switch the session working directory to the case before binding.

#### Scenario: Start skill orders working-directory switch before case bind

- **WHEN** the `start` skill creates a new case from a user-provided BP
- **THEN** the case is initialized from the read BP and the working directory is switched to the case before session binding

#### Scenario: Start skill ingests binary or folder materials and triages three intake paths via ask_user_question

- **WHEN** the user supplies a binary `.docx`/`.pdf`/`.pptx` attachment, a workspace `_inbox-*` manifest, only a document without a question, or only an early business idea
- **THEN** `start` runs `bsim ingest` or reads inside `_inbox-*`, triages via plain-language `ask_user_question` cards (2-3 angles for doc-only, <= 3 questions into a structured summary for idea-only), and freezes staged materials into `input/materials/` via `bsim init --inbox` at H0
