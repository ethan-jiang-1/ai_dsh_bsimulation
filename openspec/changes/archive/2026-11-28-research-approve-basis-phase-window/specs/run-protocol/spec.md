## MODIFIED Requirements

### Requirement: Current research is one approved, frozen batch

A v2+ run SHALL execute public research only from `research/plan.json` with `status: approved`, exact URLs, and a `research_approve approve` row at `intake`, `framed`, or `basis`. The host guard SHALL deny `web_fetch` for an unapproved URL, any `web_search`, a restricted/secret run, or a phase at/after `reviewed`; a missing/malformed plan SHALL fail closed.

#### Scenario: An unapproved URL

- **WHEN** the Lead calls `web_fetch` on a URL absent from the approved plan
- **THEN** the host guard denies it

#### Scenario: A post-H1 fetch

- **WHEN** the run is at `reviewed` and `web_fetch` runs
- **THEN** the guard denies the frozen batch

#### Scenario: No plan

- **WHEN** a v2+ run has no `research/plan.json`
- **THEN** `web_fetch` is denied, not silently allowed

#### Scenario: Approval during Basis before basis_authorize

- **WHEN** a run advances to `basis` to assign `B-*` ids, submits `research/plan.json` referencing those ids, and calls `bsim research approve` before `basis_authorize`
- **THEN** approval succeeds and `research record` executes cleanly, while `research approve` after advancing to `simulated` is still rejected
