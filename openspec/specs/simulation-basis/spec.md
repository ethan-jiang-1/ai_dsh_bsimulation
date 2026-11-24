# simulation-basis Specification

## Purpose

Define the declared-use ledger that makes a simulation's inputs and limits
auditable.

## Requirements

### Requirement: Every run owns one Basis ledger

Every run SHALL contain `basis/BASIS.md` and `basis/basis.json` from the `basis` phase with a `## Basis Items` table and at least one `B-*` row. A Basis SHALL NOT be absent once the run is at or past `basis`.

#### Scenario: New run is initialized

- **WHEN** a run enters the `basis` phase
- **THEN** the Basis templates are written and the Basis gate can run

### Requirement: Basis rows declare role, use, and readiness

Every `B-*` row SHALL appear in both `basis/BASIS.md` and `basis/basis.json`
with the same id. The Markdown row and the JSON item SHALL fill role, source_ref,
value_kind, materiality, use_mode, status, and route_or_revisit. `status` SHALL
be `usable`, `conditional`, `missing`, `conflicting`, `stale`, or `excluded`. A
decision-critical `missing` or `conflicting` row SHALL route `human_now` or
`hard_stop`. A conflict register may use another human table, but its rows SHALL
be full JSON items.

#### Scenario: A filled Basis passes

- **WHEN** every `B-*` row has non-empty role, source_ref, value_kind,
  materiality, use_mode, status, and route in both views
- **THEN** `bsim check --gate basis` passes and the run may advance to
  `simulated`

#### Scenario: Decision-critical gap

- **WHEN** a `decision_critical` row is `missing`
- **THEN** its route is `human_now` or `hard_stop` and the assessment discloses it

#### Scenario: A blank field fails

- **WHEN** a Markdown row or JSON item leaves role, status, use_mode, or route
  empty
- **THEN** the basis gate fails naming the row and field

#### Scenario: A decision-critical gap is not routed

- **WHEN** a decision-critical row is `missing` or `conflicting` and its route
  does not start with `human_now` or `hard_stop`
- **THEN** the basis gate fails naming the row

#### Scenario: A conflict register stays machine-complete

- **WHEN** the human Markdown puts conflicting rows in a separate table
- **THEN** every such `B-*` id is still present in `basis.json` with the required
  fields, and the gate passes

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

### Requirement: The Basis digest covers the source ledger

When `basis/sources.json` exists, `basis_digest` SHALL include it with
`BASIS.md` and `basis.json`. With `basis_digest_version: 2`, the `readiness`
cell SHALL be canonicalized by header name, compared after trimming and
case-folding, so a readiness-only change leaves the digest unchanged. Version 1
or absent SHALL keep the legacy rule. A content change after freeze SHALL fail
the structure gate; a run without the ledger SHALL keep the two-file digest.

#### Scenario: A readiness-only change is invisible to a version 2 digest

- **WHEN** a version 2 run at `simulated` flips `SRC-1` from `evidence_ready`
  to `reference_only` in both the Markdown table and `sources.json`
- **THEN** `bsim digest` is byte-identical

#### Scenario: A mixed-case header is the same header

- **WHEN** the Sources table header says `Readiness` or `READINESS`
- **THEN** a readiness-only flip still leaves the version 2 digest unchanged

#### Scenario: A content change still moves a version 2 digest

- **WHEN** a version 2 run changes a source locator or a Basis value after
  freeze
- **THEN** the digest changes and the structure gate fails

#### Scenario: Version 1 keeps the legacy digest

- **WHEN** a state has `basis_digest_version: 1` or no field
- **THEN** the legacy positional rule is used and its digest is unchanged

#### Scenario: The ledger changes after freeze

- **WHEN** a v2 run at `simulated` changes `basis/sources.json`
- **THEN** the structure gate fails the Basis digest check

#### Scenario: A legacy run keeps the old digest

- **WHEN** a run has no `basis/sources.json`
- **THEN** the digest is computed from `BASIS.md` and `basis.json` only

### Requirement: Basis constraints cite the H0 frame

For a v3+ run, a Basis row with `role: constraint` or `role: decision_preference` SHALL carry a `frame_ref` that names an existing `FC-*` or `DP-*` in `frame/GOAL.md`. Any non-empty `frame_ref` SHALL resolve; other roles SHALL leave it empty. A missing frame file or an unknown ref SHALL fail the basis gate. A legacy run without the frame ref contract SHALL keep the old Basis rules.

#### Scenario: A constraint cites a fixed constraint

- **WHEN** a constraint row has `frame_ref: FC-1` and the frame has `FC-1`
- **THEN** the basis gate passes

#### Scenario: A missing frame ref

- **WHEN** a constraint row leaves `frame_ref` empty
- **THEN** the basis gate fails and names the row

#### Scenario: An unknown frame ref

- **WHEN** a decision-preference row cites `DP-9` and the frame has no `DP-9`
- **THEN** the basis gate fails and names the ref

#### Scenario: A legacy Basis

- **WHEN** a v0–v2 run has no `frame_ref` column
- **THEN** the basis gate applies only the old rules

### Requirement: Captured research is a reference-only source until accepted

A captured research result SHALL enter `basis/sources.json` as a `SRC-*` with `kind:url`, `readiness:reference_only`, `sensitivity:public`, and the response hash. It SHALL become `evidence_ready` only through a human-reviewed `bsim research accept` with a `DEC-*` reviewer. The source ledger gate SHALL apply the normal field/values rules.

