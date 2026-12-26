# Proposal: prove-red-dom-replay-client-rebuild

## Why

When `pnpm backlog:prove-red` runs a `dom-replay` regression whose reverse patch modifies `packages/bizsim-pack/src/**` or `tools/build/client.ts`, `linkWorktreeSupport` symlinks the main tree's prebuilt `packages/bizsim-pack/lib/` into the throwaway worktree. `probes/e2e/dom-replay.ts` then boots HEAD's stale `lib/client.js` instead of the reverted client code.

## 可观察断言

- 入口: `proveRed(root, id)` (`tools/backlog/prove-red.ts`)
- 看到: When a `dom-replay` reverse patch touches `packages/bizsim-pack/src/**` or `tools/build/client.ts`, `proveRed` copies `lib/` into the worktree, rebuilds `lib/client.js` via `tools/build/client.ts --root <worktree>`, observes RED on the reverted bundle and GREEN on HEAD, and leaves the main tree's `packages/bizsim-pack/lib/client.js` untouched.
- 反例: Without copying `lib/` and rebuilding in the worktree, the `dom-replay` probe reads the stale symlinked `lib/client.js` from HEAD and stays green on the reverted source.

## What Changes

- Export `touchesClientBundle(touched)` in `tools/backlog/prove-red.ts`.
- Extend `linkWorktreeSupport` to copy `packages/bizsim-pack/lib/` as a real directory when `rebuildClientBundle` is true, preserving sibling `lib/` artifacts while isolating `client.js` writes to the worktree.
- Run `tsx tools/build/client.ts --root <worktree>` (preferring the worktree's build script, falling back to the main checkout's copy) after `git apply` when `runner.needsClientBundle === true && touchesClientBundle(target.touched)`.
- Add permanent regression test in `tests/checks/backlog/prove-red.test.ts`.
- 明确不做：不修改 `tools/build/client.ts`（已支持 `--root <dir>`），不改变 Vitest 单卡/批量证明路径，不改动 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/backlog/prove-red.ts`, `tests/checks/backlog/prove-red.test.ts`
- Compatibility: Non-client `dom-replay` reverse patches continue symlinking `lib/` read-only; Vitest regressions remain unchanged.
- Acceptance: `pnpm exec vitest run tests/checks/backlog/prove-red.test.ts` + `pnpm test:checks`.

## Decomposition

- source_issue: `BUG-1207-prove-red-dom-replay-stale-client-bundle`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single self-contained toolchain defect in `tools/backlog/prove-red.ts`.
- not_split_because: One function and one test file cover the entire fix.
- landing_order: 1/1

## Change Focus

- primary owner: `tools/backlog/prove-red.ts`
- seam: tooling
- bounded question: Does `prove-red` rebuild `lib/client.js` inside the detached worktree when a `dom-replay` reverse patch modifies client source or the client bundler?
- adjacent contracts: `tools/build/client.ts` (`--root`), `R-061` (worktree isolation)
- evidence seam: `tests/checks/backlog/prove-red.test.ts`
- not in scope: `proveRedBatch` open-handle exit, `dom-replay.ts` assertions, `packages/bizsim-pack/`
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/backlog/prove-red.ts`
- discovery entry: `pnpm backlog:prove-red`
- earliest capture layer: `tests/checks/backlog/prove-red.test.ts`
