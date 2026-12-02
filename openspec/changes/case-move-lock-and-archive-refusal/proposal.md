# Proposal: case-move-lock-and-archive-refusal

## Why

Four defects share one case-move lock and post-archive integrity contract (`run/protocol::A case move joins the writer lock`):

1. **`BUG-358`**: `case-archive.mjs::restoreCase` and `purgeCase` bypassed `withLock` even though all three move/remove operations share `case-ops.mjs::withCaseMove`, letting `restore`/`purge` move or recursively delete a bundle while a live writer holds `.bsim.lock`.
2. **`BUG-360`**: `archiveCase` removed the carried `target/.bsim.lock` sequentially after `renameDirWithRollback` rather than in a `finally` block, leaving a permanently locked archive if a rollback-failed error or post-rename step threw.
3. **`BUG-359`**: A writer (`withLock`/`readState`) or second `bsim archive` (`withCaseMove`) that lost the bundle to a concurrent archive received raw `ENOENT` or `state.json missing` instead of a readable refusal pointing to `<runs>/.archive`.
4. **`BUG-387`**: Unlocked and post-lock writers calling `writeAtomic`/`writeTransaction`/`appendContained` (`write.mjs`) unconditionally ran `fs.mkdirSync(path.dirname(target), { recursive: true })` even after `rootDir` had been archived away, recreating a partial ghost run directory that permanently blocked `bsim restore`; `trace.mjs::writeTrace` also wrote outside `withLock`.

## 可观察断言

- 入口: `bsim archive`、`bsim restore`、`bsim purge`、`bsim decide`、`bsim trace --write` 与共享写通道 `write.mjs`
- 看到: `restore`/`purge` 均在活写锁期间等待并在超预算时 fail-closed；`archive`/`restore` 即使 rename 后抛错也不在目标目录残留 `.bsim.lock`；对已归档路径的后发写入或重复归档给出指向 `.archive` 的可读拒绝而非裸 `ENOENT`；且绝不重建幽灵目录阻塞后续 `bsim restore`
- 反例: 撤回 `withCaseMove` 的 `lockSource`、`archiveCase` 的 `finally` 删锁、`archivedReplacementHint` 或 `write.mjs::assertExistingRootDir`，4 张卡各自的永久回归测试均立即变红

## What Changes

- Add `lockSource` support to `packages/bizsim-pack/src/lib/case-ops.mjs::withCaseMove` and enable `lockSource: true` across `archiveCase`, `restoreCase`, and `purgeCase` in `packages/bizsim-pack/src/lib/case-archive.mjs`.
- Move carried-lock cleanup (`removeCarriedLock(target)`) into `finally` in both `archiveCase` and `restoreCase`, and expose an optional `deps` seam on `archiveCase` for deterministic post-rename fault injection.
- Add single-owner `archivedReplacementHint(caseDir)` in `packages/bizsim-pack/src/lib/paths.mjs` and wire it into `state.mjs` (`readState`, `withLock`), `case-ops.mjs` (`withCaseMove`), and `write.mjs` (`assertExistingRootDir`).
- Guard `writeAtomic`, `writeTransaction`, and `appendContained` in `packages/bizsim-pack/src/lib/write.mjs` with `assertExistingRootDir` so missing/archived case roots are never recreated as ghost directories, and wrap `trace.mjs::writeTrace` in `withLock`.
- Update `openspec/specs/run/protocol/spec.md` (`A case move joins the writer lock`), add per-card regression tests in `tests/cli/concurrency.e2e.mjs` and `tests/lib/case/case-archive.spec.mjs`, and refresh `checks/test/suite-census.json`.
- 明确不做：不改 `vendor/dsh`；不触碰 CLI 命令内部 TOCTOU（`research`/`advance`/`accept-pack`/`block`，留给紧随的 C1c 簇）；不改 `adopt`/`export` 复制过滤器（C1d 簇）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/protocol`: expand `A case move joins the writer lock` from `archive` to `archive`/`restore`/`purge`, exception-safe carried-lock cleanup, readable `.archive` refusal, and ghost-directory prevention

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/state.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/src/lib/write.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `tests/cli/concurrency.e2e.mjs`, `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: preserves never-existed path `not found`/`state.json missing` errors, sequential `archive`/`restore`/`purge`, and in-case subdirectory creation on live bundles
- Acceptance: `tests/cli/concurrency.e2e.mjs`, `tests/lib/case/case-archive.spec.mjs`, `tests/lib/run/{paths,lock-internals}.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`, `pnpm backlog:prove-red` on all 4 cards, `pnpm verify:fast`

## Decomposition

- source_issue: `BUG-358-restore-purge-bypass-writer-lock`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-359-concurrent-archive-failure-text-unreadable`, `BUG-360-archive-carried-lock-removal-not-exception-safe`, `BUG-387-archive-ghost-dir-from-unlocked-and-postlock-writers`
- why_this_many: one contract family (`run/protocol::A case move joins the writer lock` across move locking, exception-safe lock cleanup, archive-loss refusal, and ghost-dir prevention); 4 cards, one landing.
- not_split_because: all four symptoms share the exact `withCaseMove` / `archive` / `archivedReplacementHint` / `write.mjs` lifecycle boundary.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/src/lib/write.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`
- seam: protocol
- bounded question: How do `archive`/`restore`/`purge` share the writer lock skeleton, clean carried locks on exception paths, and keep late writers from emitting raw `ENOENT` or recreating ghost directories?
- adjacent contracts: `run/protocol::state.json has one atomic writer with bounded lock wait`, `run/lifecycle::Archive, restore, and purge are explicit real-directory operations`
- evidence seam: `tests/cli/concurrency.e2e.mjs` + `tests/lib/case/case-archive.spec.mjs`
- not in scope: CLI command TOCTOU (`BUG-384`/`386`/`388`/`389`); `adopt`/`export` lock-file filter (`BUG-390`/`391`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/{case-ops,case-archive,write,paths}.mjs`
- discovery entry: `tests/cli/concurrency.e2e.mjs` & `tests/lib/case/case-archive.spec.mjs`
- earliest capture layer: `tests/lib/case/` (spec lane) + `tests/cli/concurrency.e2e.mjs` (CLI concurrency e2e)
