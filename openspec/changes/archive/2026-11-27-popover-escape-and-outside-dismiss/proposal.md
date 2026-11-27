# Proposal: popover-escape-and-outside-dismiss

## Why

`SessionHeaderChip` (`.bsim-header-popover` in `ambient.mjs`) and `SettingsEntry` (`.bsim-pace-menu` in `settings.mjs`) only kept local `useState(false)` toggles around `DshMenuSurface`, without any `Escape` keydown listener, outside `pointerdown` listener, or focus restoration back to the trigger button. In live DSH Web GUI sessions, both menus stayed floating over conversation content until clicked again inside their trigger or menu items.

## 可观察断言

- 入口: 在已绑定案件的活跃会话中打开顶栏 `SessionHeaderChip` 下拉或 Composer `SettingsEntry` 节奏菜单。
- 看到: 按下 `Escape` 立即收起浮层并把焦点交回触发按钮；点击容器外空白区域（`pointerdown`）立即收起浮层；点击内部不误关。
- 反例: 移除 `usePopoverDismiss` 调用并重跑 `cockpit-client.spec.mjs`，回归测试变红。

## What Changes

- Add shared `usePopoverDismiss(open, onClose, containerRef, triggerRef)` hook in `packages/bizsim-pack/src/client/dsh-primitives.mjs` (plus optional `buttonRef` forwarding in `DshButton`).
- Wire `containerRef`, `triggerRef`, and `usePopoverDismiss` into `SessionHeaderChip` (`ambient.mjs`) and `SettingsEntry` (`settings.mjs`).
- Rebuild `packages/bizsim-pack/src/client/client.js`.
- 明确不做：不改变菜单内部动作与宿主全局 `Escape` 对话框处理。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: require floating popovers (`.bsim-header-popover` and `.bsim-pace-menu`) to dismiss on `Escape` (restoring trigger focus) and outside `pointerdown`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/client.js`
- Compatibility: purely additive DOM keyboard/pointer dismiss behavior; internal click actions remain unchanged.
- Acceptance: `tests/contracts/cockpit-client.spec.mjs`, `pnpm backlog:prove-red BUG-295-floating-popovers-ignore-escape-and-outside-click`

## Decomposition

- source_issue: `BUG-295-floating-popovers-ignore-escape-and-outside-click`
- change_count: 1
- this_change: `popover-escape-and-outside-dismiss`
- carried_issues: none
- why_this_many: one shared `usePopoverDismiss` primitive serves both `SessionHeaderChip` and `SettingsEntry`
- not_split_because: both floating popovers share the same missing dismiss contract
- landing_order: 4

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/dsh-primitives.mjs`
- seam: ui
- bounded question: Do both `.bsim-header-popover` and `.bsim-pace-menu` close on `Escape` (restoring focus) and outside `pointerdown` without breaking inside clicks?
- adjacent contracts: `DshMenuSurface`, `MenuSurface.tsx`, `SessionHeaderChip`, `SettingsEntry`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`
- not in scope: `vendor/dsh` `MenuSurface.tsx`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/dsh-primitives.mjs`
- discovery entry: Conversation header `BizSim` chip popover and Composer `Settings` pace menu
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
