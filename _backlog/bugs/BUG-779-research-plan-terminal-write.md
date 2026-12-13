---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: lifecycle-transaction-integrity
family: lifecycle-transaction
---

# BUG-779: bsim research plan rewrites research/plan.json on closed, published, blocked, and superseded cases

## 症状

在 `phase=closed`（`closed_unpublished` 或 `accepted_working_view`）、`status=blocked`、`status=superseded` 的案件上：

~~~text
bsim research plan <case> --file <valid-plan.json>
# exit 0: wrote research/plan.json (1 URL(s)); approve it before execution
~~~

与 `bsim calc` 的终端案件拒绝（BUG-723 的契约）不一致；已发布案件的 artifact 集合被静默改写。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/research.ts` 的 `plan` handler 只 `withLock` + `writePlan`，没有 `readState`/`status` 守卫；`approve`/`record`/`accept` 都有阶段限制，`plan` 没有。边界：draft 阶段（intake/framed/basis）的 plan 写入必须继续；终态案件不得被静默改写。

## 复现

~~~sh
# 复制 closed / blocked / superseded 案件，各跑一次：
bsim research plan <case> --file <plan.json>   # exit 0，文件存在
~~~

## 本该红的检查

gate-space：research plan 的终端状态守卫；BUG-733 关注批准链，没有覆盖 plan 的写入阶段。

## 修复编组

- 编组: cluster
- 共同契约: 一次生命周期变更对目标校验前置条件，把 state/ledger/audit 作为一次事务提交，且每个结局恰好一条审计行。（family: `lifecycle-transaction`）
- 同组: BUG-765-advance-closed-route, BUG-768-decide-partial-write, BUG-773-session-bypasses-pack-gate, BUG-774-publish-refusal-no-audit, BUG-780-advance-audit-atomicity（主卡 BUG-768-decide-partial-write）
- 不并组: BUG-776（FINAL kind）、BUG-769（空态）
- 落地顺序: 3/3

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `research plan refuses terminal or blocked cases`
- 边界: draft 阶段的计划写入（含 `bsim research plan` 的合法外部文件）不变。

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/research.ts`、`packages/bizsim-pack/src/lib/research.ts`、`tests/cli/commands.spec.ts`。
