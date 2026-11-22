---
status: 已修
opened: 2026-11-22
severity: P2
fix: per-item-completeness
review: agent
reviewed: 2026-11-23
reviewer: subagent:4b65b2ba-262b-4f0d-a0a4-21adf7808fbb
review_note: backlog:prove-red BUG-211-receipt-batch-aborts-on-one RED then GREEN; carried BUG-213-manual-drift-skips-communication (RED then GREEN). REVIEW PASS (subagent 4b65b2ba): each append failure stays isolated and is reported through onSkip/logger, the drift set is derived from the scaffold with the legacy skip intact, no extra behavior change, and the only pre-archive red is the two new proof rows. Findings addressed after PASS: the batch test asserts the reported half, referenceFiles filters regular files and raises a read failure instead of passing silently, the stacked doc blocks are one, and the drift test consumes the derived list.
---

# BUG-211: one unreadable case aborts the whole present-receipt batch

## 症状

`recordPresentEvent` 对一个 `deliverables/presented` 事件里的每个文件写一条 receipt。若**第一个**
文件所属的案件不可写（只读 `logs/`、或 `logs/present.jsonl` 是 escaping symlink），
`appendPresentReceipt` 抛 `G19`，循环中断：

- 同一事件里**后面**的正常案件一条 receipt 都拿不到（本轮已复现：只读案件 + 可写案件 →
  两个案件都没有 `logs/present.jsonl`）；
- 异常从 `recordPresentEvent` 本身逸出（`installPresentReceipts` 的顶层 catch 保住了 session，
  但任何直接调用者会收到 throw）。

契约（host-boundary “The host half observes …”）：present 事件应**每个文件**写一条 receipt，
且“SHALL NOT … throw into the session when the case is read-only”——只读案件是被明确预见的场景。

## 根因

`packages/bizsim-pack/src/host/receipts.mjs` 的 `recordPresentEvent` 在 for 循环里直接
`appendPresentReceipt(...)`，没有 per-file 边界；一次写失败终止整批。boundary：正常事件每个文件
仍写一条；failure 记录仍不阻塞 session；`publish` 的日志回退路径不变。

## 复现

1. 两个案件：`ro`（把 `logs/` chmod 500）与 `rw`；
2. `recordPresentEvent({ session: { id: 's' }, event: { type: 'deliverables/presented', seq: 5, data: { files: [{ path: ro/deliverables/FINAL.md }, { path: rw/deliverables/FINAL.md }] } } })`；
3. 期望：`rw` 得到一条 receipt，`ro` 被跳过并记录；实际：抛 `G19`，两者都没有 receipt。

## 本该红的检查

`tests/lib/host/host-receipt.spec.mjs` 覆盖单文件与越界路径，没有“同一事件两个案件、一个失败”的
批量隔离用例。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-207/209（目标解析）、BUG-208（doctor）、BUG-210（README 计数）

## 修好判据

- 永久回归: `tests/lib/host/host-receipt.spec.mjs` :: `a read-only case in a batch does not cost the other cases their receipt`
- boundary: 正常批量每个文件一条；失败项被跳过（可选：返回 skipped 列表）；listener 的
  “不阻塞 session”不变。

## 红绿证据

- 先红: `558b371c` 的 `tests/lib/host/host-receipt.spec.mjs`：`a read-only case in a batch does not cost the other cases their receipt`：`G19: append failed for present.jsonl: EACCES`（整批中断）
- 后绿: 同一用例 PASS（host 6/6、run suite 27/27；`pnpm test` 185 files、`pnpm verify` 21 gates）。
- 变异: `pnpm backlog:prove-red BUG-211-receipt-batch-aborts-on-one` 在下面的反向补丁上 RED（同一用例红（G19 从批量里抛出）），HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/host/receipts.mjs b/packages/bizsim-pack/src/host/receipts.mjs
index b76e9009..e2f5c8e6 100644
--- a/packages/bizsim-pack/src/host/receipts.mjs
+++ b/packages/bizsim-pack/src/host/receipts.mjs
@@ -38,13 +38,3 @@ export function recordPresentEvent({ session, event, onSkip = null }) {
     });
-    // One case's failure (read-only directory, tampered receipt file) must not
-    // cost the other cases in the same event their receipt.
-    try {
-      written.push(appendPresentReceipt(caseDir, row));
-    } catch (error) {
-      const skip = { path: entry.path, error: error.message };
-      skipped.push(skip);
-      // The listener reports the failure without throwing; a direct caller may
-      // pass its own reporter.
-      if (typeof onSkip === 'function') onSkip(skip);
-    }
+    written.push(appendPresentReceipt(caseDir, row));
   }
```

## 修复关联

- owner: `packages/bizsim-pack/src/host/receipts.mjs`（`recordPresentEvent` 的 per-file 边界 +
  `onSkip`；listener 负责记日志）
- 契约: `openspec/specs/host-boundary/spec.md` 新增 “A present event serves every readable case”
- 回归: `tests/lib/host/host-receipt.spec.mjs`
- change: `per-item-completeness`
