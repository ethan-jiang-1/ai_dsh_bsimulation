---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-transactional-rollback
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1013-case-reservation-symlink-and-preexisting-empty-dir: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1013: runWithNewCaseReservation deletes a pre-existing empty runDir on failure and enters create() on a symlinked empty runDir

## 症状

`runWithNewCaseReservation`（`packages/bizsim-pack/src/lib/case-create.ts`）存在两个目录预留缺陷：
1. 若 `runs/case-<slug>` 在调用前已作为空目录存在，当 `create()` 回调抛错失败时，`finally` 会执行 `removeDirIfEmpty(runDir)` 把调用方预先存在的空目录误删。
2. 若 `runs/case-<slug>` 是一个指向外部空目录的 symlink，`listDirNames(runDir)` 会跟随 symlink 并返回 `[]`，函数既不拒绝该 symlink，还直接进入 `create()` 回调。

## 根因

Trigger → mechanism → symptom：
- `runWithNewCaseReservation` 调用 `claimEmptyDir(runDir)` 捕获 `EEXIST` 后，未先用 `lstatOrNull(runDir)` 判断路径是否为 symlink，而是直接调用会跟随 symlink 的 `listDirNames(runDir)`。
- 函数未记录 `createdRunDir` 布尔值，因此在失败清理分支无条件调用 `removeDirIfEmpty(runDir)`，即使该目录并非本次预留创建。

Owner：`packages/bizsim-pack/src/lib/case-create.ts`（`runWithNewCaseReservation`）。

Boundary：
- 本次调用确实新建的空 `runDir` 在 `create()` 失败时仍必须被清理。
- 正常新建（目录不存在）流程与活跃 `.new-<slug>.claim` PID 锁拒绝语义保持不变。

## 复现

在隔离临时目录运行（`laneC-repro.ts` C-17a & C-17b）：
1. 预先 `mkdirSync(runs/case-pre)`，调用 `runWithNewCaseReservation(runsRoot, 'pre', '# BP\n', () => { throw new Error('boom') })`。
2. 创建外部空目录 `ext-empty` 并建 symlink `runs/case-sym -> ext-empty`，调用 `runWithNewCaseReservation(runsRoot, 'sym', '# BP\n', () => { enteredCreate = true })`。

观察输出：

```text
C-17a OBSERVED (pre-existing empty dir deleted on failure): { preEmptyStillExists: false }
C-17b OBSERVED (symlinked empty runDir accepted into create()): { enteredCreate: true }
```

预期输出：
- C-17a：`preEmptyStillExists` 为 `true`。
- C-17b：在进入 `create()` 前拒绝 symlinked `runDir`，`enteredCreate` 为 `false`。

## 本该红的检查

**缺失检查面：执行/故障注入与 symlink 负控**。现有创建测试只覆盖目标不存在或非空目录的情形，未覆盖“预存空目录 + 回调失败”与“symlink 指向外部空目录”。

## 修复编组

- 编组: cluster
- 共同契约: 多步文件/目录变更操作必须在失败时保持原子可回滚，不留半成品状态、不误删调用方原有目录、也不在删除未完成前写入永久成功审计。
- 同组: BUG-1005, BUG-1009, BUG-1013

## 修好判据

- 永久回归: `tests/lib/cockpit/new-case.e2e.ts` :: `runWithNewCaseReservation refuses symlinked empty dir before create()`
- boundary：新建空目录在 `create()` 失败时仍被自动清理。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/new-case.e2e.ts -t "runWithNewCaseReservation refuses symlinked empty dir before create()"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/new-case.e2e.ts -t "runWithNewCaseReservation refuses symlinked empty dir before create()"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1013-case-reservation-symlink-and-preexisting-empty-dir` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/case-create.ts a/packages/bizsim-pack/src/lib/case-create.ts
index 7656b0c3..2bd7ad83 100644
--- b/packages/bizsim-pack/src/lib/case-create.ts
+++ a/packages/bizsim-pack/src/lib/case-create.ts
@@ -148,9 +148,6 @@ export function runWithNewCaseReservation(
       claimEmptyDir(runDir)
     } catch (error) {
       if (errorCodeOf(error) !== 'EEXIST') throw error
-      if (lstatOrNull(runDir)?.isSymbolicLink()) {
-        throw new Error(`refusing to create case through symlinked directory: ${runDir}`)
-      }
       if (listDirNames(runDir).length > 0) throw new Error(`case already exists: ${runDir}`)
     }
 
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-create.ts`（`runWithNewCaseReservation`、`lstatOrNull`、`removeDirIfEmpty`）
