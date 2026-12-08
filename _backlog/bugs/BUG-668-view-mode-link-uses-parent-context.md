---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: none
family: session-trace-contract
---

# BUG-668: A read-only viewer marks the session on a different Cordis context, so opening an unlinked case still links it

## 症状

The mark lives in hostViewSessionsByCtx, a WeakMap keyed by Context object identity (workspace.ts:349-359). enterSession/markHostViewSession run on the ctx.inject(['webServer'], child => registerCockpitRoutes(child)) child context (index.ts:353-355 -> cockpit/routes.ts:824 -> workspace.ts:602), while installSessionLink(ctx) and its listener hold the parent host context (index.ts:347). Cordis gives ctx.inject a distinct Context (verified: child === root is false, child.get still resolves services), so isHostViewSession(parentCtx, id) reads a different Set and returns false. The viewer's working-directory/change then auto-links the run.

契约：packages/bizsim-pack/src/host/workspace.ts:362 'Record a session as a read-only viewer in host memory so session-link never claims ownership.' read by packages/bizsim-pack/src/host/session-link.ts:95 'isHostViewSession(ctx, sessionId)'

影响：A draft/unlinked case opened read-only in the cockpit is claimed by the viewer session: state.session_id becomes the blank viewer, the real Lead session that later works the case is refused ('run is already linked to <viewer>; refusing to bind'), and TRACE.md/the trace gate then evaluate the viewer's empty log (no assistant message, no turn/end, no lead tool face), leaving the case unpublishable. The same split also makes clearHostViewSession/retirePriorViewers' view bookkeeping inconsistent with the linker.

## 根因

期望：A session marked at enterSession(mode:'view') is skipped by the session-link listener for the lifetime of the mark, so a read-only view never writes state.session_id (the repo test 'view-mode enterSession never links unlinked state.json' asserts exactly this).

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发见 `packages/bizsim-pack/src/host/workspace.ts:349`；修复需保持相邻路径（见下永久回归的 boundary）不变，反向补丁见 `## 红绿证据`。

## 复现

```sh
npx tsx /tmp/audit/exp5.mts (fixture: /tmp run with state.session_id null, viewer log header on disk; installSessionLink on ctx A, enterSession on a distinct ctx B as index.ts does). Observed: enterSession(view) -> {run: <case>} with session_id null, then after the persisted working-directory/change plus one later session event, state.session_id === 'session-viewer-0001' and no refusal is logged. The repo test passes only because it hands the same ctx object to both calls (tests/lib/host/host-session-link.spec.ts:396,399).
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/host/host-session-link.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-669, BUG-670, BUG-671, BUG-672, BUG-673, BUG-674
- primary: BUG-668

## 修好判据

永久回归断言：`a read-only viewer on a child context never links the run`；boundary 见卡内根因与审计证据；相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）保持现有行为。
- 永久回归: `tests/lib/host/host-session-link.spec.ts` :: `a read-only viewer on a child context never links the run`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/host/workspace.ts:349`
