# Tasks: cockpit-native-ia-and-cases-hub (2/3)

## 1. Unified Right Cockpit & Full-Width Cases Master-Detail Hub

- [ ] 1.1 Red tests first: update `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, and `tests/contracts/readme-facts.spec.mjs` for unified `bizsim-cockpit` (`SegmentedTabs` + `navigation.params.section`), `sidebar.panellist` + `main` Master-Detail `Cases`, and `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`; confirm RED before editing `src/client/`.
- [ ] 1.2 Implement `CockpitHub` in `packages/bizsim-pack/src/client/surfaces/`, refactor `packages/bizsim-pack/src/client/surfaces/cases.mjs` to Master-Detail, update `registration.mjs`, `shell.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `index.mjs`, and `tools/build/client.mjs`; run `pnpm build:client`.
- [ ] 1.3 Update `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, and `docs/spec-trace.md`; verify `pnpm typecheck`, `pnpm test:census`, `pnpm openspec:check`, `pnpm test:spec`, `pnpm export-dist`, and `pnpm verify`.

## 2. Sighting

- [ ] 2.1 Real entry: run `node probes/e2e/dom-replay.mjs --locale zh --out runtime/e2e/dom/change2-zh.png` after IA consolidation.
- [ ] 2.2 Falsifier: verify breaking `navigation.params.section` wiring or adding a second right-sidebar tab fails `tests/contracts/cockpit-client.spec.mjs`; restore and verify GREEN.

## Delivery Record

- 外部行为: 待实现
- 影响面: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/`, `docs/design/40-cockpit.md`, `tests/contracts/`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 待运行
- 证据坐标: 待补充
- 先红检查: 待运行
- 未执行的检查: none

## Deviation Register

- none: scoped to Change 2/3 IA consolidation without Change 3/3 ambient slots or host edits
