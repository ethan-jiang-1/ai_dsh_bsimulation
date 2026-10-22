# Design

## Context

`bsim advance` evaluates a gate set for the target phase *before* writing the new
phase (`scripts/bsim/commands/lifecycle.mjs:39-53`). For `closed` the set is
`structure` + `final` (+ `panel`, `pev` for long runs). Two checks disagree about
what a `closed` run looks like:

- `gates/structure.mjs:47-50` fails when FINAL exists and the phase is not
  `closed`;
- `gates/final.mjs:21-22` fails when FINAL is absent.

Since the phase is still `validated`/`reviewed` at evaluation time, the
conjunction is unsatisfiable. The same run also fails `structure` for a null
`basis_digest` on older data, so the terminal step has no live evidence.

The rest of this change makes the gate surface honest so the positive path can be
trusted: `check` without `--gate` checked only `structure`; `all` was three
gates; the template carried a `B-001`/`D-001` row that satisfied the content
checks.

## Goals / Non-Goals

- Goal: one order — write FINAL after H2, advance to `closed`, `present`,
  `publish` — that is executable and documented in one place.
- Goal: a blank run is red everywhere; a complete run is green everywhere.
- Goal: the PEV gate reads the newest iteration numerically and demands the lane
  the run type requires.
- Non-goal: trace provenance, concurrent state writes, openspec automation, and
  the gate/phase table refactor (separate cards).

## Decisions

1. **FINAL is gated on the H2 row, not on a phase.** The alternative — drop
   `final` from the `closed` gate and enforce it only in `publish` — was rejected
   because `publish` is about the `present` record; making it the only FINAL
   check would let a run enter `closed` with a half-written brief and report the
   failure late. The phase allow-list (`reviewed`, `validated`, `closed`) exists
   only to stop a brief being written before H1; the real precondition is the
   recorded `candidate_disposition` row. `reviewed` must be in the list because a
   `quick_review` takes H2 there and then closes without a candidate phase.
2. **Structure allows FINAL only at `reviewed` or later**, so a run at
   `simulated` cannot carry a draft brief.
3. **The final gate requires a `candidate_disposition` row**, not any `DEC-*`
   row. A `frame_run` row previously satisfied "human decision" for a FINAL that
   was never dispositioned.
4. **`check` requires `--gate`; `all` and `full` mean every gate.** A default
   gate that prints `PASS` is worse than an error. Keeping `full` as an alias
   avoids breaking recorded commands.
5. **Templates ship empty tables.** A scaffold must not satisfy a content gate;
   the placeholder row is removed rather than special-cased in the check.
6. **A basis row counts only when `source_ref` is non-empty.** Requiring `value`
   would reject legitimate `status: missing` rows; requiring a source still
   rejects every placeholder, because the template's row had none.
7. **PEV iterates numerically; `decision_review` at `candidates` requires a
   candidate lane.** The lane's iteration is named in the failure message.

## Alternatives

- Keep both gates and teach `structure` the *target* phase (pass `target` into
  the gate). Rejected: gates are read-only over the bundle; threading a target
  makes the same bundle valid or invalid depending on the caller, which is
  harder to reason about than "FINAL is allowed from validated".
- Make `all` an alias of `full` only, deleting `all`. Rejected: recorded
  evidence commands use both; two names with one meaning is harmless.
- Validate placeholder strings (`TBD`) instead of table shape. Rejected: the
  template's placeholder was a well-formed row with empty cells, not a marker.

## Risks / Trade-offs

- A run at `validated` with a half-written FINAL now blocks `closed` through the
  `final` gate — the desired failure, but it moves the error later than the
  `structure` rejection did. Mitigation: the message names the missing sections.
- Removing the template rows turns three existing tests red on purpose; they are
  updated to seed real content, which also proves the gates can go green.
- Existing bundles (`sample-1`, `sample-2`) are historical; this change does not
  rewrite them.

## Migration Plan

1. Red tests: blank templates fail their gates; `check` without `--gate` exits 2;
   `all` fails on a blank run; `iter-10 fail` beats `iter-2 pass`; a compliant
   run reaches `closed`.
2. Implement the five gate changes and the template edits.
3. Update the four run-facing docs and the run manual's PEV paths.
4. `pnpm verify`, `pnpm test`, `openspec validate --strict`, then archive.
