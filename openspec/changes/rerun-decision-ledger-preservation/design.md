# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-737 | `bsim rerun` on a case that passed `frame` | `--gate frame` and `--gate all` fail forever; the next decision reissues `DEC-001` | `tests/cli/commands.spec.ts :: bsim rerun preserves H0 frame confirmation for --gate frame/--gate all and keeps DEC-* IDs monotonic across iterations` |

## Context

- Deterministic software plane: `rerun.ts` calls `rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir())`, then commits `state.iteration + 1` and `phase = basis`; the rotation is undone if the state commit fails.
- The ledger is append-only (`decisions/DECISIONS.md`) and the frame gate reads the confirmed `frame_run` row recorded at `intake`; `frame_run` cannot be re-recorded outside intake (`decisionRejection`).
- `nextDecisionId` scanned only the live ledger plus `state.active_decision`.
- Checked rejected: `R-019` (second state writer), `R-020` (`pnpm openspec:rejected --domain run`); no route reopens.

## Goals / Non-Goals

- Goals:
  - A rerun keeps the iteration's artifacts moving (fresh comparison round, archived ledgers as history) while the H0 provenance and the id space stay case-wide.
  - One reader for "an archived iteration's confirmed rows of one type" so the carry is not a text hack.
- Non-Goals:
  - Keeping the whole live ledger across a rerun: the comparison set and the cockpit derive from the live ledger, and the existing contract says a rerun starts a fresh round (`tests/lib/run/failure-rerun.e2e.ts`).
  - Repairing the frame row of cases already rerun before this fix (their archived ledger is intact; a repair tool would be a separate issue).
  - `comparisonSet` changes.

## Decisions

1. **`archivedDecisionLines(runDir, iteration, type)` in `src/lib/ledger.ts`** parses the archived ledger with the same row parser as the live one (`parseDecisionRows`) and returns the raw confirmed row lines, so the carried row keeps its original id, phase, owner and note byte-for-byte.
2. **`rerun.ts` carries `frame_run` forward** immediately after rotation and before the state commit, appending with `appendContained` (the case's contained writer). If the state commit fails, `rotation.undo()` restores the directories; the appended rows live in the file the rotation re-created, which the undo removes as well.
3. **`nextDecisionId` scans archived ledgers first**, then the live rows and `state.active_decision`. A grammar-broken archived ledger is skipped (its ids are unknowable) rather than failing the next decision; the live ledger still fails closed through `decisionRows`.
4. **`parseDecisionRows(text, label)`** is the one row parser; `decisionRows(runDir)` keeps its signature and calls it, so archived and live ledgers cannot drift.

## Alternatives

- Keep the whole ledger across a rerun and scope `comparisonSet` by round: rejected because every consumer (`plan`, `pev`, `structure`, `projection`, `navigation`) would need the round filter, and a missed consumer shows a stale candidate set for archived directories.
- Copy only the `frame_run` *fields* into a new row with a new id: rejected — the row would then duplicate an H0 fact under a second id, and the gate/audit would see two frames.
- Stop rotating `decisions/` and instead append a "reset" marker row: rejected because no decision type expresses "clear the comparison set", and inventing one changes the contract.
- Promote to openspec/rejected/: no (the existing `run/protocol` + `run/lifecycle` requirements already own both facts)

## Risks / Trade-offs

- The carried row means `DEC-001` (or whichever id the frame had) appears in both the archived and the live ledger. That is one fact carried forward, not two authorities: ids stay unique and the live ledger is authoritative.
- An archived ledger that fails to parse still protects its ids through a raw `DEC-<n>` scan; its rows cannot be carried, so a case whose *only* `frame_run` row is unparseable keeps a red frame gate. A case rerun before this fix keeps a safe id space (the history scan reads its archived ledger) but its H0 row is **not** recovered by a later rerun; the proposal names that as out of scope.
- `history/iter-*` is scanned on every decision; it is one directory listing of small files per decision, not a hot path.

## Migration Plan

none: no state or artifact shape changes; a case that reran before this fix keeps its archived ledger and gains monotonic ids on its next decision.

## Open Questions

none
