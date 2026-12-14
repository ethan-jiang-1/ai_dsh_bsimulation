---
status: 已修
opened: 2026-12-14
severity: P2
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-791-close-trace-freeze-atomicity RED then GREEN
---

# BUG-791: BUG-791: advance --to closed commits the transition, then fails the frozen summary

## 症状

在一个已 link session 的 `validated` case 上，把 `logs/session-summary.json` 换成同名目录：

~~~text
bsim advance <case> --to closed   -> exit 2
state.json: phase "closed", status "closed_unpublished"
logs/session-summary.json: 没有（仍是目录）
~~~

命令报告失败，但 close 已经提交，而且「关闭的 case 必须保留 frozen trace summary」这一条被永久破坏：
summary 只有 close 当时能写，之后没有任何命令重建它（`bsim trace --write` 写的是 `logs/trace.json`，不是它）。

契约：`run/evidence::A closed run keeps a frozen trace summary`
（"Closing a run SHALL persist a frozen trace summary inside the case"）。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts::advance` 在 `mutateStateWithAudit` 提交之后调用
`freezeTraceSummary(runDir)`。注释声明 "must never fail the transition"，但 freeze 的 `writeAtomic` 在目标被
目录/符号链接顶替时抛 `GrammarError`，异常越过命令边界，于是 transition 已提交而命令 exit 2。
owner 是 advance 的第三次写（与 BUG-780 同一命令的剩余写点）。

边界：正常 close 仍写一条 `advance:closed PASS` 与一份 frozen summary；无 session/无日志时 summary 仍可缺席
（`freezeTraceSummary` 返回 null）；publish 的 summary 写与 BUG-781 一起进同一事务。

## 复现

1. `reviewedViaCli('quick_review')` 造 case；在 `$DSH_HOME` 放一个链接它的 v4 session 日志，`bsim session <case> --id <sid>`。
2. `bsim decide <case> --type review_route --option finalize --owner operator`；
   `bsim decide <case> --type candidate_disposition --option adopt --owner operator`；写 `deliverables/FINAL.md`。
3. `rm <case>/logs/session-summary.json && mkdir <case>/logs/session-summary.json`
4. `DSH_HOME=<home> node packages/bizsim-pack/scripts/bsim/cli.mjs advance <case> --to closed; echo exit=$?`
   → `exit=2`；`grep phase <case>/state.json` → `closed`；`status` → `closed_unpublished`（实测）。

## 本该红的检查

`tests/cli/lifecycle.e2e.ts` 的 close 用例只断言成功的 close 与 publish；
`tests/lib/run/state.e2e.ts` 的故障注入只针对 `mutateState` 自身。
没有一个用例把 frozen summary 的写入点变成失败点，所以「transition 已提交、summary 没有」从未被红过。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界；它的修复先落，本组的新失败路径继承那条句子）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a close whose trace freeze fails leaves the run unclosed at reviewed`
- 边界: 正常 close 的 PASS 行 + frozen summary；无 session 时 summary 可缺席；已 published 的 re-advance 拒绝不变。

## 红绿证据

- 先红: `tests/cli/commands.spec.ts :: a close whose trace freeze fails leaves the run unclosed at reviewed` 在修复前失败于 `the close did not commit`：`state.phase` 已经是 `closed`（实测）。
- 后绿: 同一条用例通过：`phase` 仍是 `reviewed`、status 仍是 `human_review_needed`；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-791-close-trace-freeze-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
index a105ab7a..5264c647 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
@@ -5,12 +5,12 @@ import { caseFiles } from '../../../src/lib/read.ts'
 import { assertAgentPack, checkAgentPack } from '../../../src/lib/gates/agent-pack.ts'
 import { basisDigest } from '../../../src/lib/digest.ts'
 import { initRun } from '../../../src/lib/init.ts'
-import { appendCheckLog, checkAppend, pendingBlockRequest } from '../../../src/lib/ledger.ts'
+import { appendCheckLog, pendingBlockRequest } from '../../../src/lib/ledger.ts'
 import { latestDecision, reviewRouteProblem } from '../../../src/lib/decisions.ts'
-import { traceSummaryDocument } from '../../../src/lib/trace.ts'
+import { freezeTraceSummary } from '../../../src/lib/trace.ts'
 import { describeManualDrift } from '../../../src/lib/manual.ts'
 import { publishRun } from '../../../src/lib/publish.ts'
-import { PHASES, isTransitionAllowed, mutateStateWithAudit, readState, withLock, writeCurrent } from '../../../src/lib/state.ts'
+import { PHASES, isTransitionAllowed, mutateStateWithAudit, nowIso, readState, withLock, writeCurrent } from '../../../src/lib/state.ts'
 import { getSharedSimulationMethod } from '../../../src/shared/methods/registry.ts'
 import { DEFAULT_SIMULATION_METHOD } from '../../../src/shared/methods/types.ts'
 import { resolveDeliveryLanguage, runSettingsPath } from '../../../src/lib/run-settings.ts'
@@ -262,10 +262,6 @@ export const advance = {
       appendCheckLog(runDir, `advance:${target}`, false, routeProblem)
       throw new Error(routeProblem)
     }
-    // The frozen summary belongs to the close: the requirement says a closed run
-    // keeps it, so it is rendered here and committed with the transition rather
-    // than written after it (BUG-791).
-    const summary = target === 'closed' ? traceSummaryDocument(runDir) : null
     // The transition and its audit row are one commit (BUG-780).
     const next = mutateStateWithAudit(runDir, (draft) => {
       draft.phase = target
@@ -279,11 +275,15 @@ export const advance = {
       staleMessage:
         `run moved while the advance was parked: expected ${state.phase}@${state.revision},`
         + ` found a newer state; rerun bsim advance --to ${target}`,
-      appends: [
-        checkAppend(runDir, `advance:${target}`, true, gates.length ? `gates ${gates.join('+')} PASS` : 'no gate'),
-      ],
-      ...(summary ? { entries: [summary] } : {}),
+      append: {
+        file: 'logs/checks.md',
+        text: `| ${nowIso()} | advance:${target} | PASS | ${gates.length ? `gates ${gates.join('+')} PASS` : 'no gate'} |\n`,
+      },
     })
+    // Freeze the execution projection while the log is still reachable. A closed
+    // run outlives its DSH home; without this the only account of what happened
+    // leaves with the home. Best-effort: it must never fail the transition.
+    if (target === 'closed') freezeTraceSummary(runDir)
     process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
     return 0
   },
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`（`advance`）、`packages/bizsim-pack/src/lib/trace.ts`（`freezeTraceSummary`）、`tests/cli/commands.spec.ts`。
