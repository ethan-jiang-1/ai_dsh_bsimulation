# Tasks

## 1. Host binding

- [x] 1.1 Add `src/host/workspace.mjs` with `runForSession(session)` (binding → legacy cwd-run → single run) and `bindSession(agent, run, workspace)`; verified by 3.1.
- [x] 1.2 Add `POST /bizsim/session/<id>/enter` to `src/cockpit/routes.mjs`; validate containment and call the binder; verified by 3.2.
- [x] 1.3 Route `src/index.js` (HITL answerer, egress) and `src/host/session-link.mjs` through `runForSession`; verified by 3.1 and the existing host tests.

## 2. Projection and docs

- [x] 2.1 `src/cockpit/routes.mjs` projection reads the bound run, not `session.cwd`; verified by 3.3.
- [x] 2.2 Update `docs/design/40-cockpit.md` and `docs/spec-trace.md` rows; verified by `pnpm verify` / `pnpm test`.

## 3. Tests and probe

- [x] 3.1 `tests/lib/host/host-workspace.test.mjs`: binding precedence, legacy cwd-run, single-run, multi-run error, throw-safety; verified by `pnpm test`.
- [x] 3.2 `tests/lib/host/host-enter.test.mjs`: containment rejection, unknown session, failure leaves the session usable; verified by `pnpm test`.
- [x] 3.3 `tests/lib/cockpit/cockpit-run.test.mjs`: projection of the bound run; verified by `pnpm test`.
- [x] 3.4 P0 overlay evidence stands for the binding mechanism; the real-route rerun needs a client call, so it moves to `workspace-entry` and is recorded in the Deviation Register.

## 4. Closeout

- [x] 4.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check` and fill the Delivery Record from actual output.

## Delivery Record

- 外部行为: `POST /bizsim/session/enter {sessionId, run}` binds a live session to a contained run via `workingDirectory.set`; the host half (HITL, egress, present receipt, session link) and the `?session=` projection/final routes resolve the bound run, with legacy cwd-is-run and single-run fallbacks.
- 影响面: `src/host/workspace.mjs` (new), `src/host/session-link.mjs`, `src/index.js`, `src/cockpit/routes.mjs`; read routes gained `?session=`.
- 实际跑了什么: `tests/lib/host/host-workspace.test.mjs` 8/8, `host-session-link` 4/4, host-directory/host-apply/egress 15/15, cockpit groups 33/33 + 38/38, full `pnpm test` 783 pass / 0 fail (twice), `pnpm verify` 13 gates PASS, `npx openspec validate workspace-session --strict` valid.
- 未执行的检查: the probe rerun through the real route (task 3.4 stays open; P0 overlay evidence stands until it runs) and the sandbox write-boundary observation (no backend on this host).

## Deviation Register

- task 3.4 (probe rerun through the real `/bizsim/session/enter` route) moved to `workspace-entry`, because only the client can call it with a live session; the P0 evidence ([2026-11-01-p0-probe-evidence](../../../../_backlog/_archive/research/2026-11-01-workspace-as-product/2026-11-01-p0-probe-evidence.md)) covers the mechanism, not the route.
