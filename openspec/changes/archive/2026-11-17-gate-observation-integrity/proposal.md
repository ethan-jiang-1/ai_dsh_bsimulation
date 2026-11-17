# Proposal: gate-observation-integrity

## Why

The 2026-11-17 exploratory pass (`runtime/tmp/explore/tree-audit/probe-empty-inputs.mjs`,
results in `r32-probes.json`) found four repository gates that stay green over an
observation they never made:

- `surface`'s exception table counts `fs.globSync` matches, so a glob that matches
  only a directory satisfies "a glob row matches at least one file" (`N1-surface-dir-only-glob`).
- `docs-links`' inline path resolver counts `fs.globSync` matches the same way
  (`N1-docs-links-dir-only-glob`).
- `dev-isolation` scans `tools`, `probes`, `checks` for forbidden literals; moving a
  scan root away leaves `codeFiles` empty and the gate green
  (`N1-dev-isolation-probes-missing`, `N1-dev-isolation-checks-missing`).
- `host-boundary` scans the pack for boundary crossings; an empty pack source tree
  yields `codeFiles = []` and `{ ok: true }` (verified this session).

The contract already exists and is quoted by every card:
[CHARTER](../../../CHARTER.md) §3 rejects "empty-array-only checks", and
[checks/gates/static-shapes.mjs](../../../checks/gates/static-shapes.mjs) already
writes the rule out ("an empty input is a failure, not a pass ... an empty input
proves nothing"), as do `doc-maps` ("an empty classification proves nothing") and
`surface`'s own frozen-root scan ("the redirect ledger cannot be checked against
nothing"). [docs/surface-contract.md](../../../docs/surface-contract.md) records the
same lesson from the `dev-isolation` migration: "an input is missing or empty, which
must fail rather than pass by scanning nothing."

So all four are one contract family: **a gate must observe what it claims to judge —
a match is a file, and a scan root that yields nothing is red, not green.** Two
primitives (`fs.globSync` and `walk()`) produce the two symptoms in four owners; the
fix introduces the missing witness once and applies it.

Cards: [`BUG-096`](../../../_backlog/bugs/BUG-096-dev-isolation-empty-scan.md) (primary),
`BUG-097`, `BUG-098`, `BUG-103`.

## 可观察断言

- 入口: `pnpm verify` and `pnpm test:checks` — the repository gates a person runs.
- 看到: a gate whose scan root is missing/empty, and a glob row or inline glob that
  matches only a directory, each turn **red** with an error naming the observation
  that was not made; the same gates stay green on the real tree.
- 反例: remove the `isFile()` filter from `globFiles` (or the `codeFiles.length === 0`
  assertion from `dev-isolation`/`host-boundary`); the four named regressions go red.

## What Changes

- `checks/gates/lib.mjs` exports `globFiles(pattern)`: the files a glob matches, with
  a directory filtered out. Both `fs.globSync` call sites (`surface`, `docs-links`)
  use it, so "a directory is not a match" has one implementation.
- `checks/gates/dev-isolation.mjs` fails when any of its three scan roots yields zero
  code files, naming the root.
- `checks/gates/host-boundary.mjs` fails when the pack scan yields zero code files.
- Tests: one negative per gate (the fixtures that go red), plus the boundary cases
  that must stay green (a real file glob, a real entry, a full scan).
- 明确不做：no new gate, no change to the exception table's shape, the redirect
  ledger, the frozen-layer exemptions, or `walk()`'s missing-directory contract
  (callers legitimately tolerate absence; the witness belongs to the gate).

## Capabilities

### New Capabilities

- none: repository tooling; no product capability changes.

### Modified Capabilities

- none: the observation rule already exists in CHARTER §3; this change applies it in
  four owners (`skip_specs`: gates, tests, no `packages/bizsim-pack/src/` code).

## Impact

- Owner files: `checks/gates/lib.mjs`, `checks/gates/surface.mjs`,
  `checks/gates/docs-links.mjs`, `checks/gates/dev-isolation.mjs`,
  `checks/gates/host-boundary.mjs`, `tests/checks/gates/surface.test.mjs`,
  `tests/checks/gates/repo-gates.test.mjs`, `docs/surface-contract.md`,
  `checks/test/suite-census.json`.
- Compatibility: every existing negative and positive case keeps its verdict; the
  error wording for a zero-match glob changes from "matches nothing" to "matches no
  file", and the three carriers that quote it are updated: the two tests and the
  `docs/surface-contract.md` move checklist.
- Acceptance: the four new regressions are red before the fix and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` for each card.

## Decomposition

- source_issue: `BUG-096-dev-isolation-empty-scan`
- change_count: 1
- this_change: none
- carried_issues: `BUG-097-surface-directory-only-glob`, `BUG-098-docs-links-directory-only-glob`, `BUG-103-host-boundary-empty-scan`
- why_this_many: one contract (a match is a file; an empty scan is red) with four owners applying it; one landing.
- not_split_because: the shared `globFiles` helper and the two scan witnesses are one observation rule; splitting them would leave the same primitive with two implementations.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `globFiles` in `checks/gates/lib.mjs`, plus the scan witnesses in `dev-isolation` and `host-boundary`
- seam: gate
- bounded question: What must a repository gate prove it actually observed before it may return green?
- adjacent contracts: `walk()`'s missing-directory behavior, the exception table's file/glob rows, the frozen-layer non-empty assertion, `static-shapes`' empty-input guard.
- evidence seam: `tests/checks/gates/surface.test.mjs` and `tests/checks/gates/repo-gates.test.mjs` fixtures, each asserting the gate result, plus the repo-wide `pnpm verify`.
- not in scope: rewriting `walk()`, adding a new gate, changing what counts as an exception row, or widening `dev-isolation`'s three scan roots.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `globFiles` in `checks/gates/lib.mjs`
- discovery entry: `pnpm verify` (`surface`, `docs-links`, `dev-isolation`, `host-boundary`) and `pnpm test:checks`
- earliest capture layer: the shared glob helper plus the per-gate scan witness
