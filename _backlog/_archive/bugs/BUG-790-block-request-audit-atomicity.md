---
status: 已修
opened: 2026-12-14
severity: P2
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-790-block-request-audit-atomicity RED then GREEN
---

# BUG-790: BUG-790: block writes the feedback request, then fails its journal entry

## 症状

`bsim block <case> --reason probe` 在 `journal.md` 不可写时退出 2，但请求行已经落在 feedback 账本：

~~~text
human/FEEDBACK.md: | ... | system | ... | BLOCK REQUEST: probe | pending | human_decision | |
journal.md:        （没有 "Block requested" 行）
~~~

重试不会被任何守卫挡住（`state.status` 未变），于是 feedback 里出现**第二条** `BLOCK REQUEST: probe`（实测 2 条），
而 journal 仍缺。一次 block 请求变成一次半提交 + 一次重复请求。

契约：`run/protocol::A block is a human-routed control state`（请求是进入 blocked 的人工路由入口）+
本组契约：请求与它的 journal 行描述同一件事，要么都写，要么都不写。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts::block` 在 `withLock` 内先 `appendFeedback`
（写 human/FEEDBACK.md），再 `appendJournal`（写 journal.md）。两次独立 append，第二次失败没有回滚；
守卫只读 state，所以重试重复第一条。owner 是 block handler 的两次写。

边界：正常 block 仍各写一行；`closed`/`blocked`/`superseded` 的拒绝不变；
`pendingBlockRequest` 的 `source=system` 过滤与 free-form human 行的区分不变。

## 复现

1. 任一 case（`bsim init` 后即可）。
2. `rm <case>/journal.md && mkdir <case>/journal.md`
3. `node packages/bizsim-pack/scripts/bsim/cli.mjs block <case> --reason probe; echo exit=$?`
   → `exit=2`；`bsim: G19: cannot append journal.md: it is a directory, not a regular file`；
   `grep -c 'BLOCK REQUEST: probe' <case>/human/FEEDBACK.md` → 1（实测）。
4. 重跑 → `exit=2`；同一 grep → 2（实测：同一个请求写了两条）。

## 本该红的检查

`tests/cli/commands.spec.ts` 与 `tests/lib/run/failure-rerun.e2e.ts` 只断言正常 block 的两行与
`pendingBlockRequest` 的语义；没有把 journal sink 变成失败点，也没有断言重试不重复请求（缺 commit-boundary 维度）。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界；它的修复先落，本组的新失败路径继承那条句子）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a block whose journal append fails leaves no request behind`
- 边界: 正常 block 的两行各一次；blocked/closed/superseded 拒绝；`pendingBlockRequest` 的 source=system 过滤。

## 红绿证据

- 先红: `tests/cli/commands.spec.ts :: a block whose journal append fails leaves no request behind` 在修复前失败于 `no request row without its journal entry`：`human/FEEDBACK.md` 已有 `BLOCK REQUEST: probe`（实测）。
- 后绿: 同一条用例通过：没有 request 行、被顶替的 journal 目录保持原样；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-790-block-request-audit-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
index 2c50ec32..6856be49 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
@@ -1,7 +1,6 @@
 import { optionalText, requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
-import { appendDecision, appendFeedback, feedbackAppend, journalAppend } from '../../../src/lib/ledger.ts'
+import { appendDecision, appendFeedback, appendJournal } from '../../../src/lib/ledger.ts'
 import { readState, withLock } from '../../../src/lib/state.ts'
-import { writeTransaction } from '../../../src/lib/write.ts'
 import { attachSession, findWorkspaceSessions, traceEvents, traceFacts, traceRun, writeTrace } from '../../../src/lib/trace.ts'
 import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
 import { asText, errorMessageOf } from '../../../src/lib/value.ts'
@@ -73,20 +72,8 @@ export const block = {
       if (state.phase === 'closed') throw new Error('cannot request a block on a closed run')
       if (state.status === 'blocked') throw new Error('run is already blocked')
       if (state.status === 'superseded') throw new Error('run is superseded')
-      // One request, two views: a failed journal write used to leave the request
-      // and make the retry write a second one (BUG-790).
-      writeTransaction(runDir, [
-        {
-          ...feedbackAppend(runDir, {
-            source: 'system',
-            text: `BLOCK REQUEST: ${reason}`,
-            disposition: 'pending',
-            route: 'human_decision',
-          }),
-          append: true,
-        },
-        { ...journalAppend('lead', `Block requested: ${reason}`), append: true },
-      ])
+      appendFeedback(runDir, { source: 'system', text: `BLOCK REQUEST: ${reason}`, disposition: 'pending', route: 'human_decision' })
+      appendJournal(runDir, 'lead', `Block requested: ${reason}`)
     })
     process.stdout.write('block requested; a human must record block_disposition block|resume|supersede\n')
     return 0
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`block`）、`packages/bizsim-pack/src/lib/ledger.ts`（`appendFeedback`/`appendJournal`）、`tests/cli/commands.spec.ts`。
