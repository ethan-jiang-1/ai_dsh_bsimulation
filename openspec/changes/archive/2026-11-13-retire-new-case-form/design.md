# Design

## Context

`run-start-at-h0` made the Lead create the case at H0 from a BP pasted in the
session. The old `新建推演` form and the Cases inline form still create a case
before H0 through the host route, so the product has two entries and a second
way to break the new order.

## Goals / Non-Goals

- **Goal:** remove the form page and inline form from the UI; keep one entry
  (session + BP); point the Cases empty state at it; keep the route for
  CLI/tests.
- **Non-goal:** delete the route, change the `start` skill/H0, remove `new.*`
  keys.

## Decisions

1. **Remove the UI, keep the route.** The route is a tested host capability and a
   fallback; the product entry is the session. No state or spec behavior is lost.
2. **Keep `NewCaseTab`/`NewCaseForm` components as legacy code for one release.**
   They are unreachable; deleting them is a separate cleanup once no test or doc
   references them. The `newCaseMissing` export stays for its test.
3. **The empty state carries the entry copy.** One sentence, zh + en, in the
   Cases surface; no new page.
4. **Remove the obsolete requirements from the cockpit spec.** The form's task
   statement and blocked submission no longer have a surface; keep their
   scenarios out of the live spec.

## Alternatives

- **Keep the form as a second entry.** Rejected: it creates before H0 and
  duplicates the `start` skill.
- **Move the form into the H0 card.** Rejected: the H0 card is a confirmation,
  not a data-entry form; the BP belongs to the conversation.
- **Delete the route too.** Rejected: CLI/tests and emergency recovery still use
  it; deleting it is a separate decision.

## Risks / Trade-offs

- **The old button disappears.** Users get a one-sentence empty state instead;
  this is the intended UX and is covered by a live check.
- **Dead components remain.** They are unreachable and documented; a cleanup
  card can remove them later.
- **Trace rows change.** The removed requirements' proofs are deleted and the
  modified requirement gets a new proof; run `pnpm test` after archive.

## Migration Plan

- No data migration; old sessions and cases are unaffected.
- The route remains; only the client registration and Cases form change.
