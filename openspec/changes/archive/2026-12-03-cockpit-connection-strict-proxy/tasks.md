# Tasks

## 1. Real-Cordis Write Route Auth Fix

- [x] 1.1 Add red regression test on the real Cordis `Context` + `Loader` seam (`tests/contracts/dsh-loader-composition.spec.mjs :: real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy`) covering all 4 write routes (authenticated, 401, and `webServer`-only no-connection fail-closed).
- [x] 1.2 Fix `packages/bizsim-pack/src/cockpit/routes.mjs::callerRefusal` to read `ctx.get('connection')` first and guard the plain-object `ctx?.connection` fallback against strict Cordis proxy throws.
- [x] 1.3 Refresh `checks/test/suite-census.json` via `pnpm test:census` and verify `dsh-loader-composition`, `routes-adversarial`, `dsh-plugin-lifecycle`, and `verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: real Cordis `Context` + `Loader` mounting `dsh-bizsim-pack` with `webServer` + `connection` serves `200`/`201` on all 4 write routes for authenticated callers, `401` on refused callers, and `401` (without throwing) when `connection` is absent (`tests/contracts/dsh-loader-composition.spec.mjs`, 6/6 pass).
- [x] 2.2 Falsifier: reverse patch on `packages/bizsim-pack/src/cockpit/routes.mjs::callerRefusal` reproduces `Error: cannot get property "connection" without inject` and fails the named test (`pnpm backlog:prove-red BUG-368-write-routes-400-uninjected-connection`).

## Delivery Record

- 外部行为: 在真实 Cordis 严格代理上，4 条 `/bizsim/*` 写路由对已认证调用方恢复 200/201 并落盘生效，对未认证调用方及无 `connection` 服务的 `webServer`-only 宿主 fail-closed 返回 `401` JSON，不再抛出 `cannot get property "connection" without inject` 导致空体 HTTP 400。
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: loader / strict Cordis proxy runtime access
- 选层理由: `tests/lib/cockpit/routes-adversarial.spec.mjs` 用手写纯对象假 `ctx`，绕过了真实 Cordis `ReflectService.handler` 的 `without inject` 陷阱；`tests/contracts/dsh-loader-composition.spec.mjs` 在进程内启动真实 Cordis `Context` + `Loader`（<70ms），是能真实触发该失败类的最低确定性层。
- 台阶: 2
- 实际跑了什么: `node --test tests/contracts/dsh-loader-composition.spec.mjs tests/lib/cockpit/routes-adversarial.spec.mjs tests/contracts/dsh-plugin-lifecycle.spec.mjs` (18/18 pass); `pnpm test:census`; `pnpm backlog:prove-red BUG-368-write-routes-400-uninjected-connection` (RED then GREEN); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/contracts/dsh-loader-composition.spec.mjs :: real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy`
- 先红检查: `node --test --test-name-pattern="real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy" tests/contracts/dsh-loader-composition.spec.mjs` -> FAIL (`Error: cannot get property "connection" without inject` at `packages/bizsim-pack/src/cockpit/routes.mjs:424:25`)
- 未执行的检查: `pnpm test` (full suite deferred to cluster C0 completion), `pnpm verify` (pack-artifact/pack-install skipped in `verify:fast`, deferred to cluster C0 completion)

## Deviation Register

- none: landed as scoped in proposal and design without changing `ctx.inject(['webServer'])` or `vendor/dsh`.
