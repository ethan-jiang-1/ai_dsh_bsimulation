## ADDED Requirements

### Requirement: Process subagents and session-log lookup discover bare-UUID DSH child sessions

`isSessionId`, `findSessionDir`, `hasSessionLog`, `listChildSubagents`, and `buildProcessDetail` SHALL recognize both `session-<id>` and bare RFC-4122 UUID DSH subagent session directories while still ignoring arbitrary non-session directories, symlinks, and path-traversal inputs.

#### Scenario: Bare-UUID subagent session appears in listChildSubagents and process projection

- **WHEN** `sessions/<group>/<uuid>/session.v4.jsonl` contains `origin: 'subagent'` and `parentSession` matching the case's `session_id`, alongside an unrelated non-UUID directory
- **THEN** `listChildSubagents` and `buildProcessDetail().subagents` return that bare-UUID subagent with `available: true` and ignore the non-UUID directory
