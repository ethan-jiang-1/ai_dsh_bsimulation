# Tasks

## 1. Guard decision table and hostile-artifact matrix

- [x] 1.1 Add the six-cell `Guard Decision Table` to the design template and the bug-fix Step 6 / Step 8 requirement.
- [x] 1.2 Add `tests/lib/gates/hostile-artifact-matrix.spec.ts` covering brief / final / pev / all via `runGate`.
- [x] 1.3 Document the asset in `tests/lib/README.md` and `docs/engineering/testing.md`.
- [x] 1.4 File BUG-857 (state.json missing path leak) and BUG-858 (checkBrief directory throw) for the two totality gaps found; exclude the state.json missing row with a comment.
- [x] 1.5 Run the new spec, `pnpm test:spec`, `pnpm test:checks`, and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: the matrix first asserts the seeded reviewed case passes brief / final / PEV, then feeds each hostile artifact to `runGate(runDir, gate)` for brief / final / pev / all and asserts the consuming gate rejects with the artifact named, no throw, and no host path.
- [x] 2.2 Falsifier: removing `evaluateGate`'s catch turns the matrix red (the gate throws); restoring it turns it green.

## Delivery Record

- 外部行为: design 模板有六格 `Guard Decision Table` 与治理 guard 的 symlink / 不可读两行；bug-fix Step 6/8 要求先填表、reviewer 第一轮逐格 falsify；共享 hostile-artifact 矩阵先断言 baseline 的 brief / final / PEV 全绿，再把同一坏 artifact 喂给 `runGate` 的 brief / final / pev / all：消费该 artifact 的 gate 返回 `{ok:false, errors}` 且错误点名 artifact，四个入口不抛、无绝对路径。
- 影响面: `openspec/schemas/bizsim/templates/design.md`, `openspec/methods/bug-fix.md`, `tests/lib/gates/hostile-artifact-matrix.spec.ts`, `tests/lib/README.md`, `docs/engineering/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: guard contract drift / hostile artifact throw or host-path leak
- 选层理由: the matrix is an in-process spec over the public `runGate` entry on temp run dirs; the template/method changes are doc shape, no runtime or browser/model.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/gates/hostile-artifact-matrix.spec.ts` = 2 tests passed; `pnpm test:spec` = 158 files / 1590 tests passed; `pnpm test:checks` = 104 files / 862 tests passed; `pnpm verify` = 32 gates PASS.
- 证据坐标: `tests/lib/gates/hostile-artifact-matrix.spec.ts`, `openspec/schemas/bizsim/templates/design.md`, `openspec/methods/bug-fix.md`
- 先红检查: 去掉 `evaluateGate` 的 try/catch（恢复 gate 抛错）后矩阵 1 failed / 1 passed（`the gate must not throw`），恢复后 2 passed。
- 未执行的检查: `pnpm test:e2e`, `pnpm test:mutants`, `pnpm verify:ci` (not required for this tests/docs-only change).

## Deviation Register

- deviation: 写矩阵时发现两个 gate totality 缺口（`state.json` missing 的绝对路径泄漏、`checkBrief` 对目录 ASSESSMENT.md 直抛），已开 `BUG-857`（state.json missing 泄漏）与 `BUG-858`（checkBrief 目录直抛）；矩阵暂不含 state.json missing 行并在注释引用 BUG-857。其余按 change map 落地。
