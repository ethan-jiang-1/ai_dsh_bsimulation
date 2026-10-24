# Spec Delta

## REMOVED Requirements

### Requirement: The validated phase requires the candidate plan gate

**Reason**: The mixed requirement is replaced by `The current validated phase requires the candidate plan gate`; the legacy gate set moves to `legacy-runs`.

**Migration**: Current behavior unchanged; read the ADDED current requirement in this change and the legacy requirement in `legacy-runs`.

### Requirement: Research is one approved, frozen batch

**Reason**: The mixed requirement is replaced by `Current research is one approved, frozen batch`; the legacy delegate moves to `legacy-runs`.

**Migration**: Current behavior unchanged; read the ADDED current requirement in this change and the legacy requirement in `legacy-runs`.

## ADDED Requirements

### Requirement: The current validated phase requires the candidate plan gate

For a `decision_review`, the `validated` phase SHALL require `plan` in addition to `structure` and `pev`. A `quick_review`/`stress_test` SHALL report `plan` as not-applicable. PEV-C `VALIDATE.md` SHALL name `PLAN.md` in its source set.

#### Scenario: A candidate without a plan

- **WHEN** a decision_review at `candidates` requests `validated` with a passing PEV-C lane but a plan that fails the `plan` gate
- **THEN** the advance fails naming `plan` and state is unchanged

#### Scenario: A validator source set

- **WHEN** PEV-C `VALIDATE.md` omits `PLAN.md`
- **THEN** the PEV gate fails

#### Scenario: A non-candidate run

- **WHEN** `bsim check --gate plan` runs on a quick_review
- **THEN** it reports not-applicable, not FAIL

### Requirement: Current research is one approved, frozen batch

A v2+ run SHALL execute public research only from `research/plan.json` with `status: approved`, exact URLs, and a `research_approve approve` row at `intake` or `framed`. The host guard SHALL deny `web_fetch` for an unapproved URL, any `web_search`, a restricted/secret run, or a phase at/after `reviewed`; a missing/malformed plan SHALL fail closed.

#### Scenario: An unapproved URL

- **WHEN** the Lead calls `web_fetch` on a URL absent from the approved plan
- **THEN** the host guard denies it

#### Scenario: A post-H1 fetch

- **WHEN** the run is at `reviewed` and `web_fetch` runs
- **THEN** the guard denies the frozen batch

#### Scenario: No plan

- **WHEN** a v2+ run has no `research/plan.json`
- **THEN** `web_fetch` is denied, not silently allowed
