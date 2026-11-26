# Delta for cockpit

## ADDED Requirements

### Requirement: Session row ambient slots reactively subscribe to the passive projection cache

When `SessionRowMark` or `SessionRowHover` mounts before `passiveBySession` contains an entry for its `sessionId`, populating or updating the passive projection cache for that session SHALL re-render those already-mounted row slots to show the run mark and summary without requiring a full sidebar remount or issuing additional per-row network fetches, while remaining silent (`null`) on non-BizSim sessions.

#### Scenario: Populating passive projection cache after mount updates mounted sidebar row slots

- **WHEN** `SessionRowMark` and `SessionRowHover` mount for an initially uncached session and `passiveBySession` is later populated for that session
- **THEN** both mounted components re-render reactively with the BizSim mark and summary tag without remounting
- **AND** sessions marked `noCase: true` continue rendering `null` with zero extra fetches
