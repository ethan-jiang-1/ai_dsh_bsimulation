# Proposal: composer-placeholder-no-prefill

## Why

Blank Lead sessions in BizSim exhibited two defects violating the empty-composer contract (`BUG-1202-composer-prefill-not-empty`): clicking the second Quickstart card ("只有一个商业想法" / "Just a business idea") called `props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc'))` to write editable text into the composer (which DSH also persists per session in browser `localStorage`), and `registration.tsx` never registered DSH's native `conversation.input.placeholder` chain slot, leaving empty blank-Lead composers falling back to DSH's engineering prompt.

Full repository and `runtime/harness-home/` search confirmed zero occurrences of `"小老板"` in BizSim; DSH's read-only `vendor/dsh/packages/client/ui-conversation/src/client/input/hub.ts` (`readConversationDraft`) restores browser-persisted drafts per session. Removing BizSim's blank-composer `setDraft` prefill guarantees BizSim never seeds persistent editable text into a blank Lead composer.

## 可观察断言

- 入口: Blank Lead session native composer and the second card ("只有一个商业想法" / "Just a business idea") in `QuickstartDock` (`conversation.input.dock`).
- 看到: The empty composer stays empty (`draft === ''`) and shows localized non-interactive commercial guidance via DSH's native `conversation.input.placeholder` slot; clicking the idea card toggles the placeholder to the idea-guiding prompt and shows the calm idea cue without calling `setDraft` or submitting, while non-Lead/non-blank/bound/viewer sessions return `null` from `select` so host defaults remain intact.
- 反例: Restoring `setDraft(tr(t, 'intake.draft.noDoc'))` in `quickstart.tsx` or removing the `conversation.input.placeholder` registration turns `tests/contracts/cockpit-intake-concierge.spec.ts` (`BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft`) red.

## What Changes

- Register DSH's native `conversation.input.placeholder` chain slot (`priority: -1`, `locale: NS`) in `packages/bizsim-pack/src/client/registration.tsx`, backed by one shared blank-Lead predicate (`selectBlankLeadPlaceholder`) in `intake-actions.tsx` and reactive re-registration on host-default-preset / view-session / projection-data updates.
- Replace the idea card's `setDraft(tr(t, 'intake.draft.noDoc'))` call in `packages/bizsim-pack/src/client/intake/quickstart.tsx` with per-session placeholder mode toggling (`'default' | 'idea'`, cleared on store/intake reset) and `aria-pressed` visual active state (`bsim-v7-card--active`, token-only CSS).
- Add bilingual `intake.placeholder.blank` and `intake.placeholder.idea` keys to both `dictionaries-zh-intake.ts` and `dictionaries-en-intake.ts`, and delete dead blank-composer prefill keys (`intake.draft.noDoc`, `quickstart.prompt.expansion`, `quickstart.prompt.pricing`, `quickstart.prompt.channel`).
- Update `cockpit-client.spec.ts`, `cockpit-expert-onboarding.spec.ts`, `cockpit-intake-concierge.spec.ts`, and `dsh-whole-client-intake-expert.vitest.ts` to assert placeholder registration, empty composer, and boundary isolation.
- 明确不做：不修改 `vendor/dsh/`（含 `readConversationDraft` 的浏览器 `localStorage` 草稿恢复逻辑）；不改变文件夹导入 `insertText(refLine, span)` 行为；不改变活跃/已结案件 `Brief`、`WhatIfLab`、`CashflowLab` 的显式草稿引导按钮；不改变 `GuidePage` / `cafe-payback` 只读标杆预览。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: Blank Lead sessions keep the native composer empty and register DSH's `conversation.input.placeholder` chain slot for non-interactive bilingual placeholder guidance; clicking the idea-only card switches placeholder guidance without calling `setDraft` or submitting, while declining (`select` returning `null`) on non-Lead, non-blank, bound, and read-only viewer sessions.

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`
- Compatibility: Uses DSH's public `conversation.input.placeholder` slot (`kind: 'chain'`, `scope: 'session'`, `inline: true`); zero `vendor/dsh` edits; non-BizSim sessions fall through to DSH's built-in prompt.
- Acceptance: `BUG-1202` RED→GREEN via `pnpm backlog:prove-red`, `pnpm build:pack`, targeted contract tests, `pnpm test:client:whole`, independent review, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `BUG-1202-composer-prefill-not-empty`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: Single contract family (`host-contract-assumption`) across the blank Lead composer intake surface (`QuickstartDock` + `conversation.input.placeholder`).
- not_split_because: Placeholder registration, removing `setDraft` prefill, dictionary cleanup, and contract tests all implement one atomic empty-composer invariant.
- landing_order: `composer-placeholder-no-prefill`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/intake/quickstart.tsx`
- seam: ui
- bounded question: Does a blank Lead session display bilingual commercial placeholder guidance via DSH's `conversation.input.placeholder` slot and keep the composer empty when the idea card is clicked, while preserving host defaults on all non-blank/non-Lead/bound/viewer sessions?
- adjacent contracts: `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/dictionaries-{zh,en}-intake.ts`, `vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts`
- evidence seam: `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`
- not in scope: `vendor/dsh/` draft persistence, folder import `insertText`, active-case `Brief`/`WhatIfLab`/`CashflowLab` draft CTAs, `GuidePage`/`cafe-payback` preview.
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/intake/quickstart.tsx`
- discovery entry: blank Lead session native composer and `QuickstartDock` idea card
- earliest capture layer: `tests/contracts/cockpit-intake-concierge.spec.ts`
