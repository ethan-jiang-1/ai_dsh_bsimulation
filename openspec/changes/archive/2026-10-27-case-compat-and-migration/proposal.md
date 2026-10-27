# Proposal: 2026-10-27-case-compat-and-migration

## Why

Every write command calls `assertAgentPack`, which fails on any difference
between the case's recorded `agent_pack.digest` and the current pack. The digest
covers `workspace/`, `presets/`, `src/`, and `scripts/`, so a skill, template,
or code change freezes every in-flight case. One profile can install only one
pack version, so a user cannot continue an old case and start a new one under a
new release. D59's "no silent different code" is right, but the digest is the
wrong compatibility unit.

## What Changes

- `packIdentity` records a behavior digest (`package.json`, `cordis.patch.yml`,
  `presets/`, `src/`, `scripts/`) and an assets digest (`workspace/`) alongside
  the existing full digest. `workspace/` changes no longer move the behavior
  digest.
- Case compatibility is the `run_schema_version`/gate-set contract. A same-
  schema case with a different behavior digest is refused until
  `bsim accept-pack <case>` records the current identity; an unsupported schema
  stays fail-closed.
- `bsim migrate-case <old> <new>` copies a case forward: new directory, new
  run id, cleared `session_id`, current pack identity, and `migrated_from`
  provenance. The old directory is never rewritten.
- `RUN_RECORD.md` and `CURRENT.md` carry the behavior/assets digests for a case
  that has them; old records without the fields remain valid.
- 明确不做：no automatic in-place schema migration, no rewrite of an existing
  case, no new state store, and no change to `run_schema_version` for existing
  cases.

## Capabilities

### New Capabilities

- none: `distribution` owns pack identity and `run-protocol` owns case
  continuation and state.

### Modified Capabilities

- `distribution`: pack identity exposes behavior and asset digests separately.
- `run-protocol`: case continuation is schema-based with an explicit pack
  acceptance, and migration is copy-forward.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack-id.mjs`,
  `lib/gates/agent-pack.mjs`, `lib/state.mjs`, `lib/init.mjs`,
  `lib/publish.mjs`, `lib/gates/record.mjs`, `scripts/bsim/commands/lifecycle.mjs`,
  `scripts/bsim/cli.mjs`, a new `scripts/bsim/commands/migrate.mjs`, the run
  template `RUN_RECORD.md`, README, guide 67, and the install manual.
- Compatibility: existing v10 cases stay valid; without behavior/assets fields
  they compare the full digest exactly as before. New cases record both fields.
  `run_schema_version` stays 10; no case is rewritten.
- Acceptance: a same-schema drift is refused then accepted; an unsupported
  schema fails; a copy-forward migration leaves the old state byte-identical;
  `workspace/` changes do not move the behavior digest; `pnpm verify` and
  `pnpm test` are green.

## Decomposition

- source_issue: `2026-10-27-case-compat-and-migration`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one "upgrade compatibility" contract; digest semantics, the
  accept marker, and copy-forward migration are the same promise.
- not_split_because: loosening the assert without an audit record hides the
  code change; a migrate command without the accept semantics still cannot
  continue a same-schema case.
- landing_order: digest split -> compare/assert -> accept-pack -> migrate-case
  -> record/CURRENT/docs/tests.

## Change Focus

- primary owner: `run-protocol` case identity/continuation, with pack identity
  in `distribution`
- seam: state
- bounded question: can a maintained pack continue an in-flight case without
  silently changing its code or rewriting its history?
- adjacent contracts: `distribution` (pack artifact), `legacy-runs` (schema
  support), `decision-brief` (publish)
- evidence seam: a temp v10 case under a pack copy with a changed skill and a
  changed workspace file
- not in scope: automatic schema upgrade, in-place rewrite, npm publishing,
  multi-version profile installs
- triggered policies: openspec/policies/evidence-and-claims.md,
  openspec/policies/human-decision-boundaries.md

## Approval

- approver: human: bowhead
- date: 2026-10-27
- decision: approved
- conditions: approved with the FAQ 26 plan; schema is the hard gate, digest is
  audit plus explicit accept, migration is copy-forward only
- decision_id: D69

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md` + one `distribution` delta
- discovery entry: `bsim status` / `bsim accept-pack` / `bsim migrate-case`
- earliest capture layer: `newState` + `packIdentity`
