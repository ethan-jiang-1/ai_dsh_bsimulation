# 40 — Cockpit (read-only)

> Read when: you are changing the client tab or its host projection.

One right-sidebar tab type, `BizSim Cockpit`, reads one host projection of the
current run. It never writes a run file, never scans a runs root, never adds a
second HITL answer path, and never duplicates the Team task board.

## Host projection

`src/cockpit/projection.mjs` reads only `state.json`, `basis/basis.json`,
`scenarios/SCENARIOS.md`, `panel/PANEL.md`, and the FINAL path. It returns:

```text
run_id, run_path, run_type, phase, status, iteration, schema_version,
basis { total, gaps, decision_critical },
scenarios [names],
panel { status, consensus, dissent },
pending_hitl { type, phase, options } | null,
blocked { requested, text },
final { path, exists }
```

`src/cockpit/routes.mjs` registers two read-only routes on the host
webserver: `/bizsim/projection?run=<path>` (JSON) and `/bizsim/final?run=<path>`
(markdown). The path must be an absolute directory with `state.json` and
`RUN_RECORD.md`; anything else is 404. The projection writes nothing.

## Client tab

`src/client/client.js` is the pack's prebuilt client bundle. It registers a page
tab type (`dsh-bizsim-pack`, kind `bizsim-cockpit`, title `BizSim`) and its body
and title in `sidebar.right.pane.tab` / `.title`. The body reads the session
`cwd`, fetches `/bizsim/projection` for that one path, renders the phase/status/
iteration, Basis gaps, scenarios, panel consensus/dissent, pending HITL, block
request, and a FINAL link. Open it from the right-sidebar add-tab menu.

`dsh.client` in `packages/bizsim-pack/package.json` declares the bundle and its
sidebar/renderer/session package edges. The pack remains the only client owner;
no shell fork and no global DSH change.

## Limits

- The tab is a page type; it appears as the Start-page capsule and is not
  auto-opened for every session. The right sidebar layout stays user-owned.
- The host route is a local dev read path and validates only a run bundle; it is
  not an authenticated multi-tenant API.
- A live screenshot probe needs a built Web client; the keyless mount smoke
  covers the bundle's type/body/title registrations and the projection contract.

## See also

- [50-run-state](50-run-state.md)
- [client-cockpit issue](../../_backlog/_archive/issues/2026-10-22-client-cockpit.md)
