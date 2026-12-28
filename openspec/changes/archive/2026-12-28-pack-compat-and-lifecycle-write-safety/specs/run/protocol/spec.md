## MODIFIED Requirements

### Requirement: Case compass, entry skill, and bounded entry are derived from state

`CURRENT.md` SHALL derive deterministically from `state.json` using explicit schema resolution (`v0` when unversioned). `bsim status` SHALL lock and rewrite `CURRENT.md` only on supported, non-terminal (`phase != closed`, `status != superseded`), pack-matched or pack-accepted cases, and SHALL check manual drift only on active current-schema runs. Entry skill resolution maps every reachable state to a shipped skill.

#### Scenario: Compass derivation, entry skill resolution, and bounded router stay aligned

- **WHEN** `CURRENT.md` is derived and the entry skill is resolved across reachable states and routes
- **THEN** derivation is byte-identical, names the declared posture, resolves every reachable state to a shipped skill, and keeps `AGENTS.md` inside its entry budget

#### Scenario: Unversioned and record-fallback runs resolve explicit schema versions without defaulting to current

- **WHEN** an unversioned run or a state missing `run_schema_version` whose `RUN_RECORD.md` declares `v11` derives next gates or builds a projection
- **THEN** the unversioned run receives `v0` gates and the record-fallback run resolves to `v11`

#### Scenario: bsim status performs zero writes on terminal, drifted, unpinned, or out-of-range cases

- **WHEN** `bsim status` runs on a `closed`, `superseded`, mismatched, unpinned, or unsupported-schema case versus a healthy matched active case
- **THEN** the former leaves `CURRENT.md` untouched without taking `.bsim.lock`, emits no manual drift warning on `<14` cases, and the healthy active case refreshes `CURRENT.md`
