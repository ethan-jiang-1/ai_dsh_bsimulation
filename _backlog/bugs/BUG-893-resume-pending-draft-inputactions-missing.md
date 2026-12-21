---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-893: resumePendingCaseInChat never inserts the pending-HITL draft: the real DSH ctx has no inputActions service

## 症状

openspec/specs/cockpit/ui/spec.md — "the dock renders a calm read-only handoff banner with at most 2 actions (open brief or resume pending HITL ...)" and the accepted design: "Ensure `resumePendingCaseInChat` creates a Lead session and invokes `/bizsim/session/enter { mode: 'bind', takeover: true }` before opening the session and inserting the draft"; UI/UX Contract: "Resume pending HITL ... + inserts draft".

Clicking "Continue in new session" creates and binds a Lead session, then the composer stays empty. On the real composed DSH client `ctx.get('inputActions') === undefined` (observed: `direct= undefined undefined`, `ctx keys matching /input/: []`), so `if (inputActions && typeof inputActions.insertText === 'function')` is false and `viewer.resumePendingDraft` is never inserted. The local `(sid, text)` type assertion also contradicts the real DSH `InputActions.insertText(text, span)`, which is a slot prop (shell.actions), not a ctx service.

## 根因

`client/contract/viewer-lock.ts` L341-346 reads `ctx.get('inputActions')` with a local assertion and L374-379/390-394 calls `inputActions.insertText(sid, draft)`. Real DSH `InputActions` is passed as the `inputActions` slot prop on `shell.actions` (`vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts` L277-293; `apply.ts` L320/331), not a ctx service. The branch is silently skipped; the new Lead session is created but has no draft.

## 复现

`npx vitest run --config runtime/round3-hunt/client-contract/vitest.whole.poc.config.ts runtime/round3-hunt/client-contract/input-actions-service.vitest.ts --reporter=verbose`

## 本该红的检查

`tests/contracts/cockpit-client-interactions.spec.ts` L1373 and `tests/contracts/dsh-whole-client-decision.vitest.ts` L978 use a fake ctx that stuffs `ctx.get('inputActions')` or only take the startSession branch. No whole-client assertion checks that the new session's composer draft equals the localized prompt. `dsh-client-contracts.spec.ts` only checks member call arity, not that `ctx.get('inputActions')` is a real service.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client-decision.vitest.ts :: resume pending HITL inserts the localized draft into the real composer
- 必须保持：startSession branch and the read-only viewer flow stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/viewer-lock.ts`
- `vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts` (read-only contract)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

