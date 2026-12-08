---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: none
family: session-trace-contract
---

# BUG-669: bsim session binds a run from the log head and ignores a later move to another run

## 症状

needFull is false whenever the head's last working-directory/change (only the first 64 events, session-log.ts:488) is already the target run, so a later move is invisible and no full read happens. Verified: a log with wd->case-a at event 2 and wd->case-b at event 103 makes attachSession(case-a) succeed while summarizeSessionLog reports case-b; checkTrace then fails with 'session ... is working in .../case-b, not .../case-a'. The same function also never checks whether the session is already linked to another run, so attachSession(case-b, same id) afterwards succeeds too and two runs share one session.

契约：packages/bizsim-pack/src/lib/trace.ts:127-129 'Bound hot-path attachSession to the log head when header cwd and working-directory/change already appear in the opening frames; fall back to summarizeSessionLog only when the head does not carry workingDirectory' and :169-172 'is working in ..., not ...; refusing to link two runs to one session'

影响：The exact remedy printed by the trace gate ('bsim session <run> --id <sessionId>') produces a run bound to a session that is not working in it: the case's evidence becomes a sibling case's session, the gate can never pass (its 'is working in' error names a run the operator cannot unlink), and after a second link both cases claim the same session as their execution trace.

## 根因

期望：attachSession proves the session's current binding before writing state.session_id, i.e. it uses the last committed working-directory/change, exactly as the full-summary branch and checkTrace do.

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发见 `packages/bizsim-pack/src/lib/trace.ts:140`；修复需保持相邻路径（见下永久回归的 boundary）不变，反向补丁见 `## 红绿证据`。

## 复现

```sh
npx tsx /tmp/audit/exp2.ts (two runs case-a/case-b, log: session(cwd=ws), wd->case-a, 100 filler events, wd->case-b, turn/end). Observed: full summary workingDirectory = .../case-b; attachSession(case-a, id) SUCCEEDED and readState(case-a).session_id = the id; TRACE.md prints 'session cwd: this case', 'turns/steps: 1/100', 'last assistant: B work done'; checkTrace errors 'session ... is working in .../case-b, not .../case-a'. npx tsx /tmp/audit/exp8.mts shows case-a and case-b both linked to one id.
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/evidence/trace.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-668, BUG-670, BUG-671, BUG-672, BUG-673, BUG-674
- primary: BUG-668

## 修好判据

永久回归断言：`attachSession refuses a session whose last working directory is another run`；boundary 见卡内根因与审计证据；相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）保持现有行为。
- 永久回归: `tests/lib/evidence/trace.spec.ts` :: `attachSession refuses a session whose last working directory is another run`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts:140`
