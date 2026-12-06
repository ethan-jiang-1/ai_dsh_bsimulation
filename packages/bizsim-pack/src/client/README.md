# src/client — cockpit

`../../client/client.js` is the pack's generated browser bundle; its source is the ES module
graph in this directory (`pnpm build:client`). The bundle registers
one unified right-sidebar tab (`bizsim-cockpit` / **Decision Brief**) with
native `SegmentedTabs` switching primary **Brief** and **Process** views (plus
**Run settings** as an explicit secondary view), one left-sidebar
`sidebar.panellist` (`dsh-bizsim-cases`) + full-width `main` **Cases**
Master-Detail hub, and one conversation view, **Decision Desk**: `Decision
Brief` fetches `/bizsim/projection?run=<session cwd>` and links to
`/bizsim/final` (and opens DSH document preview via `openResource`); the left
`案件`/`Cases` hub lists registered project workspaces, posts their bounded
paths to `/bizsim/cases`, offers status filters, `Input` search, right-pane
read-only Brief preview, and opens cases through `sessions.create` +
`uiWorkspace.openSession` (plus Start simulation via `uiWorkspace.startSession`);
the **Process** section reads the bounded process projection; **Run settings**
persists `_run-settings.json` per workspace; and **Decision Desk** renders the full
case document in the reading column. Keeping right-sidebar entries within DSH's
4-card Start limit restores native host card descriptions automatically. Every
title comes from the `bizsim` dictionary (`tab.title`, `tab.guide`, `cases.title`);
no tab label is a literal.

## Modules

| Module | Role |
|---|---|
| `react.mjs` | the React runtime seam; `createClient(react)` installs it |
| `dsh-primitives.mjs` | optional host `@deepseek-ai/dsh-client-ui-primitives` seam + safe fallbacks & resource URI helpers |
| `constants.mjs` | ids, kinds, limits, and the section map |
| `dictionaries-zh.mjs` | the zh dictionary (`bizsim` namespace; merges `dictionaries-zh-intake.mjs`) |
| `dictionaries-zh-intake.mjs` | zh Executive Concierge intake & read-only handoff strings |
| `dictionaries-en.mjs` | the en dictionary (merges `dictionaries-en-intake.mjs`); key parity is tested |
| `dictionaries-en-intake.mjs` | en Executive Concierge intake & read-only handoff strings |
| `style.mjs` | style tokens and the text/tr/fill helpers |
| `async-guard.mjs` | the latest-wins/generation controller and `createLatestAction` timeout/race guard shared by the async surfaces |
| `view-model.mjs` | closed 4-state `SessionMode` capability matrix (`blank_intake`, `live_case`, `readonly_viewer`, `readonly_resumable_hitl`) and single `deriveCaseViewModel` |
| `viewer-tabs.mjs` | cross-tab active mainView tracking (`localStorage`) guarding concurrent read-only viewer sessions |
| `store.mjs` | projection cache, conditional fetch, polling hooks |
| `studio-store.mjs` | lazy bounded studio projection (`detail=studio`) cache and focus reload |
| `studio-styles.mjs` | token-only CSS (`--dsw-*`) for Decision Studio grids, SVG charts, What-If, and HoverCards |
| `what-if-calc.mjs` | client-side isomorphic closed calculator mirroring `calc.mjs` 5 `FORMULAS` |
| `cases.mjs` | pure case helpers (readiness, question, grouping) |
| `settings.mjs` | run-settings cache, save queue, locale handoff |
| `settings-sync.mjs` | cross-tab run-settings storage/focus sync and session/locale hooks |
| `primitives.mjs` | small components shared by the surfaces |
| `shell.mjs` | `CockpitShell`, `SHELL`, and the surface CSS |
| `helpers.mjs` | time, ask fold, tone, sidebar & hero brand marks (`BizSimHeroMark`) |
| `surfaces/brief.mjs` | Brief surface, humanized `briefNotReady`, and Decision Studio re-exports |
| `surfaces/charts.mjs` | token-native SVG sensitivity tornado, coverage bar, expert spectrum, and `HoverCard` chips |
| `surfaces/decision-studio.mjs` | multi-column Decision Studio main view and local read-only What-If lab |
| `surfaces/cases.mjs` | the Cases page |
| `surfaces/case-card.mjs` | the Cases list card & nav icon |
| `surfaces/actions.mjs` | open/choose/create entry actions |
| `surfaces/viewer-lock.mjs` | viewer reuse guard, blank read-only composer lock, and dead-session chat handoff |
| `surfaces/process.mjs` | the Process section and document (incl. subagent chat links) |
| `surfaces/settings.mjs` | the Run settings section, composer entry, and quick-pace menu |
| `surfaces/cockpit-hub.mjs` | unified right-sidebar `BizSim` `SegmentedTabs` hub |
| `surfaces/ambient.mjs` | ambient conversation perception slots & one-shot auto-open |
| `surfaces/tool-views.mjs` | keyed `tool.call.toolview` Live Expert Room cards (`analyst`, `critic`, `panelist`, `validator`) |
| `surfaces/intake-actions.mjs` | `conversation.input.left` native folder import button (`pickDirectory` -> `/bizsim/intake/import`) and session intake store |
| `surfaces/quickstart.mjs` | 4-guard `conversation.input.dock` Executive Concierge intake strip (single BP vs multi-file folder, reactive cues, draft-only/Cases actions) |
| `surfaces/doc-actions.mjs` | path-scoped `sidebar.right.tab.document.actions` brief/copy bar for case files |
| `enhancements.mjs` | optional runtime `ctx.inject` (`commandUi`, `shortcuts`, `remote`) |
| `registration.mjs` | `apply` and the slot/registry contributions |
| `index.mjs` | `createClient(react)`: the module the tests import |

[tests/contracts/client-modules.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/client-modules.spec.mjs) pins the `rolldown` AST build
([tools/build/client.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tools/build/client.mjs)), the 400-line budget, and the `{ apply, inject }` export shape. The
generated `../../client/client.js` is a `window.__ModuleLoader__.load` wrapper compiled
from `index.mjs` by `rolldown`. The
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
