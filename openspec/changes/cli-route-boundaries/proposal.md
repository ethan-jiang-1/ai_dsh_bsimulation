# Proposal: cli-route-boundaries

## Why

Seven read/write boundaries accept an input that is not the one they describe:

- `bsim export --out` realpaths the target for its containment check, so a symlink inside
  the case that resolves outside passes and the tar is written to the link's lexical path
  (inside the case) (BUG-168).
- `bsim adopt` with no `<caseDir>` resolves the cwd; `--move` then deletes the run it was
  run inside (BUG-169), and the flag parser gives the boolean `--move` the next positional
  (BUG-170).
- `bsim list`/`index --workspace <run>` accept a run bundle and write `<run>/runs/INDEX.md`
  (BUG-171); a valueless `--workspace` falls through to an ancestor (BUG-172).
- `bsim purge` deletes the archived case before appending its audit row; a failed audit
  loses the case and leaves the sidecar (BUG-173).
- `/bizsim/final` follows a symlinked FINAL outside the case and answers POST/HEAD
  (BUG-174).

Cards: [`BUG-168`](../../../_backlog/bugs/BUG-168-export-out-symlink-bypass.md) (primary),
[`BUG-169`](../../../_backlog/bugs/BUG-169-adopt-no-positional-cwd-move.md),
[`BUG-170`](../../../_backlog/bugs/BUG-170-boolean-flag-eats-positional.md),
[`BUG-171`](../../../_backlog/bugs/BUG-171-index-workspace-run-dir.md),
[`BUG-172`](../../../_backlog/bugs/BUG-172-valueless-workspace-ignored.md),
[`BUG-173`](../../../_backlog/bugs/BUG-173-purge-deletes-before-audit.md),
[`BUG-174`](../../../_backlog/bugs/BUG-174-final-symlink-outside-case.md).

## 可观察断言

- 入口: `bsim export|adopt|list|index|purge` and the `/bizsim/final` handler.
- 看到: the symlink `--out` is refused with the outside file untouched; adopt without a
  case dir exits 2 with the source intact; `--move <case>` moves the named case; list/index
  refuse a run bundle without writing; a valueless `--workspace` is a usage error; a failed
  purge audit leaves the case; the FINAL route refuses a symlink and non-GET methods.
- 反例: restore any one guard; its named regression goes red.

## What Changes

- `src/lib/case-export.mjs`: lexical `--out` containment + a symlink target is refused.
- `scripts/bsim/args.mjs`: known boolean flags never consume the next token.
- `scripts/bsim/commands/adopt.mjs`: a missing `<caseDir>` is a usage error.
- `scripts/bsim/commands/runs.mjs`: a valueless `--workspace` is a usage error.
- `src/lib/workspace.mjs`: a run bundle is refused as a workspace.
- `src/lib/case-archive.mjs`: purge audits before deleting.
- `src/cockpit/routes.mjs`: FINAL is GET-only and a regular file inside the case.
- 明确不做：changing the CLI surface, the tar format, the archive layout, or the routes'
  other methods.

## Capabilities

### New Capabilities

- none: it hardens existing boundaries.

### Modified Capabilities

- `deployment`: the workspace resolver refuses a run bundle and a valueless flag; a command
  validates its flags/paths before acting; a purge audits before deleting.
- `run-protocol`: the export target is judged lexically and a symlink is refused.
- `cockpit`: the FINAL read route is a GET of a regular file inside the case.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/{case-export,case-archive,workspace}.mjs`,
  `packages/bizsim-pack/scripts/bsim/{args.mjs,commands/{adopt,runs}.mjs}`,
  `packages/bizsim-pack/src/cockpit/routes.mjs`, `tests/lib/case/{case-export,case-archive}.spec.mjs`,
  `tests/cli/{adopt,commands-errors,runs}.e2e.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: a normal export target, a case dir passed to adopt, a valued `--workspace`,
  and a regular FINAL behave as before; a purge with a healthy audit is unchanged.
- Acceptance: the seven regressions red before the change and green after; the two lanes,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-168-export-out-symlink-bypass`
- change_count: 1
- this_change: none
- carried_issues: `BUG-169-adopt-no-positional-cwd-move`,
  `BUG-170-boolean-flag-eats-positional`, `BUG-171-index-workspace-run-dir`,
  `BUG-172-valueless-workspace-ignored`, `BUG-173-purge-deletes-before-audit`,
  `BUG-174-final-symlink-outside-case`
- why_this_many: one "validate the boundary before you act" rule over the CLI and its routes.
- not_split_because: the args/workspace/route guards share the same refusal contract and
  the same lane.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the target/workspace/argument guards
- seam: protocol
- bounded question: Which path does the command actually touch?
- adjacent contracts: the workspace resolver, the flag parser, the FINAL route.
- evidence seam: the CLI e2e suites, the case specs, and the route handler.
- not in scope: new flags, format changes, or other methods.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `args.mjs`/`workspace.mjs`/`case-export.mjs`/`case-archive.mjs`/`routes.mjs`
- discovery entry: the CLI and the cockpit routes
- earliest capture layer: the boundary check
