## ADDED Requirements

### Requirement: Research is one approved, frozen batch

A v2+ run SHALL execute public research only from `research/plan.json` with `status: approved`, exact URLs, and a `research_approve approve` row at `intake` or `framed`. The host guard SHALL deny `web_fetch` for an unapproved URL, any `web_search`, a restricted/secret run, or a phase at/after `reviewed`; a missing/malformed plan SHALL fail closed. A legacy run SHALL delegate.

#### Scenario: An unapproved URL

- **WHEN** the Lead calls `web_fetch` on a URL absent from the approved plan
- **THEN** the host guard denies it

#### Scenario: A post-H1 fetch

- **WHEN** the run is at `reviewed` and `web_fetch` runs
- **THEN** the guard denies the frozen batch

#### Scenario: No plan

- **WHEN** a v2+ run has no `research/plan.json`
- **THEN** `web_fetch` is denied, not silently allowed

### Requirement: Research results are recorded with provenance

`bsim research record` SHALL add a result with URL, `retrieved_at`, 64-hex SHA-256, license/freshness/quality, and a `SRC-*` source with `kind:url`, `readiness:reference_only`. A missing field or an unapproved URL SHALL fail. `bsim research accept` SHALL set `evidence_ready` only with a `DEC-*` reviewer.

#### Scenario: A result without a hash

- **WHEN** `bsim research record` omits `--sha256`
- **THEN** it fails and writes no result

#### Scenario: Accept without a reviewer

- **WHEN** `bsim research accept` omits the reviewer
- **THEN** it fails and the source stays reference-only
