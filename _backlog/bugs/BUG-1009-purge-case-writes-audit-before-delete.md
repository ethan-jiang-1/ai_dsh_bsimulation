---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-transactional-rollback
---

# BUG-1009: purgeCase writes _audit.jsonl before deleting the archived case

## 症状

当 `purgeCase` 删除已归档案件失败时（例如归档目录内的 `logs/` 子目录为只读 `0500` 导致 `removePathForce` 抛出 `ENOTEMPTY`），归档案件仍完整保留在 `.archive/` 下，但 `.archive/_audit.jsonl` 中已经被永久写入一条声称该案件已 `purged_at` 的审计记录。

同时记录相邻隐患：`archiveCase`（同文件）在 `while (pathExists(...))` 检查后使用非排他 `writeKernelFile`（普通 `writeFileSync`）写 sidecar，存在并发同名覆盖 TOCTOU 窗口。

## 根因

Trigger → mechanism → symptom：
- `purgeCase`（`packages/bizsim-pack/src/lib/case-archive.ts`）先调用 `appendAuditRecord(archiveDir, AUDIT_FILE, ...)`，再调用 `removePathForce(resolvedSource, { recursive: true })`。
- 删除失败时没有两阶段意图/完成记录，也无法回滚已追加的 JSONL 审计行，导致审计账本与磁盘真实状态不一致。

Owner：`packages/bizsim-pack/src/lib/case-archive.ts`（`purgeCase`、`archiveCase`）。

Boundary：
- 审计文件为 symlink 或不可写时仍必须拒绝执行且不删除归档案件。
- 正常 `purgeCase` 成功后 `_audit.jsonl` 仍记录 `schema`、`run_id`、`basename`、`purged_at`，且 sidecar 一并删除。

## 复现

在隔离临时目录用真实 `initRun` 创建案件并调用 `archiveCase(runDir, { yes: true })`，将 `<archived>/logs` 设为 `chmod 500`，然后调用 `purgeCase(arch.to, { id: arch.runId, yes: true })`（`laneC-repro.ts` C-13）。

观察输出：

```text
C-13 OBSERVED: {
  purgeErr: "ENOTEMPTY, Directory not empty: '/var/folders/.../ws-c13/runs/.archive/case-c13__20261222T173031Z'",
  stillExists: true,
  auditWrittenAnyway: true
}
```

预期输出：删除失败时不留一条声明已完成 purge 的 `_audit.jsonl` 成功记录（例如先做可验证的审计预检或两阶段标记/rename 到待删目录）。

## 本该红的检查

**缺失检查面：执行/故障注入断言**。现有 `case-archive` 测试覆盖了“审计写失败时归档不变”，未覆盖“审计已写后删除失败”的故障路径。

## 修复编组

- 编组: cluster
- 共同契约: 多步文件/目录变更操作必须在失败时保持原子可回滚，不留半成品状态、不误删调用方原有目录、也不在删除未完成前写入永久成功审计。
- 同组: BUG-1005, BUG-1009, BUG-1013

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.ts` :: `purgeCase does not record a completed purge audit when deletion fails`
- boundary：`_audit.jsonl` 为 symlink 或不可写时继续拒绝且归档不变；正常 purge 仍写入审计并清除归档与 sidecar。

## 红绿证据

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/src/lib/case-archive.ts`（`purgeCase`、`archiveCase`）
- `tests/lib/case/case-archive.spec.ts`
