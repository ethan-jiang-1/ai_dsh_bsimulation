# Spec Delta

## MODIFIED Requirements

### Requirement: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions

Ambient conversation perception slots (session row marks, header chips, progress/handoff docks, deliverable turn cards) SHALL render read-only BizSim status, subscribe reactively to the passive projection cache after mount, render deliverable turn cards only for the latest turn, show a read-only handoff banner with a new-simulation action instead of active progress steps on blank historical case viewers, and return empty (`null`) on non-BizSim sessions.

#### Scenario: Ambient slots update reactively, hide earlier turn cards, and stay silent off-BizSim

- **WHEN** passive projection populates after mount, a later turn mounts in a session, or a non-BizSim session is open
- **THEN** session row marks re-render reactively, earlier deliverable turn cards hide cleanly, and non-BizSim sessions render nothing

#### Scenario: Blank historical case viewer shows read-only handoff banner instead of active progress steps

- **WHEN** a blank session is bound to an existing case (such as opening a case from `Cases` in read-only viewer mode)
- **THEN** the dock renders a compact read-only handoff banner with actions to open the brief or start a new Lead simulation, rather than active-run step pills

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL keep DSH's native composer, show a bilingual manager subtitle on `conversation.hero.brand.mark`, render a dismissible Executive Concierge intake strip on `conversation.input.dock` plus a folder-import entry on `conversation.input.left` (`pickDirectory` -> `POST /bizsim/intake/import` inserting workspace-relative `manifestRel`) with reactive cues and draft-only/native-Cases shortcuts, and keep case document links scoped and read-only.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens versus a non-Lead, non-blank, or case-bound session
- **THEN** the intake dock renders only on blank Lead sessions without a bound case, communicates single-BP formats (`Word/PDF/PPT/MD/TXT`) vs multi-file folder import without engineering jargon, adapts cues to draft/Excel/inbox/default-workspace states without auto-sending, and clicking draft actions only populates the draft without submitting

#### Scenario: Folder import action copies external folder into workspace inbox and inserts relative path

- **WHEN** a user activates the folder-import action on a blank Lead session and picks an external directory
- **THEN** the client invokes DSH `uiWorkspace.pickDirectory()`, posts to `/bizsim/intake/import`, displays the converted/scanned/skipped summary, and inserts only the workspace-relative manifest path into the native composer draft without auto-sending
