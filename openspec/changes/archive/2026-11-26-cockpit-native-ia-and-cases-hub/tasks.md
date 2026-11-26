# Tasks: cockpit-native-ia-and-cases-hub (2/3)

## 1. Unified Right Cockpit & Full-Width Cases Master-Detail Hub

- [x] 1.1 Red tests first: update `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, and `tests/contracts/readme-facts.spec.mjs` for unified `bizsim-cockpit` (`SegmentedTabs` + `navigation.params.section`), `sidebar.panellist` + `main` Master-Detail `Cases`, and `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`; confirmed RED before editing `src/client/`.
- [x] 1.2 Implement `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, refactor `packages/bizsim-pack/src/client/surfaces/cases.mjs` to Master-Detail, update `registration.mjs`, `shell.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `surfaces/{brief,process,settings}.mjs`, and `tools/build/client.mjs`; run `pnpm build:client`.
- [x] 1.3 Update `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, `docs/spec-trace.md`, and `probes/e2e/page-replay.mjs`; verify `pnpm typecheck`, `pnpm test:census`, `pnpm openspec:check`, `pnpm test:spec`, `pnpm export-dist`, and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: ran `node probes/e2e/dom-replay.mjs --locale zh --out runtime/e2e/dom/change2-zh.png` rendering real Chrome DOM + SettingsEntry with zero leaked/undefined keys (`runtime/e2e/dom/report.json`).
- [x] 2.2 Falsifier: temporarily hardcoded `'brief'` in `requestedSection` inside `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`; `node --test --test-name-pattern="CockpitHub SegmentedTabs" tests/contracts/cockpit-client.spec.mjs` failed (`'brief' !== 'settings'`); restored and verified GREEN.

## Delivery Record

- 外部行为: 右栏 4 个独立 Tab 收拢为单一 `bizsim-cockpit`（`BizSim`）Tab，内嵌原生 `DshSegmentedTabs` 切换 `简报 | 过程 | 设置` 并支持 `navigation.params.section` 深链直达（Composer `SettingsEntry` 直达 `settings`）；`Cases` 升级至左栏 `sidebar.panellist` + 全宽 `main` Master-Detail 工作台（支持状态筛选、`DshInput` 搜索、工作区分组、右侧只读简报预览与可选 `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })` 新建会话入口）。
- 影响面: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/`, `docs/design/40-cockpit.md`, `docs/spec-trace.md`, `probes/e2e/page-replay.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/readme-facts.spec.mjs`
- 验收面: L0, L1
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck` (PASS), `pnpm test:census` (195 suites), `pnpm openspec:check` (PASS), `node --test tests/contracts/{client-modules,cockpit-surface,cockpit-client,cockpit-documents,cockpit-shell,cockpit-settings-client,readme-facts,spec-trace}.spec.mjs` (107/107 PASS，含 `useTabInfo().tab.navigation` + revision 跳转、`main` root `retainedBy.mainView` 会话解析及极简宿主降级断言), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test:spec` (85 files: 762/762 PASS), `node probes/e2e/dom-replay.mjs --locale zh --out runtime/e2e/dom/change2-zh.png` (PASS), `pnpm export-dist` + `pnpm verify` (21/21 gates PASS).
- 证据坐标: `runtime/e2e/dom/change2-zh.png`, `tests/contracts/cockpit-client.spec.mjs#L121-L163`, `tests/contracts/cockpit-client.spec.mjs#L1881-L2025`, `tests/contracts/cockpit-surface.spec.mjs#L92-L135`, `pnpm typecheck`
- 先红检查: 实现前实跑 `tests/contracts/{cockpit-client,cockpit-surface,cockpit-settings-client,readme-facts}.spec.mjs` 触发新 IA 契约红灯（退出码 1）；归档前在 `surfaces/cockpit-hub.mjs` 屏蔽 `navigation.params.section` 触发 `CockpitHub SegmentedTabs` 红灯（退出码 1），恢复后转绿。
- 未执行的检查: `pnpm test:mutants --record-baseline` 与实时 `dsh-page.mjs` 浅/深双色实页取证将在 Change 3/3 全部客户端交付收口时统一执行并记录。

## Deviation Register

- none: scoped to Change 2/3 IA consolidation without Change 3/3 ambient slots or host edits
