# Tasks

## 1. Wave 0.2 prove-red Client Rebuild

- [x] 1.1 Add RED permanent regression test in `tests/checks/backlog/prove-red.test.ts` verifying worktree `lib/client.js` rebuild without mutating the main tree
- [x] 1.2 Export `touchesClientBundle` and implement isolated `lib/` copy + `tools/build/client.ts --root <worktree>` rebuild in `tools/backlog/prove-red.ts`
- [x] 1.3 Verify `tests/checks/backlog/prove-red.test.ts`, `pnpm test:checks`, commit together, run `pnpm backlog:prove-red`, and close out

## 2. Sighting

- [x] 2.1 Real entry: `proveRed()` rebuilds `lib/client.js` in the worktree for a `dom-replay` reverse patch touching `packages/bizsim-pack/src/client/index.ts`
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-1207-prove-red-dom-replay-stale-client-bundle --write-cards` reverts the fix in a detached worktree, observes the new regression fail RED, then pass GREEN on HEAD

## Delivery Record

- 外部行为: `pnpm backlog:prove-red` 在 `dom-replay` 反向补丁触及 `packages/bizsim-pack/src/**` 或 `tools/build/client.ts` 时在隔离 worktree 内复制 `lib/` 并重编 `lib/client.js`，不污染主工作区
- 影响面: `tools/backlog/prove-red.ts`, `tests/checks/backlog/prove-red.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: runner-gate-selection-gap (dom-replay reverse patch reads stale symlinked lib/client.js)
- 选层理由: `tests/checks/backlog/prove-red.test.ts` runs `proveRed()` end-to-end against a real temp git repo, detached worktree, stub bundler, and stub `dom-replay` probe
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/backlog/prove-red.test.ts` (17/17 PASS), `pnpm test:checks` (105s PASS), `pnpm backlog:prove-red BUG-1207-prove-red-dom-replay-stale-client-bundle --write-cards`
- 证据坐标: `runtime/logs/wave02-test-checks.log`, `_backlog/bugs/BUG-1207-prove-red-dom-replay-stale-client-bundle.md`
- 先红检查: `prove-red rebuilds lib/client.js in the worktree when a dom-replay reverse patch touches src/client` failed RED (`the named test passed with the reverse patch applied; it does not bite`) before implementing `touchesClientBundle` + isolated `lib/` copy/rebuild
- 未执行的检查: `test:spec`/`test:e2e`/live eval not run because Wave 0.2 changes only the repo-side `tools/backlog/prove-red.ts` toolchain
- 删除项: 无文件删除；将 `rebuildClientBundle` 分支下原本直接 symlink `packages/bizsim-pack/lib` 的只读复用替换为隔离 `cpSync` + `--root <worktree>` 重编（未新增 gate 或依赖）
- 归属文件: `tools/backlog/prove-red.ts`, `tests/checks/backlog/prove-red.test.ts`

## Deviation Register

- none: scoped strictly to `BUG-1207-prove-red-dom-replay-stale-client-bundle`
