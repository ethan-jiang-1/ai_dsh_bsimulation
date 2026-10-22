# src/client — cockpit

`client.js` is the pack's prebuilt browser bundle. It registers one
right-sidebar page tab (`BizSim Cockpit`) whose body fetches the host projection
at `/bizsim/projection?run=<session cwd>` and links to `/bizsim/final`.

The bundle is a `window.__ModuleLoader__.load` wrapper (the format DSH client
modules expect), uses `react.createElement` only, and has no build step. The
host half is `src/cockpit/projection.mjs` + `src/cockpit/routes.mjs`; the
projection is read-only and the client has no write control.

Tests: `tests/lib/cockpit.test.mjs` (projection/route) and
`tests/contracts/cockpit-client.test.mjs` (bundle registration smoke).
