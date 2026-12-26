## MODIFIED Requirements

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

### Requirement: Lead sessions receive a bounded DSH-native case anchor across turns and compaction

When `ctx.systemPrompt` is available, `bizsim-host` SHALL register `bizsim:case-anchor` via `systemPrompt.context({ order: 45, required: true, interpolate: false })`. Bound `lead` sessions SHALL receive a `<= 250 B` `[BizSim Case Anchor]` carrying `run_id`, `phase`, `status`, `iter`, `lang`, conditional `method`/`blocked=1`/`pending`, optional decision/candidate, and `CURRENT.md`; others SHALL receive `''`.

#### Scenario: Lead anchor tracks bsim advance and compaction while subagents and static sections stay untouched

- **WHEN** a bound `lead` session advances via `bsim advance` or undergoes a `RuntimeContextProjection` compaction replacement, versus an unbound or `validator` session
- **THEN** `lead` receives the updated `<= 250 B` `[BizSim Case Anchor]` automatically carrying `lang=`, static `sections` remain identical, and subagent/unbound sessions receive `''`

#### Scenario: Anchor includes conditional method, blocked, and pending markers within 250 bytes

- **WHEN** a bound `lead` case uses `multi-period-cashflow`, is blocked (or has a pending block request), or awaits a human checkpoint, versus extreme-length identifiers
- **THEN** the anchor emits `method=multi-period-cashflow`, `blocked=1`, and `pending=<type>` when space allows and progressively trims optional fields then UTF-8 truncates to stay `<= 250 B`

### Requirement: The host half enforces a non-mutating observe-and-guard retry circuit breaker

`bizsim-host` SHALL observe `tools/result` non-mutatingly across `toolStreak` (3 same-code denials or 4 same-error non-readonly failures) and `gateStreak` (`bizsim_check` `{ ok: false }` / `bash` `bsim check` exits, ignoring edits). Three identical or 5 varying gate failures (warning at 3) SHALL trip `BIZSIM_RETRY_CIRCUIT_BREAKER` (`kind: 'gate'`), sparing only `read`-family, `bizsim_state`, and `ask_user_question`. Pass, `turn/start`, dispose, or `state.json` change resets.

#### Scenario: Breaker trips on policy denials and shell exits without result mutation, and resets on success or state change

- **WHEN** a session hits 3 same-code policy denials or 4 non-readonly failures (`bash` `[exit code: 2]`, `isError: false`), versus 5 `read` calls, followed by a successful `read`/`edit`, `turn/start`, or `state.json` update
- **THEN** the breaker denies further non-readonly calls with `BIZSIM_RETRY_CIRCUIT_BREAKER` without mutating `tools/result`, spares `read` and `bizsim_check`, and resets immediately on success, new turn, or state change

#### Scenario: Dual-track gateStreak resists interleaved edits, trips cleanly, and spares read/state/ask tools

- **WHEN** `bizsim_check` fails 3 times with identical errors (even interleaved with `edit`/`write`/`read`) or 5 times with varying errors on one gate (including `bash` `./bin/bsim check`), versus passing that gate or receiving `turn/start` or a `state.json` update
- **THEN** the 3rd varying failure warns (`warning: true`) without blocking, tripping blocks repeat checks and writes with `BIZSIM_RETRY_CIRCUIT_BREAKER` (`kind: 'gate'`) while sparing `read`, `bizsim_state`, and `ask_user_question`, `bash` check exits do not increment `toolStreak`, and passing/new-turn/state-change resets `gateStreak`
