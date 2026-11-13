# Proposal: test-asset-naming

## Why

A test file's name should answer "what kind of evidence is this?" without
opening it. Today it does not: `*.test.mjs` is the in-process lane, but the
process lane is `*.proc.test.mjs` — a coined word that *also* ends in
`.test.mjs`, so a plain `*.test.mjs` glob selects both and only the runner's
longest-suffix rule keeps them apart. DSH's repo is the opposite: `.spec.ts`,
`.e2e.ts`, `.snapshot.ts`, `.expected.e2e.ts` do not overlap and name the
evidence; its `node --test` policy suites are `.test.mjs`. A human or an agent
reading the tree should not need the lane table to know what will run.

## 可观察断言

- 入口: a developer or agent lists `tests/**` and looks at one file name, then
  runs `pnpm test:spec` / `pnpm test:e2e` / `pnpm test:entry` / `pnpm test:checks`.
- 看到: `.spec.mjs` selects the in-process lane, `.e2e.mjs` the process lane,
  `.entry.mjs` the real entry, and `tests/checks/*.test.mjs` the gate lane; the
  suffixes do not overlap, so the name alone agrees with the runner. The lane
  table in `docs/testing.md` matches `checks/test/lanes.mjs` row for row.
- 反例: rename `tests/lib/gates/did-settlement.e2e.mjs` to `.spec.mjs` and run
  `node checks/test/run.mjs --list`; it exits 2 with `calls initViaCli()` and
  names the file. Restore it and the list succeeds.

## What Changes

- Suffix grammar: `*.spec.mjs` / `*.e2e.mjs` / `*.entry.mjs`, and
  `tests/checks/*.test.mjs` only; no suffix is a suffix of another.
- 113 `git mv` renames: 60 unit → `.spec.mjs`, 46 process → `.e2e.mjs`, 7 checks
  process suites → `.test.mjs`.
- `checks/test/lanes.mjs`: lane ids `spec` / `e2e` / `entry` / `checks`; a
  checks suite with the wrong suffix is a misdeclaration; `SUFFIXES`,
  `isSuiteFile`, lane-aware `suiteName`.
- `checks/test/run.mjs`: lane ids and the refusal message; the coverage flags do
  not change.
- `package.json`: `test:spec`, `test:e2e`, `test:entry`, `test:checks`; the old
  `test:unit` / `test:proc` are gone (introduced earlier the same day).
- Docs: `docs/testing.md` lane table + reserved future suffixes; `tests/README`
  lanes and commands; `AGENTS.md`, `60-dev-loop`, `tests/lib/README`,
  `docs/spec-trace.md` and live cards follow the paths; the archive is not
  rewritten.
- 明确不做：no test-content change; no product behavior; no vitest migration; no
  empty lanes for future `*.snapshot` / `*.expected.e2e` / `*.perf` / `*.stress`
  / `*.bench`.

## Capabilities

### New Capabilities

- none: the change shapes the test tree's names; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `package.json`,
  `tests/**` (113 renames + the suffix-aware tests), `docs/testing.md`,
  `tests/README.md`, `AGENTS.md`, `docs/guides/60-dev-loop.md`,
  `docs/spec-trace.md`, `docs/decisions.md`.
- Compatibility: `pnpm test` still runs every lane and keeps the JUnit/lcov
  destinations; only the lane-selection scripts are renamed. `pnpm test:coverage`
  and `test:coverage:client` are unchanged.
- Acceptance: the four suffixes are exhaustive and non-overlapping; the red
  control above; `pnpm test` still 1,132 cases / 0 skipped.

## Decomposition

- source_issue: `2026-11-13-test-asset-naming`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one naming surface (suffixes, lane table, commands, references)
  must land in one diff; a partial rename leaves docs and globs lying.
- not_split_because: the suffix, the runner, and the docs are three projections
  of one contract.
- landing_order: `test-asset-naming`

## Change Focus

- primary owner: `checks/test/lanes.mjs`
- seam: gate
- bounded question: can a file name alone say which evidence lane it belongs to,
  and does the runner agree with a plain glob?
- adjacent contracts: `package.json` scripts; `docs/testing.md`; `tests/README`;
  the JUnit/lane selection.
- evidence seam: `tests/checks/suite-discovery.test.mjs`.
- not in scope: future snapshot/expected/perf lanes; test content.
- triggered policies: none: tooling/naming change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/test/lanes.mjs`
- discovery entry: `node checks/test/run.mjs --list` and `pnpm test:spec`
- earliest capture layer: the pure suffix-grammar test
