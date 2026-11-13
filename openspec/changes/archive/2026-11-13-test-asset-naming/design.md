# Design

## Context

The lane grammar introduced earlier the same day used `*.test.mjs` (unit),
`*.proc.test.mjs` (process), `*.entry.test.mjs` (entry), and `tests/checks/`
(dev gates). `proc` was coined, and the process suffix is a superset of the unit
suffix, so only the runner's longest-suffix rule kept them apart. DSH's tiers are
non-overlapping and named for the evidence (`.spec.ts`, `.e2e.ts`,
`.snapshot.ts`); its `node --test` policy suites are `.test.mjs`.

## Goals / Non-Goals

**Goals.** Four non-overlapping suffixes that name the asset; lane ids and
commands that match; one mechanical rename with references updated; the runner
and a plain glob agree.

**Non-Goals.** No test-content change; no product behavior; no vitest; no empty
future lanes.

## Decisions

**D1. `.spec` / `.e2e` / `.entry` / `.test`, non-overlapping.** `.spec` is the
in-process spec (DSH's word). `.e2e` is the lane that spawns the shipped product —
DSH's e2e lane already hosts keyless built/Loader/profile suites, so this is its
word, not a new claim about the model. `.entry` is the real entry (browser,
profile, tarball); DSH selects its web/built entry by path, we name it, and
`.entry` does not collide with `.e2e`. `.test` is reserved for
`tests/checks/*.test.mjs`: DSH runs its policy tests with `node --test` and
`.test.mjs`, and these are that kind of asset.

**D2. The checks lane is path-owned and suffix-fixed.** `tests/checks/` assigns
the lane; a file there must end `.test.mjs`, and `misdeclaration` reports any
other suffix. Path and name now say the same thing.

**D3. Commands follow the lanes.** `test:spec`, `test:e2e`, `test:entry`,
`test:checks`; `pnpm test` still runs every lane. DSH's `pnpm test` is its unit
tier only, so `pnpm test:spec` is the closer analogue and the policy page says
so. Keeping `pnpm test` as "all lanes" avoids a silent loss of e2e in
pre-push/CI.

**D4. Future suffixes are reserved, not lanes.** `*.snapshot.mjs`,
`*.expected.e2e.mjs`, `*.perf.mjs`, `*.stress.mjs`, `*.bench.mjs` are recorded
in `docs/testing.md`; each becomes a lane when its asset exists.

**D5. Rename mechanics.** `git mv` only; 60 unit, 46 process, 7 checks-process
files. All live references move in the same change (full paths and bare
basenames); archives are history and are not rewritten. The issue card's
acceptance is updated because it is still a live carrier.

## Alternatives

- **Keep `.proc` and only fix the overlap.** Rejected: `proc` still does not say
  what the asset is, and the nearest DSH word is `.e2e`.
- **Rename only `.test` → `.spec`.** Rejected: leaves the process lane coined
  and the overlap.
- **One `.e2e` for process and entry.** Rejected: the entry lane is a different
  cost/entry class and its owner is a separate card; the name should keep them
  apart.
- **Move to co-located per-package tests.** Rejected here: a directory
  architecture change, not a naming one; it needs its own card.

## Risks / Trade-offs

- **Churn in docs and tests.** 113 paths ripple; the change updates full paths
  and bare basenames, and `docs-links` plus the suite catch the rest.
- **Muscle memory** (`pnpm test:unit` for one day). Removed rather than kept as
  an alias: an alias is a second name for the same lane.
- **DSH's `.e2e` may suggest a model call.** The policy page states that our
  e2e lane is keyless process evidence; the with-key tier is still absent and
  will take the same word only when it exists.
- **Entry lane empty.** Declared with its owner (`client-entry-lane`), as before.

## Migration Plan

1. `lanes.mjs` gains the suffixes/ids and the checks-suffix rule.
2. 113 renames in one commit; references updated in the same change.
3. Scripts/doc/table updates; the red control proves the grammar.
4. Rollback is the inverse rename; no data or product state.
