# Policy: agent evaluation and harness metabolism

> role: guidance only
> scope: OpenSpec change admission, test/eval design, and prompt/rule maintenance; not runtime authority

## Boundary

BizSim ships both deterministic `bsim` software and a stateful multi-role agent
system on DSH. Deterministic code gates (L0–L3) prove structure and contracts,
never model reasoning or side-effect discipline; an `n=1` manual probe never
proves production stability. Reuse `vendor/dsh` native primitives
(`dsh-sdk-client`, `dsh-session-snapshot`, `dsh-llm-replay`,
`dsh-agent-loop-testkit`, `dsh-client-test-runtime`, `dsh-session-stats`,
`dsh-sandbox-policy`, `dsh-workspace-changes`, `dsh-spill-policy`,
`dsh-compaction-tool-result-pruner`) rather than building parallel harnesses,
while keeping `vendor/dsh` read-only and absent from shipped
`packages/bizsim-pack/` code (`host-boundary`).

## Admission

1. **Agent behavior evaluation (L3.5 discipline).** Any harness or claim about
   model/prompt/skill behavior SHALL:
   - pin the triple (`model_snapshot_id` without floating `latest`, pack
     `behaviorDigest`/Git SHA, and eval-set SHA), disable cross-run response
     cache, and isolate each trial on a fresh read-only case snapshot;
   - self-check its oracle before trusting scores (no-op MUST fail; known gold
     MUST pass);
   - split positive target completion (`Rc`) from untouched-file collateral
     damage (`Mb = 0`), enforce zero-tolerance process Minefields (e.g.,
     pre-H2 `FINAL.md`, Validator reading `EXECUTE.md`, `publish` without
     `present`, protected-artifact edits), report `first-attempt` pass rate
     alongside final pass rate (piercing retry-masking), and verify
     execution-to-answer consistency (`ECG`);
   - run `repeat >= 3` for ship/upgrade claims, reporting `pass@k`, `pass^k`,
     token/step cost, and per-case conditional negative flips (`M_old = 1`,
     zero tolerance on core redlines);
   - keep with-key model evals outside blocking keyless PR gates (self-skip
     without key, aligned with DSH's with-key policy); never substitute an
     unconstrained LLM user simulator for deterministic HITL fixtures. In the
     eval harness those fixtures live in host-only `hitlAnswers`, never in the
     model-visible workspace (`human/ANSWERS.json`).
2. **Model-visible asset changes declare their evidence.** A change to
   `packages/bizsim-pack/{presets,skills,scaffold}/` that touches the tool face or a
   process instruction records, in its Delivery Record, the keyless
   `pnpm probe:eval -- --self-check` result and either one credentialed slice result
   (`repeat >= 3`) or an explicit `未执行` with the reason. This is a **declaration**
   requirement, not a blocking gate: `repeat < 3` and uncalibrated judges stay
   refused by the manifest, and a drop inside the noise band (`compareEvalRuns`
   Fisher exact p > 0.05) is *inconclusive*, never a pass.
3. **LLM-as-a-Judge restraint.** Rules expressible in `bsim check` or
   trajectory assertions SHALL stay in deterministic code. Any future LLM Judge
   SHALL use a pinned cross-family model (never same-family self-grading), keep
   asymmetric business penalties and thresholds in deterministic code (never in
   the judge prompt), report `TPR`/`TNR`/`Youden J` (falling back to human
   trace review when calibration fails), and never act as an uncalibrated
   blocking gate.
4. **Test and baseline honesty.** Changes SHALL NOT silently relax
   `coverage-baseline.json`, `mutants/baseline.json`, or
   `complexity-budget.json` inside unrelated feature diffs; any relaxation is
   protected and requires explicit justification and review. Test runners SHALL
   fail on `executed_tests == 0` and preserve `pipefail`. Reject flake-masking
   fixes (arbitrary sleeps, blind local retries, weakened assertions, blanket
   serialization). Track real defense effectiveness through defect escape-rate
   attribution rather than vanity line-coverage gains.
5. **Harness metabolism and Model Experience.** Keep root `AGENTS.md` lean
   (no duplicated linter/gate prose; embed remediation hints in gate errors).
   Every standing prompt/skill rule encodes a falsifiable model-weakness
   assumption: review model-visible edits (`presets/`, `skills/`, `scaffold/`)
   for `Model Experience`, `KV Cache effect` (preserve cacheable prefixes;
   prefer append-only dynamic context), and over-refusal counter-tests (safety
   wording must not suppress legal tool calls); stress-test and strip obsolete
   crutches on model upgrades (`Stress-test & Strip`) with real deletion rather
   than archived prompt residue.

## Anti-pattern

Shipping prompt/skill/model changes on `n=1` anecdotes or static byte diffs
alone; `0`-test green runs (`| tail`/`| head` masking exit codes); same-context
loosening of test/coverage/mutant baselines; same-family auto-review or
uncalibrated LLM judges as blocking gates; building custom sandboxes,
truncators, or session replayers where `vendor/dsh` already provides them.
