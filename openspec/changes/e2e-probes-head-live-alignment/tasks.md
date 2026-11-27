# Tasks

## 1. E2E probe alignment (`BUG-300`)

- [x] 1.1 Add RED regression test `e2e probes handle auto-opened right tabs, scoped BizSim focus, and .bsim-cases-page` in `tests/checks/e2e/probes-ia.test.mjs`
- [x] 1.2 Align `probes/e2e/page-replay.mjs`, `probes/e2e/journey.mjs`, and `probes/e2e/cockpit-shot.mjs` with HEAD DOM
- [x] 1.3 Run `tests/checks/e2e/probes-ia.test.mjs`, `pnpm backlog:prove-red`, and live Chrome `dsh-page.mjs` & `cockpit-shot.mjs --view process --dark`

## 2. Sighting

- [x] 2.1 Real entry: run `dsh-page.mjs` and `cockpit-shot.mjs --view process --dark` against real Chrome + isolated DSH web GUI
- [x] 2.2 Falsifier: revert `page-replay.mjs` / `journey.mjs` / `cockpit-shot.mjs`; `probes-ia.test.mjs` goes RED

## Delivery Record

- 外部行为: `probes/e2e/{page-replay,journey,cockpit-shot}.mjs` 兼容右侧栏自动打开 `BizSim`/`开始` 标签、显式命中 `[data-sidebar-right-guide-entry="bizsim-cockpit"]` 与 `.bsim-segmented [role="tab"]`，并直接读取 `.bsim-cases-page` 完成真实 Chrome 探针验证。
- 影响面: `probes/e2e/page-replay.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `tests/checks/e2e/probes-ia.test.mjs`
- 验收面: L0
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: `node --test tests/checks/e2e/probes-ia.test.mjs` (3/3 pass); `pnpm backlog:prove-red BUG-300-e2e-probes-head-regressions-dsh-page-journey-shot`; live Chrome `DSH_BIN="$(whence -p dsh)" node probes/e2e/dsh-page.mjs` (`ok:true`); live Chrome `node probes/e2e/cockpit-shot.mjs --view process --dark` (`section view: process-open`)
- 证据坐标: `tests/checks/e2e/probes-ia.test.mjs` (`e2e probes handle auto-opened right tabs, scoped BizSim focus, and .bsim-cases-page`)
- 先红检查: node --test --test-name-pattern "e2e probes handle auto-opened right tabs" tests/checks/e2e/probes-ia.test.mjs -> AssertionError (page-replay failed unconditionally on missing data-dockkit-add-tab)
- 未执行的检查: none

## Deviation Register

- none: fixed directly inside `probes/e2e/` and verified with `tests/checks/e2e/probes-ia.test.mjs` + live Chrome
