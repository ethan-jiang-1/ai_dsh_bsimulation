# Proposal: cockpit-route-authorization

## Why

The host gates its own pages with a login token, but the pack's `/bizsim/*` routes never call the
host's caller decision. `POST /bizsim/cases/new` created a case for a request with no cookie,
`POST /bizsim/run-settings` wrote `runs/_run-settings.json` into another home's workspace, and
`POST /bizsim/session/enter` rebound the host session — all unauthenticated. The only written limit
(`docs/architecture/cockpit.md` Limits) covers the **read** path and explicitly calls it a local dev
read path; nothing licenses anonymous writes.

The capability is not missing: every host route owner calls
`connectionOf(ctx).requestRejection(req)` (trust fence + cookie/Peer in one call), and the pack
already receives that `ctx` at registration time. The registration helper simply never asked.

## 可观察断言

- 入口: `curl -X POST /bizsim/cases/new` (no cookie) against a dev host whose page returns 401.
- 看到: the write route answers 401 and creates nothing; with a valid cookie the same call still
  returns 201 and writes the case.
- 反例: remove the seam call from `observeRouteErrors`; `tests/lib/cockpit/routes-adversarial.spec.mjs
  :: an unauthenticated write route is rejected by the host seam and writes nothing` goes red
  (400/200 instead of 401, and the case directory appears).

## What Changes

- `routes.mjs::observeRouteErrors` gains a write flag; a write route asks
  `ctx.connection.requestRejection(req)` before any read or effect and answers with its status. A
  context without the connection service cannot authenticate anybody, so a write is refused (401)
  rather than served; reads keep the documented local-dev behaviour.
- The four write routes are marked: `/bizsim/cases/new`, `POST /bizsim/run-settings`,
  `/bizsim/workspace/default`, `/bizsim/session/enter`.
- `docs/architecture/cockpit.md` names all eight routes (it said seven) and states the write rule in
  the Limits section.
- 明确不做: the **read** route root set stays with the open issue
  `2026-12-02-cockpit-route-run-root-set-contract`; no tenancy, no user model, no new credential store.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: write routes require the host's authenticated caller; a context without the
  connection service refuses writes.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`, `docs/architecture/cockpit.md`.
- Compatibility: authenticated pages and probes keep their 200/201; unauthenticated writes change from
  2xx to 401. Test fakes must now supply a `connection` service — nine harnesses got the stub.
- Acceptance: the new adversarial cases, the cockpit suites, the settings/default-workspace suites,
  and the dirty-home e2e.

## Decomposition

- source_issue: `BUG-339-cockpit-routes-bypass-host-auth`
- change_count: 1
- this_change: cockpit-route-authorization
- carried_issues: none
- why_this_many: one contract — every writing entry applies the host's authenticated-caller decision.
- not_split_because: the eight routes already funnel through one registration helper; one gate, one diff.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: protocol
- bounded question: did the host judge this caller before the route changed anything?
- adjacent contracts: read-route root set (open issue), projection degradation (BUG-351)
- evidence seam: `tests/lib/cockpit/routes-adversarial.spec.mjs`
- not in scope: read-route authorization, root set, tenancy
- triggered policies: none

## Approval

- none: not a protected surface — the seam exists and is unused; this restores the host's own rule

## Routing

- class: contract
- single home: `routes.mjs::callerRefusal` behind one registration helper
- discovery entry: `cockpit/projection` requirement "Write routes require the host's authenticated caller"
- earliest capture layer: `tests/lib/cockpit/routes-adversarial.spec.mjs` (in-process fake ctx)
