---
status: 已修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-877-session-takeover-drops-rerun-watermark RED then GREEN
---

# BUG-877: bsim session --takeover after a rerun drops the present-evidence watermark and a pre-rerun presentation publishes the new FINAL

## 症状

reviewed 阶段 `bsim rerun` 后，logs/present.invalidated.json 记录 `{session_id:"session-a", max_seq:50}`；同一 session-a 的旧呈现被正确拒绝（`present evidence predates the latest rerun`）。随后 `bsim session <run> --id session-b --takeover` 把 state.session_id 改为 session-b（其日志里只有 rerun 之前的 seq 10 的 FINAL 呈现）——`publishRun` 直接接受，返回 `accepted_working_view`，FINAL 从未在 rerun 后呈现。

```text
control (same session, watermark applies) = refused: cannot publish: present evidence predates the latest rerun
after takeover to session-b (log has presented seq 10) = PUBLISHED status=accepted_working_view
marker after relink = {"session_id":"session-a","max_seq":50}
```

## 根因

`publishRun` 只在 `invalidation.sessionId === state.session_id` 时应用 watermark（`watermarkApplies`）。`bsim session --id session-b --takeover` 可在任意 phase 改 session_id，却既不使 marker 失效也不重绑；`watermarkApplies=false` 被当作「无 watermark」而非 fail-closed。于是任何 session-b 日志中的旧 presented 事件都被当作当前呈现。契约（run/evidence 与 Round 1 BUG-839）要求 rerun 后的新迭代必须重新 present。

## 复现

`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-relink-watermark.ts`

## 本该红的检查

state-sequence invariant 只走同 session 的 rerun→present→publish；Round 1 relink 测试只写 fresh present；没有「takeover 到只有 rerun 前呈现的 session」的序列。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/state-sequence-invariants.spec.ts` :: `a takeover after rerun cannot reuse a pre-rerun presentation`
- 必须保持：同一 session 的 fresh present → publish 仍通过。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a takeover after rerun cannot reuse a pre-rerun presentation" tests/lib/run/state-sequence-invariants.spec.ts` -> Missing expected exception: a takeover after a rerun must not drop the watermark
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-877-session-takeover-drops-rerun-watermark` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/publish.ts a/packages/bizsim-pack/src/lib/publish.ts
index fe1593b1..e533ad5d 100644
--- b/packages/bizsim-pack/src/lib/publish.ts
+++ a/packages/bizsim-pack/src/lib/publish.ts
@@ -145,16 +145,6 @@ export function publishRun(runDir: string): RunState {
     fail(runDir, 'cannot publish: present invalidation marker is unreadable; present FINAL again')
   }
   const watermarkApplies = invalidation !== null && invalidation.sessionId === state.session_id
-  // A rerun watermark belongs to the session it was captured from. A takeover
-  // changes the linked session while the marker stays; reading that as "no
-  // watermark" let a pre-rerun presentation publish the new FINAL (BUG-877).
-  // Evidence from a different session only counts when it is provably newer
-  // than the rerun (a real v4 event carries its time; a receipt its presented_at).
-  const foreignWatermark = invalidation !== null && !watermarkApplies
-  const afterInvalidation = (time: unknown): boolean => {
-    const ms = typeof time === 'number' ? time : typeof time === 'string' ? Date.parse(time) : Number.NaN
-    return invalidation !== null && Number.isFinite(ms) && ms >= invalidation.at
-  }
   if (invalidation !== null && receipt !== null) {
     const presentedAt = Date.parse(receipt.presented_at)
     const staleSeq = watermarkApplies && invalidation.maxSeq !== null
@@ -183,22 +173,15 @@ export function publishRun(runDir: string): RunState {
     }
     const found = scan(
       lookup.log,
-      (event) => {
-        if (!isPresentedFinal(event, final.path, runDir)) return false
-        if (invalidation === null) return true
-        if (watermarkApplies) {
-          return invalidation.maxSeq === null
-            || (typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq > invalidation.maxSeq)
-        }
-        // Foreign watermark: only a presentation newer than the rerun counts.
-        return afterInvalidation(event.time)
-      },
+      event => isPresentedFinal(event, final.path, runDir)
+        && (!watermarkApplies || invalidation.maxSeq === null
+          || (typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq > invalidation.maxSeq)),
     )
     if (!found.ok) {
       fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log unreadable: ${errorMessageOf(found.error)}`)
     }
     if (!found.event) {
-      if ((watermarkApplies && invalidation.maxSeq !== null) || foreignWatermark) {
+      if (watermarkApplies && invalidation.maxSeq !== null) {
         fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
       }
       const outside = scan(
```

## 修复关联

- `packages/bizsim-pack/src/lib/publish.ts`（`watermarkApplies` / `publishRun`）
- `packages/bizsim-pack/src/host/workspace.ts`（`enterSession` / takeover 的 session_id 变更）
- `packages/bizsim-pack/src/lib/present-receipt.ts`
- 契约：`openspec/specs/run/evidence/spec.md`
