## ADDED Requirements

### Requirement: Lead simulation inner-loop typed tools complement shell gates without crossing role isolation

In an active case run, the `lead` preset SHALL have typed tool access to `bizsim_calc`, `bizsim_state`, and `bizsim_check` for formula previews, controlled scenario recalculation, state inspection, and named gate verification, while worker presets remain strictly isolated and receive `BIZSIM_TOOL_ROLE_DENIED` on any direct call attempt.

#### Scenario: Case-bound Lead executes typed tools inside the DSH agent runtime

- **WHEN** an active case turn runs under preset `lead` with the host plugin mounted
- **THEN** `bizsim_calc`, `bizsim_state`, and `bizsim_check` execute in-process against the active case method (`what-if` or `multi-period-cashflow`) with rendered content blocks and structured JSON outputs

#### Scenario: Worker presets remain isolated from Lead simulation typed tools

- **WHEN** any worker preset (`analyst`, `critic`, `panelist`, `validator`) enters a turn or attempts to invoke a BizSim typed tool
- **THEN** none of the three BizSim typed tools are exposed in its resolved tool list and any direct invocation fails closed with `BIZSIM_TOOL_ROLE_DENIED`
