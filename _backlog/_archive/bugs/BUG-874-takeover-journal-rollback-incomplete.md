---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-874-takeover-journal-rollback-incomplete RED then GREEN
---

# BUG-874: failed takeover restores state.json and CURRENT.md but still appends the journal.md release line

## 症状

`enterSession({mode:'bind', takeover:true})` 在 `workingDirectory.set` 抛错时返回错误，`state.json` 与 `CURRENT.md` 字节恢复（stateRestored=true, currentRestored=true），但 `journal.md` 仍新增：

```text
## <ts> · lead

session released for takeover: session-old -> session-new
```

state 仍说 session-old 拥有该 run，证据 journal 却说已释放。违反 BUG-831 的「failed takeover leaves the case unchanged（原子）」承诺。

## 根因

`enterSession` 的 takeover 分支用 `releaseOwnerForTakeover` → `mutateStateWithAudit(..., appends:[journalAppend('lead','session released for takeover: …')])`。`workingDirectory.set` 失败后的回滚（`workspace.ts` 的 takeoverSnapshot 分支）只重写 `state.json` 与 `CURRENT.md`，不删 `journal.md` 的追加行（journal 是 structure 必需 artifact）。需要把 journal append 纳入同一快照回滚。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E2 段）
（独立脚本：`runtime/round2-hunt/cockpit-workspace/probe-takeover-journal.ts`）

## 本该红的检查

BUG-831 回归只比 `state.json` 的 owner/revision；没有对 `journal.md`（或整 run 字节快照）做失败后不变的断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/round2-takeover-journal.spec.ts :: `a failed takeover leaves journal.md unchanged`
- 必须保持：成功 takeover 的 journal 记录。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a failed takeover leaves journal.md unchanged" tests/lib/host/round2-takeover-journal.spec.ts` -> journal.md gained session released for takeover: session-old -> session-new after a failed takeover
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-874-takeover-journal-rollback-incomplete` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/host/workspace.ts a/packages/bizsim-pack/src/host/workspace.ts
index cefabed4..b98cefc7 100644
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -7,9 +7,7 @@ import { releaseOwnerForTakeover } from '../lib/trace.ts'
 import { refreshCaseCliShims } from '../lib/pack-accept.ts'
 import { errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'
 import { readRunSetEntries, runSetDir } from '../lib/workspace.ts'
-import { readState, withLock, type RunState } from '../lib/state.ts'
-import { deriveCompass } from '../lib/navigation.ts'
-import { writeTransaction } from '../lib/write.ts'
+import { readState, withLock, writeCurrent, writeStateAtomic, type RunState } from '../lib/state.ts'
 import { hostService, hostStateDirOf, logHost, type HostLoggerContext } from './trace-log.ts'
 
 /** The renderable-run predicate shared with the cockpit (`lib/read.ts`). */
@@ -951,18 +949,12 @@ export async function enterSession(
   if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' }
   const wasView = isHostViewSession(ctx, sessionId)
   let takeoverSnapshot: RunState | null = null
-  // The takeover release appends a journal line in the same commit as the
-  // owner change (BUG-874). A failed workingDirectory.set must restore that
-  // line too, or the state and the journal disagree about who owns the run.
-  let takeoverJournal: string | null = null
   if (mode === 'bind' && takeover && check.owner && check.owner !== sessionId) {
     // Release the prior non-live owner BEFORE mutating workingDirectory so
     // any release failure leaves directory untouched and the synchronous
     // session/event from service.set does not observe a foreign owner.
     try {
       takeoverSnapshot = readState(run)
-      const files = caseFiles(run)
-      takeoverJournal = files.exists('journal.md') ? files.read('journal.md') : null
       releaseOwnerForTakeover(run, check.owner, sessionId)
     } catch (error) {
       return { error: `could not transfer ownership of ${run}: ${errorMessageOf(error)}` }
@@ -982,16 +974,8 @@ export async function enterSession(
         withLock(run, () => {
           const current = readState(run)
           if (current.session_id === null && current.revision === takeoverSnapshot.revision + 1) {
-            // State, compass, and the journal line the release appended are one
-            // snapshot: restoring only the first two left a journal that said
-            // the session had been released after a failed takeover (BUG-874).
-            const restored = [
-              { file: 'state.json', text: `${JSON.stringify(takeoverSnapshot, null, 2)}\n` },
-              { file: 'CURRENT.md', text: deriveCompass(run, takeoverSnapshot) },
-              ...(takeoverJournal !== null ? [{ file: 'journal.md', text: takeoverJournal }] : []),
-            ]
-            writeTransaction(run, restored)
-            if (takeoverJournal === null) removePathForce(path.join(run, 'journal.md'))
+            writeStateAtomic(run, takeoverSnapshot)
+            writeCurrent(run, takeoverSnapshot)
           }
         })
       } catch (restoreError) {
```

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts`（`enterSession` takeover 回滚）
- `packages/bizsim-pack/src/host/workspace.ts` 的 `journalAppend` 路径
- 契约：`openspec/specs/run/lifecycle/spec.md` · BUG-831 归档 change
