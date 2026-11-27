## ADDED Requirements

### Requirement: Right-sidebar auto-open waits for surface adoption before consuming its one-shot token

`triggerAutoOpenWhenMounted` and `useOneShotAutoOpen` SHALL mark a session as auto-opened only after `sidebarRight.openTab` returns without throwing, and SHALL retry on bounded timers while `sidebarRight.mounted` stays on that session when `openTab` throws before `adopt(sessionId)` completes.

#### Scenario: Delayed surface adoption retries and opens BizSim once

- **WHEN** `openCase` transitions `sidebarRight.mounted` to the opened session before `sidebarRight` adopts its React surface so initial `openTab` calls throw
- **THEN** the one-shot auto-open token remains unconsumed across failed attempts, bounded retries invoke `sidebarRight.openTab(KIND, { params: { section: 'brief' } })` once adoption succeeds, and subsequent renders do not re-open it
