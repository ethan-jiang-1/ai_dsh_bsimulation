# Tasks

## 1. Wave 1 Disease-A fixes (A1–A5)

- [x] 1.1 Add RED regression tests for attached shell redirects (`2>/dev/null`, `2>&1`, `&>/dev/null`, `</etc/passwd`) in `tests/lib/evidence/trajectory-diagnose.spec.ts` and for validator standalone `cwd: runDir` / non-view guard + `harness-dev-context` isolation in `tests/checks/eval/`
- [x] 1.2 Fix A1 (`probes/eval/run.ts` non-Lead `session/create({ cwd: runDir, agentPreset: role })`), A5 (disable `harness-dev-context`, raise default live `timeoutMs` to `180_000`), A2 (`organic-explain-runway-number/case.json`), A3 (`organic-h0-missing-horizon/case.json`), and A4 (`src/lib/trajectory-diagnose.ts#extractCommandReadArgs`)
- [x] 1.3 Verify `pnpm probe:eval -- --self-check`, `pnpm probe:eval -- --self-check --track organic`, `tests/checks/eval/`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, and `tests/contracts/spec-trace.spec.ts`
- [x] 1.4 Capture clean live `organic` `repeat=3` baseline in `runtime/evals/2026-12-28-w1-organic-baseline.json` and summarize Disease-B evidence

## 2. Sighting

- [x] 2.1 Real entry: `pnpm probe:eval -- --self-check` and `--self-check --track organic` drove real DSH Web replay with standalone `validator` session (`cwd: runDir`, zero `harness-dev-context` leak); live `organic` `repeat=3` baseline runs immediately after closeout
- [x] 2.2 Falsifier: `trajectory-diagnose.spec.ts` failed RED (`2 !== 4`) before A4 fix and passed (`32/32`) after; `runDshReplaySmoke` asserts absence of `Current DeepSeek Harness implementation checkout`

## Delivery Record

- 外部行为: fixes five Disease-A eval/fixture/diagnosis defects so live organic eval reports genuine product behavior
- 影响面: `_backlog/issues/2026-12-28-agent-ux-schema-clarity-and-cut-the-how.md`, `_backlog/issues/2026-12-28-deep-seams-scc-collapse-and-two-axis-review.md`, `_backlog/issues/2026-12-28-eval-live-wiring-and-oracle-truth.md`, `_backlog/issues/2026-12-28-test-replace-dont-layer-retirement.md`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `probes/eval/cases-organic/organic-explain-runway-number/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/organic.ts`, `probes/eval/run.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`
- 验收面: L0, L2, L3
- 证据等级: deterministic test
- 失败类: harness wiring / fixture mismatch / parser false positive / prompt leakage
- 选层理由: parser bug caught in `trajectory-diagnose.spec.ts`; standalone worker binding and `harness-dev-context` isolation verified via real DSH Web replay in `--self-check` plus live organic baseline
- 台阶: 2 + live L3.5
- 实际跑了什么: `pnpm verify --strict-warnings` (PASS); `pnpm test:spec` (PASS); `pnpm test:e2e` (PASS); `pnpm test:checks` (PASS)
- 证据坐标: `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `runtime/evals/2026-12-28-w1-organic-baseline.json` (explain `2/3`, neg-terms `2/3`, validator `rc=1` `3/3` zero view-lock, basis `0/3`, h0 `0/3`, neg-plain `0/3`, panel `0/3`)
- 先红检查: `vitest run tests/lib/evidence/trajectory-diagnose.spec.ts` failed RED `2 !== 4` on `cat </etc/passwd` and `cat 0</etc/passwd` prior to A4 fix; fresh-context review caught 3 blockers (`<>` redirects, `organic-explain-runway-number` gate drift, vacuous `harness-dev-context` assertion), all fixed and re-verified
- 未执行的检查: none
- 删除项: removed erroneous `mode: 'view'` binding for standalone non-Lead eval turns in `probes/eval/run.ts`; removed duplicated redirect regexes in `src/lib/trajectory-diagnose.ts` (`extractInputRedirects` shares `parseRedirectToken`) and dead `>&` branches
- 归属文件: `_backlog/issues/2026-12-28-agent-ux-schema-clarity-and-cut-the-how.md`, `_backlog/issues/2026-12-28-deep-seams-scc-collapse-and-two-axis-review.md`, `_backlog/issues/2026-12-28-eval-live-wiring-and-oracle-truth.md`, `_backlog/issues/2026-12-28-test-replace-dont-layer-retirement.md`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `probes/eval/cases-organic/organic-explain-runway-number/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/organic.ts`, `probes/eval/run.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`

## Deviation Register

- none: scoped directly to Wave 1 Disease-A fixes without editing `vendor/dsh/`, `fixtures.ts`, `oracle.ts`, or `cases/`
