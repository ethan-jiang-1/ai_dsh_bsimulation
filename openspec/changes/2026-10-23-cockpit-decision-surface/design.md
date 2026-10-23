# Design

## Context

- C1 (archived 2026-10-23) makes `assessment/DECISION.json` the authored brief,
  renders a marked `## Decision brief` region, derives readiness, and adds the
  `brief` gate. The v9 positive fixture and the legacy `runs/sample-1` exist.
- v1's projection returns run state, Basis counts, scenario names, a panel
  label, pending HITL, and FINAL existence. The sidebar renders it as rows; it
  fetches once and hardcodes hex/English. The v1 review found the fetch-once,
  unguarded JSON parse, no `as of`, hardcoded hex, and no locale.
- The two surfaces are D29: a compact right-sidebar `Brief` and a full
  `conversation.view` `Decision`. `ConversationBinding.activate(target)` is
  public (`ui-conversation/src/client/conversation/assembly.ts`) and the shell
  calls it (`ui-conversation/src/client/apply.ts`).

## Goals / Non-Goals

Goals:

- One read-only v2 projection: the brief, readiness, missing fields, the ask,
  provenance/audit, and a legacy flag; degraded on half-written JSON.
- One client store; a compact sidebar and a full view reading the same values.
- A visible-surface poll at ≤2s, paused when hidden, immediate on focus.
- Locale (`zh-CN` first, English parity) and `ui-primitives` tokens.

Non-Goals:

- No cockpit cases home or `runs/` scan (T-013); no dock/audit drawer; no answer
  control or second HITL path; no trust score; no second file viewer or shell
  fork; no vendor edit; no new state/event store.

## Decisions

1. **The projection is the only read path.** It returns the v2 shape and reads
   only known bundle files. The client never reads `state.json` or `runs/`
   directly; the host route remains `/bizsim/projection`.
2. **`legacy` is a schema fact.** `run_schema_version < 9` (or absent) is
   `legacy`; a v9 run without a brief is `not_ready` with `missing[]`. The
   client shows the FINAL link and no readiness word only for `legacy`.
3. **One store, two renderers.** A module-level store keyed by run path holds
   one projection and notifies both surfaces. The compact renderer selects the
   same fields; it does not rephrase.
4. **Poll a conditional GET while visible.** A visible surface polls at ≤2s and
   pauses when hidden; focus refetches immediately. SSE on the same
   `webServer` is the upgrade if the poll is measurable.
5. **Use native surfaces.** Keep the existing `sidebarRightTabs` type and Start
   capsule; register one `conversation.view` entry the way Trajectory does. Do
   not fake a per-session visibility predicate by unregistering.
6. **`Open full case` uses the public binding.** `ctx.uiConversation.binding
   (sessionId).activate('bizsim-decision')`; the manifest adds the
   `ui-conversation` package and the module inject adds `uiConversation` and
   `locale`. `binding(sessionId)` accepts a `SessionId`, so `sessions` is not
   needed.
7. **Locale and tokens.** Register a `bizsim` namespace with `zh`/`en`; the tab
   label follows the active locale. Replace hardcoded hex with the
   `ui-primitives` tokens; no bespoke styling system.
8. **No write.** The client never writes a run file, answers HITL, or scans
   `runs/`; FINAL opens in the existing preview/`present` card.

## Alternatives

- **Sidebar-only.** Rejected: the 5-minute read needs width; the C0 readers used
  the whole brief, and the sidebar is a glance (D29).
- **Main view only.** Rejected: the decision is usually read beside the chat;
  the tab replaces chat while reading.
- **SSE first.** Deferred: a conditional GET at ≤2s is bounded and keeps one
  transport; SSE is an upgrade only if the poll is measurable.
- **Per-surface fetch.** Rejected: two copies drift; one store keeps the call,
  crux, and ask identical.
- **Read `runs/` in the client.** Rejected: a root scan is the T-013 namespace
  and would make the cockpit a second authority.

## Risks / Trade-offs

- **No DOM test in the keyless suite.** The client bundle is tested by loading
  it with a fake loader and asserting registrations/inject, plus static checks
  for no hex, no `runs/` scan, and no answer control. The browser screenshot and
  keyboard pass are the live check; if unavailable, record the deviation.
- **Poll cost.** A ≤2s conditional GET is cheap but not free; hidden surfaces
  pause, and SSE is the upgrade.
- **Bundle size.** The one-file bundle grows; keep the components small and the
  copy in the locale namespace.
- **Surface drift.** One store and one projection; a test asserts both
  renderers read the same call/crux/ask values.
- **Post-H2 freshness.** The projection reads the re-rendered brief; a stale
  region is a C1 gate failure, not a UI concern.

## Migration Plan

None. The projection shape changes in place; the route paths, sidebar tab id,
and run bundles are unchanged. A v8 run is `legacy` and shows the FINAL link.
Rollback is the projection/client files; no state or spec migration.
