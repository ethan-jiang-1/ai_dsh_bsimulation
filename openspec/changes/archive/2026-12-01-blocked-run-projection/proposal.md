# Proposal: blocked-run-projection

## Why

A run whose `state.json` records `status: blocked` was projected as a live H2. On
`runs/case-blocked` (phase `validated`, `active_decision DEC-003`, a human
`block_disposition = block`):

- the Cases card showed 已验证 and grouped it under 待你决定, with no 已阻塞 tag;
- the brief said `下一步: 待你决定：采纳决定` and rendered answer controls;
- `GET /bizsim/projection?run=…` returned `ask.hitl.type = "candidate_disposition"`,
  `refusals: []`;
- the CLI, on the same directory, refused the very decision the UI invited:
  `bsim: run is blocked; record block_disposition resume first` (rc 2, state unchanged).

The brief's existing copy for this state (`已阻塞，待人工复核`, `hitl.blocked`) was
reachable only through the exhausted-candidate-route branch, so a run blocked by a human
decision could never show it. The requirement this violates is the cockpit's HITL cue
contract: the Decision view presents the pending human ask — a terminal block is not one.

## 可观察断言

- 入口: the BizSim tab's Decision view and the Cases page, on a run whose `state.json`
  says `blocked`
- 看到: the card carries 已阻塞, the brief says 已阻塞，待人工复核 and offers no answer
  control or decision options
- 反例: drop the `status === 'blocked'` branch in `pendingHitl`; the regression
  `tests/lib/cockpit/cockpit-blocked.spec.mjs :: a terminally blocked run projects a
  blocked hitl and refuses answer controls` must go red

## What Changes

- `pendingHitl` checks `state.status === 'blocked'` before deriving the phase's pending
  checkpoint, and reports `type: 'blocked'` with the resume reason.
- `refusal()` carries the same reason, so the brief's process block names why the run
  cannot be answered.
- 明确不做: no new copy, no new state field, no CLI change — the client already renders
  `hitl.blocked`, and the CLI already refuses; only the projection disagreed.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: the behavior conforms to
  `cockpit/ui::Decision view and brief surface present evidence, countercase, and HITL cues`
  (`skip_specs: true`, `x-conforms-to` recorded)

## Impact

- Owner files: the projection reader and its regression (the implementation landed in
  commit `c44bdff3`; this change lands the record and evidence)
- Compatibility: none — no state schema, no artifact, no CLI contract change
- Acceptance: a blocked run is never offered an answer; an unblocked run at the same
  phase keeps its own decision

## Decomposition

- source_issue: `BUG-333-blocked-run-presented-as-answerable`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: one contract — the projection must not offer an action the writer refuses
- not_split_because: the hitl type and the refusal reason are one answer to "can this run
  be answered?", read by the card and the brief from the same projection
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/projection.mjs`
- seam: ui
- bounded question: can a terminally blocked run be offered a decision anywhere in the
  cockpit?
- adjacent contracts: `cases.mjs` consumes `pendingHitl` for the card tag; `process.mjs`
  already maps a blocked status onto the phase
- evidence seam: the projection reader over a blocked run, plus the journey radar's J2/J4
- not in scope: how a run becomes blocked (CLI already owns that)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/projection.mjs`
- discovery entry: the BizSim tab's Decision view on a blocked case
- earliest capture layer: in-process projection over a fixture run
