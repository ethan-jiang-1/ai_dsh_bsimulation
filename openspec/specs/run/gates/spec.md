# run/gates Specification

## Purpose

Own the product-side `bsim check` and phase-advance gate contracts: PEV verdict/hook/anti-tamper rules, phase acceptance matrices, standalone failure auditing, trace provenance and child-session/goal gates, publish evidence, pack identity gating, fail-closed artifact grammar (`G1`–`G21`), contained reads, manual drift, and derived compass verification. Excludes repository-internal AST linters and TypeScript strictness gates (`CHARTER §12`).

## Requirements

### Requirement: PEV gate requires a passing verdict with hook coverage

`bsim check --gate pev` SHALL fail unless every applicable lane's newest numeric iteration records `validation_verdict: pass`, defines unique `hook_id` rows in `PLAN ## Hooks`, and pairs every hook with a passing `VALIDATE ## Hook results` row with evidence (no missing/extra/failing hooks or `CRITICAL` findings under `pass`). On candidate routes, every confirmed member SHALL pass for its current PLAN digest and round; failures and unsatisfied critical guards SHALL block advance/H2/FINAL.

#### Scenario: Missing candidate pass, stale digest, missing hook coverage, or failing hook fails PEV

- **WHEN** any confirmed candidate lacks a current-round pass, `PLAN ## Hooks` is empty, a hook lacks a passing evidence row, or a newer numeric iteration (`iter-10` after `iter-2`) fails
- **THEN** `bsim check --gate pev` fails naming the candidate, round, iteration, or hook and blocks advancement

### Requirement: Advance enforces phase acceptance gates and adoption guards

`bsim advance` SHALL evaluate every gate for the target phase and leave `state.json` unchanged on failure (`structure`/`assessment`/`scenario` before `reviewed`, `panel`/`pev` on long runs, `plan` before `validated`, `structure`/`final` before `closed`). `conditional_go` critical-guard checks SHALL apply unconditionally at H2 `adopt` and only while an active H2 `adopt` disposition is in force during brief/FINAL checks; corrupt `DECISION.json` on `adopt` fails closed.

#### Scenario: Missing phase gates or corrupt DECISION.json on adoption fail closed

- **WHEN** `bsim advance` runs with failing `panel`, `pev`, `plan`, or `final`, or H2 `adopt` runs with an unsatisfied critical guard or corrupt/non-object `DECISION.json`
- **THEN** the command exits non-zero naming the gate or guard and leaves `state.json` unchanged

#### Scenario: Pre-H2 and non-adopt dispositions avoid deadlock while post-adopt tamper still fails

- **WHEN** a `v14` `conditional_go` brief has an open critical guard pre-H2 or under H2 `revise`/`reject` versus after H2 `adopt` is recorded
- **THEN** pre-H2 and `revise`/`reject` succeed in `brief --write`, `brief`, and `final`, whereas H2 `adopt` and post-adopt edits fail naming the open critical guard

### Requirement: bsim check evaluates one named gate and audits failures

`bsim check` SHALL require `--gate` (`all`/`full` run every gate) and print `PASS` only when all pass. With `--json`, it SHALL emit `gate`, `ok`, `code`, `errors`, `note`, `digest`, `parts`, and `hints` via `deriveGateHints()` (shared with `bizsim_check`); without `--json`, a failure SHALL print the same capped hints after its errors. Failing checks SHALL log `check:<gate> | FAIL` under lock without changing state; passing checks stay silent; failures SHALL be data.

#### Scenario: Failing standalone check appends audit row while passing check stays silent

- **WHEN** `bsim check <run> --gate panel` fails versus `bsim check <run> --gate structure` passing
- **THEN** the failure appends one `check:panel` FAIL row leaving `state.json` untouched, while the passing check writes nothing

#### Scenario: Failing check serializes audit row under the run lock

- **WHEN** `.bsim.lock` is held by another writer beyond `BSIM_LOCK_WAIT_MS` versus released within budget during a failing `bsim check`, or held during a passing `bsim check`
- **THEN** timeout reports the lock owner on stderr without writing `logs/checks.md`, waiting within budget appends one complete row, and passing checks exit 0 without waiting

#### Scenario: A gate goes red on placeholders, unresolved ids, and wrong file kinds

- **WHEN** a required prose section is a placeholder block or a cell is `TBD`; a
  `- Gate:` line disagrees with `phaseGates`; a driver cites an undeclared
  `B-*`; two source views disagree; the record repeats `run_id`; an H2 option is
  outside the enum; a plan level is illegal at the phase; a `strong_oppose`
  verdict surfaces no H1 option; or an artifact is a directory
- **THEN** the owning gate fails naming the section/row/field/option/artifact,
  and the message carries no kernel errno or `gate crashed:` prefix

