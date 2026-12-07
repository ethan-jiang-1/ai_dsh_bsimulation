# Proposal: fix-cockpit-022-dock-geometry-and-a11y

## Why

Round 2 DSH `0.2.2-rc.5` exploratory QA uncovered two P1 layout, popover, and accessibility defects (`BUG-628`, `BUG-629`):
1. Live Chrome measurements at `390×820` and `1280×800` showed both `QuickstartDock` (`.bsim-intake-strip`) and `CaseProgressDock` (`.bsim-dock`) spanning `left: 0, width: 383` while DSH 0.2.2's `[data-composer-card]` directly beneath sits at `left: 16, width: 351` (inset by `--dsh-composer-side-clearance`), causing cards and copy to slam flush against the left viewport edge on mobile and overhang both sides of the composer on desktop.
2. `CaseProgressDock`'s collapse toggle omitted `aria-expanded` and mapped `running`/`active` steps to gray `pending` dots; `SessionHeaderChip`'s `.bsim-header-popover` lacked left-edge viewport flip on 390px screens; and `usePopoverDismiss` ignored `event.defaultPrevented` and open host `[role="dialog"]` / `[data-shortcut-modal]` overlays on `Escape`.

## 可观察断言

- 入口: DSH 0.2.2 Web UI 空白会话（`QuickstartDock`）与绑定会话（`CaseProgressDock`、`SessionHeaderChip`）在 `390×820` 与 `1280×800` 视口及宿主弹窗叠加场景。
- 看到: `.bsim-intake-strip` 与 `.bsim-dock` 消费 `--dsh-composer-side-clearance` 与正下方 `[data-composer-card]` 左右对齐；`CaseProgressDock` 折叠按钮带 `aria-expanded` 且 `running` 步骤高亮 `active` 圆点；窄屏 `SessionHeaderChip` 弹层自动左翻不裁切；宿主弹窗打开时 `usePopoverDismiss` 不穿透关闭底层弹层。
- 反例: 回退 `shell.mjs` / `ambient.mjs` / `dsh-primitives.mjs` 对应行后，`cockpit-surface.spec.mjs` 与 `cockpit-client-surfaces.spec.mjs` 对应回归必须变红。

## What Changes

- Align `.bsim-intake-strip` and `.bsim-dock` with DSH 0.2.2's `--dsh-composer-side-clearance` token (falling back cleanly to `0px` outside DSH 0.2.2) and prevent `.bsim-intake-strip--cue-only` from resetting horizontal padding to `0`.
- Add `aria-expanded` and `running`/`active` step dot state to `CaseProgressDock`, add `.bsim-header-popover--start` left-edge flip to `SessionHeaderChip`, and guard `usePopoverDismiss` against `event.defaultPrevented` and open host dialogs.
- 明确不做：不改 DSH 原生 `InputBar.module.css` 或 `ConversationRoot.module.css`（`R-001`），不引入硬编码颜色或 `:nth-child` 选择器（`R-042`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client-surfaces.spec.mjs`
- Compatibility: gracefully degrades to `0px` clearance when `--dsh-composer-side-clearance` is absent
- Acceptance: `cockpit-surface.spec.mjs` & `cockpit-client-surfaces.spec.mjs` 29/29 green + `pnpm test:page` green + live Chrome 390px alignment check + `pnpm backlog:prove-red` RED→GREEN on `BUG-628` & `BUG-629`

## Decomposition

- source_issue: `BUG-628-dsh-022-input-dock-misaligned-at-390-and-1280`
- change_count: 1
- this_change: none
- carried_issues: `BUG-629-ambient-dock-missing-aria-expanded-active-dot-and-popover-flip`
- why_this_many: one contract family (`cockpit/ui::Client uses DSH native primitives, brand identity, and accessible responsive layout`) covering DSH 0.2.2 dock geometry, ambient accessibility, and popover viewport/modal boundaries
- not_split_because: both bugs edit the same ambient dock/popover surface and stylesheet (`shell.mjs`)
- landing_order: 4 of 4 Round 2 bug-fix clusters

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/{shell,surfaces/ambient,dsh-primitives}.mjs`
- seam: ui
- bounded question: align conversation input docks with DSH 0.2.2 `--dsh-composer-side-clearance` and enforce accessible toggles, popover edge flipping, and modal-safe Escape dismissal
- adjacent contracts: `cockpit/ui::Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions`
- evidence seam: `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client-surfaces.spec.mjs`, `pnpm test:page`, live Chrome verification + `pnpm backlog:prove-red`
- not in scope: run-settings sync, Cases viewer lifecycle, process/studio polling
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/`
- discovery entry: `tests/contracts/cockpit-surface.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-surface.spec.mjs`
