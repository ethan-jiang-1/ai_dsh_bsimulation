# 40 — Cockpit (read-only)

> Read when: you are changing the client surfaces or the host projection.

One read-only projection feeds two native surfaces: a compact right-sidebar
`Brief` and a full `conversation.view` `Decision`. The cockpit never writes a
run file, never scans a runs root, never adds a second HITL answer path, and
never duplicates the Team task board.

## Host projection

`src/cockpit/projection.mjs` reads only known bundle files and returns:

```text
run { id, path, type, iteration, schema, updated_at, as_of },
readiness { completeness, evidence, judgments, state },
brief { ...the DECISION.json shape, or null... },
missing [{ field, why, owner_file, next_action }],
process { level, steps[], refusals[], gates[], conditions[] },
ask { question, options, recommended, hitl, recorded },
provenance { source_digest, sources[], reviewed_by, as_of },
reliability { evidence { total, usable, conditional, missing, conflicting, state },
              panel { seats, distribution, state },
              validation { verdict, iteration, lane, state } },
audit { dids, sources, decisions, checks },
final { path, exists },
legacy,
errors[]
```

`legacy` is `run_schema_version < 9`; a v9 run without the brief is `not_ready`
with `missing: ["brief"]`, never legacy. A truncated `DECISION.json` returns
`brief: null` + `errors[]`, not a 500. The projection reads no cache and writes
nothing.

`reliability` is derived, never authored: evidence counts come from
`basis/basis.json`, seats and the verdict distribution from
`panel/verdicts/*.json`, and the latest verdict from `pev/a`, the legacy root
`pev/c`, or the real candidate lane (`candidates/<id>/pev/c/iter-*/VALIDATE.md`,
read for the confirmed comparison set or the active candidate). A missing input
degrades its own segment (`unknown` / `missing` / `na`), not the whole
projection.

The process detail document (`buildProcessDetail`) adds `stage`
(`done|active|rework|blocked|pending|skipped|na`), `summary { key, params }`, and
`exception { key, params } | null` per phase. The machine `state`
(`done|current|pending|skipped|n/a|blocked`) stays for compatibility; the client
renders `stage`, and the raw gate attempts stay under `gates[]`.

`src/cockpit/routes.mjs` registers seven routes: four read-only —
`/bizsim/projection?run=<path>` (JSON), `/bizsim/final?run=<path>` (markdown),
`POST /bizsim/cases` (JSON, at most 50 posted **project** paths; returns each
project's runs; no root walk, no writes), and `GET /bizsim/workspace` (env →
setup record → null) — plus two write routes, `POST /bizsim/cases/new` and
`POST /bizsim/session/enter`, and `GET/POST /bizsim/run-settings` (one
workspace-level `runs/_run-settings.json`, no run file; it carries the three
run defaults plus the `locale` the client observed, which `bsim init` reads when
`--language` is absent). Every run path must be an absolute directory with
`state.json` and `RUN_RECORD.md`; anything else is a non-run row or 404. A
registry row whose path is a run is legacy and is not a project workspace.

## Client surfaces

`src/client/client.js` is the pack's prebuilt client bundle. It injects
`slots`, `sessions`, `sidebarRightTabs`, `locale`, and `workspaces`.

- **Sidebar `Brief`**: the existing page type/Start capsule, a compact body with
  the call, up to three crux items (status and falsifier), up to two countercase
  lines, up to three gaps with impact/owner/due, one reliability line, the ask,
  the next step, and the FINAL link; no tables and no `phase`/`status`/`schema`
  words. The whole first screen is a glance; the Decision view carries the rest.
