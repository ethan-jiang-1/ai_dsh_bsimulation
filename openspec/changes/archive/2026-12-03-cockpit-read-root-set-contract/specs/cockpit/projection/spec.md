## MODIFIED Requirements

### Requirement: Single host projection store stays read-only and race-safe

The host SHALL serve `/bizsim/projection` and `/bizsim/*` read routes under a localhost single-user, non-multi-tenant threat model without mutating case files. Read routes SHALL accept any local absolute `isRunDir` bundle (including runs outside the DSH workspace registry) with `G17`/`G18` containment while refusing relative or non-bundle paths as `not-a-run`. Unbound sessions SHALL read empty, stop polling on unsubscribe, and invalidate on file events.

#### Scenario: Empty session, unrelated single run, unsubscribe, and file-change invalidation

- **WHEN** a session has no bound case (even in a single-run workspace), subscribers unsubscribe, or workspace files change
- **THEN** unbound sessions project empty (not an error or unrelated run), late responses do not rearm polling after unsubscribe, and workspace file events invalidate cached projections cleanly

#### Scenario: Read routes accept local run bundles outside the registry and reject non-run paths

- **WHEN** `/bizsim/projection` or `/bizsim/final` receives an unregistered local `isRunDir` bundle versus a relative path or a plain local directory missing `RUN_RECORD.md` or `state.json`
- **THEN** the unregistered valid run bundle reads read-only (`200`), while relative paths and non-bundle directories are refused with `404` (`not-a-run`)
