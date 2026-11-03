# src/client — cockpit

`client.js` is the pack's generated browser bundle; its source is
`parts/*.js` (one concern per part, `pnpm build:client`). It registers three
right-sidebar page tabs: `BizSim Cockpit` fetches `/bizsim/projection?run=<session
cwd>` and links to `/bizsim/final`; the `案件`/`Cases` page lists the registered
DSH run workspaces, posts their bounded paths to `/bizsim/cases`, and opens one
through `sessions.create` + `uiWorkspace.openSession`; the `过程`/`Process` page
reads the bounded process projection. Every title comes from the
`bizsim` dictionary (`tab.title`, `tab.guide`, `cases.title`); no tab label is a
literal.

The bundle is a `window.__ModuleLoader__.load` wrapper (the format DSH client
modules expect), uses `react.createElement` only, and is generated from
`parts/*.js`. Read one part; the top comment carries the section map
(dictionaries → primitives/shell → host bridge → pure helpers → surface
renderers → registration). The
host half is `src/cockpit/projection.mjs` + `src/cockpit/routes.mjs`; the
projection is read-only and the client has no write control.

Both sidebar tab bodies render through one `CockpitShell`: a flex column at
`height:100%` (`min-height:0`) whose 38px header is fixed and whose body is the
scroll container (`overflow-y:auto`, `overscroll-behavior:contain`,
`scrollbar-gutter:stable`), with a 16px inset and a 720px reading column
centered. The host `.tabBody` only clips (`overflow:hidden`); it never scrolls a
tab body, so a plain block child loses everything below the fold. Every body
branch — loading, error, legacy, not ready, and the loaded surface — goes
through the shell. Live evidence:
[BUG-001](../../../../_backlog/_archive/research/2026-10-25-cockpit-shell/observation.md).

Tests: `tests/lib/cockpit/cockpit.test.mjs` (projection/route),
`tests/lib/cockpit/cockpit-cases.test.mjs` (cases route),
`tests/contracts/cockpit-client.test.mjs` (bundle registration smoke),
`tests/contracts/cockpit-documents.test.mjs` (model-free document replay), and
`tests/contracts/cockpit-shell.test.mjs` (shell height/overflow/inset).
