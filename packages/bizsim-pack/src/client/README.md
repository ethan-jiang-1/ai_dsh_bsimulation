# src/client — cockpit

`client.js` is the pack's prebuilt browser bundle. It registers two
right-sidebar page tabs: `BizSim Cockpit` fetches `/bizsim/projection?run=<session
cwd>` and links to `/bizsim/final`; `BizSim Cases` lists the registered DSH run
workspaces, posts their bounded paths to `/bizsim/cases`, and opens one through
`sessions.create` + `uiWorkspace.openSession`.

The bundle is a `window.__ModuleLoader__.load` wrapper (the format DSH client
modules expect), uses `react.createElement` only, and has no build step. The
host half is `src/cockpit/projection.mjs` + `src/cockpit/routes.mjs`; the
projection is read-only and the client has no write control.

Tests: `tests/lib/cockpit.test.mjs` (projection/route),
`tests/lib/cockpit-cases.test.mjs` (cases route), and
`tests/contracts/cockpit-client.test.mjs` (bundle registration smoke).
