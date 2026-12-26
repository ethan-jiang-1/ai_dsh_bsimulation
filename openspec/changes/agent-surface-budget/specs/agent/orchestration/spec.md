## MODIFIED Requirements

### Requirement: Role presets declare isolated tool faces, ordering, and localized framing

The five presets SHALL assign `lead` `order: 0` and workers `order: 91..94` with jargon-free bilingual descriptions, and `lead` SHALL mount the four fixed worker tools without `agent-team`. Worker presets SHALL declare `instructionFileCandidates: [AGENTS.md, CURRENT.md]`. `panelist` SHALL request at most 3 decision-impacting items per array without `(3)/(3)/(3)/(2)` padding quotas (`kill_criteria` optional); `checkPanel` stays compatible with legacy `>= 3` verdicts.

#### Scenario: Preset picker renders clean bilingual descriptions and internal worker framing

- **WHEN** `presets/*/preset.patch.yml` are validated and assembled
- **THEN** `lead` has `order: 0`, workers have contiguous `order` `91..94`, all five descriptions are bilingual without banned internal jargon, and all four workers declare internal-subagent framing

#### Scenario: Lead mounts four fixed worker tools and zero team rows

- **WHEN** the Lead preset patch is composed
- **THEN** it mounts the four fixed subagent roles (`analyst`, `critic`, `panelist`, `validator`) and zero `agent-team` rows

#### Scenario: Worker presets discover AGENTS.md and CURRENT.md and panelist drops padding quotas

- **WHEN** worker preset patches, `panel-review/SKILL.md`, and `checkPanel` are validated
- **THEN** all four worker presets declare `instructionFileCandidates: [AGENTS.md, CURRENT.md]`, `panelist` instructions specify at most 3 decision-impacting items without `(3)/(3)/(3)/(2)` quotas, and `checkPanel` accepts both legacy `>= 3` item verdicts and relaxed `1-3` item verdicts (with optional `kill_criteria`) while still rejecting empty required arrays

### Requirement: Resident prompt and skill catalog surface stays within byte ceilings

The assembled resident model surface SHALL stay within `sizes.presets.lead.patchBytes <= 6200`, `sizes.totals.patchBytes <= 16500`, and `sizes.totals.skillCatalogBytes <= 2200`. Shipped `reference/COMMUNICATION.md` and `reference/OPERATIONS.md` SHALL act as 1-hop indexes to split topic files (`COMMUNICATION-{ZH,RULES,EN}.md`, `OPERATIONS-{HITL,STATE,COMMANDS}.md`), each below `4096 B`.

#### Scenario: Assembled resident prompt and skill surface stays under ceiling

- **WHEN** the resident model surface of shipped `presets/` patches and skill catalogs is measured
- **THEN** Lead patch bytes are at most `6200`, total patch bytes are at most `16500`, and skill catalog bytes are at most `2200`

#### Scenario: Split communication and operations reference files stay under 4096 B behind 1-hop indexes

- **WHEN** `surface-audit` and `surface-source` inspect `packages/bizsim-pack/scaffold/templates/run/reference/`
- **THEN** `COMMUNICATION.md`, `OPERATIONS.md`, and all split topic files are each under `4096 B` and reachable in one hop from their respective index file

### Requirement: Start skill binds cwd and creates the case from the read BP at H0

The Lead `start` skill SHALL ingest binary attachments, read `_inbox-*` folders, triage via `ask_user_question`, disclose a `manifest.json` readability receipt before H0, choose `what-if` vs `multi-period-cashflow`, allow `Stop / 补充材料` `(Recommended)` on unusable material without changing gate allow/deny, state a concise slug naming rule (decision object, not filename/date), create the case at H0, and switch cwd before binding.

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

#### Scenario: Start skill supports Stop / 补充材料 Recommended on unusable material and states slug naming rule

- **WHEN** `presets/lead/skills/start/SKILL.md` and `COMMUNICATION-ZH.md`/`COMMUNICATION-EN.md` H0 card rules are inspected
- **THEN** normal framed cases keep `Confirm option (recommended first)`, fatally unusable material permits leading with `Stop / 补充材料` `(Recommended)`, and one concise naming principle instructs naming the slug after the decision object rather than filename/date
