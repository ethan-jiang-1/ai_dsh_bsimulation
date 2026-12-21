---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-898: A documented stale-owner relink succeeds at session/enter but the session-link listener refuses to write state.session_id

## 症状

openspec/specs/platform/host-boundary/spec.md — valid bindings update working directory and link `state.session_id`; openspec/specs/run/gates/spec.md — "a session names a stale recorded owner whose log is absent ... THEN ... a verified session may relink the stale owner".

A copied case / pruned home has `state.session_id = session-gone-0001` (no log in this home); a live Lead session with a readable log calls `session/enter` bind → `{run}` success and cwd moved, but `state.session_id` still names the dead owner. `activeLeadCaseDirOf(agent)` returns null, so the bound Lead loses typed tools and the case anchor. Observed `state.session_id after bind = session-gone-0001`, `activeLeadCaseDirOf(agent) = null`.

## 根因

`validateEnterTarget` (`host/workspace.ts` L677) and `attachSession` (`lib/trace.ts` L220/236) implement the `isUnverifiableOwner` stale exception, but `installSessionLink.attempt` (`host/session-link.ts` L157) does `if (owner && owner !== sessionId) return` with no stale exception. The host listener is the only writer of `state.session_id` in the HTTP bind flow, so the valid bind is accepted and never attached.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-session-stale-owner.ts`

## 本该红的检查

`tests/lib/host/session-trace-contract.spec.ts:150` proves stale relink only via `attachSession`; `host-workspace.spec.ts` only proves `enterSession` accepts it. No host sequence: dead owner → `enterSession(bind)` → `working-directory/change` → `state.session_id === live` and `activeLeadCaseDirOf !== null`.

## 修复编组

- 编组: solo
- 不并组: T2-01 (same listener, different trigger/owner check)

## 修好判据

- 永久回归: tests/lib/host/host-session-link.spec.ts :: a verified session relinks a stale owner through session/enter
- 必须保持：The live-owner refusal and attachSession stale-relink behaviour stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/host/session-link.ts`
- `packages/bizsim-pack/src/host/workspace.ts`
- `packages/bizsim-pack/src/lib/trace.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

