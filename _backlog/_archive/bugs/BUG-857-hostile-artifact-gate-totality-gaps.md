---
status: 已修
opened: 2026-12-21
severity: P1
source: gate
fix: 2026-12-21-hostile-artifact-gate-totality
family: hostile-artifact-gate-totality
review: agent
reviewed: 2026-12-21
reviewer: subagent:reviewer-gate-totality
review_note: 独立 review subagent:reviewer-gate-totality 首轮 REQUEST CHANGES → 补 gateData sweep + 直调矩阵 + 两卡已落修 → APPROVE; backlog:prove-red BUG-857-hostile-artifact-gate-totality-gaps RED then GREEN
---

# BUG-857: state.json missing leaks the absolute run dir in gate errors

## 症状

写 hostile-artifact 矩阵时发现（`openspec/specs/run/gates/spec.md` 的 "Case artifact reads stay contained and fail closed on wrong file kinds" 要求 gate 的错误不带绝对路径）：`state.json` 缺失时，`runGate(runDir, 'brief' | 'final' | 'pev' | 'all')` 的错误形如 `state: state.json missing in <绝对 runDir>`，泄漏宿主绝对路径；同文件的其他 corrupt 形态（invalid JSON / null / 数组）不泄漏。另一个 direct `checkBrief` 目录直抛已拆到 BUG-858。

## 根因

`readState` 的两处 missing 分支把 `${runDir}` 拼进 Error message（`packages/bizsim-pack/src/lib/state.ts`），gate 的 state 读取 catch 直接把它写成 `state: ${errorMessageOf(error)}`（如 `packages/bizsim-pack/src/lib/gates/brief.ts`）→ 绝对路径外泄。boundary：`state.json is not valid JSON` 的路径不带路径，不能跟着变。

## 复现

`tests/lib/gates/hostile-artifact-matrix.spec.ts` 的矩阵：seed 一个 reviewed quick_review run → 删 `state.json` → `runGate(runDir, 'brief')` 的 errors 含绝对 runDir（修复前）。修复后矩阵恢复 state.json missing 行，新增回归 `state.json missing is rejected without leaking the run dir`。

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

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "state.json missing is rejected without leaking the run dir" tests/lib/gates/hostile-artifact-matrix.spec.ts` -> 1 failed（旧 message 是 `state: state.json missing in <绝对 runDir>`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-857-hostile-artifact-gate-totality-gaps`（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index 30a3bfac..ae80b2a9 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -228,7 +228,7 @@ export function readState(runDir: string): RunState {
   if (!files.exists(file)) {
     const archived = archivedReplacementHint(runDir)
     if (archived) throw new Error(archived)
-    throw new Error('state.json is missing')
+    throw new Error(`state.json missing in ${runDir}`)
   }
   let raw: string
   try {
@@ -238,7 +238,7 @@ export function readState(runDir: string): RunState {
     if (code === 'ENOENT' || code === 'ENOTDIR') {
       const archived = archivedReplacementHint(runDir)
       if (archived) throw new Error(archived)
-      throw new Error('state.json is missing')
+      throw new Error(`state.json missing in ${runDir}`)
     }
     throw error
   }
````

## 修复关联

- fix change: `2026-12-21-hostile-artifact-gate-totality` (cluster primary; carried `BUG-858-checkbrief-directory-throw`)
- 修复点：`packages/bizsim-pack/src/lib/state.ts`（`readState` 两处 missing message 去掉 runDir）
- 回归：`tests/lib/gates/hostile-artifact-matrix.spec.ts`
- 扫过：同 contract 的 gate 直抛兄弟已在 `packages/bizsim-pack/src/lib/gates/gate-data.ts` 与 assessment/authorize/frame/review/sources/final 的 wrapper 修；`archivedReplacementHint` 仍带 archived 路径，超出本卡（见 change design Risks）。
