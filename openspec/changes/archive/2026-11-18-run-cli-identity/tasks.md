# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/dev/fresh-start.test.mjs` :: `the run-local bsim resolver has no repository checkout fallback`
- [x] 1.2 `tests/checks/dev/fresh-start.test.mjs` :: `bsim start does not require tsx outside the checkout`
- [x] 1.3 `tests/checks/dev/fresh-start.test.mjs` :: `the run-local bsim resolver selects the pack recorded in the case`

## 2. Implementation

- [x] 2.1 `src/lib/init.mjs`: the generated `bin/bsim` keeps the `BSIM_PACK` fast path and delegates to `bin/bsim.mjs`; the repository fallback paragraph is deleted
- [x] 2.2 `scaffold/templates/run/bin/bsim.mjs`: read `../state.json` and select the recorded pack version; refuse a mismatch naming the recorded/found versions; delete the repository fallback; `--which` names `BSIM_PACK`/`INSTALLED_PACK`/`PATH`
- [x] 2.3 `scripts/bsim/env.mjs`: `dshInvocation` refuses a `.ts` source CLI with an actionable message

## 3. Sighting

- [x] 3.1 Real entry: a real `bsim init` case with `BSIM_PACK` unset and no installed pack exits 127 with the guidance (no checkout path); with two profile packs of different versions, `./bin/bsim --which` names the recorded one
- [x] 3.2 Falsifier: restore the repository fallback or the profile-order selection; the named regressions go red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red` for BUG-112/113/114; record RED then GREEN per card
- [x] 4.3 `pnpm export-dist` re-cut; `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: a case's `./bin/bsim` resolves the pack that `state.json.created_with` records, from installed profiles only — a profile holding a different version is refused with the recorded and found versions, and no branch falls back to a checkout layout. `bsim start` refuses a `.ts` source CLI with a message naming the installed `dsh` instead of crashing on a missing `tsx`.
- 影响面: `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `tests/checks/dev/fresh-start.test.mjs`, `tests/cli/resolver.e2e.mjs`, `tools/dev/README.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the three new tests run by name before the fix (all red: the generated wrapper embedded `packages/bizsim-pack`, `dshInvocation` returned tsx args for a `.ts` path, and a two-profile home picked the enumeration-order pack); after the fix `node --test tests/checks/dev/fresh-start.test.mjs` (7 pass), `pnpm test:census` (174 suites; fresh-start +3), `pnpm test:checks`, `pnpm verify:fast` after the re-cut, `pnpm backlog:prove-red` for BUG-112/113/114; `node --test tests/cli/resolver.e2e.mjs` (8 pass — updated to the new branch contract: no REPO_FALLBACK, INSTALLED_PACK with the recorded version, a mismatch refusal, and a node-free PATH handoff).
- 证据坐标: `tests/checks/dev/fresh-start.test.mjs` :: `the run-local bsim resolver has no repository checkout fallback`, `bsim start does not require tsx outside the checkout`, `the run-local bsim resolver selects the pack recorded in the case`.
- 先红检查: before the fix, a real `bsim init` case's wrapper contained `packages/bizsim-pack`; `dshInvocation({dsh: '/tmp/source-cli.ts'})` returned `{args: ['--import','tsx/esm', …]}`; and with profiles `alpha@0.5.5` and `zeta@0.5.6` a case recording 0.5.6 resolved `alpha` (order) — each test failed at its first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (runtime resolver and launcher).

## Review and corrections

The independent review found the e2e contract file still expected `REPO_FALLBACK` and the old `BSIM_PACK` label for profile discovery; the wrapper hard-required `node` on PATH; `--which` appended `recorded=` after `cli=`; the legacy profile fallback lost its name sort; and `tools/dev/README.md` still described the retired branch. All fixed before archive: the wrapper delegates to `bin/bsim.mjs` when node is available and keeps a node-free PATH handoff, `--which` prints `branch=… [recorded=…] cli=…`, packs sort `bizsim` first then by name, and the dev README documents the installed-profile branch.

## Deviation Register

- none: no deviation; a legacy case recording no version keeps the previous `bizsim`-first order, and `BSIM_PACK` still wins.
