# Tasks

## 1. E2E probe alignment

- [x] 1.1 Add RED regression test `tests/checks/e2e/probes-ia.test.mjs :: journey J4/J5/J9/J13 selectors and cockpit-shot run-path workspace resolution match HEAD`
- [x] 1.2 Align `probes/e2e/journey.mjs` (`J4`/`J5`/`J9`/`J13`) and `probes/e2e/cockpit-shot.mjs` (workspace resolution + failure exit codes)

## 2. Sighting

- [x] 2.1 Real entry: live isolated headless Chrome verification of `dsh-page.mjs`, `journey.mjs` (`J1..J19`), and `cockpit-shot.mjs` (`process` / `cases` / `brief` / `settings` + invalid workspace failure)
- [x] 2.2 Falsifier: reverse patch on `probes/e2e/journey.mjs` + `cockpit-shot.mjs` via `pnpm backlog:prove-red BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions`

## Delivery Record

- 外部行为: `journey.mjs` (`J1`/`J4`/`J5`/`J9`/`J13`) 与 `cockpit-shot.mjs` 对齐当前 HEAD 客户端契约与 `runs/<slug>` 工作区解析并在失败时非 0 退出；同时修复 Cordis 严格代理下可选 `uiWorkspace` 未注入导致的 Web 启动失败，并为 `AskOptions` 折叠按钮补充 `aria-expanded`。
- 影响面: `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `tests/checks/e2e/probes-ia.test.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/checks/e2e/probes-ia.test.mjs && pnpm typecheck` (80/80 PASS + typecheck PASS); `pnpm backlog:prove-red BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions` (RED->GREEN); live Chrome `dsh-page.mjs` (9/9 PASS), `journey.mjs` (19/19 PASS), `cockpit-shot.mjs` (`cases`/`brief`/`process`/`settings` exit 0 + `nonexistent-workspace` exit 1)
- 证据坐标: `tests/checks/e2e/probes-ia.test.mjs` :: `journey J4/J5/J9/J13 selectors and cockpit-shot run-path workspace resolution match HEAD` and `tests/contracts/cockpit-cases-client.spec.mjs` :: `apply activates cleanly on a strict Cordis Context proxy before uiWorkspace is provided`
- 先红检查: `node --test tests/checks/e2e/probes-ia.test.mjs` (1 fail before fix)
- 未执行的检查: none

## Deviation Register

- none: expanded from probe-only alignment to include the Cordis strict-proxy activation fix and AskOptions aria-expanded accessibility delta uncovered during live Chrome verification
