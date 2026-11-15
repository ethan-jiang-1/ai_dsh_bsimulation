# Proposal: mutant-suite-preflight

## Why

Point a canonical mutant at a suite path that does not exist and run it:
`node checks/mutants/run.mjs --only M1` prints `mutants: 1/1 killed` /
`KILLED M1 ... (tests/.../does-not-exist.spec.mjs)` and exits 0. A missing suite
never ran, yet the baseline calls the strongest possible false green.

Contract: `checks/mutants/run.mjs` says each mutant runs against "the narrowest
suite that should notice it"; `KILLED` means that suite distinguished the
mutation. A suite that does not exist cannot notice anything.

Source card: [`BUG-082`](../../../_backlog/bugs/BUG-082-mutants-missing-suite-killed.md).

## 可观察断言

- 入口: `node checks/mutants/run.mjs --only M1` after changing M1's `suite` to a missing path.
- 看到: the runner exits non-zero before applying any mutation, names `M1` and the missing path, writes no report, and prints no `KILLED` row; a real survivor and a real kill keep their current rows.
- 反例: disable `suiteConfigErrors` so it returns `[]`; the new runner guard goes red with `0 !== 1`.

## What Changes

- `checks/mutants/run.mjs` validates every selected mutant suite as an existing
  regular file before the mutation loop and exits 2 with the mutant id and path
  on a miss; no report is written and no `KILLED` row is produced.
- `tests/checks/mutants.test.mjs` locks the config check, including a directory
  at the suite path and the real mutant list.
- `docs/testing.md` states that a missing/non-file mutant suite is a config
  error, not a survivor.
- 明确不做：classifying a suite that exists but crashes at startup, changing the
  report schema, `--list`, `--only`, or the dirty-tree refusal.

## Capabilities

### New Capabilities

- none: a mutation-runner guard; no product capability changes.

### Modified Capabilities

- none: the kill-rate baseline's meaning is unchanged; the missing-path case is
  now a config error.

## Impact

- Owner files: `checks/mutants/run.mjs`, `tests/checks/mutants.test.mjs`, `docs/testing.md`.
- Compatibility: a surviving mutant still reports `SURVIVED`, a real kill still
  reports `KILLED`, and `--list`/`--only`/the dirty-tree refusal are unchanged.
- Acceptance: the new config test is red under the disabled-preflight reverse
  patch and green after; `pnpm test:checks`, `pnpm test:mutants`, and
  `prove-red` for BUG-082.

## Decomposition

- source_issue: `BUG-082-mutants-missing-suite-killed`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one runner preflight and one kill-classification rule.
- not_split_because: the config check and the report are the same runner loop.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the mutant runner's preflight before `apply`
- seam: gate
- bounded question: Can a mutant be reported KILLED without its suite existing?
- adjacent contracts: `--only` selection, the dirty-tree refusal, the report shape, the kill-rate meaning.
- evidence seam: `tests/checks/mutants.test.mjs` config cases plus a real `--only` run.
- not in scope: startup-failure classification for an existing suite, report schema, `--list`.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `suiteConfigErrors` in `checks/mutants/run.mjs`
- discovery entry: `pnpm test:mutants` / `node checks/mutants/run.mjs --only <id>`
- earliest capture layer: the runner preflight before the first mutation
