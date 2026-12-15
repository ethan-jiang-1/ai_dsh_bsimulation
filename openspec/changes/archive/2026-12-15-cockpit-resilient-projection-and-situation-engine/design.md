# Design

## Context

- Plane: deterministic software plane (read-only host HTTP projections + browser client store/situation engine + additive slot consumption).
- Checked rejected: `R-037`..`R-046` (`cockpit`); strictly read-only (`R-037`), no `conversation.composer` overlay (`R-038`), optional DSH services accessed only via `ctx.get(...)` (`R-041`), token-only & i18n-keyed (`R-042`), strict 3-layer client DAG (`contract/` <- `<domain>/` <- Assembly).

## Goals / Non-Goals

- Goals:
  - Enrich read-only `RunProjection` (`observed_at`, `run.status`, `run.revision`, `simulation.method`, `pack_compat`, `blockers`, `candidates`, `research`, `publish`, `lineage`, `decisions`, `feedback_notes`, optional session `breaker`) and keep `StudioSourceItem.readiness` typed in client `types.ts`.
  - Add `syncStale` + `lastSuccessAt` resilience, `no-run` cache eviction, expanded `projectionFingerprint`, and expanded `watchWorkspaceFiles` targets in client store/enhancements.
  - Derive uniform `(stage, owner, fault)` situations via pure `deriveCaseSituation()` incorporating DSH `connection.state` and `userQuestions` live state, freezing mutating/drafting actions when `syncStale`, `disconnected`, or `corrupt`.
- Non-Goals:
  - Redesigning Decision Desk layout (Change B2) or right-sidebar adaptive Brief / GoalBar / tool views (Change B3).

## Decisions

1. **Dedicated `src/cockpit/projection-enrichment.ts`**: Isolate the new read-only collectors (`collectPackCompat`, `collectBlockers`, `collectCandidatesState`, `collectResearchState`, `collectPublishState`, `collectLineageState`, `collectDecisions`, `collectFeedbackNotes`) from `projection.ts` so cyclomatic complexity stays well below `40` and `R-037`/`R-021` read-only guarantees stay verifiable.
2. **Optional `breaker` threaded via `RegisterCockpitRoutesOptions`**: `retry-breaker.ts` exports `readRetryBreakerSnapshot(tracker, sessionId)` (read-only). `src/index.ts` passes its session-scoped `breakerTracker` into `registerCockpitRoutes`, attaching `breaker` when an active trip exists for the session without adding disk state.
3. **Pure `deriveCaseSituation()` in Layer 0 `contract/situation.ts`**: Zero DOM/React imports, returning i18n keys (`headlineKey`, `detailKey`, `ownerKey`, `faultKey`), `tone`, and `canAct` freeze boolean consumed cleanly by `view-model.ts`, `ambient.tsx`, and `cases/case-card.tsx`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `no_run` / explicit `no-run` | Unlinked/other runs only | Empty / clear cached data | Not shown | Empty | Interactive blank intake; stale cache cleared |
| Healthy middle state (`basis_frozen`/`simulated`/`reviewed`/`candidate_review`) | Stage + owner cue + healthy liveness | Updated via expanded fingerprint & watches | Reflects live revision, candidates, research, pack_compat | Live phase + steps | Active `canAct: true`; composer unlocked |
| Transient fetch failure (`syncStale: true`) | Keeps last data cleanly | Preserves prior view + stale indicator | Keeps last view + stale banner | Keeps prior data + stale notice | Freezes draft/resume CTAs (`canAct: false`) until fresh fetch succeeds |
| Disconnected (`connection.state !== 'connected'`) / `breaker_tripped` / `blocked` / `pack_drift` | Shows fault/attention badge cleanly | Surfaces fault/blocker/compat cue | Surfaces deterministic 3-axis situation cue | Shows matching fault state | `canAct` frozen on disconnected/corrupt; HITL cue preserved on blocked |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `connection` service (`state.getSnapshot()` / `state.subscribe()`) | `vendor/dsh/packages/client/connection/src/client/index.ts:282-288` | Emits `'connecting' | 'connected' | 'disconnected' | undefined`; accessed defensively via `ctx.get('connection')` (`R-041`) |
| `sessions.list` & `faceOf('userQuestions')` | `vendor/dsh/packages/client/ui-user-questions/src/client/index.ts:311-330` | `binding.session.projections.faceOf('userQuestions').getSnapshot()` exposes `active` pending/continued questions by `callId` |
| `workspaceFiles.changes(sid, targetPath, lifetime)` | `packages/bizsim-pack/src/client/contract/enhancements.tsx:152-234` | Accepts additional case subdirectories (`decisions`, `human`, `research`, `logs`, `candidates`) and `state.json` cleanly |

- [ ] Failure & degraded error paths (`syncStale` fetch rejection, corrupt artifacts, unreadable ledger) verified without unhandled rejection or dropped context
- [ ] Rapid double-click / race concurrency guarded (generation token `isCurrent` + `syncStale` action freeze)
- [ ] `CaseCard` & `SessionHeaderChip` / `CaseProgressDock` tokens remain bilingual and overflow-free
- [ ] Optional Cordis services resolved strictly via `ctx.get(...)` with zero top-level `inject` expansion (`R-041`)

## Alternatives

- Polling `/bizsim/projection` faster instead of expanding `watchWorkspaceFiles` and observing `connection` / `userQuestions`: rejected because faster polling wastes host I/O while missing immediate `DECISIONS.md` / `FEEDBACK.md` / disconnect transitions.
- Promote to openspec/rejected/: no (local-only read projection enrichment and 3-axis client derivation reinforcing existing R-037 and R-041 boundaries)

## Risks / Trade-offs

- Adding `projection-enrichment.ts` and `situation.ts` triggers `doc-structure.spec.ts` (`packages/bizsim-pack/src/README.md`, `src/client/README.md`, `tests/lib/README.md`, `tests/contracts/README.md`) and `baseline-guard` (`maxUncovered`); register every file and target >= 95% branch/line coverage.

## Migration Plan

none
