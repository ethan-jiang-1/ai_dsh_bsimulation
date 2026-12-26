## MODIFIED Requirements

### Requirement: Start skill binds cwd and creates the case from the read BP at H0

The Lead `start` skill SHALL ingest binary attachments via `bsim ingest`, read staged `_inbox-*` folders, triage intake paths via `ask_user_question`, disclose a readability receipt from `manifest.json` before H0, select `what-if` vs `--method multi-period-cashflow` using explicit dual-sandbox criteria, create the case at H0, and switch cwd before binding.

#### Scenario: Start skill orders working-directory switch before case bind

- **WHEN** the `start` skill creates a new case from a user-provided BP
- **THEN** the case is initialized from the read BP and the working directory is switched to the case before session binding

#### Scenario: Start skill ingests binary or folder materials and triages three intake paths via ask_user_question

- **WHEN** the user supplies a binary `.docx`/`.pdf`/`.pptx` attachment, a workspace `_inbox-*` manifest, only a document without a question, or only an early business idea
- **THEN** `start` runs `bsim ingest` or reads inside `_inbox-*`, triages via plain-language `ask_user_question` cards (2-3 angles for doc-only, <= 3 questions into a structured summary for idea-only), and freezes staged materials into `input/materials/` via `bsim init --inbox` at H0

#### Scenario: Start skill discloses manifest readability blind spots or clean read before the H0 card

- **WHEN** single-file `bsim ingest` or folder `_inbox-*` intake produces `manifest.json` with readability signals (`rawOnly`, `signals`, `notices`, `warnings`, `bpTruncated`, `omittedFromBp`) or with zero blind spots
- **THEN** `start` inspects those fields identically for both paths, reads omitted `extracted/*.md` files directly when truncated, forbids claiming a full read on blind-spot/`raw_only`/truncated files, and states a one-line plain-language readability receipt (blind spots or clean-read confirmation) in the kickoff briefing before the H0 card without breaking the 12-line cap or pre-case wording rules

#### Scenario: Start skill routes multi-period or payment-term BPs to multi-period-cashflow

- **WHEN** `presets/lead/skills/start/SKILL.md` is inspected for H0 method selection
- **THEN** it names explicit criteria distinguishing `what-if` from `--method multi-period-cashflow` without exceeding resident byte ceilings or introducing shell chaining
