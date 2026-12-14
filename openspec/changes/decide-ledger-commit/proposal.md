# Proposal: decide-ledger-commit

## Why

`BUG-768`: `bsim decide` appends its row to `decisions/DECISIONS.md` before the
state commit, so a decide the command reports as failed is still honored by the
next `advance`, and `rerun` carries the row into the new iteration.

Two shapes were implemented and measured while the card was carried by
`lifecycle-transaction-integrity`, and **both are excluded**:

| shape | the four suites | `structure` | the card's compass-failure test |
|---|---|---|---|
| compass rendered after the commit (`mutateStateWithAudit` + `compassAfterAppend`) | pass | pass | **fail** — the row survives an underivable compass |
| `pendingFacts` (compass sees an in-memory row) | pass | **fail** — the `- Gate:` line disagrees | pass |

The reason is now located: `deriveCompass` renders `- Gate:` from
`reviewedGate(state, facts)`, so a compass derived with pending facts says what the
*next* route would gate, while a compass derived from the committed world says what
the *current* one does. `gates/structure.ts` compares that line literally.

## 可观察断言

- 入口: `bsim decide <case>` on a case whose `CURRENT.md` cannot be written, and on
  a case whose `frame/GOAL.md` is a directory (the compass cannot be derived).
- 看到: neither failure leaves a decision row or a state change; a successful decide
  leaves a compass whose `- Gate:` line matches what the review done so far gates for.
- 反例: restoring the append-before-commit order makes both red.

## What Changes

- One derivation: `deriveCompass(runDir, state, facts)` becomes the only place the
  compass is rendered, and the facts it takes include the row being committed.
- `appendDecision` computes its row, runs every validation, then commits state +
  ledger + compass in one transaction using that derivation.
- 明确不做：no new gate, no spec delta, no change to the ledger row format.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `tests/cli/commands.spec.ts`.
- Compatibility: a decide that used to half-apply now refuses.
- Acceptance: the new regression plus the four suites and `host-typed-tools`.

## Decomposition

- source_issue: `BUG-768-decide-partial-write`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one missing transaction.
- not_split_because: nothing else shares this derivation.
- landing_order: 6/6

## Change Focus

- primary owner: `src/lib/ledger.ts` `appendDecision` with `src/lib/state.ts`
- seam: state
- bounded question: how does a commit derive a compass that depends on the row it is committing?
- adjacent contracts: `run/protocol` (single state writer)
- evidence seam: the CLI handler over a real case with a fault-injected compass input
- not in scope: new gates, ledger format
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `src/lib/state.ts` `mutateStateWithAudit` (the one commit) + `navigation.ts` (the one derivation)
- discovery entry: `bsim decide`
- earliest capture layer: the in-process CLI handler
