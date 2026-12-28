## MODIFIED Requirements

### Requirement: A case records its agent pack and migrates or accepts compat explicitly

`bsim init` SHALL record `agent_pack`. Drifted same-schema `bin/bsim.mjs` allows only `accept-pack`, `migrate-case`, and `status`. Unpinned cases with matching `pack_accept` report `accepted` (recording `name`; retries exit 2). Terminal cases (`closed`/`superseded`) refuse `accept-pack` (HTTP 400). `migrate-case` preserves source bytes and refreshes manuals/`reference/*` only on current-schema sources.

#### Scenario: Explicit pack acceptance and copy-forward migration preserve source cases

- **WHEN** a case encounters a drifted same-schema pack or runs `bsim migrate-case <src> <dst>`
- **THEN** drift stays blocked until `bsim accept-pack`, and `migrate-case` creates a migrated copy leaving `<src>` byte-identical

#### Scenario: Allowlisted recovery and diagnostic commands resolve drifted same-schema cases

- **WHEN** a same-schema case records a prior pack version absent from `$DSH_HOME/profiles/*` and runs `./bin/bsim status`, `./bin/bsim accept-pack`, or `./bin/bsim migrate-case` versus `./bin/bsim decide` or `./bin/bsim advance`
- **THEN** `status`, `accept-pack`, and `migrate-case` resolve through the installed pack while unaccepted write commands remain exit-127 refused

#### Scenario: Explicit pack acceptance handles unpinned retries and refuses terminal cases

- **WHEN** an unpinned `v9` case runs `bsim accept-pack` twice, or a `closed`/`superseded` case calls `bsim accept-pack` or `POST /bizsim/case/accept-pack`
- **THEN** the first unpinned accept records `name` and reports `accepted`, the second exits 2 with `already accepted`, and terminal cases fail closed (HTTP 400) leaving `state.json` untouched

#### Scenario: migrate-case preserves historical manuals on older-schema sources

- **WHEN** `bsim migrate-case` copies a `v11` source versus a `v14` source carrying custom `AGENTS.md` and `reference/PHASES.md`
- **THEN** the `v11` copy preserves the source manuals verbatim while the `v14` copy refreshes them to the current pack, and both leave `<src>` untouched

### Requirement: Rerun executes an atomic material iteration with collision rollback

For a run at `simulated`, `reviewed`, or `validated`, `bsim rerun` SHALL archive iteration dirs under `history/`, snapshot present `basis/{basis,sources}.json` (leaving live `basis/` intact), increment `iteration`, return to `basis`, and commit atomically (rolling back on collision/symlink/commit faults). On `<9` runs, `rerun` skips `assessment/DECISION.template.json`. `bsim diff` reports cross-iteration changes read-only.

#### Scenario: Atomic rerun rotates evidence and rolls back on collision or commit failure

- **WHEN** `bsim rerun` succeeds at `simulated`, collides with an existing history target, encounters a symlinked `basis/basis.json`, or fails during state/compass commit
- **THEN** successful reruns archive evidence plus `history/iter-<n>/basis/{basis,sources}.json` while keeping live `basis/` intact and return to `basis`, while collisions, symlinks, or commit failures roll back all moves and snapshot residue

#### Scenario: bsim diff reports cross-iteration changes read-only and degrades without prior basis snapshot

- **WHEN** `bsim diff <run> [--from <n>] [--to <n>] [--json]` runs after a rerun with changed `basis`, metrics, panel verdicts, and `DECISION.json` call, versus missing `history/iter-0/basis/` or `iteration === 0`
- **THEN** it reports structured basis/metric/panel/decision diffs without mutating `state.json`, and degrades gracefully when prior `basis/` is absent or no prior iteration exists

#### Scenario: Pre-v9 rerun skips DECISION.template.json while keeping v4+ guard

- **WHEN** `bsim rerun` rotates a `v8` run versus an unversioned run
- **THEN** the `v8` run completes without copying `assessment/DECISION.template.json`, and the unversioned run fails mentioning `v4+`
