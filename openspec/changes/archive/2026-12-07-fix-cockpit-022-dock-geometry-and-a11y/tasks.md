# Tasks

## 1. DSH 0.2.2 Dock Geometry & Ambient A11y (`BUG-628`, `BUG-629`)

- [x] 1.1 Add red tests first in `cockpit-surface.spec.mjs` and `cockpit-client-surfaces.spec.mjs` and observe 2/2 FAIL.
- [x] 1.2 Update `shell.mjs`, `surfaces/ambient.mjs`, and `dsh-primitives.mjs`, then rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Verify `cockpit-surface.spec.mjs` and `cockpit-client-surfaces.spec.mjs` pass 29/29 GREEN.

## 2. Sighting

- [x] 2.1 Real entry: live DSH 0.2.2 Chrome at `390×820` & `1280×800` verifying `.bsim-intake-strip` and `.bsim-dock` align with `[data-composer-card]`, plus ambient toggle/popover/modal checks.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` reverts each bug's minimal hunk and proves RED→GREEN.

## Delivery Record

- 外部行为: `390×820` 与 `1280×800` 下 `QuickstartDock` 与 `CaseProgressDock` 与 DSH 0.2.2 `[data-composer-card]` 左右精准对齐；`CaseProgressDock` 折叠按钮暴露 `aria-expanded` 且 `running` 步骤高亮；`SessionHeaderChip` 窄屏自动左翻；`usePopoverDismiss` 不穿透宿主弹窗。
- 影响面: `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: responsive layout misalignment / ARIA missing / popover clipping / modal Escape leak
- 选层理由: `cockpit-surface.spec.mjs` and `cockpit-client-surfaces.spec.mjs` lock token consumption, ARIA, flip logic, and modal guard deterministically (`R-046`), corroborated by live Chrome geometry measurement.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `cockpit-surface.spec.mjs`, `cockpit-client-surfaces.spec.mjs` (29/29 pass), `pnpm test:page`, live Chrome verification, `pnpm backlog:prove-red` for `BUG-628..629`
- 证据坐标: `tests/contracts/{cockpit-surface,cockpit-client-surfaces}.spec.mjs`
- 先红检查: `BUG-628`, `BUG-629` both failed RED before implementation and pass `backlog:prove-red`
- 未执行的检查: none

## Deviation Register

- none: strictly follows DSH 0.2.2 `--dsh-composer-side-clearance` token and existing `cockpit/ui` accessibility rules
