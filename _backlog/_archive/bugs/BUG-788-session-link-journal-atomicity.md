---
status: 已修
opened: 2026-12-14
severity: P2
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-788-session-link-journal-atomicity RED then GREEN
---

# BUG-788: BUG-788: The session link commits session_id, then fails its journal entry

## 症状

`bsim session <case> --id <sid>` 在 `journal.md` 不可写时退出 2，但 `state.json` 已经记录：

~~~text
"session_id": "session-probe-0001"
~~~

`journal.md` 没有 `session linked: ...` 行；重跑**返回 0**（`attachSession` 看到同一个 id 直接 early-return），
于是这条 link 的 journal 记录永远补不上。

契约：`CHARTER.md §5`「每个失败留下 artifact」；`run/protocol` 的 state 只有 `bsim` 一个原子写者；
BUG-773 已把 session provenance 的写者收进 `attachSession`（一个 link、一个 owner），
但 link 的两份事实（state 的 `session_id` 与 journal 的 `session linked`）仍是两次提交。

## 根因

`packages/bizsim-pack/src/lib/trace.ts::attachSession` 先 `mutateState`（state + CURRENT 一次提交），
再 `appendJournal`（写 journal.md）。第二次写在事务之外，没有回滚；而 parked 重跑的
`current.session_id === sessionId` 提前返回，使失败无法通过重试修复。owner 是 `attachSession` 的后置 append。

边界：正常 link 仍必须同时写 state 与 journal；同一 session 重复 link 仍必须幂等（返回已 linked 的 state 且不再写一行）；
stale owner（本 home 无日志）的 relink 仍必须允许。失败面：一次 transaction 要么两处都写，要么 `session_id` 不变。

## 复现

1. 建一个 case（`bsim init`），并在 `$DSH_HOME/sessions/<group>/<sid>/session.v4.jsonl` 里放一个
   `cwd=<workspace>` + `working-directory/change` 指向 run 的 v4 日志（`tests/cli/lifecycle.e2e.ts::sessionHome` 是同一形状）。
2. `rm <case>/journal.md && mkdir <case>/journal.md`
3. `DSH_HOME=<home> node packages/bizsim-pack/scripts/bsim/cli.mjs session <case> --id session-probe-0001; echo exit=$?`
   → `exit=2`；`bsim: G19: cannot append journal.md: it is a directory, not a regular file`；
   `grep session_id <case>/state.json` → 已写入。
4. 恢复 sink 前重跑同一命令 → `exit=0`，`journal.md` 仍没有 `session linked` 行（实测）。

## 本该红的检查

`tests/lib/host/host-session-link.spec.ts` 覆盖 foreign owner、stale relink、pack guard、幂等，
全部在**成功形状**上断言 state 和 journal；没有一个用例把 journal sink 变成失败点，
所以「第二条写在事务之外」从未被红过（缺 execution / commit-boundary 维度）。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界；它的修复先落，本组的新失败路径继承那条句子）

## 修好判据

- 永久回归: `tests/lib/host/host-session-link.spec.ts` :: `a session link whose journal append fails leaves no session_id`
- 边界: 正常 link 的 state+journal 两处；重复 link 的幂等返回；stale owner relink；foreign owner 拒绝。

## 红绿证据

- 先红: `tests/lib/host/host-session-link.spec.ts :: a session link whose journal append fails leaves no session_id` 在修复前失败于 `no session_id survives the failed journal write`：`session_id=session-link-0005` 已提交（实测）。
- 后绿: 同一条用例通过：`session_id` 仍为空、revision 不变；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-788-session-link-journal-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git a/packages/bizsim-pack/src/lib/trace.ts b/packages/bizsim-pack/src/lib/trace.ts
index 1ef56e7c..3ff47e0d 100644
--- a/packages/bizsim-pack/src/lib/trace.ts
+++ b/packages/bizsim-pack/src/lib/trace.ts
@@ -3,3 +3,3 @@ import path from 'node:path'
 import { GrammarError, normalizeLines, parseDocument, tableRows as docTableRows } from './document.ts'
-import { journalAppend } from './ledger.ts'
+import { appendJournal, journalAppend } from './ledger.ts'
 import { canonicalPath, insidePath, portableCaseText, type ContainedPath } from './paths.ts'
@@ -200,3 +200,4 @@ export function attachSession(runDir: string, sessionId: string): RunState {
     draft.session_id = sessionId
-  }, { appends: [journalAppend('lead', `session linked: ${sessionId}`)] })
+  })
+  appendJournal(runDir, 'lead', `session linked: ${sessionId}`)
   return state
```

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts`、`packages/bizsim-pack/src/lib/state.ts`（`mutateStateWithAudit`）、`tests/lib/host/host-session-link.spec.ts`。
