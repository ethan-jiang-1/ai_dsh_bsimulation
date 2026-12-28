# Tasks

## 1. Brief write-entry terminal and schema guards

- [x] 1.1 Add RED tests in `tests/lib/gates/brief.e2e.ts` (terminal/blocked `writeBrief` refusal) and `tests/lib/gates/brief-v13-crosscheck.e2e.ts` (`blocked`/terminal and non-`decision-brief/1` `syncBriefFacts` refusal)
- [x] 1.2 Implement terminal/blocked guard and safe `readState` handling in `src/lib/brief-render.ts` (`writeBrief`), expand terminal/blocked guard and add `raw.schema !== BRIEF_SCHEMA` guard in `src/lib/brief-crosscheck.ts` (`syncBriefFacts`), and align `tests/helpers/bundle/final.ts` (`syncEvidenceHeaders`)
- [x] 1.3 Run targeted Vitest suites, falsifier, `pnpm build:pack`, `pnpm typecheck`, `pnpm openspec:check`, and `pnpm verify:closeout`

## 2. Sighting

- [x] 2.1 Real entry: verify `writeBrief` and `syncBriefFacts` refusals leave case files byte-identical
- [x] 2.2 Falsifier: temporarily remove `raw.schema !== BRIEF_SCHEMA` guard in `brief-crosscheck.ts`; `brief-v13-crosscheck.e2e.ts` exited 1 (`FALSIFIER_EXIT=1`); restored

## Delivery Record

- 外部行为: `writeBrief` refuses `closed`, `blocked`, `superseded`, `accepted_working_view`, and `closed_unpublished` runs before touching disk (and wraps corrupt `readState` as `{ ok: false, errors }`); `syncBriefFacts` refuses the same terminal/blocked set and any `DECISION.json` with missing or non-`decision-brief/1` `schema` before writing.
- 影响面: `_backlog/issues/2026-12-28-lifecycle-write-safety-and-compat-guards.md`, `packages/bizsim-pack/src/lib/brief-crosscheck.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `tests/helpers/bundle/final.ts`, `tests/lib/evidence/present-receipt.spec.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`, `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / persistence / terminal state guard
- 选层理由: gate E2E tests invoke real `writeBrief` and `syncBriefFacts` against temp run bundles and assert byte-identical refusal
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm exec vitest run tests/lib/gates/brief.e2e.ts tests/lib/gates/brief-v13-crosscheck.e2e.ts` (48/48 PASS), falsifier on `brief-crosscheck.ts` (`FALSIFIER_EXIT=1`), `pnpm lint`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm verify:closeout` (`verify --strict-warnings` 32/32 `runtime/reports/verify/2026-12-28T04-22-11-684Z.json`, `test:spec` 197/198 + rerun `hostile-artifact-matrix.spec.ts` 7/7 = 198/198, `test:e2e` 77/77 / 720 cases, `test:checks` 126/126 / 1087 cases, `test:client:whole` 7/7, `test:page` PASS `runtime/e2e/dom/report.json`).
- 证据坐标: `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`
- 先红检查: RED confirmed 2/2 failures (`brief.e2e.ts` `closed_unpublished`, `brief-v13-crosscheck.e2e.ts` `blocked`); falsifier removing `raw.schema !== BRIEF_SCHEMA` exited 1 (`FALSIFIER_EXIT=1`).
- 未执行的检查: none
- 删除项: tightened `writeBrief` and `syncBriefFacts` to remove unguarded terminal, blocked, and non-`decision-brief/1` mutation paths

## Deviation Register

- none: all edits follow the Wave 2 Change 2 plan.
