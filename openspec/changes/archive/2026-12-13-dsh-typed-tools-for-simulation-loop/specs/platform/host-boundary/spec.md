## ADDED Requirements

### Requirement: The host half registers Lead-only case-scoped BizSim typed tools

When `ctx.tools` is present, the host plugin SHALL register `bizsim_calc`, `bizsim_state`, and `bizsim_check` backed by `ctx.bizsim`, gated by both `when` activation and monotonic `ctx.tools.guard()` so only an active case session running the `lead` preset sees or invokes them, conforming to DSH JSON Schema rules without touching `state.json`.

#### Scenario: Active case Lead session resolves schemas and executes calculation, state, and gate checks

- **WHEN** the host plugin installs on a `ToolsService` and evaluates an active case session assigned to preset `lead`
- **THEN** `bizsim_calc`, `bizsim_state`, and `bizsim_check` appear in resolved schemas with DSH-compliant input and output schemas
- **AND** `bizsim_calc` executes read-only preview by default, supports optional controlled scenario write-back (`write: true`) without modifying `state.json`, and supports `explain_ref` across both `what-if` and `multi-period-cashflow`
- **AND** `bizsim_state` and `bizsim_check` return lossless JSON state and gate diagnostics cleanly, and unregister on plugin disposal

#### Scenario: Non-Lead presets and unbound sessions are excluded and denied fail-closed

- **WHEN** a worker preset (`analyst`, `critic`, `panelist`, `validator`), an unknown preset, or a session without an active case directory resolves or calls any BizSim typed tool
- **THEN** the `when` predicate omits all three tools from resolved schemas
- **AND** direct execution against the registered tools is rejected by the monotonic `ctx.tools.guard()` with `BIZSIM_TOOL_ROLE_DENIED`
