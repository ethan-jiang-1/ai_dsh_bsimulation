# Design

## Context

`bsim init` is the only writer of a run set; it already validates workspace, BP,
type, language, slug, and duplicate slug before `ensureRunsDir` and
`writeRunSetMarker`. `initRun` independently validates the question before its
staging directory, but the CLI calls it after the marker. A rejected question
therefore leaves a run-set marker with no case.

## Goals / Non-Goals

- Goal: an invalid question is refused before the first run-set write.
- Goal: the fresh-workspace and existing-run-set negative cases both pass.
- Non-goal: moving every validation into `initRun`; it is also called by
  `createCase`, which has its own reservation.
- Non-goal: changing question copy policy or adding a question length limit.

## Decisions

1. **Validate question in `init` before `ensureRunsDir`.** It is the command that
   owns the run-set write boundary. Use the same rule as `initRun` (non-empty,
   no CR/LF).
2. **Keep `initRun`'s validation.** Direct callers and `createCase` still need
   the guarantee; the duplicate check is a cheap invariant at the library edge.
3. **Add the question to the existing rejected-input matrix.** A fresh workspace
   asserts `runs/` does not exist; an existing run set asserts marker and
   `.gitignore` bytes are unchanged.

## Alternatives

- **Move `ensureRunsDir`/marker into `initRun` after question validation**: would
  remove the duplicate but changes `createCase`'s reservation flow and the
  run-set marker ownership; too wide for this defect.
- **Only catch in the route/UI**: `bsim init` is a public CLI; the residue is
  visible there.
- **Validate in `optionalText`**: a generic flag helper should not know the
  question's single-line rule.

## Risks / Trade-offs

- **A question valid to the CLI but invalid to `initRun`**: the two rules are
  kept identical; a future divergence is a test gap.
- **A rejected init with an existing run set**: no new marker is written; the
  existing bytes are asserted unchanged.

## Migration Plan

- No data migration. A residue from the old behavior is not deleted; the new
  command simply cannot create another one.
- Valid `bsim init` invocations are unchanged.
