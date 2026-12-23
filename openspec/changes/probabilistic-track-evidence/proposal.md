# Proposal: probabilistic-track-evidence

## Why

1. **A failed eval trial cannot be re-audited after the run.** `mat.cleanup()` deletes the trial
   directory in a `finally` (`probes/eval/run.ts`), and the report keeps only derived fields — the
   raw event stream is gone.
2. **An n=3 point estimate is treated as a verdict.** `compareEvalRuns` blocks on any core
   negative flip from a single 3-trial slice, with no interval: 3/3 → 2/3 blocks exactly like
   3/3 → 0/3. There is no inconclusive band.
3. **Model-visible asset changes only pass static gates.** `tools/dev/lane-router.ts` routes
   `packages/bizsim-pack/**` to the `pack` lane (verify + test:spec + test:e2e); the only hard gate
   on a preset/skill edit is the `surface-source` byte snapshot. The policy's own anti-pattern
   ("static byte diffs alone") has no code behind it.
4. All of this is a **risk shape, not today's main supply**: 88% of the 243 archived cards touch
   deterministic product code and only 5 touch a model-visible asset. This change is cheap
   insurance, not a priority displacement.

## 可观察断言

- 入口: `pnpm probe:eval -- --compare <base> <cand>`, a live `pnpm probe:eval` run's report,
  `docs/engineering/evaluation.md`
- 看到: a failed trial leaves `<report dir>/transcripts/<caseId>-trial-<n>.jsonl` and the report row
  names it (`transcript`); a core drop inside the noise band is reported as
  `inconclusiveFlips` (`--compare` prints INCONCLUSIVE, exit 3) instead of blocking; the summary
  carries a 95% Wilson band (`passRateLow`/`passRateHigh`); the evaluation doc states the
  model-visible asset evidence declaration.
- 反例: baseline 3/3 → candidate 2/3 (n=3) must NOT block; 5/5 → 0/5 must still block; a minefield
  hit and a metamorphic divergence stay zero-tolerance; a report without counts is inconclusive,
  never a pass.

## What Changes

- `probes/eval/stats.ts`: `wilsonInterval`, `fisherLowerTail`, `flipSignificance`; the summary gains
  `passRateLow`/`passRateHigh`; `EvalRunCaseLike` gains `n`/`passedCount`; `EvalComparison` gains
  `inconclusiveFlips`, and core flips are blocking only when Fisher p <= 0.05.
- `probes/eval/run.ts`: `writeTrialTranscript` + `transcriptDir` for failed trials, the report row's
  relative `transcript` path, `asRunCase` reads `n`/`passedCount`, `--compare` text and exit status
  3 for inconclusive.
- Docs: `docs/engineering/evaluation.md` (evidence declaration, noise band, transcripts),
  `openspec/policies/agent-eval-and-harness.md`, `probes/eval/README.md`.
- Tests: at `tests/checks/eval/`.
- 明确不做：不改 `packages/bizsim-pack/src/`、不改 `vendor/dsh/`、不加第 33 道门禁、不新增台账、
  不做异厂商盲评/LLM judge（R-054）、不把 `repeat` 提到 5+、不把声明变成阻塞门禁、
  不做「考场词」禁令、不做 A/B/C 文档消融。

## Capabilities

### New Capabilities

- none: repo governance and test tooling only; no shipped product capability changes.

### Modified Capabilities

- none: `skip_specs: true`.

## Impact

- Owner files: `probes/eval/{stats,run}.ts`, `probes/eval/README.md`,
  `docs/engineering/evaluation.md`, `openspec/policies/agent-eval-and-harness.md`, and the two eval
  suites.
- Compatibility: a compare report without `n`/`passedCount` is inconclusive (exit 3) rather than
  blocked; a core flip at n=3 no longer blocks; `--compare` gains exit code 3.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm probe:eval -- --self-check`,
  `pnpm openspec:check`, `pnpm test:spec`.

## Decomposition

- source_issue: `2026-12-23-probabilistic-track-evidence`
- change_count: 1
- this_change: probabilistic-track-evidence
- carried_issues: none
- why_this_many: one `skip_specs: true` change over the eval report's credibility (transcripts,
  the noise band) and the declaration requirement
- not_split_because: transcript retention and the inconclusive band are both "what count would a
  re-audit see?" — splitting them leaves one half of the same report claim
- landing_order: 1/1

## Change Focus

- primary owner: `probes/eval/stats.ts`
- seam: tooling
- bounded question: can an eval report say what it cannot prove — no transcript after a failure, no
  noise band on three trials, no evidence line for a prompt edit?
- adjacent contracts: R-054 (n=1 ship gate, same-family judge), `CHARTER.md` §14, T-023 (L4 human)
- evidence seam: `probes/eval/stats.ts` unit tests + a live-run report field
- not in scope: product code, vendor, judge implementation, benchmark vendors
- triggered policies: `openspec/policies/agent-eval-and-harness.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract
- single home: `probes/eval/stats.ts`
- discovery entry: `pnpm probe:eval -- --compare <base> <cand>`
- earliest capture layer: the eval report (`probes/eval/run.ts`) and its comparison (`--compare`)
