# Proposal: green-baseline-and-anti-drift

## Why

- A 12-dimension read-only repository diagnostic revealed that a formerly green baseline (`1eb3be34` coverage, `da6c411e` artifact manifest, `6445eaf9` mutant baseline) drifted into red and yellow across subsequent feature/bug iterations (`187` commits ahead of `origin` on `feat/profile-default-workspace-config`):
  - `checks/release/artifact-manifest.json` lagged `HEAD` by 77 pack files (`release` gate red).
  - 12 host source files exceeded `maxUncovered` in `checks/quality/coverage-baseline.json` due to accumulated defensive `catch` branches and dead code (`cases.mjs::emptyCase`).
  - `checks/mutants/baseline.json` `packDigest` lagged the current pack.
  - `tests/cli/concurrency.e2e.mjs` flaked under parallel `--coverage` load due to tight `800ms`/`1000ms` lock hold windows.
  - Non-blocking warnings accumulated (`decisions.md` > 15,360B, UUID literal in `eval-self-check.test.mjs`, 8 unregistered `runtime/` orphans, and stale docs in `AGENTS.md`, `dev-environment.md`, `tools/dev/README.md`, `pack-conformance.md`, `dev-loop.md`).
- Root-cause analysis in `_backlog/issues/2026-12-03-green-baseline-and-anti-drift-discipline.md` identified why green repos drift to yellow/red: `pre-push` ran `pnpm test` instead of `pnpm test:coverage`, `verify` hid warning counts and had no `--strict-warnings` mode, `openspec:archive` checked only OpenSpec + `doc-maps` without cheap structure gates (`hygiene`/`terms`/`ledger-routing`) or pack-settlement reminders, and `export-dist`/`test:mutants` clean-tree requirements encouraged deferring settlement.

## 可观察断言

- 入口: `pnpm verify --strict-warnings`、`pnpm test:coverage && pnpm posttest:coverage`、`pnpm test:mutants`、`tools/dev/hooks/pre-push` 与 `pnpm openspec:archive`
- 看到: 全量门禁 `PASS` 且 `0 errors / 0 warnings`（`--strict-warnings` 下无黄灯放行），host (96) + client (31) 覆盖率与变异基线全绿（不放宽基线），`pre-push` 与 CI 同口径执行 `verify --strict-warnings` + `test:coverage` + `test:mutants`，且 `openspec:archive` 拦截 `hygiene`/`terms`/`ledger-routing` 退化并在触及 `packages/bizsim-pack/**` 时提示完整两步收口命令。
- 反例: 若任意门禁产生 warning，`verify --strict-warnings` 以非 0 退出；若去掉任意新增防覆盖率/稳健性回归测试或还原 `cases.mjs` 死代码，`coverage.mjs` 或 `test:mutants` 变红；若仅在未同步 `hygiene`/`terms` 的状态下归档，`openspec:archive` 拒绝关单。

## What Changes

- **全绿基线偿债**：
  - 校准 5 份过期工程/分发文档（`AGENTS.md`、`docs/engineering/dev-environment.md`、`tools/dev/README.md`、`docs/distribution/pack-conformance.md`、`docs/engineering/dev-loop.md`），消除 `decisions.md` 软上限超标警告与 `tests/checks/eval/eval-self-check.test.mjs` 字面量警告，清理 `runtime/` 未登记孤儿。
  - 修复 `tests/cli/concurrency.e2e.mjs` 在高并发下的锁超时窗，补齐全部 12 个超标 host 模块中未覆盖分支对应的单测，并清理 `packages/bizsim-pack/src/cockpit/cases.mjs` 中已不可达的死代码 `emptyCase`（符合 `cockpit/projection::Single host projection store stays read-only and race-safe`）。
  - 同步 `checks/test/suite-census.json`、重打 `_dist/` 与 `checks/release/artifact-manifest.json`，并在干净树上重录 `checks/mutants/baseline.json`。
