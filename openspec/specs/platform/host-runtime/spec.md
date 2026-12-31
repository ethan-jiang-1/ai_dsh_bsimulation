# platform/host-runtime Specification

## Purpose

Define BizSim's live DSH runtime host surface: zero-dependency `ctx.bizsim` Cordis service, Lead-only typed tools (`bizsim_calc`, `bizsim_state`, `bizsim_check`, `bizsim_enter_case`), monotonic `ctx.tools.guard()` egress/role/shell/ParseGap fences (including restricted-run shell fencing), bounded DSH-native case anchor, non-mutating observe-and-guard retry circuit breaker, portable host receipts (`logs/present.jsonl`), and zero-approval runtime enforcement. Excludes static host/bundle defaults (`platform/host-boundary`).

## Requirements

### Requirement: The host half provides the zero-dependency ctx.bizsim Cordis service

When mounted, the BizSim host entry SHALL provide a `bizsim` service on the Cordis host context via `ctx.provide('bizsim', service)` exposing registered simulation method lookup, case method resolution, deterministic closed-formula evaluation, read-only case calculation delegation, and read-only gate checks, automatically withdrawing the service when the plugin fiber disposes, without adding runtime npm dependencies or altering the strict `{ name, Config, apply }` host export shape.

#### Scenario: Host plugin provides ctx.bizsim and cleans up on dispose

- **WHEN** `bizsim-host` activates on a real Cordis Context and later its plugin fiber disposes
- **THEN** `ctx.get('bizsim')` resolves registered methods and computes closed formulas while active, `fiber.dispose()` withdraws the service cleanly, and strict named exports `{ name, Config, apply }` remain unchanged

### Requirement: The host half registers Lead-only case-scoped BizSim typed tools

When `ctx.tools` is present, `bizsim-host` SHALL register `bizsim_calc`, `bizsim_state`, and `bizsim_check` backed by `ctx.bizsim`, gated by per-Agent visibility and monotonic `ctx.tools.guard()` to active `lead` sessions without touching `state.json`. Failed `bizsim_check` calls SHALL return up to 5 constant-derived `hints[]` and surface a warning note at the 3rd varying-error failure.

#### Scenario: Active case Lead session resolves schemas and executes calculation, state, and gate checks

- **WHEN** the host plugin installs on a `ToolsService` and evaluates an active case session assigned to preset `lead`
- **THEN** `bizsim_calc`, `bizsim_state`, and `bizsim_check` appear in that Agent's resolved tool set with DSH-compliant input and output schemas
- **AND** `bizsim_calc` executes read-only preview by default, supports optional controlled scenario write-back (`write: true`) without modifying `state.json`, and supports `explain_ref` across both `what-if` and `multi-period-cashflow`
- **AND** `bizsim_state` and `bizsim_check` return lossless JSON state and gate diagnostics cleanly, and unregister on plugin disposal

#### Scenario: Failing bizsim_check attaches capped constant-derived repair hints

- **WHEN** `bizsim_check` fails on `basis`, `sources`, `frame`, `panel`, or `brief` (or `all`)
- **THEN** the structured result carries at most 5 `hints[]` entries naming `file`, `section_or_key`, and constant-derived `allowed_values`/`command` without touching `state.json`

#### Scenario: Non-Lead presets and unbound sessions are excluded and denied fail-closed

- **WHEN** a worker preset (`analyst`, `critic`, `panelist`, `validator`), an unknown preset, or a session without an active case directory resolves or calls any BizSim typed tool
- **THEN** the per-Agent tool set omits all three tools
- **AND** direct execution against the included tools is rejected by the monotonic `ctx.tools.guard()` with `BIZSIM_TOOL_ROLE_DENIED`

### Requirement: The host half exposes a Lead case-entry tool before binding

The host plugin SHALL expose `bizsim_enter_case` to a Lead session on a project workspace that has at least one case, moving that session's working directory to a case directory inside its workspace and refusing paths that are not contained run bundles or that another session owns. Read-only viewer, non-Lead, and subagent sessions SHALL NOT see or invoke it.

#### Scenario: Lead enters a case created in its workspace

