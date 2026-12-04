# Proposal: fix-case-io-containment-and-transfer

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

`assertContainedPath` (`packages/bizsim-pack/src/lib/paths.mjs`) normalized `\` to `path.sep` on POSIX (allowing literal `a\b.md` escape symlinks) and skipped `walkContainedSegments` / symlink checks for external absolute symlinks pointing into the case (`BUG-529`); `copyCaseInto` (`case-adopt.mjs` + `case-ops.mjs`) excluded `manifest.json` by basename at all depths instead of only at the case root, dropping `input/materials/manifest.json` (`BUG-524`); and `readTar` (`case-tar.mjs`) only checked case-sensitive duplicates, allowing `STATE.JSON` to overwrite validated `state.json` on case-insensitive filesystems during `importCase` (`BUG-527`).

## 可观察断言

- 入口: Case I/O containment (`assertContainedPath`, `writeAtomic`, `readTextResult`), `bsim adopt`, and `bsim import` (`readTar`/`importCase`).
- 看到: POSIX backslash symlinks and external symlinks into a case fail with `G17`/`G18`; `copyCaseInto` (`bsim adopt`) preserves `input/materials/manifest.json` while excluding root `manifest.json`; and `readTar`/`importCase` reject case-insensitive archive collisions (`STATE.JSON` vs `state.json`).
- 反例: Reverting `paths.mjs`, `case-adopt.mjs`/`case-ops.mjs`, or `case-tar.mjs` causes the corresponding regression tests in `paths.spec.mjs`, `adopt.spec.mjs`, and `case-export.spec.mjs` to fail red.

## What Changes

- Preserve literal `\` on POSIX in `uncollapsedRelative` and fail closed on `rawRel === null` in `assertContainedPath` (`G18` when `rejectSymlinks` crosses an external symlink into root, else `G17`).
- Add `excludedRel` path-relative filtering to `countRegularTree` and `copyCaseFiltered` (`case-ops.mjs`), keeping `manifest.json` root-only in `case-adopt.mjs`.
- Reject case-insensitive duplicate entry paths (`seenLower`) in `readTar` (`case-tar.mjs`).
- 明确不做：Does not relax `.bsim.lock`, `node_modules`, or `.git` exclusions across `adopt`/`export`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/case-adopt.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-tar.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible for all valid cases and archives.
- Acceptance: `tests/lib/run/paths.spec.mjs`, `tests/lib/case/*.spec.mjs`, `tests/cli/{adopt,export}.e2e.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-529-paths-g18-backslash-and-external-symlink-bypass`
- change_count: 1
- this_change: `fix-case-io-containment-and-transfer`
- carried_issues: `BUG-524-adopt-drops-materials-manifest`, `BUG-527-import-case-case-insensitive-collision`
- why_this_many: All three bugs share `run/lifecycle` case-boundary containment, tree filtering, and archive transfer integrity.
- not_split_because: Clustered into one `run/lifecycle` containment and case transfer hardening change.
- landing_order: Single cluster landing across `paths.mjs`, `case-adopt.mjs`/`case-ops.mjs`, and `case-tar.mjs`.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/case-adopt.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-tar.mjs`
- seam: gate
- bounded question: Do contained path traversal, adopt tree copy, and tar import enforce symlink containment, root-only manifest exclusion, and case-insensitive uniqueness?
- adjacent contracts: `run/lifecycle`
- evidence seam: `tests/lib/run/paths.spec.mjs`, `tests/lib/case/adopt.spec.mjs`, `tests/lib/case/case-export.spec.mjs`
- not in scope: `exportCase` (`BUG-524` already fixed on `export.spec.mjs` earlier)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/{paths,case-adopt,case-ops,case-tar}.mjs`
- discovery entry: case I/O channel, `bsim adopt`, `bsim import`
- earliest capture layer: L0 (`tests/lib/run/paths.spec.mjs`, `tests/lib/case/adopt.spec.mjs`, `tests/lib/case/case-export.spec.mjs`)
