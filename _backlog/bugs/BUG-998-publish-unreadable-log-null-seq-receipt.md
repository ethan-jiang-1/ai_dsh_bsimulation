---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round6-publish-evidence
---

# BUG-998: publishRun accepts a seq: null receipt when the session log exists but is unreadable

## 症状

当 `state.session_id` 对应的 session log 文件存在（`lookup.log !== null`）但读取失败（如 `session.v4.jsonl.zstd` 损坏，或 `session.v4.jsonl` 权限为 `000` 导致 `scan()` 返回 `!found.ok`）时，即使 `logs/present.jsonl` 中的回执 `seq` 为 `null`（无法与任何事件对账），`publishRun(runDir)` 仍直接接受并把案件推进到 `accepted_working_view`。

对照 `packages/bizsim-pack/src/lib/publish.ts` 在无 log 路径（`!lookup.log`）的契约检查（明确拒绝 `receipt has no seq; the presentation cannot be reconciled`），同一张 `seq: null` 回执在“日志缺失”时被拒绝，但在“日志损坏/不可读”时反而被放行发布。

## 根因

Trigger → mechanism → symptom：
- `readPresentReceipts`（`packages/bizsim-pack/src/lib/present-receipt.ts`）把非整数 `seq` 归一化为 `null`，而 `findPresentReceipt` 仍会返回该行。
- `publishRun`（`packages/bizsim-pack/src/lib/publish.ts`）进入 `if (lookup.log)` + `if (receipt)` 分支后，对 `scan()` 返回的 `!found.ok` 直接调用 `accept(runDir, 'receipt-only; session log unreadable', state)`，未检查 `Number.isInteger(receipt.seq)`。
- 结果：伪造或损坏的无序列号回执只要伴随一个不可读/损坏的 session log 就能完成发布。

Owner：`packages/bizsim-pack/src/lib/publish.ts`（`publishRun`）与 `packages/bizsim-pack/src/lib/present-receipt.ts`（`readPresentReceipts`）。

Boundary：
- 当 `lookup.log` 不可读但回执拥有合法整数 `seq`（且已通过 containment 与 rerun watermark 检查）时，现有 `receipt-only; session log unreadable` 回退行为保持不变。
- 当 `lookup.log` 缺失且回执 `seq` 为 `null` 时，继续拒绝。

## 复现

在隔离临时目录用真实 `initRun` 创建 closed `quick_review` 案件，链接 `session-unreadable` / `session-unreadable-b`，并在 `logs/present.jsonl` 写入：

```json
{"schema":1,"session_id":"session-unreadable","seq":null,"call_id":null,"turn":null,"path":"deliverables/FINAL.md","presented_at":"2026-12-22T17:30:00.000Z","pack":null}
```

分别制造两种不可读日志后调用 `publishRun(runDir)`：
1. 在 `$DSH_HOME/sessions/grp-1/session-unreadable/session.v4.jsonl.zstd` 写入 `not-valid-zstd-bytes`。
2. 在 `$DSH_HOME/sessions/grp-1/session-unreadable-b/session.v4.jsonl` 写入合法 JSONL 并 `chmod 000`。

观察输出（`laneC-repro2.ts` C-2 & C-2b）：

```text
C-2 REAL OBSERVED (unreadable zstd log + seq:null): { logFound: true, status: 'accepted_working_view' }
C-2b REAL OBSERVED (chmod 000 log + seq:null): { status: 'accepted_working_view' }
```

预期输出：两种场景均抛出 `cannot publish: receipt at ... has no seq; the presentation cannot be reconciled`，状态保持 `closed_unpublished`。

## 本该红的检查

**缺失检查面：执行/故障注入断言**。`tests/lib/run/round1-protocol-evidence.spec.ts` 仅在无 session log（`!lookup.log`）的情况下测试了 `seq: null` 回执被拒，未覆盖 `lookup.log` 存在但 `scan()` 失败（`!found.ok`）的故障分支。

## 修复编组

- 编组: cluster
- 共同契约: `publishRun` 必须对所有发布路径（含回执、不可读日志回退及所有受支持 schema 版本）一致执行 rerun watermark、序列号与终态前置条件，禁止以回执时间或异常分支绕过证据校验。
- 同组: BUG-997, BUG-998, BUG-999

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: `publishRun refuses a seq: null receipt even when the session log is unreadable`
- boundary：日志不可读但回执具备合法非负整数 `seq` 时，仍允许 `receipt-only; session log unreadable` 发布。

## 红绿证据

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/src/lib/publish.ts`（`publishRun`）
- `packages/bizsim-pack/src/lib/present-receipt.ts`（`readPresentReceipts`）
- `tests/lib/run/round1-protocol-evidence.spec.ts`
