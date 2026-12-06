# Tasks: entry-concierge-polish

## 1. Headless locale sync, blank toolbar convergence, UX v7 Variant A & Cases empty state

- [ ] 1.1 Add/update RED tests in `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, and `tests/contracts/cockpit-cases-client.spec.mjs` covering headless locale sync, blank `SettingsEntry` hiding, `ImportFolderEntry` mutual exclusion, UX v7 3 micro-cards + 1-click demo `setDraft + submit()` (`composerBlock` safe fallback), `HeroOptionsEntry`, calm `default-workspace` copy, 390px/token styles, and `Cases` empty state
- [ ] 1.2 Implement headless locale sync + `conversation.hero.options` in `enhancements.mjs`, blank hide in `surfaces/settings.mjs`, guide mutex in `surfaces/intake-actions.mjs`, UX v7 Variant A + `HeroOptionsEntry` in `surfaces/quickstart.mjs`, commercial `Cases` empty state in `surfaces/cases.mjs`, bilingual keys in `dictionaries-{zh,en}*.mjs`, and responsive `--dsw-*` styles in `shell.mjs`
- [ ] 1.3 Rebuild `pnpm build:client` and update `tests/contracts/dsh-whole-client.vitest.ts` + `probes/e2e/dom-replay.mjs` for blank Hero + active session DOM coverage

## 2. Sighting

- [ ] 2.1 Real entry: DSH blank Lead Hero composes `QuickstartDock` + `HeroOptionsEntry` + headless locale sync and `Cases` main panel renders commercial empty state inside `TestClient` + 390px/1280px DOM replay
- [ ] 2.2 Falsifier: restore `sampleBrief` dead button or skip `installHeadlessLocaleSync` / `ImportFolderEntry` mutual exclusion; contract tests turn RED; restore

## Delivery Record

- 外部行为: （开卡提案阶段）空白首屏收敛左下角控件并保留无 UI 语言同步，落地 **UX v7 方案 A（幕僚三路微卡 + `conversation.hero.options` 右对齐入口 + 1 分钟示例一键直跑）**，去黑话化 `default-workspace` 引导与 `Cases` 空态
- 影响面: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client UI slot contract / bilingual parity / CSS responsive overflow / headless state sync drift
- 选层理由: In-process DSH `TestClient` + `SessionInputShell` + real Playwright DOM replay at 390×820/1280×800 catches slot wiring, hook ordering, CSS token/overflow bugs, and locale sync without live LLM calls
- 台阶: 3
- 实际跑了什么: `pnpm openspec:check`（开卡形态校验中；代码落地后补齐实测数据）
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 先红检查: 待写入红灯测试并采集改动前失败结果
- 未执行的检查: `pnpm build:client`, `pnpm test`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify --strict-warnings`（提案刚开立，尚未开始实施）

## Deviation Register

- none: scoped strictly to `cockpit/ui` (`2/2`) under Issue 2 (`2026-12-06-entry-ux-and-zero-workspace-friction`)
