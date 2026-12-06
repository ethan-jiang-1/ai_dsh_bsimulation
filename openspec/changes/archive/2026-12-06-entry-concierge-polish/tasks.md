# Tasks: entry-concierge-polish

## 1. Headless locale sync, blank toolbar convergence, UX v7 Variant A & Cases empty state

- [x] 1.1 Add/update RED tests in `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, and `tests/contracts/cockpit-cases-client.spec.mjs` covering headless locale sync, blank `SettingsEntry` hiding, `ImportFolderEntry` mutual exclusion, UX v7 3 micro-cards + 1-click demo `setDraft + submit()` (`composerBlock` safe fallback), `HeroOptionsEntry`, calm `default-workspace` copy, 390px/token styles, and `Cases` empty state
- [x] 1.2 Implement headless locale sync + `conversation.hero.options` in `enhancements.mjs`, blank hide in `surfaces/settings.mjs`, guide mutex in `surfaces/intake-actions.mjs`, UX v7 Variant A + `HeroOptionsEntry` in `surfaces/quickstart.mjs`, commercial `Cases` empty state in `surfaces/cases.mjs`, bilingual keys in `dictionaries-{zh,en}*.mjs`, and responsive `--dsw-*` styles in `shell.mjs`
- [x] 1.3 Rebuild `pnpm build:client` and update `tests/contracts/dsh-whole-client.vitest.ts` + `probes/e2e/dom-replay.mjs` for blank Hero + active session DOM coverage

## 2. Sighting

- [x] 2.1 Real entry: DSH blank Lead Hero composes `QuickstartDock` + `HeroOptionsEntry` + headless locale sync and `Cases` main panel renders commercial empty state inside `TestClient` + 390px/1280px DOM replay
- [x] 2.2 Falsifier: restore `sampleBrief` dead button or skip `installHeadlessLocaleSync` / `ImportFolderEntry` mutual exclusion; contract tests turn RED; restore

## Delivery Record

- 外部行为: 空白首屏收敛左下角控件并保留无 UI 语言同步（`installHeadlessLocaleSync`），落地 **UX v7 方案 A（幕僚三路微卡 + `conversation.hero.options` 右对齐入口 + 1 分钟示例一键直跑与 `composerBlock` 退让）**，去黑话化 `default-workspace` 引导与 `Cases` 空态（「还没有商业推演案件」/「开启第一次商业推演」与折叠式本地目录选择器）
- 影响面: `_backlog/issues/2026-12-06-entry-ux-and-zero-workspace-friction.md`, `checks/test/suite-census.json`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `probes/e2e/dom-replay.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client UI slot contract / bilingual parity / CSS responsive overflow / headless state sync drift
- 选层理由: In-process DSH `TestClient` + `SessionInputShell` + real Playwright Chromium DOM replay at `390×820` / `1280×800` verifies slot wiring, hook ordering, headless locale sync, responsive `--dsw-*` tokens, and zero button overlap without live LLM calls
- 台阶: 3
- 实际跑了什么: `pnpm build:client` (9558 lines); `node --test tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-settings-client.spec.mjs tests/contracts/cockpit-intake-concierge.spec.mjs tests/contracts/cockpit-expert-onboarding.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs` (183/183 PASS); `node checks/verify/coverage.mjs && node checks/verify/coverage.mjs --client --lcov runtime/reports/test/lcov.info` (host 101 PASS, client 39 PASS); `pnpm test:client:whole` (6/6 PASS); `pnpm test:page` (PASS); `pnpm openspec:check && pnpm verify:fast` (PASS)
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
- 先红检查: `node --test tests/contracts/cockpit-settings-client.spec.mjs tests/contracts/cockpit-intake-concierge.spec.mjs tests/contracts/cockpit-expert-onboarding.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs` 改动前实测红灯（4 fail / 73 pass），实施并修复后全绿通过
- 未执行的检查: none（归档与最终 settle 后运行全量 `pnpm verify --strict-warnings`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm test:page`、`pnpm test:mutants`）

## Deviation Register

- none: scoped strictly to `cockpit/ui` (`2/2`) under Issue 2 (`2026-12-06-entry-ux-and-zero-workspace-friction`)
