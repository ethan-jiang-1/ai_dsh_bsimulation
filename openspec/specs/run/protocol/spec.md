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

`bsim init` SHALL freeze `input/BP.md` with basename, `bp_sha256`, and timestamp. After `basis`, `basis_digest` SHALL freeze `BASIS.md`, `basis.json`, and `sources.json`. `bsim digest` treats absent `state.json` as v1 and fails closed on corrupt inputs. `SUPPORTED_SCHEMA_MIN` SHALL be `11` (`v11..v14`); out-of-range schemas SHALL fail closed rather than report corrupt `state.json`.

#### Scenario: Post-freeze mutation and corrupt digest inputs fail closed

- **WHEN** Basis content changes after freeze, or `bsim digest` runs on corrupt `state.json` or `null` in `basis/sources.json`
- **THEN** post-freeze changes fail the structure gate and corrupt digest inputs exit non-zero with explicit diagnostics

#### Scenario: Out-of-range future or retired schemas report incompatible without corrupt-state errors

- **WHEN** a run carries `run_schema_version` below `SUPPORTED_SCHEMA_MIN` or above `RUN_SCHEMA_VERSION` (including future phase, status, method, or digest version values)
- **THEN** reading state preserves the envelope, gates fail closed on `>CURRENT` naming the supported range, and cockpit projection reports `pack_compat.status: "incompatible"` with readable `FINAL.md` instead of corrupt-state errors

#### Scenario: Retired pre-v11 schemas fail closed while v11..v14 remain supported

- **WHEN** a run declares a retired version below `SUPPORTED_SCHEMA_MIN` (`11`) versus a version inside `v11..v14`
- **THEN** compatibility checks and mutators (`checkAgentPack`, `mutateState`, `accept-pack`, `migrate-case`) reject retired schemas naming `v11..v14`, projection marks them read-only `incompatible`, and `v11..v14` runs remain supported without disk migration

### Requirement: Headless HITL answers are run-scoped and fail closed

In headless mode, automated HITL answers SHALL be read from the active run's answer file or from an explicit host-only H0 answer file configured by the host. The host-only path SHALL be absolute, outside the active run, schema-1, operator-supplied, and SHALL be honored only during intake or framed; a missing, malformed, inside-run, or later-phase input SHALL fail closed rather than inventing answers. The default remains the active run's `human/ANSWERS.json`.

#### Scenario: Missing headless answer file fails closed

- **WHEN** a headless HITL request arrives and neither the run's answer file nor a configured host-only H0 answer file is valid
- **THEN** the answerer fails closed without supplying a fabricated human decision

#### Scenario: Host-only answer file is honored only for H0 and never inside the run

- **WHEN** a headless HITL request arrives at intake or framed with a configured absolute host-only schema-1 answer file outside the run
- **THEN** the answerer returns the matching batch, while a later-phase request or an answer path inside the run delegates and fails closed

### Requirement: Decisions carry provenance, unique ids, finite phase-bound options, and machine-first ordering

`bsim decide` SHALL append decisions to `decisions/DECISIONS.md` with explicit owner provenance, monotonic `DEC-*` IDs, idempotent `call_id` retries, and machine facts ahead of user notes. At `v14+`, `--owner human` requires an unconsumed `ask_receipt` or (without `--call-id`) a fresh post-prompt, post-unresolved-ask `user_turn` (`turn_seq=<n>`). `--owner operator` records `proof=operator`. `bsim rerun` invalidates only per-iteration checkpoints.

#### Scenario: Unique decision IDs and machine-first provenance cannot be shadowed

- **WHEN** `bsim decide` appends decisions after a deleted ID or with a user note mimicking `basis_digest=...`, `call_id=...`, or `turn_seq=...`
- **THEN** the new `DEC-*` ID never reuses a prior ID and machine-authored facts precede user notes

#### Scenario: Repeated decide calls with identical call_id are idempotent and conflicts fail closed

- **WHEN** `bsim decide --call-id <id>` is invoked twice with matching `(type, option)` versus a conflicting `(type, option)` or malformed `call_id`
- **THEN** matching retries return the original `DEC-*` ID without duplicating rows or mutating `state.json`, while conflicts or malformed IDs exit non-zero without writing

#### Scenario: Unknown option or wrong phase appends no decision row

- **WHEN** `bsim decide` receives an undeclared option or a decision type disallowed in the current phase
- **THEN** the command exits non-zero and `decisions/DECISIONS.md` is unchanged

#### Scenario: v14 human decisions require non-pending receipts while rerun preserves whole-case approvals

