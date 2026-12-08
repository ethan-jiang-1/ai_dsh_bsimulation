---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: none
family: session-trace-contract
---

# BUG-673: A case keeps an unverifiable session owner and every documented relink path refuses

## 症状

sessionOwnerOf (host/workspace.ts:220-232) returns any non-empty state.session_id and neither assertNoForeignOwner, validateEnterTarget(mode 'bind') nor enterSession ever checks whether that session exists. Verified with state.session_id = session-gone-0001 and a valid new session bound to the case's directory: the auto-link logs 'run ... is already linked to session-gone-0001; session-new-0001 stays unlinked', POST /bizsim/session/enter bind answers 400 with the same refusal, and `bsim session <run> --id <new>` throws the same refusal - all three documented paths dead-end while the gate demands a DSH_HOME that no longer exists. The same wedge is produced whenever a session moves on: enterSession(mode 'bind') permits moving a session that is already another run's owner to a new run, leaving the first run pinned to it. The only way out is the destructive adopt-into-a-new-directory path (case-ops.ts:584-610 clears session_id).

契约：packages/bizsim-pack/src/lib/trace.ts:107-112 'assertNoForeignOwner ... run is already linked to ...; refusing to relink it to ...' keeps an owner it never resolves; packages/bizsim-pack/src/host/workspace.ts:451-453 refuses mode=bind for the same owner; lib/gates/trace.ts:78-80 offers only 'set DSH_HOME to the home that ran this session'

影响：A copied/archived case, a pruned runtime home (`pnpm runtime:clean` wipes runtime/harness-home/sessions) or a moved session leaves the run permanently linked to a session that cannot produce its trace: auto-link refuses, the cockpit bind refuses, the CLI refuses, and the gate stays red with advice ('set DSH_HOME') that does not apply. The dev workspace is already in this state (e.g. runtime/default-bsim-workspace/runs/case-h2 -> session-d97c1be4-... whose log is gone).

## 根因

期望：A recorded owner whose session has no log anywhere in the configured DSH home is treated as an unverifiable link: report it explicitly and allow the documented relink (or emit a coded stale-owner refusal naming the repair), the same way attachSession refuses to *write* an unverifiable session ('refusing to link an unverified session', trace.ts:121-124).

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发见 `packages/bizsim-pack/src/lib/trace.ts:108`；修复需保持相邻路径（见下永久回归的 boundary）不变，反向补丁见 `## 红绿证据`。

## 复现

```sh
npx tsx /tmp/audit/exp11.mts: run with state.session_id='session-gone-0001'; home contains only session-new-0001 whose log proves cwd=ws and working-directory=case-run. Observed: gate errors ['session log not found for session-gone-0001 ... set DSH_HOME to the home that ran this session'], 'bsim session --id NEW => run is already linked to session-gone-0001; refusing to relink it to session-new-0001', enter(bind) => {error:'run ... is already linked to session-gone-0001; refusing to bind session-new-0001'}, final session_id unchanged.
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/host/host-session-link.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-668, BUG-669, BUG-670, BUG-671, BUG-672, BUG-674
- primary: BUG-668

## 修好判据

永久回归断言：`a stale recorded owner can be relinked to the live session`；boundary 见卡内根因与审计证据；相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）保持现有行为。
- 永久回归: `tests/lib/host/host-session-link.spec.ts` :: `a stale recorded owner can be relinked to the live session`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts:108`
