# Proposal: setup-registry-identity

## Why

`bsim setup --profile __proto__` exits 0 and prints a complete record, but the
schema-2 registry serializes `{ "profiles": {} }`: the record was assigned
through `Object.prototype`'s setter instead of becoming an own property. The
same registry then makes `bsim doctor` report PASS, because an empty registry
has no record to disagree with.

Contract: `openspec/specs/deployment/spec.md` "Setup records an installed
deployment" writes the record only after verification, and "Doctor reports
environment readiness" verifies the recorded deployment. A record the registry
drops is not written; an empty registry is not a healthy deployment.

Source card: [`BUG-076`](../../../_backlog/bugs/BUG-076-setup-proto-profile-loses-record.md).

## 可观察断言

- 入口: `bsim setup --profile __proto__ --home H --workspace W --dsh <fake>` then `bsim doctor --home H --profile __proto__`.
- 看到: `H/bizsim/setup.json` holds the `__proto__` record, and doctor validates it instead of reporting PASS over an empty registry; an existing schema-2 file with `profiles: {}` makes doctor print `FAIL setup-record`.
- 反例: restore the plain-object assignment in `writeSetup` and remove the empty-registry check in doctor; the registry roundtrip test and the empty-registry doctor test go red.

## What Changes

- `writeSetup` merges records into a null-prototype registry, so every profile
  key becomes an own property; `readSetupRegistry` reads and returns the same
  shape; `removeSetup` removes by own key, not truthiness.
- `bsim doctor` fails `setup-record` when `setup.json` exists but contains zero
  profile records; a registry with other profiles keeps its existing warning.
- 明确不做：changing the profile-name grammar, the schema version, the setup
  preflight (BUG-077), or the default-home boundary (BUG-078).

## Capabilities

### New Capabilities

- none: `deployment` owns the setup record and the doctor.

### Modified Capabilities

- `deployment`: the setup registry preserves every profile record as an own
  entry, and doctor does not pass an empty registry.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/setup-record.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `tests/cli/env.spec.mjs`, `tests/cli/setup.e2e.mjs`.
- Compatibility: ordinary profile names, schema-1 upgrade, another profile
  surviving a rerun, and a missing record (doctor reports it absent) are
  unchanged.
- Acceptance: the new registry roundtrip test and the empty-registry doctor test
  are red first; `pnpm test`, `pnpm verify:fast`, and `prove-red` for BUG-076.

## Decomposition

- source_issue: `BUG-076-setup-proto-profile-loses-record`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: the registry and doctor must tell the truth about the record setup wrote.
- not_split_because: the writer, reader, remover, and doctor are the same deployment-record path.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `setup-record.mjs` registry read/write
- seam: state
- bounded question: Does a written profile record survive as an own registry entry, and does doctor see it?
- adjacent contracts: schema-1 upgrade, per-profile rerun merge, doctor's missing-record warning.
- evidence seam: `tests/cli/env.spec.mjs` registry roundtrip and `tests/cli/setup.e2e.mjs` empty-registry doctor.
- not in scope: profile-name validation, setup preflight, default-home containment.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `writeSetup` / `readSetupRegistry` in `packages/bizsim-pack/src/lib/setup-record.mjs`
- discovery entry: `bsim setup --profile <name>` and `bsim doctor --profile <name>`
- earliest capture layer: the registry writer and the doctor record check
