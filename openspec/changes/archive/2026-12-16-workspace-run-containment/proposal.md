# Proposal: workspace-run-containment

## Why

`BUG-805` (P1): Workspace containment checked whether a workspace directory itself was a run bundle or run set, but did not reject workspaces located *inside* an existing run bundle (`<case>/work`), nor did `importCase` / `bsim import` reject targets inside an existing run bundle or outside a workspace `runs/` run set. That allowed creating unlisted nested runs inside another case's directory.

Contract: `platform/deployment::One workspace resolver separates workspace roots from run sets` and `run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`.

## 可观察断言

- 入口: `bsim init --workspace <case>/work`, `POST /bizsim/cases/new` (`createCase`), and `bsim import <tar> <target>`.
- 看到: Nested workspaces inside any existing run bundle and `bsim import` targets inside a run bundle or outside `<workspace>/runs/` are refused before creating files.
- 反例: Reverting ancestor run-bundle checks in `workspace.ts`, `paths.ts`, and `commands/export.ts` causes `tests/cli/init-workspace.e2e.ts` and `tests/cli/archive.e2e.ts` to fail red.

## What Changes

- Add `assertNotInsideRunBundle` ancestor check in `packages/bizsim-pack/src/lib/workspace.ts` (`refuseRunSet` and `assertWorkspaceBoundary`).
- Add ancestor run-bundle containment check in `assertCaseTarget` (`packages/bizsim-pack/src/lib/paths.ts`).
- Enforce `<workspace>/runs/case-*` run-set placement + `assertWorkspace` in `importCaseCommand` (`packages/bizsim-pack/scripts/bsim/commands/export.ts`).
- 明确不做：Does not alter library `importCase` standalone temp-path tests (`tests/lib/case/case-export.spec.ts`) when not inside a run bundle.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/workspace.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/scripts/bsim/commands/export.ts`
- Compatibility: Backwards-compatible; normal workspaces and subdirectories outside run bundles stay accepted.
- Acceptance: `tests/cli/init-workspace.e2e.ts`, `tests/cli/archive.e2e.ts`, `tests/lib/case/case-export.spec.ts`

## Decomposition

- source_issue: `BUG-805-workspace-inside-case-accepted`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One containment boundary (`no nested runs inside run bundles; CLI import targets must live under a valid workspace runs/`).
- not_split_because: Shared workspace/run-bundle containment invariant.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/workspace.ts`
- seam: config
- bounded question: How are workspace selection and case import targets prevented from nesting inside an existing run bundle or landing outside a run set?
- adjacent contracts: `run/lifecycle`, `cockpit/projection`
- evidence seam: `tests/cli/init-workspace.e2e.ts`, `tests/cli/archive.e2e.ts`
- not in scope: Case write fence (`host-write-fence-completeness`)
- triggered policies: `openspec/rejected/platform.md`, `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/workspace.ts`
- discovery entry: `openspec/specs/platform/deployment/spec.md`
- earliest capture layer: `tests/cli/init-workspace.e2e.ts`
