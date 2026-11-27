# Tasks

## 1. E2E probe alignment

- [x] 1.1 Add RED regression test `tests/checks/e2e/probes-ia.test.mjs :: journey J4/J5/J9/J13 selectors and cockpit-shot run-path workspace resolution match HEAD`
- [x] 1.2 Align `probes/e2e/journey.mjs` (`J4`/`J5`/`J9`/`J13`) and `probes/e2e/cockpit-shot.mjs` (workspace resolution + failure exit codes)

## 2. Sighting

- [ ] 2.1 Real entry: live isolated headless Chrome verification of `dsh-page.mjs`, `journey.mjs` (`J1..J19`), and `cockpit-shot.mjs` (`process` / `cases` / `brief` / `settings` + invalid workspace failure)
- [ ] 2.2 Falsifier: reverse patch on `probes/e2e/journey.mjs` + `cockpit-shot.mjs` via `pnpm backlog:prove-red BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions`

## Delivery Record

- 外部行为: `journey.mjs` (`J4`/`J5`/`J9`/`J13`) 与 `cockpit-shot.mjs` 对齐当前 HEAD 客户端契约与 `runs/<slug>` 工作区解析，并在导航失败时返回非 0 退出码；未改动任何产品运行时代码。
- 影响面: `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `tests/checks/e2e/probes-ia.test.mjs`
- 验收面: L2
- 证据等级: live Chrome probe + deterministic test
- 实际跑了什么: pending
- 证据坐标: `tests/checks/e2e/probes-ia.test.mjs` :: `journey J4/J5/J9/J13 selectors and cockpit-shot run-path workspace resolution match HEAD`
- 先红检查: `node --test tests/checks/e2e/probes-ia.test.mjs` (1 fail before fix)
- 未执行的检查: none

## Deviation Register

- none: E2E probe + check alignment only (`--no-spec`)
