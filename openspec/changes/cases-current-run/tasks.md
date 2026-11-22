# Tasks

## 1. Host answer, client display

- [ ] 1.1 Red: `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `the cases route marks the session's bound run`
- [ ] 1.2 Red: `tests/contracts/cockpit-client.spec.mjs` :: `a viewer-opened run is marked current`
- [ ] 1.3 `casesRoute` accepts `session` and returns `currentRun` via `resolveRunForSession`;
  `store.useCases` sends it; `cases.mjs` prefers it; rebuild `src/client/client.js`
- [ ] 1.4 Add J19 `cases-current-run` to `probes/e2e/journey.mjs` + its README line
- [ ] 1.5 Update `checks/test/suite-census.json`; re-cut `_dist/安装手册.md`

## 2. Sighting

- [ ] 2.1 Real entry: open a linked case from Cases on the dev GUI, return to Cases,
  and record the J19 report (or record that the GUI could not boot)
- [ ] 2.2 Falsifier: drop `currentRun` from the response; the named client regression
  goes red and the tag disappears

## Delivery Record

- 外部行为: Cases 页把会话实际绑定的 run 标为“当前”并排前，包含 viewer 会话；host 解析不到时不标；project 路径不标任何 run；owner 会话照旧。
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/README.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 已复现（`runtime/e2e/journey3/report.json` 的 J19：card 文本无 `当前`/`Current`）。新回归与 sighting 在 apply 后补齐。
- 证据坐标: `_backlog/bugs/BUG-222-cases-current-run-missing.md` 的复现段与 `runtime/e2e/journey3/report.json`（gitignored）
- 先红检查: 未修树上 Cases 的 `boundRun` 只来自 owner/header cwd；viewer 会话的 run 不被标记。
- 未执行的检查: 新回归、`prove-red`、J19 sighting、全量测试待 apply。

## Deviation Register

- none: no deviation
