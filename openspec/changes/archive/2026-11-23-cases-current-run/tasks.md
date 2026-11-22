# Tasks

## 1. Host answer, client display

- [x] 1.1 Red: `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `the cases route marks the session's bound run`
- [x] 1.2 Red: `tests/contracts/cockpit-client.spec.mjs` :: `a viewer-opened run is marked current`
- [x] 1.3 `casesRoute` accepts `session` and returns `currentRun` via `resolveRunForSession`;
  `store.useCases` sends it; `cases.mjs` prefers it; rebuild `src/client/client.js`
- [x] 1.4 Add J19 `cases-current-run` to `probes/e2e/journey.mjs` + its README line
- [x] 1.5 Update `checks/test/suite-census.json`; re-cut `_dist/安装手册.md`

## 2. Sighting

- [x] 2.1 Real entry: open a linked case from Cases on the dev GUI, return to Cases,
  and record the J19 report (or record that the GUI could not boot)
- [x] 2.2 Falsifier: drop `currentRun` from the response; the named client regression
  goes red and the tag disappears

## Delivery Record

- 外部行为: Cases 页把会话实际绑定的 run 标为“当前”并排前，包含 viewer 会话；host 解析不到时不标；project 路径不标任何 run；owner 会话照旧。
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/README.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：client 与 host 用例在未修树上失败（viewer 的 run 不被标记、响应无 `currentRun`）；修复后 `cockpit-client.spec` 47/47、`cockpit-cases.e2e` 20/20；真实入口 J19 在 dev GUI（3132，隔离 home，`--workspace runtime/e2e-operator/project`）上两次 PASS（`runtime/e2e/journey5/report.json`、`journey6`，后者在 host 收紧为“只认显式 binding”之后）；`pnpm backlog:prove-red` RED→GREEN；全量测试除 spec-trace 先加行外全绿。
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: `a viewer-opened run is marked current`；`runtime/e2e/journey5/report.json`（gitignored，controlled observation）
- 先红检查: 未修树上 Cases 的 `boundRun` 只来自 owner/header cwd；viewer 会话的 run 不被标记。
- 未执行的检查: none

## Deviation Register

- 评审修正（2026-11-23）：host 只把 `source === 'binding'` 当作 current run；resolver 的 single-run fallback 是投影便利，不是绑定（否则 project-only 会话会标一个 run，违背本 change 的 scene 3）。新增 host 断言。
- 提交顺序：固定的 cases-request 字面量在同一次修复里更新，但落在 applied 提交 `6e50c1aa`，导致 `6b47a140` 单独看 spec lane 红；最终 HEAD 绿，记录不改历史。
- J19 是 controlled observation，不是 gate；永久回归是 `cockpit-client.spec.mjs` 的 client 用例。
