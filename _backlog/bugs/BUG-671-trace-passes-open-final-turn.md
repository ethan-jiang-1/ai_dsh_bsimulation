---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: none
family: session-trace-contract
---

# BUG-671: A crash-orphaned final turn is reported as a completed turn and passes the trace gate

## 症状

turnEnded and lastTurnOutcome are only assigned when a turn boundary event is visited, so they keep the values of the previous turn when the final turn never ended. Verified A/B: a Lead log ending in turn/start turn 2 with no closer reports lastTurnOutcome 'end' and checkTrace returns ok:true with zero errors; adding only the interrupted closer (which DSH writes on resume, not in the stored log) flips the same fixture to 'last turn ended as interrupted, not turn/end'.

契约：packages/bizsim-pack/src/lib/session-log.ts:716-717 'lastTurnOutcome = turn.outcome' / 'turnEnded = turn.completed' consumed by packages/bizsim-pack/src/lib/gates/trace.ts:111-113 'if (summary.lastTurnOutcome !== \'end\') errors.push(...)'

影响：A Lead that crashed/was killed mid-turn (the exact case the vendor's interrupted marker exists for) passes the trace gate and gets a TRACE.md with 'turns/steps' and no warning, so an unfinished case can be closed, published and archived on false evidence. Child sessions inherit the same blind spot through ChildSessionRecord.turnEnded/lastTurnOutcome.

## 根因

期望：A log whose last turn is still open (turn/start with no turn/end) reports turnEnded=false / no completed last turn, so the gate fails and TRACE.md says the turn is incomplete. DSH 0.2.2 makes this state explicit: turn/end reason 'interrupted' exists for crash-orphaned turns and session-query synthesizes it on cold reads, i.e. the stored log does not contain it (vendor/dsh/packages/core/session/src/types.ts:221-227).

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发见 `packages/bizsim-pack/src/lib/session-log.ts:717`；修复需保持相邻路径（见下永久回归的 boundary）不变，反向补丁见 `## 红绿证据`。

## 复现

```sh
npx tsx /tmp/audit/exp10.mts -> 'checkTrace ok = true' with 'errors = []' for a full quick_review fixture (lead + analyst/critic children, tools header, feedback file) whose lead log ends at 'turn/start turn 2, step/start'. Control npx tsx /tmp/audit/exp10b.mts (identical plus turn/end {kind:'interrupted'}) -> 'checkTrace ok = false', ['last turn ended as interrupted, not turn/end'].
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/evidence/trace.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-668, BUG-669, BUG-670, BUG-672, BUG-673, BUG-674
- primary: BUG-668

## 修好判据

永久回归断言：`an open final turn fails the trace gate`；boundary 见卡内根因与审计证据；相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）保持现有行为。
- 永久回归: `tests/lib/evidence/trace.spec.ts` :: `an open final turn fails the trace gate`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/session-log.ts:717`
