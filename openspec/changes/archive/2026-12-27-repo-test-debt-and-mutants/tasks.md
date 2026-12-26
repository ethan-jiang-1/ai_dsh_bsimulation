# Tasks

## 1. Error-swallow ratchet (`checks/gates/document-only.ts`)

- [x] 1.1 Measure live error-swallow AST counts in `packages/bizsim-pack/{src,scripts}` (excluding `lib/` and `.d.ts`): `emptyCatch=62`, `catchContinue=6`, `catchStringSentinel=7`, `dotCatchSwallow=10`, `uncheckedResponseJsonCast=0`
- [x] 1.2 Add `ERROR_SWALLOW_CEILINGS` and `collectErrorSwallowHits` to existing `checks/gates/document-only.ts` (keeping `GATE_LIST.length === 32`) and fix nested `as unknown as T` outer-cast counting
- [x] 1.3 Add red→green tests in `tests/checks/gates/document-only.test.ts` verifying live pass, tightened ceiling failure, and injected failure for all 5 pattern classes

## 2. Mutant blind spots & BUG-1207 rebuild symmetry (`checks/mutants/run.ts`)

- [x] 2.1 Add `needsClientBundleRebuild` + `restoreWorkerLibDir` in `checks/mutants/run.ts`, add `checks/`+`probes/eval/` staleness hint to `baselineProblems`, add `'probes'` to `MUTANT_CODE_PATHS`, and export `isWholeClientSuite` from `checks/test/lanes.ts`
- [x] 2.2 Add `M81`–`M89` covering presets/`cordis.patch.yml`, `probes/eval/{oracle,stats,fixtures}.ts`, `src/shared/what-if.ts`, and `src/client/**` vs `dsh-whole-client-*.vitest.ts`; bump `checks/mutants/baseline.json` `total`/`killed` to `89` (preserving prior full-run `commit`/`packDigest`)
- [x] 2.3 Add unit tests in `tests/checks/quality/mutants.test.ts` covering rebuild predicate, staleness hint, and blind-spot coverage invariants

## 3. Test-debt reduction (first batch, zero overlap)

- [x] 3.1 Expose `raw: ClientPluginContext` on `WholeClientCtx`, replace all 5 `makeMinimalPluginCtx` sites across `dsh-whole-client-cases.vitest.ts` (2) and `dsh-whole-client-decision.vitest.ts` (3) with real `TestClient` Cordis context, and delete `makeMinimalPluginCtx` from `tests/helpers/whole-client-harness.ts`
- [x] 3.2 Migrate `cockpit-state-honesty.spec.ts` (4 assertions) and `cockpit-ui-failure.spec.ts` (3 React DOM tests + 1 Node `buildProjection` test in `tests/lib/cockpit/cockpit-process.spec.ts`), extend `checks/gates/openspec.ts` `testTitles` to match `it(...)`, update `docs/reference/spec-trace.md` + `tests/contracts/README.md`, and `git rm` both obsolete fake-React files

## 4. Sighting & verification

- [x] 4.1 Real entry: `document-only` ratchet, `spec-trace`, `typecheck`, `lint`, `pnpm test:client:whole`, `pnpm verify:fast`, and `tsx checks/mutants/run.ts --only M81..M89`
- [x] Final verification & archive on master

## Delivery Record

- 外部行为: repo-side only (`skip_specs: true`); no change to `packages/bizsim-pack/src/**` runtime behavior.
- 影响面: `_backlog/issues/2026-12-27-shape-evidence-harness.md`, `checks/gates/docs-links.ts`, `checks/gates/document-only.ts`, `checks/gates/openspec.ts`, `checks/mutants/baseline.json`, `checks/mutants/run.ts`, `checks/test/lanes.ts`, `docs/reference/spec-trace.md`, `tests/checks/gates/document-only.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/contracts/README.md`, `tests/contracts/cockpit-state-honesty.spec.ts`, `tests/contracts/cockpit-ui-failure.spec.ts`, `tests/contracts/dsh-whole-client-cases.vitest.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/helpers/whole-client-harness.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift (swallow ratchet bypass), stale mutant bundle / zero-mutant blind spots, fake-context/fake-React masking
- 选层理由: gate/mutant helpers tested in `tests/checks/`; UI failure/honesty migrated to real React DOM (`whole-client`); disk projection tested in Node lane (`cockpit-process.spec.ts`)
- 台阶: n/a
- 实际跑了什么: `pnpm verify:closeout -- --base e91a51ab` PASS (`verify --strict-warnings` 32/32 gates, report `runtime/reports/verify/2026-12-26T20-33-23-483Z.json`; full `pnpm test` 390 files / 3701 tests PASS — checks=123 spec=192 e2e=74 entry=1, 271.3s); `tsx checks/mutants/run.ts --only M81..M89` 9/9 KILLED; independent review `subagent:a8299dca-c210-43bf-9dd6-9627f63a032c` APPROVED on `3a312951`.
- 证据坐标: `tests/checks/gates/document-only.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/contracts/dsh-whole-client-cases.vitest.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/spec-trace.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`
- 先红检查: `document-only.test.ts` injected 5 error-swallow classes RED→GREEN; `M81`–`M89` verified via `tsx checks/mutants/run.ts --only <id>` on the committed tree
- 未执行的检查: `pnpm test:mutants --record-baseline` (settles at release)
- 删除项: `cockpit-state-honesty.spec.ts` (deleted), `cockpit-ui-failure.spec.ts` (deleted), `makeMinimalPluginCtx` export in `tests/helpers/whole-client-harness.ts`

## Deviation Register

- none: all 3 pieces follow `2026-12-27-shape-evidence-harness-design.md` §4 (`skip_specs: true`, 32-gate ceiling preserved, honest `baseline.json` metadata retained pending release `--record-baseline`, `makeMinimalPluginCtx` removed where prompt said `makePluginCtx`).
