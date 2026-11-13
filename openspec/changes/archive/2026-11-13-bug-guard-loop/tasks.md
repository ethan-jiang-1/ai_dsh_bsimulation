# Tasks

## 1. The loop

- [x] 1.1 Red test first: the three new cases in `tests/checks/openspec-flow.test.mjs` fail before the gate learns the section/asset checks (missing section, missing file, missing title, empty `direct:`).
- [x] 1.2 `checks/backlog/templates/bug.md`: `## 本该红的检查` + the `- 永久回归:` line.
- [x] 1.3 `checks/gates/openspec.mjs`: date-gated section; P0/P1 content at 修就绪/已落修; 已落修 asset validated (file exists + title present); `direct: <reason>` escape.
- [x] 1.4 `_backlog/AGENTS.md`: one Guards line.
- [x] 1.5 The three recurrences are cited from their existing regressions (doctor `tests/cli/setup.e2e.mjs`, init `tests/cli/case-creation.e2e.mjs`, coverage `tests/lib/gates/posture.spec.mjs`); no duplicate tests.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm openspec:check` on the live tree (no new P0/P1 card exists, so the gate passes); the three red cases run through `checkCardShape` with temp cards.
- [x] 2.2 Falsifier: a temp P1 card opened 2026-11-13 at `修就绪` without the section → `missing 本该红的检查` + `needs ## 本该红的检查`; a fixed card pointing at tests/gone.spec.mjs → `does not exist`; a wrong title → `title not found`; a 2026-10-22 card → no new error.

## Delivery Record

- 外部行为: a P0/P1 bug card opened from 2026-11-13 must answer `## 本该红的检查`; its `已落修` state must name `- 永久回归: <file> :: <title>` (or `direct: <reason>`), and the gate verifies the file exists and contains the title. Cards opened earlier are not re-graded.
- 影响面: `checks/backlog/templates/bug.md`, `checks/gates/openspec.mjs`, `tests/checks/openspec-flow.test.mjs`, `_backlog/AGENTS.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/openspec-flow.test.mjs` — 51 pass; `pnpm test` — 153 files, 1,138 pass, 0 skipped; `pnpm test:coverage` — 97.17 / 85.91 / 98.27, `coverage: PASS`; `pnpm verify:fast` — 15 gates PASS.
- 证据坐标: `runtime/reports/test/junit.xml`, `runtime/reports/test/lcov.info`, `runtime/reports/verify/latest.json`.
- 先红检查: the three new cases exercise the red paths directly: missing section (two errors), missing file, missing title, `direct:` without a reason; the pre-date card produces none of them.
- 未执行的检查: no real P0/P1 bug was opened in this change (no incident), so the live-card path is proven by fixture; P2 enforcement was not added by design; `pack-artifact`/`pack-install` skipped by the fast gate (no pack change).

## Deviation Register

- none: the field is date-gated for history, P0/P1 only, and the regression line is validated against the tree; the three recurrence assets already exist and are cited rather than duplicated.
