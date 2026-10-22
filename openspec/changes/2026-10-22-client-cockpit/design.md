# Design

## Context

DSH client plugins declare `dsh.client`, ship `exports["./client"]`, and load a
`window.__ModuleLoader__.load` bundle. Slots are typed; a right-sidebar tab type
registers into `ctx.sidebarRightTabs` and the keyed
`sidebar.right.pane.tab`/`.title` seats. The pack has no client bundle and no
host projection. A browser cannot read `runs/`; a Typert Remote would require
generated artifacts and a build the pack does not have.

## Goals / Non-Goals

Goals: one pure host projection; two read-only HTTP routes; one client tab type
that fetches by session cwd; FINAL link; zero writes; no shell fork.

Non-goals: a write path, a second state file, a global DSH change, a Team board
duplicate, or a searchable run browser.

## Decisions

1. **Projection:** `buildProjection(runDir)` reads `state.json`,
   `basis/basis.json`, `scenarios/SCENARIOS.md`, `panel/PANEL.md`, and the FINAL
   path; it returns the small schema in the proposal. It never writes.
2. **Read path:** a pack-owned host route on `ctx.webServer`
   (`/bizsim/projection`, `/bizsim/final`) is the single read path. It accepts
   only an absolute directory with `state.json` and `RUN_RECORD.md`, reads only
   the known files, returns 404/400 otherwise. The client never scans `runs/`.
3. **FINAL:** `/bizsim/final?run=...` returns `text/markdown` for an existing
   `deliverables/FINAL.md`; the tab links to it in a new browser tab. No write.
4. **Client tab:** the bundle registers one page type (`dsh-bizsim-pack`,
   kind `bizsim-cockpit`) plus its body/title. A page type is opened from the
   right-sidebar add-tab menu; the run is opened at the session cwd.
5. **Session cwd:** the component reads `useSessions` for the current
   `sessionId`'s `cwd`; it never lists a runs root. A run outside the cwd is
   shown only if the host passes it explicitly; v1 passes the cwd.
6. **Read-only:** no button writes; the “adjust the Lead” path is a future
   `session/prompt` idea, not in v1. HITL is an indicator, not a second answer
   control (`ui-user-questions` owns that).
7. **No shell fork:** the tab uses the shipped slot declarations; no new page
   route and no app shell change.
8. **Bundle:** `src/client/client.js` is a small prebuilt `__ModuleLoader__`
   wrapper using `react.createElement`; the pack stays plain JS and has no
   client build step. `dsh.client.inject` names the sidebar/renderer/session
   packages so the tab seats exist.
9. **Projection shape is additive:** a field may be added; existing fields keep
   their meaning. No run-contract bump.
10. **Tests:** a pure projection test, a route contract test (handler with fake
    req/res), and a mount smoke that evaluates the bundle with a fake loader and
    Cordis ctx, asserting type/body/title registration.

## Alternatives

- **Typert Remote:** type-safe but needs generated remote artifacts/build; the
  pack is plain JS. Rejected for v1; a future typed Remote can replace the
  route without changing the tab.
- **Client reads run files via a generic workspace API:** a second read path
  and a scan; the card forbids it. Rejected.
- **New shell page/route:** forks the Web shell. Rejected.
- **Auto-open the tab on every session:** the right sidebar's layout is user
  owned; a tab type in the add-tab menu is the minimal non-intrusive seat.

## Risks / Trade-offs

- The route trusts the `run` path; it validates a run bundle and reads only
  known names, but a local caller can point it at any run bundle. The data is
  the same read-only projection, not a secret store.
- A page type is discoverable via the right-sidebar add-tab menu, not
  automatically visible. The probe/mount smoke proves the registration; a live
  page probe can open it when the Web profile is built.
- The hand-written bundle must keep the loader wrapper stable; the mount smoke
  catches wrapper/export drift.
- A page type has no resource address; opening is by kind. That matches the
  “one tab” requirement.

## Migration Plan

No state migration. The projection is additive; the route appears only when the
host webserver is present; the client bundle appears when the pack is installed
as a bundle with the sidebar/renderer packages.