- **WHEN** a v14+ case invokes `bsim decide --owner human` with only an opening BP prompt, after a `pending`/skipped `ask_user_question` without a later reply, or reusing a consumed `call_id`/`turn_seq`, versus with an unconsumed receipt, fresh post-prompt chat turn, or `--owner operator`, or runs `bsim rerun`
- **THEN** opening, unresolved, or reused proofs exit non-zero, valid proofs record `proof=ask_receipt` or `proof=user_turn; turn_seq=<n>` or `proof=operator`, and `bsim rerun` invalidates only per-iteration checkpoints while keeping `frame_run` and `research_approve` valid

### Requirement: H0 frame confirmation and Basis authorization gate entry into framed and simulated phases

`bsim init` SHALL validate single-line `RUN.md ## Decision question`; advancing to `framed` SHALL require latest `frame_run confirm` at `intake`. `bsim method set` SHALL revise `state.json#simulation` only at `intake|framed|basis` while `basis_digest` is null, `basis_authorize` is unapproved, and no conflicting scenario file exists (keeping v14). Advancing to `simulated` SHALL require `basis_authorize approve` matching `basisDigest`.

#### Scenario: Structural question is validated, confirmed at H0, and read back verbatim

- **WHEN** `bsim init` receives a structure-breaking question versus a valid single-line question later confirmed via `frame_run confirm`
- **THEN** structure-breaking questions fail before creating a case, while valid confirmed questions read back verbatim and allow advancing to `framed`

#### Scenario: Stale or missing Basis authorization blocks simulated advance

- **WHEN** `advance --to simulated` runs with no `basis_authorize`, a non-approve option, or a stale `basis_digest`
- **THEN** advancement is refused and `state.json` remains at `basis`

#### Scenario: Auth-locked bsim method set allows pre-authorization switches and refuses post-approval or conflicting switches

- **WHEN** `bsim method set <run> --method <id>` runs on a v12..v14 case at `intake`, `framed`, or `basis` before `basis_authorize approve` without conflicting scenario artifacts versus after a matching `basis_authorize approve`, at `simulated` or later, on a blocked/legacy run, or with a conflicting scenario JSON artifact on disk
- **THEN** pre-authorization switches atomically update `state.json#simulation`, `CURRENT.md`, `journal.md`, and `logs/checks.md` without consuming an `ask_receipt` or bumping `RUN_SCHEMA_VERSION`, while post-approval, post-basis, blocked, legacy, unknown-method, or conflicting-artifact switches fail closed leaving `state.json` unchanged

### Requirement: H1 review route, candidate comparison decisions, and H2 disposition govern closure

At `reviewed`, humans SHALL record `review_route` (`finalize`, `candidates` on `decision_review` only, or `stop`). Candidate lifecycle decisions (comparison-set confirm, retry reconfirm, H2 selection) SHALL use finite options naming an existing member. Closing SHALL require a non-`stop` route and an explicit H2 `candidate_disposition` (`adopt|revise|alternative|reject`), including finalize-without-candidate routes.

#### Scenario: Review route governs transition out of reviewed

- **WHEN** a run at `reviewed` records `stop`, omits `review_route`, or records `finalize` / `candidates`
- **THEN** missing or `stop` routes block closing, `candidates` is allowed only on `decision_review`, and valid routes unlock the corresponding next phase

#### Scenario: Retry reconfirmation preserves membership and rejects unknown candidates

- **WHEN** an owner revises `PLAN.md` and requests retry reconfirmation, or names a candidate absent from the comparison set
- **THEN** valid reconfirmation keeps set membership intact while unknown candidates or invalid options fail closed

#### Scenario: Finalize-without-candidate H2 accepts all four dispositions

- **WHEN** a run takes the finalize route without candidates and records `candidate_disposition` with any of `adopt|revise|alternative|reject`
- **THEN** the decision row is accepted and unlocks `FINAL.md`

### Requirement: Block disposition and feedback routing stay finite, human-owned, and tamper-fenced

Entering `blocked` SHALL preserve run state until a human `block_disposition` decision clears or redirects it. `bsim feedback` SHALL accept only finite declared routing options without mutating the ledger on error, and host write/shell egress fences SHALL deny direct agent mutations to `human/FEEDBACK.md` (`BIZSIM_FEEDBACK_WRITE_DENIED`) while allowing read-only inspection.

#### Scenario: Only human block_disposition changes blocked status

- **WHEN** a run is `blocked` and an automated step attempts to clear it versus a human recording `block_disposition`
- **THEN** the run stays `blocked` until a valid human `block_disposition` is recorded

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

`CURRENT.md` SHALL derive deterministically from `state.json` using explicit schema resolution (`v0` when unversioned). `bsim status` SHALL lock and rewrite `CURRENT.md` only on supported, non-terminal (`phase != closed`, `status != superseded`), pack-matched or pack-accepted cases, and SHALL check manual drift only on active current-schema runs. Entry skill resolution maps every reachable state to a shipped skill.

#### Scenario: Compass derivation, entry skill resolution, and bounded router stay aligned