#### Scenario: bsim check --json shares deriveGateHints parity and error code with bizsim_check

- **WHEN** `bsim check <run> --gate basis --json` and composite `--gate basis/sources --json` fail versus `--gate structure --json` passing or a legacy-skipped gate running
- **THEN** failures emit `code: "BIZSIM_GATE_FAILED"`, per-part results, and `hints[]` identical to `bizsim_check` (`deriveGateHints()`) while still appending the FAIL audit row; passes emit `ok: true`, `code: null`, and omit `hints`; and without `--json` the same failure prints `FAIL <gate>`, each error, and the same capped `deriveGateHints()` hints (file, section_or_key, allowed_values when present, command when present)

#### Scenario: bsim check text output names the repair coordinate for an unknown sources field

- **WHEN** `bsim check <run> --gate sources` fails with `unknown kind`, `unknown requirement`, or `basis/sources.json schema must be 1` without `--json`
- **THEN** the text output prints the same error lines and a hint naming `basis/sources.json` (or `basis/BASIS.md`) with the gate's allowed values, or the top-level `schema` key for the schema error

### Requirement: Trace gate requires provable turn provenance and goal completion

`bsim check --gate trace` SHALL require a `lead` session whose header `cwd` and last committed working-directory change bind to the run, plus the Lead tool face, visible non-reasoning assistant output, and a final `turn/end`. It accepts DSH 0.3.0 `workspace-root/change` and stored `working-directory/change` events. For terminal phases (`closed`, `closed_unpublished`, `accepted_working_view`), it SHALL require a `goal/change` goal with non-empty objective and phase `complete`.

#### Scenario: Failed turn, reasoning-only output, foreign cwd, or incomplete goal fails trace

- **WHEN** the linked Lead session ends in `turn/failed`, emits only reasoning blocks, mismatches workspace/run cwd, including a legacy header `cwd` set to the run, or closes without a `complete` run goal
- **THEN** `bsim check --gate trace` fails naming the provenance or goal violation

#### Scenario: 0.3.0 workspace-root/change and stored legacy event names both bind

- **WHEN** a session's last committed working-directory change uses the 0.3.0 `workspace-root/change` event or the stored `working-directory/change` event with the run as its `cwd`
- **THEN** the gate resolves the same session-to-run binding in both cases

#### Scenario: An unclosed final turn, a moved session, or a torn tail

