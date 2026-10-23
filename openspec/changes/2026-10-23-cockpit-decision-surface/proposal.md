# Proposal: 2026-10-23-cockpit-decision-surface

## Why

The v1 cockpit is a run-state monitor: the projection returns `phase`, `status`,
`schema_version`, row counts, a panel label, and a HITL enum, and the sidebar
renders those as rows. It ignores the brief, the per-lens evidence, the gaps,
and the ask; a user cannot see the call or decide from it. The client also
fetches once per cwd, so a live run looks frozen, and it hardcodes hex colors
and English labels.

C1 (`2026-10-23-decision-brief-minimum`, archived 2026-10-23) added the authored
`assessment/DECISION.json`, the derived readiness, the `brief` gate, and the
rendered `## Decision brief` region. The cockpit now has a content contract to
read. This change is the view: one projection, a compact sidebar `Brief`, and a
full `Decision` conversation view, with no writer, no root scan, and no second
HITL path.

## What Changes

- Replace the v1 projection with the v2 shape: `run`, `readiness`, `brief`,
  `missing[]`, `process`, `ask`, `provenance`, `audit`, `final`, `legacy`, and
  `errors[]`. `legacy` is `run_schema_version < 9`; a v9 run without the brief is
  `not_ready`; a half-written JSON returns a degraded projection, not a 500.
- Rebuild the right-sidebar `Brief` body as the compact surface: the call, one
  crux, the ask, and the FINAL link; no tables, no `phase`/`status`/`schema`
  words, no hardcoded hex.
- Register one `conversation.view` `bizsim-decision` entry with a locale label
  and the full eight-block case; `Open full case` activates it through the
  public `ConversationBinding.activate`; the shell keeps the per-session tab.
- Add one client store keyed by run path; both surfaces subscribe; a visible
  surface polls a conditional GET at ≤2s, pauses when hidden, and refetches on
  focus.
- Add the manifest/client inject edges (`@deepseek-ai/dsh-client-ui-conversation`,
  `uiConversation`, `locale`) and the locale namespace; the surfaces use
  `ui-primitives` tokens.
- Keep one read path: no write, no `runs/` scan, no answer control, no second
  file viewer or Markdown renderer.

明确不做：no cockpit cases home or root scan (T-013); no dock or audit drawer;
no trust score or confidence percentage; no cross-run profile; no shell fork; no
vendor edit; no new state or event store; no second HITL path.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: the host projection becomes the v2 brief-centered shape; the client
  keeps the read-only sidebar tab and adds one `conversation.view` decision
  surface over one store.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/projection.mjs`,
  `src/client/client.js`, `package.json` (`dsh.client.inject`), the client
  locale namespace in the bundle, `tests/lib/cockpit.test.mjs`,
  `tests/contracts/cockpit-client.test.mjs`, `docs/design/40-cockpit.md`,
  `openspec/specs/cockpit/spec.md`, and `docs/spec-trace.md`.
- Compatibility: the host route paths and the sidebar tab id are unchanged; the
  projection is a new shape (C1 is the only content contract). A v8 run keeps
  its brief-legacy projection; no run bundle is written or migrated.
- Acceptance: the issue's `## 验收标准`; the projection/client contract tests;
  the read-twice hash; `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-23-cockpit-projection-ui`
- change_count: 1
- why_this_many: the projection, the two surfaces, and the one store are one
  client contract; the content is C1 and is already separate.
- not_split_because: the two surfaces share one store and one projection; a
  second change per surface would duplicate the contract.
- landing_order: 2 (after `2026-10-23-decision-brief-minimum`)

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: can one read-only projection feed a compact sidebar and a
  full decision view from one store, with no write, root scan, or second HITL
  path?
- adjacent contracts: `decision-brief` (read only), `host-boundary` (no change;
  the client package is already in the pinned release), `run-protocol` (read
  only)
- evidence seam: C1's positive v9 fixture and `runs/sample-1` as legacy; the v1
  cockpit screenshots for the pre-change state
- not in scope: cockpit cases home (T-013), dock/audit drawer, cross-run
  profile (T-010), execution/retro (T-008), Monaco-style file viewer
- triggered policies: none: no policy triggered; no vendor edit and no second
  state writer

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: one read-only projection; one store; no write/root scan/HITL; no
  new authority; keep the native sidebar tab and the pinned DSH release; no
  shell fork; stop and return to the issue if a second data path is needed.

## Routing

- level: L3
- owner files: as `## Impact`
- single home: `openspec/specs/cockpit/spec.md`; the projection shape lives in
  `src/cockpit/projection.mjs`
- discovery entry: `_backlog/issues/2026-10-23-cockpit-projection-ui.md` → this
  change → the `cockpit` spec
- earliest capture layer: the host projection and the client store
