# agent/orchestration Specification

## Purpose

Define BizSim's shipped model-visible agent plane: the five role presets (`lead`, `analyst`, `critic`, `panelist`, `validator`), their tool isolation, ordering, localized framing, and resident byte budgets, plus the Lead skill procedures for H0 case creation, phase/checkpoint cards, delivery language, durable goal yielding, and alignment between shipped carriers and machine gates. Excludes deterministic `bsim` state persistence (`run/protocol`) and gate algorithms (`run/gates`).

## Requirements

### Requirement: Shipped carriers stay aligned with phase and gate contracts

Every non-terminal phase in `TRANSITIONS` SHALL be reachable from Lead skills, templates SHALL match gate headings, and commands/options/tools/gates/rosters/methods SHALL resolve to live registries. Lead examples avoid shell chaining; worker skills stay shell-free; `what-if/ENGINE.md` carries causal v2 SOP while roomy skills stay additive (`R-015`, `R-062`).

#### Scenario: Every phase is reachable from a shipped Lead skill and templates match gate headings

- **WHEN** shipped Lead skills and scaffold templates are compared against `TRANSITIONS` and gate required-section constants
- **THEN** every transition target (including `basis`) appears in a shipped skill and every required template heading matches its gate constant verbatim

#### Scenario: A printed option, tool, roster entry, or method name is real

- **WHEN** the Lead persona offers an H1 option, a skill names a method or a research-plan field, a lane README names a tool, a roster row names its children, or a phase table names a decision phase
- **THEN** the option is in `DECISION_OPTIONS`, the method resolves to a shipped skill, the tool is mounted on the preset, the roster includes every child the gates require, and the phase is legal for that decision type

#### Scenario: Shipped skills and scaffold manual reference only registered CLI commands and gates

- **WHEN** every `bsim <command>` and `--gate <name>` reference across all 12 shipped skills and shipped scaffold manuals is checked against the live CLI command registry and gate list
- **THEN** every referenced command and gate resolves to a real registered entry, Lead skill `bsim` examples avoid shell chaining/substitution (`$()`, `;`, `&&`, `|`, `$VAR`), and all four worker skills contain zero `bsim` CLI invocations

#### Scenario: Shipped case manual and skills remain self-contained with zero repository leaks

- **WHEN** shipped `scaffold/` manuals and `presets/*/skills/*/SKILL.md` are scanned for repository-checkout paths
- **THEN** none reference repository-only paths outside the installed pack or case directory

#### Scenario: Causal ENGINE.md and adversarial/blind skills stay aligned within byte budgets

- **WHEN** `src/methods-specs/what-if/ENGINE.md` and roomy skills (`sim-engines`, `simulate`, `red-team`, `pev-validate`) are validated against surface budgets
- **THEN** `totalPatchBytes <= 16500` and `skillCatalogBytes <= 2200` with `preset.patch.yml` and `basis/SKILL.md` untouched, `what-if/ENGINE.md` carries `bizsim-causal-what-if/2` with 13 matching `key_formulas`, `red-team` runs single-pass isolated pre-mortem on projected Chinese formulas, and `pev-validate` runs decoupled blind checks on formula parity, `conditional_refs`/`missing` hygiene, and `CRITICAL` risk preservation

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

### Requirement: User-facing run output follows the case delivery language

Every shipped role preset (`lead`, `analyst`, `critic`, `panelist`, `validator`) SHALL carry the rule that user-facing run outputs follow the case's recorded delivery language (`zh` or `en`), preserving English machine identifiers, commands, and paths. Before a case exists the Lead SHALL resolve the delivery language from the workspace run settings' recorded `locale`.

#### Scenario: Five presets enforce the recorded case delivery language

- **WHEN** the five shipped preset prompts are inspected
- **THEN** every preset instructs the model to write user-facing output in the case's recorded delivery language while keeping machine identifiers intact

#### Scenario: Model-produced conversation surfaces follow the boundary

- **WHEN** the five preset prompts and the shipped communication reference are inspected
- **THEN** each names tool-call descriptions, step reasoning shown to the user, and inter-step narration inside the delivery-language rule, and the Lead names the pre-case locale source

### Requirement: Phase summaries and human checkpoints follow structured interaction cards

