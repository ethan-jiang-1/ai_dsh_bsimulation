## MODIFIED Requirements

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

### Requirement: Lead sessions receive a bounded DSH-native case anchor across turns and compaction

When `ctx.systemPrompt` is available, `bizsim-host` SHALL register `bizsim:case-anchor` via `systemPrompt.context({ order: 45, required: true, interpolate: false })`. Bound `lead` sessions SHALL receive a `<= 250 B` `[BizSim Case Anchor]` carrying `run_id`, `phase`, `status`, `iter`, `lang`, prioritized `method=<id>`, conditional `blocked=1`/`pending`, optional decision/candidate, and `CURRENT.md`; long `run_id` SHALL trim before dropping `method=<id>`; others SHALL receive `''`.

#### Scenario: Lead anchor tracks bsim advance and compaction while subagents and static sections stay untouched

- **WHEN** a bound `lead` session advances via `bsim advance` or undergoes a `RuntimeContextProjection` compaction replacement, versus an unbound or `validator` session
- **THEN** `lead` receives the updated `<= 250 B` `[BizSim Case Anchor]` automatically carrying `lang=`, static `sections` remain identical, and subagent/unbound sessions receive `''`

#### Scenario: Anchor includes conditional method, blocked, and pending markers within 250 bytes

- **WHEN** a bound `lead` case uses `inventory-working-capital` or `multi-period-cashflow` (including with extreme-length `run_id` slugs), is blocked (or has a pending block request), or awaits a human checkpoint
- **THEN** the anchor trims `run=` before dropping `method=<id>`, preserves `method=inventory-working-capital` / `method=multi-period-cashflow`, emits `blocked=1` and `pending=<type>` when applicable, and stays `<= 250 B`
