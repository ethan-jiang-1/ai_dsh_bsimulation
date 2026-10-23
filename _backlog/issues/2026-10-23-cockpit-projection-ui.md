# Issue: Cockpit projection and surfaces — implementation

> 立卡: 2026-10-23 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

This is the **implementation** card of the cockpit v2 program (C2). It owns the
host projection and the two client renderings. The experience is the
[decision experience](2026-10-23-decision-experience.md) card; the data shape is
the [brief contract](2026-10-23-decision-brief-contract.md) card.

## 1. Projection v2

One host projection per run, read-only. It returns the brief plus the evidence
around it; it never writes a run file and never scans a runs root.

```text
{
  "run": { "id", "path", "type", "iteration", "schema", "updated_at", "as_of" },
  "readiness": { "completeness", "evidence", "judgments", "state" },
  "brief": { ...the DECISION.json shape, or null... },
  "missing": [{ "field", "why", "owner_file", "next_action" }],
  "process": { "level", "steps", "refusals", "gates", "conditions" },
  "ask": { "question", "options", "recommended", "hitl", "recorded" },
  "provenance": { "source_digest", "sources", "reviewed_by", "as_of" },
  "audit": { "dids", "sources", "decisions", "checks" },
  "legacy": true | false
}
```

- `brief` is the parsed `assessment/DECISION.json`, not a re-narration. If the
  file is absent (v8 or earlier for the brief; v8 is still a current run),
  `legacy: true`, `brief: null`, and the
  surfaces show the FINAL link and no readiness word.
- `missing[]` is the teaching surface: every absent field carries why it is
  absent, the file/step that owns it, and the next action. "sensitivity: not
  computed — `scenarios/SCENARIOS.md` has no sensitivity row; ask the analyst to
  run `bsim calc`" is a valid entry.
- `readiness` is derived by the same function the gates use; do not compute a
  second reading in the client.
- Read only known files. A half-written JSON returns a degraded projection
  (`basis: null`, `errors: [...]`), never a 500 that blanks the surface.
- No cache on the host; the client holds one store.

## 2. Client surfaces

### 2.1 Sidebar `Brief`

The existing `sidebarRightTabs` page type and Start capsule stay. The body is
rebuilt for the compact surface: two cards, no tables, ~390px, the same fields
as the view, a subset.

### 2.2 Main `Decision` view

Register one `conversation.view` entry, the way Trajectory does:

```js
ctx.slots.inject('conversation.view', () => ctx.slots.register({
  name: 'conversation.view',
  id: 'bizsim-decision',
  order: 20,
  locale: NS,
  label: () => t('view.decision'),
}, DecisionView))
```

- Add `@deepseek-ai/dsh-client-ui-conversation` to `dsh.client.inject` in the
  pack manifest; add a locale namespace for the tab label and the surface copy.
- The tab bar appears with two views (Chat + Decision); the shell remembers the
  per-session selection. A session without a run shows the empty state; the slot
  has no per-session visibility predicate, so do not fake one by unregistering.
- `Open full case` in the sidebar calls the session binding's view activation
  (`ctx.uiConversation.binding(sessionId).activate('bizsim-decision')`) the way
  the shell does. Confirm that method is public in the client slot catalog before
  relying on it; if not, the CTA is text-only.

### 2.3 One store, two renderers

- A client store keyed by run path holds one projection; both surfaces subscribe.
  One refresh updates both; neither fetches its own copy.
- The compact renderer selects a subset of the same fields. It must not
  rephrase: the call line, the crux line, and the ask line are the same values.
- The surface components share `ui-primitives` tokens; no hardcoded hex, no
  bespoke styling system.

### 2.4 No write, one answer path

- The cockpit never writes a run file, never scans `runs/`, never answers HITL.
- Both surfaces say "answer in the composer"; the `ui-user-questions` card stays
  the only answer path.
- FINAL opens in the existing document preview / `present` card; the raw
  `/bizsim/final` route stays a test/other-client fallback.

## 3. Liveness, states, resilience

- **Freshness**: show `as_of` from `state.json.updated_at` with the local
  timezone. Refetch on window focus and when `updated_at` changes; a conditional
  GET is enough. SSE on the same `webServer` is the upgrade only if needed.
- **Changed while open**: a bundle that changes under the surface shows "updated
  since you opened this", not a silent re-render that looks like a different
  decision.
- **States**: no workspace, no run, not a run bundle, legacy, `not_ready`,
  pending, decided/closed, blocked, stale, mid-write. Each has its own copy; no
  fake data in any of them.
- **Resilience**: a truncated `basis.json`/`DECISION.json` returns a degraded
  projection with an error list; the surface stays usable.
- **Performance**: the projection reads a bounded set of known files; no
  directory walk, no cache with stale invalidation.

## 验收标准

- The projection returns the documented shape for `runs/sample-1` (legacy) and
  for a v9 run with `DECISION.json`; a non-run path is 404.
- The client registers the sidebar tab and the `Decision` view; the view label
  follows `zh-CN`/`en`; the tab appears next to Chat/Trajectory.
- Both surfaces render the same call/crux/ask from one store; one refresh updates
  both; no second fetch.
- Mutating `state.json` while the view is open updates the `as_of`/call within
  2s without a reload.
- A truncated `basis.json` shows a degraded surface, not an error page.
- Dark + `zh-CN` + 390px and 1280px screenshots; keyboard-only pass; no console
  errors; no hardcoded hex.
- The read-twice hash test leaves the run bundle byte-identical.
- No answer control exists on either surface; the H2 answer appears once, in
  `decisions/DECISIONS.md`, and the brief quotes it.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: `2026-10-23-cockpit-decision-surface`
- why_this_many: the projection, the two surfaces, and their states are one
  client contract; the content is C1 and is already separate.
- not_split_because: the two surfaces share one store and one projection; a
  second change per surface would duplicate the contract.
- landing_order: 2 (after C1)

## 落地关联

- change: none yet (planned: `2026-10-23-cockpit-decision-surface`)
