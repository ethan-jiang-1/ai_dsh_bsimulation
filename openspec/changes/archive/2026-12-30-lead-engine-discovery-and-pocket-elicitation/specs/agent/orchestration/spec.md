## MODIFIED Requirements

### Requirement: Lead simulation inner-loop typed tools complement shell gates without crossing role isolation

The `lead` preset SHALL expose a closed 8-tool BizSim host set (`bizsim_methods` and `bizsim_enter_case` pre-entry, plus `bizsim_calc`, `bizsim_state`, `bizsim_check`, `bizsim_case`, `bizsim_project`, and `bizsim_transition`) within `R-015` ceilings and drift-checked Lead `sim-engines` skill (replacing `multi-period-cashflow`), while workers receive zero `bizsim_*` tools (`BIZSIM_TOOL_ROLE_DENIED`). `tool-bash` stays mounted pending `T-037` (`R-054`).

#### Scenario: Case-bound Lead executes typed tools inside the DSH agent runtime

- **WHEN** an active case turn runs under preset `lead` with the host plugin mounted
- **THEN** `bizsim_methods`, `bizsim_calc`, `bizsim_state`, and `bizsim_check` execute in-process across all five registered simulation methods with rendered content blocks and structured JSON outputs

#### Scenario: Lead completes full governed lifecycle via the 7 typed tools with zero bash calls

- **WHEN** an offline deterministic Lead session runs `init` through `publish` using only the registered `bizsim_*` typed tools (including `bizsim_methods`) and file tools (zero `bash` calls)
- **THEN** the case reaches `phase: 'closed'` and `status: 'accepted_working_view'` with `0` `bash` invocations, and `retry-breaker`, `tool-trace-rules`, `trajectory-diagnose`, and `probes/eval/oracle.ts` recognize deep-tool paths, `bizsim_transition(publish)`, and `bizsim_check` calls

#### Scenario: Worker presets remain isolated from Lead simulation typed tools

- **WHEN** any worker preset (`analyst`, `critic`, `panelist`, `validator`) enters a turn or attempts to invoke any BizSim typed tool
- **THEN** none of the eight BizSim host tools are exposed in its resolved tool list and any direct invocation fails closed with `BIZSIM_TOOL_ROLE_DENIED`

#### Scenario: Shipped Lead carriers guide typed tool usage cleanly within byte ceilings

- **WHEN** `presets/lead/preset.patch.yml`, Lead skills (`sim-engines` replacing `multi-period-cashflow`), `scaffold/AGENTS.md`, `reference/method-library.md`, `docs/architecture/roles-and-pev.md`, and worker skills are audited
- **THEN** every `bizsim_*` reference resolves in `BIZSIM_ALL_HOST_TOOL_NAMES` with Lead carriers guiding all 8 registered tools alongside `./bin/bsim`, `method-manifests.ts --check` verifies `sim-engines/SKILL.md` stays aligned with all five `ENGINE.md` specs, zero `bizsim_*` names appear in worker skills, `lead/preset.patch.yml` keeps `@deepseek-ai/dsh-tool-bash` mounted pending `T-037`, and resident budgets stay within `lead <= 6200 B`, `totals <= 16500 B`, and `skillCatalog <= 2200 B`

#### Scenario: Shipped presets, skills, and manuals stay self-contained and consistent with hard guards

- **WHEN** shipped `presets/` (YAML and Markdown) and `scaffold/` Markdown manuals are audited against `PROTECTED_WRITE_FILES` and user-facing wording rules
- **THEN** shipped carriers contain zero repository-internal rule/ledger/trigger IDs, retired script names, or internal function signatures, `OWNERS.md` never grants direct Lead writes to protected files, `lead/preset.patch.yml` matches the `deliver` gate-then-close-then-present-then-publish order, and user-facing `text` template blocks omit internal checkpoint/gate jargon and use ASCII `(Recommended)` consistently

### Requirement: Start skill binds cwd and creates the case from the read BP at H0

The Lead `start` skill SHALL ingest attachments/inboxes, disclose readability receipts, triage via `<= 3` pocket-ledger questions after `create_goal` (non-input radio choices only; numbers in free text), route across all 5 methods via `bizsim_methods` (with pre-`basis_authorize` switch disclosure, `human_now: verify against reverse_breakeven threshold`, `SRC-N` `reference_only`, and green/yellow/red degradation in `basis`/`simulate`), allow `Stop / 补充材料` `(Recommended)`, and bind cwd at H0.

#### Scenario: Start skill orders working-directory switch before case bind

- **WHEN** the `start` skill creates a new case from a user-provided BP
- **THEN** the case is initialized from the read BP and the working directory is switched to the case before session binding

#### Scenario: Start skill ingests binary or folder materials and triages three intake paths via ask_user_question

- **WHEN** the user supplies a binary `.docx`/`.pdf`/`.pptx` attachment, a workspace `_inbox-*` manifest, only a document without a question, or an early/low-data business idea
- **THEN** `start` runs `bsim ingest` or reads inside `_inbox-*`, triages in Step 2 (after `create_goal`, before H0) via `<= 3` plain-language pocket-ledger `ask_user_question` prompts whose single-select options contain only non-input choices (conservative estimate / reverse breakeven) while numbers go in free-text input, and freezes staged materials into `input/materials/` via `bsim init --inbox` at H0

#### Scenario: Start skill discloses manifest readability blind spots or clean read before the H0 card

- **WHEN** single-file `bsim ingest` or folder `_inbox-*` intake produces `manifest.json` with readability signals (`rawOnly`, `signals`, `notices`, `warnings`, `bpTruncated`, `omittedFromBp`) or with zero blind spots
- **THEN** `start` inspects those fields identically for both paths, reads omitted `extracted/*.md` files directly when truncated, forbids claiming a full read on blind-spot/`raw_only`/truncated files, and states a one-line plain-language readability receipt (blind spots or clean-read confirmation) in the kickoff briefing before the H0 card without breaking the 12-line cap or pre-case wording rules

#### Scenario: Start skill routes multi-period or payment-term BPs to multi-period-cashflow

- **WHEN** `presets/lead/skills/{start,basis,simulate,sim-engines}/SKILL.md` are inspected for H0 method selection, method switching, and low-data recording
- **THEN** `start` routes across all five registered methods (`what-if`, `multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`) via `bizsim_methods` within the 6270 B ceiling without shell chaining, `basis` discloses any switch on `basis_authorize` and invokes `bizsim_case(method_set)` before `approve` while recording `human_now: verify against reverse_breakeven threshold`, `SRC-N` (`readiness: reference_only`, `sha256: not_available`), and green/yellow/red degradation, and `simulate` loads engine SOP/skeletons via `sim-engines` / `bizsim_methods(describe)` without reading pack source

#### Scenario: Start skill supports Stop / 补充材料 Recommended on unusable material and states slug naming rule

- **WHEN** `presets/lead/skills/start/SKILL.md` and `COMMUNICATION-ZH.md`/`COMMUNICATION-EN.md` H0 card rules are inspected
- **THEN** normal framed cases keep `Confirm option (recommended first)`, fatally unusable material permits leading with `Stop / 补充材料` `(Recommended)`, and one concise naming principle instructs naming the slug after the decision object rather than filename/date
