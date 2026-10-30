## MODIFIED Requirements

### Requirement: Every run owns one Basis ledger

Every run SHALL contain `basis/BASIS.md` and `basis/basis.json` from the `basis` phase with a `## Basis Items` table and at least one `B-*` row. A Basis SHALL NOT be absent once the run is at or past `basis`.

#### Scenario: New run is initialized

- **WHEN** a run enters the `basis` phase
- **THEN** the Basis templates are written and the Basis gate can run

### Requirement: Every Basis source has an id and a ledger

Every v2+ run SHALL contain `basis/sources.json` and a `BASIS.md ## Sources` table naming the same `SRC-*` ids when the ledger is first written. Each source SHALL have a kind, locator, owner, SHA-256 or `not_available`, readiness, and sensitivity. The first ledger write SHALL seed `SRC-1` for the BP; `bsim init` SHALL NOT write `sources.json`. A legacy run without the ledger SHALL NOT be required to have one.

#### Scenario: A valid source ledger

- **WHEN** every source row has the required fields and both views name the same ids
- **THEN** the `sources` gate passes

#### Scenario: A duplicate or unknown source id

- **WHEN** two rows share an id or a source row is missing a required field
- **THEN** the `sources` gate fails and names the row

#### Scenario: The BP is the first source

- **WHEN** the ledger is first written for a v2+ run
- **THEN** `SRC-1` exists with `kind: bp` and `sha256` equal to `bp_sha256`

### Requirement: Source readiness and sensitivity are declared

The ledger SHALL use the readiness values `evidence_ready`, `reference_only`, `missing`, `stale` and the sensitivity values `public`, `internal`, `restricted`, `secret`. A `secret` source SHALL fail the gate. The `sources` gate SHALL record sensitivity; restricted/secret web denial is owned by `run-protocol` `A restricted run fences the shell`. The `## Coverage` table SHALL use `required|useful` and `available|partial|missing`; a `required`+`missing` row SHALL name a route.

#### Scenario: A secret source

- **WHEN** a source has `sensitivity: secret`
- **THEN** the `sources` gate fails and the run cannot advance

#### Scenario: A restricted run uses the web

- **WHEN** the run has a `restricted` source and a role calls `web_fetch` or `web_search`
- **THEN** the `run-protocol` guard denies the call; the `sources` gate only records the sensitivity

#### Scenario: A required gap without a route

- **WHEN** a `required`+`missing` coverage row has no route
- **THEN** the `sources` gate fails naming the row

### Requirement: Basis rows resolve source ids

For a v2+ run, every `source_ref` token in a Basis row SHALL resolve to a known `SRC-*` in the ledger. Any `SRC-*` token in a D-ID evidence cell SHALL also resolve. A free-text evidence value that is not an `SRC-*` token SHALL remain allowed; readiness is owned by the assessment contract.

#### Scenario: An unknown source reference

- **WHEN** a Basis row names `SRC-9` and the ledger has no `SRC-9`
- **THEN** the `sources` gate fails and names the row

#### Scenario: A D-ID cites an unknown token

- **WHEN** a D-ID evidence cell contains `SRC-9` with no ledger entry
- **THEN** the `sources` gate fails and names the D-ID

#### Scenario: Free-text evidence

- **WHEN** a D-ID evidence cell says `BP §3` and names no `SRC-*`
- **THEN** the `sources` gate does not fail on resolution; the assessment owns readiness
