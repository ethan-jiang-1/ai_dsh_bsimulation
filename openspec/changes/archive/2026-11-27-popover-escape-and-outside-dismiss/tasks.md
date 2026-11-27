# Tasks

## 1. Implementation

- [x] 1.1 Write failing RED test in `tests/contracts/cockpit-client.spec.mjs` (`SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown`).
- [x] 1.2 Add `usePopoverDismiss` + `DshButton` `buttonRef` in `packages/bizsim-pack/src/client/dsh-primitives.mjs` and wire them in `ambient.mjs` (`SessionHeaderChip`) and `settings.mjs` (`SettingsEntry`), then rebuild `client.js`.
- [x] 1.3 Verify GREEN, run `pnpm backlog:prove-red`, archive, and add matching `docs/spec-trace.md` row.

## 2. Sighting

- [x] 2.1 Real entry: opening `.bsim-header-popover` or `.bsim-pace-menu` and pressing `Escape` or clicking outside dismisses the menu immediately.
- [x] 2.2 Falsifier: revert `usePopoverDismiss` wiring and re-run `cockpit-client.spec.mjs`; test fails RED.

## Delivery Record

- 外部行为: `.bsim-header-popover` and `.bsim-pace-menu` dismiss on `Escape` (restoring trigger focus) and outside `pointerdown`.
- 影响面: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `node --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-settings-client.spec.mjs` (79/79 pass)
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` (`SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown`)
- 先红检查: confirmed RED (`AssertionError`: `outside pointerdown must close header popover`)
- 未执行的检查: none

## Deviation Register

- none: matches Step 4 plan
