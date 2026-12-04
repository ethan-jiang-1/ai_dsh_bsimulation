# Design: fix-expert-critic-dsh-icon

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-435` | Render `ExpertToolCard` with `toolName === 'critic'` | `ROLE_ICONS.critic` names `'IconAlertCircleOutlineRegular'`, which DSH `ui-primitives` does not export, so `dshIcon` returns `null` | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard uses valid DSH ui-primitives icons across all four roles` |

## Context

`packages/bizsim-pack/src/client/surfaces/tool-views.mjs` maps `EXPERT_TOOL_NAMES` to DSH `@deepseek-ai/dsh-client-ui-primitives` icon component names via `ROLE_ICONS` and renders `dshIcon(ROLE_ICONS[toolName], { size: 14 })` inside `ExpertToolCard`.

## Goals / Non-Goals

- Goals: Map `ROLE_ICONS.critic` to `'IconWarningOutlineRegular'` (a verified export in `vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx`), rebuild `client.js`, and add a regression verifying all four roles render a real exported DSH icon.
- Non-Goals: Altering `vendor/dsh` or modifying fallbacks for optional toolbar icons.

## Decisions

1. Switch `ROLE_ICONS.critic` in `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` from `'IconAlertCircleOutlineRegular'` to `'IconWarningOutlineRegular'` (circle with `!` warning artwork exported by `@deepseek-ai/dsh-client-ui-primitives`).

## Alternatives

- Shipping a custom inline SVG in BizSim: violates DSH-first ui-primitives reuse when `IconWarningOutlineRegular` is already exported by the host primitives package.

## Risks / Trade-offs

- Low risk: localized to one string constant in `ROLE_ICONS`; all four expert icons (`IconSearchOutlineRegular`, `IconWarningOutlineRegular`, `IconUsersOutlineRegular`, `IconChecklistOutlineRegular`) are pinned against `vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx` exports.

## Migration Plan

`none`
