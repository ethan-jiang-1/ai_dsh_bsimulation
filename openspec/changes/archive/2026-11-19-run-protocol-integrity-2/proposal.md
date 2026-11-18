# Proposal: run-protocol-integrity-2

## Why

Three run moves are decided on facts that no longer hold when they are written:

- `advance` reads the state, validates the transition, and runs the gates, then waits for
  the case lock and `mutateState` re-reads the state but applies `draft.phase = target`
  unconditionally. A writer that moved the run while the advance waited is overwritten,
  even backwards (BUG-165).
- `rerun` archives the evidence and resets `basis_digest`/`active_candidate`/
  `active_decision`, but not `comparison_round`; the old round still arms the PEV set flow
  and `comparisonSet` reads the archived iteration's select row (BUG-166).
- `candidate_selection --candidate X` has no set guard: after an H1-confirmed set, one
  single selection replaces `active_candidate` outside the set and appends a second select
  row (BUG-167).

Cards: [`BUG-165`](../../../_backlog/bugs/BUG-165-advance-toctou-lock-stale.md) (primary,
P1), [`BUG-166`](../../../_backlog/bugs/BUG-166-rerun-stale-comparison-round.md),
[`BUG-167`](../../../_backlog/bugs/BUG-167-second-selection-replaces-set.md).

## 可观察断言

- 入口: `bsim advance`, `bsim rerun`, `bsim decide`, and the state/ledger modules.
- 看到: a parked advance refuses a run that moved and writes nothing; a rerun starts at
  `comparison_round: 0` and `comparisonSet` is null; a single selection outside the set is
  refused and appends no row.
- 反例: restore any one guard; its named regression goes red.

## What Changes

- `src/lib/state.mjs`: `mutateState` accepts an `expect` predicate; a false predicate
  refuses before any write.
- `scripts/bsim/commands/lifecycle.mjs`: `advance` expects the phase/revision it read.
- `scripts/bsim/commands/rerun.mjs`: archives `decisions/` with the iteration and resets
  `comparison_round`.
- `src/lib/ledger.mjs`: a single selection outside a confirmed set is refused.
- 明确不做：changing the phase graph, the retry cap, or the H1 set rule.

## Capabilities

### New Capabilities

- none: it repairs the write path of three existing transitions.

### Modified Capabilities

- `run-protocol`: an advance refuses a moved run; a rerun starts a fresh comparison round;
  a single selection cannot replace the confirmed set.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/{state,ledger}.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/{lifecycle,rerun}.mjs`,
  `tests/lib/run/{state,comparison-set,failure-rerun}.e2e.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: a single-writer advance, a first H1 set, and a run with no set behave as
  before; a rerun's prior decisions are available under `history/iter-<old>/decisions/`.
- Acceptance: the three regressions red before the change and green after; the run/test
  lanes, `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-165-advance-toctou-lock-stale`
- change_count: 1
- this_change: none
- carried_issues: `BUG-166-rerun-stale-comparison-round`,
  `BUG-167-second-selection-replaces-set`
- why_this_many: one "a move is decided against the state it writes" rule.
- not_split_because: all three write the same state/ledger after a read that can go stale.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the state write guard and the ledger's set guard
- seam: state
- bounded question: Does a move still hold when it is written?
- adjacent contracts: `withLock`/`mutateState`, the comparison round, the ledger rows.
- evidence seam: a parked advance against a lock holder; a rerun with a confirmed set; a
  stray single selection.
- not in scope: the phase graph, retry caps, or the set membership rule.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `state.mjs` (expect), `ledger.mjs` (set guard), `rerun.mjs` (ledger archive)
- discovery entry: `bsim advance|rerun|decide`
- earliest capture layer: the locked write
