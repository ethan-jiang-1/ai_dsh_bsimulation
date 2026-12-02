# Proposal: cockpit-connection-strict-proxy

## Why

Commit `35f39b94` (`cockpit-route-authorization`) added `callerRefusal(ctx, req)` in `packages/bizsim-pack/src/cockpit/routes.mjs` to check `ctx.connection.requestRejection(req)` on the four `/bizsim/*` write routes, but read `ctx?.connection` before `ctx.get('connection')`. In the real DSH Web host, `apply(ctx)` mounts routes under `ctx.inject(['webServer'], ...)` so `ctx` is a strict Cordis proxy (`ReflectService.handler`) without `'connection'` injected; reading `ctx?.connection` throws `Error: cannot get property "connection" without inject` synchronously before reaching `ctx.get('connection')`, causing all four write routes (`POST /bizsim/run-settings`, `POST /bizsim/cases/new`, `POST /bizsim/workspace/default`, `POST /bizsim/session/enter`) to return empty `HTTP 400` in production (`BUG-368`).

## 可观察断言

- 入口: 真实 DSH Web 宿主（或经真实 Cordis `Loader` 挂载的 `webServer` + `connection` 宿主）上的 4 条 `/bizsim/*` 写路由（`POST /bizsim/run-settings`、`POST /bizsim/cases/new`、`POST /bizsim/workspace/default`、`POST /bizsim/session/enter`）
- 看到: 经宿主认证的调用方在真实 Cordis 严格代理上全部返回 200/201 并落盘生效；未认证调用方或无 `connection` 服务的 `webServer`-only 组合均 fail-closed 返回 `401` JSON，绝不抛 `cannot get property "connection" without inject`
- 反例: 将 `packages/bizsim-pack/src/cockpit/routes.mjs::callerRefusal` 恢复为先读 `ctx?.connection` 再 `ctx.get('connection')`，`tests/contracts/dsh-loader-composition.spec.mjs :: real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy` 立即因 `cannot get property "connection" without inject` 变红

## What Changes

- Reorder `callerRefusal` in `packages/bizsim-pack/src/cockpit/routes.mjs` to query `ctx.get('connection')` first (Cordis's public API for reading an active service without requiring `inject`) and wrap the legacy fake-object fallback `ctx?.connection` in a `try/catch` that fails closed as `undefined` (401) on a strict proxy when no `connection` service is provided.
- Add a real Cordis `Context` + `Loader` regression test in `tests/contracts/dsh-loader-composition.spec.mjs` exercising all four write routes for authenticated (`200/201`), unauthenticated (`401`), and `webServer`-only (`401` without throwing) compositions.
- Refresh `checks/test/suite-census.json`.
- 明确不做：不改 `index.js` 的 `ctx.inject(['webServer'], ...)` 依赖列表（保留 `webServer`-only 组合能挂载 8 条路由与读路由的契约）；不改 `vendor/dsh`；不触碰 `BUG-398` 或 `BUG-376/378`。

## Capabilities

### New Capabilities

- none: conforms to existing `cockpit/projection::Write routes require the host's authenticated caller`

### Modified Capabilities

- none: contract-conforming bug fix (`x-conforms-to: cockpit/projection::Write routes require the host's authenticated caller`)

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: fixes production P0 regression on strict Cordis proxy; preserves `webServer`-only route mounting (`dsh-plugin-lifecycle.spec.mjs`) and plain-object unit test fakes (`routes-adversarial.spec.mjs`)
- Acceptance: `tests/contracts/dsh-loader-composition.spec.mjs`, `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/contracts/dsh-plugin-lifecycle.spec.mjs`, `pnpm backlog:prove-red BUG-368-write-routes-400-uninjected-connection`, `pnpm verify:fast`

## Decomposition

- source_issue: `BUG-368-write-routes-400-uninjected-connection`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: single regression on one helper (`callerRefusal`) violating `cockpit/projection::Write routes require the host's authenticated caller`.
- not_split_because: one 10-line helper fix and one real-Loader regression test.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: protocol
- bounded question: How does `callerRefusal` read DSH's `connection` service on a strict Cordis proxy without breaking `webServer`-only compositions or plain test fakes?
- adjacent contracts: `cockpit/projection::Write routes require the host's authenticated caller`, `platform/host-boundary::The host entry satisfies Cordis Loader contract and config validation`
- evidence seam: `tests/contracts/dsh-loader-composition.spec.mjs` (in-process real Cordis `Context` + `Loader`)
- not in scope: changing read-route auth, changing `ctx.inject(['webServer'])`, or fixing `BUG-398` / `BUG-376` / `BUG-378`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.mjs::callerRefusal`
- discovery entry: `tests/contracts/dsh-loader-composition.spec.mjs`
- earliest capture layer: `tests/contracts/` (real Cordis Loader spec lane)