- **WHEN** a Lead session opened on the project workspace calls `bizsim_enter_case` with the path of a case in that workspace
- **THEN** the host moves the session working directory to that case and subsequent binding and trace checks see the case as the session's run

#### Scenario: Foreign, escaping, or non-Lead entry is refused

- **WHEN** the path is outside the workspace run set, is a symlink, belongs to another session, or the caller is a worker, subagent, or read-only viewer
- **THEN** the host refuses or hides the tool without moving the session directory, and the role guard rejects direct invocations with `BIZSIM_TOOL_ROLE_DENIED`

### Requirement: The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()

`bizsim-host` SHALL register ask-timeout, protected-file, shell/web egress, and five-role boundaries synchronously via `ctx.tools.guard()`, dispose cleanly, skip non-BizSim workspaces, fail closed with `BIZSIM_EGRESS_FAIL_CLOSED`, resolve read-only output flags uniformly, and refuse arbitrary interpreter scripts and Python `-m` code loading (direct or common carriers); awk keeps its write predicate.

#### Scenario: Peer prepend hooks cannot bypass monotonic guard and Bash ParseGap stays closed

- **WHEN** a peer plugin prepends a `tools/pre-execute` listener returning `{ kind: 'allow' }` in a bound BizSim case, or when shell commands use `<>`, `cd <dir> && cp`, `work/../state.json`, `<RUN>/state.json`, `cp -a work/. .`, `python3 -m json.tool`, `python3 -m pydoc work/evil.py`, `PYTHONPATH=work python3 -m json.tool`, `sed -n '1wstate.json'`, `base64 -D -o state.json`, `base64 -i /tmp/a -o human/ANSWERS.json`, `uniq work/a.txt state.json`, or `less -o state.json decisions/DECISIONS.md`
- **THEN** `ctx.tools.guard()` monotonically blocks unauthorized protected writes, shell escapes, Python module code loading, unapproved web calls, and cross-role violations (including `base64 -D -o panel/verdicts/cfo.json`) with coded `BizSimPolicyError` entries logged to `bizsim:egress`
- **AND** benign `echo`/`printf` writes to unguarded working files, `uniq decisions/DECISIONS.md`, and `base64 decisions/DECISIONS.md` pass and `fiber.dispose()` unloads all host guards cleanly

#### Scenario: Opaque dynamic and metaprogramming Bash constructs fail closed inside a bound case