#### Scenario: A captured source

- **WHEN** `bsim research record` captures a URL
- **THEN** the source ledger gains a reference-only `SRC-*`

#### Scenario: An accepted source

- **WHEN** a human accepts the source with a DEC reviewer
- **THEN** it becomes evidence_ready and can support a settled D-ID

#### Scenario: A raw result is not evidence

- **WHEN** a D-ID cites a reference-only research source as settled
- **THEN** the assessment gate fails (assessment)

### Requirement: A restricted run fences the shell

A run with a `restricted` or `secret` source SHALL deny `bash` except for the
case CLI: `./bin/bsim …`, `bsim …`, `node bin/bsim.mjs …`, or
`node …/scripts/bsim/cli.mjs …`. A command containing shell chaining or
substitution (`;`, `&&`, `||`, `|`, backticks, `$(`) SHALL be denied even when it
starts with the CLI. A public run SHALL NOT be fenced.

#### Scenario: A restricted run tries curl

- **WHEN** a restricted run's Lead calls `bash` with `curl https://example.test`
- **THEN** the guard denies it and names the restricted source

#### Scenario: The case CLI still runs

- **WHEN** the same run calls `bash` with `./bin/bsim status .`
- **THEN** the guard allows it

#### Scenario: A chained command

- **WHEN** the command is `./bin/bsim status .; curl https://example.test`
- **THEN** the guard denies it as chaining

#### Scenario: A public run

- **WHEN** a run with no restricted source calls `bash` with `curl`
- **THEN** the guard allows it

### Requirement: Basis rows declare a closed role, materiality, and use_mode

Every Basis row — the `## Basis Items` table row and the `basis.json` item — SHALL carry `role`, `materiality`, and `use_mode` from their declared enums. An out-of-enum value SHALL fail the basis gate naming the field and the value; it SHALL NOT be treated as a legal value that simply matches no rule.

#### Scenario: A spelling variant of a rule-triggering value

- **WHEN** a row writes `materiality: Decision_Critical` with `status: missing` and `route_or_revisit: none`
- **THEN** the basis gate fails naming `unknown materiality "Decision_Critical"` instead of passing because the routing rule saw no exact match

#### Scenario: A legal enum value

- **WHEN** a row carries `role: market_fact`, `materiality: supporting`, and `use_mode: sensitivity`
- **THEN** the basis gate keeps its previous verdict

### Requirement: frame_ref belongs to the frame roles

In a v3+ run, a non-empty `frame_ref` SHALL appear only on a row whose `role` is `constraint` or `decision_preference`. A row with any other role and a non-empty `frame_ref` SHALL fail the basis gate, whatever the reference resolves to; a legacy run keeps the pre-frame rule set.

#### Scenario: A resolvable reference on a non-frame role

- **WHEN** a `role: bp_number` row carries `frame_ref: FC-1` and `FC-1` exists in `frame/GOAL.md`
- **THEN** the basis gate fails naming the role and the surplus reference

#### Scenario: A frame role still binds

- **WHEN** a `role: constraint` row carries a resolvable `FC-1`
- **THEN** the basis gate keeps its previous verdict

### Requirement: SRC-1 is the BP whose fingerprint the run froze

For a versioned run, `basis/sources.json` SHALL contain `SRC-1` with `kind: bp` and a `sha256` equal to the run's `state.bp_sha256`. A missing `SRC-1`, a non-`bp` kind, or a drifted fingerprint SHALL fail the sources gate naming `SRC-1` and `bp_sha256`.

#### Scenario: A drifted BP fingerprint

- **WHEN** both views carry an `SRC-1` whose sha256 differs from `state.bp_sha256`
- **THEN** the sources gate fails and names the BP binding

#### Scenario: The BP renumbered away

- **WHEN** the ledger is renumbered so the BP is `SRC-2` and the two views agree
- **THEN** the sources gate fails because `SRC-1` is missing

### Requirement: Both source views declare the same closed values

The `## Sources` table and `basis/sources.json` SHALL validate `kind`, `readiness`, `sensitivity`, and the `sha256` shape with one predicate, and a `secret` source SHALL fail from either view. A value the JSON view rejects SHALL be rejected on the Markdown view.

#### Scenario: An unknown kind in the Markdown view

- **WHEN** `BASIS.md ## Sources` writes `nonsense_kind` while the JSON stays `bp`
- **THEN** the sources gate fails naming the row and the value

#### Scenario: A secret claim in the Markdown view

- **WHEN** the Markdown row claims `sensitivity: secret`
- **THEN** the sources gate fails as it does for the JSON ledger

### Requirement: A table declares each id once and both Basis views agree

A frame table (`## Success measures`, `## Fixed constraints`, `## Decision preferences`) and the `## Coverage` table SHALL reject a duplicated id. The `## Basis Items` row and the `basis.json` item for one `B-*` SHALL agree on `role`, `source_ref`, `value_kind`, `materiality`, `use_mode`, `status`, `route_or_revisit`, and `frame_ref`.

#### Scenario: A duplicated frame id

- **WHEN** `frame/GOAL.md` lists `FC-1` twice
- **THEN** the frame gate fails naming the duplicate row

#### Scenario: A drifted Basis field

- **WHEN** the two views declare different `role` values for `B-001`
- **THEN** the basis gate fails naming both values

#### Scenario: A consistent ledger

- **WHEN** ids are unique and both views agree
- **THEN** every gate keeps its previous verdict
