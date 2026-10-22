# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/cockpit.test.mjs`: the projection has phase/status/
  iteration, Basis gap count, scenario names, panel status, pending HITL,
  FINAL path; a non-run path is rejected; the projection writes nothing.
- [x] 1.2 `tests/contracts/cockpit-client.test.mjs`: the bundle loads via
  `__ModuleLoader__`, exports `apply`/`inject`, and registers the tab type,
  body, and title with a fake Cordis ctx.

## 2. Implementation

- [x] 2.1 `src/cockpit/projection.mjs`: pure read + validation.
- [x] 2.2 `src/index.js`: `/bizsim/projection` and `/bizsim/final` routes.
- [x] 2.3 `src/client/client.js`: the tab type/body/title, session cwd fetch,
  FINAL link, read-only UI.
- [x] 2.4 `package.json`: `exports["./client"]` and `dsh.client`.
- [x] 2.5 design/40 and the client README.

## 3. Docs and probe

- [x] 3.1 Playbook/README/index links; `docs/decisions.md` (D28).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.
- [x] 3.3 The keyless projection/route test and client mount smoke; no global
  DSH change. A live screenshot probe needs a built Web client and is recorded
  as not run.

## Delivery Record

- 外部行为: a read-only `/bizsim/projection` returns the run fields (phase,
  status, iteration, schema, Basis totals/gaps/critical, scenario names, panel
  status/consensus/dissent, pending HITL, block request, FINAL path/exists);
  `/bizsim/final` returns FINAL markdown. A `BizSim Cockpit` right-sidebar page
  tab fetches the session cwd projection and links to FINAL; it has no write
  control, no scan, and no HITL answer path.
- 影响面: new projection/routes/client bundle, `src/index.js` optional
  webserver route, package `dsh.client`, design/40, README, docs, tests. Additive;
  no run-schema change.
- 实际跑了什么: `pnpm test` — 281 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; projection read-twice hash equality, route
  200/404/FINAL, and bundle registration smoke.
- 未执行的检查: no live browser screenshot on a built Web client; the tab is a
  page type opened from the right-sidebar add-tab menu (not auto-open); the host
  route is a local dev read path, not an authenticated remote API.

## Deviation Register

- The host projection uses two pack-owned HTTP routes rather than a generated
  Typert Remote. The pack is plain JS and has no typert generator/build; the
  route keeps one read path and the client tab can move to a typed Remote later
  without changing the projection shape.
- The client bundle is a prebuilt `__ModuleLoader__` wrapper using
  `react.createElement`; no client build step was added.
- The tab is a page type in the add-tab menu, not an auto-opened layout; the
  right-sidebar layout stays user-owned.
- A live page probe remains a verification follow-up because it needs a built
  Web client; the keyless mount smoke covers the registration contract.
