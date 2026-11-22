# Design

## Context

`pack.mjs` resolved `--out`, refused a symlinked leaf, then `mkdirSync` +
`writeFileSync`. `case-export.mjs` had its own `lexicalInside` string comparison
for the same class of target. Two renderers, one rule ("the input case is not an
output"), two copies — and one of them was missing. The `decision-brief`
requirement already forbids writing the case, so this is a repair, not a new
contract.

## Goals / Non-Goals

- Goal: one guard that refuses an output target inside the case, used by both
  renderers.
- Non-goal: changing the rendered page, adding a flag, or touching the tar format.

## Decisions

1. **One helper, two judgments.** `assertOutputOutsideCase(caseDir, target)`
   refuses when the target is inside the case **lexically** or after
   **canonicalization**. The lexical half preserves export's existing behavior (a
   link spelled inside the case stays refused); the canonical half closes the new
   gap (a link outside the case that resolves into it).
2. **Refuse, do not redirect.** The command reports the typed path; it does not
   rewrite the target to the real path. `exportCase` already worked this way.
3. **Export's local comparison is deleted.** `lexicalInside` moves into the helper;
   export keeps its message prefix so its existing test regexes
   (`/inside the case/`) stay true.
4. **The symlink-leaf refusal stays per command.** It is about the leaf's file type,
   not about containment, and export's dangling-link handling is specific.

## Alternatives

- **Canonical only.** A link inside the case pointing outside would be allowed,
  which is precisely the target export refuses today; the change would flip
  export's behavior.
- **Lexical only.** A link outside the case that resolves back in would still
  overwrite `state.json`.
- **Guard in `pack.mjs` alone.** That is the per-writer copy that produced the bug;
  the export sweep is the graduation.

## Risks / Trade-offs

- A user who deliberately writes `--out` to a link that resolves into the case now
  gets a refusal instead of an overwrite; that is the contract the spec states.
- The helper is used by exactly two writers today; a third renderer must call it,
  and the shared home makes that a one-line duty instead of a re-implementation.

## Migration Plan

none: no stored shape changes.

## Open Questions

none.
