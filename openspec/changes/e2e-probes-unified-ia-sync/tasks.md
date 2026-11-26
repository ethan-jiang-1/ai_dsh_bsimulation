# Tasks

## 1. Synchronize E2E probes with unified BizSim cockpit IA and EN copy

- [x] 1.1 Write red tests `journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs` (`BUG-290`) and `dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens` (`BUG-291`) in `tests/checks/e2e/probes-ia.test.mjs`
- [x] 1.2 Update `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/dom-replay.mjs`, and `probes/e2e/README.md`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and add archive row to `openspec/changes/archive/STATUS.md`

## 2. Sighting

- [x] 2.1 Real entry: `node probes/e2e/dom-replay.mjs --locale zh` and `node probes/e2e/dom-replay.mjs --locale en` pass in real headless Chrome (`ok: true`), and `journey.mjs`/`cockpit-shot.mjs` target left `Cases` + right `BizSim` `SegmentedTabs`
- [x] 2.2 Falsifier: run `pnpm backlog:prove-red BUG-290-e2e-probes-stale-four-tab-ia` and `pnpm backlog:prove-red BUG-291-dom-replay-en-stale-nogo-copy` and verify RED then GREEN for both cards

## Delivery Record

- 外部行为: `probes/e2e/journey.mjs` and `probes/e2e/cockpit-shot.mjs` target the unified left-sidebar `Cases` panellist and right-sidebar `BizSim` `SegmentedTabs`, and `probes/e2e/dom-replay.mjs` asserts EN `No-go` copy plus light/dark theme radius & surface tokens.
- 影响面: `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/dom-replay.mjs`, `probes/e2e/README.md`, `tests/checks/e2e/probes-ia.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/e2e/probes-ia.test.mjs tests/checks/e2e/e2e-preflight.test.mjs tests/checks/e2e/probe-report.test.mjs` (12/12 pass); `node probes/e2e/dom-replay.mjs --locale zh` (`ok: true`); `node probes/e2e/dom-replay.mjs --locale en` (`ok: true`); `node probes/e2e/dom-replay.mjs --locale en --dark --out runtime/e2e/dom/replay-dark.png` (`ok: true`); `pnpm test:census` (196 suites); `pnpm typecheck` (`PASS`)
- 证据坐标: `tests/checks/e2e/probes-ia.test.mjs`
- 先红检查: `not ok 1 - journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs`; `not ok 2 - dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens`
- 未执行的检查: live GUI `journey.mjs` run against a running DSH Web GUI server (covered structurally by `probes-ia.test.mjs`; no running server on isolated dev home during headless verification)

## Deviation Register

- none: process-only (`--no-spec`) probe alignment matching already-spec'd unified cockpit IA and bilingual dictionary.
