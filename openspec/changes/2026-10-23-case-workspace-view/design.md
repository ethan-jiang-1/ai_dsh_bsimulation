# Design

## Context

The workspace already enumerates cases with `listRuns`, keeps one `state.json`
per case, and writes a single root `INDEX.md`. It does not pick a latest. The
A1 change delivered the `CURRENT.md` cover and the `RUN.md` question parse. The
cockpit remains one absolute run path, read-only, no root scan (D28); C2 lists a
multi-run browser as a non-goal. D32/D33 call the unit a case and the root a
workspace.

## Goals / Non-Goals

- Goal: `bsim list` and `INDEX.md` speak case, show the question/phase/status/
  last activity, and never select a latest.
- Goal: the root stays a non-state container; `INDEX.md` is derived and manual;
  `bsim status` writes only inside its case.
- Goal: legacy names keep working; `--json` keeps `run_id` for the technical
  carrier.
- Non-goal: a cockpit cases home/multi-run browser (T-013); a `CASE.md` cover;
  an auto-index root write; a new state field; migration; rename.

## Decisions

1. **Human tables say `case`; JSON keeps `run_id`.** The directory is the case;
   `run_id` is the stable technical id. A renamed directory shows the directory
   as `case` with a `run_id` note; no silent re-identification.
2. **The question is the A1 question.** `readQuestion(RUN.md)` is the one
   reader; before H0 it is `(H0 pending)`. This change does not add an intake
   step.
3. **`INDEX.md` is a manual derived view.** `bsim index` writes only the root
   file; `init`/`advance` do not write it. A root write from every case would be
   a shared write/race and a second path.
4. **No cockpit change.** A cases home needs a host workspace projection and a
   D28 decision; it is T-013, not a cockpit root scan.
5. **Case naming stays a convention.** New docs/examples use `case-<slug>`; a
   legacy name is not renamed and `init` does not auto-prefix an explicit path.
6. **No schema/state change.** The list/index are projections of existing
   `state.json` plus the A1 question; no new field.

## Alternatives

- Add a cockpit cases home now: contradicts D28/C2's one-run/no-root-scan; a new
  capability, not this CLI view. Deferred T-013.
- Add `CASE.md` next to `CURRENT.md`: duplicates the cover fields and creates a
  second derived file. Rejected.
- Rename `run_id` in JSON to `case`: breaks consumers and adds a state rename.
  Rejected.
- Auto-refresh `INDEX.md` on init/advance: a root write from each case and a
  race; `bsim list` is the live view. Rejected.
- Enforce the `case-` prefix in `init`: rejects legacy names and breaks the no
  rename rule. Rejected.
- Use a database/workspace cache: a second authority and non-portable. Rejected.

## Risks / Trade-offs

- A consumer reads the human table by column position; the labels change but
  the order is stable; JSON is unchanged.
- `INDEX.md` can go stale; it is explicitly manual and `bsim list` is live.
- A renamed directory could confuse a user; the table shows both names.
- The cockpit pressure to add a home; T-013 records the decision and the D28
  constraint.
- Legacy names/`_*` dirs must stay skipped; test.

## Migration Plan

- No state or directory migration.
- `bsim index` regenerates the root view with the new labels when run.
- Docs/examples switch to `case-<slug>`; existing directories are untouched.
- Cockpit projection/spec/tests are unchanged.
