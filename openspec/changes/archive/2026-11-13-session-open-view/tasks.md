# Tasks

## 1. Read-only view mode

- [x] 1.1 Red evidence: the existing foreign-owner route test returns 400, and
      the old Cases open path sends `bind` for that row, so opening a linked
      case fails. Add the route view test and the client request-mode test.
- [x] 1.2 `enterSession` takes `mode: bind|view`; the route passes the payload
      mode; `bind` keeps the owner refusal, `view` sets the working directory
      without claiming the run.
- [x] 1.3 `openSelected` passes `item.row.session === 'linked'`; `openCase`
      sends `view` for a linked row and `bind` otherwise.
- [x] 1.4 Add D125 and the cockpit delta scenario.

## 2. Verification

- [x] 2.1 `node --test tests/lib/cockpit/cockpit.test.mjs tests/lib/host/host-workspace.test.mjs tests/contracts/cockpit-client.test.mjs`
- [x] 2.2 `pnpm test` (1106 pass, 0 fail, post-archive)
- [x] 2.3 `pnpm verify:fast`
- [x] 2.4 `pnpm openspec:check`

## Delivery Record

- 外部行为: a session opens a linked case without taking its owner: the route
  accepts `mode: view`, sets the working directory, and leaves `session_id`
  unchanged; the Cases open path sends `view` for a linked row and `bind` for an
  unlinked row. A default bind still refuses a foreign owner.
- 影响面: `src/host/workspace.mjs`, `src/cockpit/routes.mjs`,
  `src/client/parts/51-surfaces-cases.js`,
  `src/client/parts/52-surfaces-actions.js`,
  `tests/lib/cockpit/cockpit.test.mjs`,
  `tests/lib/host/host-workspace.test.mjs`,
  `tests/contracts/cockpit-client.test.mjs`, `docs/decisions.md` (D125).
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/cockpit.test.mjs
  tests/lib/host/host-workspace.test.mjs
  tests/contracts/cockpit-client.test.mjs
  tests/contracts/cockpit-first-screen.test.mjs` (64 pass); `pnpm test` (1106
  pass, 0 fail, post-archive); `pnpm verify:fast` (15 gates PASS);
  `pnpm openspec:check` PASS.
- 未执行的检查: none for this change's face; the post-archive full suite
  passes.

## Deviation Register

- none: the mode is an explicit route parameter; the default bind and D122 are
  unchanged.
