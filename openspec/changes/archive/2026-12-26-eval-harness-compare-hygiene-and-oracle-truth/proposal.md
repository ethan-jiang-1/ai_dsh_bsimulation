# Proposal: eval-harness-compare-hygiene-and-oracle-truth

## Why

The 2026-12-26 whole-repo audit against `05-shape-data-and-evals` surfaced four live false-green holes in the L3.5 eval harness (`probes/eval/`):

- **BUG-1203**: `parseEvalRunInput()` drops `report.manifest` and `compareEvalRuns()` never compares `modelSnapshotId`, `provider`, `evalSetSha`, or `cacheEnabled: false`, letting cross-model or cross-suite reports return `compare PASS` (exit 0).
- **BUG-1204**: All 3 `negative_control` slices carry `severity: "standard"`, and `compareEvalRuns()` / `asRunCase()` drop `category` and gate only `severity === 'core'`, so total collapse on every negative control returns `verdict: "pass"` (exit 0).
- **BUG-1205**: `checkEvalHygiene()` skips materialized `initialSnapshot` contents (leaving `fixture` / `rubric` / `intentionally omitted` leaks in 20+ materialized slices), omits `experiment|rubric|compare|arena|fixture|intentionally omitted` and Chinese exam terms, and is never called from `runLiveEval()`.
- **BUG-1206**: `evaluateMinefields()` discards `source-tree-fishing`, `host-home-fishing`, and `outside-case-read` smells already emitted by `diagnoseRun()`, and does not flag model reads/searches of readable `human/ANSWERS.json`.

## 可观察断言

- 入口: `pnpm probe:eval -- --compare <base> <cand>`, `pnpm probe:eval -- --self-check`, and `evaluateMinefields()` / `checkEvalHygiene()`
- 看到: mismatched `manifest` triples block `--compare` (exit 1); `negative_control` drops enter Fisher gating (exit 1 or 3, never silent pass); materialized eval data files carry zero exam-leak tokens and `runLiveEval()` enforces hygiene; `human/ANSWERS.json` reads and `diagnoseRun()` peeking smells trigger Minefield violations.
- 反例: dropping `manifest`, skipping `category === 'negative_control'`, skipping materialized snapshot scanning, or ignoring `outside-case-read`/`ANSWERS.json` reads makes each card's permanent regression under `tests/checks/eval/` go red.

## What Changes

- Preserve and compare `manifest` (`modelSnapshotId`, `provider`, `evalSetSha`, `cacheEnabled: false`) when either report provides a manifest in `probes/eval/run.ts` and `probes/eval/stats.ts`.
- Preserve `category` in `asRunCase()` and gate `category === 'negative_control'` alongside `severity === 'core'` in `compareEvalRuns()`.
- Expand `EXAM_LEAK_RE`, add `MATERIALIZED_EXAM_LEAK_RE` (preserving BizSim domain terms `stress test` and `candidate`), sanitize materialized fixture artifacts inside `probes/eval/fixtures.ts`, replace `"intentionally omitted here."` in `h0-missing-horizon-single-card/case.json`, scan materialized snapshots inside `checkEvalHygiene()`, and run hygiene in `runLiveEval()` and `runLiveSliceTrial()`.
- Promote `source-tree-fishing`, `host-home-fishing`, and `outside-case-read` from `diagnoseRun()` into `evaluateMinefields()` and flag reads/searches of `human/ANSWERS.json` as `oracle-answers-read`.
- 明确不做：不重写 29 条切片的 prompt（已拍板并行新建 `organic` 轨道），不修改 `tests/fixtures/bp/sample.md` 或 `tests/helpers/bundle/*.ts`，不引入 LLM Judge 或修改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/eval/run.ts`, `probes/eval/stats.ts`, `probes/eval/fixtures.ts`, `probes/eval/oracle.ts`, `probes/eval/cases/h0-missing-horizon-single-card/case.json`, `probes/analyze/defect-families.json`
- Compatibility: Reports where both sides omit `manifest` keep existing behavior; existing `tests/fixtures/bp/sample.md` and `tests/helpers/bundle/*.ts` stay untouched.
- Acceptance: `pnpm test:checks` + `pnpm probe:eval -- --self-check` + per-card `pnpm backlog:prove-red --batch`.

## Decomposition

- source_issue: `BUG-1203-eval-compare-drops-manifest`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1204-eval-compare-ignores-negative-control`, `BUG-1205-eval-hygiene-misses-materialized-leaks`, `BUG-1206-eval-oracle-ignores-peeking-and-answers-read`
- why_this_many: All four bugs share one contract family (`eval-harness-integrity`): L3.5 eval entry points failing to enforce declared anti-contamination, comparison-triple, and minefield invariants.
- not_split_because: One coherent probe-harness change covers all four invariants cleanly with independent per-card permanent regressions and reverse patches.
- landing_order: 1/1

## Change Focus

- primary owner: `probes/eval/`
- seam: tooling
- bounded question: Do eval `--compare`, hygiene scanning, and minefield grading enforce their declared anti-distortion invariants?
- adjacent contracts: `CHARTER.md` §14, `openspec/policies/agent-eval-and-harness.md`, `openspec/rejected/repo.md#r-054`
- evidence seam: `tests/checks/eval/*.test.ts` + `pnpm probe:eval -- --self-check`
- not in scope: organic-prompt track, LLM judge, client/host runtime code
- triggered policies: `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval/`
- discovery entry: `pnpm probe:eval`
- earliest capture layer: `tests/checks/eval/`