- **Sidebar `Cases`**: a second page type (`案件` / `Cases`) with its own Start
  capsule. It lists **project workspaces** (directories whose `runs/` holds a
  marker or at least one run), joins each project to the bounded host
  `/bizsim/cases` response, and lists its runs. Opening a run creates the Lead
  session on the **project** (`sessions.create({ workspaceId, agentPreset:
  'lead' })`), calls `POST /bizsim/session/enter` to bind the run, then
  `uiWorkspace.openSession`. It never scans `runs/` and never registers a run as
  a workspace. Rows group as `待你决定` (a pending HITL), `进行中`, and `已关闭`,
  in that order; each card carries a `待你决定` tag when the projection names a
  checkpoint. Live evidence:
  [cases home](../../_backlog/_archive/research/2026-10-23-cockpit-cases-home/observation.md).
- **One shell**: both sidebar bodies render through `CockpitShell` — a
  100%-height flex column with a fixed 38px header and a scrolling body (16px
  inset, 720px reading column, `overscroll-behavior:contain`,
  `scrollbar-gutter:stable`). The host `.tabBody` clips and never scrolls, so
  the shell owns containment; a body branch that bypasses it is clipped again.
  Live evidence:
  [BUG-001 shell check](../../_backlog/_archive/research/2026-10-25-cockpit-shell/observation.md).
- **Visual system**: one token-only `bizsim-` stylesheet injected by
  `apply(ctx)` (no hex, no build step). The Brief is a document: header (mark,
  title, level, readiness `Tag`, relative time), a filled hero (recommendation
  `Tag`, confidence meter, reason, owner/clock/review rows), hairline sections,
  an inset ask panel, and a sticky FINAL footer. Recommendation maps `go` →
  success, `conditional_go` → warn, `no_go` → danger,
  `insufficient_evidence` → neutral; confidence is text plus a 3-dot meter.
  Loading is a skeleton; error/legacy/`not_ready`/degraded use readable state
  blocks. The Cases list uses the same header/state language with a phase dot,
  readiness `Tag`, relative updated time, a count, and the per-case open button.
  **Theme**: the bundle never pins a palette; every color is a `--dsw-alias-*`
  token, and a dedicated profile keeps `ui-theme preference: system` so light
  and dark follow the browser. Status tags are colored outlines (transparent
  fill, 1px colored border, same-color text), which stays legible on both
  palettes.
  Timestamps are locale-aware relative copy with the raw ISO on `title`.
- **New simulation entry**: a fourth tab type (`新建推演`, order 39) opens a form
  for the project workspace, the decision question, BP text or file content, and
  run type. Submit posts `POST /bizsim/cases/new`; the host creates
  `case-<slug>` under `<workspace>/runs/`, writes the BP, and runs `initRun`. The
  client then creates the Lead session on the **project workspace**, calls
  `POST /bizsim/session/enter` to bind the run, and opens it; it never registers
  the run as a workspace. A failed create shows the host error and opens no
  session. The same form is reachable from the Cases page header. A new run
  renders `not_ready`; an existing run keeps its records.
- **Process tab**: one rail of eight phases rendered from `stage` and
  `summary { key, params }`; an unresolved `exception` moves to the top block.
  Gate names, attempts, and the raw `checks` rows live under a collapsed
  `<details>` ("技术明细"), so the main list never shows `check:*`, `PASS`, or
  `FAIL`. Verdicts, PEV, HITL, gaps, and the reopen trigger stay outside the
  fold, with verdict values translated.
- **Ask options**: the sidebar ask lists every option's label and consequence,
  tags the recommended and recorded ones, says "未给出推荐" when none is
  recommended, and folds past three; it never answers. The Decision view shows
  all options expanded. The fold/marker logic is the exported `askOptions`
  helper.
- **`conversation.view` `Decision`**: one entry `bizsim-decision`, order 20, a
  locale label (`决策`/`Decision`), and the full case in a 720px reading column
  with 16px padding; the change table scrolls in its own `overflow-x:auto`
  wrapper. The Decision view is selected in the conversation view list; the old
  `Open full case` button was removed because `activate` does not select a view
  (BUG-1), so no CTA claims to do it.
- **One store**: a module-level store keyed by run path holds one projection;
  both surfaces subscribe. A visible surface polls a conditional GET at ≤2s,
  pauses when hidden, and refetches on focus. There is no per-surface fetch and
  no per-session visibility predicate (the slot has none; do not unregister).
