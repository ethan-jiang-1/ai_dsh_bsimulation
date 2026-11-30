## ADDED Requirements

### Requirement: The pack bundle patch hides host-only tab chrome

The pack's `cordis.patch.yml` SHALL disable every host tab-bar chrome row that is not a business surface, while keeping the conversation, sidebar, and workspace surfaces enabled and no host agent tool or CLI path disabled. A user profile patch SHALL remain able to re-enable any hidden row.

#### Scenario: The composed profile hides the chrome class and keeps business surfaces

- **WHEN** the pack patch composes over the upstream base + web-app bundles
- **THEN** Plugins (`ui-plugin-manager`), Automations (`ui-schedule`), More/More tools (`entry-customization`), New Terminal (`ui-sidebar-terminal`), and the host Trajectory ledger (`ui-trajectory`) are all disabled, `ui-conversation`/`ui-sidebar`/`ui-sidebar-right`/`ui-workspace` stay enabled, and the composition warns on no unmatched row id

#### Scenario: A user patch re-enables the Trajectory tab

- **WHEN** a user profile patch sets `- id: ui-trajectory` with `disabled: false`
- **THEN** the composed profile shows the host Trajectory tab again while the other hidden rows stay hidden
