# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped preset skill is red`
- [x] 1.2 `tests/checks/gates/terms.test.mjs` :: `a new shipped tree in the pack files field is scanned`

## 2. Implementation

- [x] 2.1 `checks/terms.mjs`: derive the packaged Markdown carriers from `packages/bizsim-pack/package.json#files` (tree entries walked, file entries read), keeping the docs/OpenSpec/root/`_dist` contract set and the history exemptions; dedupe
- [x] 2.2 A missing or malformed `files` degrades to the contract set instead of throwing (the `pack` gate owns the manifest)

## 3. Sighting

- [x] 3.1 Real entry: `pnpm verify` (`terms`) stays green on the real tree; in a `git worktree`, a retired term in `presets/lead/skills/intake/SKILL.md` turns `terms` red
- [x] 3.2 Falsifier: delete the `files`-derived walk; the two named regressions go red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red BUG-105-terms-preset-carriers`; record RED then GREEN
- [x] 4.3 `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: the terminology gate scans the Markdown the pack ships — every `package.json#files` tree, including `presets/**` — so a retired term in a shipped skill turns the gate red; a new shipped tree is scanned without editing `terms.mjs`, and the docs/OpenSpec/root/`_dist` verdicts are unchanged.
- 影响面: `checks/terms.mjs`, `tests/checks/gates/terms.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests run by name before the fix (both red: the gate stayed green for a retired term in `presets/lead/skills/intake/SKILL.md` and for a new `files` tree); after the fix both pass; `pnpm test:census` (174 suites; terms case count changed); `pnpm test:checks` (50 files, all pass); `pnpm verify:fast`; `pnpm backlog:prove-red BUG-105-terms-preset-carriers`; review additions: a `locale/<name>.md` glob entry is expanded and a missing/bad/non-array `files` degrades without throwing (both covered by tests); a `git worktree` sighting (a retired term in a preset skill turns `terms` red, the main tree untouched).
- 证据坐标: `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped preset skill is red`, `a new shipped tree in the pack files field is scanned`, `a glob path in the pack files field is expanded`, `a missing or malformed pack manifest degrades without throwing`.
- 先红检查: before the fix `checkTerms` returned `{ ok: true, errors: [] }` for a preset skill containing `data plane` and for a new `skills/**` tree containing it (the hand list named README/CHANGELOG/scaffold only); both new tests failed at their first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (repository tooling only).

## Deviation Register

- none: no deviation; the pack's `files` field is the declaration of what ships, and the gate degrades to the contract set when it is missing (the `pack` gate owns the manifest).
