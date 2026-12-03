# Spec Delta

## MODIFIED Requirements

### Requirement: Child-session discovery is bounded by the parent session

Session-log child discovery SHALL take its candidate set from the parent session's own record and SHALL NOT enumerate the sessions home. On DSH format v4 parent logs, `subagent/catalog` events SHALL be authoritative (zero catalog events yields no candidates without scanning the parent's workspace bucket). Only pre-catalog legacy DSH v3 logs carrying no catalog events MAY fall back to the parent's workspace bucket. An absent or logless parent SHALL yield no discovered children.

#### Scenario: Catalogue-bound discovery ignores the rest of the home

- **WHEN** a home holds one parent whose catalog names one child, plus a matching uncatalogued sibling and a matching child in another bucket
- **THEN** only the catalogued child is listed, and an unrelated bucket that cannot be read does not fail the discovery

#### Scenario: A childless DSH v4 parent opens zero sibling logs in its workspace bucket

- **WHEN** a DSH v4 parent session carries no `subagent/catalog` events inside a workspace bucket containing many sibling sessions
- **THEN** child discovery returns no candidates and opens zero sibling logs in the bucket across trace, subagent listing, and trajectory diagnosis

#### Scenario: A pre-catalog legacy DSH v3 parent retains single-bucket fallback

- **WHEN** a legacy DSH v3 parent session carries no `subagent/catalog` events alongside a v3 child session in the same workspace bucket
- **THEN** child discovery falls back to the parent's single workspace bucket and finds that v3 child without scanning unrelated buckets

#### Scenario: A catalogued child in another bucket is found by id

- **WHEN** the parent catalogues a child whose session directory sits in a bucket other than the parent's
- **THEN** discovery lists that child, with its preset and depth, because the catalog id is resolved rather than the parent's bucket enumerated

#### Scenario: A parent outside this home discovers nothing

- **WHEN** the case's session id is not present in the current home while matching child logs are
- **THEN** discovery returns no children even though those matching logs exist
