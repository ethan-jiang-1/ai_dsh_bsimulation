# Proposal: 2026-10-27-setup-record-scope

## Why

`$DSH_HOME/bizsim/setup.json` holds one record for the whole home, while one
home can hold several profiles. Running setup for a second profile overwrites
the first record; `detectProfileMode` reads another profile's mode and can add
dedicated defaults to a shared profile. `doctor` notices the mismatch only
after the record is already wrong.

## What Changes

- The setup record becomes a per-profile registry: `{schema: 2, profiles:
  {<name>: <record>}}` at the same path.
- `readSetup(home, profile)` reads a schema-2 entry or a legacy schema-1
  record; `writeSetup` merges one profile entry and upgrades a schema-1 file on
  the next setup.
- `bsim setup` reads and writes only the selected profile's entry; mode
  detection uses that entry, not another profile's.
- `bsim doctor` resolves the selected profile's entry and names a missing entry
  without treating another profile's record as its own.
- `bsim clean --profile` removes one entry; without `--profile` it removes the
  registry.
- 明确不做：no change to the profile itself, no per-profile home, no second
  deployment store, and no automatic rewrite of a schema-1 record until a
  setup or clean writes.

## Capabilities

### New Capabilities

- none: `deployment` owns setup and the environment doctor.

### Modified Capabilities

- `deployment`: the setup record is keyed by profile and a legacy record is read
  compatibly.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/env.mjs`,
  `commands/setup.mjs`, `commands/doctor.mjs`, `commands/clean.mjs` (from the
  data-contract change), and the setup/doctor tests.
- Compatibility: schema 1 is read anywhere the old record was read; the first
  setup/clean write upgrades the file to schema 2. A schema-2 registry keeps
  every old entry.
- Acceptance: two profiles coexist; the second setup's mode comes from its own
  record; a legacy record still drives doctor; `pnpm verify` and `pnpm test` are
  green.

## Decomposition

- source_issue: `2026-10-27-setup-record-scope`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one deployment-record scope contract; read, write, and
  compatibility must change together.
- not_split_because: a write-only registry still lets the old reader pick the
  wrong profile; a read-only registry cannot store a second profile.
- landing_order: registry read/write -> setup -> doctor -> clean -> tests/docs.

## Change Focus

- primary owner: `deployment`
- seam: config
- bounded question: can one home hold two BizSim profiles without one
  deployment record overwriting the other?
- adjacent contracts: `deployment` data root, `distribution` pack identity
- evidence seam: a temp home with two setup runs
- not in scope: per-profile homes, profile creation, case data
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `bsim setup` / `bsim doctor`
- earliest capture layer: `readSetup`/`writeSetup`
