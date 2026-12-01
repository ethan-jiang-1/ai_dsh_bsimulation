# Proposal: eval-isolation-observes-store

## Why

The regression that landed with BUG-334 was supposed to observe "the keyless
self-check never reads the caller's session store", but its poison is
`Buffer.alloc(8 MB, 0x28)` — not a zstd frame (`28 B5 2F FD` vs `28 28 28 28`), so
`scanFrames` returns null and the parser skips the candidate for free: the cost the
test claims to measure never happens (6.9 s against a 120 s bound, ~17x headroom),
and the only assertion that can go red is the announcement string. That is the
`bug-fix` anti-pattern "the test asserts the implementation" (BUG-336).

The card's proposed repair — valid zstd logs plus a tightened bound — does not
work either, and the measurement says why: after BUG-335's head read, one
`listChildSubagents` over 300 x 1 MB valid zstd logs costs **163 ms**, and
`describeSessionLookup` 0.9 ms. No practical time bound separates an isolated run
from a non-isolated one.

## 可观察断言

- 入口: `probes/eval/run.mjs --self-check` with the ambient `DSH_HOME` pointing at a
  store whose `sessions` root cannot be read
- 看到: the self-check still reaches PASS (`19 slices`) because it isolated the home
  before the first slice
- 反例: remove `process.env.DSH_HOME = isolatedHome`; the named regression goes red —
  the run dies on `EACCES` in `describeSessionLookup` instead of reaching a verdict

## What Changes

- The poison becomes a **sealed store**: a plausible session log inside a `sessions`
  root whose mode is `000`, so any read fails loudly and instantly.
- The announcement assertion is deleted; the time bound stays as a budget cap, not as
  the discriminator.
- 明确不做: no change to the probe's isolation code, no new flag, no timing threshold
  tuned to this machine's history.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: test-only repair (`skip_specs: true`); the isolation behavior itself is
  BUG-334's landed fix and is not re-specified here.

## Impact

- Owner files: `tests/checks/eval/eval-self-check.test.mjs`
- Compatibility: none — one test file; no product surface changes
- Acceptance: the named regression passes on the shipped tree and goes red when the
  isolation assignment is removed

## Decomposition

- source_issue: `BUG-336-eval-isolation-regression-observes-announcement`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: one contract — the regression must observe the isolation, and one
  observation can only be chosen once
- not_split_because: the poison and the assertion are the same claim; splitting them
  would land a poison with no assertion or an assertion with no poison
- landing_order: 1/1

## Change Focus

- primary owner: `tests/checks/eval/eval-self-check.test.mjs`
- seam: gate
- bounded question: does the named regression fail when the self-check stops isolating
  its home?
- adjacent contracts: BUG-334's isolation (landed), BUG-335's head read (makes cost a
  non-discriminator)
- evidence seam: the test process with a sealed ambient home
- not in scope: the probe's isolation implementation, timing budgets, Windows (its
  canary does not run this lane)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/checks/eval/eval-self-check.test.mjs`
- discovery entry: `node probes/eval/run.mjs --self-check` against a sealed home
- earliest capture layer: the test's own child process