Each completed phase SHALL conclude with a concise five-line executive brief, and each human checkpoint SHALL be presented as one clear decision card pausing for the human answer. Shipped `start/SKILL.md` and `COMMUNICATION.md` SHALL name `stress_test`'s route `finalize-or-stop` (`继续定案/停`), and `ctx.tools.guard()` SHALL enforce `checkpointAskDecision` on reserved checkpoint IDs.

#### Scenario: Phase completion brief and single-card human checkpoint

- **WHEN** the Lead completes a phase or reaches an H0, Basis, H1, or H2 checkpoint
- **THEN** it emits the five-line executive summary and presents one decision card per checkpoint awaiting the human's explicit choice

#### Scenario: Out-of-state reserved checkpoint asks fail closed and non-reserved clarification asks remain allowed

- **WHEN** `ask_user_question` carries reserved checkpoint IDs (`basis_authorize`, `h1_*`, `h2_disposition`) on an unbound session, blocked/pending-block run, invalid phase, or `h2_disposition` with `adopt` while `adoptionGuardsOpen` is non-empty, versus pre-case `h0_frame` or non-reserved clarification IDs
- **THEN** invalid reserved checkpoint asks are denied with `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`, while valid `h0_frame` and general clarifications pass

#### Scenario: Lead carriers align stress-test route copy to finalize-or-stop

- **WHEN** `presets/lead/skills/start/SKILL.md` and `scaffold/templates/run/reference/COMMUNICATION.md` describe the trimmed `stress_test` route step
- **THEN** they state `finalize-or-stop` and `继续定案/停` without `adopt-or-stop` or `采纳/停`

### Requirement: Lead maintains one durable run goal that yields at human checkpoints

A simulation run SHALL create one durable goal once substantive intake or framing begins, answering pure conceptual questions (zero tools) and plain BP overviews (minimal read) without dangling goals, `intake`, `GOAL.md`/`RUN.md`, or H0 cards. Substantive runs SHALL yield on pending human checkpoints. Shipped `basis`, `intake`, `simulate`, and `validator` carriers SHALL give schema/command order and forbid source fishing or `EXECUTE.md` existence probes.

#### Scenario: Durable goal tracks the run and yields at pending human checkpoints

- **WHEN** a Lead session enters substantive intake/framing and later hits a human checkpoint, versus receiving a pure conceptual question or plain-English BP overview request
- **THEN** one durable goal is active for the simulation run, pending human answers yield without advancing or fabricating decisions, and pure questions or plain overviews do not leave a dangling goal or trigger H0 intake

#### Scenario: Shipped skill carriers prevent schema hunting, pre-H0 gate loops, and validator EXECUTE probes

- **WHEN** `basis/SKILL.md`, `intake/SKILL.md`, `simulate/SKILL.md`, `validator/preset.patch.yml`, and `pev-validate/SKILL.md` are inspected
- **THEN** `basis` embeds the minimal `basis/basis.json` schema and command order, `intake` defers `check --gate frame` until after H0 confirm, `simulate` tallies pre-existing `panel/verdicts/*.json` directly via `read` + `panel tally --write`, and `validator` forbids probing `EXECUTE.md` existence and names `iter-1`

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

### Requirement: Subagent collaboration enforces one-way messaging and role write boundaries

Shipped worker presets (`analyst`, `critic`, `panelist`, `validator`) SHALL mount no shell, web, human-question, present, goal, or subagent-control tools. Lead carriers SHALL keep `send_message` Lead-only one-way without `bash sleep` polling, while `validator` owns `VALIDATE.md` only. Host `ctx.tools.guard()` SHALL enforce role fences and H2 gating across `deliverables/FINAL*.md`.

#### Scenario: Worker presets isolate shell, web, HITL, and delegation tools

- **WHEN** all four worker presets (`analyst`, `critic`, `panelist`, `validator`) are inspected
- **THEN** each mounts filesystem and skill tools only, and mounts zero shell, web, ask-user, present, goal, or subagent-control tools

#### Scenario: Lead skills enforce one-way messaging and Validator reads no EXECUTE.md

- **WHEN** Lead orchestration skills, `OPERATIONS.md`, and the `validator` preset and skill are checked
- **THEN** Lead carriers declare one-way `send_message` and forbid `bash sleep` polling, while `validator` owns `VALIDATE.md` and forbids reading `EXECUTE.md` or altering validated artifacts

#### Scenario: Monotonic host guard enforces 5-role read/write isolation across PEV-A, PEV-C, and H2

