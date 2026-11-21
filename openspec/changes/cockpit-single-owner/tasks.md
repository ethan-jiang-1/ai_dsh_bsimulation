# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/cockpit/cockpit.e2e.mjs` :: `pendingHitl` phase expectations moved to `basis`/`reviewed`; parent-directory symlink FINAL escape; ledger parity test (red: `DECISION_OPTIONS`/`DECISION_PHASES` unexported; `pendingHitl` named `framed`/`candidates`)
- [x] 1.2 `tests/contracts/cockpit-async-interleaving.spec.mjs` :: controlled-Promise interleaving over `useProjection`, `useProcess`, `useCases`, `settings` (red: `async-guard.mjs` missing; `useProcess` seq guard/keep-last-good missing; `resetSettings` generation missing)
- [x] 1.3 `tests/lib/cockpit/cockpit-process.spec.mjs` :: `validation_verdict: human_review_required` is not truncated (red: `process.mjs` truncated to `human`)

## 2. Implementation

- [x] 2.1 `checks/gates/document-only.mjs`: scan `packages/bizsim-pack/src/cockpit/` too
- [x] 2.2 `packages/bizsim-pack/src/cockpit/new-case.mjs`: `flag: 'wx'` on the reclaim/staging writes
- [x] 2.3 `packages/bizsim-pack/src/lib/md.mjs`: shared `validationVerdict`; `packages/bizsim-pack/src/lib/ledger.mjs`: export `DECISION_PHASES`/`DECISION_OPTIONS`
- [x] 2.4 `packages/bizsim-pack/src/cockpit/projection.mjs`: read tables/verdict via `document.mjs`/`md.mjs`, drop private `tableRows`/verdict regex, derive `pendingHitl` from the ledger
- [x] 2.5 `packages/bizsim-pack/src/cockpit/process.mjs`: read `checks.md`/`DECISIONS.md`/`VALIDATE.md` via the grammar, drop private `PHASES`/`PHASE_GATES`, import from `state.mjs`/`check.mjs`
- [x] 2.6 `packages/bizsim-pack/src/cockpit/routes.mjs` (`finalRoute`): `assertContainedPath(..., { rejectSymlinks: true })`
- [x] 2.7 `packages/bizsim-pack/src/client/async-guard.mjs` + `store.mjs`/`settings.mjs`: one latest-wins/generation controller; fix `useProcess` seq guard + keep-last-good; `resetSettings` generation counter; rebuild `client.js`
- [x] 2.8 `checks/mutants/run.mjs`: `M18` (finalRoute containment), `M19` (cockpit VALIDATE verdict/table reading), `M20` (client sequence guard)
- [x] 2.9 `node checks/test/census.mjs --write`, re-cut `_dist/`, `docs/spec-trace.md` rows in the archive closeout

## 3. Sighting

- [x] 3.1 Real entry: `pnpm verify` (document-only scans cockpit), real `buildProjection`/`buildProcessDetail`/`finalRoute`, and the rebuilt `client.js`
- [x] 3.2 Falsifier: `node checks/mutants/run.mjs --only M18`, `--only M19`, `--only M20` kill their wiring mutants and restore cleanly

## Delivery Record

- 外部行为: `document-only` 门禁现在同时扫描 `src/lib/` 与 `src/cockpit/`（11 处手写 `.split('|')`/正则/直接写入全部退场，`ALLOW` 保持 `{}`）；`projection.mjs`/`process.mjs` 通过 `document.mjs`/`md.mjs`/`decisions.mjs` 与共享 `validationVerdict` 读取 `checks.md`/`DECISIONS.md`/`VALIDATE.md`，`human_review_required` 不再被截断，非法表格降级为 `errors[]`（门禁保持 fail-closed）；`pendingHitl` 从 `ledger.mjs` 的 `DECISION_PHASES`/`DECISION_OPTIONS` 派生（`basis_authorize` 在 `basis`，`candidate_selection` 在 `reviewed`）；`finalRoute` 走 `assertContainedPath(..., { rejectSymlinks: true })`，父目录 `deliverables` symlink 也返回 `code: symlink-final`；客户端四个异步消费面共用 `async-guard.mjs` 最新胜出/代际控制器，`useProcess` 补上序号守卫并保留上次有效值，`resetSettings` 递增代际。
- 影响面: `checks/gates/document-only.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/cockpit/new-case.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/md.mjs`, `packages/bizsim-pack/src/lib/check.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/client/async-guard.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/client.js` (rebuild), `packages/bizsim-pack/src/client/README.md`, `tools/build/client.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/contracts/cockpit-async-interleaving.spec.mjs`, `tests/contracts/README.md`, `tests/contracts/module-surface.spec.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `checks/quality/coverage-baseline.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut)
- 验收面: L0, L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/cockpit.e2e.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/contracts/cockpit-async-interleaving.spec.mjs`; `DSH_BIN="$(command -v dsh)" env -u OPENROUTER_API_KEY pnpm test`; `DSH_BIN="$(command -v dsh)" pnpm verify`; `DSH_BIN="$(command -v dsh)" env -u OPENROUTER_API_KEY pnpm test:coverage`; `node checks/mutants/run.mjs`
- 证据坐标: `tests/lib/cockpit/cockpit.e2e.mjs :: final refuses a symlinked deliverables parent directory`; `tests/lib/cockpit/cockpit.e2e.mjs :: the pending HITL derives from the ledger decision phases and options`; `tests/lib/cockpit/cockpit-process.spec.mjs :: a human_review_required validation verdict is never truncated to human`; `tests/contracts/cockpit-async-interleaving.spec.mjs :: useProcess keeps the newest response and the last good data on a late failure`; `checks/mutants/run.mjs` (`M18`, `M19`, `M20`); independent review `subagent:f18bac7a-bd11-4ad3-9bf3-edd97a660389` (no blocking findings)
- 先红检查: 实现前运行三组新用例观察真红（`async-guard.mjs` 模块缺失；`DECISION_OPTIONS`/`DECISION_PHASES` 未导出；`pendingHitl` 在 `framed`/`candidates` 报错；`useProcess` 无序号守卫且刷新失败清空数据；`resetSettings` 无代际）。
- 未执行的检查: none: 不涉及真实浏览器会话面（浏览器入口探针保持 dispatch-only），客户端经 `pnpm build:client` 重建并经契约套件验证。

## Deviation Register

- none: 无偏离。
