# Delta for platform/deployment

## MODIFIED Requirements

### Requirement: The pack bundle patch hides host-only tab chrome

The pack's `cordis.patch.yml` SHALL disable every host tab-bar and preset-selector chrome row that is not a BizSim user surface (`ui-plugin-manager`, `ui-schedule`, `entry-customization`, `ui-sidebar-terminal`, `ui-trajectory`, and `ui-agent-preset`), while keeping the conversation, sidebar, and workspace surfaces enabled and no host agent tool or CLI path disabled. A user profile patch SHALL remain able to re-enable any hidden row.

#### Scenario: The composed profile hides the chrome class and keeps business surfaces

- **WHEN** the pack patch composes over the upstream base + web-app bundles
- **THEN** Plugins (`ui-plugin-manager`), Automations (`ui-schedule`), More/More tools (`entry-customization`), New Terminal (`ui-sidebar-terminal`), the host Trajectory ledger (`ui-trajectory`), and the agent-preset dropdown (`ui-agent-preset`) are all disabled, `ui-conversation`/`ui-sidebar`/`ui-sidebar-right`/`ui-workspace`/`agent-preset-registry` stay enabled, and the composition warns on no unmatched row id

#### Scenario: A user patch re-enables the Trajectory tab

- **WHEN** a user profile patch sets `- id: ui-trajectory` with `disabled: false`
- **THEN** the composed profile shows the host Trajectory tab again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables ui-agent-preset

- **WHEN** a user profile patch sets `- id: ui-agent-preset` with `disabled: false`
- **THEN** the composed profile shows the preset selector again while the other hidden rows stay hidden
