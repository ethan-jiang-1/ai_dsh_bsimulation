# platform/host-boundary Delta

## ADDED Requirements

### Requirement: Lead sessions receive a bounded DSH-native case anchor across turns and compaction

When `ctx.systemPrompt` is available, `bizsim-host` SHALL register `bizsim:case-anchor` via `systemPrompt.context({ order: 45, required: true, interpolate: false })`. Bound `lead` sessions SHALL receive a read-only `<= 250 B` `[BizSim Case Anchor]` naming `run_id`, `phase`, `status`, `iteration`, optional decision/candidate, and `CURRENT.md`; subagent and unbound sessions SHALL receive `''`, leaving static `sections` unchanged across turns and compaction.

#### Scenario: Lead anchor tracks bsim advance and compaction while subagents and static sections stay untouched

- **WHEN** a bound `lead` session advances via `bsim advance` or undergoes a `RuntimeContextProjection` compaction replacement, versus an unbound or `validator` session
- **THEN** `lead` receives the updated `<= 250 B` `[BizSim Case Anchor]` automatically, static `sections` remain identical, and subagent/unbound sessions receive `''`

### Requirement: The host half enforces a non-mutating observe-and-guard retry circuit breaker

When `ctx.tools` is present, `bizsim-host` SHALL observe `tools/result` without mutating results, `session/event` `turn/start`, and `session/disposed`, guarding via `ctx.tools.guard()`. Three same-code policy denials or four same-error non-readonly failures (including `bash` non-zero exit) SHALL trip `BIZSIM_RETRY_CIRCUIT_BREAKER`. Read-only tools stay exempt, and any success, `turn/start`, or `state.json` change resets immediately.

#### Scenario: Breaker trips on policy denials and shell exits without result mutation, and resets on success or state change

- **WHEN** a session hits 3 same-code policy denials or 4 non-readonly failures (`bash` `[exit code: 2]`, `isError: false`), versus 5 `read` calls, followed by a successful `read`/`edit`, `turn/start`, or `state.json` update
- **THEN** the breaker denies further non-readonly calls with `BIZSIM_RETRY_CIRCUIT_BREAKER` without mutating `tools/result`, spares `read`, and resets immediately on success, new turn, or state change