- **WHEN** the log's last turn starts without a closer, the session's last committed working directory is another run, a session names a stale recorded owner whose log is absent, or the log's final zstd frame is torn
- **THEN** the gate fails the open turn (never reusing an earlier turn's `end`), `TRACE.md` labels the foreign session as another directory and not this run, a verified session may relink the stale owner, and the complete frames before a torn tail stay readable

### Requirement: Publishing requires a contained present record and audits failures

`bsim publish` SHALL set `accepted_working_view` only when `FINAL.md` exists and
present evidence (session log or contained `logs/present.jsonl` receipt,
reconciled when both are readable) resolves to `FINAL.md`. Receipt containment
(`G17`/`G18`) and read errors (`EISDIR`, escaping symlinks) SHALL be checked
before reading receipts, and any publish refusal SHALL append a
`publish | FAIL` row to `logs/checks.md` without changing status.

#### Scenario: Valid present evidence publishes while missing, mismatched, or escaping receipts audit FAIL

- **WHEN** the receipt is missing, names another file, is a symlink, or is unreadable, versus a valid present event
- **THEN** only the valid evidence publishes and every refusal appends one FAIL row

#### Scenario: A torn log tail never widens the receipt check

- **WHEN** the session log's last frame is torn while a stale receipt names `deliverables/FINAL.md`
- **THEN** the committed frames remain readable and the stale receipt is still
  refused, so a truncated evidence file cannot turn into a publish

### Requirement: The pack gate fails a mismatched agent pack

`bsim check --gate pack` (included in `--gate all`/`--gate full`) SHALL pass when the running pack identity matches the run's recorded `agent_pack` or a matching `pack_accept`, fail closed when the case schema is outside the supported range, fail naming both identities on an unaccepted mismatch, report `unpinned` with a warning on a pre-v10 run without `agent_pack`, and never write state.

#### Scenario: Matching or accepted pack passes while unaccepted mismatch fails

- **WHEN** `bsim check --gate pack` runs on a matching pack, an accepted pack, or a drifted pack identity
- **THEN** matching and accepted cases pass, while unaccepted mismatches fail naming both digests and block `bsim advance`

### Requirement: A current-schema case requires the decision brief

A current-schema case (current `run_schema_version` (v14)) SHALL require `assessment/DECISION.json` from `simulated` onward and `## Decision brief` at `final` (unreadable/non-object JSON fails as unreadable). On `v13+`, `checkBrief` runs four-way cross-check against `basis.json`, scenarios (`conditional_refs` on `v13+` only), `panel/verdicts/*.json`, and PEV findings. On `v12+`, `required`+`missing` coverage requires dated `revisit: YYYY-MM-DD`; corrupt `state.json` fails `panel` closed.

#### Scenario: Current-schema brief presence and unreadable-vs-missing distinction

- **WHEN** a `v13` (or supported `v10`/`v11`/`v12`) run reaches `simulated`/`reviewed` without `assessment/DECISION.json`, or carries `null`/malformed JSON in `DECISION.json`
- **THEN** absence fails `structure` naming the missing brief, and corrupt/non-object JSON fails `brief` as unreadable

#### Scenario: v13 four-way cross-check catches ledger drift while v9-v12 stays exempt

- **WHEN** a `v13` run omits a `decision_critical` `missing`/`conflicting` Basis gap, cites an unknown `B-*` or uncomputed `formula_ref`, mismatches `change[].current`/scenario `level` or `delta`, drops an `oppose` panelist, or omits/weakens a deferred `CRITICAL`/`MAJOR` finding versus a `v12` run
- **THEN** `v13` fails `bsim check --gate brief` naming the offending dimension and item (`quick_review` exempts Panel/PEV), while `v12` returns `crossCheck.applied: false` and passes

#### Scenario: Pre-v12 revisit routes, v12 scenarios without conditional_refs, and corrupt panel state

- **WHEN** a `v11` run uses `revisit:T+7`, a `v12` run omits `scenarios[].conditional_refs`, or a run with valid `panel/*` has corrupt `state.json`
- **THEN** `v11` `sources` and `v12` `scenario` pass (while `v14` rejects `revisit:T+7`), and `panel` fails closed naming `state:`

### Requirement: The trace gate reports child session evidence

`bsim check --gate trace` SHALL report each Lead child session with its `agentPreset`, depth, and label, enforce required roles, and reject `lead` clones, unknown presets, or unreadable logs. At `v14+`, full reviews reconcile unique human proofs (`call_id`/`turn_seq`), require `>= max(3, verdicts)` completed `panelist` children, reject Lead, non-panelist, or multi-verdict writes, attribute every on-disk verdict file to a completed `panelist`, and require `session_verified` PEV.

#### Scenario: Required worker roles pass while role-clone Lead child or missing validator fails

- **WHEN** a full run has a `lead`-preset child, omits `validator`, or has an unreadable child session
- **THEN** `bsim check --gate trace` fails naming the role-clone, missing role, or unavailable child

#### Scenario: v14 trace rejects ghostwritten panel verdicts and unverified human or validator evidence

- **WHEN** a `v14+` `decision_review`/`stress_test` has fewer than `max(3, verdicts)` completed `panelist` children, Lead/non-panelist/multi-verdict writes, an unattributed on-disk `panel/verdicts/*.json`, missing/opening/reused human proof (`call_id` or `turn_seq`), or non-`session_verified` PEV
- **THEN** `bsim check --gate trace` fails naming the violation while `v7–v13` stays exempt

### Requirement: PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper

A PEV lane SHALL allow at most three numeric iterations (rejecting duplicate names like `iter-1`/`iter-01`), require `DISPOSITION.md` rows plus `## Next`, match `validated_by` to a `validator` child (including bare UUIDs), keep `PLAN.template.md` headers unquoted, and fail if Lead mutated `VALIDATE.md` (via shared tamper audit). At `v14+`, `Hook results.evidence` SHALL be non-fluff (`>= 8` non-space chars) with a verifiable anchor, emitting 3-state `validator_provenance`.

#### Scenario: Attempt cap, duplicate iter directories, bare-UUID validator, and Lead tampering checks

- **WHEN** a lane reaches `iter-4`, contains `iter-1` and `iter-01`, omits `## Next`, sets `validated_by` to an `analyst` UUID, or shows Lead mutating `VALIDATE.md`
- **THEN** `bsim check --gate pev` fails naming the violation while a clean `validator` bare-UUID session passes

#### Scenario: v14 PEV rejects fluff evidence and emits structured validator_provenance

- **WHEN** a `v14+` PEV lane records `"已检查通过"` or runs with unset `DSH_HOME`, absent log, or verified validator log
- **THEN** fluff evidence fails `checkPev`, anchored evidence passes, and `validator_provenance` reports `unverified_no_home`, `unverified_no_session`, or `session_verified`

### Requirement: Artifact grammar parses document structure fail-closed

All case Markdown documents SHALL be parsed through one fail-closed channel governed by `G1`–`G21` (`docs/architecture/artifact-grammar.md`): required sections, tables, and header keys SHALL match only real structure (never fences, HTML comments, or scaffolds), exact `N`-backtick spans SHALL hide `|`, `<!--`, and `-->`, multiline comment reopens SHALL keep stripping, sibling headings/IDs SHALL be unique (`G8`), table widths SHALL match (`G11`), and violations SHALL surface via `GrammarError`.

#### Scenario: Fenced headings, malformed tables, inline-code pipes, and comment reopens follow G1-G21

- **WHEN** a case document hides headings in fences/comments, reopens `<!--` on a comment closing line, mismatches delimiter width, places header keys in a body section (`G15`/`G16`), or embeds `|` inside inline code
- **THEN** inline-code pipes stay cell content, while fenced/commented structure stays invisible and malformed documents fail naming their exact rule ID (`G4`–`G21`)

### Requirement: Case artifact reads stay contained and fail closed on wrong file kinds

A gate that reads a case artifact SHALL report a wrong file kind (a directory or
an unreadable entry) as data naming the artifact, SHALL NOT surface a kernel
errno or a `gate crashed:` prefix, and SHALL NOT throw to the caller. Grammar and
containment violations keep their `GNN` rules; a missing artifact keeps its
missing notice.

#### Scenario: Escaping symlinks, directory-for-file swaps, and corrupt state.json fail closed

- **WHEN** a required artifact is a symlink escaping the case, a directory where a
  file belongs, or `state.json` is corrupt
- **THEN** the gate fails naming `G17`/`G18`, the wrong file kind, or the
  `state:` error, and the call does not throw

#### Scenario: An artifact swapped for a directory

- **WHEN** a required artifact path is a directory instead of a regular file
- **THEN** the gate fails with `<artifact> is a directory, not a regular file`
  and the error carries no errno, no absolute path, and no `crashed` prefix

### Requirement: Manual drift covers every shipped reference file and distinguishes unreadable files

The run-manual drift check SHALL derive its expected file set dynamically from `scaffold/templates/run/reference/` (skipping runs predating `reference/`), flag stale or missing files by name, and report existing manual files that fail with `EACCES`, `EISDIR`, or containment escapes under `unreadable` rather than `missing` without skipping remaining `reference/*` files.

#### Scenario: Stale, missing, and unreadable manual files are classified accurately

- **WHEN** a shipped reference file drifts, `AGENTS.md` is mode `0000` (`EACCES`), or `reference/PHASES.md` is a directory (`EISDIR`)
- **THEN** drift reports stale files, classifies unreadable manuals under `unreadable` (not `missing`), and continues inspecting sibling reference files

### Requirement: Derived CURRENT.md compass is singular, complete, and gate-aligned

`CURRENT.md` SHALL carry each derived field line once and SHALL match the case's
derived question, posture, phase, status, language, iteration, schema, active
decision and active candidate. Its `- Gate:` line SHALL equal the exact gate set
`phaseGates(run_type, target)` derives for the case's phase (or the documented
decision-step text), so a weakened or edited line fails `structure`.

