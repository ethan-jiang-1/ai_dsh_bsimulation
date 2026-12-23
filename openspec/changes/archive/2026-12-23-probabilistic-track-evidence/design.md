# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` — R-054 (no n=1 ship gates; no same-family /
  uncalibrated LLM judge as a blocking gate; no parallel eval harness), R-053 (baseline honesty),
  R-052 (proof seam). `openspec/triggers.md` — T-023 (L4 human walkthrough) and T-027 (recorded
  tool-calling scenario) are adjacent but not fired.
- Plane: repo test tooling + docs. No product code, no model-visible asset.
- `probes/eval` already enforces `repeat >= 3`, exact `pass@k`/`pass^k`, No-op must fail + Gold must
  pass, over-refusal counter-examples, metamorphic variants and a fully deterministic oracle.
  What it did not have: any record after a failure, any uncertainty around a point estimate, and
  any evidence line for a prompt edit.

## Goals / Non-Goals

**Goals**

1. A failed trial leaves its raw transcript, referenced from the report.
2. A core pass-rate drop inside the noise band is reported as inconclusive — not blocking, not a pass.
3. `docs/engineering/evaluation.md` + the agent-eval policy state the minimum evidence declaration
   for a model-visible asset change (a record requirement).

**Non-Goals**

- No judge implementation, no cross-vendor blind judging (R-054).
- No `repeat >= 5` floor (the floor stays 3; more trials is how you leave the band).
- No blocking gate for prompt/skill edits (R-054 forbids an n=1 ship gate).
- No exam-word ban, no A/B/C doc ablation, no new gate, no new ledger.

## Decisions

1. **Retain failed transcripts only**, as JSONL under `<report dir>/transcripts/`. `runtime/` is
   gitignored and the report is the audit surface; all trials would be tens of MB per run for no
   audit value. The write happens before `mat.cleanup()` — cleanup deletes the trial dir and with
   it the session log, so this is the only copy left.
2. **The band is a one-sided Fisher exact test at alpha 0.05.** Baseline `M_old` cases are strict
   passes, so basePass = baseN; the candidate's `n` and `passedCount` come from the report. 3/3 →
   2/3 has p = 0.5 (inconclusive); 3/3 → 0/3 has p = 0.05 (still blocks); 5/5 → 0/5 has p = 0.004.
   Minefield hits and metamorphic divergence stay zero-tolerance — those are logical redlines, not
   statistics.
3. **Inconclusive is a verdict, not a pass.** `EvalComparison.inconclusiveFlips` records
   caseId/baselineRate/candidateRate/pValue; `--compare` prints INCONCLUSIVE and exits 3
   (0 = pass, 1 = blocked). Reports without counts (`n`/`passedCount`) cannot be judged and are
   inconclusive, never a pass.
4. **The summary carries its uncertainty**: `summarizeSliceTrials` adds a 95% Wilson interval
   (`passRateLow`/`passRateHigh`) beside the point estimate.
5. **The declaration is a record requirement, not a gate.** `docs/engineering/evaluation.md` says a
   model-visible asset change (presets/skills/scaffold touching the tool face or a process
   instruction) records the keyless self-check result plus either one credentialed slice result
   (`repeat >= 3`) or an explicit `未执行` with the reason. No code enforces it (R-054).

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `compareEvalRuns` band | a core flip with n and counts → Fisher p; p <= 0.05 blocks, else inconclusive | a report without `n`/`passedCount` → inconclusive (not a pass) | a pre-band report (no counts) → inconclusive, never blocked | first report carrying counts gets the band | n/a | n/a |
| `writeTrialTranscript` | only failed trials write; a passing trial writes nothing | a case id with separators is sanitised to `_` (still inside the dir) | n/a | n/a | n/a | n/a |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| (none: the eval tooling reads/writes only under the report dir) | n/a | n/a |

## Alternatives

- **Keep blocking on any core flip at n=3** — rejected: a single roll of the dice is not a verdict,
  and the reviewer cannot tell a sampling wobble from a regression.
- **Block on inconclusive too** — rejected: that is just the old semantics with a new name.
- **Raise `repeat` to 5+** — rejected: the floor is 3 by contract; the band tells the caller when to
  spend more trials.
- **Retain every trial's transcript** — rejected: tens of MB per run, no audit value for passes.
- **Make the evidence declaration a gate** — rejected by R-054 (n=1, credential-gated, keyless CI
  cannot see it).
- Promote to openspec/rejected/: no (this change adds a mechanism; it forbids no route)

## Risks / Trade-offs

- **The band could wave through a real regression at n=3.** Deliberate: at n=3 the data cannot
  distinguish. The comparison exits 3 (not 0) so it is never silently read as a pass.
- **Multiple comparisons.** Comparing 23 slices at alpha 0.05 inflates false positives slightly.
  The band only lowers false blocking, and the report shows per-slice p so the reader can judge.
- **A transcript is a full session log** — it is written under `runtime/` (gitignored) and only for
  failed trials.
- **A report from before this change has no counts** — its comparisons become inconclusive; that is
  the honest outcome for a report that cannot support a threshold.

## Migration Plan

- none: no run, profile, or spec identity moves. `asRunCase` reads the optional counts, so old
  reports still compare (as inconclusive).

## Open Questions

- none: the card's four open questions were decided in its `## 方案与取舍`.
