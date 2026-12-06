## MODIFIED Requirements

### Requirement: The pack bundle patch hides host-only tab chrome

The pack's `cordis.patch.yml` SHALL declaratively disable the 25 non-BizSim host UI and developer chrome rows while keeping core business surfaces, runtime engines (`permission`, `goal`, `goal-round-driver`, `shortcuts`), and delivery tools (`ui-deliverables`, `ui-open-in-app`, `ui-sidebar-documentpreview`) enabled and overridable by user profile patches.

#### Scenario: The composed profile hides the chrome class and keeps business surfaces

- **WHEN** the pack patch composes over the upstream base + web-app bundles
- **THEN** `ui-plugin-manager`, `ui-schedule`, `entry-customization`, `ui-sidebar-terminal`, `ui-trajectory`, `ui-agent-preset`, `ui-permission`, `ui-goal`, `ui-plan`, `ui-jobs`, `ui-cordis`, `ui-workflow-run`, `ui-skill`, `session-log-download`, `command-feedback`, `ui-message-feedback`, `ui-settings-plugins`, `ui-settings-plugin-inventory`, `ui-settings-shell`, `ui-settings-agent-loop`, `ui-settings-subagent`, `ui-settings-web-search`, `ui-shortcuts`, `ui-settings-session-log`, and `ui-sidebar-files` are disabled, `ui-conversation`/`ui-sidebar`/`ui-sidebar-right`/`ui-workspace`/`permission`/`goal`/`goal-round-driver`/`shortcuts`/`ui-deliverables`/`ui-open-in-app`/`ui-sidebar-documentpreview`/`ui-user-questions`/`ui-subagent`/`agent-preset-registry` stay enabled, and the composition warns on no unmatched row id

#### Scenario: A user patch re-enables the Trajectory tab

- **WHEN** a user profile patch sets `- id: ui-trajectory` with `disabled: false`
- **THEN** the composed profile shows the host Trajectory tab again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables ui-agent-preset

- **WHEN** a user profile patch sets `- id: ui-agent-preset` with `disabled: false`
- **THEN** the composed profile shows the preset selector again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables ui-permission

- **WHEN** a user profile patch sets `- id: ui-permission` with `disabled: false`
- **THEN** the composed profile shows the permission selector again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables a newly purified UI chrome row

- **WHEN** a user profile patch sets `- id: ui-sidebar-files` or `- id: ui-goal` with `disabled: false`
- **THEN** the composed profile shows that row again while the other hidden rows stay hidden
