# platform/host-boundary Delta Specification

## MODIFIED Requirements

### Requirement: The bundle purifies host-level Office skills, Team UI, and official home brand canvas as overridable bases

`packages/bizsim-pack/cordis.patch.yml` SHALL disable host-plane `skill-office`, `ui-agent-team`, and `ui-brand-official` as overridable bundle bases (preserving role skill isolation, fixed subagent orchestration, and BizSim's branded blank hero) while following DSH `0.3.0`'s default-off `fs-observation-policy` without counter-overriding it.

#### Scenario: Composed profile isolates skill-office, ui-agent-team, and ui-brand-official while staying profile-overridable

- **WHEN** the BizSim bundle composes over DSH `0.3.0` `dsh-base` and `dsh-web-app` with and without a user profile override setting `disabled: false`
- **THEN** `skill-office`, `ui-agent-team`, and `ui-brand-official` resolve `disabled: true` by default, `fs-observation-policy` keeps the host default `disabled: true`, and a user profile patch override wins cleanly

### Requirement: The host half registers Lead-only case-scoped BizSim typed tools

When `ctx.tools` is present, the host plugin SHALL register `bizsim_calc`, `bizsim_state`, and `bizsim_check` backed by `ctx.bizsim`, gated by the host's per-Agent tool registry visibility and monotonic `ctx.tools.guard()` so only an active case session running the `lead` preset sees or invokes them, conforming to DSH JSON Schema rules without touching `state.json`.

#### Scenario: Active case Lead session resolves schemas and executes calculation, state, and gate checks

- **WHEN** the host plugin installs on a `ToolsService` and evaluates an active case session assigned to preset `lead`
- **THEN** `bizsim_calc`, `bizsim_state`, and `bizsim_check` appear in that Agent's resolved tool set with DSH-compliant input and output schemas
- **AND** `bizsim_calc` executes read-only preview by default, supports optional controlled scenario write-back (`write: true`) without modifying `state.json`, and supports `explain_ref` across both `what-if` and `multi-period-cashflow`
- **AND** `bizsim_state` and `bizsim_check` return lossless JSON state and gate diagnostics cleanly, and unregister on plugin disposal

#### Scenario: Non-Lead presets and unbound sessions are excluded and denied fail-closed

- **WHEN** a worker preset (`analyst`, `critic`, `panelist`, `validator`), an unknown preset, or a session without an active case directory resolves or calls any BizSim typed tool
- **THEN** the per-Agent tool set omits all three tools
- **AND** direct execution against the included tools is rejected by the monotonic `ctx.tools.guard()` with `BIZSIM_TOOL_ROLE_DENIED`
## ADDED Requirements

### Requirement: The host half exposes a Lead case-entry tool before binding

The host plugin SHALL expose `bizsim_enter_case` to a Lead session on a project workspace that has at least one case, moving that session's working directory to a case directory inside its workspace and refusing paths that are not contained run bundles or that another session owns. Read-only viewer, non-Lead, and subagent sessions SHALL NOT see or invoke it.

#### Scenario: Lead enters a case created in its workspace

- **WHEN** a Lead session opened on the project workspace calls `bizsim_enter_case` with the path of a case in that workspace
- **THEN** the host moves the session working directory to that case and subsequent binding and trace checks see the case as the session's run

#### Scenario: Foreign, escaping, or non-Lead entry is refused

- **WHEN** the path is outside the workspace run set, is a symlink, belongs to another session, or the caller is a worker, subagent, or read-only viewer
- **THEN** the host refuses or hides the tool without moving the session directory, and the role guard rejects direct invocations with `BIZSIM_TOOL_ROLE_DENIED`
