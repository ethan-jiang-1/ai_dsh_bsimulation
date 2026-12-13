# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-747 | ledger records `review_route finalize` then `candidates` | the candidate lanes render `skipped` although the run is in `candidates` | `tests/contracts/cockpit-documents.spec.ts :: buildProcessDetail uses the latest review_route option instead of a historical finalize row when advancing to candidates` |
| BUG-746 | `bsim migrate-case` on a reviewed case with a filled panel | the copy's `panel/brief.md` names the source run id and fails `--gate panel` | `tests/cli/commands.spec.ts :: bsim migrate-case updates panel/brief.md Run identity so migrated reviewed case passes --gate panel` |
| BUG-743 | a session binds its first case while the detail tab is mounted | `useStudio`/`useProcess` keep the mount-time `no-run` detail | `tests/contracts/cockpit-studio.spec.ts :: useStudio and useProcess refetch when projection transitions from no-run to an active case` |

## Context

- Deterministic software plane: `process.ts` derives the rail from the ledger rows the projection already reads; `migrate.ts` stages a copy and regenerates its kernel files; the two client hooks watch `projectionFingerprint(key)` through `onStoreData`.
- The ledger is append-only, so "the route" is the latest row, not the presence of any row.
- A migrated copy has a new `run_id`; every artifact that binds identity must follow it.
- An empty fingerprint is a real state (`no-run`), not "nothing to compare", so the first transition out of it is a change.
- Checked rejected: `R-020` (session binding), `R-024`/`R-025` (case I/O); no route reopens.

## Goals / Non-Goals

- Goals: one rule per surface — derive from the latest row, the new identity, or the current fingerprint — with a named regression for each.
- Non-Goals: changing the phase vocabulary, the panel brief's shape, the projection protocol, or the hooks' polling behaviour.

## Decisions

1. **`process.ts` takes the last `review_route` row** (`[...hitl].reverse().find(...)`), because the rail renders the current route and the ledger is chronological.
2. **`migrate.ts` rewrites only the `- Run:` line** of the staged `panel/brief.md` through `writeAtomic`, leaving the source untouched and every other line byte-identical.
3. **Both hooks compare fingerprints unconditionally** (`nextFp !== lastFp`); the empty fingerprint is a value, so the first active case fetches. Unchanged fingerprints still skip, so the no-polling guarantee holds (the existing refresh test stays green).
4. **Three regressions, one change**: each card keeps its own red→green and its own reverse-patch proof in `pnpm backlog:prove-red`.

## Alternatives

- Keep one change per card: rejected — three tiny changes would triple the review and archive cost for one rule (the user asked to consolidate).
- Make the process rail read `state.phase` alone: rejected — the finalize route skips lanes by contract; the ledger is the record.
- Regenerate `panel/brief.md` from scratch on migrate: rejected — it is the frozen panel input; only the identity binding changes.
- Poll the detail endpoints: rejected — the projection fingerprint already signals change.
- Promote to openspec/rejected/: no (R-020 and R-024/R-025 already own session binding and case I/O)

## Risks / Trade-offs

- A ledger with an ambiguous trailing row (e.g. a malformed `review_route`) falls back to the previous route; the reversal keeps the latest valid row.
- A migrated panel brief that lacks a `- Run:` line is left untouched (the panel gate then reports the missing binding, which is the honest outcome).
- The hooks now fetch on the first active case; that is one fetch per session bind, not a poll.

## Migration Plan

none: no state or artifact shape changes; an already-migrated case keeps its stale line until re-migrated, and the panel gate names it.

## Open Questions

none
