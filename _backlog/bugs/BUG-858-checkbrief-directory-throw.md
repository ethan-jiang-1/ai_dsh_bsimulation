---
status: 修就绪
opened: 2026-12-21
severity: P1
source: gate
fix: 2026-12-21-hostile-artifact-gate-totality
family: hostile-artifact-gate-totality
---

# BUG-858: checkBrief throws ArtifactReadError instead of returning {ok:false} when ASSESSMENT.md is a directory

## 症状

直接调用 `checkBrief(runDir)` 且 `assessment/ASSESSMENT.md` 是目录时，抛出 `assessment/ASSESSMENT.md: is a directory, not a regular file`（ArtifactReadError），而不是返回 `{ok:false, errors}`。经 `runGate(runDir, 'brief')` 调用时被 evaluateGate 的 catch 兜住（返回 ok:false），但 gate 函数本身仍抛。违反 `openspec/specs/run/gates/spec.md` "Case artifact reads stay contained and fail closed on wrong file kinds" 的 "SHALL NOT throw to the caller" 与 BUG-251 的 gate totality 契约。

## 根因

`checkBrief` 的 catch 只把 `GrammarError` 转成 `{ok:false}`，ArtifactReadError 继续 throw；`regionErrors` 在 try 外调用 `files.read(file)`，目录形态的 ASSESSMENT.md 触发该错误。boundary：合法文件与已有 GrammarError 行为不变。

## 复现

`tests/lib/gates/hostile-artifact-matrix.spec.ts` 的 `ASSESSMENT.md is a directory` 行：`runGate` 层已经返回结构化失败；直接 `checkBrief(runDir)` 抛错。

## 本该红的检查

P1：旧 BUG-845 回归只覆盖 `RUN_RECORD.md` 目录与 `pev/a` 非目录，未覆盖 `checkBrief` 的 ArtifactReadError 直抛；`tests/lib/gates/hostile-artifact-matrix.spec.ts` 是这次新加的矩阵。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-857-hostile-artifact-gate-totality-gaps — gate artifact reads return contained data, never a throw
- 同组: BUG-857-hostile-artifact-gate-totality-gaps
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: checkBrief returns data when ASSESSMENT.md is a directory
- 修好时在矩阵里补直接 `checkBrief(runDir)` 的 `doesNotThrow` 断言。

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
