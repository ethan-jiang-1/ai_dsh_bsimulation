# Eval Probes (`show` surface)

DSH-native L3.5 BizSim multi-agent stage-slice evaluation harness over `@deepseek-ai/dsh-session-snapshot`, `@deepseek-ai/dsh-llm-replay`, real `web` profile composition, `bsim check`, and `trajectory-diagnose`.

| File | Purpose |
|---|---|
| `cases/` | Read-only tracked BizSim stage-slice fixtures (`case.json` + inputs / `human/ANSWERS.json`) |
| `fixtures.ts` | Slice loader, deterministic `evalSetSha`, workspace materializer, and `--self-check` Gold simulator |
| `oracle.ts` | `diffWorkspaceSnapshots` (`Rc`/`Mb=0`), zero-tolerance Minefields, Retry-Masking, ECG, `gradeTrial`, `selfCheckOracle` |
| `stats.ts` | Unbiased `passAtK`/`passPowK`, RE-04 triple manifest guard, `summarizeTrialUsage`, `compareEvalRuns` |
| `run.ts` | CLI runner: `--list`, `--self-check` (keyless), `--compare`, and credentialed DSH Web-host runner (graceful `SKIP` when key absent) |

```sh
pnpm probe:eval -- --list
pnpm probe:eval -- --self-check
pnpm probe:eval -- --self-check --self-check-timeout 120000   # budget in ms; default 240000
pnpm probe:eval                         # skips exit 0 if uncredentialed
```

`--self-check` isolates its own data plane: it points `DSH_HOME` at a temp home for the
slice loop and announces it on stderr (`[self-check] isolated DSH_HOME <path>`), so a
throwaway slice never reads the caller's session store. A run that exceeds its budget
prints `no verdict` and exits 1 instead of staying silent.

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