- **防“绿→黄/红”三步护栏（第一步 + 第二步 + 第三步规范）**：
  - `checks/verify/verify.mjs` 总览行显式输出 `warnings` 数量，新增 `--strict-warnings`（与 `VERIFY_STRICT_WARNINGS=1`）模式。
  - `tools/dev/hooks/pre-push` 升级为 `pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants`；`.github/workflows/release-canary.yml` 同步使用 `pnpm verify --strict-warnings`。
  - `tools/openspec/archive-change.mjs` 增加 `structureFn` 归档守卫（检查 `checkHygiene`、`checkTerms`、`checkLedgerRouting`）及触及 `packages/bizsim-pack/**` 时的显式收口提示（`export-dist` / `test:mutants` / `coverage`）。
  - 在 `AGENTS.md` 与 `docs/engineering/dev-loop.md` 固化两步干净基线收口节奏与“加 `catch`/卫语句必须同步补测试或清死代码”的增量铁律。
- 明确不做：不放宽 `checks/quality/coverage-baseline.json` 阈值，不修改 `vendor/dsh/`，不替人代办 `T-023` / `T-024` / `T-027` 人工门禁。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/verify/verify.mjs`, `tools/dev/hooks/pre-push`, `tools/openspec/archive-change.mjs`, `.github/workflows/release-canary.yml`, `AGENTS.md`, `docs/engineering/dev-loop.md`, `docs/engineering/dev-environment.md`, `docs/distribution/pack-conformance.md`, `docs/reference/decisions.md`, `tools/dev/README.md`, `packages/bizsim-pack/src/cockpit/cases.mjs`, tests under `tests/`, and baseline files (`checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `checks/mutants/baseline.json`)
- Compatibility: backward-compatible; default `pnpm verify` without `--strict-warnings` preserves warning exit-0 behavior for `--skip-pack` commit hooks while surfacing warning counts clearly.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm posttest:coverage`, `pnpm test:mutants`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm probe:eval -- --self-check`, `pnpm handoff --json` all pass.

## Decomposition

- source_issue: `2026-12-03-green-baseline-and-anti-drift-discipline`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one coherent baseline recovery + anti-drift safeguard change (tooling/hooks/docs/tests + dead-code removal in cases.mjs conforming to cockpit/projection)
- not_split_because: baseline fixes and preventive guards share one verification closeout and delivery record
- landing_order: 1/1 (`green-baseline-and-anti-drift`)

## Change Focus

- primary owner: `checks/verify/verify.mjs`, `tools/openspec/archive-change.mjs`, `tools/dev/hooks/pre-push`, `packages/bizsim-pack/src/cockpit/cases.mjs`
- seam: gate
- bounded question: How do we restore 0-error/0-warning baseline greenness without loosening any gate, and prevent subsequent commits/archives from accumulating silent coverage, artifact, mutant, or warning drift?
- adjacent contracts: `docs/engineering/dev-loop.md`, `openspec/AGENTS.md`, `tests/checks/gates/dependency-direction.test.mjs`, `checks/release/artifact-manifest.mjs`, `cockpit/projection`
- evidence seam: `tests/checks/verify/verify-entry.test.mjs`, `tests/checks/openspec/archive-change.test.mjs`, `tests/lib/**`, `tests/cli/**`, `pnpm test:coverage`, `pnpm verify --strict-warnings`
- not in scope: `vendor/dsh/`, loosening `coverage-baseline.json`, human triggers `T-023`/`T-024`/`T-027`
- triggered policies: none

## Approval

- none: not a protected surface (`x-conforms-to` dead-code cleanup in `cases.mjs` + tooling/hooks/docs/tests; reviewed independently by subagent)

## Routing

- class: contract
- single home: `_backlog/issues/2026-12-03-green-baseline-and-anti-drift-discipline.md`
- discovery entry: `pnpm verify --strict-warnings` + `pnpm test:coverage` + `pnpm openspec:archive`
- earliest capture layer: `tests/checks/verify/verify-entry.test.mjs` + `tests/checks/openspec/archive-change.test.mjs` + unit specs under `tests/lib/`
