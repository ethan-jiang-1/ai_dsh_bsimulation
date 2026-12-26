## ADDED Requirements

### Requirement: Deterministic bsim projection and scaffold levers automate copy-bound artifacts

The `bsim` CLI SHALL expose five idempotent, locked (`withGuardedCaseLock`), atomic, section-scoped levers without adding a new binary or gate: `basis --seed-sources`, `calc --project`, `scaffold <assessment|pev|candidate|final>`, `panel <brief|tally>`, and `init` (`_run-settings.json` `pace`) plus `brief --sync-final`. Invalid inputs, disallowed phases, symlinks, or missing prerequisites SHALL fail closed with `BIZSIM_ERROR_CODES.PROJECTION_INVALID` while preserving surrounding prose.

#### Scenario: Basis seeding and scenario projection preserve prose and stay idempotent

- **WHEN** `bsim basis <run> --seed-sources --write --json` seeds `SRC-1` and manifest blind spots and `bsim calc <run> --project --json` projects computed outputs into `scenarios/SCENARIOS.md` twice
- **THEN** `SRC-1` matches `state.bp_sha256`, blind spots land in `## Coverage`, `## Derived Metrics` and `## Scenario Matrix` carry computed values while keeping authored prose and judgment columns verbatim, repeat runs report `changed: false`, and drifted `SRC-1` or corrupt `model.json` fail closed with `BIZSIM_PROJECTION_INVALID`

#### Scenario: Scaffold levers prefill mechanical headers and guard H2 and retry limits

- **WHEN** `bsim scaffold assessment|pev|candidate|final --write --json` runs across assessment, PEV-A/PEV-C, candidate, and post-H2 final artifacts
- **THEN** mechanical digests, iterations, rounds, and `outcome_kind` populate idempotently without overwriting existing prose or `VALIDATE.md`, while pre-H2 `final`, `--iter 4`, or invalid `--lane` fail closed with `BIZSIM_PROJECTION_INVALID`

#### Scenario: Panel generators enforce anti-anchoring and non-averaged tallying

- **WHEN** `bsim panel brief --write --json` and `bsim panel tally --write --json` run against a run with split verdicts including `strong_oppose`
- **THEN** `panel/brief.md` passes anti-anchoring, `panel/PANEL.md` reports a split consensus with H1 options while preserving extra sections verbatim and passing `checkPanel`, repeat runs report `changed: false`, and fewer than 3 verdicts fail closed with `BIZSIM_PROJECTION_INVALID`

#### Scenario: Init resolves omitted run type from settings and brief --sync-final updates mechanical FINAL sections

- **WHEN** `bsim init` omits `--type` against `_run-settings.json` (`pace: "medium"` versus `"auto"` or corrupt JSON) and `bsim brief <run> --sync-final --json` runs on a post-H2 `FINAL.md` twice
- **THEN** `pace: "medium"` creates a `stress_test` run while `"auto"` and corrupt JSON fail closed; `FINAL.md` syncs `- outcome_kind:`, `## Scenario table`, and missing confirmed `DEC-*` rows while preserving authored prose verbatim and reporting no changes on the second run
