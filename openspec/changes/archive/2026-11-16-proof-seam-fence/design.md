# Design

## Context

`internalHelperSuites` in both the spec-trace test and the OpenSpec gate
extracts paths with a `tests/lib/` prefix. The helper set is by basename, but the
path extraction is by directory, so `tests/cli/env.spec.mjs` (moved out of
`tests/lib`) is invisible. The `tests/cli` location is not sufficient to make a
suite a public CLI seam: the seam is an e2e suite that spawns the product.

## Goals / Non-Goals

Goals: any in-process `.spec.mjs` with an internal-helper basename is rejected
wherever it lives, while `tests/cli/*.e2e.mjs` remains the public CLI exception.
Non-goals: changing the helper-suite membership, the lane grammar, or the set of
actual trace rows.

## Decisions

1. **Match basename anywhere under `tests/`.** The extractor gathers every
   `tests/**` `.spec.mjs` / `.e2e.mjs` path and filters by basename against
   `INTERNAL_HELPER_SUITES`.
2. **Allow only the CLI e2e seam.** A path under `tests/cli/` ending
   `.e2e.mjs` is a public CLI proof (`tests/cli/calc.e2e.mjs`, `export.e2e.mjs`);
   the same basename as an in-process `.spec.mjs` is still an internal helper
   (`tests/cli/env.spec.mjs`).
3. **One implementation.** Export `internalHelperSuites` from the OpenSpec gate
   and import it in the spec-trace test; a second copy is how the fence drifted.
4. **Leave `tests/lib` behavior intact.** `tests/lib/**` paths with a helper
   basename remain rejected unless they are the `tests/cli` e2e exception.

## Alternatives

- **Special-case `env` at `tests/cli`** (lost): the next move of `calc`, `pack`,
  or `md` would repeat the bug.
- **Treat every `tests/cli` path as public** (lost): `env.spec.mjs` is an
  in-process helper even though it lives there; the lane suffix and the
  spawning behavior are the seam, not the directory alone.
- **Keep two copies and patch both** (lost): they are already out of sync; one
  exported helper makes the next move cheaper.

## Risks / Trade-offs

- A future public CLI suite named like a helper but written as `.spec.mjs` would
  be rejected; the lane grammar already says a public CLI seam that spawns must
  be `.e2e.mjs`, so the rejection names a real misdeclaration.
- The gate and the test now share a helper; the test's explicit expected results
  still fail if the helper is wrong.

## Migration Plan

No data migration. Only the fence's path matching changes; every current trace
row and mutant suite remains valid.
