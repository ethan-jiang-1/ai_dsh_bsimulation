---
status: 已修
opened: 2026-12-14
severity: P1
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-784-research-approve-plan-atomicity RED then GREEN
---

# BUG-784: research approve commits the ledger approval, then fails the plan write

## 症状

`research/` 目录对写者只读时：

~~~text
bsim research approve <case> --plan RP-1   -> exit 2
decisions/DECISIONS.md: DEC-001 | research_approve | ... | approve
research/plan.json: "status": "draft", "approved_by": null
~~~

命令失败，但 decision ledger 已经记录了批准；`research record` 仍以 `plan.status !== "approved"`
拒绝，案件卡在「账本已批准、计划仍是 draft」。恢复目录权限后重试 `approve` 会再追加
DEC-002（实测两次 approve 行），于是一次批准变成两条记录。

契约：研究批准是「一个人类决定、一个 writer」（BUG-771 的共同契约）；决定与它镜像的
plan 文件不能一个提交、一个失败。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/research.ts` 的 `approve` 在同一个 `withLock` 内先
`appendDecision`（state + decisions/DECISIONS.md 已提交），再 `writePlan`（research/plan.json +
RESEARCH_PLAN.md）。第二次写失败没有回滚；而 `writePlan` 自己又是 `writeAtomic` 两次。
owner 是 `approve` handler 与 `writePlan` 的两段写。

边界：正常 approve 仍必须一条 decision + 一份 approved plan；`research record` 的
「ledger 是权威、plan 是镜像」顺序不变；`research plan` 的 draft 写入不受影响。

## 复现

~~~sh
# 先创建 plan（bsim research plan --file ...），再让 research/ 不可写：
chmod 0555 <case>/research
node packages/bizsim-pack/scripts/bsim/cli.mjs research approve <case> --plan RP-1; echo exit=$?
# exit=2; G19: atomic write failed for plan.json: EACCES ...
chmod 0755 <case>/research
grep '"status"' <case>/research/plan.json          # draft
grep 'research_approve' <case>/decisions/DECISIONS.md  # DEC-001
node packages/bizsim-pack/scripts/bsim/cli.mjs research approve <case> --plan RP-1; echo exit=$?
# exit=0, DEC-002 appended (two approve rows)
~~~

## 本该红的检查

`tests/cli/commands.spec.ts` 只覆盖正常 approve；现有 BUG-771 回归只断言两个入口的 deny，
没有注入 approve 内部的第二次写失败。`tests/lib/run/state.e2e.ts` 的故障注入只针对
`mutateState`，没有覆盖 command-level 的 plan 写。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界）；BUG-768/780（同一契约的 decide/advance 已修，本组补完其余命令）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a research approve whose plan write fails leaves no decision row`
- 边界: 正常 approve 的一条 decision + approved plan；重复 approve 不增加第二行；`research record`
  的 ledger/plan 一致性不变。

## 红绿证据

- 先红: `tests/cli/commands.spec.ts :: a research approve whose plan write fails leaves no decision row` 在下方补丁下失败于 `no decision row survives the failed plan write`：`decisions/DECISIONS.md` 已有 DEC 行而 plan 仍是 draft（prove-red 实测）。
- 后绿: 同一条用例通过：ledger 逐字不变、state revision 不变、plan 仍是 draft；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-784-research-approve-plan-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/research.ts b/packages/bizsim-pack/scripts/bsim/commands/research.ts
index e93e3797..c2419303 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/research.ts
+++ b/packages/bizsim-pack/scripts/bsim/commands/research.ts
@@ -82,22 +82,14 @@ const approve = {
       const currentPlan = readPlan(runDir)
       if (currentPlan.plan_id !== planId) throw new Error(`research plan is ${currentPlan.plan_id}, not ${planId}`)
       if (currentPlan.status !== 'draft') throw new Error(`research plan is already ${currentPlan.status}`)
-      // The decision row and the plan it approves are one fact: the mirror is
-      // rendered from the id the same commit issues, so a failed plan write
-      // cannot leave an approval the ledger records but the plan does not
-      // (BUG-784).
-      return appendDecision(runDir, {
+      const decisionId = appendDecision(runDir, {
         type: 'research_approve',
         option: 'approve',
         owner,
         note: `plan=${currentPlan.plan_id}`,
-        documents: decisionId => planDocuments({
-          ...currentPlan,
-          status: 'approved',
-          approved_by: decisionId,
-          approved_at: nowIso(),
-        }),
       })
+      writePlan(runDir, { ...currentPlan, status: 'approved', approved_by: decisionId, approved_at: nowIso() })
+      return decisionId
     })
     process.stdout.write(`${id}\n`)
     return 0
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/research.ts`（`approve`）、
`packages/bizsim-pack/src/lib/research.ts`（`writePlan`）、
`packages/bizsim-pack/src/lib/ledger.ts`（`appendDecision`）、`tests/cli/commands.spec.ts`。
