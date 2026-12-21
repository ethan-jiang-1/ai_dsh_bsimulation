---
status: 修就绪
opened: 2026-12-21
severity: P1
source: gate
fix: 2026-12-21-hostile-artifact-gate-totality
family: hostile-artifact-gate-totality
---

# BUG-857: state.json missing leaks the absolute run dir in gate errors

## 症状

写 hostile-artifact 矩阵时发现（`openspec/specs/run/gates/spec.md` 的 "Case artifact reads stay contained and fail closed on wrong file kinds" 要求 gate 的错误不带绝对路径）：`state.json` 缺失时，`runGate(runDir, 'brief' | 'final' | 'pev' | 'all')` 的错误形如 `state: state.json missing in <绝对 runDir>`，泄漏宿主绝对路径；同文件的其他 corrupt 形态（invalid JSON / null / 数组）不泄漏。另一个 direct `checkBrief` 目录直抛已拆到 BUG-858。

## 根因

`readState` 的两处 missing 分支把 `${runDir}` 拼进 Error message（`packages/bizsim-pack/src/lib/state.ts`），gate 的 state 读取 catch 直接把它写成 `state: ${errorMessageOf(error)}`（如 `packages/bizsim-pack/src/lib/gates/brief.ts`）→ 绝对路径外泄。boundary：`state.json is not valid JSON` 的路径不带路径，不能跟着变。

## 复现

`tests/lib/gates/hostile-artifact-matrix.spec.ts` 的矩阵：seed 一个 reviewed quick_review run → 删 `state.json` → `runGate(runDir, 'brief')` 的 errors 含绝对 runDir。矩阵目前把 state-missing 一行留给本卡（见该文件的注释）。

## 本该红的检查

P1：缺的是 hostile-shape 共形矩阵这一检查面——旧 BUG-845 回归只覆盖 `RUN_RECORD.md` 目录与 `pev/a` 非目录，没覆盖 `state.json` missing 的绝对路径；`tests/lib/gates/hostile-artifact-matrix.spec.ts` 是这次新加的矩阵。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: gate artifact reads return contained data on hostile shapes — no host path in the error, no throw out of the gate
- 同组: BUG-857-hostile-artifact-gate-totality-gaps, BUG-858-checkbrief-directory-throw
- 不并组: none: no other open card shares this contract
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: state.json missing is rejected without leaking the run dir
- 修好时把矩阵注释里的 state.json missing 行加回。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
