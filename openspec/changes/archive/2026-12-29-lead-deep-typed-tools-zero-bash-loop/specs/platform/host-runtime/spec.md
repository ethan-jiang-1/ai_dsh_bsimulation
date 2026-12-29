## ADDED Requirements

### Requirement: The host half registers Lead-only deep typed tools delegating to the canonical bsim CLI

When `ctx.tools` is present, `bizsim-host` SHALL register `bizsim_case`, `bizsim_project`, and `bizsim_transition` as zero-dependency Lead-only tools delegating via `execFile(..., { shell: false })` to the canonical `bsim` CLI (`R-019`, `R-003`). Workspace `bizsim_case` actions expose to non-viewer Leads even with zero cases; case-level actions require an active bound Lead case; human-only approvals and escaping paths fail closed.

#### Scenario: Deep typed tools delegate to bsim CLI with shell disabled across workspace and case scopes

- **WHEN** an unbound non-viewer Lead session on an empty workspace invokes `bizsim_case` (`list`, `init`), enters the case via `bizsim_enter_case`, and invokes case-level `bizsim_case` (`session`, `scaffold`, `digest`), `bizsim_project` (`basis_seed_sources`, `basis_write`, `panel_brief`, `panel_tally`, `brief_write`, `brief_sync_final`, `research`), and `bizsim_transition` (`decide`, `advance`, `block`, `publish`)
- **THEN** each invocation executes `bsim` with `shell: false`, derives workspace/run paths authoritatively inside the host (ignoring caller-supplied workspace/run overrides), keeps `bsim` as the sole `state.json` writer, and returns structured JSON output

#### Scenario: Workers, subagents, viewers, and unbound case calls are hidden and denied with BIZSIM_TOOL_ROLE_DENIED

- **WHEN** a worker preset (`analyst`, `critic`, `panelist`, `validator`), a `subagent` session (including spoofed `agentPreset: 'lead'`), a read-only viewer session, or an unbound Lead invoking a case-level deep action resolves or calls `bizsim_case`, `bizsim_project`, or `bizsim_transition`
- **THEN** the tool is omitted from that Agent's visible tool list
- **AND** direct invocation is rejected fail-closed with `BIZSIM_TOOL_ROLE_DENIED` (including viewer calls deferred from `role-guard.ts`)

#### Scenario: Human-only approvals, unknown actions, and escaping paths fail closed without writing state.json

- **WHEN** a caller invokes `bizsim_project` with `research` `approve`, `bizsim_transition` with `decide` type `research_approve`, an unknown action/subcommand, or a path argument (`bp`, `inbox`, `source`, `file`) that escapes or symlinks outside the allowed roots
- **THEN** the tool refuses before spawning or writing `state.json`, and refusal text never instructs the model to run `bsim research approve`
