# Proposal: fix-import-symlink-workspace

## Why

The chaos & sibling differential sweep uncovered `BUG-226`: `bsim import <archive.tar> <link-ws>/runs/case-imported` succeeded (`exit 0`) and wrote into `<outside>/runs/case-imported` because `importCase` in `packages/bizsim-pack/src/lib/case-export.mjs` passed `targetAnchor: path.dirname(path.dirname(candidate))` (resolving `<link-ws>` before `assertRealPath` checked symlinks) whereas sibling commands (`adopt`, `migrate-case`, `restore`) anchor at `path.dirname(workspace)`.

Card: [`BUG-226-import-symlink-workspace`](../../../_backlog/bugs/BUG-226-import-symlink-workspace.md).

## 可观察断言

- 入口: `bsim import <archive> <workspace>/runs/<case>`.
- 看到: when `<workspace>` or `runs` is a symlink, `bsim import` refuses non-zero before creating or writing any file in the symlink target.
- 反例: anchoring `importCase` at `<workspace>` (`dirname(dirname(candidate))`) lets `<link-ws>/runs/case-imported` pass (`import refuses a symlinked workspace parent directory` fails RED).

## What Changes

- `packages/bizsim-pack/src/lib/case-export.mjs`: compute `targetAnchor` at `path.dirname(path.dirname(path.dirname(candidate)))` when `path.basename(path.dirname(candidate)) === 'runs'`, matching `adopt`, `migrate-case`, and `restore`.
- `tests/cli/export.e2e.mjs`: add permanent regression test `import refuses a symlinked workspace parent directory`.
- `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`: sync test census and re-cut pack artifacts.
- 明确不做：changing `importCase` direct non-`runs` unit-test destinations (`base/a/b/case-imported`) or modifying sibling commands (`adopt`/`migrate-case`/`restore` already anchor above `<workspace>`).

## Capabilities

### New Capabilities

- none: `run-protocol` already owns `import` and shared operation skeleton containment.

### Modified Capabilities

- `run-protocol`: refine shared operation skeleton containment so `import` targeting `<workspace>/runs/<case>` anchors at `<workspace>`'s parent and refuses a symlinked `<workspace>`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/cli/export.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: existing `import` destinations (both `<workspace>/runs/<case>` and direct non-`runs` unit targets) keep working cleanly; only symlinked `<workspace>` parents under `runs/` are now refused.
- Acceptance: `BUG-226-import-symlink-workspace` RED -> GREEN via `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-226-import-symlink-workspace`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: single-line boundary anchor bug fix (`BUG-226`) in `case-export.mjs`, independent of `adversarial-fs-matrix` (`skip_specs: true`).
- not_split_because: one root cause, one owner file, one regression test.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-export.mjs`
- seam: protocol
- bounded question: Does anchoring `importCase` at `dirname(workspace)` when importing into `<workspace>/runs/<case>` reject symlinked workspaces just like `adopt`, `migrate-case`, and `restore`?
- adjacent contracts: `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`.
- evidence seam: `tests/cli/export.e2e.mjs`, `tests/lib/case/case-export.spec.mjs`, `pnpm backlog:prove-red`.
- not in scope: `adversarial-fs-matrix` chaos test suite.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/case-export.mjs`
- discovery entry: `bsim import`
- earliest capture layer: `withCaseMove` `targetAnchor` real-path check
