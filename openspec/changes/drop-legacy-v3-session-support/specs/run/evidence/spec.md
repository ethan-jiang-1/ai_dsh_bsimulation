## MODIFIED Requirements

### Requirement: Session-log adapter reads supported generations safely and skips corrupt JSONL rows

Session-log access SHALL use one adapter supporting DSH generation `v4`, selecting the numerically highest canonical generation per directory and failing closed naming `v4` whenever that highest generation is unsupported (e.g. `v3`-only, `v5`). Streaming readers (`forEachSessionEvent`, `firstSessionEvent`) SHALL skip non-object JSONL rows (`null`, scalars, arrays) toward `skippedLines` without crashing.

#### Scenario: Unknown generation fails explicitly while non-object JSONL rows skip safely

- **WHEN** a session directory contains only `session.v3.jsonl`, `session.v5.jsonl`, or `{v4, v5}`, or a DSH-migrated `{v3, v4}` directory exists, or a valid `v4` log mixes `null`/`123`/`[]` JSONL lines among event objects
- **THEN** unsupported highest generations fail naming `v4`, `{v3, v4}` resolves `v4` cleanly, and non-object lines are counted as skipped without throwing `TypeError`

## REMOVED Requirements

### Requirement: Child-session discovery is bounded by the parent session

**Reason**: Retires the pre-catalog legacy DSH v3 single-bucket fallback scenario; replaced by the unconditional v4 catalog-only requirement below.

## ADDED Requirements

### Requirement: Child-session discovery is strictly bound to the parent v4 catalog

Session-log child discovery SHALL take its candidate set strictly from the parent v4 log's `subagent/catalog` events and SHALL NOT enumerate the parent's workspace bucket or the sessions home. Zero `subagent/catalog` events, a corrupt parent log, a retired generation, or an absent/logless parent SHALL yield no discovered children without scanning sibling directories.

#### Scenario: Catalogue-bound discovery ignores the rest of the home

- **WHEN** a home holds one parent whose catalog names one child, plus a matching uncatalogued sibling and a matching child in another bucket
- **THEN** only the catalogued child is listed, and an unrelated bucket that cannot be read does not fail the discovery

#### Scenario: A childless, corrupt, or retired-generation parent opens zero sibling logs

- **WHEN** a DSH v4 parent carries no `subagent/catalog` events, has a corrupt log, or only carries a retired `session.v3.jsonl` inside a workspace bucket containing many sibling sessions
- **THEN** child discovery returns no candidates and opens zero sibling logs across trace, subagent listing, and trajectory diagnosis

#### Scenario: A catalogued child in another bucket is found by id

- **WHEN** the parent catalogues a child whose session directory sits in a bucket other than the parent's
- **THEN** discovery lists that child, with its preset and depth, because the catalog id is resolved rather than the parent's bucket enumerated

#### Scenario: A parent outside this home discovers nothing

- **WHEN** the case's session id is not present in the current home while matching child logs are
- **THEN** discovery returns no children even though those matching logs exist
