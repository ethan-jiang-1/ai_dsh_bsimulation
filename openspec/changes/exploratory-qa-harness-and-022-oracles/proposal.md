# Proposal: exploratory-qa-harness-and-022-oracles

## Why

During Round 2 RE-03 exploratory UI/UX testing on DSH `0.2.2-rc.5` (which uncovered and resolved `BUG-618`–`BUG-629`), historical audit against commit `5cb56551` showed that although `gui.sh --inspector`, `dom-replay.mjs` `elementFromPoint` occlusion checks, and `dsh-whole-client.vitest.ts` boot smoke were in place, 5 concrete ergonomic and oracle gaps remained: no reusable isolated Chrome CDP exploratory driver, an outdated DSH `0.2.1` page session fixture failing DSH `0.2.2` `assertReleasedV4Relationships`, no programmatic `--inspector` Cordis snapshot CLI, no dock-alignment or popover viewport-bounds oracle in `dom-replay.mjs`, and incomplete DSH `0.2.2` multi-locale/cold-cache/denied-access assertions in `dsh-whole-client.vitest.ts`.

## 可观察断言

- 入口: `pnpm test:page`、`pnpm test:page:dsh`、`pnpm probe:inspector`、`pnpm test:client:whole`、`probes/e2e/` 共享 CDP Driver
- 看到: `dom-replay` 在 390px 与 1280px `--dsh-composer-side-clearance` 容器下校验 `.bsim-intake-strip` / `.bsim-dock` 与 `[data-composer-card]` 同列对齐及所有弹窗不超视口；`tests/fixtures/page/session.v4.jsonl.zstd` 通过 DSH `0.2.2` 校验且重启后冷观察返回完整 projection；`pnpm probe:inspector --json` 导出脱敏 Cordis 快照；共享 `cdp-harness` 封装隔离启动与四合一 Oracle；`dsh-whole-client.vitest.ts` 覆盖全 8 语 `syncLocale`、冷缓存 `/pace` 与 `access: () => false` tab 交互。
- 反例: 若回退 `.bsim-intake-strip` 侧边距或传入错位 rect、`evaluateDockAlignment` 立即报红；若使用 `session-9f840692` 错配 delivery marker 夹具、夹具校验测试立即报 `SessionFormatError`。

## What Changes

- AC1: 在 `probes/e2e/` 新增共享 `cdp-harness` 模块，封装隔离 DSH 启动（`--port 0`）、自动关闭 Preview Notice、Cookie 鉴权、视口切换与四合一 Oracle 快照（DOM 几何 + `bizsim-host.jsonl` + `workspace.json` + `_run-settings.json` + 可选 inspector），并在 `tests/checks/e2e/` 锁定。
- AC2: 使用真实无密钥 DSH `0.2.2-rc.5` 进程重新生成 `tests/fixtures/page/session.v4.jsonl.zstd` 与 `tests/fixtures/page/session-cache.json`，在 `probes/e2e/dsh-page.mjs` 补齐 `projectKey` 分桶一致写入，在 `tests/checks/e2e/` 用 `assertReleasedV4Relationships` 锁定并实测重启后冷观察与 `pnpm test:page:dsh`。
- AC3: 在 `probes/e2e/dom-replay.mjs` 导出 `evaluateDockAlignment` 与 `evaluatePopoverBounds`，升级 `composerNarrow390Replay`（覆盖 390×820 与 1280×800）建模 `--dsh-composer-side-clearance`、`CaseProgressDock` 与 `SessionHeaderChip` 弹窗，并在 `tests/checks/e2e/dom-replay-geometry.test.mjs` 锁定先红后绿。
- AC4: 在 `probes/e2e/` 新增 `inspector-dump`（注册 `pnpm probe:inspector`），消费 DSH `0.2.2` 原生 `/api/experimental-inspector/bootstrap` + `/inspector/devtools/cdp` + `/json/list` 与 `DSHInspector.getSources` / `DSHInspector.getCordisTree` 输出脱敏结构化 JSON，并由 `tests/checks/e2e/` 与真机 `--inspector` 实测锁定。
- AC5: 在 `tests/contracts/dsh-whole-client.vitest.ts` 补齐 DSH `0.2.2` 全 8 语 `syncLocale` 与零 key 泄漏矩阵、冷缓存 `/pace` 与 `SettingsEntry` 单字段写入/500 拒绝矩阵，以及 `access: () => false` 下 Cases/BizSim tab 打开回归。
- 明确不做：不修改 `packages/bizsim-pack/**` 任何发包代码；不修改只读子模块 `vendor/dsh/**`（`R-001`）；不引入 Playwright 或新 npm 依赖；不把实时 Chrome 塞进 `pnpm test`（`R-046`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/e2e/cdp-harness.mjs`, `probes/e2e/inspector-dump.mjs`, `probes/e2e/dom-replay.mjs`, `probes/e2e/dsh-page.mjs`, `tests/fixtures/page/session.v4.jsonl.zstd`, `tests/fixtures/page/session-cache.json`, `tests/fixtures/page/README.md`, `tests/checks/e2e/cdp-harness.test.mjs`, `tests/checks/e2e/inspector-dump.test.mjs`, `tests/checks/e2e/page-fixture.test.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `package.json`, `checks/test/suite-census.json`, `probes/README.md`, `probes/e2e/README.md`, `tests/checks/README.md`, `docs/engineering/dev-environment.md`, `docs/engineering/testing.md`
- Compatibility: Zero runtime/tarball surface change (`packages/bizsim-pack/**` untouched).
- Acceptance: `pnpm test:checks`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:page:dsh`, `pnpm test`, `pnpm openspec:check`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-07-exploratory-qa-harness-and-dsh-022-probe-ergonomics`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 5 项同属仓级探索测试工具、探针、页面夹具与整客户端测试矩阵强化（零 `packages/bizsim-pack/**` 发包改动，单一 `skip_specs: true` OpenSpec 变更统一交付）。
- not_split_because: 遵循 `R-049` 与单变更承载原则，不按文件或子模块拆分多个变更。
- landing_order: 1) exploratory-qa-harness-and-022-oracles

## Change Focus

- primary owner: `probes/e2e/`, `probes/e2e/dom-replay.mjs`, `tests/fixtures/page/`, `tests/contracts/dsh-whole-client.vitest.ts`
- seam: ui
- bounded question: How to close DSH `0.2.2` exploratory QA ergonomics, page fixture freshness, inspector snapshot export, dock/popover geometric alignment oracles, and whole-client coverage gaps in one tooling/probe/test change?
- adjacent contracts: `CHARTER.md` §1/§11/§13/§14, `docs/engineering/surfaces.md`, `docs/engineering/testing.md`, `openspec/rejected/repo.md`, `openspec/rejected/cockpit.md`
- evidence seam: `pnpm test:checks`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:page:dsh`, `pnpm test`, `pnpm verify --strict-warnings`
- not in scope: `packages/bizsim-pack/**`, `vendor/dsh/**`, Playwright installation
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/engineering/testing.md`
- discovery entry: `probes/e2e/README.md`
- earliest capture layer: `tests/checks/e2e/` / `tests/contracts/dsh-whole-client.vitest.ts` / `probes/e2e/dom-replay.mjs`
