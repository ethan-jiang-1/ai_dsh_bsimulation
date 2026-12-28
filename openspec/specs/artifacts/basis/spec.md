# artifacts/basis Specification

## Purpose

Define the declared-use Basis ledger (`basis/BASIS.md`, `basis/basis.json`), source provenance ledger (`basis/sources.json`), sensitivity classification, H0 frame-reference binding, and Basis digest coverage. Excludes public research approval orchestration (`run/protocol`).

## Requirements

### Requirement: Every run owns one Basis ledger

Every run at or past the `basis` phase SHALL contain `basis/BASIS.md` and `basis/basis.json` with a `## Basis Items` table and at least one `B-*` row.

#### Scenario: Entering basis provides the required ledger pair

- **WHEN** a run enters the `basis` phase
- **THEN** `basis/BASIS.md` and `basis/basis.json` exist with `## Basis Items` and can be checked by `bsim check --gate basis`

### Requirement: Basis rows declare role, use, and readiness

Every `B-*` row SHALL appear in `basis/BASIS.md` and `basis/basis.json` with unique IDs and field agreement (`role`, `source_ref`, `value_kind`, `materiality`, `use_mode`, `status`, `route_or_revisit`, `frame_ref`; plus normalized `value`, `unit`, `time_scope` on v13+). Closed enums, `decision_critical` routing, duplicate rejection, pre-freeze locked `bsim basis --write`, and v13+ `use_mode`/5-state calc admission (including scenario `overrides`, emitting `conditional_refs`) SHALL apply.

#### Scenario: Consistent closed-enum Basis rows pass while blanks, duplicates, enum typos, or view drift fail

- **WHEN** both Basis views agree on valid closed-enum fields (`status` in `usable|conditional|missing|conflicting|stale|excluded`), conflict-register JSON items, and decision-critical routing versus containing a blank field, unknown materiality (`Decision_Critical`), duplicated ID, or diverged `role` between Markdown and JSON
- **THEN** consistent rows pass `bsim check --gate basis`, while any defect fails naming the row, field, and conflicting values

#### Scenario: bsim basis --write projects Basis Items from basis.json under lock before freeze

- **WHEN** `bsim basis <run> --write` runs at `phase === 'basis'` with `basis_digest === null` versus before `basis`, after freeze, on terminal/blocked runs, on grammar-broken `BASIS.md`, or on symlinked `basis.json`/`BASIS.md`
- **THEN** the valid call replaces `## Basis Items` under lock preserving sibling sections, while every disallowed phase, frozen state, grammar fault, or symlink fails closed leaving disk unchanged

#### Scenario: v13 Basis view agreement, contradiction rules, and 5-state calculator admission with conditional_refs

- **WHEN** a `v13` run has drifted `value`/`unit`/`time_scope`, `conditional` with `use_mode: base`, `missing`/`conflicting`/`stale`/`excluded` without `use_mode: blocked`, or a calculation (or scenario `override`) referencing any of those 5 ineligible states versus a `conditional` `scenario`/`sensitivity` input
- **THEN** `v13` fails `basis` on drift or contradiction while `v12` stays exempt; calculations reject all 5 ineligible states and Studio omits them from `numericBasis`, while `conditional` inputs or overrides compute and emit sorted `conditional_refs` verified on `v13` and cleared once upgraded to `usable`

### Requirement: Every Basis source has an id and a ledger

Every versioned run SHALL contain `basis/sources.json` and a `BASIS.md ## Sources` table naming identical unique `SRC-*` IDs with `kind`, `locator`, `owner`, `sha256` (or `not_available`), `readiness`, and `sensitivity`. `bsim init` SHALL NOT write `sources.json`; the first ledger write SHALL seed `SRC-1` with `kind: bp` and `sha256` equal to `state.bp_sha256`. A missing `SRC-1`, non-`bp` kind, or drifted fingerprint SHALL fail the `sources` gate naming `SRC-1` and `bp_sha256`.

#### Scenario: Seeded SRC-1 matches frozen BP while missing or drifted SRC-1 fails

- **WHEN** `sources.json` and `## Sources` name `SRC-1` (`kind: bp`, `sha256 === state.bp_sha256`) versus renumbering the BP to `SRC-2` or altering `sha256`
- **THEN** matching ledgers pass `bsim check --gate sources`, while missing, duplicate, or drifted `SRC-1` fails naming the binding

### Requirement: Source readiness and sensitivity are declared

Both `## Sources` Markdown and `basis/sources.json` SHALL validate `kind`, `readiness`, `sensitivity`, and `sha256` with one shared predicate; `secret` SHALL fail. `## Coverage` SHALL use `required|useful` and `available|partial|missing`, requiring routes on `required` + `missing` rows and disclosing `input/materials/manifest.json` gaps. On `v14+`, `evidence: bp_only` SHALL reject `kind: url` sources and unreadable `frame/GOAL.md` SHALL fail closed.

#### Scenario: Secret source or unknown enum in either view fails the sources gate

- **WHEN** `sources.json` or `BASIS.md ## Sources` declares `sensitivity: secret` or an unknown `kind`, or a `required` + `missing` coverage row lacks a route
- **THEN** `bsim check --gate sources` fails naming the offending row and value

#### Scenario: Ingested readability blind spots require honest Coverage disclosure and fail closed on corrupt manifests

