# run/protocol Specification

## Purpose

Define the BizSim run state machine (`state.json` sole atomic writer and lock budget, BP/Basis freeze, H0/Basis/H1/H2 human decision ledgers, headless HITL guard, block/feedback/research batches, delivery language, run posture, and derived compass/entry routing). Excludes case lifecycle operations (`run/lifecycle`), session/publish evidence (`run/evidence`), and gate algorithms (`run/gates`).

## Requirements

### Requirement: Phases advance only through bsim

Phase transitions SHALL occur only through `bsim advance` following the declared transition graph (`intake → framed → basis → simulated → reviewed → candidates → validated → closed`, with run-type shortcuts). Phase jumps or invalid transitions SHALL be refused leaving `state.json` unchanged.

#### Scenario: Phase jump is refused leaving state unchanged

- **WHEN** `bsim advance` requests a phase not reachable from the current phase and run type
- **THEN** the command exits non-zero and `state.json` remains unchanged

### Requirement: state.json has one atomic writer with bounded lock wait

`bsim` SHALL be the sole writer of `<case>/state.json` and SHALL commit `state.json` and derived `CURRENT.md` atomically under an exclusive lock (rolling back `state.json` if `CURRENT.md` derivation fails). Concurrent writers SHALL wait up to a deployable lock-wait budget (failing closed when the lock stays held beyond the budget, and rejecting malformed wait budgets before waiting).

#### Scenario: Concurrent writers serialize safely and malformed budgets fail closed

- **WHEN** two writers contend for the lock within or beyond the wait budget, `CURRENT.md` derivation fails, or an invalid wait budget is configured
- **THEN** at most one writer holds the lock, failed derivation leaves `state.json` unchanged, held locks fail closed, and malformed budgets fail immediately

### Requirement: BP and Basis are frozen with source provenance and digest fail-closed

`bsim init` SHALL freeze `input/BP.md` with source basename, `bp_sha256`, and capture timestamp. After `basis`, `basis_digest` SHALL freeze `BASIS.md`, `basis.json`, and `sources.json` so post-freeze content mutations fail `structure`. `basisDigest` SHALL treat absent `state.json` (`ENOENT`) as digest version 1, fail closed on corrupt/escaping/unreadable `state.json`, and reject non-object `basis/sources.json` without raw-text fallback.

#### Scenario: Post-freeze mutation and corrupt digest inputs fail closed

- **WHEN** Basis content changes after freeze, or `bsim digest` runs on corrupt `state.json` or `null` in `basis/sources.json`
- **THEN** post-freeze changes fail the structure gate and corrupt digest inputs exit non-zero with explicit diagnostics

### Requirement: Headless HITL answers are run-scoped and fail closed

In headless mode, automated HITL answers SHALL be read strictly from the active run's answer file and SHALL fail closed when the answer file is absent, malformed, or out of scope rather than inventing answers.

#### Scenario: Missing headless answer file fails closed

- **WHEN** a headless HITL request arrives and the run's answer file is absent
- **THEN** the answerer fails closed without supplying a fabricated human decision

### Requirement: Decisions carry provenance, unique ids, and machine-first ordering

`bsim decide` SHALL append every human decision to `decisions/DECISIONS.md` with explicit owner provenance (`human:<name>` or `operator`), issue monotonic `DEC-*` IDs that are never duplicated or reused even after deletion, deduplicate retries sharing a `call_id` idempotently when `(type, option)` matches, place machine-generated facts (incl. `basis_digest`, `call_id`) ahead of user notes, and align shared `RunPhase`/`RunStatus` enums with `state.ts`.

#### Scenario: Unique decision IDs and machine-first provenance cannot be shadowed

- **WHEN** `bsim decide` appends decisions after a deleted ID or with a user note mimicking `basis_digest=...` or `call_id=...`
- **THEN** the new `DEC-*` ID never reuses a prior ID and machine-authored facts precede user notes

#### Scenario: Repeated decide calls with identical call_id are idempotent and conflicts fail closed

- **WHEN** `bsim decide --call-id <id>` is invoked twice with matching `(type, option)` versus a conflicting `(type, option)` or malformed `call_id`
- **THEN** matching retries return the original `DEC-*` ID without duplicating rows or mutating `state.json`, while conflicts or malformed IDs exit non-zero without writing

### Requirement: H2 disposition is recorded at the review route

