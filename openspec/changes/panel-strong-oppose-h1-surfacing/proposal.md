# Proposal: panel-strong-oppose-h1-surfacing

## Why

`panel/PANEL.md` must leave the human an H1 route whenever any seat returns `strong_oppose`. The chairman check first collapses `oppose` and `strong_oppose` into one bucket and returns early when every seat lands in a single bucket, so a unanimous `strong_oppose` panel (or `oppose` + `strong_oppose`) skipped the H1 rule entirely and passed the panel gate (BUG-738). A mixed panel with the same missing options was correctly rejected.

## 可观察断言

- 入口: `bsim check <run> --gate panel` on a case whose `panel/PANEL.md` surfaces no H1 option (more evidence, rerun, or conditional progression).
- 看到: a unanimous `strong_oppose` panel and an `oppose` + `strong_oppose` panel both fail naming the missing H1 option; a unanimous panel without any `strong_oppose` still passes.
- 反例: restoring the early return makes the two failing cases pass again.

## What Changes

- The H1 obligation moves ahead of the bucket-shape branch in `checkChairConsistency`, so unanimity can no longer short-circuit it; the duplicate tail check is removed.
- The BUG-463 unanimity fixture now states an H1 route, since the spec always required one alongside a `strong_oppose`.
- 明确不做: no change to which consensus phrasing counts as split, no new option vocabulary, no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/panel.ts`, `tests/lib/gates/gates.spec.ts`
- Compatibility: panels with no `strong_oppose` keep their current verdict; a `strong_oppose` panel that already surfaces an option is unchanged; quick_review/stress_test routing is untouched.
- Acceptance: `tests/lib/gates/gates.spec.ts` (the named regression + the BUG-463 fixture), the gate/contract suites, `pnpm backlog:prove-red BUG-738`.

## Decomposition

- source_issue: `BUG-738-panel-gate-skips-strong-oppose-h1-check-when-unanimous`
- change_count: 1
- this_change: `panel-strong-oppose-h1-surfacing`
- carried_issues: none
- why_this_many: one rule (a blocking verdict owes an H1 route) and one owner (`gates/panel.ts`).
- not_split_because: the early return is the only mechanism; moving the check above it fixes every affected shape.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/panel.ts`
- seam: gate
- bounded question: does unanimity excuse a blocking verdict from the H1 obligation?
- adjacent contracts: `artifacts/expert-panel` chair rules, `run/gates` panel gate
- evidence seam: gate evaluation over real artifacts (`tests/lib/gates/gates.spec.ts`)
- not in scope: consensus phrasing rules, verdict schema, PEV interaction
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/panel.ts`
- discovery entry: `bsim check <run> --gate panel`
- earliest capture layer: gate evaluation (`tests/lib/gates/gates.spec.ts`)
