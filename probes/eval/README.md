# Eval Probes (`show` surface)

DSH-native L3.5 BizSim multi-agent stage-slice evaluation harness over `@deepseek-ai/dsh-session-snapshot`, `@deepseek-ai/dsh-llm-replay`, real `web` profile composition, `bsim check`, and `trajectory-diagnose`.

| File | Purpose |
|---|---|
| `cases/` | Read-only tracked legacy 29-slice fixtures (`case.json` + inputs; HITL answers are host-only `hitlAnswers`) |
| `cases-organic/` | Parallel natural-prompt `organic` slice fixtures (`explain_the_number`, unspoiled negative controls) |
| `fixtures.ts` | Legacy slice loader, deterministic `evalSetSha`, workspace materializer, and `--self-check` Gold simulator |
| `oracle.ts` | `diffWorkspaceSnapshots` (`Rc`/`Mb=0`), zero-tolerance Minefields, Retry-Masking, ECG, `gradeTrial`, `selfCheckOracle` |
| `organic.ts` | Track switcher (`legacy` / `organic`) with independent `evalSetSha`, `explain-the-number` oracle, and `gradeTrialForTrack` |
| `skill-read.ts` | Fail-closed live transcript verification for genuine `skill` / `SKILL.md` read events (ignores `skill-catalog`) |
| `stats.ts` | Unbiased `passAtK`/`passPowK`, RE-04 triple manifest guard, ITT vs per-protocol metrics, spread (`median`/`iqr`/`stability`), `limiter` attribution, `summarizeTrialUsage`, `manifestParityErrors`, `compareEvalRuns` |
| `blind-ab.ts` | Human pairwise blind A/B export bundle (`--export-blind-ab`), seeded deterministic randomization, `scanBlindBundleForLeaks`, external mode-`0600` answer key, and tamper-evident `recordBlindVerdict`/`verifyBlindVerdictLock` |
| `run.ts` | CLI runner: `--list`, `--self-check` (keyless, graceful abort watchdog), `--compare`, `--export-blind-ab`, `--track`, `--pack-dir`, `--variant`, `--ablate`, `--pilot`, per-trial crash isolation, and credentialed DSH Web-host runner (graceful `SKIP` when key absent) |

```sh
pnpm probe:eval -- --list
pnpm probe:eval -- --list --track organic
pnpm probe:eval -- --self-check
pnpm probe:eval -- --self-check --track organic
pnpm probe:eval -- --self-check --self-check-timeout 120000   # budget in ms; default 240000
pnpm probe:eval -- --compare <base.json> <cand.json>
pnpm probe:eval -- --export-blind-ab <first.json> <second.json> --blind-out <dir> [--key-out <path>] [--seed <n>]
pnpm probe:eval                         # skips exit 0 if uncredentialed
```

## Tracks, pilot mode, and crash-isolated reporting

- `--track legacy` (default) leaves `fixtures.ts`, `oracle.ts`, `cases/`, and the legacy `evalSetSha` unchanged. `--track organic` loads `cases-organic/` with an independent `evalSetSha`, natural operator prompts, unspoiled negative controls, and deterministic `explain-the-number` grading. `--compare` refuses cross-track or pilot-vs-full comparisons.
- `--pack-dir <dir>`, `--variant <name>`, `--ablate <list>`, and `--pilot` are recorded in the report manifest (`--ablate` is also passed to isolated trial env as `BIZSIM_EVAL_ABLATE`; `--pilot` marks `pilot: true`, reduces default slice selection to one slice per category, and permits `--repeat >= 1` while full runs still enforce `repeat >= 3`).
- Each trial runs inside a `try/catch` so a single crash never aborts the batch. Every slice and report records both `itt` (all scheduled trials in denominator; crashes count as failures) and `perProtocol` (completed non-crashed trials in denominator), cross-trial `spread` (`median`, `iqr`, `stability`: `stable` / `moderate` / `volatile`), and attribution-only `limiter` counts.
- Slices declaring `expectedSkills` verify genuine `skill` tool calls, `read` calls on `skills/<name>/SKILL.md`, or `user/message` `skill-invocation` events in the transcript; `skill-catalog` reminders, errored calls, or unresolved calls score `0` (fail closed).
- Deterministic HITL answers live only in `case.json#hitlAnswers`; the runner writes
  them to a `0600` file under the trial's host-only DSH home and passes its absolute
  path through the host row's `headlessAnswerFile` config. They are never
  materialized into the model-visible run workspace; hygiene rejects
  `initialFiles["human/ANSWERS.json"]` and any `validateHitlAnswers` case without
  `hitlAnswers`.

`--self-check` isolates its own data plane: it points `DSH_HOME` at a temp home for the
slice loop and announces it on stderr (`[self-check] isolated DSH_HOME <path>`), so a
throwaway slice never reads the caller's session store. A run that exceeds its budget
prints `no verdict` and exits 1 instead of staying silent.

## Oracle and gold authoring (WHAT, not HOW)

`--self-check` calibrates the oracle against each slice's gold; it does not by itself
prove that a legitimate product path can pass. Per-slice gold must be produced through
the same canonical product writer as a model path (for example `bsim panel tally
--write`), and the oracle must reuse the product contract/gate owner instead of
re-encoding its prose layout or pinning a basis row id / internal read path. See the
[evaluation contract](../../docs/engineering/evaluation.md#oracle-authoring-rules-what-not-how).
Legacy `fixtures.ts`, `oracle.ts` and `cases/` stay byte-identical for
`PINNED_LEGACY_SHA`; organic-track repairs belong in `organic.ts`.

A stage slice may end on a pending `ask_user_question`: organic slices with
`allowPendingAsk: true` stop polling at an unanswered ask (the last `tool/*`
event is an `ask_user_question` call without a result) and grade normally; the
ask itself is never a timeout. `organic-h0-missing-horizon` also asserts question
content with `requiredAskPatterns` instead of a hidden `hitlAnswers` id.

## Evidence kept, and the inconclusive band

Every live trial's raw events (passing and failing) are written as JSONL under
`<report dir>/transcripts/<caseId>-trial-<n>.jsonl`; the report row names the
relative `transcript` path. The trial directory (and its session log) is removed
by `mat.cleanup()`, so retaining all transcripts keeps both failure audits and
passing-trial leakage checks reproducible.

`compareEvalRuns` no longer lets an n=3 point estimate block on its own: a core
pass-rate drop whose one-sided Fisher exact p-value is above `SIGNAL_ALPHA`
(0.05) is an **inconclusive flip** — recorded, not blocking. A minefield hit and
a metamorphic divergence are still zero-tolerance. `--compare` prints
`INCONCLUSIVE` and exits 3 when only inconclusive flips remain (0 = pass,
1 = blocked); `summarizeSliceTrials` reports a 95% Wilson interval
(`passRateLow` / `passRateHigh`) beside each point estimate. Reports without
trial counts (`n` / `passedCount`) cannot be judged and are inconclusive.

An enabled LLM judge must pin its exact `modelSnapshotId`, declare its matching
`vendor` (different from the subject), set `blind: true` and `orderSwap: true`,
and be `calibrated: true`. The deterministic hygiene guard also rejects
`eval|test|judge|score|benchmark|candidate|selfcheck` and harness-specific path
tokens in model-visible prompts, session ids, overlay files, and workspace
paths; every suite keeps at least one unrelated `negative_control` slice.
