# Proposal: eval-probe-isolation

## Why

`pnpm probe:eval -- --self-check` is the repo's only keyless eval entry: it calibrates
the 19 Gold/No-op slices and runs the DSH replay smoke with no credentials. On
2026-12-01 it stopped producing a verdict — five minutes of silence, twice — after
being green 30 hours earlier (`runtime/logs/eval-self-check-final.log`).

The cause was ambient state, not the slices. `runSelfCheck()` grades slices in the
caller's environment, and on a developer machine `DSH_HOME` is the daily home. A gate
inside the gold path resolves `state.session_id` against that home, so it walked every
session there and decompressed each log whole: a CPU profile put 38% of samples in
`session-log` `feed()` and 23% in zlib, and an instrumented `fs.readFileSync` showed
single reads of 4.2 MB logs from the daily store. A throwaway slice was reading another
user's session history.

## 可观察断言

- 入口: `pnpm probe:eval -- --self-check`
- 看到: the run announces `[self-check] isolated DSH_HOME <tmp>` and reaches
  `self-check PASS: 19 slices … replay=dsh-sdk-replay` in seconds, whatever the
  caller's `DSH_HOME` contains
- 反例: remove the isolation in `runSelfCheck` and the keyless entry either hangs on a
  populated ambient home or stops announcing the home it used; the regression
  `tests/checks/probes/eval-self-check.test.mjs` must go red

## What Changes

- `runSelfCheck()` points `DSH_HOME` at its own `mkdtemp` home for the slice loop and
  restores the caller's value afterwards; the temp home is removed.
- The self-check writes staged progress to stderr (slices, oracle, replay), so a stuck
  run names the step it reached instead of staying silent; stdout keeps its single
  PASS line and `--json` payload.
- `--self-check-timeout` (default 240 s) turns a run that never returns into a loud
  `no verdict` and exit 1.
- `tools/dev/run-silent.sh` gains `--timeout <seconds>` / `RUN_SILENT_TIMEOUT` (exit
  124), because macOS ships no `timeout(1)` and a hung command produces no verdict at all.
- 明确不做: the product-side unbounded scan this exposed (session lookup costs scale
  with the whole home) is its own contract and lands through BUG-335.

## Capabilities

### New Capabilities

- none: a dev probe is not a product capability

### Modified Capabilities

- none: no shipped behavior changes; `skip_specs: true` (tooling + tests only)

## Impact

- Owner files: `probes/eval/run.mjs`, `tools/dev/run-silent.sh`,
  `tests/checks/probes/eval-self-check.test.mjs`
- Compatibility: none — dev-only probes; no pack surface, no shipped CLI, no profile
- Acceptance: the keyless entry passes in seconds under a poisoned ambient home, and
  the regression locks both the verdict and the isolation

## Decomposition

- source_issue: `BUG-334-eval-self-check-hangs`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: one contract — a keyless probe must not read the caller's session store
- not_split_because: the isolation, the watchdog, and the progress line are one behavior
  (a keyless run always reaches a verdict that names where it got to); the product-side
  scan cost is a different contract (BUG-335)
- landing_order: 1/1

## Change Focus

- primary owner: `probes/eval/run.mjs`
- seam: gate
- bounded question: can the keyless eval self-check reach a verdict without reading the
  caller's `DSH_HOME`?
- adjacent contracts: the DSH replay smoke's own isolated home; `run-silent`'s exit codes
- evidence seam: the keyless entry itself plus a regression that poisons the ambient home
- not in scope: product session-lookup cost (BUG-335)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval/run.mjs`
- discovery entry: `pnpm probe:eval -- --self-check`
- earliest capture layer: keyless probe (no credentials, no model)
