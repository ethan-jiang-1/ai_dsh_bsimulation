# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-096 | a maintenance scan root under `tools`/`probes`/`checks` is missing or has no code file | `checkDevIsolation` returns `{ ok: true }` over zero files | `tests/checks/gates/repo-gates.test.mjs` :: `a missing maintenance scan root is a gate error, not an empty pass` |
| BUG-097 | an `## Exceptions` glob row matches only a directory | `checkSurface` accepts the row as "covers a file" | `tests/checks/gates/surface.test.mjs` :: `an exception glob that matches only a directory is red` |
| BUG-098 | a doc's inline glob matches only a directory | `checkDocsLinks` resolves the token | `tests/checks/gates/repo-gates.test.mjs` :: `an inline glob that matches only a directory is not a resolved path` |
| BUG-103 | the pack tree has no code files (missing or empty) | `checkHostBoundary` returns `{ ok: true }` | `tests/checks/gates/repo-gates.test.mjs` :: `a host-boundary scan over no code files is red` |

## Context

Four gate owners share two primitives: `walk(root)` (returns `[]` for a missing
directory) and `fs.globSync(pattern)` (returns directories as well as files). Both
gates that consume them only iterate the result, so zero observations and a
zero-violation result are the same value: an empty array.

The repository already answered this question three times — `static-shapes`
(`files.length === 0` → red), `doc-maps` (`maps.length === 0` / `children.length === 0`
→ red), and `surface`'s frozen-root scan (`markdown.length === 0` → red). The
exploratory pass found the four places that had not answered it. CHARTER §3 names
the failure mode ("empty-array-only checks") and `docs/surface-contract.md` records
the migration lesson: an empty input must fail, not pass by scanning nothing.

## Goals / Non-Goals

- Goal: a negative fixture per gate that returns red only because the observation is
  empty or the match is a directory — not because the module is missing or a
  fixture is broken.
- Goal: one implementation of "a glob match is a file", used by both glob consumers.
- Non-goal: change `walk()` so a missing directory throws. Its five shared callers
  each decide whether absence is a fact, so the witness belongs to the gate, not the
  helper: `surface`'s frozen-layer scan already asserts non-empty; `docs-links`'
  archive scan legitimately tolerates an absent archive; `dev-isolation` and
  `host-boundary` gain a witness here; and `docs-links`' named roots can skip a
  missing live-carrier root — the same omission as BUG-099, which the next change
  turns into a fail-closed carrier discovery. `product-files` has its own local walk
  and is covered by `static-shapes`' empty-input guard.
- Non-goal: fix the proof extractor's comment stripping (`sourceWithoutComments`),
  which mistook a glob's `/*` for a comment start and hid later test titles while the
  fixture was being written. Found and carded as BUG-104; it is a different contract
  (CHARTER §4 proof extraction), so this change's fixture avoids the literal instead.
- Non-goal: add a gate, change the exception table/redirect ledger shape, or widen
  the three `dev-isolation` scan roots.

## Decisions

1. **One `globFiles(pattern)` in `checks/gates/lib.mjs`.** It stats every match and
   keeps regular files. Both `surface.mjs` and `docs-links.mjs` call it; the next
   glob consumer inherits the rule instead of re-deriving it. The alternative — a
   filter in each gate — is exactly how the two copies drifted apart in the first
   place (both had the same comment and the same omission).
2. **The witness lives in the gate, not in `walk()`.** `dev-isolation` iterates its
   three named roots and pushes one error per root with zero code files, naming the
   root (`probes/: no code files found ...`). `host-boundary` does the same for the
   pack. An error per root keeps the repair actionable (which root is missing?) and
   keeps `walk()` honest for callers that mean "nothing here is fine".
3. **Error wording says what was not observed.** A zero-match glob now says
   `matches no file` (not `matches nothing`): the distinction is the fix. Both
   existing tests that quote the old wording are updated in the same diff; no other
   assertion changes.
4. **Tests are fixture-first and assert the gate result.** Each new test builds the
   smallest tree whose only failure is the observation (`tempRoot()` + `write()`),
   calls the exported gate function, and asserts both the red result and the error's
   subject. A boundary case per gate keeps the real shape green (a real file glob, a
   real entry, a full three-root scan, a clean host half).

## Alternatives

- **Make `walk()` throw on a missing directory.** Rejected: it converts a legitimate
  "absent input" into a crash for eleven unrelated callers, and CHARTER §3 requires
  a gate to return data, never a raw fs exception.
- **Assert non-emptiness once in `runAllGates`.** Rejected: the aggregator cannot
  know which root a gate meant to scan; the error would not name the observation.
- **Require every gate to return a `scanned` count.** Rejected for this change: it
  changes the gate result shape for all 21 gates to fix four; a per-owner witness is
  the smaller diff and the same invariant.

## Risks / Trade-offs

- A fixture that already omitted a root (the existing `dev-isolation` global-home
  test has no `checks/` code file) now also reports the empty-root error. It still
  asserts its own error pattern, so the case stays meaningful; the new test owns the
  empty-root behavior explicitly.
- `host-boundary`'s new error could read as noise in a monorepo where the pack is
  intentionally absent. The pack is the only publish unit; a missing pack is already
  a `pack` gate failure, so the new error is a second witness, not a new rule.
- `globFiles` stats each match; the globs are tiny (`checks/test/*`, `tools/dev/*`),
  so the cost is negligible and bounded by the number of matches.

## Migration Plan

No migration: the gates are local. Land the tests red, the helper and witnesses
green, record each card's reverse patch, and archive the cluster with the change.
