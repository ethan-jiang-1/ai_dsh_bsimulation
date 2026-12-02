# Design: cockpit-route-authorization

## Context

All eight `/bizsim/*` routes are registered inside `registerCockpitRoutes` through one helper,
`observeRouteErrors(ctx, path, handler)`. The host exposes the caller decision as
`ctx.connection.requestRejection(req)`, which returns `401`/`403` or `undefined` and covers both the
Host/Origin trust fence and the login-token cookie. The pack receives `ctx` at registration, so the
seam is reachable from the single choke point without changing any handler signature.

Touched plane: deterministic software plane (host transport). No vendor edit.

## Goals / Non-Goals

Goals: every write route passes the host's caller decision first; an unauthenticated request writes
nothing; the read path keeps its documented local-dev behaviour.

Non-goals: authorizing read routes or changing their accepted root set (open issue), any user or
tenancy model, a second credential store.

## Decisions

1. **Gate in the registration helper, not in each handler.** The helper already owns the ctx and is
   the one place all eight routes pass through; marking four as writes is a per-registration flag,
   not a per-handler obligation that a new route could forget.
2. **Fail closed for writes when the service is absent.** A host context without the connection
   service cannot authenticate anybody. Reads keep working (documented local-dev read path); writes
   are refused, so a deployment that forgot the service cannot be written to anonymously.
3. **Only writes are gated.** The written limit covers the read path; changing reads would reverse a
   documented decision, which is an issue, not this bug.
4. **Test fakes must supply the service.** Nine harnesses built a ctx with only `webServer`; they now
   provide `connection: { requestRejection: () => undefined }` (a caller the host accepts). The
   adversarial suite supplies a refusing one for the negative cases.

## Alternatives

- Declare `inject: ['webServer', 'connection']` on the plugin: matches the host convention but stops
  route registration entirely in a webserver-only context, so the lifecycle contract that asserts the
  eight routes fail; also a larger blast radius than the helper gate.
- Gate inside each handler: eight copies of one rule, and the next route silently forgets it.
- Fail open when the service is missing: leaves exactly the anonymous-write hole this card is about.

## Risks / Trade-offs

- A host that legitimately runs without the connection service can no longer accept writes. That is
  the intended reading: without the service nobody is authenticated. The failure is a readable 401.
- The test stubs are permissive by construction; the negative path is pinned by the adversarial case,
  not by the stubs.
- A future route marked read by mistake is not caught by this change; the contract row names the four
  writes, and the suite asserts each of them.

## Migration Plan

none: no schema, route path, or payload change; only unauthenticated writes change status.

## Open Questions

none
