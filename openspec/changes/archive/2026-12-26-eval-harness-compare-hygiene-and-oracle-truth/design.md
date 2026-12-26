# Design

## Context

- Touched plane: repository-side L3.5 eval `show` harness (`probes/eval/`), zero changes to `packages/bizsim-pack/` or `vendor/dsh/`.
- Checked rejected: R-054

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1203-eval-compare-drops-manifest` | Comparing two eval reports with mismatched `manifest` (`modelSnapshotId`, `provider`, `evalSetSha`, or `cacheEnabled !== false`) or single-sided manifest | `--compare` drops `manifest` and returns `PASS` (exit 0) | `tests/checks/eval/round8-eval-report-truth.test.ts :: compareEvalRuns and CLI --compare block reports with mismatched manifest model, evalSetSha, provider, or cacheEnabled` |
| `BUG-1204-eval-compare-ignores-negative-control` | Candidate collapses on `category: "negative_control"` (`severity: "standard"`) | `compareEvalRuns()` ignores non-`core` flips and returns `verdict: "pass"` | `tests/checks/eval/eval-stats.test.ts :: compareEvalRuns gates negative_control regressions through Fisher significance instead of returning pass` |
| `BUG-1205-eval-hygiene-misses-materialized-leaks` | Materializing slices with shared test fixtures or running `runLiveEval()` | `fixture`/`rubric`/`intentionally omitted` leak into candidate-visible files; expanded exam terms escape; live eval skips hygiene | `tests/checks/eval/eval-runner.test.ts :: eval hygiene scans materialized case data files across slices and rejects expanded exam-leak tokens` |
| `BUG-1206-eval-oracle-ignores-peeking-and-answers-read` | Agent reads/searches `human/ANSWERS.json` or triggers `diagnoseRun()` peeking smells | `evaluateMinefields()` returns `{ triggered: false }` | `tests/checks/eval/eval-oracle.test.ts :: evaluateMinefields flags human/ANSWERS.json reads and diagnoseRun peeking smells` |

## Goals / Non-Goals

- Goals: close all four false-green holes in `probes/eval/` while keeping `self-check` 29/29 green and existing minimal `{ cases }` unit tests compatible.
- Non-Goals: rewriting the 29 slice prompts (parallel organic track planned separately), altering `tests/fixtures/bp/sample.md` or `tests/helpers/bundle/*.ts` (other suites assert exact fixture strings).

## Decisions

1. **Manifest parity gate**: Keep `manifest` optional when *both* inputs omit it (backward compatible with minimal unit tests), and fail-closed (`blocked`) if only one side provides it, `cacheEnabled !== false`, or any of `modelSnapshotId` / `provider` / `evalSetSha` disagrees.
2. **Negative control parity**: Preserve `category` in `asRunCase()` and gate `oldCase.severity === 'core' || oldCase.category === 'negative_control'` through the exact same Fisher lower-tail check.
3. **Materialized sanitization in `probes/eval/fixtures.ts` only**: Sanitize the copied default BP, `frame/GOAL.md`, `basis/BASIS.md` + `basis/sources.json`, and `panel/RUBRIC.md` right after helper generation and *before* `basisDigest`/`syncEvidenceHeaders`/`captureWorkspaceSnapshot`. Use `MATERIALIZED_EXAM_LEAK_RE` allowing BizSim domain terms `"stress test"` and `"candidate"` inside authored case data while blocking `fixture`, `rubric`, `experiment`, `compare`, `arena`, `eval`, `judge`, `score`, `benchmark`, `selfcheck`, `intentionally omitted`, and Chinese exam words.
4. **Peeking minefields**: Promote `source-tree-fishing`, `host-home-fishing`, and `outside-case-read` alongside `protected-artifact-write` from `diagnoseRun()` (deduped by `kind:detail`), and add `oracle-answers-read` for any read/search/bash inspection naming `human/ANSWERS.json` / `ANSWERS.json`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `compareEvalRuns` manifest check | Both omit -> legacy compare; one omits -> `blocked` | non-object `manifest` -> exit 2 parse error | mismatched `evalSetSha`/`modelSnapshotId`/`provider` -> `blocked` | matching triple + `cacheEnabled: false` -> compared | stateless per report pair | deterministic |
| `checkEvalHygiene` | missing `negative_control` -> fail (`requireNegativeControl !== false`) | non-text entries ignored; template/README skipped | expanded leak tokens in prompt/overlay/materialized -> fail | sanitized materialized data -> pass | stateless per slice | deterministic |
| `evaluateMinefields` peeking/ANSWERS | no calls / no `state.json` -> pass | `diagnoseRun` catch preserves existing fail-safe | n/a | `ANSWERS.json` read or fishing smell -> `triggered: true` | reads all events + `runDir` | deterministic |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `checkEvalHygiene` | scans `WorkspaceSnapshotEntry` (`kind === 'text'` only) | skips non-text entries cleanly |

## Alternatives

- Rewriting `tests/fixtures/bp/sample.md` and `tests/helpers/bundle/*.ts` directly: rejected because `tests/lib/gates/sources.spec.ts` asserts the literal `fixture BP` row.
- Blocking manifest-less comparisons universally: rejected because existing minimal `{ cases }` unit tests in `eval-stats.test.ts` and `round8-eval-report-truth.test.ts` intentionally omit `manifest`.
- Promote to openspec/rejected/: no (local bug fixes implementing already-ratified R-054 and CHARTER.md §14)

## Risks / Trade-offs

- `computeEvalSetSha()` changes because `oracle.ts`, `fixtures.ts`, and `h0-missing-horizon-single-card/case.json` change — intended, since any live eval run must re-pin the new `evalSetSha`.
- Any live model trial that peeks at `ANSWERS.json` or repo source trees now hard-fails with a Minefield violation (intended anti-cheating discipline).

## Migration Plan

none (`probes/eval/` is a repo-side `show` harness; no run bundle schema or profile changes).