- **Run settings**: a second small cache keyed by workspace holds
  `_run-settings.json` for both the page and the composer entry. The entry
  reads `设置 · <pace>` (`Settings · <pace>`; `设置 · 自动` by default) from that
  cache and shows the bare entry while loading, after a read failure, or after a
  failed save, so it never claims a pace the file does not have. Selecting
  `custom` opens a text field and never saves empty text (the route answers 400
  `custom-requires-text` otherwise); every value resolves through `POSTURE_MAP`
  in `lib/run-settings.mjs` (`auto` is derived at H0, `custom` becomes the
  closest enum with its text in `note`), and `named_human` is a first-class
  evidence option.
- **Locale and tokens**: a `bizsim` namespace with `zh`/`en`; the surfaces use
  `ui-primitives` tokens, no hardcoded hex.

`dsh.client` in `packages/bizsim-pack/package.json` declares the bundle and its
sidebar/renderer/session/conversation package edges. The pack remains the only
client owner; no shell fork and no global DSH change.

## Brand

The pack occupies DSH's root-scoped `sidebar.brand.mark` and `sidebar.brand.name`
slots: a compass mark and `BizSim` in the expanded sidebar and the collapsed
rail. The host document title stays `DSH Local Build`; no shell fork, no vendor
edit. Live evidence:
[brand check](../../_backlog/_archive/research/2026-10-23-cockpit-brand/observation.md).

## Language

The pack bundle sets a **Chinese locale base** through DSH's public `locale`
entry (`preference: zh`); a profile patch or a user Settings preference is
applied after the bundle and wins, and the pack never writes a profile/settings
row or calls `setLocale` (D117). A fresh profile therefore opens `zh`; a user
who prefers English selects it once in Settings → General, and the preference
persists. A shared profile with no preference also opens Chinese; that effect is
documented in the install manual.
Copy is Chinese prose with English identifiers; the boundary is owned by
[45-cockpit-copy](45-cockpit-copy.md).
Live evidence:
[bilingual check](../../_backlog/_archive/research/2026-10-23-bilingual-locale/observation.md).

## Limits

- The sidebar tab is a page type; it appears as the Start-page capsule and is
  not auto-opened. The right sidebar layout stays user-owned.
- The Decision view is a tab next to Chat; it replaces chat while reading, which
  is why the compact surface stays the glance.
- The host route is a local dev read path and validates only a run bundle; it is
  not an authenticated multi-tenant API.
- The cases home reads project workspaces registered in the DSH workspace
  registry; a new project must be registered (picker or `bsim setup`) before its
  runs appear. A run is not a workspace; no root scan. A v8 run shows the FINAL
  link and no readiness word.
- A live screenshot probe needs a built Web client. Live E2E evidence
  (2026-10-23) covers 1280/390, dark, legacy, degraded, the 2s poll, and the
  post-fix sidebar. The sidebar has no view-selection control; the visible
  `Decision` tab is the only path. The old `Open full case` button was removed
  because `activate` does not select a view (BUG-1). A live zh-CN screenshot
  (2026-10-23, bilingual work) and a keyboard-only pass (2026-10-23, Tab stop 26
  `决策` + Enter) are proven.

## See also

- [50-run-state](50-run-state.md)
- [cockpit spec](../../openspec/specs/cockpit/spec.md)
- [Cockpit copy](45-cockpit-copy.md)
- [client-cockpit issue](../../_backlog/_archive/issues/2026-10-22-client-cockpit.md)
- [C2 issue](../../_backlog/_archive/issues/2026-10-23-cockpit-projection-ui.md)
- [Cockpit v2 live E2E evidence](../../_backlog/_archive/research/2026-10-23-cockpit-v2-live/observation.md)
- [Open full case CTA bug](../../_backlog/_archive/bugs/2026-10-23-cockpit-open-full-case-cta.md)
