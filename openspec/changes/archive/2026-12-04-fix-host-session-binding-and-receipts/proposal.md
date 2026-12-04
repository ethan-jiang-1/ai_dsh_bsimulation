# Proposal: fix-host-session-binding-and-receipts

## Why

Two host-side session-resolution defects share the `platform/host-boundary` contract:
1. After a DSH host restart (before the user triggers a new turn), `ctx.agents.get(sessionId)` returns `undefined`. `bindRoute`, `casesRoute`, and `enterSession` only inspect `agents.get(sessionId)` without falling back to `ctx.sessionQuery.observeSession(sessionId)`, so reopened persisted historical sessions in multi-case workspaces return `no-run`, `currentRun: null`, and `HTTP 400`, breaking Decision Studio and Cases restoration (`BUG-458`, P0).
2. `recordPresentEvent` (`src/host/receipts.mjs`) passes relative `deliverables/presented` paths directly to `findCaseRootForFile` and `makePresentReceipt`, resolving against `process.cwd()` instead of the session's `workingDirectory` / `header.cwd` / bound run and silently dropping `logs/present.jsonl` receipts (`BUG-468`).

## 可观察断言

- 入口: `GET /bizsim/projection?session=<id>`、`POST /bizsim/cases`、`POST /bizsim/session/enter` 与 `session/event` (`deliverables/presented`)
- 看到: Reopened dormant sessions without a live in-memory agent resolve their persisted case binding/ownership across `/bizsim/projection`, `/bizsim/cases`, and `/bizsim/session/enter` via `sessionQuery.observeSession`; `recordPresentEvent` stamps relative `deliverables/FINAL.md` receipts using session `workingDirectory` / `header.cwd`.
- 反例: removing the `sessionQuery` fallback in `host/workspace.mjs` + `cockpit/routes.mjs` or removing session-dir resolution in `host/receipts.mjs` makes the respective host tests fail red.

## What Changes

- Add shared `resolveSessionRun(ctx, sessionId, { allowSingle })` + persisted dormant-session support in `enterSession` inside `packages/bizsim-pack/src/host/workspace.mjs` (always disposing `observeSession` handles).
- Wire `bindRoute` (fast synchronous path when live `agent` exists; async `sessionQuery` fallback when dormant) and `casesRoute` (`currentRun`) in `packages/bizsim-pack/src/cockpit/routes.mjs` through `resolveSessionRun`.
- Resolve relative `deliverables/presented` paths against `workingDirectory.get(session)`, `session.header.cwd`, and owned/single run inside `packages/bizsim-pack/src/host/receipts.mjs` (`installPresentReceipts` forwarding `ctx`'s `workingDirectory`).
- Add regression tests in `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`, and `tests/lib/cockpit/` (or `host-workspace.spec.mjs`).
- 明确不做：不改变无绑定空白会话的 `no-run` 判定，不改变已有他人占用的互斥拒绝，不改变 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/host/receipts.mjs`
- Compatibility: synchronous `bindRoute` call path preserved whenever live `agent` is present; async fallback only runs for dormant persisted sessions.
- Acceptance: `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-458-persisted-linked-session-loses-case-after-restart`
- change_count: 1
- this_change: none
- carried_issues: `BUG-468-present-receipts-drop-relative-file-paths`
- why_this_many: Both bugs belong to the `platform/host-boundary` session directory / run binding resolution seam across `host/workspace.mjs`, `cockpit/routes.mjs`, and `host/receipts.mjs`.
- not_split_because: They share the host session working-directory/cwd fallback contract between DSH `agents`/`workingDirectory`/`sessionQuery` and BizSim case binding & receipt stamping.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/workspace.mjs`
- seam: protocol
- bounded question: Do host projections, session enter, and present receipts still resolve the session's bound/owned run via persisted DSH metadata and session cwd?
- adjacent contracts: `packages/bizsim-pack/src/lib/present-receipt.mjs`, `cockpit/projection::Single host projection store stays read-only and race-safe`
- evidence seam: `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`
- not in scope: cockpit UI client components, non-host gates
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/platform/host-boundary/spec.md`
- discovery entry: `packages/bizsim-pack/src/host/workspace.mjs`
- earliest capture layer: `tests/lib/host/host-workspace.spec.mjs`
