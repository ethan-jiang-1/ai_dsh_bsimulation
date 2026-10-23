# cockpit Delta

## MODIFIED Requirements

### Requirement: The client registers one Decision view

The client SHALL register one `conversation.view` entry with a locale label and render the full decision case from the same store as the sidebar. Both surfaces SHALL render the same call, crux, and ask; one refresh SHALL update both; neither SHALL fetch its own copy. The view SHALL NOT write a run file, answer HITL, or scan `runs/`. The sidebar SHALL NOT render a view-selection control; the `Decision` tab is the only selection path.

#### Scenario: A view registers

- **WHEN** the client bundle applies with the slots, conversation, and locale services
- **THEN** it registers `conversation.view` with id `bizsim-decision` and a locale-bound label

#### Scenario: One store, two renderers

- **WHEN** the projection changes
- **THEN** the sidebar and the view show the same call, crux, and ask from one store, with one fetch

#### Scenario: Open full case

- **WHEN** the sidebar renders the compact Brief
- **THEN** it shows no view-selection control; the user selects the `Decision` tab

#### Scenario: No answer control

- **WHEN** either surface renders
- **THEN** it offers no HITL answer control and writes no run file
