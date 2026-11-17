# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/gates/repo-gates.test.mjs` :: `a missing maintenance scan root is a gate error, not an empty pass` (BUG-096)
- [x] 1.2 `tests/checks/gates/surface.test.mjs` :: `an exception glob that matches only a directory is red` (BUG-097)
- [x] 1.3 `tests/checks/gates/repo-gates.test.mjs` :: `an inline glob that matches only a directory is not a resolved path` (BUG-098)
- [x] 1.4 `tests/checks/gates/repo-gates.test.mjs` :: `a host-boundary scan over no code files is red` (BUG-103)

## 2. Implementation

- [x] 2.1 Export `globFiles(pattern)` from `checks/gates/lib.mjs`: glob matches that are regular files
- [x] 2.2 `surface.mjs` and `docs-links.mjs` resolve a glob through `globFiles`; a zero-match error says `matches no file`
- [x] 2.3 `dev-isolation.mjs`: one error per scan root (`tools`, `probes`, `checks`) that yields no code file
- [x] 2.4 `host-boundary.mjs`: an error when the pack scan yields no code file

## 3. Sighting

- [x] 3.1 Real entry: `pnpm verify` on the real tree stays green (`surface`, `docs-links`, `dev-isolation`, `host-boundary`); move `probes/` away in a throwaway copy and `dev-isolation` goes red
- [x] 3.2 Falsifier: remove the `isFile()` filter from `globFiles`; `surface.test.mjs :: an exception glob that matches only a directory is red` must go red; restore it

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red` for BUG-096/097/098/103; record RED then GREEN per card
- [x] 4.3 `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: a repository gate that would have returned green over an observation it never made now fails and names the observation: a glob row or inline glob matching only a directory (`surface`, `docs-links`), and a scan root under `tools`/`probes`/`checks` or the pack yielding zero code files (`dev-isolation`, `host-boundary`). The same gates stay green on the real tree.
- 影响面: `checks/gates/lib.mjs`, `checks/gates/surface.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/dev-isolation.mjs`, `checks/gates/host-boundary.mjs`, `tests/checks/gates/surface.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `docs/surface-contract.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:census` re-recorded after the final fixture edit (174 suites; `tests/checks/gates/repo-gates.test.mjs` 38 cases, `tests/checks/gates/surface.test.mjs` 61); `pnpm test:checks` (50 files, 393 tests, all pass); the four new tests run by name before the fix (all red with `true !== false`, i.e. `ok === true` where the gate must fail); `pnpm verify:fast` before and after the fix (19 gates PASS; the pre-commit hook re-ran it on the commit); `pnpm backlog:prove-red` for BUG-096/097/098/103 (each RED then GREEN, the RED naming its own test); a throwaway copy with `probes/` moved away (dev-isolation green before, red with `probes/: no code files found` after).
- 证据坐标: `tests/checks/gates/repo-gates.test.mjs` :: `a missing maintenance scan root is a gate error, not an empty pass`, `an inline glob that matches only a directory is not a resolved path`, `a host-boundary scan over no code files is red`; `tests/checks/gates/surface.test.mjs` :: `an exception glob that matches only a directory is red`; the four `prove-red` runs at commit 23e329a.
- 先红检查: before the fix `checkDevIsolation` returned `ok: true` with no `probes/` code files; `checkDocsLinks` resolved a checks/probe glob against a directory named one.mjs/; `checkSurface` accepted `checks/gate*` matching only the `checks/gates/` directory; `checkHostBoundary` returned `ok: true` over an empty pack. Each `expectError` call failed at its first assertion (`true !== false`), not at a message match.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close after the scoped changes land; no L1-L4 face (repository tooling only).

## Deviation Register

- none: no deliberate deviation from the proposal.

