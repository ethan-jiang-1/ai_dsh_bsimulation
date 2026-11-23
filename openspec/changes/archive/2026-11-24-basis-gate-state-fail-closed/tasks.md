# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts` in `tests/lib/gates/adversarial-matrix.spec.mjs` and observe RED
- [x] 1.2 Replace `runVersion`'s `catch { return 0; }` with `readRunState(runDir)` in `packages/bizsim-pack/src/lib/gates/basis.mjs`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-233-basis-gate-swallows-corrupt-state` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `runGate(runDir, 'basis')` (`bsim check <runDir> --gate basis`) with valid `BASIS.md`/`basis.json` and corrupt/symlinked `state.json`
- [x] 2.2 Falsifier: reverse patch in `BUG-233` causes `adversarial-matrix.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `checkBasis` 通过 `readRunState` 读取 `state.json`，当 `state.json` 损坏、缺失或为越界 symlink（`G18`）时显式记录 `state:` 错误并返回 `ok: false`，不再以 legacy v0 身份放行；合法无 `run_schema_version` 的 v0 legacy 案例仍正常跳过 `frame_ref`。
- 影响面: `packages/bizsim-pack/src/lib/gates/basis.mjs`, `tests/lib/gates/adversarial-matrix.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-233-basis-gate-swallows-corrupt-state.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/adversarial-matrix.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-233-basis-gate-swallows-corrupt-state`
- 证据坐标: `tests/lib/gates/adversarial-matrix.spec.mjs :: checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts`
- 先红检查: 修复前回归用例失败（`true !== false`）；修复后全绿
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 2 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-233` in `gates/basis.mjs`