- **WHEN** `CURRENT.md` is derived and the entry skill is resolved across reachable states and routes
- **THEN** derivation is byte-identical, names the declared posture, resolves every reachable state to a shipped skill, and keeps `AGENTS.md` inside its entry budget

#### Scenario: Unversioned and record-fallback runs resolve explicit schema versions without defaulting to current

- **WHEN** an unversioned run or a state missing `run_schema_version` whose `RUN_RECORD.md` declares `v11` derives next gates or builds a projection
- **THEN** the unversioned run receives `v0` gates and the record-fallback run resolves to `v11`

#### Scenario: bsim status performs zero writes on terminal, drifted, unpinned, or out-of-range cases

- **WHEN** `bsim status` runs on a `closed`, `superseded`, mismatched, unpinned, or unsupported-schema case versus a healthy matched active case
- **THEN** the former leaves `CURRENT.md` untouched without taking `.bsim.lock`, emits no manual drift warning on `<14` cases, and the healthy active case refreshes `CURRENT.md`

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

### Requirement: Receipt appends serialize under the case lock against rerun invalidation

`appendPresentReceipt`, `appendAskReceipt` (via `appendPrivateReceipt`), and host `recordPresentEvent` SHALL hold the canonical case lock (`withLock(runDir)`, re-entrant in-process) so receipt appends serialize with `bsim rerun`'s invalidation, truncation, and marker commit without deadlock. Contention exceeding `BSIM_LOCK_WAIT_MS` SHALL fail closed.

#### Scenario: Concurrent receipt appends wait for or fail closed against rerun invalidation

- **WHEN** another process holds `<runDir>/.bsim.lock` across a rerun invalidation window, or the same process invokes receipt appends and `bsim rerun` inside `withLock(runDir)`
- **THEN** cross-process appends fail closed when the wait budget expires or serialize cleanly behind the rerun commit (never lost or silently orphaned before invalidation), and same-process nested calls complete with zero deadlock

### Requirement: Retry circuit breaker fingerprints case state by content rather than mtime

The retry circuit breaker's `state.json` change fingerprint SHALL hash file bytes (alongside size and parsed lifecycle fields) and SHALL NOT depend on filesystem `mtimeMs`. Identical content with a bumped `mtimeMs` SHALL NOT falsely reset a tripped breaker, while changed content with identical `mtimeMs` and byte length SHALL reset the breaker.

#### Scenario: Breaker ignores mtime-only touches and resets on same-mtime content changes

- **WHEN** a tripped breaker's bound `state.json` is touched with a newer `mtimeMs` without byte changes, versus rewritten with different content of identical byte length and identical `mtimeMs`
- **THEN** the `mtimeMs`-only touch keeps the breaker tripped, and the same-`mtimeMs` content change resets the breaker

### Requirement: journal.md is append-only through bsim journal and fenced from direct writes

`bsim journal <runDir> --text <text> [--actor <actor>]` SHALL append dated entries at the bottom of `journal.md` under the run lock after `assertAgentPack(runDir)`, validating `--actor` against `[A-Za-z0-9._-]+`. Direct agent write/edit and shell mutations targeting `journal.md` SHALL be denied with `BIZSIM_JOURNAL_WRITE_DENIED`, while `bsim journal` and read-only shell commands remain allowed.

#### Scenario: bsim journal appends under lock while direct writes are denied

- **WHEN** a caller invokes `bsim journal <runDir> --text <note>` versus direct `write`/`edit`/shell mutation on `journal.md`
- **THEN** `bsim journal` exits 0 and appends at the bottom of `journal.md` (rejecting missing `--text`, invalid `--actor`, or unknown flags), and direct mutations are denied with `BIZSIM_JOURNAL_WRITE_DENIED`

### Requirement: Present non-template work artifacts fail closed on v14+ full runs without breaking legacy or minimal runs

On `v14+` `stress_test` and `decision_review` runs, `checkTrace` SHALL validate every present non-template `work/*.md` file (excluding `*.template.md`) for regular-file containment, non-empty non-placeholder required sections (`failure modes` + `attacked assumptions` for `work/red-team.md`; `conclusion` + `evidence` for `work/<lens>.md`), and `B-*` citation. Runs omitting `work/`, holding only `*.template.md`, running `quick_review`, or at `v7..v13` SHALL remain unaffected.

#### Scenario: Present bad work artifacts fail v14 checkTrace while absent, template-only, v13, and quick_review pass

- **WHEN** `checkTrace` runs on a `v14` full run with valid vs empty/placeholder/header-only `work/*.md`, versus absent `work/`, template-only `work/`, `v13`, or `quick_review`
- **THEN** valid `work/finance.md` and `work/red-team.md` pass, empty/placeholder/template-copied/missing-`B-*` artifacts fail closed, and absent, template-only, `v13`, and `quick_review` runs pass unchanged
