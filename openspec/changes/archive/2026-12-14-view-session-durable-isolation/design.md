# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-735 | host restart with a `mode: 'view'` session still persisted | restored viewer sees typed tools, writes `scenarios/`, claims `state.session_id` | `tests/lib/host/host-typed-tools.spec.ts :: mode=view viewer session remains read-only and never hijacks session_id after host restart` |

## Context

- Deterministic software plane: `enterSession` (`src/host/workspace.ts`) is the only writer of view mode; `activeLeadCaseDirOf`, `installSessionLink`, and the typed-tool `when`/`guard` read `isHostViewSession`.
- The case itself cannot carry the flag: `R-019` forbids a second state writer (so no viewer mark in `state.json`), `R-020` owns the read-only `mode: 'view'` and the legacy `cwd === run` refusal, and an unclaimed case (`session_id: null`) is exactly the case a viewer may look at, so a case-side record would have no owner slot.
- DSH persists the session log (`working-directory/change`, turns) but the host may not emit custom session event types (host-boundary spec), so the mode cannot ride the event log.
- The host already owns one durable directory for its own state: `<home>/logs` (`bizsim-host.jsonl`), resolved by `hostStateDirOf`.
- Checked rejected: `R-019`, `R-020`, `R-023` (`pnpm openspec:rejected --domain run`); no route reopens.

## Goals / Non-Goals

- Goals:
  - One durable fact: a viewer session keeps a host-owned mark under the host state directory, so any later host process recognises it.
  - Keep the existing in-process path (child contexts share the module) and the no-home fallback working.
  - Clear the mark on every transition out of view mode: explicit bind, reset, retire, and viewer retirement.
- Non-Goals:
  - Pruning stale marks for sessions that no longer exist (a stale mark fails closed until an explicit bind/reset).
  - Changing who may open a viewer, or which tools a bound Lead sees.
  - Adding a second durable store for any other session mode.

## Decisions

1. **One file per session** at `<hostStateDir>/view-sessions/<session-id>.json`: existence is the fact, so an unreadable body cannot silently grant write access. The id is validated against `/^[A-Za-z0-9._-]+$/` so a hostile id cannot traverse.
2. **The process-local set stays** as the fast path and as the fallback when `hostStateDirOf` returns `null` (bare test contexts, home-less boots). `isHostViewSession` checks the set, then the file; `mark` and `clear` update both. The two can disagree in one direction only: a failed durable write leaves the memory mark (fail-closed for this process), and a second host process sees what the file says (a stale set can only add refusals, never grant access).
3. **Write and read failures never throw from `enterSession`**: any mark write/clear failure is logged through `logHost` and the in-process set still holds the mark (the process stays read-only; a restart loses it, which is the documented cost of a non-durable home). An unreadable mark file is treated as **present** (`isHostViewSession` returns true and says why), so an unreadable state directory cannot demote a viewer.
4. **The check is one `lstat`**: `isHostViewSession` already runs on tool resolution and session events; a stat on a small file is cheaper than keeping a second durable index in sync.
5. **The mark is cleared only after a committed move**: `mode: 'reset'` clears it after `workingDirectory.set` succeeds and restores it on failure; `bind` and `retire` keep their existing transactional clear. A refused reset must not demote a viewer (found by the independent review).
6. **The location is named in the data card**: `$DSH_HOME/logs/view-sessions/<session-id>.json` is a row in `docs/architecture/data-and-storage.md` with its own retention ("do not delete while sessions may resume"), because `logs/` otherwise means deletable telemetry and this fact is authoritative for `R-020`.

## Alternatives

- Record the mode in `state.json`: rejected by `R-020` (breaks the single-writer/multi-session semantics).
- Emit a custom DSH session event and read it back: rejected by the host-boundary spec ("SHALL NOT emit custom session event types") and it would edit no vendor file only by luck.
- Treat any session whose persisted working directory is a case it does not own as a viewer: rejected because a bound Lead on an unclaimed case is a legitimate, writable state (the owner claim happens on bind).
- Promote to openspec/rejected/: no (R-020 already owns the route and this change only enforces it)

## Risks / Trade-offs

- A corrupt or unreadable mark file cannot grant write access (existence is the fact), but a *deleted* mark does; nothing in the product deletes it except an explicit bind/reset/retire.
- The mark directory lives under the host state directory; `runtime:clean` protects the `harness-home` slot (it prunes `runtime/tmp` and old `runtime/logs` files only), and the data card now states the retention, so the file is neither silently garbage-collected nor mistaken for deletable telemetry. A stale mark for a reused session id fails closed (it denies write until an explicit bind/reset).
- The deny path covers the typed tools, the auto-link claim, and the enter/retire routes; DSH's generic `write`/`bash` on non-protected case files remain available to a viewer session, and the egress fence protects only the human-owned files (a viewer write guard is outside this card's reproduction).
- A host that runs without a resolvable home keeps the old (process-only) behavior; a host whose state directory is unwritable keeps the mark in memory for that process. Both are documented limits, not silent fail-opens: each logs a warning, and `hostStateDirOf` is the one owner of the location.

## Migration Plan

none: the mark is additive host state; existing sessions have no mark and keep their current behavior until they are opened in view mode.

## Open Questions

none
