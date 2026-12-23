# Tasks

## 1. Transcript retention

- [x] 1.1 `probes/eval/run.ts`: `writeTrialTranscript` + `transcriptDir`/`trialIndex` on
      `runLiveSliceTrial`; a failed trial's events become JSONL under `<report dir>/transcripts/`
      before `mat.cleanup()`, and the report row names its relative `transcript`.
- [x] 1.2 Test: `tests/checks/eval/eval-runner.test.ts` writes a transcript, reads it back as
      JSONL, and checks a separator-bearing case id is sanitised inside the dir.

## 2. Inconclusive band

- [x] 2.1 `probes/eval/stats.ts`: `wilsonInterval`, `fisherLowerTail`, `flipSignificance`;
      `SliceTrialSummary` gains `passRateLow`/`passRateHigh`; `EvalRunCaseLike` gains
      `n`/`passedCount`; `EvalComparison` gains `inconclusiveFlips`.
- [x] 2.2 `compareEvalRuns`: a core flip is blocking only when Fisher p <= 0.05; minefield and
      metamorphic divergence stay zero-tolerance; missing counts is inconclusive.
- [x] 2.3 `probes/eval/run.ts`: `asRunCase` reads `n`/`passedCount`; `--compare` prints
      INCONCLUSIVE and exits 3 when only inconclusive flips remain.
- [x] 2.4 Tests: `tests/checks/eval/eval-stats.test.ts` (band, Wilson, Fisher, no-counts) and
      `tests/checks/eval/eval-runner.test.ts` (exit 3 for INCONCLUSIVE, exit 1 still blocks).

## 3. Minimum evidence declaration (a record requirement, not a gate)

- [x] 3.1 `docs/engineering/evaluation.md`: "Model-visible asset changes: minimum evidence
      declaration" — keyless self-check + one credentialed slice result (repeat >= 3) or an explicit
      `未执行`; the noise band and retained transcript.
- [x] 3.2 `openspec/policies/agent-eval-and-harness.md`: the same as an admission note; no gate.
- [x] 3.3 `probes/eval/README.md`: transcripts + inconclusive band.

## 4. Sighting

- [x] 4.1 `pnpm probe:eval -- --self-check` remains green (keyless).
- [x] 4.2 Falsifier: a candidate 3/3 → 2/3 at n=3 is `inconclusiveFlips` (was a blocking
      `coreNegativeFlips`); 5/5 → 0/5 still blocks; a transcript file exists for a failed trial.

## Delivery Record

- 外部行为: `--compare` says INCONCLUSIVE (exit 3) instead of blocking when a core drop is inside
  the n=3 noise band; summary carries a 95% Wilson band; a failed trial's transcript is retained
  and named in the report; the evaluation doc states the model-visible asset evidence declaration.
- 影响面: `docs/engineering/evaluation.md`, `openspec/policies/agent-eval-and-harness.md`, `probes/eval/README.md`, `probes/eval/run.ts`, `probes/eval/stats.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-stats.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / evaluation report credibility — a point estimate read as a verdict, a failed
  sample with no record left.
- 选层理由: the comparison and the report are pure functions over trial results; `tests/checks/eval`
  is the lowest lane that sees them. A live credentialed eval is a controlled observation, not a
  gate (R-054).
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:spec`,
  `pnpm test:docs`, `pnpm openspec:check`, `pnpm lint`, `pnpm typecheck`,
  `pnpm probe:eval -- --self-check`.
- 证据坐标: `tests/checks/eval/eval-stats.test.ts` (Wilson/Fisher/band/no-counts),
  `tests/checks/eval/eval-runner.test.ts` (transcript, exit 3), `probes/eval/stats.ts`,
  `probes/eval/run.ts`.
- 先红检查: the old `eval-stats.test.ts` expected `candBad.coreNegativeFlips.includes('c-core')`
  (3/3 → 2/3 blocking); after the band it is an inconclusive flip and a deep 5/5 → 0/5 flip blocks.
- 未执行的检查: `pnpm probe:eval` with a live key (no model credential; credential-gated — R-054),
  `pnpm test:e2e` (no `.e2e.ts` in 影响面), `pnpm test:client:whole`, `pnpm test:mutants`
  (no pack source), `pnpm test:coverage` (tools/docs-only change).
- 删除项: deleted the "any core negative flip blocks" rule from `compareEvalRuns`' contract: the
  point-estimate gate is gone, replaced by the Fisher band + inconclusive verdict; the README's
  `--compare` description of the old two-outcome semantics is deleted with the code.
- 归属文件: `docs/engineering/evaluation.md`, `openspec/policies/agent-eval-and-harness.md`, `probes/eval/README.md`, `probes/eval/run.ts`, `probes/eval/stats.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-stats.test.ts`

## Deviation Register

- none: the change landed as designed.
