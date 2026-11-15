# Proposal: proof-seam-fence

## Why

`18cd741` moved `env.spec.mjs` from `tests/lib/core/` to `tests/cli/env.spec.mjs`.
The run-gates helper fence in `tests/contracts/spec-trace.spec.mjs` and
`checks/gates/openspec.mjs` still extracts only `tests/lib/**` paths, so a
`run-gates` proof can now point at this in-process helper suite and both the
test and `pnpm openspec:check` stay green. The same basename under `tests/cli`
is not automatically a public CLI seam: `calc.e2e.mjs` is an e2e seam, but
`env.spec.mjs` is an internal helper.

Contract: the fence's own list is "by name, not by directory" because the tree
regrouped once already; `openspec/AGENTS.md` says run-gates proofs and mutant
suites must target public gate/CLI suites, never an internal helper suite. A
proof at `tests/cli/env.spec.mjs` violates that rule.

Source card: [`BUG-081`](../../../_backlog/bugs/BUG-081-spec-trace-helper-fence-after-move.md).

## 可观察断言

- 入口: `pnpm openspec:check` with a `docs/spec-trace.md` run-gates row at `tests/cli/env.spec.mjs`, and `node --test tests/contracts/spec-trace.spec.mjs`.
- 看到: the doctored row is rejected with the helper path; `tests/cli/calc.e2e.mjs` still passes; the original `tests/lib` cases still fail.
- 反例: restore the `tests/lib`-only path regex; the new fence test and the gate integration case go red.

## What Changes

- One exported `internalHelperSuites` helper extracts any `tests/**` suite path,
  matches the basename against the internal-helper set, and treats only
  `tests/cli/*.e2e.mjs` as the public CLI seam.
- `tests/contracts/spec-trace.spec.mjs` imports that helper instead of keeping a
  second copy; the gate and the test can no longer drift.
- `openspec/AGENTS.md` states the basename rule and the `tests/cli` e2e
  exception instead of the retired `tests/lib` prefix.
- 明确不做：changing the helper-suite membership, the lane grammar, or any
  existing trace row.

## Capabilities

### New Capabilities

- none: a dev-gate fix; no product capability changes.

### Modified Capabilities

- none: the proof-seam rule already exists; this restores its coverage.

## Impact

- Owner files: `checks/gates/openspec.mjs`, `tests/contracts/spec-trace.spec.mjs`, `openspec/AGENTS.md`.
- Compatibility: `tests/cli/calc.e2e.mjs`, `tests/lib` helper suites, and every
  current trace row keep their verdict.
- Acceptance: the new fence test (unit + gate integration) is red first;
  `pnpm openspec:check`, `pnpm test:spec`, and `prove-red` for BUG-081.

## Decomposition

- source_issue: `BUG-081-spec-trace-helper-fence-after-move`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one proof-seam predicate and one owner helper.
- not_split_because: the test and the gate must apply the same basename rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `internalHelperSuites` in `checks/gates/openspec.mjs`
- seam: gate
- bounded question: Which `tests/**` paths count as an internal helper suite for a run-gates proof?
- adjacent contracts: `INTERNAL_HELPER_SUITES` membership, the mutant suite check, the lane grammar.
- evidence seam: `tests/contracts/spec-trace.spec.mjs` unit cases plus `seamProofErrors` on a temporary trace.
- not in scope: adding or removing helper-suite names, changing actual trace rows, changing lane assignment.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `internalHelperSuites` in `checks/gates/openspec.mjs`
- discovery entry: `pnpm openspec:check` and `node --test tests/contracts/spec-trace.spec.mjs`
- earliest capture layer: the shared proof-seam predicate
