# Proposal: dev-product-parity

## Why

Development installs the pack the way a user does (`dsh plugin add`), but four
mechanism points still differ and none of them is written down, so a green dev run
does not imply a green user run: the install shape (`link:` exposes the checkout
including its `node_modules`), the runtime and home (vendored source under
`runtime/harness-home`), the rebuild habit (`rm -rf` instead of `plugin
add/remove` plus restart), and the `--dsh` wrapper passed to `bsim setup`.

One of those differences is also a defect. Every run ships two resolvers — the
POSIX `bin/bsim` shell wrapper and the cross-platform `bin/bsim.mjs` behind
`bin/bsim.cmd` — and they disagree about precedence: the shell tries `PATH`
before the repository fallback, the `.mjs` tries the repository first. Measured in
this checkout, with a `bsim` on `PATH` and the run inside the repository, the
shell ran the `PATH` binary and `node bin/bsim.mjs` ran the repository pack. The
same run therefore uses a different pack on Windows than on macOS, silently.

## What Changes

- Both resolvers try `BSIM_PACK`, then `PATH`, then the repository fallback, and
  `--which` prints one line naming the branch and the resolved CLI; the pack CLI
  answers the same line with `branch=DIRECT`.
- `dev/README.md` gains a parity table (mechanism point / same shape? / allowed
  difference / evidence) covering the six observed points, and a `dev-parity`
  gate keeps the table present, non-empty, and consistent with the documents.
- `62-plugin-authoring` and `64-repo-hygiene` say what a dev result does and does
  not prove.
- 明确不做：removing the runtime/home difference (isolation requires it), stopping
  `link:` installs, changing the repository fallback's existence (67 records it as
  a deliberate exception), or rewriting existing runs' copies of the resolver.

## Capabilities

### New Capabilities

- none: `deployment` owns the run-local CLI and `distribution` owns the shipped
  surface; this lands in `deployment`.

### Modified Capabilities

- `deployment`: the two run-local resolvers share one precedence and report their
  branch.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/init.mjs` (generated shell wrapper),
  `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`,
  `packages/bizsim-pack/scripts/bsim/cli.mjs` (`--which`),
  `dev/README.md`, new `checks/gates/dev-parity.mjs`,
  `checks/gates/index.mjs`, `docs/guides/62-plugin-authoring.md`,
  `docs/guides/64-repo-hygiene.md`, `docs/spec-trace.md`,
  new `tests/cli/resolver.test.mjs`.
- Compatibility: a new run gets the agreed precedence; an existing run keeps its
  old copy until it is re-initialised, and `--which` on an old copy reports
  nothing (documented). No run data changes.
- Acceptance: both resolvers name the same branch under `PATH`, `BSIM_PACK`, and
  fallback conditions; `dev-parity` is green and fails when the table loses a row
  or guide 62 goes back to leading with `link:`.

## Decomposition

- source_issue: `2026-11-02-dev-product-parity`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one observable behaviour (resolver precedence plus its branch
  report); the parity table, gate, and documents are the evidence for it.
- not_split_because: a table without a gate is a self-description and a gate
  without a table has nothing to check; the resolver fix is the only thing the
  table can point at today as "fixed".
- landing_order: dev-product-parity

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md` (run-local CLI)
- seam: distribution
- bounded question: does a dev result predict a user result, and where the answer
  is no, is that written down and gated?
- adjacent contracts: `distribution` (install shapes), `host-boundary` (the pack
  stays a guest)
- evidence seam: `tests/cli/resolver.test.mjs` (both resolvers, three branches),
  `dev-parity` gate
- not in scope: removing allowed differences, existing-run migration
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `dev/README.md`
- earliest capture layer: `bsim --which` output and the parity table
