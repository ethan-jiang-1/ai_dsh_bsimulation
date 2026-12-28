## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: bsim basis --write re-projects Sources from sources.json

`bsim basis <run> --write` SHALL re-project `## Sources` from `basis/sources.json` under the same lock and guards as `## Basis Items` (the source ledger is the single owner of that view) when the section exists. When `basis/sources.json` is absent, or `BASIS.md` has no `## Sources` section, it SHALL leave the document unchanged beyond `## Basis Items`; malformed JSON or an invalid schema SHALL fail closed.

#### Scenario: bsim basis --write re-projects ## Sources from sources.json

- **WHEN** `bsim basis <run> --write` runs at `phase === 'basis'` after `basis/sources.json` changed while `BASIS.md ## Sources` is stale
- **THEN** the valid call replaces `## Sources` rows from `basis/sources.json` under lock preserving other sections so `bsim check --gate sources` passes

#### Scenario: Sources projection leaves absent views unchanged and fails closed on malformed input

- **WHEN** `bsim basis <run> --write` runs with no `basis/sources.json`, with a `BASIS.md` that has no `## Sources` section, or with malformed JSON / a non-1 schema
- **THEN** the absent cases still project `## Basis Items` and leave `## Sources` untouched, while malformed JSON/schema exits non-zero leaving disk unchanged
