## MODIFIED Requirements

### Requirement: Lead simulation inner-loop typed tools complement shell gates without crossing role isolation

In an active case run, the `lead` preset SHALL have typed tool access to `bizsim_calc`, `bizsim_state`, and `bizsim_check`, with shipped Lead carriers guiding inner-loop use alongside CLI mutations within resident byte ceilings, while workers receive zero `bizsim_*` tools or mentions (`BIZSIM_TOOL_ROLE_DENIED`).

#### Scenario: Case-bound Lead executes typed tools inside the DSH agent runtime

- **WHEN** an active case turn runs under preset `lead` with the host plugin mounted
- **THEN** `bizsim_calc`, `bizsim_state`, and `bizsim_check` execute in-process against the active case method (`what-if` or `multi-period-cashflow`) with rendered content blocks and structured JSON outputs

#### Scenario: Worker presets remain isolated from Lead simulation typed tools

- **WHEN** any worker preset (`analyst`, `critic`, `panelist`, `validator`) enters a turn or attempts to invoke a BizSim typed tool
- **THEN** none of the three BizSim typed tools are exposed in its resolved tool list and any direct invocation fails closed with `BIZSIM_TOOL_ROLE_DENIED`

#### Scenario: Shipped Lead carriers guide typed tool usage cleanly within byte ceilings

- **WHEN** `presets/lead/preset.patch.yml`, Lead inner-loop skills, `scaffold/AGENTS.md`, and worker skills are audited
- **THEN** every `bizsim_*` reference resolves in `BIZSIM_TYPED_TOOL_NAMES` or `BIZSIM_CASE_ENTRY_TOOL_NAME` (`bizsim_enter_case`) with Lead carriers guiding `bizsim_state`/`bizsim_calc`/`bizsim_check`/`bizsim_enter_case` alongside `./bin/bsim` CLI mutations, zero `bizsim_*` names appear in worker skills, and resident budgets enforced from one shared constant source stay within `lead <= 6200 B`, `totals <= 16500 B`, and `skillCatalog <= 2200 B`

#### Scenario: Shipped presets, skills, and manuals stay self-contained and consistent with hard guards

- **WHEN** shipped `presets/` (YAML and Markdown) and `scaffold/` Markdown manuals are audited against `PROTECTED_WRITE_FILES` and user-facing wording rules
- **THEN** shipped carriers contain zero repository-internal rule/ledger/trigger IDs, retired script names, or internal function signatures, `OWNERS.md` never grants direct Lead writes to protected files, `lead/preset.patch.yml` matches the `deliver` gate-then-close-then-present-then-publish order, and user-facing `text` template blocks omit internal checkpoint/gate jargon and use ASCII `(Recommended)` consistently
