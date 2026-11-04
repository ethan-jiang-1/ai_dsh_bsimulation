# Proposal: 2026-11-04-complexity-budget

## Why

The product has no complexity budget. Coverage says a line ran; it does not say
a function is still readable. A heuristic cyclomatic count over the shipped
`src` + `scripts` finds 470 functions, 95 at ≥10, 30 at ≥20, and 8 at ≥40. The
worst (`validateBrief`, 111) sits in a file with 100% line coverage, so the
coverage floor cannot see it.

Without a gate, every new branch makes the next function a little harder to
review, and the only record is a reviewer's fatigue.

## What Changes

- Add a `complexity` verify gate that computes each function's own-body
  cyclomatic complexity and compares it to a budget (`max: 40`).
- Add `checks/quality/complexity-budget.json` with an allowlist for the 8
  existing functions over the budget. A new function over budget fails; an
  allowlist entry that disappears, grows, or sits under the max fails.
- The keys are `path::function` (anonymous functions use
  `path::enclosing/anonymous#n`), so moving lines does not create false reds.
- `productFiles` moves to a shared module used by both `static-shapes` and
  `complexity`.
- 明确不做：a full CRAP metric (function-level coverage arrives with W5), a
  product refactor of the 8 debts (W4 pays the largest), ESLint, or a new
  dependency.

## Capabilities

### New Capabilities

- none: this is a repository gate.

### Modified Capabilities

- none: `skip_specs`; no observable product behavior changes.

## Impact

- Owner files: new `checks/gates/complexity.mjs`,
  `checks/gates/product-files.mjs`, `checks/quality/complexity-budget.json`,
  `tests/checks/complexity.test.mjs`, `checks/gates/index.mjs`,
  `checks/gates/static-shapes.mjs`, `checks/README.md`, `docs/decisions.md`.
- Compatibility: no product artifact or schema changes; `pnpm verify` gains one
  keyless gate (~0.1s on the current tree).
- Acceptance: the real tree first shows 8 over-budget functions (recorded), the
  allowlist makes it green, and a fixture over budget goes red.

## Decomposition

- source_issue: `2026-11-04-complexity-budget`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one gate, one budget file, one shared file-list helper, and
  its fixtures; the same acceptance surface, no behavior delta.
- not_split_because: the gate and its allowlist must land together; a gate
  without the allowlist is permanently red.
- landing_order: none

## Change Focus

- primary owner: `checks/gates/complexity.mjs`
- seam: gate
- bounded question: can a function's complexity stop growing without a full
  refactor of the existing debt?
- adjacent contracts: none product-facing; the 8 allowlisted functions stay
  behaviorally unchanged
- evidence seam: `tests/checks/complexity.test.mjs` + the first real run
- not in scope: paying the 8 debts, CRAP with coverage, ESLint, client files
- triggered policies: `openspec/policies/evidence-and-claims.md` (a new gate
  must prove it can go red), `openspec/policies/simple-reliable-control.md`
  (one gate, one allowlist)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/complexity.mjs` +
  `checks/quality/complexity-budget.json`
- discovery entry: `pnpm verify`; the budget file names each debt
- earliest capture layer: `tests/checks/complexity.test.mjs`
