# Proposal: fix-expert-critic-dsh-icon

## Why

In `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `ROLE_ICONS.critic` maps to `'IconAlertCircleOutlineRegular'`. `@deepseek-ai/dsh-client-ui-primitives` (`vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx`) does not export `IconAlertCircleOutlineRegular` — its warning circle icon export is `IconWarningOutlineRegular` — so `dshIcon(ROLE_ICONS.critic, { size: 14 })` returns `null` and the Critic card in Live Expert Room renders without a role icon (`BUG-435`).

## 可观察断言

- 入口: Live Expert Room `tool.call.toolview` card when `toolName === 'critic'`
- 看到: `ExpertToolCard` renders a valid exported DSH icon (`IconWarningOutlineRegular`) across all four `EXPERT_TOOL_NAMES` (`analyst`, `critic`, `panelist`, `validator`).
- 反例: Reverting `ROLE_ICONS.critic` back to `'IconAlertCircleOutlineRegular'` breaks `tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard uses valid DSH ui-primitives icons across all four roles`.

## What Changes

- Replace `ROLE_ICONS.critic` in `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` from `'IconAlertCircleOutlineRegular'` to `'IconWarningOutlineRegular'`.
- Rebuild `packages/bizsim-pack/client/client.js` and add a permanent regression in `tests/contracts/cockpit-expert-onboarding.spec.mjs` wired against real `vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx` exports.
- 明确不做：不修改 `vendor/dsh`，不改变其他 `ROLE_ICONS`（`IconSearchOutlineRegular`、`IconUsersOutlineRegular`、`IconChecklistOutlineRegular`）或 `dshIcon` 回退行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: fixes broken icon lookup for `critic` while keeping `analyst`, `panelist`, `validator` unchanged.
- Acceptance: `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `pnpm test:client:whole`, `pnpm verify:fast`

## Decomposition

- source_issue: `BUG-435-expert-critic-nonexistent-dsh-icon`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single DSH ui-primitives icon contract defect in `ROLE_ICONS`.
- not_split_because: Singleton fix in one owner file (`tool-views.mjs`).
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- seam: ui
- bounded question: Does every `ROLE_ICONS` entry in `ExpertToolCard` resolve to an icon actually exported by `@deepseek-ai/dsh-client-ui-primitives`?
- adjacent contracts: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx`
- evidence seam: `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- not in scope: Cases hub, Studio, Composer
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- discovery entry: Live Expert Room `tool.call.toolview` (`critic`)
- earliest capture layer: `tests/contracts/cockpit-expert-onboarding.spec.mjs`
