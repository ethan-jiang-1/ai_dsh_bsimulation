# Tasks

## 1. E2E probe alignment (BUG-600 & BUG-601)

- [x] 1.1 Add failing regression tests in `tests/checks/e2e/probe-report.test.mjs` for `session.mjs` (hidden `ui-agent-preset` + mandatory `session.agentPreset` log check + zh/compact support) and `journey.mjs` (UX v8 guide/tabs/settings-popover/title-anchored cards/commercial labels) and verify RED (`6 pass, 2 fail`) before editing probes
- [x] 1.2 Update `probes/e2e/session.mjs` and `probes/e2e/journey.mjs` to align with UX v7/v8 anchors and copy while preserving all provenance and `R-037`/`G18`/symlink/settings-write assertions
- [x] 1.3 Update `checks/test/suite-census.json` via `pnpm test:census` and verify `node --test tests/checks/e2e/probe-report.test.mjs` GREEN (`8 pass, 0 fail`)

## 2. Sighting

- [x] 2.1 Real entry: `node probes/e2e/session.mjs` and `node probes/e2e/journey.mjs` syntax-verified (`node --check`) and contract-verified by `node --test tests/checks/e2e/probe-report.test.mjs`
- [x] 2.2 Falsifier: reverse patch for `probes/e2e/session.mjs` (`BUG-600`) and reverse patch for `probes/e2e/journey.mjs` (`BUG-601`) independently flip `tests/checks/e2e/probe-report.test.mjs` RED under `pnpm backlog:prove-red`

## Delivery Record

- 外部行为: `probes/e2e/session.mjs` 在 `ui-agent-preset` 隐藏时不再误报失败并兼容中文工作区与 compact 回合完成检测；`probes/e2e/journey.mjs` 对齐 UX v8 右栏、分段 Tab、二级 `推演设置`、`[title]` 案件卡片与商业化文案，同时保留全部安全断言。
- 影响面: `probes/e2e/session.mjs`, `probes/e2e/journey.mjs`, `tests/checks/e2e/probe-report.test.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-600-session-probe-requires-hidden-preset-chip.md`, `_backlog/bugs/BUG-601-journey-probe-broken-by-ux-v8.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser probe selector & copy drift
- 选层理由: `tests/checks/e2e/probe-report.test.mjs` is the lowest deterministic lane (`tests/checks/**/*.test.mjs`) that locks probe selector/provenance invariants without violating `R-046` by launching live Chrome or LLM turns inside `pnpm test`
- 台阶: n/a
- 实际跑了什么: `node --check probes/e2e/session.mjs`, `node --check probes/e2e/journey.mjs`, `node --test tests/checks/e2e/probe-report.test.mjs`, `pnpm test:census`, `pnpm backlog:prove-red BUG-600-session-probe-requires-hidden-preset-chip`, `pnpm backlog:prove-red BUG-601-journey-probe-broken-by-ux-v8`
- 证据坐标: `tests/checks/e2e/probe-report.test.mjs`
- 先红检查: `node --test tests/checks/e2e/probe-report.test.mjs` -> 6 pass, 2 fail prior to editing `probes/e2e/session.mjs` and `probes/e2e/journey.mjs`; confirmed independently per card by `pnpm backlog:prove-red`
- 未执行的检查: live LLM run of `probes/e2e/session.mjs` (requires model API key & network; on-demand L1 probe per `docs/engineering/evaluation.md` and `R-046`)

## Deviation Register

- none: all changes follow the `e2e-probe-ux-sync` cluster plan and `R-046`
