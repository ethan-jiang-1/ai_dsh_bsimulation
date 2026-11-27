# Tasks

## 1. Guarded one-shot auto-open after sidebarRight adopt

- [x] 1.1 Add failing regression test in `tests/contracts/cockpit-cases-client.spec.mjs` reproducing `openTab` throwing until `adopt(sessionId)` completes (`BUG-303`)
- [x] 1.2 Add `tryAutoOpenCockpitTab` in `store.mjs` and wire bounded retry in `actions.mjs` and `ambient.mjs`, then rebuild `client.js`
- [x] 1.3 Prove red->green via `pnpm backlog:prove-red` and update `docs/reference/spec-trace.md` on archive

## 2. Sighting

- [x] 2.1 Real entry: clicking `Open` on a case card in `Cases` opens the session and expands the right sidebar to `BizSim` (`Brief`)
- [x] 2.2 Falsifier: call `markAutoOpenedSession` before `openTab` throws; regression test and `prove-red` fail red

## Delivery Record

- 外部行为: 从 `Cases` 点击「打开」切到会话页时，即使 `sidebarRight.mounted` 早于 React surface `adopt` 触发，自动展开逻辑也不会提前消费一次性标记，而是等待挂载完成后成功打开右栏 `BizSim` 简报。
- 影响面: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 验收面: L0, L1, L2
- 证据等级: deterministic test, accepted-contract consistency
- 实际跑了什么: `pnpm build:client && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-first-screen.spec.mjs tests/contracts/cockpit-surface.spec.mjs && pnpm typecheck` (78/78 PASS, typecheck PASS)
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs :: Cases open waits until sidebarRight session surface is adopted before consuming auto-open`
- 先红检查: `node --test tests/contracts/cockpit-cases-client.spec.mjs` failed before fix with `Error: sidebarRight: no session surface is mounted`
- 未执行的检查: 无

## Deviation Register

- none: scoped client auto-open lifecycle fix | no deviation
