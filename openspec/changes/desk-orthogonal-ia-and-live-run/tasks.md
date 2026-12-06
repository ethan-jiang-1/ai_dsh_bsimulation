# Tasks: desk-orthogonal-ia-and-live-run

## 1. Orthogonal 3-zone IA, live active-run surfaces, and semantic CSS purification

- [ ] 1.1 Add/update RED contract tests in `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, and `tests/contracts/cockpit-intake-concierge.spec.mjs` covering: `CockpitHub` 2-tab (`brief | process`) + zero ghost `decision` section + secondary `settings` back-bar, additive guide `order: 5`, 3-item `SessionHeaderChip` popover, active-run `SettingsEntry` hiding on case-bound sessions, slimmed `CaseProgressDock` (active question summary + readonly `<= 2` actions), `DeliverableTurnCard` `.bsim-turn-card-final` deduplication, live `briefNotReady` progress rail, and all 6 semantic CSS rules in `SURFACE_CSS` (zero hex, zero CJK literals, zero `:nth-child`)
- [ ] 1.2 Implement changes across `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `registration.mjs`, `surfaces/ambient.mjs`, `surfaces/brief.mjs`, `surfaces/settings.mjs`, `shell.mjs`, and bilingual keys in `dictionaries-zh.mjs` + `dictionaries-en.mjs`
- [ ] 1.3 Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client` and add real-DOM assertions in `tests/contracts/dsh-whole-client.vitest.ts`

## 2. Sighting

- [ ] 2.1 Real entry: real 46-plugin `TestClient` (`pnpm test:client:whole`) + `pnpm test:page` (`probes/e2e/dom-replay.mjs` at `390×820` & `1280×800`) confirm orthogonal 2-tab `CockpitHub`, live `briefNotReady`, semantic CSS hiding rules, zero overflow, and Escape focus retention
- [ ] 2.2 Falsifier: restore `decision` section in `CockpitHub`, restore 3rd `settings` tab, or remove `SettingsEntry` bound-case guard / `SURFACE_CSS` rules; contract tests turn RED; restore and verify GREEN

## Delivery Record

- 外部行为: （开卡提案阶段）实现 UX v8 三域正交架构（`CockpitHub` 去幽灵 `decision` 分支收敛为双 Tab `简报 | 过程` + 次级偏好返回条、右栏 Guide 提权至 `order: 5`、顶栏弹层收敛至 3 项）、消除同槽叠罗汉/推演中错位 `SettingsEntry`/双交付卡、升级 `not_ready` 为活推演现场卡，并以稳定语义 CSS 隐藏设置/输入栏工程噪音
- 影响面: `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client UI slot contract / bilingual parity / CSS selector & responsive overflow / active-run state transition drift
- 选层理由: In-process DSH hook/component contract suites, real 46-plugin `TestClient` whole-client mount, and real Chrome `dom-replay` (`390×820` & `1280×800`) directly verify slot composition, DOM selectors, theme tokens, and narrow-viewport layout without live LLM calls
- 台阶: 3
- 实际跑了什么: `pnpm openspec:check`（开卡形态校验；代码落地后补齐实测数据）
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- 先红检查: 待写入红灯契约测试并采集改动前失败结果
- 未执行的检查: `pnpm build:client`, `pnpm test`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify:fast`（提案刚开立，尚未开始实施）

## Deviation Register

- none: scoped strictly to Change 2 (`desk-orthogonal-ia-and-live-run`, `2/3`) under `cockpit/ui`
