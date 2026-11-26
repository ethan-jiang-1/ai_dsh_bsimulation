# src/client — cockpit

`client.js` is the pack's generated browser bundle; its source is the ES module
graph in this directory (`pnpm build:client`). The bundle registers
four right-sidebar tab types — **BizSim Cockpit**, **Cases**, **Process**, and
**Run settings** — and one conversation view, **Decision**: `BizSim Cockpit` fetches
`/bizsim/projection?run=<session cwd>` and links to `/bizsim/final`; the
`案件`/`Cases` page lists the registered project workspaces, posts their bounded
paths to `/bizsim/cases`, and opens one through `sessions.create` +
`uiWorkspace.openSession`; the `过程`/`Process` page reads the bounded process
projection; the `Decision` entry is the `conversation.view` that renders the case
document in the reading column. Every title comes from the `bizsim` dictionary
(`tab.title`, `tab.guide`, `cases.title`); no tab label is a literal.

## Modules

| Module | Role |
|---|---|
| `react.mjs` | the React runtime seam; `createClient(react)` installs it |
| `dsh-primitives.mjs` | optional host `@deepseek-ai/dsh-client-ui-primitives` seam + safe fallbacks & resource URI helpers |
| `constants.mjs` | ids, kinds, limits, and the section map |
| `dictionaries-zh.mjs` | the zh dictionary (`bizsim` namespace) |
| `dictionaries-en.mjs` | the en dictionary; key parity is tested |
| `style.mjs` | style tokens and the text/tr/fill helpers |
| `async-guard.mjs` | the latest-wins/generation controller shared by the async surfaces |
| `store.mjs` | projection cache, conditional fetch, polling hooks |
| `cases.mjs` | pure case helpers (readiness, question, grouping) |
| `settings.mjs` | run-settings cache, save queue, locale handoff |
| `primitives.mjs` | small components shared by the surfaces |
| `shell.mjs` | `CockpitShell`, `SHELL`, and the surface CSS |
| `helpers.mjs` | time, ask fold, tone, brand marks |
| `surfaces/brief.mjs` | Brief and Decision documents |
| `surfaces/cases.mjs` | the Cases page |
| `surfaces/actions.mjs` | open/choose/create entry actions |
| `surfaces/process.mjs` | the Process page and document |
| `surfaces/settings.mjs` | the settings page and composer entry |
| `registration.mjs` | `apply` and the slot/registry contributions |
| `index.mjs` | `createClient(react)`: the module the tests import |

[tests/contracts/client-modules.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/client-modules.spec.mjs) pins the build order (`ORDER` in
[tools/build/client.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tools/build/client.mjs)), the 400-line budget, and the export shape. The
generated `client.js` is a `window.__ModuleLoader__.load` wrapper; the build
concatenates the modules in `ORDER` and strips the `import`/`export` syntax. The
host half is `src/cockpit/projection.mjs` + `src/cockpit/routes.mjs`; the cockpit
projections are read-only, and the client never writes a run file directly.
The one entry is a new session plus a pasted BP; the Cases page opens existing
cases. The host routes (`POST /bizsim/cases/new`, `POST /bizsim/session/enter`)
remain for CLI/tests.

## Adding a string

Every user-facing string is a `bizsim` dictionary key. Add it to
`dictionaries-zh.mjs` and `dictionaries-en.mjs` in the same change, read it with
`tr(t, key)`, and never render a literal label. Run `pnpm build:client` and
`node --test tests/contracts/cockpit-client.spec.mjs`: the test checks key parity,
every static `tr`/`t` key, and CJK literals outside the zh dictionary. A missing
key renders the key itself — that is a bug, not a fallback.

The read-only sidebar tab bodies render through one `CockpitShell`: a flex column
at `height:100%` (`min-height:0`) whose 38px header is fixed and whose body is the
scroll container (`overflow-y:auto`, `overscroll-behavior:contain`,
`scrollbar-gutter:stable`), with a 16px inset and a 720px reading column
centered. The host `.tabBody` only clips (`overflow:hidden`); it never scrolls a
tab body, so a plain block child loses everything below the fold. Every body
branch — loading, error, legacy, not ready, and the loaded surface — goes
through the shell. Live evidence:
[BUG-001](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/_backlog/_archive/research/2026-10-25-cockpit-shell/observation.md).

Tests: [tests/lib/cockpit/cockpit.e2e.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/lib/cockpit/cockpit.e2e.mjs) (projection/route),
[tests/lib/cockpit/cockpit-cases.e2e.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/lib/cockpit/cockpit-cases.e2e.mjs) (cases route),
[tests/contracts/cockpit-client.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/cockpit-client.spec.mjs) (module registration smoke),
[tests/contracts/cockpit-documents.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/cockpit-documents.spec.mjs) (model-free document replay),
[tests/contracts/cockpit-shell.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/cockpit-shell.spec.mjs) (shell height/overflow/inset), and
[tests/contracts/client-modules.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/client-modules.spec.mjs) (module graph, build freshness, export
shape against the real Loader).
