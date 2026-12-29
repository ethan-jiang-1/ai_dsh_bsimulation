## MODIFIED Requirements

### Requirement: Lead simulation inner-loop typed tools complement shell gates without crossing role isolation

The `lead` preset SHALL expose a closed 7-tool BizSim host set (`bizsim_enter_case` pre-entry, plus `bizsim_calc`, `bizsim_state`, `bizsim_check`, `bizsim_case`, `bizsim_project`, and `bizsim_transition` on active cases) within byte ceilings and offline zero-`bash` lifecycle proof, while workers receive zero `bizsim_*` tools (`BIZSIM_TOOL_ROLE_DENIED`). `tool-bash` stays mounted until `T-037` satisfies live eval parity (`R-054`).

#### Scenario: Case-bound Lead executes typed tools inside the DSH agent runtime

- **WHEN** an active case turn runs under preset `lead` with the host plugin mounted
- **THEN** `bizsim_calc`, `bizsim_state`, and `bizsim_check` execute in-process against the active case method (`what-if` or `multi-period-cashflow`) with rendered content blocks and structured JSON outputs

#### Scenario: Lead completes full governed lifecycle via the 7 typed tools with zero bash calls

- **WHEN** an offline deterministic Lead session runs `init` through `publish` using only the 7 registered `bizsim_*` typed tools and file tools (zero `bash` calls)
- **THEN** the case reaches `phase: 'closed'` and `status: 'accepted_working_view'` with `0` `bash` invocations, and `retry-breaker`, `tool-trace-rules`, `trajectory-diagnose`, and `probes/eval/oracle.ts` recognize deep-tool paths, `bizsim_transition(publish)`, and `bizsim_check` calls

#### Scenario: Worker presets remain isolated from Lead simulation typed tools

- **WHEN** any worker preset (`analyst`, `critic`, `panelist`, `validator`) enters a turn or attempts to invoke any BizSim typed tool
- **THEN** none of the seven BizSim host tools are exposed in its resolved tool list and any direct invocation fails closed with `BIZSIM_TOOL_ROLE_DENIED`

#### Scenario: Shipped Lead carriers guide typed tool usage cleanly within byte ceilings

- **WHEN** `presets/lead/preset.patch.yml`, Lead skills, `scaffold/AGENTS.md`, `docs/architecture/roles-and-pev.md`, and worker skills are audited
- **THEN** every `bizsim_*` reference resolves in `BIZSIM_ALL_HOST_TOOL_NAMES` with Lead carriers guiding all 7 registered tools alongside `./bin/bsim`, zero `bizsim_*` names appear in worker skills, `lead/preset.patch.yml` keeps `@deepseek-ai/dsh-tool-bash` mounted pending `T-037`, and resident budgets enforced from one shared constant source stay within `lead <= 6200 B`, `totals <= 16500 B`, and `skillCatalog <= 2200 B`

#### Scenario: Shipped presets, skills, and manuals stay self-contained and consistent with hard guards

- **WHEN** shipped `presets/` (YAML and Markdown) and `scaffold/` Markdown manuals are audited against `PROTECTED_WRITE_FILES` and user-facing wording rules
- **THEN** shipped carriers contain zero repository-internal rule/ledger/trigger IDs, retired script names, or internal function signatures, `OWNERS.md` never grants direct Lead writes to protected files, `lead/preset.patch.yml` matches the `deliver` gate-then-close-then-present-then-publish order, and user-facing `text` template blocks omit internal checkpoint/gate jargon and use ASCII `(Recommended)` consistently