- **WHEN** role sessions invoke `write`/`edit`/`apply_patch`/`read`/`read_image`/`glob`/`grep`/`present`/`bash` inside an active case
- **THEN** `analyst` writes only non-`red-team.md` under `work/`, `critic` only `work/red-team.md`, `panelist` one session-owned `panel/verdicts/<lens>.json` without reading sibling verdicts, `validator` PEV-A/PEV-C `VALIDATE.md` without reading PEV-A/PEV-C `EXECUTE.md` or `panel/verdicts/**`, and any subagent (`origin === 'subagent'`) with a non-worker preset fails closed
- **AND** `lead` never writes `VALIDATE.md`/`panel/verdicts/*.json` and neither writes nor `present`s `deliverables/FINAL.md` until H2 `candidate_disposition` records at `reviewed`/`validated`/`closed`

#### Scenario: Pre-H2 FINAL draft variants are fenced across write and present tools

- **WHEN** Lead attempts to write or `present` `deliverables/FINAL_draft.md`, `deliverables/FINAL-v1.md`, or `deliverables/FINAL.v1.md` before H2 `candidate_disposition` records
- **THEN** `ctx.tools.guard()` denies both direct writes/shell mutations and `present` identically to `deliverables/FINAL.md`

### Requirement: Prompt-named reference files resolve for the phase that reads them

Every `reference/...` file named by a shipped preset prompt, Lead skill, or scaffold manual SHALL exist in the shipped run templates `bsim init` copies into every case. The Lead persona, the only preset that runs before a case exists, SHALL pair every run-relative `reference/...` mention with an explicit post-case declaration and a pre-case fallback naming its in-skill source.

#### Scenario: The Lead's COMMUNICATION pointer resolves post-case and falls back at H0

- **WHEN** the Lead persona names a run-relative reference file such as `reference/COMMUNICATION.md`
- **THEN** the same sentence declares it as the run's file for after the case exists and names the pre-case fallback (the `start` skill's H0 card skeleton), and the named file exists in the shipped run templates

#### Scenario: Worker personas, Lead skills, and scaffold manuals name only run-shipped reference files

- **WHEN** the four worker personas, the Lead skills, and the scaffold manuals name a `reference/...` file
- **THEN** each named file exists in the shipped run templates the init command copies into every case

### Requirement: The Lead reads and searches only the workspace, the attachment store, and human-given paths

The Lead persona SHALL confine `bash` searches and file reads to the project workspace, the host attachment store, and paths a human explicitly provides. The `start` skill SHALL include a missing-material branch: when an attachment is a manifest whose referenced body files are not in the workspace or attachments, it lists what is missing and asks the human for the file or an explicit path (requesting free-text input) instead of scanning the filesystem.

#### Scenario: Missing BP material asks instead of scanning

- **WHEN** an attachment is a source manifest whose referenced body files exist neither in the workspace nor in the attachment store
- **THEN** the start skill lists the missing items and asks the human for the file or an explicit path, and no host-home search runs

#### Scenario: The persona states the containment boundary

- **WHEN** the Lead persona's startup routing line is inspected
- **THEN** it confines searches and reads to the workspace, the attachment store, and human-given paths, and says to ask for missing material instead of scanning

### Requirement: Checkpoint asks stay on the preset's bounded timed budget

The Lead persona and its checkpoint skills SHALL instruct the model never to pass a per-call `timeout` to `ask_user_question`, keeping every ask on the preset's finite timed budget so the deadline returns pending and the turn keeps a step boundary. The pack host half SHALL deny an `ask_user_question` call whose `timeout` is `-1` before execution, with a model-facing reason naming the remedy, and SHALL record the denial in the host trace.

#### Scenario: An unbounded ask is denied and the turn continues

- **WHEN** a scripted Lead turn calls `ask_user_question` with `timeout: -1`
- **THEN** the tool is not executed, the model receives a deny result naming the remedy (call it without `timeout`), the turn finishes on its next step, and the host trace records the denial

#### Scenario: The ask row and the prompts stay bounded

- **WHEN** the Lead preset patch and its checkpoint skills are inspected
- **THEN** `tool-ask-user` runs in timed mode with a finite positive timeout, and the persona and the H0 skill forbid passing a per-call timeout

### Requirement: The Lead opens every simulation with a kickoff briefing before the first decision card

