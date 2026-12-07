# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-625` | Active run advances phases/timestamps; partial process snapshot lacks `checks`/`pev.findings` | `useProcess` and `useStudio` stay frozen until window focus; `ProcessTab` throws `TypeError` | `tests/contracts/cockpit-studio.spec.mjs` :: `useProcess and useStudio refresh when projection advances without polling storms and ProcessTab tolerates missing checks or pev.findings` |
| `BUG-626` | `ExpertToolCard` mounts before projection/studio hydrate | Artifact open button and panelist verdict badge never appear after cache loads | `tests/contracts/cockpit-expert-onboarding.spec.mjs` :: `ExpertToolCard reactively reveals artifact open button and panelist verdict badge when projection and studio hydrate after mount` |
| `BUG-627` | Clicking Copy One-Pager inside compact `CaseDocActions` menu | Menu closes immediately while static trigger hides `copied`/`copyFailed`/`emptyFinal` status | `tests/contracts/cockpit-intake-concierge.spec.mjs` :: `CaseDocActions compact menu surfaces copied, failed, and empty feedback after menu closes` |

## Context

- Deterministic software plane (`packages/bizsim-pack/src/client/`).
- Checked rejected: `R-001`, `R-037`, `R-042`.

## Goals / Non-Goals

- Goals: reactive fingerprint-gated updates for `useProcess`/`useStudio`, defensive null guards in `ProcessTab`, subscription-driven `ExpertToolCard` hydration, and visible `role="status"` feedback in compact `CaseDocActions`.
- Non-Goals: adding separate polling intervals for `process` or `studio` (forbidden by single-store architecture).

## Decisions

1. **Fingerprint-gated `onStoreData` refresh**: `projectionFingerprint(key)` hashes `path|phase|iteration|updated_at|readiness|hitl`. The first projection after mount establishes baseline without double-fetching; only actual state transitions trigger `fetchProcess`/`fetchStudio`.
2. **Scoped `onStudioVerdicts` + `onStoreData` in `ExpertToolCard`**: guarded behind `typeof React.useState === 'function' && typeof React.useEffect === 'function'` so both real React renders and legacy direct-call unit tests work seamlessly; non-panelist roles skip verdict subscriptions.
3. **Inline `role="status"` badge in compact `CaseDocActions`**: keeps the compact menu trigger concise (`docActions.menu`) while surfacing transient copy feedback cleanly for sighted and screen-reader users.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| active run advancing / narrow doc preview | unchanged | unchanged | refreshes automatically on phase advance | refreshes automatically + null-safe | unchanged |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `sidebar.right.tab.document.actions` | compact header ResizeObserver (`< 300px`) | Document action bar folds cleanly and keeps status visible |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Putting `useProcess` and `useStudio` on independent 2s `setInterval` timers: rejected as wasteful and violating the single-store polling contract (`cockpit-client.spec.mjs` asserts single 2s poll).
- Keeping the compact menu open after clicking Copy: rejected because it obscures the document content right below the action bar.
- Promote to openspec/rejected/: no (local implementation fixes)

## Risks / Trade-offs

- None; identical 2s projection polls produce identical fingerprints and trigger zero extra fetches.

## Migration Plan

none
