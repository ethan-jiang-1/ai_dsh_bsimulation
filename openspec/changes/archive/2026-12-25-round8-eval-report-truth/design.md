# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1130` | `--compare` on a report with no readable `cases` | Two malformed reports compare PASS, exit 0 | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `rejects unreadable eval report shapes instead of comparing them as an empty PASS` |
| `BUG-1131` | Candidate report has duplicate `caseId` rows | Last row wins in the Map; a 5/5→0/5 core flip compares PASS | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `rejects duplicate caseId rows before a last-row-wins compare can mask a regression` |
| `BUG-1132` | v4 `turn/end` with `reason.kind` error/aborted | Counted as completed; `aborted` stays 0 | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `counts v4 error and aborted turn/end as aborted and not completed` |
| `BUG-1133` | Two reports written by `--out` to one directory | Both use `transcripts/`; the later run overwrites the earlier transcript | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `scopes eval transcripts by report so same-directory reports cannot overwrite each other` |
| `BUG-1134` | Bedrock-style judge id `bedrock/anthropic.claude-…` | `normalizeModelFamily` returns `anthropic.claude`, same-family guard passes | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `rejects a Bedrock-style same-family judge id as same-family self-grading` |
| `BUG-1135` | Core 3/3→2/3 flip (exit 3) inspected via `--json` | Top-level `"ok": true`, no verdict field | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `reports an inconclusive eval compare verdict in JSON` |
| `BUG-1136` | `judge: { enabled: false }` | Rejected as an enabled uncalibrated judge | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `accepts a judge block that is explicitly disabled without demanding a model` |
| `BUG-1137` | Case ids `a b` and `a_b` | Both sanitize to `a_b-trial-1.jsonl`; second overwrites first | `tests/checks/eval/round8-eval-report-truth.test.ts` :: `names transcript files injectively so distinct case ids never collide` |

## Context

- Deterministic tooling plane: `probes/eval/stats.ts` (comparison/statistics) and `probes/eval/run.ts` (CLI + report/transcript writer).
- `classifyTurnEnd` in `packages/bizsim-pack/src/lib/session-log.ts` is the single owner of the v4 `turn/end` classification; `summarizeTrialUsage` must not own a second copy.
- Checked rejected: none: `pnpm openspec:rejected --domain eval` has no active route; eval comparison is tooling, not a protected seam.

## Goals / Non-Goals

- Fail closed on unreadable, empty, or duplicate-caseId eval reports while preserving the documented 0=pass / 1=blocked / 3=inconclusive contract.
- Make trial counts, transcript paths, and model family detection agree with their canonical owners.
- Non-goal: changing eval slices, live run path, or `vendor/dsh`.

## Decisions

- Add `verdict: 'pass' | 'blocked' | 'inconclusive'` to `EvalComparison`; keep `ok = !blockingRegression` for existing callers, and let `--json` carry the explicit verdict.
- Reject duplicate `caseId` rows and an empty `cases` list inside `compareEvalRuns` (blocked, named in `errors`); the CLI additionally reports an unreadable report as input error exit 2.
- `summarizeTrialUsage` delegates every `turn/end` / `turn/failed` / `turn/aborted` to `classifyTurnEnd`: completed → `turns`, otherwise → `aborted`.
- `normalizeModelFamily` strips Bedrock region and vendor namespaces (`us.anthropic.claude-…`, `bedrock/meta.llama…`) before family detection.
- `validateEvalManifest` treats `judge.enabled === false` as disabled; any other truthy judge block keeps the existing model+calibration requirements.
- Transcript directory = `<report dir>/<report stem>-transcripts`; filename = `<safe>-<sha256(caseId) first 8>-trial-<n>.jsonl` so distinct ids never collide.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `compareEvalRuns` report input | missing `cases` → blocked/exit 2 | non-array `cases`, row without `caseId` → exit 2 | reports without `n`/`passedCount` stay inconclusive | duplicate `caseId` → blocked | same | pure |
| `summarizeTrialUsage` turn-end | no `turn/end` → counts stay 0 | malformed reason object → classifyTurnEnd gives non-completed | legacy `turn/failed` / `turn/aborted` → aborted | v4 error/aborted → aborted | same | pure |
| `normalizeModelFamily` | empty → `unknown` | non-string → empty | `anthropic/claude-…` → anthropic | `bedrock/anthropic.claude-…` → anthropic | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `compareEvalRuns` | n/a (no filesystem read) | unreadable report file → exit 2, no PASS |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes conforming to the documented eval comparison contract)

## Risks / Trade-offs

- Stricter report input may reject old reports that omit `cases`; they were never valid comparison inputs.
- Changing transcript filenames invalidates only test expectations (two assertions), not a persisted public contract.

## Migration Plan

none
