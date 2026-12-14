---
status: 已修
opened: 2026-12-14
severity: P2
fix: lifecycle-transaction-integrity
family: lifecycle-transaction
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer4
review_note: backlog:prove-red RED then GREEN on 764? no: on 774, 773, 779, 765 and 780 — each ran RED then GREEN in round 43. reviewer4's blocking findings addressed: 774 both refusal sites, 773 guard moved into attachSession, 779 terminal guard, 765 same-phase repair, 780 one commit via mutateStateWithAudit. BUG-768 is carried but NOT claimed: its two candidate shapes are excluded by measurement.
---

# BUG-774: Publish refusals for blocked and superseded runs leave no publish FAIL audit row

## 症状

~~~text
# status=blocked 的 closed 案件
grep -c '| publish' <case>/logs/checks.md   # 0
bsim publish <case>                          # bsim: cannot publish a blocked run (exit 2)
grep -c '| publish' <case>/logs/checks.md   # 仍是 0
~~~

`superseded` 同样。契约：`openspec/specs/run/gates/spec.md`「any publish refusal SHALL append a `publish | FAIL` row to `logs/checks.md` without changing status」。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` 的 `publish` handler 在 `publishRun` 之前先拒绝 blocked/superseded，绕过了 `src/lib/publish.ts` 的 `fail()` 审计路径。边界：正常 publish 成功时的 PASS 行、以及 `publishRun` 内部的 FAIL 行不变。

## 复现

~~~sh
# 复制一个 closed 案件，把 status 改成 blocked
node packages/bizsim-pack/scripts/bsim/cli.mjs publish <case>   # exit 2
tail -1 <case>/logs/checks.md                                    # 没有 publish 行
~~~

## 本该红的检查

gate-space：publish 的每个拒绝分支都留审计行；现有测试只覆盖 receipt/FINAL 的拒绝。

## 修复编组

- 编组: cluster
- 共同契约: 一次生命周期变更对目标校验前置条件，把 state/ledger/audit 作为一次事务提交，且每个结局恰好一条审计行。（family: `lifecycle-transaction`）
- 同组: BUG-765-advance-closed-route, BUG-768-decide-partial-write, BUG-773-session-bypasses-pack-gate, BUG-779-research-plan-terminal-write, BUG-780-advance-audit-atomicity（主卡 BUG-768-decide-partial-write）
- 不并组: BUG-755（receipt 权威）、BUG-771（research 批准权威）
- 落地顺序: 3/3

## 修好判据

- 永久回归: `tests/lib/delivery/publish.spec.ts` :: `every publish refusal appends exactly one FAIL row`
- 边界: 成功 publish 仍写一条 PASS；状态不变。

## 红绿证据

- 先红: blocked/superseded 案件上 `publish` 被拒但 `logs/checks.md` 一行未增（`blocked: exactly one audit row`）（实测；`pnpm backlog:prove-red BUG-774-publish-refusal-no-audit` 在一次性 worktree 里应用下列反向补丁后复现）
- 后绿: `tests/lib/delivery/publish.spec.ts :: every publish refusal appends exactly one FAIL row` 通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-774-publish-refusal-no-audit` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
index af7763d8..9762f154 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
@@ -301,7 +298,3 @@ export const publish = {
     if (current.status === 'blocked' || current.status === 'superseded') {
-      // Every publish refusal appends exactly one FAIL row without changing
-      // status; `publishRun`'s own refusals do, this early branch did not (BUG-774).
-      const message = `cannot publish a ${current.status} run`
-      appendCheckLog(runDir, 'publish', false, message)
-      throw new Error(message)
+      throw new Error(`cannot publish a ${current.status} run`)
     }
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`、`packages/bizsim-pack/src/lib/publish.ts`、`tests/lib/delivery/publish.spec.ts`。