Before the first decision card of a new simulation, the Lead SHALL speak one plain sentence, then post a kickoff briefing of at most 12 lines: the decision, quick findings placed before the card, and five stages (确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付; English Frame · Basis · Simulate · Review · Decide), each marked as needing the human or not. Before the case exists, user-visible text SHALL NOT contain internal words; phase briefs SHALL use the same stage names with an `n/5` count.

#### Scenario: The briefing precedes the first card and names the five stages

- **WHEN** the shipped `start` skill and the communication reference are inspected
- **THEN** the opening-line step precedes the kickoff-briefing step, which precedes the H0 card step; both carriers name the five stages with the human-needed markers and cap the briefing at 12 lines; and the Chinese and English templates carry the same stage names

#### Scenario: Pre-case wording bans internal words and findings come before the card

- **WHEN** the `start` skill's wording rules are inspected
- **THEN** it bans `CURRENT.md`, skill names, `schema`, hashes, `fixture`, `H0/H1/H2`, `PEV`, `gate`, and the retired Basis synonym listed in the skill before the case exists, pins the Basis word to 推演依据, requires findings before the card, and gives the H0 card plain-language headers instead of `H0`

#### Scenario: Phase briefs count five stages

- **WHEN** the communication reference's phase brief templates are inspected
- **THEN** both languages headline `n/5` with a stage name and no six-step count remains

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

### Requirement: Deterministic bsim projection and scaffold levers automate copy-bound artifacts

The `bsim` CLI SHALL expose five idempotent, locked (`withGuardedCaseLock`), atomic, section-scoped levers without adding a new binary or gate: `basis --seed-sources`, `calc --project`, `scaffold <assessment|pev|candidate|final>`, `panel <brief|tally>`, and `init` (`_run-settings.json` `pace`) plus `brief --sync-final`. Invalid inputs, disallowed phases, symlinks, or missing prerequisites SHALL fail closed with `BIZSIM_ERROR_CODES.PROJECTION_INVALID` while preserving surrounding prose.

#### Scenario: Basis seeding and scenario projection preserve prose and stay idempotent

- **WHEN** `bsim basis <run> --seed-sources --write --json` seeds `SRC-1` and manifest blind spots and `bsim calc <run> --project --json` projects computed outputs into `scenarios/SCENARIOS.md` twice
- **THEN** `SRC-1` matches `state.bp_sha256`, blind spots land in `## Coverage`, `## Derived Metrics` and `## Scenario Matrix` carry computed values while keeping authored prose and judgment columns verbatim, repeat runs report `changed: false`, and drifted `SRC-1` or corrupt `model.json` fail closed with `BIZSIM_PROJECTION_INVALID`

#### Scenario: Scaffold levers prefill mechanical headers and guard H2 and retry limits

- **WHEN** `bsim scaffold assessment|pev|candidate|final --write --json` runs across assessment, PEV-A/PEV-C, candidate, and post-H2 final artifacts
- **THEN** mechanical digests, iterations, rounds, and `outcome_kind` populate idempotently without overwriting existing prose or `VALIDATE.md`, while pre-H2 `final`, `--iter 4`, or invalid `--lane` fail closed with `BIZSIM_PROJECTION_INVALID`

#### Scenario: Panel generators enforce anti-anchoring and non-averaged tallying

- **WHEN** `bsim panel brief --write --json` and `bsim panel tally --write --json` run against a run with split verdicts including `strong_oppose`
- **THEN** `panel/brief.md` passes anti-anchoring, `panel/PANEL.md` reports a split consensus with H1 options while preserving extra sections verbatim and passing `checkPanel`, repeat runs report `changed: false`, and fewer than 3 verdicts fail closed with `BIZSIM_PROJECTION_INVALID`

#### Scenario: Init resolves omitted run type from settings and brief --sync-final updates mechanical FINAL sections

- **WHEN** `bsim init` omits `--type` against `_run-settings.json` (`pace: "medium"` versus `"auto"` or corrupt JSON) and `bsim brief <run> --sync-final --json` runs on a post-H2 `FINAL.md` twice
- **THEN** `pace: "medium"` creates a `stress_test` run while `"auto"` and corrupt JSON fail closed; `FINAL.md` syncs `- outcome_kind:`, `## Scenario table`, and missing confirmed `DEC-*` rows while preserving authored prose verbatim and reporting no changes on the second run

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
