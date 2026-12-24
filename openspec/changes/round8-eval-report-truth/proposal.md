# Proposal: round8-eval-report-truth

## Why

Round 8 bug hunting (`BUG-1130..BUG-1137`) reproduced eight verified defects in the probabilistic eval track: the report comparator accepts unreadable/empty/duplicate report rows as PASS, folds v4 non-completed `turn/end` as completed, shares one transcripts directory between reports in the same folder, collides sanitized transcript filenames, misses Bedrock-style same-family judges, rejects an explicitly disabled judge, and emits `ok:true` for an INCONCLUSIVE verdict in JSON.

## 可观察断言

- 入口: `probes/eval/run.ts --compare` and its exported `compareEvalRuns` / `summarizeTrialUsage` / `validateEvalManifest` / `normalizeModelFamily` / `writeTrialTranscript` / `transcriptsDirFor`.
- 看到: malformed or duplicate eval reports fail closed (never PASS); trial counts follow the canonical `classifyTurnEnd`; two reports in one directory keep separate transcripts; a Bedrock `anthropic.claude…` judge is refused as same-family; an explicitly disabled judge is accepted; JSON carries an `inconclusive` verdict for exit 3.
- 反例: reverting any single fix turns its named test in `tests/checks/eval/round8-eval-report-truth.test.ts` red.

## What Changes

- `probes/eval/stats.ts`: validate duplicate caseIds and empty reports; add `verdict` to `EvalComparison`; use `classifyTurnEnd` in `summarizeTrialUsage`; normalize Bedrock/regional model ids; honour `judge.enabled: false`.
- `probes/eval/run.ts`: parse report input fail-closed (`parseEvalRunInput`); scope transcript dirs per report and make transcript filenames injective.
- `tests/checks/eval/round8-eval-report-truth.test.ts` + `tests/checks/README.md` map row.
- 明确不做：不改 `vendor/dsh/`，不改 eval case 语料（`probes/eval/cases/`），不改变 `--compare` 的 exit 0/1/3 语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none (eval comparison is repository tooling, not a shipped capability; `skip_specs: true`)

## Impact

- Owner files: `probes/eval/stats.ts`, `probes/eval/run.ts`, `tests/checks/eval/round8-eval-report-truth.test.ts`, `tests/checks/README.md`
- Compatibility: malformed/duplicate/empty report inputs now exit 2 (usage/input error) instead of 0/1; valid report comparisons and 0/1/3 exit codes unchanged.
- Acceptance: `tests/checks/eval/round8-eval-report-truth.test.ts`, `pnpm test:checks`, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1130-eval-compare-empty-reports-pass`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1131-eval-compare-duplicate-caseid-masks-flip`, `BUG-1132-eval-trial-usage-miscounts-v4-turn-end`, `BUG-1133-eval-transcripts-shared-dir-overwrite`, `BUG-1134-eval-bedrock-family-judge-bypass`, `BUG-1135-eval-compare-json-ok-true-inconclusive`, `BUG-1136-eval-judge-enabled-false-rejected`, `BUG-1137-eval-transcript-name-collision`
- why_this_many: All eight cards are one contract family — the eval report reader/comparator (`probes/eval/{stats,run}.ts`) must interpret reports, trial counts, transcripts and model ids by the same canonical rules on the comparison surface.
- not_split_because: One owner pair (`stats.ts` + `run.ts`), one comparison entry, one regression suite; splitting would repeat the same reads without a separate contract.
- landing_order: 1 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `probes/eval/stats.ts` and `probes/eval/run.ts`
- seam: tooling
- bounded question: Do eval report comparison, trial-count folding, transcript retention, and judge-family validation fail closed on malformed input while valid comparisons keep their 0/1/3 contract?
- adjacent contracts: `docs/engineering/evaluation.md`, `openspec/policies/agent-eval-and-harness.md`
- evidence seam: `tests/checks/eval/round8-eval-report-truth.test.ts`
- not in scope: `vendor/dsh/`, `probes/eval/cases/`, live eval run path
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-eval-report-truth/`
- discovery entry: `_backlog/bugs/BUG-1130..1137`
- earliest capture layer: in-process eval stats/runner checks (`tests/checks/eval/`)
