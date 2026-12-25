# Proposal: resume-pending-chat-truth

## Why

`BUG-1200`（source: e2e）在真实 DSH sandbox GUI 上点「在新建对话中继续回答」时：新会话已创建并 bind，但客户端记录 `resume pending case failed: cannot get property "conversation" without inject`，resume draft 永远进不了 composer。根因是 `requestResumeDraft` 在 strict Cordis context 上直接读未 inject 的 `ctx.conversation`。这是对既有承诺的违背（`openspec/specs/cockpit/ui/spec.md` 的 strict-context requirement 与 whole-client resume draft 用例），不是新需求。

## 可观察断言

- 入口: 案件列表 → 打开一个待人工决定的案件 → 只读复盘栏点「在新建对话中继续回答」。
- 看到: 新会话的 composer 里出现本地化的 resume draft；`globalThis.__BIZSIM_CLIENT_WARNINGS__` 不再出现 `resume pending case failed`。
- 反例: 把 `requestResumeDraft` 改回 `ctx.conversation` 优先，`tests/contracts/client-strict-context-matrix.spec.ts` 的新用例立刻变红。

## What Changes

- `requestResumeDraft` 通过 `ctx.get('conversation')` 读取未注入服务（与 composer lock 的读取顺序一致）。
- 新增 `tests/contracts/client-strict-context-matrix.spec.ts`：在会抛 `without inject` 的 strict Cordis proxy 上调 `resumePendingCaseInChat`，断言 draft 进入 composer。
- 明确不做：不改 `viewer-lock` 的会话模式分类，也不修 BUG-1201 的 blank+run-bound readonly 锁（同族另一卡，另轮处理）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: this is a contract-conforming bugfix; the strict-context requirement and the resume draft behaviour already exist (`skip_specs: true`).

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`
- Compatibility: 行为回到既有契约；无 schema 变化。
- Acceptance: 新 strict-context 用例 RED→GREEN；`cockpit-client-interactions`、`cockpit-client-surfaces`、`cockpit-cases-client` 三套保持绿。

## Decomposition

- source_issue: `BUG-1200-resume-draft-uninjected-conversation`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract family — the resume flow must read an un-injected service through `ctx.get` on the strict Cordis context.
- not_split_because: one owner function, one context contract. BUG-1201 (blank run-bound session stays readonly-locked) shares the user flow but is a different contract family (client-derived-state-stale) and is not carried; it stays a separate ready card.
- landing_order: 1 of 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/contract/viewer-lock.ts`
- seam: ui
- bounded question: Does `resumePendingCaseInChat` read `conversation` without the inject guard on a strict Cordis context?
- adjacent contracts: cockpit/ui (client strict-context requirement)
- evidence seam: `tests/contracts/client-strict-context-matrix.spec.ts`
- not in scope: session mode classification (`BUG-1201`), `vendor/dsh/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/resume-pending-chat-truth/`
- discovery entry: `_backlog/bugs/BUG-1200-resume-draft-uninjected-conversation.md`
- earliest capture layer: strict-context client contract spec (`tests/contracts/client-strict-context-matrix.spec.ts`)
