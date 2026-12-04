# Tasks

## 1. Exact migrated FINAL canonical matching in publish.mjs

- [x] 1.1 Write RED regression tests in `tests/lib/delivery/publish.spec.mjs` (`moved case rejects non-FINAL presented file under migrated_from` and `moved case reconciles deliverables FINAL after adopt move removes migrated_from`).
- [x] 1.2 Route `presentedFinal` and `isPresentedFinal` in `packages/bizsim-pack/src/lib/publish.mjs` through `canonicalPath`.
- [x] 1.3 Verify GREEN across `publish.spec.mjs`, `present-receipt.spec.mjs`, `defensive-coverage.spec.mjs`, and `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim publish <run>` (`publishRun`) on cases moved with `bsim adopt` or `bsim adopt --move`.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-523-publish-migrated-presented-accepts-non-final-file` and `pnpm backlog:prove-red BUG-525-publish-fails-after-adopt-move` turn RED when reverting `publish.mjs` and pass GREEN with the fix.

## Delivery Record

- 外部行为: Migrated cases reconcile `deliverables/FINAL.md` cleanly even when `--move` removed `migrated_from`, and reject non-FINAL files under `migrated_from`.
- 影响面: `packages/bizsim-pack/src/lib/publish.mjs`, `checks/test/suite-census.json`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: False publish acceptance (`BUG-523`) and false publish refusal after `adopt --move` (`BUG-525`).
- 选层理由: `tests/lib/delivery/publish.spec.mjs` tests `publishRun` directly with real case bundles and session logs.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/delivery/publish.spec.mjs tests/lib/evidence/present-receipt.spec.mjs tests/contracts/defensive-coverage.spec.mjs tests/contracts/module-surface.spec.mjs` (45/45 pass), `pnpm verify:fast`.
- 证据坐标: `tests/lib/delivery/publish.spec.mjs`.
- 先红检查: Both new tests failed RED prior to modifying `publish.mjs`.
- 未执行的检查: full suite deferred to final batch settlement.

## Deviation Register

- none: conforms to existing `run/evidence` contract without spec delta.
