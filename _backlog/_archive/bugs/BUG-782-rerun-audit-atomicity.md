---
status: 已修
opened: 2026-12-14
severity: P1
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-782-rerun-audit-atomicity RED then GREEN
---

# BUG-782: rerun commits the new iteration, then fails its audit append

## 症状

`logs/checks.md` 不可写时：

~~~text
bsim rerun <case> --reason probe   -> exit 2
state.json: phase "basis", iteration 1
history/iter-0: exists
journal.md: Rerun from iteration 0: probe
~~~

re-run 已经真实发生（目录轮转、state、journal 都提交了），但命令报告失败；重试被
`rerun is allowed at simulated|reviewed|validated (current: basis)` 拒绝，案件停在「已轮转但
没有 PASS 行」的状态。

契约同 BUG-780：转移与它的审计行是一次提交；失败不得改变结果。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/rerun.ts` 先 `rotateRunIterationDirs` →
`mutateState`，之后才 `appendJournal` 和 `appendCheckLog`。state 失败会 `rotation.undo()`，
但 audit 失败发生在 state 提交之后，没有回滚路径。owner 是 handler 的后两次 append。

边界：正常 rerun 仍必须轮转目录、递增 iteration、把 H0/research 行带进新迭代，并各写一条
journal/check 行；state 失败时仍必须恢复轮转。

## 复现

~~~sh
mv <case>/logs/checks.md <case>/logs/checks.md.bak
mkdir <case>/logs/checks.md
node packages/bizsim-pack/scripts/bsim/cli.mjs rerun <case> --reason probe; echo exit=$?
# exit=2; state.json phase=basis, iteration=1; history/iter-0 exists
node packages/bizsim-pack/scripts/bsim/cli.mjs rerun <case> --reason retry; echo exit=$?
# exit=2; "rerun is allowed at simulated|reviewed|validated (current: basis)"
~~~

## 本该红的检查

`tests/cli/commands.spec.ts` 的 rerun 用例只断言正常轮转后的 H0/decision 保留，没有在
`mutateState` 之后注入 journal/check append 失败。BUG-780 的原子性用例只覆盖 `advance`，
rerun 的第二次写从未作为失败面被红过。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界）；BUG-768/780（同一契约的 decide/advance 已修，本组补完其余命令）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a rerun whose audit append fails leaves no rotation and no state change`
- 边界: 正常 rerun 的 iteration/rotation、H0 与 research_approve 行保留、journal 行保持不变。

## 红绿证据

- 先红: `tests/cli/commands.spec.ts :: a rerun whose audit append fails leaves no rotation and no state change` 在修复前失败于 `no iteration, phase, or revision change`：`iteration=1`、`phase=basis`、`history/iter-0` 已存在（实测）。
- 后绿: 同一条用例通过：state 逐字不变、`history/iter-0` 不存在；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-782-rerun-audit-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index 3f2013ec..11131ab8 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -1,10 +1,10 @@
 import { requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
 import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
-import { archivedDecisionLines, checkAppend, journalAppend } from '../../../src/lib/ledger.ts'
+import { appendCheckLog, appendJournal, archivedDecisionLines } from '../../../src/lib/ledger.ts'
 import { templateDir } from '../../../src/lib/paths.ts'
 import { stateSchemaVersion } from '../../../src/lib/compat.ts'
-import { mutateStateWithAudit, readState, withLock } from '../../../src/lib/state.ts'
-import { rotateRunIterationDirs } from '../../../src/lib/write.ts'
+import { mutateState, readState, withLock } from '../../../src/lib/state.ts'
+import { appendContained, rotateRunIterationDirs } from '../../../src/lib/write.ts'
 
 const ARCHIVE_DIRS = ['assessment', 'candidates', 'pev', 'panel', 'work', 'scenarios', 'deliverables', 'decisions']
 
@@ -39,14 +39,12 @@ export const rerun = {
         // fresh, but the confirmed frame row and any confirmed research approval
         // stay true across iterations, so `--gate frame`, `--gate all`, and the
         // web-egress ledger check keep meaning what they say (BUG-737/749).
-        // They are prepared before the commit so the state, the carried rows, the
-        // journal entry, and the PASS row land together (BUG-782).
-        const carried = (['frame_run', 'research_approve'] as const)
-          .flatMap(type => archivedDecisionLines(runDir, old, type))
-          .map(line => `${line}\n`)
-          .join('')
-        const carriedFrameConfirm = archivedDecisionLines(runDir, old, 'frame_run').length > 0
-        next = mutateStateWithAudit(runDir, (draft) => {
+        for (const type of ['frame_run', 'research_approve'] as const) {
+          for (const line of archivedDecisionLines(runDir, old, type)) {
+            appendContained(runDir, 'decisions/DECISIONS.md', `${line}\n`)
+          }
+        }
+        next = mutateState(runDir, (draft) => {
           draft.iteration = old + 1
           draft.phase = 'basis'
           draft.status = 'draft_by_agent'
@@ -55,16 +53,6 @@ export const rerun = {
           draft.active_decision = null
           // A new iteration starts a new comparison; the old round never carries over.
           draft.comparison_round = 0
-        }, {
-          // The carried H0 confirmation is what makes RUN.md's question readable;
-          // the compass is rendered before the commit, so the pending fact must
-          // be named or CURRENT.md says "(H0 pending)" for a case that has one.
-          ...(carriedFrameConfirm ? { pending: { type: 'frame_run', option: 'confirm' } } : {}),
-          appends: [
-            ...(carried ? [{ file: 'decisions/DECISIONS.md', text: carried }] : []),
-            journalAppend('lead', `Rerun from iteration ${old}: ${reason}`),
-            checkAppend(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`),
-          ],
         })
       } catch (error) {
         // state.json (and the compass derived from it) never committed: put the
@@ -72,6 +60,8 @@ export const rerun = {
         rotation.undo()
         throw error
       }
+      appendJournal(runDir, 'lead', `Rerun from iteration ${old}: ${reason}`)
+      appendCheckLog(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`)
       process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
       return 0
     })
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/rerun.ts`、`packages/bizsim-pack/src/lib/state.ts`
（`mutateStateWithAudit`）、`packages/bizsim-pack/src/lib/ledger.ts`（`appendJournal`/
`appendCheckLog`）、`tests/cli/commands.spec.ts`。
