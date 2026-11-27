# Tasks

## 1. Implementation

- [x] 1.1 Update stale `{ cwd }` / synchronous `openTab` unit expectations in `tests/contracts/cockpit-client.spec.mjs` and add the failing RED regression test `openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session`.
- [x] 1.2 Update `openCase` and `activateCaseSession` in `packages/bizsim-pack/src/client/surfaces/actions.mjs` to pass `workspaceId` when known and defer `markAutoOpenedSession` / `sidebarRight.openTab` until `sidebarRight.mounted` matches `sessionId`, then rebuild `client.js`.
- [x] 1.3 Verify GREEN across `cockpit-client.spec.mjs` and `pnpm typecheck`, run `pnpm backlog:prove-red`, and archive cleanly.

## 2. Sighting

- [x] 2.1 Real entry: clicking `Open` on an unlinked or stale-`session_id` case from `Cases` opens inside the workspace and auto-expands `BizSim` once the session mounts.
- [x] 2.2 Falsifier: revert `actions.mjs` + `client.js` and re-run `cockpit-client.spec.mjs`; regression test fails RED.

## Delivery Record

- 外部行为: `openCase` creates viewer sessions with `workspaceId` when known and waits for `sidebarRight.mounted === sessionId` before consuming one-shot auto-open.
- 影响面: `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `node --test tests/contracts/cockpit-client.spec.mjs` (57/57 pass)
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` (`openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session`)
- 先红检查: confirmed RED (`AssertionError`: `{ cwd: '/ws', agentPreset: 'lead' }` vs `{ workspaceId: 'w1', agentPreset: 'lead' }`)
- 未执行的检查: none

## Deviation Register

- none: matches revised Step 3 plan (Option A)
