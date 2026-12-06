# Tasks: desk-orthogonal-ia-and-live-run

## 1. Orthogonal 3-zone IA, live active-run surfaces, and semantic CSS purification

- [x] 1.1 Add/update RED contract tests in `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, and `tests/contracts/cockpit-intake-concierge.spec.mjs` covering: `CockpitHub` 2-tab (`brief | process`) + active-run `decision` normalization + secondary `settings`/`decision` back-bar, additive guide `order: 5`, 3-item `SessionHeaderChip` popover, active-run `SettingsEntry` hiding on case-bound sessions, slimmed `CaseProgressDock` (active question summary + readonly `<= 2` actions preserving BUG-549), `DeliverableTurnCard` `.bsim-turn-card-final` deduplication, live `briefNotReady` progress rail, and all 6 semantic CSS rules in `SURFACE_CSS` (zero hex, zero CJK literals, zero `:nth-child`)
- [x] 1.2 Implement changes across `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `registration.mjs`, `surfaces/ambient.mjs`, `surfaces/brief.mjs`, `surfaces/settings.mjs`, `shell.mjs`, `store.mjs`, and bilingual keys in `dictionaries-zh.mjs` + `dictionaries-en.mjs`
- [x] 1.3 Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client` and verify real 46-plugin `TestClient` (`pnpm test:client:whole`) + real Chrome DOM replay (`pnpm test:page`)

## 2. Sighting

- [x] 2.1 Real entry: real 46-plugin `TestClient` (`pnpm test:client:whole`, 6/6 PASS) + real Chrome DOM replay (`pnpm test:page`, `390×820` & `1280×800`, `zeroDocOverflow: true`, `pairwiseZeroOverlap: true`, `askOptionsEnterExpandsAndKeepsFocus: true`, `askOptionsEscapeCollapsesAndRestoresFocus: true`) confirmed orthogonal 2-tab `CockpitHub`, secondary `← 返回简报` settings view, live `正在推进商业推演` card, and zero layout regressions
- [x] 2.2 Falsifier: before editing client sources, `cockpit-client`, `cockpit-settings-client`, `cockpit-surface`, and `cockpit-intake-concierge` failed 6/6 targeted assertions (`CockpitHub` 3-tab list, 5-item `SessionHeaderChip` popover, 3-button readonly `CaseProgressDock`, `briefNotReady` cold title, `SettingsEntry` visible on bound run, missing semantic CSS rules); after implementation all 222/222 cockpit contract tests passed

## Delivery Record

- 外部行为: 实现 UX v8 三域正交架构（`CockpitHub` 主分段收敛为双 Tab `简报 | 过程`，活跃非空会话移除侧栏 `decision` 幽灵分支并将 `settings`/空态只读复盘 `decision` 统一为带 `← 返回简报` 的次级视图；右栏 Guide 提权至 `order: 5`；顶栏 `SessionHeaderChip` 弹层精简为 3 项）、消除同槽 `TodoPanel` 叠罗汉与推演中错位 `SettingsEntry`、收敛只读横幅至 ≤ 2 按钮、消除 `DeliverableTurnCard` 与原生 `ui-deliverables` 双交付卡重复、升级活跃 `briefNotReady` 为带实时阶段轨道的活现场卡，并以 6 条无 `:nth-child`/无 hex/无 CJK 字面量的稳定语义 CSS 隐藏设置页及输入栏残余工程噪音
- 影响面: `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client UI slot contract / bilingual parity / CSS selector & responsive overflow / active-run state transition drift
- 选层理由: In-process DSH hook/component contract suites (222 tests), real 46-plugin `TestClient` whole-client mount (6 tests), and real Chrome `dom-replay` (`390×820` & `1280×800`) directly verify slot composition, DOM selectors, theme tokens, keyboard focus retention, and narrow-viewport layout without live LLM calls
- 台阶: 3
- 实际跑了什么: `pnpm build:client` (9605 lines); `node --test tests/contracts/cockpit-{surface,intake-concierge,settings-client,client,documents,surface-parity,expert-onboarding,cases-client,studio}.spec.mjs` (222/222 PASS); `pnpm test:client:whole` (6/6 PASS); `pnpm test:page` (`ok: true`, `390×820` + `1280×800` PASS); `pnpm verify:fast` (21/21 PASS); `pnpm openspec:check` (PASS)
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `runtime/e2e/dom/report.json`
- 先红检查: 改动前实测 6 处红灯（`CockpitHub` 3 Tab、`SessionHeaderChip` 5 按钮、只读 `CaseProgressDock` 3 按钮、`briefNotReady` 无活态轨道与 Guide `order: 40`、`SettingsEntry` 绑案未隐藏、`SURFACE_CSS` 缺 6 条语义净化规则），改动并重建 `client.js` 后 222/222 + 6/6 + Chrome DOM 回放全绿
- 未执行的检查: none（全量 `pnpm test`、`pnpm test:coverage`、`pnpm verify --strict-warnings` 与 `export-dist` / `test:mutants` 结算随切片 3 终结时统一全量跑通）

## Deviation Register

- Blank readonly viewer secondary `decision` view retained under `.bsim-hub-subbar` (`← 返回简报`): because DSH hides main-canvas `conversation.view` tabs on blank sessions (`hideChrome === true`), keeping explicit `section: 'decision'` strictly for `isReadonlyViewer` preserves BUG-549 studio access on historical viewers while completely removing the ghost `decision` branch on active runs.
