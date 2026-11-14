# Tasks

## 1. Contract and template

- [x] 1.1 Add `## 红绿证据` (先红 / 后绿 / 变异 / diff) to `checks/backlog/templates/bug.md`
- [x] 1.2 Add `redGreenErrors` + `permanentRegression` + `repairEvidenceErrors` to `checks/backlog/card.mjs`
- [x] 1.3 Enforce them in `guardBugLanded` and the `已修` review note (`checks/backlog/move.mjs`)

## 2. Detector

- [x] 2.1 Add `checks/backlog/prove-red.mjs` + `package.json` script: clean-tree check, throwaway worktree, reverse patch, named test RED, clean tree GREEN, cleanup
- [x] 2.2 Add check tests: missing section/patch/test, dirty tree, red/green success and cleanup
- [x] 2.3 Extend `checks/gates/openspec.mjs` to the same shape (live cards, every severity)

## 3. Bug fixes are changes

- [x] 3.1 Retire `fix: direct` in `guardBugLanded` and `checkCardShape`; a bug must name a resolvable fix change
- [x] 3.2 Let `openspec:new --carried` accept related bugs and the shape gate accept them; document the closeout order
- [x] 3.3 Add a carried-bug scaffolder test and a move/gate refusal test

## 4. Docs

- [x] 4.1 One-line invariant in root `AGENTS.md`, operational gate in `_backlog/AGENTS.md`
- [x] 4.2 Keep `CHARTER.md` unchanged (135-line budget); the root AGENTS rule + backlog guard are the owner
- [x] 4.3 `docs/testing.md`: a never-red green test is not evidence; `prove-red` is the check
- [x] 4.4 Update `_backlog/bugs/README.md` section/command mentions

## 5. Sighting

- [x] 5.1 Real entry: run `backlog:prove-red` on a landed bug card and record RED/GREEN
- [x] 5.2 Falsifier: remove the `redGreenErrors` guard; the check test must go red; restore

## Delivery Record

- 外部行为: A live bug at `已落修` must name a fix change and carry `## 红绿证据`; `pnpm backlog:prove-red <card>` applies the reverse patch for RED and runs the clean tree for GREEN; `fix: direct` is refused.
- 影响面: `checks/backlog/card.mjs`, `checks/backlog/move.mjs`, `checks/backlog/prove-red.mjs`, `checks/openspec/new-change.mjs`, `checks/gates/openspec.mjs`, `checks/backlog/templates/bug.md`, `tests/checks/*.test.mjs`, `AGENTS.md`, `_backlog/AGENTS.md`, `openspec/AGENTS.md`, `_backlog/methods/issues-to-openspec.md`, `docs/testing.md`, `docs/decisions.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:checks` (50 files/290 tests); `pnpm test` (160 files/1190 tests); `node --test tests/checks/prove-red.test.mjs` (RED run in the throwaway worktree, GREEN on the clean tree); `pnpm verify:fast`
- 证据坐标: `tests/checks/backlog-move.test.mjs` :: `a bug cannot land without a change, a red→green section, or a diff`; `tests/checks/openspec-flow.test.mjs` :: `a fixed P1 card names a permanent regression that exists`; `tests/checks/prove-red.test.mjs` :: `prove-red applies the reverse patch for RED and the clean tree for GREEN`; `tests/checks/new-change.test.mjs` :: `one fix change can carry related bugs`
- 先红检查: removing the `redGreenErrors` call from `guardBugLanded` made the move guard test fail; restoring it passed (2026-11-14). `prove-red`'s own test failed before the nested `NODE_TEST_CONTEXT` fix, then passed.
- 未执行的检查: full `pnpm verify` (pack-install) not run; `pnpm test:coverage` is product-scoped and this change only touches `checks/` + docs.

## Deviation Register

- none: no deviation yet
