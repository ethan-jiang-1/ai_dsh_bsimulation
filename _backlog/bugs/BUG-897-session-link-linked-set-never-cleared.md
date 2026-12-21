---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-897: A session auto-linked once can never relink: a valid session/enter bind leaves state.session_id null

## 症状

openspec/specs/platform/host-boundary/spec.md — "The host half binds a session to its run bundle": WHEN `POST /bizsim/session/enter` binds `<ws>/runs/case-x` ... THEN valid bindings update working directory and link `state.session_id`, refusals leave the session unchanged, and delayed cases link on the next session event without hijacking foreign owners.

A session auto-linked once to case A (first turn) is explicitly bound to case B with `session/enter` (bind) — the call returns `{run}` and moves cwd, but the follow-up event is skipped, so case B `state.session_id` stays `null` and case A keeps the session id. Control: an identical bind by a never-linked session links correctly (`runC.session_id = session-relink-0002`). Observed `runB.session_id = null`, `runA.session_id = session-relink-0001`. A takeover has the same failure.

## 根因

`installSessionLink` keeps a process-local `linked` Set (`host/session-link.ts` L126) and adds the session on first link (L172). Every later `attempt()` returns at `linked.has(sessionId)` (L137) before resolving the current run. Nothing clears `linked` on `working-directory/change`, `enterSession` bind, takeover or `mode=reset`.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-session-relink.ts`

## 本该红的检查

`tests/lib/host/host-session-link.spec.ts` only links a fresh session once. No "auto-link A → enterSession(bind B) → next event → B.session_id" case and no takeover variant; the seeded state-sequence walk never invokes installSessionLink.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/host-session-link.spec.ts :: a session auto-linked once relinks after a valid bind to another case
- 必须保持：A never-linked session bind and the foreign-owner refusal stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/host/session-link.ts`
- `packages/bizsim-pack/src/host/workspace.ts` (`enterSession`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

