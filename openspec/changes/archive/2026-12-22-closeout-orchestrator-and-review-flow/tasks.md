# Tasks

## 1. Seam refinement and carried bug closing

- [x] 1.1 Add `'tooling'` and `'docs'` to `SEAMS` in `checks/gates/openspec.ts` and `openspec/schemas/bizsim/templates/proposal.md` (keep `GUARDED_REVIEW_SEAMS` and `isGuardedChangePath` strict)
- [x] 1.2 Extend `carriedCards` in `tools/openspec/archive-change.ts` to scan `_backlog/bugs/` and `proposal.md#Decomposition.carried_issues` with strict per-card `prove-red` RED→GREEN notes (`R-050`)

## 2. Single closeout orchestrator and tests

- [x] 2.1 Create `tools/openspec/closeout.ts` (`package.json#scripts.closeout`) supporting `--status`, `--sync-record`, `--review-packet [--out <path>]`, and `--apply` (with `runtime/reports/closeout/history.jsonl` telemetry)
- [x] 2.2 Add `tests/checks/openspec/closeout.test.ts` covering `tooling` vs guarded paths, carried bug R-050 enforcement, `--status`, `--sync-record` preservation, `--review-packet`, and `--apply` (`--dry-run` and real fixture + telemetry)
- [x] 2.3 Update `tools/README.md`, `tests/checks/README.md`, `openspec/AGENTS.md` (`<= 60` non-empty lines), and `docs/engineering/dev-loop.md`

## 3. Sighting and dogfood closeout

- [x] 3.1 Run `pnpm verify --strict-warnings` and `pnpm test:checks`
- [x] 3.2 Generate Wave 3 review packet via `pnpm closeout -- --review-packet` and complete independent `subagent:<id>` review
- [x] 3.3 Archive Wave 3 via `pnpm closeout -- --apply` (dogfooding the new orchestrator and emitting `runtime/reports/closeout/history.jsonl`)

## Delivery Record

- 外部行为: Added non-guarded `tooling`/`docs` seams, extended `archive-change.ts` `carriedCards` for `已落修` carried bug cards under `R-050`, and delivered `pnpm closeout` (`tools/openspec/closeout.ts`) with `--status`, `--sync-record`, `--review-packet`, and `--apply` telemetry.
- 影响面: `_backlog/issues/2026-12-22-closeout-orchestrator-and-review-flow.md`, `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`, `checks/gates/openspec.ts`, `docs/engineering/dev-loop.md`, `openspec/AGENTS.md`, `openspec/schemas/bizsim/templates/proposal.md`, `package.json`, `tests/checks/openspec/closeout.test.ts`, `tests/checks/README.md`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`, `tools/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: unnecessary review wait / hand-copied closeout drift / carried bug missing R-050 proof
- 选层理由: `tests/checks/openspec/closeout.test.ts` tests seam guardrails, R-050 carried bug closing, record syncing, review packet generation, and telemetry directly on real fixture git repos.
- 台阶: n/a
- 实际跑了什么: `pnpm verify:fast` (PASS); `pnpm test:checks` (PASS); `pnpm test:docs` (PASS)
- 证据坐标: `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/openspec/map-guard.test.ts`
- 先红检查: `tests/checks/openspec/closeout.test.ts` verifies `review: skipped` rejected when `CHARTER.md`/`checks/gates/` touched, carried bug without per-card `prove-red` RED/GREEN refused, and `--sync-record` preserves judgment fields.
- 未执行的检查: none
- 归属文件: `_backlog/issues/2026-12-22-closeout-orchestrator-and-review-flow.md`, `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`, `checks/gates/openspec.ts`, `docs/engineering/dev-loop.md`, `openspec/AGENTS.md`, `openspec/schemas/bizsim/templates/proposal.md`, `package.json`, `tests/checks/openspec/closeout.test.ts`, `tests/checks/README.md`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`, `tools/README.md`

## Deviation Register

- none: `closeout.ts` uses `extractChangeDirFacts` and `runDocMapsGuardWithReceipt` directly so zero shadow seam/review logic exists.
