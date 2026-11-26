# Delta for cockpit

## ADDED Requirements

### Requirement: Opening a case from Cases reuses a live non-blank linked session and activates BizSim once

When opening a case from `Cases` (`openCase`), if the case has an unarchived, non-blank linked session (`blank === false`), the client SHALL open that live session directly via `uiWorkspace.openSession` without creating a blank viewer session, SHALL activate the right-sidebar `BizSim` brief tab via `sidebarRight.openTab` at most once per session through a shared auto-open tracker, and `CaseProgressDock` SHALL participate in the same one-shot auto-open lifecycle as `SessionHeaderChip`.

#### Scenario: Opening an owned case activates the live linked session and shares one-shot auto-open state

- **WHEN** `openCase` opens a case whose `sessionId` resolves to an unarchived non-blank session in `sessions.list`
- **THEN** `uiWorkspace.openSession` opens that linked session without calling `sessions.create`, and `sidebarRight.openTab` opens the `BizSim` brief section once
- **AND** when `CaseProgressDock` mounts for an un-opened bound BizSim session whose right sidebar has not auto-opened yet, it invokes `sidebarRight.openTab` once and marks the shared tracker so `SessionHeaderChip` does not re-open it
