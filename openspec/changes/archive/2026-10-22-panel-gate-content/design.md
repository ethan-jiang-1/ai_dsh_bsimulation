# Design

## Context

The repo already has a precedent: a blank Basis or assessment scaffold fails
its gate (`tests/lib/run.test.mjs` :: "blank basis and assessment templates
fail their gates"). The panel gate never got the same treatment — it checks
that `brief.md` exists and that verdict JSON has the seven keys, so an
untouched scaffold brief and content-free verdicts pass. The spec text
("The brief SHALL freeze the Basis and scenario inputs") is ahead of the gate.

## Goals / Non-Goals

- Goals: the panel gate rejects a brief with empty `- <label>:` values and
  verdicts whose evidence-bearing fields are empty; filled panels keep passing.
- Non-Goals: no semantic quality judgment, no dissent analysis, no changes to
  verdict schema or file layout.

## Decisions

1. **Brief: every scaffold line must be filled.** The template's own shape
   (`- <label>:` lines) defines the check; a line with nothing after the colon
   is an unfilled field. This mirrors how the Basis gate treats its template.
2. **Verdicts: content where content is the point.** `top_strengths`,
   `top_risks`, `must_answer` (the structured judgment) and `basis_refs`
   (evidence binding, per the evidence-and-claims policy) must be non-empty
   arrays; `verdict` a non-empty string; `confidence` a finite number.
3. **`kill_criteria` stays optional-empty.** A lens that finds no kill
   criterion is telling the truth; forcing one would fabricate content. This
   asymmetry is deliberate and recorded here.
4. **Errors name the file and the field** (e.g. `cfo.json: top_strengths is
   empty`), so a failing gate is self-explanatory in `logs/checks.md`.

## Alternatives

- Existence-only gate + a spec note "the gate proves presence, not content":
  rejected — the Basis/assessment precedent and the evidence policy both say
  structure gates reject blank scaffolds; a note would enshrine the gap.
- Require non-empty `kill_criteria` too: rejected — see Decision 3.
- Validate brief against run facts (e.g. B-refs resolve): rejected — that is
  semantic cross-checking, a different seam and a future change if a customer
  appears.

## Risks / Trade-offs

- A team that wrote terse-but-real briefs with an intentionally empty line
  (e.g. no red-team summary yet) now fails until the line is filled or removed.
  That friction is the point: the brief freezes inputs; an empty input is a gap,
  not a pass.
- The `- <label>:` parse is line-based; a brief rewritten in free prose with no
  dash lines would pass vacuously. Accepted for now: the template is the schema
  instance (NODES rule), and free-prose rewrites are out of contract anyway.

## Migration Plan

None: compliant runs are unaffected; blank ones were never compliant, only
uncaught.