Closing a run SHALL require an explicit H2 `candidate_disposition` decision (`adopt`, `revise`, `alternative`, or `reject`) recorded at the review or validated route, including finalize-without-candidate routes which SHALL accept all four dispositions.

#### Scenario: Finalize-without-candidate H2 accepts all four dispositions

- **WHEN** a run takes the finalize route without candidates and records `candidate_disposition` with any of `adopt|revise|alternative|reject`
- **THEN** the decision row is accepted and unlocks `FINAL.md`

### Requirement: H0 writes a confirmed frame and verbatim question

`bsim init` SHALL write `frame/GOAL.md` and seed `RUN.md ## Decision question` with the submitted single-line question (refusing questions that break `RUN.md` structure with zero partial case) or a pending placeholder. Only a latest `frame_run confirm` at `intake` SHALL confirm the question (read back verbatim; candidate-draft authorization defaults false), and `advance --to framed` SHALL require latest `confirm`, a non-placeholder question, and a complete frame.

#### Scenario: Structural question is validated, confirmed at H0, and read back verbatim

- **WHEN** `bsim init` receives a structure-breaking question versus a valid single-line question later confirmed via `frame_run confirm`
- **THEN** structure-breaking questions fail before creating a case, while valid confirmed questions read back verbatim and allow advancing to `framed`

### Requirement: The Basis is authorized before simulation

Before advancing from `basis` to `simulated`, a run SHALL record `basis_authorize` with option `approve` and `basis_digest=<64-hex>` matching the current `basisDigest`, gathered via an explicit native `ask_user_question` after presenting the Basis summary. Missing, skipped, or timed-out answers SHALL append no row, and `advance --to simulated` SHALL refuse missing, non-approve, or stale-digest authorizations.

#### Scenario: Stale or missing Basis authorization blocks simulated advance

- **WHEN** `advance --to simulated` runs with no `basis_authorize`, a non-approve option, or a stale `basis_digest`
- **THEN** advancement is refused and `state.json` remains at `basis`

### Requirement: The review route is a human decision

At `reviewed`, the human SHALL record `review_route` with option `finalize`, `candidates` (permitted only for `decision_review`), or `stop`. `stop` SHALL leave the run at `reviewed`; missing routes SHALL block `candidates` and `closed`, and closing SHALL require a non-`stop` route.

#### Scenario: Review route governs transition out of reviewed

- **WHEN** a run at `reviewed` records `stop`, omits `review_route`, or records `finalize` / `candidates`
- **THEN** missing or `stop` routes block closing, `candidates` is allowed only on `decision_review`, and valid routes unlock the corresponding next phase

### Requirement: Decision options are finite and phase-bound

`bsim decide` SHALL accept only the finite options declared for each decision type at its valid phase(s). Unknown options or wrong phases SHALL fail without appending any row to `decisions/DECISIONS.md`.

#### Scenario: Unknown option or wrong phase appends no decision row

- **WHEN** `bsim decide` receives an undeclared option or a decision type disallowed in the current phase
- **THEN** the command exits non-zero and `decisions/DECISIONS.md` is unchanged

### Requirement: Candidate decisions are finite and name a real candidate

Candidate lifecycle decisions (comparison-set confirmation, retry reconfirmation after owner `PLAN.md` revision, and H2 selection) SHALL accept only finite declared options and SHALL name an existing candidate in the case's comparison set.

#### Scenario: Retry reconfirmation preserves membership and rejects unknown candidates

- **WHEN** an owner revises `PLAN.md` and requests retry reconfirmation, or names a candidate absent from the comparison set
- **THEN** valid reconfirmation keeps set membership intact while unknown candidates or invalid options fail closed

### Requirement: A block is a human-routed control state

Entering `blocked` SHALL preserve run state for explicit human routing, and only a human `block_disposition` decision SHALL clear or redirect a blocked run.

#### Scenario: Only human block_disposition changes blocked status

- **WHEN** a run is `blocked` and an automated step attempts to clear it versus a human recording `block_disposition`
- **THEN** the run stays `blocked` until a valid human `block_disposition` is recorded

### Requirement: Feedback carries a finite route

Recording human feedback (`bsim feedback`) SHALL accept only finite declared routing options and reject unknown routes without mutating the feedback ledger. Host write and shell egress fences SHALL forbid agents from directly writing or mutating `human/FEEDBACK.md` (`BIZSIM_FEEDBACK_WRITE_DENIED`), allowing read-only inspection only.

