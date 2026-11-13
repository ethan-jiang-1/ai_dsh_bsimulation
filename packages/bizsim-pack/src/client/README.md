# src/client — cockpit

`client.js` is the pack's generated browser bundle; its source is `parts/*.js` (one
concern per part, `pnpm build:client`). It registers four right-sidebar tab types
— **New simulation**, **BizSim Cockpit**, **Cases**, and **Process** — and one
conversation view, **Decision**: the `新建推演`/New simulation tab opens the create
form; `BizSim Cockpit` fetches
`/bizsim/projection?run=<session cwd>` and links to `/bizsim/final`; the `案件`/`Cases`
page lists the registered project workspaces, posts their bounded paths to
`/bizsim/cases`, and opens one through `sessions.create` + `uiWorkspace.openSession`;
the `过程`/`Process` page reads the bounded process projection; the `Decision` entry is
the `conversation.view` that renders the case document in the reading column. Every
title comes from the `bizsim` dictionary (`tab.title`, `tab.guide`, `cases.title`); no
tab label is a literal.

## Adding a string

Every user-facing string is a `bizsim` dictionary key. Add it to
`10-dictionaries-zh.js` and `11-dictionaries-en.js` in the same change, read it
with `tr(t, key)`, and never render a literal label. Run `pnpm build:client` and
`node --test tests/contracts/cockpit-client.test.mjs`: the test checks key parity,
every static `tr`/`t` key, and CJK literals outside the zh dictionary. A missing
key renders the key itself — that is a bug, not a fallback.

The bundle is a `window.__ModuleLoader__.load` wrapper (the format DSH client
modules expect), uses `react.createElement` only, and is generated from
`parts/*.js`. Read one part; every part but the factory wrapper (`00-head.js` opens it,
`60-registration.js` closes it) is brace-balanced on its own, and
`tests/contracts/client-parts.test.mjs` fails if a function body is split
across two files. The top comment carries the section map
(dictionaries → primitives/shell → host bridge → pure helpers → surface
renderers → registration). The
host half is `src/cockpit/projection.mjs` + `src/cockpit/routes.mjs`; the
cockpit projections are read-only, and the client never writes a run file
directly. The New simulation form writes only through host routes
(`POST /bizsim/cases/new`, `POST /bizsim/session/enter`).

The read-only sidebar tab bodies render through one `CockpitShell`: a flex column at
`height:100%` (`min-height:0`) whose 38px header is fixed and whose body is the
scroll container (`overflow-y:auto`, `overscroll-behavior:contain`,
`scrollbar-gutter:stable`), with a 16px inset and a 720px reading column
centered. The host `.tabBody` only clips (`overflow:hidden`); it never scrolls a
tab body, so a plain block child loses everything below the fold. Every body
branch — loading, error, legacy, not ready, and the loaded surface — goes
through the shell. Live evidence:
[BUG-001](../../../../_backlog/_archive/research/2026-10-25-cockpit-shell/observation.md).

Tests: `tests/lib/cockpit/cockpit.proc.test.mjs` (projection/route),
`tests/lib/cockpit/cockpit-cases.proc.test.mjs` (cases route),
`tests/contracts/cockpit-client.test.mjs` (bundle registration smoke),
`tests/contracts/cockpit-documents.test.mjs` (model-free document replay), and
`tests/contracts/cockpit-shell.test.mjs` (shell height/overflow/inset).
