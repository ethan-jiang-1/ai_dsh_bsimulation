# Issue: Cockpit projection and surfaces — implementation

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

This is the **implementation** card of the cockpit v2 program (C2). It owns the
host projection and the two client renderings. The experience is the
[decision experience](2026-10-23-decision-experience.md) card; the data shape is
the [brief contract](../_archive/issues/2026-10-23-decision-brief-contract.md) card.

The change is **L3**: human approval of the scope is required before
`pnpm openspec:new`, and is recorded in the proposal's `## Approval`.

## 0. What exists, what changes

Today the projection returns `run_id`/`run_path`/`run_type`, `phase`, `status`,
`iteration`, `schema_version`, Basis counts, scenario names, panel
status/consensus/dissent, pending HITL, and FINAL path/existence; the client
renders them as rows and fetches once per cwd. This change replaces that with
the brief-centered projection in §1 and the two surfaces in §2, without a new
writer, a root scan, or a second HITL path.

Expected: a decider sees the call, one crux, and the ask in the sidebar and the
full case in the `Decision` view, both from one read-only projection; a legacy
or thin run says so instead of inventing a call, and a changed bundle is visible
without a reload.

Non-goals: no cockpit cases home or `runs/` scan (T-013), no dock or audit
drawer, no answer control, no trust score, no second file viewer or Markdown
renderer, no shell fork, no vendor edit.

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

- `brief` is the parsed `assessment/DECISION.json`, not a re-narration.
  `legacy: true` iff `run.schema < 9` (or absent), and only then `brief: null`,
  the FINAL link, and no readiness word. A v9 run whose `DECISION.json` is not
  written yet is **not** legacy: `brief: null`, `readiness.state: not_ready`,
  and `missing[]` names `brief` with the file/step that owns it.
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
  pack manifest, and add `uiConversation` and `locale` to the client module's
  `inject` array, which is currently `['slots', 'sidebarRightTabs']`
  (`src/client/client.js`). `binding(sessionId)` accepts a `SessionId`, so the
  sidebar does not need the `sessions` service. Register the locale namespace the
  way Trajectory does (`ctx.locale.register(NS, { zh, en })`; see the Trajectory
  client entry).
- The tab bar appears with at least Chat + Decision (other registered views may
  also appear); the shell remembers the per-session selection. A session without
  a run shows the empty state; the slot has no per-session visibility predicate,
  so do not fake one by unregistering.
- `Open full case` in the sidebar calls the session binding's view activation
  (`ctx.uiConversation.binding(sessionId).activate('bizsim-decision')`) the way
  the shell does. This is **public**: `ConversationBinding.activate(target)` is
  in the public contract
  (`vendor/dsh/packages/client/ui-conversation/src/client/conversation/assembly.ts`)
  and the shell calls it the same way
  (`vendor/dsh/packages/client/ui-conversation/src/client/apply.ts`). No
  text-only fallback is required.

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
  timezone. While a surface is visible, poll a conditional GET at **≤2s**; pause
  while hidden; refetch immediately on window focus. SSE on the same
  `webServer` is the upgrade if the poll is measurable; do not ship a
  fetch-once page.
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

## 未决问题

- Human approval of the L3 scope and the one-change map (method requirement;
  record it in the proposal's `## Approval`). Everything else is settled: the
  `activate` API is public, C1 owns the brief schema, and the liveness mechanism
  is the visible-surface poll above.

## 下一步

After `2026-10-23-decision-brief-minimum` archives, open
`2026-10-23-cockpit-decision-surface` with
`pnpm openspec:new 2026-10-23-cockpit-decision-surface --issue 2026-10-23-cockpit-projection-ui --count 1`,
flip `毕业门: 已过` in that creation commit, declare `cockpit` in
`## Capabilities`, implement, archive, then record `## 落地关联` and close this
card.

## 方案与取舍

| Option | Verdict | Why |
|---|---|---|
| Sidebar-only, no main view | rejected | the 5-minute read needs width; the C0 readers used the whole brief, and the sidebar is a glance (D29) |
| Main `conversation.view` tab only | rejected | the decision is usually read beside the chat; the tab replaces chat while reading |
| Two surfaces, one projection, one store | chosen | the compact surface is a subset of the same fields, so the two cannot drift into two narratives |
| SSE first | deferred | a conditional GET at ≤2s is bounded and keeps one transport; SSE is an upgrade only if the poll is measurable |

## 验收标准

- The projection returns the documented shape for `runs/sample-1` (legacy:
  schema < 9, `brief: null`, no readiness word), for the C1 positive v9
  fixture, and for a v9 run with no `DECISION.json` (`not_ready` +
  `missing: brief`, never `legacy`); a non-run path is 404.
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
- capabilities: `cockpit` (primary). The existing projection and read-only-tab
  requirements are MODIFIED, and the `conversation.view` surface is ADDED. No
  `host-boundary` change: `@deepseek-ai/dsh-client-ui-conversation` is already in
  the pinned DSH release and is loaded through `dsh.client.inject`, not a pack
  source import.
- why_this_many: the projection, the two surfaces, and their states are one
  client contract; the content is C1 and is already separate.
- not_split_because: the two surfaces share one store and one projection; a
  second change per surface would duplicate the contract.
- landing_order: 2 (after C1)

## 落地关联

- change: `2026-10-23-cockpit-decision-surface` (archived 2026-10-23)
- verification: `pnpm test` 322/322; `pnpm verify` 9/9; `pnpm openspec:check`
  PASS; the live projection route returned the v9 shape for a fresh v9 case and
  `legacy` for `runs/sample-3`; the page mount screenshot is
  `runtime/e2e/c2-page.png` with 0 console errors. The full cockpit surface
  matrix was not run; see the change's Deviation Register.
- triggers: T-004 waits for a real BP + human reviewer; T-013 is eligible only
  if a user must choose among cases; no other trigger fired.
