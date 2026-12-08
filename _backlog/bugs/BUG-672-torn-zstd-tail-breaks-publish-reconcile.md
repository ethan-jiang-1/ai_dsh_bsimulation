---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: none
family: session-trace-contract
---

# BUG-672: A torn zstd tail makes the log unreadable and publish accepts a non-reconciling receipt

## 症状

scanFrames is called without allowTruncated on whole-file reads, so one incomplete trailing frame rejects the entire log ('bad zstd framing'): summarizeSessionLog/readSessionText/findSessionEvent all throw, while readHeadFrames (head path) tolerates the same tail. In publish, the resulting read error is converted into accept('receipt-only; session log unreadable'), which also skips accept()'s stale-state expect guard that every other accept call passes.

契约：packages/bizsim-pack/src/lib/session-log.ts:220 'const stop = (): ... | null => (allowTruncated && frames.length > 0 ? frames : null)' with allowTruncated=false and :261 'if (!frames) throw new Error(\'bad zstd framing\')'; consumed by packages/bizsim-pack/src/lib/publish.ts:137 'if (!found.ok) return accept(runDir, \'receipt-only; session log unreadable\', state)'

影响：A log that DSH reads and repairs is reported as 'session log unreadable: bad zstd framing' by `bsim check` and `bsim trace` (symptoms and timeline lost), and publish - the terminal status write - then publishes the run on any receipt row naming deliverables/FINAL.md with no reconciliation. Verified A/B: the same stale receipt (seq 999, no such present event) is refused when the log is whole and accepted (status accepted_working_view) when only the last frame is truncated, i.e. truncating the evidence file is what makes the forged/stale receipt pass.

## 根因

期望：Complete frames before a torn final frame stay readable (DSH's own scanner returns {frames, tornStart} and repairs the tail - vendor/dsh/packages/session/session-persistence-jsonl/src/zstd.ts:33-57, generation.ts tornTruncateTo), so trace/publish still see every committed event and a receipt must still reconcile with them.

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发见 `packages/bizsim-pack/src/lib/session-log.ts:261`；修复需保持相邻路径（见下永久回归的 boundary）不变，反向补丁见 `## 红绿证据`。

## 复现

```sh
npx tsx /tmp/audit/exp9.mts. Built a closed run + receipt {seq:999, path:deliverables/FINAL.md}, log frames: session/wd(complete), presented seq 1 + turn/end(complete), session/title(torn). Observed 'whole: refused: ... does not reconcile with the session log ...' vs 'torn: PUBLISHED status=accepted_working_view'; both variants linked via attachSession (which uses the head path). npx tsx /tmp/audit/exp7.mts shows summarize/readSessionText throw 'bad zstd framing' on the same bytes where DSH's scanZstdFrames returns frames=2, tornStart=181.
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/evidence/trace.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-668, BUG-669, BUG-670, BUG-671, BUG-673, BUG-674
- primary: BUG-668

## 修好判据

永久回归断言：`a torn trailing frame stays readable and a stale receipt is refused`；boundary 见卡内根因与审计证据；相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）保持现有行为。
- 永久回归: `tests/lib/evidence/trace.spec.ts` :: `a torn trailing frame stays readable and a stale receipt is refused`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/session-log.ts:261`
