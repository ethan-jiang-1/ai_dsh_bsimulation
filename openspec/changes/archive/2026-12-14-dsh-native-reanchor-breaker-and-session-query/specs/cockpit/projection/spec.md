# cockpit/projection Delta

## MODIFIED Requirements

### Requirement: Process projection narrates phases, gate state, and child subagents read-only

`detail=process` SHALL return a bounded read-only process document narrating eight phases, folding gate detail, summarizing closed runs as delivered (clearing superseded check failures), attaching blocked exceptions only to the active phase, deriving step state without throwing on unreadable artifacts, and discovering bare-UUID child subagents via live-preferred `ctx.sessionQuery.traceSession` (bounded fallback to `listChildSubagents`), marking unavailable ones disabled.

#### Scenario: Process detail degrades unreadable artifacts, clears superseded failures, and discovers bare-UUID children

- **WHEN** `detail=process` inspects a closed run with earlier superseded `check:brief FAIL`, an unreadable/directory artifact, a blocked active phase, or bare-UUID child subagents
- **THEN** closed delivered runs do not render blocked, blocked exceptions bind only to the active phase, unreadable artifacts degrade without throwing, and bare-UUID subagent sessions are discovered

#### Scenario: Online process route prefers ctx.sessionQuery.traceSession and degrades cleanly

- **WHEN** `/bizsim/projection?detail=process` serves a run whose session has live/persisted descendants in `ctx.sessionQuery.traceSession`, versus when `sessionQuery` is absent or throws/times out
- **THEN** online `detail=process` surfaces bounded flattened subagents from `traceSession` (keeping `buildProcessDetail` synchronous), and falls back to `listChildSubagents` with a `bizsim:cockpit` warning on failure
