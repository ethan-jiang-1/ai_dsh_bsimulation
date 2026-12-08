---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-host-session-directory-and-receipts
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-490 RED then GREEN; host-receipt pass
---

# BUG-490: recordPresentEvent calls makePresentReceipt outside per-entry try/catch, aborting remaining files on earlier failure

## 症状

在 `deliverables/presented` 事件中，若 `event.seq` 无效或 `files[]` 中前面某条记录导致 `makePresentReceipt` 校验抛错，`recordPresentEvent` 直接向外抛出 `Error: receipt needs a non-negative seq`，既中断事件处理，又导致同一批事件后续所有合法文件的 `logs/present.jsonl` 回执全部丢失。

## 根因

`recordPresentEvent`（`packages/bizsim-pack/src/host/receipts.mjs`）把 `readState(caseDir)` 与 `makePresentReceipt(...)` 放在了循环内 `try/catch` 块的外面，异常未被单条隔离吞并/降级，而是穿透中断整个呈现回执记录流程。

- Boundary：正常合法的 `seq >= 0` 且有效 `files[]` 的写入逻辑不受影响。
- Falsification：若对 `seq: undefined` 或列表中前条构造异常的记录，`recordPresentEvent` 能安全返回或跳过故障条目继续落盘有效文件，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { recordPresentEvent } from "./packages/bizsim-pack/src/host/receipts.mjs";
recordPresentEvent({
  session: { id: "session-1", header: { cwd: "/tmp" } },
  event: { type: "deliverables/presented", seq: undefined, data: { files: [{ path: "/tmp/FINAL.md" }] } },
});
'
```

实测抛出未捕获异常 `Error: receipt needs a non-negative seq`。

## 本该红的检查

`tests/` 仅测试合法 `seq` 且异常发生在 `appendPresentReceipt` 内部（`try` 块中）的场景，未测试 `makePresentReceipt` 本身报错的容错边界。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-477-session-directory-returns-workspace-bypassing-egress-and-hitl
- 同组: BUG-477-session-directory-returns-workspace-bypassing-egress-and-hitl, BUG-509-dormant-enter-session-returns-wrong-persisted-bound-run, BUG-490-receipts-abort-remaining-files-on-invalid-seq-or-entry

## 修好判据

- 永久回归: tests/lib/host/host-receipt.spec.mjs :: recordPresentEvent isolates per-entry readState/makePresentReceipt errors without aborting remaining files
- 边界保持绿色: 合法 `seq >= 0` 与有效文件列表的回执写入和 `onSkip` 回调保持不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="recordPresentEvent isolates per-entry" tests/lib/host/host-receipt.spec.mjs` -> `Error: invalid phase: BOGUS_PHASE`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-490-receipts-abort-remaining-files-on-invalid-seq-or-entry`（反向补丁见下）

```diff
--- b/packages/bizsim-pack/src/host/receipts.mjs
+++ a/packages/bizsim-pack/src/host/receipts.mjs
@@ -53,20 +53,20 @@ export function recordPresentEvent({ session, event, workingDirectory = null, on
     const target = resolvePresentedCaseTarget(entry.path, session, workingDirectory);
     if (!target) continue;
     const { caseDir, file } = target;
-    // One case's failure (corrupt state, invalid seq, read-only directory, tampered
-    // receipt file) must not cost the other entries in the same event their receipt.
+    const state = readState(caseDir);
+    const pack = state?.agent_pack ? `${state.agent_pack.name}@${state.agent_pack.version}` : null;
+    const row = makePresentReceipt({
+      sessionId,
+      seq: event.seq,
+      callId: event.data?.callId ?? event.data?.callID ?? null,
+      turn: event.data?.turn,
+      caseDir,
+      file,
+      pack,
+    });
+    // One case's failure (read-only directory, tampered receipt file) must not
+    // cost the other cases in the same event their receipt.
     try {
-      const state = readState(caseDir);
-      const pack = state?.agent_pack ? `${state.agent_pack.name}@${state.agent_pack.version}` : null;
-      const row = makePresentReceipt({
-        sessionId,
-        seq: event.seq,
-        callId: event.data?.callId ?? event.data?.callID ?? null,
-        turn: event.data?.turn,
-        caseDir,
-        file,
-        pack,
-      });
       written.push(appendPresentReceipt(caseDir, row));
     } catch (error) {
       const skip = { path: entry.path, error: error.message };
```

## 修复关联

- fix change: `openspec/changes/archive/2026-12-04-fix-host-session-directory-and-receipts/proposal.md`
- `packages/bizsim-pack/src/host/receipts.mjs`
- `tests/lib/host/host-receipt.spec.mjs`
- 扫过同类位置：`installPresentReceipts` 外层已包 `try/catch` 降级日志。