#### Scenario: Repeated field, forged posture/question, or drifted Gate line fails structure

- **WHEN** `CURRENT.md` repeats a derived field, forges its posture or question,
  or its `- Gate:` line disagrees with `phaseGates`
- **THEN** `bsim check --gate structure` fails naming the drift

#### Scenario: A weakened Gate line

- **WHEN** a reviewed-phase `CURRENT.md` advertises only `structure` instead of
  the derived set, or deletes the `- Gate:` line
- **THEN** `bsim check --gate structure` fails naming the drift, and a correct
  line passes

### Requirement: Surface-source gate enforces model-surface byte ceilings and KV-Cache prefix hygiene

`surface-source` (`GATE_LIST <= 32`) SHALL run shared byte-ceiling and KV-Cache prefix checks over `AGENTS.md`, `presets/`, and `scaffold/`, failing on unbudgeted files `>4096 B`, ceiling overruns, volatile runtime/prefix tokens, static ISO timestamps, and `AGENTS.md >100` lines. `COMMUNICATION.md` and `OPERATIONS.md` SHALL stay outside `SURFACE_HOTSPOT_CEILINGS`.

#### Scenario: Surface-source rejects budget overruns and KV-Cache prefix risks and passes clean trees

- **WHEN** `surfaceSourceProblems(root)` runs against a tree containing an unbudgeted file above `4096 B`, a volatile runtime expression, a static ISO timestamp, a volatile prefix variable, root `AGENTS.md` above 100 lines, or `COMMUNICATION.md` above `4096 B`, versus a clean tree
- **THEN** the violating tree returns explicit `surface budget:` and `kv-cache prefix risk:` errors naming each offending file and rule, and the clean tree returns zero problems
