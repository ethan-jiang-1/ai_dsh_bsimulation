# Tasks

## 1. Live Reactivity & Compact Feedback (`BUG-625`, `BUG-626`, `BUG-627`)

- [x] 1.1 Add red tests first in `cockpit-studio.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, and `cockpit-intake-concierge.spec.mjs` and observe 3/3 FAIL.
- [x] 1.2 Implement fingerprint-gated live refresh + null guards (`store.mjs`, `studio-store.mjs`, `process.mjs`), `ExpertToolCard` cache subscription (`tool-views.mjs`), and compact copy status (`doc-actions.mjs`), then rebuild `client.js`.
- [x] 1.3 Verify 53/53 tests pass across the three contract suites.

## 2. Sighting

- [x] 2.1 Real entry: advancing active run with Process/Decision Desk open, opening session with historical expert tool cards, and copying FINAL.md in narrow right-sidebar preview.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` reverts each bug's minimal hunk and proves RED→GREEN.

## Delivery Record

- 外部行为: 活跃推演推进时「过程」与「决策台」自动刷新且无 2s 轮询风暴、`ProcessTab` 对缺省字段容错不崩；`ExpertToolCard` 响应投影与评审缓存水合呈现按钮与徽章；紧凑 `CaseDocActions` 菜单关闭后保留可见 `role="status"` 复制反馈。
- 影响面: `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: stale UI state / uncaught null dereference / missing user feedback
- 选层理由: In-process hook and component contract specs exercise the real stores, subscriptions, and render output deterministically without Chrome (`R-046`).
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `cockpit-studio.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, `cockpit-intake-concierge.spec.mjs` (53/53 pass), `pnpm backlog:prove-red` for `BUG-625..627`
- 证据坐标: `tests/contracts/{cockpit-studio,cockpit-expert-onboarding,cockpit-intake-concierge}.spec.mjs`
- 先红检查: `BUG-625`, `BUG-626`, `BUG-627` all failed RED before implementation and pass `backlog:prove-red`
- 未执行的检查: none

## Deviation Register

- none: strictly conforms to existing single-store reactivity and UI feedback contracts
