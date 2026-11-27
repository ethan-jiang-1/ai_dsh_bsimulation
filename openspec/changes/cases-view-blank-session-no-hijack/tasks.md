# Tasks

## 1. Viewer retirement before new session blank reuse

- [x] 1.1 Add failing regression tests in `tests/contracts/cockpit-cases-client.spec.mjs` and `tests/lib/cockpit/cockpit.e2e.mjs` (`BUG-301`)
- [x] 1.2 Add `mode: 'retire'` to `enterSession` (`host/workspace.mjs`, `cockpit/routes.mjs`) and `installViewerReuseGuard` (`actions.mjs`, `registration.mjs`), then rebuild `client.js`
- [x] 1.3 Prove red->green via `pnpm backlog:prove-red` and update `docs/reference/spec-trace.md` on archive

## 2. Sighting

- [x] 2.1 Real entry: view `case-rich` from `Cases`, then click `New session` -> right sidebar shows no-case state and `case-rich` does not hijack the new session
- [x] 2.2 Falsifier: bypass `installViewerReuseGuard` preflight retirement; `tests/contracts/cockpit-cases-client.spec.mjs` and `prove-red` fail red

## Delivery Record

- 外部行为: 从 `Cases` 以只读预览（`mode: 'view'`）打开案件后点击 DSH「新会话」，旧的 run-bound 空白 viewer 会话会在 `createInWorkspace` 扫描前被安全归档，新建会话不再继承旧案件。
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`
- 验收面: L0, L1, L2
- 证据等级: deterministic test, accepted-contract consistency
- 实际跑了什么: `pnpm build:client && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-first-screen.spec.mjs tests/contracts/readme-facts.spec.mjs tests/lib/host/host-workspace.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs && pnpm typecheck` (116/116 PASS, typecheck PASS)
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs :: clicking New session after Cases view open does not reuse run-bound blank viewer`
- 先红检查: `node --test tests/contracts/cockpit-cases-client.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs` failed before fix (`'session-1' !== 'session-1'`, `400 !== 200`)
- 未执行的检查: 无

## Deviation Register

- none: reuses existing `/bizsim/session/enter` route to preserve 7-route contract | no deviation
