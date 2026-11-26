# Tasks: cockpit-ambient-and-live-sync (3/3)

## 1. Ambient Slots, Native Commands, One-Shot Auto-Open & Event Sync

- [x] 1.1 Red tests first: update `tests/contracts/cockpit-client.spec.mjs` and `tests/contracts/cockpit-surface.spec.mjs` for 5 ambient slots + non-BizSim `return null`, optional `ctx.inject` (`/bizsim`, `/pace`, shortcuts) + minimal host resilience, Composer quick-pace menu, strict one-shot `sidebarRight.mounted` auto-open, `workspaceFiles.changes`/`connection/reset` projection invalidation, and `subagentchat` read-only link; confirm RED before editing `src/client/`.
- [x] 1.2 Implement ambient perception module and optional enhancements module in `packages/bizsim-pack/src/client/`, extend `store.mjs`, `surfaces/settings.mjs`, `surfaces/process.mjs`, `registration.mjs`, `shell.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `index.mjs`, and `tools/build/client.mjs`; run `pnpm build:client`.
- [x] 1.3 Update `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, and sync `docs/spec-trace.md` at archive; run full `pnpm typecheck`, `pnpm test:census`, `pnpm openspec:check`, `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm test:mutants`, and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: run `dom-replay.mjs --locale zh`, isolated `dsh-page.mjs` in light mode and dark-mode screenshot check under `DSH_HOME=runtime/harness-home`, verifying red `No-go`, Start icons + descriptions, left `Cases` hub, right `SegmentedTabs`, ambient perception strips, and non-BizSim silence.
- [x] 2.2 Falsifier: temporarily drop the non-BizSim `no-case` silence guard in `SessionHeaderChip` and confirm `tests/contracts/cockpit-client.spec.mjs` fails RED; restore and verify GREEN.

## Delivery Record

- 外部行为: 注册 5 个只读对话氛围感知槽位（会话顶栏芯片+快捷弹层、输入框上方阶段进度条、侧边栏会话行圆点/悬停摘要与最新轮交付卡片），非 BizSim/`no-case` 会话严格 `return null`；接入可选 `commandUi`（`/bizsim`、`\/pace`）、快捷键 `bizsim.cockpit.open`、Composer `SettingsEntry` 快捷节奏菜单、基于 `sidebarRight.mounted` 的每会话单次自动展开、`workspaceFiles.changes` `$stream` + `connection/reset` 实时刷新，以及 `ProcessTab` 只读 `subagentchat` 跳转；修正 `openspec/specs/cockpit/spec.md` 遗留词与突变 `M35` 靶点缩进。
- 影响面: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/`, `docs/design/40-cockpit.md`, `tests/contracts/`, `checks/test/suite-census.json`, `checks/mutants/run.mjs`, `checks/mutants/baseline.json`, `checks/quality/coverage-baseline.json`, `_dist/安装手册.md`, `checks/release/artifact-manifest.json`, `openspec/specs/cockpit/spec.md`, `_backlog/issues/2026-11-26-cockpit-native-ux-elevation.md`
- 验收面: L0, L1, L2
- 证据等级: deterministic test, controlled observation
- 实际跑了什么:
  - `pnpm build:client` (23 modules, 4426 lines)
  - `pnpm typecheck` (`typecheck: PASS`) & `pnpm test:census` (`195 suite(s)`) & `pnpm openspec:check` (`openspec: PASS`)
  - `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test` (195 files / 1751 passed, 0 failed, 0 skipped)
  - `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY node checks/test/run.mjs --all --coverage --client` (195 files / 1751 passed, client line 93.58%, branch 75.15%; `coverage: PASS (client, 23 file(s))`)
  - `pnpm test:mutants --record-baseline` (42/42 KILLED, including repaired `M35` in `CaseCard`)
  - `pnpm export-dist` (`dsh-bizsim-pack-0.5.6.tgz` + `_dist/安装手册.md` + `checks/release/artifact-manifest.json`)
  - `node probes/e2e/dom-replay.mjs --locale zh --out runtime/e2e/dom/change3-zh.png` (`ok: true`, `dictionaryKeys: 291`, `leaked: []`) & headless Chrome `--force-dark-mode` (`runtime/e2e/dom/change3-dark.png`)
  - `node probes/e2e/dsh-page.mjs --dsh-bin "$(whence -p dsh)" --out runtime/e2e/dsh-page/change3-light.png` (`ok: true`, all checks true)
  - `pnpm verify` (final full 21-gate pass after clean commit)
- 证据坐标: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `checks/mutants/baseline.json`, `checks/quality/coverage-baseline.json`, `runtime/e2e/dom/change3-{zh,dark}.png`, `runtime/e2e/dsh-page/change3-light.png`
- 先红检查: `RED_EXIT=1` on new ambient/enhancement assertions before implementation (`tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`), plus falsifier dropping `no-case` in `isBizSimView` (`FALSIFIER_EXIT=1`), restored GREEN (`53/53 PASS`)
- 未执行的检查: none

## Deviation Register

- none: scoped to Change 3/3 additive enhancements without modifying host files or bypasses
