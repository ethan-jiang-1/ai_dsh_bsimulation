# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression `tests/cli/lifecycle.e2e.mjs :: bsim init rejects a question that would change RUN.md structure and leaves no case directory` and observe RED (`init` exited 0)
- [x] 1.2 Validate the rendered RUN.md in `writeRunMd` (`packages/bizsim-pack/src/lib/init.mjs`) and raise a named `question cannot be written into RUN.md` error
- [x] 1.3 Re-run the lifecycle/case-creation/errors suites and record the new count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim init --workspace … --question '```' | 'a <!-- b' | '| a | b |'`, then the same command with ordinary prose
- [x] 2.2 Falsifier: remove the `assertStructuralClean` self-check; the named regression goes red

## Delivery Record

- 外部行为: `bsim init --question <text>` 现在会先校验渲染后的 RUN.md：会把文档结构改坏的问题（裸围栏、未闭合注释、表格行）以非零退出并点名 `question`，且 `runs/` 下不产生 `case-*` 目录；普通问题照旧 `exit 0`，H0 确认后 `readQuestion` 原样返回。
- 影响面: `packages/bizsim-pack/src/lib/init.mjs`, `tests/cli/lifecycle.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/lifecycle.e2e.mjs` (6/6), `node --test tests/cli/case-creation.e2e.mjs tests/cli/commands-errors.e2e.mjs tests/lib/run/state.e2e.mjs` (46/46), `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/cli/lifecycle.e2e.mjs`
- 先红检查: 新回归在修复前失败（` ``` must be refused`，init 返回 0），修复后 6/6 通过
- 未执行的检查: `node checks/mutants/run.mjs`（本轮 Wave 5 收尾统一执行）
- 审查修正: 独立审查（subagent `f6191cc0`，APPROVE）确认 staging 在抛出时被清理、`(H0 pending)` 契约不变；指出的 `bsim migrate` 同一 `writeRunMd` 调用点见 Deviation Register

## Deviation Register

- `bsim migrate` 也调用 `writeRunMd`，因此一个携带结构性问题的 legacy case 现在会拒绝迁移：这是 fail-closed 的正确方向（这类 case 的 RUN.md 本就不可解析），但本 change 的 spec 只约束 `bsim init`；迁移侧的显式错误与回归留给后续 change
