# Proposal: fix-export-preserve-materials-manifest

## Why

Exploratory round-trip testing (`bsim ingest` → `bsim init --inbox` → `bsim export` → `bsim import`) uncovered `BUG-432` (P1): `packages/bizsim-pack/src/lib/case-export.mjs` listed `'manifest.json'` in global basename `SKIP_NAMES`, causing `collectCaseFiles` to silently drop `input/materials/manifest.json` from exported archives and break provenance preservation on imported cases.

Card: [`BUG-432-export-drops-materials-manifest`](../../../_backlog/bugs/BUG-432-export-drops-materials-manifest.md).

## 可观察断言

- 入口: `bsim export <case>` → `bsim import <archive> <target>` (`exportCase` / `importCase`).
- 看到: `input/materials/manifest.json` is hashed into the archive manifest and restored verbatim upon import, while a stray root-level `<case>/manifest.json` is still excluded so it cannot collide with the archive root `manifest.json`.
- 反例: Putting `'manifest.json'` back into basename `SKIP_NAMES` fails `exportCase and importCase preserve input/materials/manifest.json while still excluding stray root manifest.json` RED under `pnpm backlog:prove-red`.

## What Changes

- `packages/bizsim-pack/src/lib/case-export.mjs`: remove `'manifest.json'` from basename `SKIP_NAMES` and filter out only root-level `file.path === MANIFEST_NAME` from `collectCaseFiles`, keeping `MANIFEST_NAME` in `excluded` metadata.
- `tests/lib/case/case-export.spec.mjs`: add permanent regression test `exportCase and importCase preserve input/materials/manifest.json while still excluding stray root manifest.json`.
- 明确不做：changing tar archive manifest schema (`schema: 1`) or `collectCaseFiles` signature for other callers.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/lib/case/case-export.spec.mjs`, `checks/test/suite-census.json`.
- Compatibility: archive manifest format and root `manifest.json` collision guard stay identical; nested `input/materials/manifest.json` is now preserved across export/import.
- Acceptance: `BUG-432` verified RED -> GREEN via `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-432-export-drops-materials-manifest`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: solo bug fix in the case tar export/import contract family (`run/lifecycle`), independent of client UI and format-extraction clusters.
- not_split_because: single root cause, single owner file, single regression test.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-export.mjs`
- seam: protocol
- bounded question: Does excluding `manifest.json` only at archive root (`file.path !== MANIFEST_NAME`) preserve `input/materials/manifest.json` across `exportCase` and `importCase` without permitting root-manifest collisions?
- adjacent contracts: `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`.
- evidence seam: `tests/lib/case/case-export.spec.mjs`, `tests/cli/export.e2e.mjs`, `pnpm backlog:prove-red`.
- not in scope: format parsers (`BUG-430..431`) or client UI (`BUG-425..429`).
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/case-export.mjs`
- discovery entry: `bsim export` / `bsim import`
- earliest capture layer: `tests/lib/case/case-export.spec.mjs`
