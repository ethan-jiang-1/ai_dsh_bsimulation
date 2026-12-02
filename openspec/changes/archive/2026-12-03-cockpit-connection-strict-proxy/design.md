# Design: cockpit-connection-strict-proxy

## Context

`packages/bizsim-pack/src/index.js` mounts all eight `/bizsim/*` routes inside `ctx.inject(['webServer'], (child) => registerCockpitRoutes(child, ...))`. Every other optional service lookup in `src/cockpit/` and `src/host/` (`agents`, `workingDirectory`, `dshHomePath`, `workspaceRegistry`, `sessions`) uses `ctx.get?.('<service>')`, which Cordis's `ReflectService.get(name, strict = true)` explicitly documents as reading an active service from the store without requiring `inject`.

In `35f39b94`, `routes.mjs::callerRefusal` wrote `ctx?.connection ?? ctx.get('connection')`. On a strict Cordis proxy, evaluating `ctx?.connection` first invokes `ReflectService.handler.get`, which throws `Error('cannot get property "connection" without inject')` synchronously before `ctx.get('connection')` is ever called.

Touched plane: deterministic software plane (host HTTP route auth seam). No vendor edit.

## Goals / Non-Goals

- **Goals**:
  - Authenticated callers succeed on all four `/bizsim/*` write routes under a real Cordis `Context` + `Loader`.
  - Unauthenticated callers (`401`/`403`) and `webServer`-only compositions (no `connection` service) fail closed with JSON `401` and never throw `without inject`.
  - Plain-object test stubs that set `ctx.connection` without returning it from `ctx.get` remain compatible.
- **Non-Goals**:
  - Adding `'connection'` to `ctx.inject(['webServer'], ...)` (would prevent all 8 routes, including reads, from registering in `webServer`-only contexts such as `dsh-plugin-lifecycle.spec.mjs`).
  - Changing read-route authorization or root-set containment (tracked separately).

## Decisions

1. **Read `ctx.get('connection')` before touching `ctx?.connection`.** In Cordis (`vendor/dsh/vendor/cordis/src/reflect.ts`), `ctx.get('connection')` reads any active `connection` service on the context store without an `inject` declaration and returns `undefined` cleanly when absent.
2. **Guard the plain-object fallback `ctx?.connection` with `try/catch`.** When `ctx` is a real Cordis proxy and no `connection` service is provided, `ctx.get('connection')` returns `undefined`; catching the strict-proxy `without inject` throw ensures `connection` stays `undefined` so `callerRefusal` fails closed with `401` instead of letting an uncaught exception become an empty HTTP 400.
3. **Lock the fix on the real Cordis `Loader` seam.** Add an in-process real `Context` + `Loader` test in `tests/contracts/dsh-loader-composition.spec.mjs` exercising all four write routes (authenticated, `401`, and `webServer`-only without `connection`).

## Alternatives

- **Change `index.js` to `ctx.inject(['webServer', 'connection'], ...)`**: breaks `tests/contracts/dsh-plugin-lifecycle.spec.mjs` (which mounts only `webServer`) and prevents read routes from registering if `connection` is absent; rejected in `2026-12-03-cockpit-route-authorization/design.md` and still inferior to using Cordis's native `ctx.get('connection')`.
- **Drop `ctx?.connection` fallback completely**: breaks existing unit-test fakes in `tests/lib/cockpit/routes-adversarial.spec.mjs` that pass `{ connection, get: (n) => ... }` without wiring `get('connection')`; keeping the guarded fallback preserves zero-churn compatibility without weakening fail-closed security.

## Risks / Trade-offs

- If a future caller overrides `ctx.get` to throw, `ctx.get('connection')` could throw; in Cordis `ReflectService.get` never throws on missing services and returns `undefined`. No trade-off on fail-closed behavior: any absent or incomplete `connection` returns `401`.

## Migration Plan

none: runtime bug fix with no schema, route, or config migration.