- **WHEN** a case contains `input/materials/manifest.json` (read contained fail-closed) with any gating notice (`pdf_image_pages`, `pptx_embedded_images`, `docx_embedded_images`, `xlsx_uncached_formulas`, `spreadsheet_truncated`, `raw_only_spreadsheet`, `scanned_pdf`, `bp_assembled_truncated`) or `omittedFromBp` entry, versus malformed/non-object/unreadable/symlinked JSON, versus a plain `--bp` case with no manifest
- **THEN** missing disclosures, `state: available` rows, partial-filename collisions (such as `extra.pdf` for `a.pdf`), and malformed/unreadable/symlinked manifests fail `bsim check --gate sources`, matching exact `relPath` or basename-boundary `partial`/`missing` rows pass, and absent manifests remain allowed

#### Scenario: v14 sources gate enforces bp_only against url sources and fails closed on corrupt GOAL.md

- **WHEN** a `v14+` case declares `evidence: bp_only` with a `kind: url` source or carries an unreadable/invalid `frame/GOAL.md` posture, versus `public_research` or a `v13` case
- **THEN** `v14+` fails `bsim check --gate sources` naming the violation while `public_research` and `v7–v13` stay allowed

### Requirement: Basis rows resolve source ids

Every `source_ref` token in a Basis row and every `SRC-*` token in a `D-*` evidence cell SHALL resolve to a known `SRC-*` in `basis/sources.json`. Free-text evidence without an `SRC-*` token SHALL remain allowed at the `sources` gate (readiness belongs to `artifacts/assessment`).

#### Scenario: Unknown SRC-* fails resolution while free-text evidence is left to assessment

- **WHEN** a Basis row or D-ID cites `SRC-9` absent from `basis/sources.json` versus free-text `BP §3`
- **THEN** `SRC-9` fails the `sources` gate naming the row or D-ID, while free-text passes source resolution

### Requirement: The Basis digest covers the source ledger

When `basis/sources.json` exists, `basis_digest` SHALL cover `BASIS.md`, `basis.json`, and `basis/sources.json` via append-only versions: `v1` blanks readiness positionally with insertion-order JSON; `v2` blanks readiness by header name with insertion-order JSON; `v3` (new-run default) blanks readiness by header name with key-sorted JSON. Readiness flips keep `v2`/`v3` stable; post-freeze content changes fail `structure`.

#### Scenario: Readiness-only flip keeps version-2 digest stable while content changes fail freeze

- **WHEN** a `basis_digest_version: 2` run flips `SRC-1` readiness (even with mixed-case `Readiness` header) versus changing a source locator or Basis value after freeze
- **THEN** the readiness flip keeps `bsim digest` byte-identical, while any post-freeze content change fails the structure gate

#### Scenario: Append-only digest v2 preserves insertion order while v3 ignores key order

- **WHEN** `basis/sources.json` reorders object keys on a `basis_digest_version: 2` historical case versus a `basis_digest_version: 3` case (the default for new runs)
- **THEN** `v2` matches the pre-change insertion-order digest (sensitive to key reordering), while `v3` stays byte-identical across key reordering

### Requirement: Basis constraints cite the H0 frame

Every Basis row with `role: constraint` or `role: decision_preference` SHALL carry a `frame_ref` resolving to an existing `FC-*` or `DP-*` in `frame/GOAL.md`. Rows with any other role SHALL leave `frame_ref` empty — even a resolvable `FC-*` on a non-frame role (such as `bp_number`) SHALL fail the basis gate naming the role and surplus reference.

#### Scenario: Frame roles bind to GOAL.md while non-frame roles reject surplus frame_ref

- **WHEN** a `constraint` row cites valid `FC-1` versus missing/unknown `frame_ref` or a `bp_number` row carrying `frame_ref: FC-1`
- **THEN** valid frame bindings pass `bsim check --gate basis`, while missing, unknown, or misplaced `frame_ref` values fail naming the row

### Requirement: Captured research is a reference-only source until accepted

`bsim research record` SHALL add each captured URL to `basis/sources.json` as a `SRC-*` with `kind: url`, `readiness: reference_only`, `sensitivity: public`, and response hash. It SHALL transition to `evidence_ready` only via human-reviewed `bsim research accept` citing a `DEC-*` reviewer.

#### Scenario: Captured research stays reference-only until human acceptance

- **WHEN** `bsim research record` captures a URL and later `bsim research accept` records a `DEC-*` reviewer
- **THEN** the source enters as `reference_only` (unable to settle a `D-*`) and becomes `evidence_ready` only after human acceptance

### Requirement: bsim basis --write re-projects Sources from sources.json

`bsim basis <run> --write` SHALL re-project `## Sources` from `basis/sources.json` under the same lock and guards as `## Basis Items` (the source ledger is the single owner of that view) when the section exists. When `basis/sources.json` is absent, or `BASIS.md` has no `## Sources` section, it SHALL leave the document unchanged beyond `## Basis Items`; malformed JSON or an invalid schema SHALL fail closed.

#### Scenario: bsim basis --write re-projects ## Sources from sources.json

- **WHEN** `bsim basis <run> --write` runs at `phase === 'basis'` after `basis/sources.json` changed while `BASIS.md ## Sources` is stale
- **THEN** the valid call replaces `## Sources` rows from `basis/sources.json` under lock preserving other sections so `bsim check --gate sources` passes

#### Scenario: Sources projection leaves absent views unchanged and fails closed on malformed input

- **WHEN** `bsim basis <run> --write` runs with no `basis/sources.json`, with a `BASIS.md` that has no `## Sources` section, or with malformed JSON / a non-1 schema
- **THEN** the absent cases still project `## Basis Items` and leave `## Sources` untouched, while malformed JSON/schema exits non-zero leaving disk unchanged
