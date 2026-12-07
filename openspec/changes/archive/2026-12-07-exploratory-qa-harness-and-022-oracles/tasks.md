# Tasks

## 1. Exploratory QA Harness & DSH 0.2.2 Oracles (`AC1`–`AC5`)

- [x] 1.1 AC3 red-first: add failing tests for `evaluateDockAlignment` and `evaluatePopoverBounds` in `tests/checks/e2e/dom-replay-geometry.test.mjs`, then implement them + 390px/1280px `--dsh-composer-side-clearance` + `CaseProgressDock` + `SessionHeaderChip` measurement in `probes/e2e/dom-replay.mjs`.
- [x] 1.2 AC4 red-first: add failing tests for `inspector-dump` in `tests/checks/e2e/inspector-dump.test.mjs`, then implement `probes/e2e/inspector-dump.mjs` + register `probe:inspector` in `package.json`.
- [x] 1.3 AC1 red-first: add failing tests for `cdp-harness` in `tests/checks/e2e/cdp-harness.test.mjs`, then implement `probes/e2e/cdp-harness.mjs` encapsulating isolated DSH startup, Preview Notice dismissal, Cookie auth, viewport switching, and 4-in-1 oracle snapshots.
- [x] 1.4 AC2 red-first: add failing DSH 0.2.2 fixture validator test in `tests/checks/e2e/page-fixture.test.mjs`, regenerate `tests/fixtures/page/session.v4.jsonl.zstd` + `tests/fixtures/page/session-cache.json` from keyless DSH `0.2.2-rc.5` replay, align `probes/e2e/dsh-page.mjs` bucket encoding, and verify cold `GET /bizsim/projection?session=session-p3a` + `pnpm test:page:dsh`.
- [x] 1.5 AC5: expand `tests/contracts/dsh-whole-client.vitest.ts` with 8-locale `SHIPPED_LOCALE_IDS` `syncLocale` + zero-key-leak checks, cold-cache `/pace` + `SettingsEntry` single-field & HTTP 500 refusal checks, and `access: () => false` Cases/BizSim tab interaction checks.
- [x] 1.6 Sync `probes/README.md`, `probes/e2e/README.md`, `tests/checks/README.md`, `tests/fixtures/page/README.md`, `docs/engineering/dev-environment.md`, `docs/engineering/testing.md`, refresh `checks/test/suite-census.json`, run live `--inspector` + `cdp-harness` smoke, and pass all repo gates.

## Delivery Record

- 外部行为: 新增可复用探索 CDP Driver、DSH 0.2.2 Inspector 程序化快照探针、DSH 0.2.2 页面冷观察黄金夹具、composer dock 对齐/弹窗视口不变量及整客户端 8 语/冷缓存/拒绝访问回归矩阵
- 影响面: `checks/test/suite-census.json`, `docs/engineering/dev-environment.md`, `docs/engineering/testing.md`, `package.json`, `probes/README.md`, `probes/e2e/README.md`, `probes/e2e/cdp-harness.mjs`, `probes/e2e/dom-replay.mjs`, `probes/e2e/dsh-page.mjs`, `probes/e2e/inspector-dump.mjs`, `tests/checks/README.md`, `tests/checks/e2e/cdp-harness.test.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `tests/checks/e2e/inspector-dump.test.mjs`, `tests/checks/e2e/page-fixture.test.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/fixtures/page/README.md`, `tests/fixtures/page/session-cache.json`, `tests/fixtures/page/session.v4.jsonl.zstd`
- 验收面: L0, L1, L2
- 证据等级: deterministic test
- 失败类: browser layout alignment / headless CDP harness / DSH 0.2.2 session format & cold projection / inspector CDP snapshot / client assembly locale-cache-access matrix
- 选层理由: pure evaluators and protocol decoders fail in `tests/checks/e2e/`; browser layout & compositor alignment fail in Chrome `dom-replay.mjs`; real host cold-observation/inspector/page paths are proven via `dsh-page` and live `--inspector` smoke without putting Chrome into `pnpm test` (`R-046`).
- 台阶: n/a
- 实际跑了什么: `pnpm test` (`255 file(s), 2464 executed case(s)`, 2464 pass, 0 fail); `pnpm test:checks` (pass); `pnpm test:client:whole` (1 file, 29/29 pass); `pnpm test:page` (`ok: true`, `en` `composerNarrow390` `ok: true`); `pnpm test:page:dsh` (`ok: true`, 12/12 checks); live `openExploratorySession({ inspector: true })` + `pnpm probe:inspector --strict` (`ok: true`, `inspectorHostFibers: 381`, `coldProjectionRunId: "case-run"`); `pnpm openspec:check` (PASS); `pnpm verify --strict-warnings`
- 证据坐标: `tests/checks/e2e/dom-replay-geometry.test.mjs`, `tests/checks/e2e/inspector-dump.test.mjs`, `tests/checks/e2e/cdp-harness.test.mjs`, `tests/checks/e2e/page-fixture.test.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `probes/e2e/dsh-page.mjs`
- 先红检查: AC1 (`tests/checks/e2e/cdp-harness.test.mjs`: `ERR_MODULE_NOT_FOUND` -> 5/5 pass); AC2 (`tests/checks/e2e/page-fixture.test.mjs`: `SessionFormatError` + `'standard' !== 'lead'` -> 2/2 pass); AC3 (`tests/checks/e2e/dom-replay-geometry.test.mjs`: `SyntaxError` missing export -> 8/8 pass + removing `--dsh-composer-side-clearance` in `shell.mjs` caused live `dom-replay` exit 1 before restore); AC4 (`tests/checks/e2e/inspector-dump.test.mjs`: `ERR_MODULE_NOT_FOUND` -> 4/4 pass); AC5 (`pnpm test:client:whole`: verified 2/2 failing assertion paths corrected & passing 29/29)
- 未执行的检查: none

## Deviation Register

- none: scoped to repo tooling, probes, fixtures, docs, and tests; zero shipped pack edits
