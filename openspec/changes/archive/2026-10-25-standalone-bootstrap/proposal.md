# Proposal: standalone-bootstrap

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The default case root is now `<home>/../BizSim/cases` (D67), not
> `<home>/cases`; the isolated home/profile and doctor survive. See
> [STATUS.md](../STATUS.md).

## Why

The pack can only be started from this repository's `dev/env.sh`, which forces
`vendor/dsh` and `runtime/harness-home`. Copying `packages/bizsim-pack` to
another machine leaves the user with a bundle but no documented way to create a
dedicated DSH home/profile, choose a case root outside the pack, or check the
result.

## What Changes

- `bsim setup` creates an isolated DSH home and a `web` profile, installs the
  pack into that profile, chooses a case root outside the pack, and prints the
  start command. It never starts a server and never writes the pack.
- `bsim doctor` checks the DSH binary, home/profile, pack identity, one-of-two
  Agent Teams composition, case root, and port.
- `BSIM_CASES` becomes the case-root override for `bsim list/index`; the
  bootstrap records the chosen root outside the pack.
- The pack README and a deployment guide document the standalone topology, the
  limits, and the exact commands; a clean-room smoke copies the pack to a
  temporary directory and runs setup + doctor + a composed profile.
- 明确不做：a new runtime, a pack-owned webserver, provider credentials, shared
  Web/tenancy, and a second state writer.

## Capabilities

### New Capabilities

- `deployment`: isolated home/profile bootstrap, environment doctor, and a case
  root outside the pack.

### Modified Capabilities

- none: no existing capability owns the standalone topology.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/*`,
  `packages/bizsim-pack/README.md`, `docs/guides/66-standalone.md`,
  `checks` clean-room smoke, `docs/00-index.md`.
- Compatibility: the pack remains a DSH bundle; setup composes the shipped `web`
  profile and the pack. No vendor change.
- Acceptance: copied pack -> `bsim setup` -> `bsim doctor` -> a composed
  `--dump-config` with the pack rows, with the pack directory unchanged.

## Decomposition

- source_issue: `2026-10-25-standalone-environment`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one environment contract: bootstrap, doctor, data root, and
  smoke share the same topology and acceptance.
- not_split_because: bootstrap without a data root would create cases inside the
  pack; a data root without bootstrap would not make the directory independently
  startable.
- landing_order: setup -> doctor -> data root -> clean-room smoke -> docs.

## Change Focus

- primary owner: `scripts/bsim` setup/doctor commands
- seam: config
- bounded question: can a copied pack create and verify its own isolated DSH
  environment without this repository?
- adjacent contracts: `distribution` (artifact metadata), `run-protocol`
  (`BSIM_CASES`), `host-boundary` (no vendor edit)
- evidence seam: a temporary pack copy + temporary `DSH_HOME` + `--dump-config`
- not in scope: npm, shared Web, model/provider credentials, first-case creation
  beyond printing the command
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `bsim setup` / `docs/guides/66-standalone.md`
- earliest capture layer: `scripts/bsim/commands/setup.mjs`
