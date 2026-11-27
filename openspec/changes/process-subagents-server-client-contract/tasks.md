# Tasks

## 1. Implementation

- [x] 1.1 Write failing RED end-to-end test `buildProcessDetail and ProcessTab share the exact subagents contract shape` in `tests/contracts/cockpit-documents.spec.mjs`.
- [x] 1.2 Add `listChildSubagents` + `mode` metadata extraction in `packages/bizsim-pack/src/lib/session-log.mjs`, wire `subagents` in `buildProcessDetail` (`packages/bizsim-pack/src/cockpit/process.mjs`), simplify `collectSubagents` (`packages/bizsim-pack/src/client/surfaces/process.mjs`), and rebuild `client.js`.
- [x] 1.3 Verify GREEN across `cockpit-documents.spec.mjs`, `cockpit-client.spec.mjs`, `cockpit-process.spec.mjs`, `reachability.spec.mjs`, run `pnpm backlog:prove-red`, and archive cleanly.

## 2. Sighting

- [x] 2.1 Real entry: `buildProcessDetail` output for a case with child subagent logs passes directly into `processDocument` and renders working `dsh-resource://subagentchat/session/...` buttons.
- [x] 2.2 Falsifier: revert `process.mjs` / `session-log.mjs` / `surfaces/process.mjs` / `client.js` and re-run `cockpit-documents.spec.mjs`; test fails RED.

## Delivery Record

- 外部行为: `buildProcessDetail` emits `subagents` derived from child subagent session logs (and optional `state.subagents`), aligned 1:1 with `ProcessTab`.
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-documents.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-documents.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/lib/cockpit/reachability.spec.mjs` (106/106 pass)
- 证据坐标: `tests/contracts/cockpit-documents.spec.mjs` (`buildProcessDetail and ProcessTab share the exact subagents contract shape`)
- 先红检查: confirmed RED (`AssertionError`: `undefined` vs `[{ sessionId: 'session-sub-1', mode: 'one-shot', role: 'market-analyst' }]`)
- 未执行的检查: none

## Deviation Register

- none: matches Step 6 plan
