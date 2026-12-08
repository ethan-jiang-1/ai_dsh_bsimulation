---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: none
family: session-trace-contract
---

# BUG-670: TRACE.md presents another run session as this case

## 症状

cwdMismatch compares only summary.cwd against the workspace/run. A session whose cwd is the project workspace but whose last working-directory/change names a sibling run (or which never bound the run at all) yields cwdMismatch=false and cwdStatus 'this case', and the symptoms/timeline of that foreign session are printed under '## Execution symptoms (session log)' with no warning.

契约：packages/bizsim-pack/src/lib/trace.ts:255 'cwdMismatch: Boolean(summary?.cwd && !legacyCwd && !onWorkspace)' drives both the WARNING block (:285-286) and 'bsim trace --events' (scripts/bsim/commands/ledger.ts:186-190)

影响：The artifact agents and operators read (TRACE.md) attributes another case's turn, tool-error and retry counts and its timeline to this run, while `bsim check --gate trace` fails on a fact TRACE.md never shows. An agent diagnosing a red gate is pointed at the wrong case; a human reading TRACE.md is told a green story.

## 根因

期望：The derived trace warns (and labels the sections as not this run's) when the session's binding is missing or names another run, as checkTrace already does for summary.workingDirectory (lib/gates/trace.ts:110-117).

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发见 `packages/bizsim-pack/src/lib/trace.ts:255`；修复需保持相邻路径（见下永久回归的 boundary）不变，反向补丁见 `## 红绿证据`。

## 复现

```sh
npx tsx /tmp/audit/exp2.ts: after the wrong bind above, traceRun(case-a) prints '- session cwd: this case', 'turns/steps: 1/100', 'last assistant: B work done' and no WARNING line, while checkTrace(case-a) reports the session is working in case-b. Same predicate suppresses the 'timeline below is NOT this run's' warning in `bsim trace --events`.
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/evidence/trace.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-668, BUG-669, BUG-671, BUG-672, BUG-673, BUG-674
- primary: BUG-668

## 修好判据

永久回归断言：`traceRun labels a foreign session as not this case`；boundary 见卡内根因与审计证据；相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）保持现有行为。
- 永久回归: `tests/lib/evidence/trace.spec.ts` :: `traceRun labels a foreign session as not this case`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts:255`
