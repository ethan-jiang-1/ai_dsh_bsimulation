# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `openCase and createNewCase fall back to HTTP status when error response body is not JSON` in `tests/contracts/cockpit-client.spec.mjs` and observe RED
- [x] 1.2 Add `readHttpError(response)` helper in `packages/bizsim-pack/src/client/surfaces/actions.mjs` across `openCase` and `createNewCase`, then rebuild `packages/bizsim-pack/src/client/client.js`
- [x] 1.3 Update `checks/test/suite-census.json`, run `pnpm backlog:prove-red BUG-247-client-actions-crash-json-on-http-error-body`, and re-cut `0.5.6`

## 2. Sighting

- [x] 2.1 Real entry: `createNewCase` and `openCase` against a non-JSON 502 error response
- [x] 2.2 Falsifier: reverse patch in `BUG-247` causes `tests/contracts/cockpit-client.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `openCase` 与 `createNewCase` 遇非 JSON HTTP 错误体（如 502 HTML/空响应）时降级抛出 `Error('HTTP <status>')` 而非原始 `SyntaxError`
- 影响面: `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `node --test tests/contracts/cockpit-client.spec.mjs tests/lib/cockpit/*.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-247-client-actions-crash-json-on-http-error-body`
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: `openCase and createNewCase fall back to HTTP status when error response body is not JSON`
- 先红检查: `node --test --test-name-pattern="openCase and createNewCase fall back to HTTP status when error response body is not JSON" tests/contracts/cockpit-client.spec.mjs` -> FAIL (`SyntaxError: Unexpected token < in JSON`)
- 未执行的检查: none

## Deviation Register

- none: scoped to `BUG-247` in `packages/bizsim-pack/src/client/surfaces/actions.mjs` and compiled `client.js`
