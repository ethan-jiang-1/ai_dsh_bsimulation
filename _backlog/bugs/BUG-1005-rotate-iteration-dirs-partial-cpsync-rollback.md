---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-transactional-rollback
---

# BUG-1005: rotateRunIterationDirs fails rollback completely when fs.cpSync throws mid-directory

## 症状

在 `rotateRunIterationDirs`（由 `bsim rerun` 调用）将现有迭代目录移入 `history/iter-<old>` 并从模板拷贝新目录的过程中，如果 `fs.cpSync` 在拷贝某个目录的中途抛出异常（例如模板子目录内存在不可读文件），`undo()` 回滚会以 `ENOTEMPTY` 失败，既不恢复刚出错的目录，也不恢复先前已移入 `history/iter-<old>` 的其他目录，使案件处于半轮转且数据失踪的状态。

## 根因

Trigger → mechanism → symptom：
- `rotateRunIterationDirs`（`packages/bizsim-pack/src/lib/write.ts`）先将 `present` 目录全部移入 `history/iter-<old>`，再逐个调用 `fs.cpSync(source, target)`，且只在 `cpSync` 成功后才执行 `copied.push(name)`。
- 当 `cpSync` 在目标目录已创建/已写入部分文件后中途抛错，`undo()` 不会清理该半成品目标目录，随后的 `fs.renameSync(history/name, runDir/name)` 因目标非空抛出 `ENOTEMPTY`，中断了其余 `moved` 目录的回滚。

Owner：`packages/bizsim-pack/src/lib/write.ts`（`rotateRunIterationDirs`）。

Boundary：
- 模板全部正常拷贝时的轮转与返回 `{ history, undo }` 语义保持不变。
- 调用方随后因 commit 失败触发 `undo()` 时仍能完整恢复原目录并清理新建的空 `history/iter-<old>`。

## 复现

在隔离临时目录创建包含 `assessment/ASSESSMENT.md` 与 `decisions/DECISIONS.md` 的 `runDir`，在模板目录 `tpl` 中创建 `assessment/ok/f.txt`、`decisions/sub/a.txt` 以及权限为 `000` 的 `decisions/sub/z-unreadable.txt`，调用 `rotateRunIterationDirs(runDir, 0, ['assessment', 'decisions'], tpl)`（`laneC-repro.ts` C-9）。

观察输出：

```text
C-9 OBSERVED: {
  errMsg: "ENOTEMPTY: directory not empty, rename '.../ws-c9/runs/case-c9/history/iter-0/decisions' -> '.../ws-c9/runs/case-c9/decisions'",
  origAssessmentRestored: false,
  origDecisionsRestored: false,
  strandedInHistory: true
}
```

预期输出：抛出封装的 `G20` 轮转失败错误，且半成品 `decisions/` 被清理、`assessment/ASSESSMENT.md` 与 `decisions/DECISIONS.md` 均完整恢复到原位，`history/iter-0/` 不再滞留原目录。

## 本该红的检查

**缺失检查面：执行/故障注入断言**。`tests/contracts/defensive-coverage.spec.ts` 中的轮转故障测试在 `cpSync` 写入目标子目录文件前就失败，未覆盖目录拷贝中途抛错后的 `undo()` 回滚路径。

## 修复编组

- 编组: cluster
- 共同契约: 多步文件/目录变更操作必须在失败时保持原子可回滚，不留半成品状态、不误删调用方原有目录、也不在删除未完成前写入永久成功审计。
- 同组: BUG-1005, BUG-1009, BUG-1013

## 修好判据

- 永久回归: `tests/contracts/defensive-coverage.spec.ts` :: `rotateRunIterationDirs rolls back all moved dirs when cpSync fails mid-directory`
- boundary：正常轮转与外部调用 `undo()` 的恢复语义保持不变。

## 红绿证据

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/src/lib/write.ts`（`rotateRunIterationDirs`）
- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- `tests/contracts/defensive-coverage.spec.ts`
- 相关历史卡：`BUG-878`
