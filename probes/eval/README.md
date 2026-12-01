# Eval Probes (`show` surface)

DSH-native L3.5 BizSim multi-agent stage-slice evaluation harness over `@deepseek-ai/dsh-sdk-client`, `@deepseek-ai/dsh-session-snapshot`, `@deepseek-ai/dsh-llm-replay`, `bsim check`, and `trajectory-diagnose`.

| File | Purpose |
|---|---|
| `cases/` | Read-only tracked BizSim stage-slice fixtures (`case.json` + inputs / `human/ANSWERS.json`) |
| `fixtures.mjs` | Slice loader, deterministic `evalSetSha`, workspace materializer, and `--self-check` Gold simulator |
| `oracle.mjs` | `diffWorkspaceSnapshots` (`Rc`/`Mb=0`), zero-tolerance Minefields, Retry-Masking, ECG, `gradeTrial`, `selfCheckOracle` |
| `stats.mjs` | Unbiased `passAtK`/`passPowK`, RE-04 triple manifest guard, `summarizeTrialUsage`, `compareEvalRuns` |
| `run.mjs` | CLI runner: `--list`, `--self-check` (keyless), `--compare`, and credentialed `DeepSeekHarness` runner (graceful `SKIP` when key absent) |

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
