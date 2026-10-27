# Proposal: 2026-10-27-case-data-contract

## Why

FAQ 26 asks a plugin to name the promise before the storage API. BizSim's case
is P2 project content, but the standalone default puts it under
`$DSH_HOME/cases`, so the user's deliverable lives inside a machine-local app
home that a reinstall or a home cleanup deletes. The same change has no single
data card: README, the install manual, guide 67, and design 50/70 each describe
a part, and no command prints what is authoritative, what can be deleted, and
what remains after uninstall.

## What Changes

- `bsim setup` defaults the case root to `<home>/../BizSim/cases` (`~/.dsh` gives
  `~/BizSim/cases`, outside the DSH home), honors `BSIM_CASES`, and keeps an existing setup record's path
  unchanged. An explicit `--data` that points inside the home is recorded but
  `bsim doctor` warns.
- `bsim doctor --data` prints the deployment inventory: home, profile, setup
  record, cases root, workspace-documents, sessions, installed pack, and the
  deletion/ownership note for each.
- `bsim clean --home <dir> [--profile <p>] --yes` removes only the deployment
  metadata under `$DSH_HOME/bizsim`; it never touches a case, a session, or a
  profile.
- One canonical data card owns the case/deployment facts; README, guide 67, and
  the install manual link to it instead of restating it.
- 明确不做：no case deletion/archive command, no moving existing cases, no
  `ctx.storageDomain` migration, no change to session logs, and no change to
  the case's internal layout.

## Capabilities

### New Capabilities

- none: `deployment` already owns setup, the data root, and the environment
  doctor.

### Modified Capabilities

- `deployment`: the setup default moves outside the DSH home, and the data
  inventory plus deployment-metadata cleanup become observable commands.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `doctor.mjs`, `env.mjs`, `cli.mjs`, `packages/bizsim-pack/README.md`,
  `docs/guides/67-dsh-pack-conformance.md`, `_dist/安装手册.md` (generated), and
  a new `docs/design/80-case-data.md`.
- Compatibility: new setups change the default; existing setup records keep
  their recorded `casesRoot`, and a home-level record is still readable until
  the per-profile registry lands. No case is moved or rewritten.
- Acceptance: a temp home setup writes a case root outside the home; an
  explicit inside-home root is warned; `doctor --data` prints every path;
  `clean` leaves a case and a session untouched; `pnpm verify` and `pnpm test`
  are green.

## Decomposition

- source_issue: `2026-10-27-case-data-contract`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one "case data promise" contract; the default, the inventory,
  and the cleanup path are the same promise viewed from setup, doctor, and
  uninstall.
- not_split_because: a new default without an inventory leaves the user unable
  to see where the data is; an inventory without cleanup leaves the stale
  metadata the card is supposed to explain.
- landing_order: data card + D67 -> setup default -> doctor --data -> clean ->
  docs/tests.

## Change Focus

- primary owner: `deployment`
- seam: config
- bounded question: after a default setup, can a user say where the case lives,
  what is user content, and what an uninstall leaves?
- adjacent contracts: `run-protocol` (case layout), `distribution` (installed
  pack identity)
- evidence seam: a temp home setup + doctor --data + clean on a temp case
- not in scope: moving existing cases, deleting cases, domain storage, session
  log deletion
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- approver: human: bowhead
- date: 2026-10-27
- decision: approved
- conditions: approved with the FAQ 26 plan; new setups only, no forced move of
  existing cases, no case deletion command
- decision_id: D67

## Routing

- class: protected
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `bsim setup` / `bsim doctor --data` / `bsim clean`
- earliest capture layer: `setup` default resolution
