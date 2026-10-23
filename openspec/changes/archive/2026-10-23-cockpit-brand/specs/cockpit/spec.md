# cockpit Delta

## ADDED Requirements

### Requirement: The client identifies the pack in the sidebar

The client SHALL register root-scoped `sidebar.brand.mark` and `sidebar.brand.name` occupants so the expanded sidebar and the collapsed rail identify BizSim whenever the pack is active. The mark SHALL render at the owner-provided size with `currentColor`; the name SHALL be the locale-stable product word `BizSim`. The client SHALL NOT change the host document title or edit the shell.

#### Scenario: The brand registers

- **WHEN** the client bundle applies with the slots service
- **THEN** it registers `sidebar.brand.mark` and `sidebar.brand.name` at root scope

#### Scenario: The collapsed rail

- **WHEN** the sidebar renders its 24px rail mark
- **THEN** the BizSim mark uses the owner-provided size and `currentColor`, with no hardcoded hex

#### Scenario: The host title

- **WHEN** the pack is active
- **THEN** `document.title` remains host-owned and the pack changes only the sidebar brand slots
