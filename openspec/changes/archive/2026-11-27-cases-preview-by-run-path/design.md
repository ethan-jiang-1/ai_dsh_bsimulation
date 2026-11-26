# Design: cases-preview-by-run-path

## Context

`Cases` lists filesystem run directories (`row.path`) along with whatever `sessionId` is recorded in each run's `state.json`. When workspaces are migrated, sessions are cleared, or the recorded session was rebound to another run via `/bizsim/session/enter`, `selected.row.sessionId` no longer resolves to `selected.row.path`. Because `CaseDetailPane` called `cwdKey({ sessionId: selected.row.sessionId, cwd: selected.row.path }, selected.row.path)`, `cwdKey` prioritized `session:<id>` and dropped the run path.

## Goals / Non-Goals

- Goals:
  - Always preview the selected filesystem case by `selected.row.path` (`/bizsim/projection?run=...`).
  - Route `CaseDetailPane` `FINAL` link to `/bizsim/final?run=<path>` rather than a potentially stale or rebound `sessionId`.
  - Surface `view.error` with a localized error state (`brief.unreadable`) instead of silently falling back to `StateBox(question)` without error context.
- Non-Goals:
  - Do not change `cwdKey` for active conversation panels (`SessionHeaderChip`, `CaseProgressDock`, `CockpitHub`, `DecisionView`).

## Decisions

- Pass `selected ? selected.row.path : null` directly to `useProjection(key)` inside `CaseDetailPane` (`projectionUrl` treats non-`session:` paths as `?run=...`).
- Pass `sessionId: null` into `briefNotReady` / `briefDocument` inside `CaseDetailPane` so preview `FinalLink` builds `?run=<selected.row.path>`.
- Branch on `view.error && !p` before `!p` to render `bsim-state bsim-state--error` with `tr(t, 'brief.unreadable')`.

## Alternatives

- Teaching `store.mjs` `cwdKey` to prefer `cwd` when `sessionId` is supplied: rejected because active session views rely on `session:<id>` to follow runtime `/bizsim/session/enter` bindings.

## Risks / Trade-offs

- Inside the Cases hub read-only preview pane, clicking evidence doc links uses standard fallback / `/bizsim/final?run=...` rather than attaching a potentially stale session id, avoiding cross-run mismatches.

## Migration Plan

- Single-component update in `surfaces/cases.mjs`, rebuild `client.js`, add contract test in `tests/contracts/cockpit-cases-client.spec.mjs`.