- **WHEN** a shell command inside a bound BizSim case uses unquoted process substitution (`<(` or `>(`), indirect parameter expansion (`${!`), `exec` redirection, `declare`/`typeset`/`local` `-n`, `alias`, `shopt`, `enable`, shell function definitions, or a dynamic variable/substitution command head (outside comments, single-quoted literals, and heredoc data bodies)
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` fail closed and deny the command
- **AND** benign simple commands, heredoc data bodies, and inert single-quoted literals mentioning `${!}`, `exec`, `alias`, `declare -n`, or function syntax continue to pass (`hasOpaqueShellMetasyntax` also ignores single-quoted `<(`/`>(`; `egress.ts`'s existing `nestedShellBodies` still fails closed on unquoted `<(` after quote stripping)

#### Scenario: Interpreter script files are refused as a class

- **WHEN** a bound case runs a Node/Python/Perl/Ruby/PHP script file, including stdin/preload code, auto-discovered test files (`node --test`, `python3 -m unittest`), or a read-only script, versus the governed `bsim` CLI
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` deny every such script file and discovery invocation before execution; shell scripts and the governed `bsim` CLI keep their existing paths; an awk script with no write predicate stays allowed

#### Scenario: Inline, stdin, piped, preload, and discovery interpreter invocations are refused as a class

- **WHEN** a bound case runs a Node/Python/Perl/Ruby/PHP/Deno inline/heredoc/stdin/pipe/preload/discovery invocation (including dynamic string concatenation, `node -e`/`-p`, `python3 -c`, `perl -e`, `ruby -e`, `php -r`, `deno eval`, or `printf '...' | node`), versus the governed `bsim` CLI (without disallowed flags)
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` deny every such invocation before execution; only governed `bsim` CLI calls and bare interpreter version/help queries stay allowed

#### Scenario: Python -m module loading through direct and common carrier forms is refused

- **WHEN** a bound case runs `python3 -m json.tool`, `python3 -m pydoc work/evil.py`, `python3 -I -S -m json.tool`, a local module shadow, `PYTHONPATH`/`sitecustomize` startup hooks, or the same module form through `env -S`, xargs, or shell `-c`, with or without write flags or protected operands
- **THEN** the guard denies with `BIZSIM_SHELL_INTERPRETER_DENIED` naming Python module code loading and the read/typed-tool replacement; it does not consult or add a module-name allowlist, and no target file is written

#### Scenario: Restricted runs deny arbitrary shell commands and chaining while allowing case CLI

- **WHEN** a restricted run invokes `curl` or `./bin/bsim status .; curl ...` versus `./bin/bsim status .`
- **THEN** arbitrary commands and chained invocations are denied naming the restricted source, while bare case CLI commands and public-run commands are allowed

#### Scenario: bp_only posture denies web fetch and unreadable GOAL.md fails closed

- **WHEN** a `v2+` case declares `evidence: bp_only` (even with an approved plan) or has a corrupt/symlinked/invalid `frame/GOAL.md` posture, versus `evidence: public_research` with an approved plan
- **THEN** `webEgressDecision` denies with `BIZSIM_WEB_BP_ONLY` or `BIZSIM_WEB_POSTURE_UNREADABLE`, while `public_research` with an approved plan passes

#### Scenario: Model-facing denial reasons stay self-contained and never recommend host-denied commands

- **WHEN** `PROTECTED_WRITE_FILES`, `webEgressDecision`, or `typed-tools` returns a model-facing denial reason
- **THEN** the reason omits repository-internal rule IDs and never instructs the agent to execute a command that `caseCliVerdict` denies (such as `bsim research approve`)

### Requirement: Lead sessions receive a bounded DSH-native case anchor across turns and compaction

When `ctx.systemPrompt` is available, `bizsim-host` SHALL register `bizsim:case-anchor` via `systemPrompt.context({ order: 45, required: true, interpolate: false })`. Bound `lead` sessions SHALL receive a `<= 250 B` `[BizSim Case Anchor]` carrying `run_id`, `phase`, `status`, `iter`, `lang`, prioritized `method=<id>`, conditional `blocked=1`/`pending`, optional decision/candidate, and `CURRENT.md`; long `run_id` SHALL trim before dropping `method=<id>`; others SHALL receive `''`.

#### Scenario: Lead anchor tracks bsim advance and compaction while subagents and static sections stay untouched

- **WHEN** a bound `lead` session advances via `bsim advance` or undergoes a `RuntimeContextProjection` compaction replacement, versus an unbound or `validator` session
- **THEN** `lead` receives the updated `<= 250 B` `[BizSim Case Anchor]` automatically carrying `lang=`, static `sections` remain identical, and subagent/unbound sessions receive `''`

#### Scenario: Anchor includes conditional method, blocked, and pending markers within 250 bytes

- **WHEN** a bound `lead` case uses `inventory-working-capital` or `multi-period-cashflow` (including with extreme-length `run_id` slugs), is blocked (or has a pending block request), or awaits a human checkpoint
- **THEN** the anchor trims `run=` before dropping `method=<id>`, preserves `method=inventory-working-capital` / `method=multi-period-cashflow`, emits `blocked=1` and `pending=<type>` when applicable, and stays `<= 250 B`

### Requirement: The host half enforces a non-mutating observe-and-guard retry circuit breaker

`bizsim-host` SHALL observe `tools/result` non-mutatingly across `toolStreak` (3 same-code denials or 4 same-error non-readonly failures) and `gateStreak` (`bizsim_check` `{ ok: false }` / `bash` `bsim check` exits, ignoring edits). Three identical or 5 varying gate failures (warning at 3) SHALL trip `BIZSIM_RETRY_CIRCUIT_BREAKER` (`kind: 'gate'`), sparing only `read`-family, `bizsim_state`, and `ask_user_question`. Pass, `turn/start`, dispose, or `state.json` change resets.

#### Scenario: Breaker trips on policy denials and shell exits without result mutation, and resets on success or state change

- **WHEN** a session hits 3 same-code policy denials or 4 non-readonly failures (`bash` `[exit code: 2]`, `isError: false`), versus 5 `read` calls, followed by a successful `read`/`edit`, `turn/start`, or `state.json` update
- **THEN** the breaker denies further non-readonly calls with `BIZSIM_RETRY_CIRCUIT_BREAKER` without mutating `tools/result`, spares `read` and `bizsim_check`, and resets immediately on success, new turn, or state change

#### Scenario: Dual-track gateStreak resists interleaved edits, trips cleanly, and spares read/state/ask tools

- **WHEN** `bizsim_check` fails 3 times with identical errors (even interleaved with `edit`/`write`/`read`) or 5 times with varying errors on one gate (including `bash` `./bin/bsim check`), versus passing that gate or receiving `turn/start` or a `state.json` update
- **THEN** the 3rd varying failure warns (`warning: true`) without blocking, tripping blocks repeat checks and writes with `BIZSIM_RETRY_CIRCUIT_BREAKER` (`kind: 'gate'`) while sparing `read`, `bizsim_state`, and `ask_user_question`, `bash` check exits do not increment `toolStreak`, and passing/new-turn/state-change resets `gateStreak`

### Requirement: The host half records a portable present receipt

When mounted, the host half SHALL observe `session/event` and, for every `deliverables/presented` file belonging to a readable BizSim case (`state.json` + `RUN_RECORD.md` owned by `dsh-bizsim-pack`), append one schema-1 row to `logs/present.jsonl` (session id, seq, call id, turn, case-relative POSIX path, timestamp, pack identity). Read-only refusals SHALL be logged without blocking other cases or throwing, and the host SHALL NOT write `state.json` or emit custom session event types.

#### Scenario: Present event records writable cases and isolates read-only refusals

- **WHEN** a `deliverables/presented` event names files in a writable BizSim case, a read-only case, and a non-BizSim directory
- **THEN** the writable case gains one relative receipt row, the read-only refusal is logged without throwing, and the non-BizSim directory receives no receipt

### Requirement: Designed paths put no host approval card in front of the user

Under the host default file policy (`workspace-write`, approval=ask), BizSim launch, activation, and runtime steps SHALL confine reads, writes, and commands to the bound workspace and isolated home so no step submits a host approval card. Shipped carriers SHALL NOT recommend approval-reliant permission modes. An unforeseen host situation MAY ask in conversation, bilingual, named, recorded, and metabolized, never as a designed step.

#### Scenario: The static gate keeps approval-reliant guidance out of shipped carriers

- **WHEN** a carrier under `packages/bizsim-pack` (or `_dist/安装手册.md`) names `plugin_manager`, `danger-full-access`, `auto-approval`, or `--permission-mode`
- **THEN** the `host-boundary` gate in `pnpm verify` (zero-approval scan) goes red naming the file and the token, and stays green on token-free carriers

#### Scenario: A real launch plus one turn reports zero approval card asks

- **WHEN** the e2e turn probe drives a real `bizsim` profile launch and one turn, then summarizes the session log
- **THEN** the summary reports `approvalAsks: 0` (host `approval/asked` events only; `permission/preset` and `approval/policy` knob events are not cards), and any ask fails the probe with the count in the error

#### Scenario: Governed product questions stay outside the ban

- **WHEN** a Lead session records a `basis_authorize` or `research_approve` decision, or an H0/H1/H2 or `ask_user_question` flow asks the human
- **THEN** these product-initiated, bilingual, ledger-recorded questions remain permitted, and only unexpected host approval cards are violations

### Requirement: The host half records portable human ask receipts

When mounted, `bizsim-host` SHALL observe `tools/result` for `ask_user_question` and `session/event` for `user/message` (`source.kind === 'user-question-reply'`, `outcome === 'answered'`), ignoring subagent/view sessions, `pending: true`, and all-empty skips. Valid answers SHALL append `0600` schema-1 rows to `logs/asks.jsonl` (or buffer in memory pre-case and flush on bind). Host egress SHALL deny agent mutations to `logs/asks.jsonl` and `logs/asks.invalidated.json`.

#### Scenario: Valid sync and deferred answers record receipts while pending, skipped, and agent writes are blocked

- **WHEN** a Lead session completes a non-pending non-empty `ask_user_question`, receives a deferred `user-question-reply`, answers pre-case before binding, or attempts to write `logs/asks.jsonl`
- **THEN** valid answers land as `0600` rows in `logs/asks.jsonl` (flushing buffered H0 answers on bind), `pending`/empty skips and subagent/view sessions produce no rows, and agent writes fail with `BIZSIM_ASK_RECEIPT_WRITE_DENIED`

### Requirement: Host-only H0 answer file is explicit and fail-closed

The `bizsim-hitl-answerer` host row SHALL accept an optional `headlessAnswerFile` string in its validated `Config`. The value SHALL be an absolute host path, SHALL stay outside the active run, and SHALL be used only for H0 intake/framed headless answers; an invalid path or later-phase request SHALL fail closed. The file format SHALL remain the schema-1 operator answer batch. Setting the option SHALL not make the file model-visible or change the default run-scoped `human/ANSWERS.json` behavior.

#### Scenario: Valid host-only answer file is accepted and an inside-run path is refused

- **WHEN** the host Config receives an absolute `headlessAnswerFile` outside the run with a schema-1 operator batch, versus a path inside the run or a later-phase request
- **THEN** the outside-run H0 request resolves the matching batch and the inside-run or later-phase request fails closed

### Requirement: The host half registers Lead-only deep typed tools delegating to the canonical bsim CLI

When `ctx.tools` is present, `bizsim-host` SHALL register `bizsim_case`, `bizsim_project`, `bizsim_transition` (`execFile`, `shell: false`, including `bizsim_case` `method_set` -> `bsim method set`), plus read-only `bizsim_methods` (`list`|`describe`, backed by `ctx.bizsim` manifests/guides). Non-viewer Leads use workspace actions and `bizsim_methods` pre-case or in-case; workers, subagents, viewers, escaping paths, and human-only approvals fail closed (`BIZSIM_TOOL_ROLE_DENIED`).

#### Scenario: Deep typed tools delegate to bsim CLI with shell disabled across workspace and case scopes

- **WHEN** an unbound non-viewer Lead session on an empty workspace invokes `bizsim_methods` (`list`, `describe`) and `bizsim_case` (`list`, `init`), enters the case via `bizsim_enter_case`, and invokes case-level `bizsim_case` (`session`, `scaffold`, `digest`, `method_set`), `bizsim_project` (`basis_seed_sources`, `basis_write`, `panel_brief`, `panel_tally`, `brief_write`, `brief_sync_final`, `research`), and `bizsim_transition` (`decide`, `advance`, `block`, `publish`)
- **THEN** `bizsim_methods` returns 5-engine manifests, SOP guides, and minimal JSON skeletons read-only from `ctx.bizsim`, each CLI-backed action executes `bsim` with `shell: false`, `method_set` enforces `bsim method set` authorization locks, and `bizsim_check` forwards `methodId` into `deriveGateHints`

#### Scenario: Workers, subagents, viewers, and unbound case calls are hidden and denied with BIZSIM_TOOL_ROLE_DENIED

- **WHEN** a worker preset (`analyst`, `critic`, `panelist`, `validator`), a `subagent` session (including spoofed `agentPreset: 'lead'`), a read-only viewer session, or an unbound Lead invoking a case-level deep action resolves or calls `bizsim_methods`, `bizsim_case`, `bizsim_project`, or `bizsim_transition`
- **THEN** the tool is omitted from that Agent's visible tool list
- **AND** direct invocation is rejected fail-closed with `BIZSIM_TOOL_ROLE_DENIED` (including viewer calls deferred from `role-guard.ts`)

#### Scenario: Human-only approvals, unknown actions, and escaping paths fail closed without writing state.json

- **WHEN** a caller invokes `bizsim_methods` with an unknown action or method, `bizsim_project` with `research` `approve`, `bizsim_transition` with `decide` type `research_approve`, an unknown action/subcommand, or a path argument (`bp`, `inbox`, `source`, `file`) that escapes or symlinks outside the allowed roots
- **THEN** the tool refuses before spawning or writing `state.json`, and refusal text never instructs the model to run `bsim research approve`
