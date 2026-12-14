---
status: 已修
opened: 2026-12-14
severity: P1
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-783-block-disposition-feedback-atomicity RED then GREEN
---

# BUG-783: block_disposition clears the block request before its decision commits

## 症状

在 `reviewed`、已 `bsim block` 的案件上，把 `CURRENT.md` 换成同名目录：

~~~text
bsim decide <case> --type block_disposition --option block
# exit=2; bsim: EISDIR: illegal operation on a directory, read
human/FEEDBACK.md: 多出 "block_disposition block" 的 accepted 行
decisions/DECISIONS.md: 没有任何新行
pendingBlockRequest(): null
state.status: 仍为 human_review_needed
~~~

即「人工答复」已经落在 feedback 账本里，并清掉了待处理 block 请求，但真正的 decision 没有
提交。命令失败，读者却看到一个已答复的世界。

契约：`run/protocol` 的 decision ledger 是 H0/H1/H2 的事实来源；`appendDecision` 的注释也
声明「a committed disposition always has its answer」，但反向（answer 先于 disposition）没有
被排除。

## 根因

`packages/bizsim-pack/src/lib/ledger.ts::appendDecision` 对 `block_disposition` 先调用
`appendFeedback`（写 human/FEEDBACK.md），再 `mutateStateWithAudit`（state + CURRENT +
decisions/DECISIONS.md）。feedback 在事务之外；`mutateStateWithAudit` 失败时只回滚自己的
state/compass，feedback 行保留。owner 是 `appendDecision` 的 feedback 前置写。

边界：正常 `block_disposition` 仍必须同时留下 answer 行和 decision 行；`pendingBlockRequest`
仍只由 writer 的 `source=system` 行关闭；缺失/损坏 feedback 的降级不变。

## 复现

~~~sh
node packages/bizsim-pack/scripts/bsim/cli.mjs block <case> --reason probe
rm <case>/CURRENT.md && mkdir <case>/CURRENT.md
node packages/bizsim-pack/scripts/bsim/cli.mjs decide <case> --type block_disposition --option block; echo exit=$?
# exit=2; stderr is a bare EISDIR read (no artifact name)
grep 'block_disposition block' <case>/human/FEEDBACK.md   # present
grep '^| DEC' <case>/decisions/DECISIONS.md                # no new row
~~~

## 本该红的检查

`tests/cli/commands.spec.ts` 的 block/decide 用例只断言正常 disposition 的 state/decision；
`tests/lib/run/state.e2e.ts` 注入的是 `mutateState` 自己的失败，没有覆盖 `appendDecision`
在事务之前写 feedback 的顺序。现有 BUG-768 原子性用例只覆盖 `frame_run` 的 compass 失败，
没有覆盖 `block_disposition` 的 answer 前置写。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界）；BUG-768/780（同一契约的 decide/advance 已修，本组补完其余命令）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a block_disposition whose state commit fails leaves no feedback answer`
- 边界: 正常 block_disposition 的 answer+decision 两行仍同时存在；pendingBlockRequest 的
  `source=system` 过滤保持不变；`block_disposition` 在 blocked 状态仍可 resume/supersede。

## 红绿证据

- 先红: `tests/cli/commands.spec.ts :: a block_disposition whose state commit fails leaves no feedback answer` 在修复前失败于 `no answer row for a decision that did not commit`：`human/FEEDBACK.md` 多了 `block_disposition block` 的 accepted 行（实测）。
- 后绿: 同一条用例通过：feedback 逐字不变、status 未变成 blocked；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-783-block-disposition-feedback-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git a/packages/bizsim-pack/src/lib/ledger.ts b/packages/bizsim-pack/src/lib/ledger.ts
index b72116e6..5ef9f251 100644
--- a/packages/bizsim-pack/src/lib/ledger.ts
+++ b/packages/bizsim-pack/src/lib/ledger.ts
@@ -381,6 +381,18 @@ export function appendDecision(runDir: string, input: AppendDecisionInput): stri
       }
     }
     const id = nextDecisionId(runDir)
+    if (type === 'block_disposition') {
+      writeTransaction(runDir, [{
+        ...feedbackAppend(runDir, {
+          source: 'system',
+          text: `block_disposition ${option}`,
+          disposition: 'accepted',
+          route: 'human_decision',
+          evidence: id,
+        }),
+        append: true,
+      }])
+    }
     const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(effectiveCandidate)} | ${ownerColumn} | confirmed | ${cell(noteText)} |\n`
     // Row, state, and compass are one commit. The derivation reads the ledger (the
     // H0 confirmation and the review route), so the row being committed is passed
@@ -410,18 +422,7 @@ export function appendDecision(runDir: string, input: AppendDecisionInput): stri
         next.status = 'human_review_needed'
       }
     }, {
-      // A recorded disposition answers the block request that opened it: the
-      // answer row and the decision row are one fact, so both land or neither
-      // does (BUG-783).
-      appends: type === 'block_disposition'
-        ? [feedbackAppend(runDir, {
-          source: 'system',
-          text: `block_disposition ${option}`,
-          disposition: 'accepted',
-          route: 'human_decision',
-          evidence: id,
-        }), { file: 'decisions/DECISIONS.md', text: row }]
-        : [{ file: 'decisions/DECISIONS.md', text: row }],
+      appends: [{ file: 'decisions/DECISIONS.md', text: row }],
       ...(input.documents ? { entries: input.documents(id) } : {}),
       pending,
     })
```

## 修复关联

`packages/bizsim-pack/src/lib/ledger.ts`（`appendDecision`/`appendFeedback`/`pendingBlockRequest`）、
`packages/bizsim-pack/src/lib/state.ts`（`mutateStateWithAudit`）、`tests/cli/commands.spec.ts`。
