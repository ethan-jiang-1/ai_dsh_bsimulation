# Proposal: projection-decision-authority

## Why

Four cards, one rule: **the projection re-derives the writer's acceptance conditions instead of asking the writer.**

- BUG-353: on the candidates route the writer records `candidate_disposition` only at `validated`
  (`ledger.mjs::assertDispositionPhase`); at `reviewed` the projection still offers H2.
- BUG-337: the writer refuses every decision on a `superseded` run; the terminal gate in
  `projection.mjs::pendingHitl` only knew `blocked`, so a superseded run projects `frame_run`
  and `process.refusals` asks for a disposition that was already recorded.
- BUG-355: `bsim block` writes a `pending` FEEDBACK request; `appendDecision` never closes it,
  so `bsim status` keeps demanding a disposition the ledger already holds.
- BUG-354: the consistency probe encodes the same mistake as an oracle (`hitlIsTerminal` knows
  only `blocked`), so it passes both real defects and fails a legitimate legacy run.

The rule already has one owner — `appendDecision`'s gate order (closed → superseded → blocked →
`DECISION_PHASES` → `assertDispositionPhase`). Three readers copied parts of it, each copy missing a
different clause. Every prior fix in this family (BUG-306/309/311/313/329/333) patched one branch,
which is why the same class keeps returning.

## 可观察断言

- 入口: `/bizsim/projection?run=<decision_review run at reviewed, review_route=candidates>` and
  `bsim status <run>` after `block` → `block_disposition block` → `block_disposition resume`.
- 看到: the projection offers no H2 at `reviewed` (the CLI refuses it with rc=2), a superseded run
  projects no answerable decision and no block request, and `bsim status` stops asking for a
  disposition once one is recorded.
- 反例: restore the phase ladder in `pendingHitl` (drop `decisionRejection`); all three named cases in
  `tests/lib/cockpit/cockpit-blocked.spec.mjs` go red, and the probe case in
  `tests/lib/cockpit/consistency-oracle.spec.mjs` goes red on the superseded fixture.

## What Changes

- `ledger.mjs` exports **one** predicate, `decisionRejection(runDir, state, type, option)`, holding
  the gate order that `appendDecision` currently applies inline. `appendDecision` throws its message.
- `projection.mjs::pendingHitl` offers a type only when **some** of its options is accepted, and
  `refusal()` reports only requests the ledger has not resolved. The phase ladder and the
  `status === 'blocked'` special case are deleted.
- `appendDecision` closes the pending `human_decision` FEEDBACK row when it records a
  `block_disposition` (the request's own writer answers it).
- `probes/e2e/consistency.mjs` asks the same predicate; its `hitlIsTerminal` whitelist and its
  "legacy is never answerable" branch are deleted.
- 明确不做: authorization on `/bizsim/*` (BUG-339), artifact-read degradation (BUG-351), the accepted
  run-root set (the open issue). None of them is the writer-agreement rule.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: the pending decision a projection reports must be one the state writer would
  accept at the current phase and status; a refused type/window is never offered; reported refusals
  name only unresolved requests.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`,
  `probes/e2e/consistency.mjs`.
- Compatibility: `bsim decide` keeps every acceptance and refusal it has today (the predicate is the
  same gate order); the projection loses hitl values it should never have offered and gains none.
  `errors[]` behaviour is unchanged.
- Acceptance: the three cockpit-blocked cases, the two oracle cases, and the boundary cases
  (finalize-route H2 at reviewed, non-block pending feedback) stay green. The blocked retry-cap
  refusal was **red** before this change (`cockpit.e2e.mjs`); it is green after.

## Decomposition

- source_issue: `BUG-353-projection-offers-h2-before-validated`
- change_count: 1
- this_change: projection-decision-authority
- carried_issues: `BUG-337-superseded-run-projected-as-pending-hitl`, `BUG-355-block-disposition-never-clears-feedback-request`, `BUG-354-consistency-probe-misses-terminal-and-legacy`
- why_this_many: one contract — "the projection may only offer what the writer accepts"; four cards, one landing.
- not_split_because: all four consume the same acceptance predicate, and the probe is its checker; splitting would let the reader and the oracle drift again.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ledger.mjs`
- seam: protocol
- bounded question: can the writer accept this decision (type, option) in this state?
- adjacent contracts: `/bizsim/*` authorization (BUG-339), artifact degradation (BUG-351), accepted run roots (issue 2026-12-02-cockpit-route-run-root-set-contract)
- evidence seam: `tests/lib/cockpit/cockpit-blocked.spec.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`
- not in scope: read-route authorization, root set, degradation matrix
- triggered policies: none

## Approval

- none: not a protected surface — a contract-class fix that restores an existing rule

## Routing

- class: contract
- single home: `ledger.mjs::decisionRejection`
- discovery entry: `cockpit/projection` requirement "Single host projection store stays read-only and race-safe"
- earliest capture layer: `tests/lib/cockpit/cockpit-blocked.spec.mjs` (in-process, no spawn)
