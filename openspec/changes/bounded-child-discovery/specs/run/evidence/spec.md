# Spec Delta

## ADDED Requirements

### Requirement: Child-session discovery is bounded by the parent session

Session-log child discovery SHALL take its candidate set from the parent session's own record — the child ids named by its `subagent/catalog` events, or the parent's session bucket when the log carries no catalog — and SHALL NOT enumerate the sessions home. A parent session absent from the home SHALL yield no discovered children; the frozen trace summary and any subagents recorded in state remain available to the projection.

#### Scenario: Catalogue-bound discovery ignores the rest of the home

- **WHEN** a home holds one parent whose catalog names one child, plus a matching uncatalogued sibling and a matching child in another bucket
- **THEN** only the catalogued child is listed, and an unrelated bucket that cannot be read does not fail the discovery

#### Scenario: A catalogued child in another bucket is found by id

- **WHEN** the parent catalogues a child whose session directory sits in a bucket other than the parent's
- **THEN** discovery lists that child, with its preset and depth, because the catalog id is resolved rather than the parent's bucket enumerated

#### Scenario: A parent outside this home discovers nothing

- **WHEN** the case's session id is not present in the current home while matching child logs are
- **THEN** discovery returns no children even though those matching logs exist
