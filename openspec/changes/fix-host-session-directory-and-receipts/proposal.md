# Proposal: fix-host-session-directory-and-receipts

## Why

Three host-boundary session and receipt defects violate the `platform/host-boundary` contract:
1. `sessionDirectoryOf` (`packages/bizsim-pack/src/index.js`) returns `workingDirectory.get(session)` verbatim before checking whether it is a valid run directory, so when DSH initializes `workingDirectory` at the project workspace `<ws>`, `tools/pre-execute` egress fences, `user-questions/request` headless HITL, and runtime tool observation all receive `<ws>` instead of the session's owned run (`BUG-477`, P0).
2. `enterSession` (`packages/bizsim-pack/src/host/workspace.mjs`) treats `mode === 'bind' && check.owner === sessionId` as already bound on dormant sessions even when `persistedBound` points to a different run, and returns `persistedBound` instead of refusing (`BUG-509`, P1).
3. `recordPresentEvent` (`packages/bizsim-pack/src/host/receipts.mjs`) calls `readState` and `makePresentReceipt` outside the per-entry `try/catch`, letting one invalid `seq` or corrupt case abort receipts for remaining valid files (`BUG-490`, P2).

## 可观察断言

- 入口: `sessionDirectoryOf(ctx, agent)`, `enterSession(ctx, { sessionId, run, mode })`, and `recordPresentEvent({ session, event, onSkip })`
- 看到: `sessionDirectoryOf` ignores non-run workspace directories and resolves the session's owned/single run; dormant `enterSession` refuses mismatched `persistedBound` runs; `recordPresentEvent` skips per-entry `readState`/`makePresentReceipt` errors via `onSkip` and writes remaining receipts.
- 反例: restoring the early `service.get(session)` return in `src/index.js`, omitting `persistedCanon === null` in `host/workspace.mjs`, or moving `readState`/`makePresentReceipt` outside `try` in `host/receipts.mjs` makes `host-directory.spec.mjs`, `host-workspace.spec.mjs`, and `host-receipt.spec.mjs` fail red.

## What Changes

- Remove the unvalidated `workingDirectory.get(session)` shortcut in `packages/bizsim-pack/src/index.js::sessionDirectoryOf` so all session directory resolution flows through the single owner `resolveRunForSession`.
- Require `persistedCanon === null` when falling back to `mode === 'bind' && check.owner === sessionId` on dormant sessions in `packages/bizsim-pack/src/host/workspace.mjs::enterSession`.
- Move `readState` and `makePresentReceipt` inside the per-entry `try/catch` in `packages/bizsim-pack/src/host/receipts.mjs::recordPresentEvent`.
- Update `tests/lib/host/host-directory.spec.mjs` (replacing synthetic non-run `/service/run` fixture with real run fixture + workspace bypass regression), `tests/lib/host/host-workspace.spec.mjs`, and `tests/lib/host/host-receipt.spec.mjs`.
- 明确不做：不修改 `vendor/dsh/`，不改变合法 run 目录绑定的快速路径，不改变 `resolveRunForSession` 对多案件未绑定工作区返回 `null` 的语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/receipts.mjs`
- Compatibility: backward-compatible with real run bundles; non-run `workingDirectory` values no longer bypass egress/HITL/trace checks.
- Acceptance: `tests/lib/host/host-directory.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-477-session-directory-returns-workspace-bypassing-egress-and-hitl`
- change_count: 1
- this_change: none
- carried_issues: `BUG-509-dormant-enter-session-returns-wrong-persisted-bound-run`, `BUG-490-receipts-abort-remaining-files-on-invalid-seq-or-entry`
- why_this_many: All three share the `platform/host-boundary` session-to-run resolution & host event boundary contract (`src/index.js`, `host/workspace.mjs`, `host/receipts.mjs`).
- not_split_because: They govern one cohesive host session directory / binding / receipt-isolation boundary without requiring any spec delta.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/index.js`
- seam: protocol
- bounded question: Do host session hooks strictly resolve verified runs and isolate per-file receipt errors?
- adjacent contracts: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/hitl/answers.mjs`
- evidence seam: `tests/lib/host/host-directory.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`
- not in scope: `Config` schema validation, `credentials.mjs`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/platform/host-boundary/spec.md`
- discovery entry: `packages/bizsim-pack/src/index.js`
- earliest capture layer: `tests/lib/host/host-directory.spec.mjs`
