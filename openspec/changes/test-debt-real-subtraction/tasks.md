# Tasks

## 1. Test-debt real subtraction & T-028 cadence

- [x] 1.1 Migrate all unique public-seam assertions from the 17 retiring `roundN-*` files into their owning domain suites (preserving `node` vs `client` Vitest projects), `git rm` all 17 files, and shrink `ROUND_TEST_ALLOWLIST` in `checks/gates/hygiene.ts` from 28 to 11 entries.
- [x] 1.2 Migrate unique reachable public-seam assertions from the 6 core non-`checks/` padding suites (4,034 gross LOC) into their owning domain suites and `git rm` all 6 files (confirming net `tests/` deletion >= 2,000 LOC).
- [x] 1.3 Repoint live cross-references (`repo-gates.test.ts`, `docs/engineering/testing.md`, `probes/analyze/defect-families.json`, `tests/{checks,contracts,lib}/README.md`) and add `T-028` periodic subtraction cadence to `docs/engineering/dev-loop.md`.
- [x] 1.4 Run targeted suites + `pnpm openspec:check` + `pnpm verify:fast`, generate review packet, and complete fresh-context dual-axis `subagent` review (`Spec` + `Standards`).
- [x] 1.5 Run full `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout` and full `env -u CI BSIM_TEST_WORKERS=2 pnpm test:mutants` (0 SURVIVED, zero baseline loosening) before committing, archiving (closing Issue 4), and archiving the Round-4 research thread.

## Delivery Record

- 外部行为: Retires 17 `roundN-*` files (`ROUND_TEST_ALLOWLIST` 31 → 28 → 11, -64.5%) and 6 core coverage/internals/edge-path padding suites after migrating unique public-seam assertions; repoints live references; adds `T-028` periodic subtraction cadence to `docs/engineering/dev-loop.md`.
- 影响面: `checks/gates/hygiene.ts`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `probes/analyze/defect-families.json`, `tests/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: assertion loss / Vitest project drift (`node` → `client`) / mutant survival / dangling doc or asset reference
- 选层理由: Owning domain Vitest suites verify every migrated assertion in its original project (`node`/`client`); `doc-structure`, `doc-contract`, `checks-layout`, `repo-gates`, and `defect-class` verify cross-references; `verify:closeout` and `pnpm test:mutants` prove zero regressions and zero mutant/baseline drift.
- 台阶: n/a (test-debt subtraction & hygiene allowlist shrink)
- 实际跑了什么: Batch 2A 9/9 (142/142), Batch 2B 12/12 (321/321), Batch 2C+Step 3+docs green; `pnpm openspec:check` PASS; `pnpm verify:fast` PASS (30/30); dual-axis fresh-context review APPROVED (`c125de20-e1ea-432d-b02c-c005316f77e3` Spec, `9ed63bf6-0156-4cc0-9338-bc1bc5ab7fc5` Standards); `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout` full profile PASS (`verify --strict-warnings` 32/32, report `runtime/reports/verify/2026-12-29T10-02-48-688Z.json`; `test` 377/377 files, 3,728/3,728 tests: checks=122, spec=177, e2e=77, entry=1, 518.6s); `env -u CI BSIM_TEST_WORKERS=2 pnpm test:mutants` PASS on clean HEAD `c7fafdf78` (`mutants: 89/89 killed`, 339s, 0 survived, zero baseline loosening; log `runtime/logs/test-mutants-change7.log`).
- 证据坐标: `checks/gates/hygiene.ts` (`ROUND_TEST_ALLOWLIST` 31 → 28 → 11, -64.5%), `git diff HEAD --shortstat -- tests/` = `67 files changed, 1709 insertions(+), 6477 deletions(-)` (-4,768 LOC net), `docs/engineering/dev-loop.md` (`Periodic subtraction sweep (T-028)`).
- 先红检查: `hygieneViolations` now rejects retired `round2-projection-truth.spec.ts` (`tests/checks/gates/repo-gates.test.ts`); `pnpm test:mutants` verified 89/89 killed (0 survived) in 1.5.
- 未执行的检查: none
- 删除项: Retired 17 `roundN-*` files (`round8-closeout-proof-truth`, `round8-eval-report-truth`, `round8-rule-enforcement`, `round8-shell-guard`, `round9-harness-audit`, `round2-takeover-journal`, `round2-containment-residuals`, `round2-question-roundtrip`, `round2-read-containment`, `round2-rerun-transaction`, `round2-writer-roundtrip`, `round8-ingest-truth`, `round2-brief-roundtrip`, `round8-state-gates-truth`, `round1-numeric-truth`, `round2-projection-truth`, `round1-artifact-grammar-gates`) and 6 core padding suites (`defensive-coverage-client`, `defensive-coverage`, `drifted-host-coverage`, `render-and-diff-coverage`, `lock-internals`, `egress-edge-paths`); `tests/` net cut = -4,768 LOC.

## Deviation Register

- none: no deviation
