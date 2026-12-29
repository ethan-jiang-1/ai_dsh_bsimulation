# Cockpit (read-only)

> Read when: you are changing the client surfaces or the host projection.

One read-only projection feeds the cockpit surfaces: the unified right-sidebar
`Decision Brief` hub (primary `Brief` / `Process` plus secondary `Run settings`),
the left-sidebar `Cases` Master-Detail preview, the full `conversation.view`
`Decision Desk`, and read-only ambient conversation perception slots. The cockpit
never writes a run
file, never scans a runs root, never adds a second HITL answer path, and never
duplicates the Team task board.

## Host projection

`src/cockpit/projection.ts` reads only known bundle files and returns:

```text
run { id, path, type, phase, question, iteration, schema, updated_at, as_of },
session ('linked' | 'unlinked'),
readiness { completeness, evidence, judgments, state, missing[], errors[] },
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

`legacy` is `run_schema_version < 9`; a v9+ run without the brief is `not_ready`
with `missing: [{ field: "brief", ... }]`, never legacy. A truncated `DECISION.json` returns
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

`src/cockpit/routes.ts` registers twelve routes: six read-only —
`GET /bizsim/methods` (registered simulation method manifests),
`GET /bizsim/specimens` (validated read-only bundled specimens catalog),
`/bizsim/projection?run=<path>` (plus `&detail=process` and `&detail=studio` for
bounded `bizsim-studio/1` visual data via `src/cockpit/studio.ts`), `/bizsim/final?run=<path>` (markdown),
`POST /bizsim/cases` (JSON, at most 50 posted **project** paths; returns each
project's runs; no root walk, no writes), and `GET /bizsim/workspace` (env →
setup record → null) — plus five write routes, `POST /bizsim/cases/new`,
`POST /bizsim/workspace/default`, `POST /bizsim/session/enter`,
`POST /bizsim/intake/import` (stages external local files or multi-file folders
read-only into `<workspace>/runs/_inbox-<id>/` via the shared ingest kernel),
`POST /bizsim/case/accept-pack`, and
`GET/POST /bizsim/run-settings` (one
workspace-level `runs/_run-settings.json`, no run file; it carries the three
run defaults plus the `locale` the client observed, which `bsim init` reads when
`--language` is absent). Every run path must be an absolute directory with
`state.json` and `RUN_RECORD.md`; anything else is a non-run row or 404. A
registry row whose path is a run is legacy and is not a project workspace.

## Client surfaces

`lib/client.js` is the pack's prebuilt client bundle. It injects
`slots`, `sessions`, `sidebarRightTabs`, `sidebarRight`, `locale`, and `workspaces`.

- **Unified right-sidebar `Decision Brief` (`SegmentedTabs`)**: the single
  right-sidebar page type (`bizsim-cockpit`, keeping Start-page entries <= 4 and
  promoting its additive guide card to `order: 5`) owns a single compact
  `SurfaceHeader` and switches via DSH native Grid `SegmentedTabs` between the
  two primary tabs (**Brief / Process** | `简报 / 过程`), while exposing
  **Run settings** as an explicit secondary view with a back-to-brief bar,
  honoring `navigation.params.section`. Embedded `Brief` and `ProcessTab` omit
  duplicate nested headers. **Brief** is a compact body with a slim Hero
  (`EvidenceCoverageBar` plus compact metadata strip), up to three crux items
  (status and falsifier), up to two countercase lines, up to three gaps with
  impact/owner/due, reliability, the ask with a strictly read-only return-to-chat
  cue when active HITL awaits, the next step, and the full decision brief link
  (highlighting `against` and `ask` when `ask.hitl.type` is `H1` or `H2`);
  **Process** omits duplicated `gaps`/`trigger` and localizes subagent role
  names; **Settings** arranges options in a compact two-column card-radio grid.
- **Live Expert Room & Scoped Onboarding (`tool.call.toolview`, `conversation.input.dock`, `document.actions`)**:
  `expert/tool-views.tsx` registers keyed role cards for `analyst`,
  `critic`, `panelist`, and `validator` (live `DshTextShimmer` progress via
  `useSessions`, safe relative artifact opening, child `subagentchat` navigation,
  and cached-only `panelist` verdict tags); `intake/quickstart.tsx` offers a
  dismissible 3-scenario draft starter exclusively on blank Lead sessions with
  empty drafts; `doc-actions/doc-actions.tsx` adds Back-to-brief and `FINAL.md`
  `writeClipboard` Copy one-pager actions strictly for case file paths.
- **Full-width Decision Studio (`conversation.view`: `Decision Desk` / `决策台`)**:
  rendered in `decision/decision-studio.tsx` and `decision/charts.tsx` with lazy
  `useStudio` (`detail=studio`), rendering up to 1120px multi-column visual layout
  (dual-column Hero + `EvidenceCoverageBar`, `--dsw-*` SVG `SensitivityTornado`,
  4-seat `PanelSpectrumMatrix`, Scenario Matrix, `B-*`/`SRC-*` `DshHoverCard`
  provenance with `inline: true, grouped: true`, and isomorphic local read-only
  `WhatIfLab` mirroring the 5 registered `contract/what-if-calc.ts` `FORMULAS` with draft-only
  `inputActions.setDraft` + `openView('chat', '')` handoff). When `model.derived`
  is absent or unmatched, `WhatIfLab` stays hidden cleanly.
- **Left-sidebar `Cases` Master-Detail hub (`sidebar.panellist` + `main`)**:
  promoted from the narrow right rail to left-sidebar `sidebar.panellist`
  (`dsh-bizsim-cases`, icon `BizSimMark`) + full-width `main` Master-Detail
  panel (`ui-schedule` pattern: centered single-column `max-width: 960px` list
  when no case is selected, expanding the right-pane read-only Brief preview
  only upon selection). Cards headline the decision question with the workspace
  title as a secondary pill. Left pane holds the [R-039](../../openspec/rejected/cockpit.md#r-039)-compliant New session
  action (`uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`,
  falling back to `sessions.create({ workspaceId, agentPreset: 'lead' })` +
  `uiWorkspace.openSession`, then `chooseProject`, never `/bizsim/cases/new`),
  capsule status filter pills (`999px` + `corner-shape: round`), `Input` search,
  and workspace-grouped rows; right pane renders a live read-only Brief preview
  on selection. It still lists **project workspaces**, joins each project to the
  bounded `/bizsim/cases` response, opens runs via `sessions.create({
  workspaceId, agentPreset: 'lead' })` + `POST /bizsim/session/enter` +
  `uiWorkspace.openSession`, never scans `runs/`, and never registers a run as
  a workspace. Rows group as `待你决定`, `进行中`, and `已关闭`.
- **One shell**: the right-sidebar `CockpitHub` renders through `CockpitShell`
  (while `Cases` renders its full-width `main` Master-Detail `<section>` with
  independently scrolling panes) — a
  100%-height flex column with a fixed 38px header and a scrolling body (16px
  inset, 720px reading column, `overscroll-behavior:contain`,
  `scrollbar-gutter:stable`). The host `.tabBody` clips and never scrolls, so
  the shell owns containment; a body branch that bypasses it is clipped again.
- **Visual system**: one token-only `bizsim-` stylesheet injected by
  `apply(ctx)` (no hex, `0.5px` neutral hairlines, `--dsw-radius-*` corners,
  `--dsw-alias-state-error-primary`, `color-mix` / `-tertiary` soft fills, and
  `--dsw-alias-link`) paired with `contract/dsh-primitives.tsx` wrapping shell-static
  local `bizsim-` controls (no runtime import of a host Client package). `FINAL.md` and case evidence artifacts open in DSH native
  `ui-sidebar-documentpreview` via `ctx.sidebarRight.openResource` when bound,
  keeping `/bizsim/final` as fallback. Start-page `guide` entries carry
  `BizSimMark` icons.
  **Theme**: the bundle never pins a palette; every color is a `--dsw-alias-*`
  token, and a dedicated profile keeps `ui-theme preference: system` so light
  and dark follow the browser. Status tags are colored outlines (transparent
  fill, 1px colored border, same-color text), which stays legible on both
  palettes.
  Timestamps are locale-aware relative copy with the raw ISO on `title`.
- **One entry**: a new session plus a pasted BP. The Cases page lists and opens
  existing cases and offers **Choose project folder**; it renders no create form.
  The Lead creates the case on the project workspace, calls
  `POST /bizsim/session/enter` to bind the run, and opens it. The host route
  `POST /bizsim/cases/new` remains for CLI/tests. A new run renders `not_ready`;
  an existing run keeps its records.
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
  in `lib/run-settings.ts` (`auto` is derived at H0, `custom` becomes the
  closest enum with its text in `note`), and `named_human` is a first-class
  evidence option.
- **Locale and tokens**: a `bizsim` namespace with `zh`/`en`; the surfaces use
  `ui-primitives` tokens, no hardcoded hex.
- **Ambient perception & optional host enhancements**: additive slots
  (`conversation.session.header.utilities`, `conversation.input.dock`,
  `sidebar.session.row.leading`, `sidebar.session.row.hover`, and
  `conversation.chat.turnTail`) render read-only status/progress/deliverable
  cards on bound BizSim sessions and return `null` on non-BizSim or `no-case`
  sessions; sidebar rows read passive store cache only. Guarded runtime
  `ctx.inject` mounts `/bizsim` & `/pace` (`commandUi`), `bizsim.cockpit.open`
  (`shortcuts`), and `workspaceFiles.changes` + `connection/reset`
  invalidation (`remote`), while Composer `SettingsEntry` adds a split quick
  pace popover and `ctx.sidebarRight.mounted` drives strict one-shot
  right-sidebar expand per bound session.

`dsh.client` in `packages/bizsim-pack/package.json` declares the bundle and its
sidebar/renderer/session/conversation/locale/workspace-controller/ui-workspace
package edges. The pack remains the only
client owner; no shell fork and no global DSH change.

## Brand

The pack occupies DSH's root-scoped `sidebar.brand.mark`, `sidebar.brand.name`,
and `conversation.hero.brand.mark` (`priority: -1`) slots: a compass mark and
`BizSim` in the expanded sidebar, the collapsed rail, and the blank-session
hero mark, keeping hero copy and host document title (`DSH Local Build`)
host-owned. No shell fork, no vendor edit.

## Language

The pack bundle sets a **Chinese locale base** through DSH's public `locale`
entry (`preference: zh`); a profile patch or a user Settings preference is
applied after the bundle and wins, and the pack never writes a profile/settings
row or calls `setLocale` ([R-005](../../openspec/rejected/platform.md#r-005)). A fresh profile therefore opens `zh`; a user
who prefers English selects it once in Settings → General, and the preference
persists. A shared profile with no preference also opens Chinese; that effect is
documented in the install manual.
Copy is Chinese prose with English identifiers; the boundary is owned by
[cockpit-copy](cockpit-copy.md).

## Limits

- The sidebar tab is a page type; it appears as the Start-page capsule and
  triggers one-shot right-sidebar expansion via `ctx.sidebarRight.mounted` on a
  bound BizSim session, after which the right-sidebar layout stays user-owned.
- The Decision view is a tab next to Chat; it replaces chat while reading, which
  is why the compact surface stays the glance.
- **Read-route root set & threat model**: `/bizsim/*` read routes (`/bizsim/projection`,
  `/bizsim/final`, `POST /bizsim/cases`, `GET /bizsim/run-settings`,
  `GET /bizsim/workspace`) run on a **single-user localhost** host (loopback
  only; no multi-tenant isolation or remote caller model). Read routes accept
  any local absolute directory that satisfies `isRunDir` (`state.json` and
  `RUN_RECORD.md` directly inside it, including standalone runs or cross-home
  bundles outside the DSH workspace registry), while rejecting relative paths
  and non-bundle directories (`not-a-run`) and keeping every artifact read
  contained inside the canonical run root (`G17`/`G18`). DSH 0.3.0 defaults
  route auth to `required`, so these reads declare `auth: 'anonymous'`
  explicitly to keep that localhost behaviour. Every **write** route stays
  stricter (host caller auth + `assertWorkspace` / `enterSession` containment).
- Every **write** (`POST /bizsim/cases/new`, `POST /bizsim/workspace/default`,
  `POST /bizsim/run-settings`, `POST /bizsim/session/enter`,
  `POST /bizsim/intake/import`) applies the host's own caller admission decision
  first (`ctx.connection.admit`: trust fence plus login cookie/Peer) and answers with its
  status; `GET /bizsim/run-settings` is a read. A host context without a callable
  `admit` refuses writes rather than serving them.
- The cases home reads project workspaces registered in the DSH workspace
  registry; a new project must be registered (picker or `bsim setup`) before its
  runs appear. A run is not a workspace; no root scan. A v8 run shows the FINAL
  link and no readiness word.
- A live screenshot probe needs a built Web client. The sidebar has no
  view-selection control; the visible `Decision` tab is the only path. The old
  `Open full case` button was removed because `activate` does not select a view.

## See also

- [run-state](run-state.md)
- [cockpit/projection spec](../../openspec/specs/cockpit/projection/spec.md)
- [cockpit/workspace-ui spec](../../openspec/specs/cockpit/workspace-ui/spec.md)
- [cockpit/live-ui spec](../../openspec/specs/cockpit/live-ui/spec.md)
- [cockpit/decision-ui spec](../../openspec/specs/cockpit/decision-ui/spec.md)
- [cockpit-copy](cockpit-copy.md)
- [client module map](../../packages/bizsim-pack/src/client/README.md)
