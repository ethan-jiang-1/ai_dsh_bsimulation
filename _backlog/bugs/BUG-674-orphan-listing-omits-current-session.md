---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: none
family: session-trace-contract
---

# BUG-674: bsim trace --orphans omits the session that is working in the run

## 症状

The head-only prefilter drops any session whose first 64 events end with a working-directory/change to a different run, without reading the rest of the log. Verified with a session whose head wd is case-a and whose final wd is case-b: findWorkspaceSessions(case-b) returns [] (the session that works in case-b is invisible), while findWorkspaceSessions(case-a) also returns [] (correctly excluded by the full summary). The session therefore appears in no workspace listing at all.

契约：packages/bizsim-pack/src/lib/trace.ts:498 'if (headerKey !== runKey && typeof headWorking === \'string\' && canonicalPath(headWorking) !== runKey) continue' discards the candidate before summarizeSessionLog; advertised as the recovery by lib/gates/trace.ts:74 'bsim trace <run> --orphans lists candidates'

影响：The trace gate tells the operator to find the session with `--orphans`; on a cold/unresumed session that listing prints 'no unlinked sessions in this workspace' although the only valid candidate is on disk, so the case cannot be linked through the documented path (and the same listing is what feeds `bsim session`).

## 根因

期望：A session whose last committed working-directory/change is this run is listed as a candidate (the same rule the full-summary branch at :511-512 applies).

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发见 `packages/bizsim-pack/src/lib/trace.ts:498`；修复需保持相邻路径（见下永久回归的 boundary）不变，反向补丁见 `## 红绿证据`。

## 复现

```sh
npx tsx /tmp/audit/exp12.mts (workspace with runs/case-a and runs/case-b; session log: session(cwd=ws), wd->case-a, 100 filler events, wd->case-b). Observed: 'orphans for runB (the run the session works in now): []' and 'orphans for runA (the run it left): []'.
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/evidence/trace.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-668, BUG-669, BUG-670, BUG-671, BUG-672, BUG-673
- primary: BUG-668

## 修好判据

永久回归断言：`orphan listing includes the session that works in the run`；boundary 见卡内根因与审计证据；相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）保持现有行为。
- 永久回归: `tests/lib/evidence/trace.spec.ts` :: `orphan listing includes the session that works in the run`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts:498`