#### Scenario: Unknown feedback route is refused

- **WHEN** `bsim feedback` receives an undeclared route value
- **THEN** it exits non-zero without appending a row

#### Scenario: Direct agent writes to human/FEEDBACK.md fail closed

- **WHEN** an agent invokes structured write tools or mutating shell commands targeting `human/FEEDBACK.md`
- **THEN** the invocation is denied with `BIZSIM_FEEDBACK_WRITE_DENIED` without modifying `human/FEEDBACK.md`, while read-only views stay permitted

### Requirement: Public research runs only from an approved frozen batch with provenance

Public research SHALL run only from plain-object `research/plan.json` (`status: approved`, exact URLs, and `research_approve approve` at `intake`/`framed`/`basis`). Host egress SHALL deny unapproved URLs, `web_search`, restricted/secret runs, phases at/after `reviewed`, and malformed/non-object (`null`/`[]`) `plan.json` fail-closed without throwing. `bsim research record` and `accept` SHALL record full provenance in one auditable batch.

#### Scenario: Approved URL passes before H1 while unapproved URLs and null plan.json fail closed

- **WHEN** `web_fetch` requests an approved URL before `reviewed` versus an unapproved URL, `web_search`, or `null`/`[]` in `research/plan.json`
- **THEN** only the exact approved URL passes before `reviewed`, while every other case is denied fail-closed

### Requirement: Case compass, entry skill, and bounded entry are derived from state

`CURRENT.md` SHALL be deterministically derived from `state.json` (route-aware, posture-aware, and byte-identical on repeat runs), the entry skill resolver SHALL map every reachable state and route to its exact Lead skill, and the case router `AGENTS.md` SHALL stay within its entry byte budget while preserving core invariants.

#### Scenario: Compass derivation, entry skill resolution, and bounded router stay aligned

- **WHEN** `CURRENT.md` is derived and the entry skill is resolved across reachable states and routes
- **THEN** derivation is byte-identical, names the declared posture, resolves every reachable state to a shipped skill, and keeps `AGENTS.md` inside its entry budget

### Requirement: A case records its delivery language

`bsim init` SHALL resolve the case delivery language (`zh` or `en`) from explicit flags or interface locale, record its value and provenance in `state.json`, and warn when falling back to the default.

#### Scenario: Init records language provenance and warns on default fallback

- **WHEN** `bsim init` runs with an explicit language versus falling back to the default
- **THEN** `state.json` records `language` and provenance, emitting a warning only on default fallback

### Requirement: A run declares a closed-enum run posture

Every current run's `frame/GOAL.md` SHALL carry a `## Run Posture` table using closed-enum values for every posture dimension (`mode`, `depth`, `evidence_bar`, etc.). A missing posture table or any out-of-enum posture value SHALL fail the `frame` gate naming the offending key and value.

#### Scenario: Missing posture table or unknown enum value fails frame gate

- **WHEN** `frame/GOAL.md` omits `## Run Posture` or writes an unknown posture enum value
- **THEN** `bsim check --gate frame` fails naming the missing table or unknown value

### Requirement: A case move joins the writer lock

An operation that moves or removes a case bundle (`archive`, `restore`, and `purge`) SHALL hold the writer lock via `withCaseMove`, wait within the lock budget, and remove any carried `.bsim.lock` in `finally` on every exit path. Late writes against an archived path SHALL fail with a readable `.archive` refusal rather than bare `ENOENT` and SHALL NEVER recreate a ghost case directory.

#### Scenario: Archive waits for a live writer and carries no lock

- **WHEN** `bsim archive` runs while another process holds the case's writer lock, or the case carries a dead lock token
- **THEN** the archive waits for the live holder and moves the case after it releases, reclaims a dead token and moves immediately, and the archived bundle contains no `.bsim.lock`

#### Scenario: Restore and purge wait for a live writer, exception exits clean carried locks, and late writes refuse without ghost directories

- **WHEN** `bsim restore` or `bsim purge` contends with a live lock, a post-rename archive step throws, or a late writer targets an archived case path
- **THEN** `restore` and `purge` wait or fail closed, exception exits leave no `.bsim.lock` in the moved bundle, late writers emit a readable `.archive` refusal, and no ghost directory is recreated to block `bsim restore`
