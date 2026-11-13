# Design

## Context

The v1 shape check reads presence. The 2026-11-13 experiment showed that both an
honest "nothing ran" and a completed record pass it, and that a "Not collected"
string satisfies a non-empty rule. The fix is not more prose: it is a section
that must name an entry, and a proof field whose value is judged against the
applied state.

## Goals / Non-Goals

**Goals.** A fresh change answers who sees what and where it was seen; the
predicate is "collected", checked when every task is checked; v1 changes are not
re-graded.

**Non-Goals.** Grading the quality of the claim; reworking the archive; making
the template longer than five new blanks.

## Decisions

**D1. `x-schema-rev: 2` is the cutover.** The wrapper writes it; the check branches
on it. A date cutover would break a change created yesterday, and re-grading the
archive is explicitly out.

**D2. The applied state is the predicate, not the text.** While boxes are open,
"not collected" is honest and legal. Once every box is checked, the coordinate
must exist; otherwise the same rule that lets honesty in turns honesty into a
completion claim.

**D3. Two new Delivery fields, not three.** `证据坐标` answers "where did you see
it"; `先红检查` answers "what goes red if it breaks". `实际跑了什么` already
exists and gets the same applied-state predicate.

**D4. The falsifier is a task, not a paragraph.** Sighting is a fixed group in
the template so the author cannot forget it while writing implementation tasks.

## Alternatives

- **Require only non-empty fields.** Rejected by the experiment: "Not collected"
  passes.
- **Require a screenshot path to exist at archive time.** Rejected: `runtime/`
  is gitignored, so CI and a fresh clone cannot check it; the honest coordinate
  plus review is the limit.
- **Re-grade v1 changes.** Rejected: breaks the archive and in-flight work.
- **Add a `## 待确认` section for guessed product choices.** Deferred: the
  experiment showed both agents invented choices and buried them, but a sixth
  blank needs its own evidence.

## Risks / Trade-offs

- **Fiction can still fill the field.** A coordinate is a claim; review and the
  falsifier make it checkable, not true by construction.
- **Longer change artifacts.** About 900 bytes in the experiment; the fields are
  fixed, not prose.
- **The applied-state rule could block a legitimate docs-only change.** It does
  not: a docs change still reports what it ran (`pnpm verify:fast`) or declares
  `delivery: docs` in `影响面`.

## Migration Plan

No data migration. New changes get `x-schema-rev: 2` from the wrapper. Land
templates, wrapper and check together; run the fixtures red then green; archive
with `--skip-specs`.
