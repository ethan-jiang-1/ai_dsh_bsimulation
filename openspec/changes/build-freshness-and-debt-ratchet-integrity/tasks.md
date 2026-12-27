# Tasks

## 1. Build freshness, debt ratchet, and coverage parity

- [x] 1.1 Add `BUILD_MANIFEST_FILE`, `computePackBuildManifest`, and `verifyPackFreshness` in `tools/build/pack.ts`, wire into `checks/gates/pack.ts` and `tools/dev/gui.sh`, and add stale host/CLI/manifest tests in `tests/checks/gates/framework.test.ts`
- [x] 1.2 Create `checks/quality/document-debt.baseline.json`, load it strictly in `checks/gates/document-only.ts`, guard it in `checks/quality/baseline-guard.ts` (with safe bootstrap), and update `baseline-guard.test.ts` and `document-only.test.ts`
- [x] 1.3 Capture live `pnpm test:coverage` baseline gap (`task-530`: 36 host + 12 client errors across 33 missing and 24 drifted files; lines 97.44%, branches 85.52%) and hand full zero-relaxation closure to `coverage-ledger-zero-relaxation-parity` right after Wave 3
- [x] 1.4 Align `test:coverage` prose in `tools/openspec/archive-change.ts`, `checks/README.md`, `docs/engineering/{testing,repo-hygiene,evaluation}.md`

## 2. Sighting

- [x] 2.1 Real entry: `node tools/build/pack.ts --check --quiet`, `checkPack`, `checkBaselineGuard`
- [x] 2.2 Falsifier: mutating `src/index.ts` / `cli-main.ts` fails `checkPack`; raising `maxPackLintAllow` / `emptyCatch` fails `baseline-guard`

## Delivery Record

- 外部行为: Host/CLI/dts build staleness fails `pack` and triggers rebuild in `gui.sh`; `document-debt.baseline.json` is ratchet-protected by `baseline-guard`; `test:coverage` prose agrees with `R-053` and `release:preflight` (full zero-relaxation coverage closure sequenced right after Wave 3).
- 影响面: `tools/build/pack.ts`, `checks/gates/pack.ts`, `tools/dev/gui.sh`, `checks/quality/document-debt.baseline.json`, `checks/gates/document-only.ts`, `checks/quality/baseline-guard.ts`, `tests/checks/gates/framework.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/gates/document-only.test.ts`, `tools/openspec/archive-change.ts`, `checks/README.md`, `docs/engineering/testing.md`, `docs/engineering/repo-hygiene.md`, `docs/engineering/evaluation.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: stale built bundle / unguarded debt ceiling relaxation / contradictory coverage docs
- 选层理由: `tests/checks/gates/{framework,baseline-guard,document-only}.test.ts` test the real gate functions directly on copied/temp git trees, and `pnpm test:coverage` measured live line/branch coverage across the entire pack.
- 台阶: n/a
- 实际跑了什么: `pnpm build:pack`, `npm pack --dry-run --ignore-scripts` (`.build-manifest.json` excluded), `source tools/dev/env.sh && pnpm verify --strict-warnings` (32/32 PASS, report `runtime/reports/verify/2026-12-27T13-59-31-218Z.json`), `pnpm test:checks` (125/125 files, 1078/1078 tests PASS), `pnpm test:docs` (159 executed, 0 skipped), `pnpm test:coverage` (`task-530`: 396/396 files, 3759/3759 tests passed; 36 host + 12 client ledger errors handed to Wave 3b)
- 证据坐标: `tests/checks/gates/framework.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/gates/document-only.test.ts`, `npm pack --dry-run --ignore-scripts` (`.build-manifest.json` excluded), `task-530` (`pnpm test:coverage`)
- 先红检查: `framework.test.ts` verifies stale `src/index.ts` / `scripts/bsim/cli-main.ts` / missing `.build-manifest.json` fail `checkPack`; `baseline-guard.test.ts` verifies raised `maxPackLintAllow` / `emptyCatch` and deleted keys fail `baseline-guard`.
- 未执行的检查: none
- 删除项: Removed hardcoded `MAX_PACK_LINT_ALLOW` / `ERROR_SWALLOW_CEILINGS` literals from `document-only.ts` and the existence-only check in `gui.sh#ensure_pack_lib`.
- 归属文件: `tools/build/pack.ts`, `checks/gates/pack.ts`, `tools/dev/gui.sh`, `checks/quality/document-debt.baseline.json`, `checks/gates/document-only.ts`, `checks/quality/baseline-guard.ts`, `tests/checks/gates/framework.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/gates/document-only.test.ts`, `tools/openspec/archive-change.ts`, `checks/README.md`, `docs/engineering/testing.md`, `docs/engineering/repo-hygiene.md`, `docs/engineering/evaluation.md`

## Deviation Register

- none: scoped directly to issue `2026-12-27-build-freshness-and-debt-ratchet-integrity`
