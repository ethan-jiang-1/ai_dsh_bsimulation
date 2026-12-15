# Delta Specification: run/lifecycle

## MODIFIED Requirements

### Requirement: A case records its agent pack and migrates or accepts compat explicitly

`bsim init` SHALL record `agent_pack` in `state.json`. When an installed pack differs from the recorded same-schema version, case-local `bin/bsim.mjs` SHALL allowlist only `accept-pack`, `migrate-case`, and `status` to fall back to the installed pack, keeping all other commands refused until `bsim accept-pack` records acceptance; `bsim migrate-case` copies forward without modifying the source case in place.

#### Scenario: Explicit pack acceptance and copy-forward migration preserve source cases

- **WHEN** a case encounters a drifted same-schema pack or runs `bsim migrate-case <src> <dst>`
- **THEN** drift stays blocked until `bsim accept-pack`, and `migrate-case` creates a migrated copy leaving `<src>` byte-identical

#### Scenario: Allowlisted recovery and diagnostic commands resolve drifted same-schema cases

- **WHEN** a same-schema case records a prior pack version absent from `$DSH_HOME/profiles/*` and runs `./bin/bsim status`, `./bin/bsim accept-pack`, or `./bin/bsim migrate-case` versus `./bin/bsim decide` or `./bin/bsim advance`
- **THEN** `status`, `accept-pack`, and `migrate-case` resolve through the installed pack while unaccepted write commands remain exit-127 refused
