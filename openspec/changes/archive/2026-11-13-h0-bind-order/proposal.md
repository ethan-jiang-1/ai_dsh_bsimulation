> **Archive status: amended** — the live bind was tool-call seq 130 with `--id`; the evidence class is accepted-contract consistency + controlled observation. The cwd-before-bind order and the unchanged attach proof stand.

# Proposal: h0-bind-order

## Why

The `start` skill creates the case at H0 and then runs `bsim session
<workspace>/runs/case-<slug> --id "$DSH_SESSION_ID"` while the session cwd is
still the project workspace. In a fresh session there is no
`working-directory/change`, and `attachSession` requires
`summary.workingDirectory === run`; the prescribed command therefore fails:

```text
bsim: session ... has no working-directory/change; it is not yet bound to .../runs/case-...
```

Observed live: the model had to read `trace.mjs`, discover the
`working_directory` tool, cd into the case, and rerun `bsim session`. A weaker
model following the skill literally stops after `bsim init` with an unbound
`intake` case. Defect:
[`BUG-014-h0-bind-needs-working-directory`](../../../../_backlog/_archive/bugs/BUG-014-h0-bind-needs-working-directory.md)
(P1).

## What Changes

- `start` skill step 6 sets the session working directory to the new run with
  the DSH `working_directory` tool **before** `bsim session`; that emits the
  `working-directory/change` the trace/publish gates require.
- The bind command is changed to work from that directory (`bsim session <run>`
  or `./bin/bsim session .`).
- A skill contract test asserts the working-directory step precedes the bind.
- 明确不做：relaxing `attachSession`'s working-directory proof; changing the
  client bind predicate; a new state field; moving creation out of H0.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the H0 creation order.

### Modified Capabilities

- `run-protocol`: `H0 creates the case from the BP it read` also requires the
  Lead to set the session working directory to the run before recording the
  creating session.

## Impact

- Owner files: `presets/lead/skills/start/SKILL.md`,
  `tests/lib/cockpit/run-settings.test.mjs`, `docs/decisions.md`.
- Compatibility: the run's state/frame/session shape is unchanged; the proof in
  `attachSession` is unchanged. The session working directory becomes the run
  before the bind, which is also what the trace/publish gates expect.
- Acceptance: skill contract test + `pnpm test` / `pnpm verify:fast`; a fresh
  session can follow the skill without reading source. The post-fix live rerun
  passed: the Lead set the working directory before the bind and the case
  (`case-alpine-robotics-de`) reached `framed` with a session id, as recorded on
  the bug card.

## Decomposition

- source_issue: `BUG-014-h0-bind-needs-working-directory`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one missing step in the H0 creation order.
- not_split_because: the cwd change and the bind are one sequence; the client
  bind predicate is unchanged.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `run-protocol` (H0 creation order) + the `start` skill
- seam: protocol
- bounded question: How does the creating session prove it is the run's driver
  before `state.session_id` exists?
- adjacent contracts: D119 creating-session binding; D122 ownership guard;
  trace/publish working-directory proof.
- evidence seam: the live session log's failed bind + workaround; a skill
  contract test.
- not in scope: changing `attachSession`; a second binding field; a host route.
- triggered policies: none

## Approval

- approver: human:bowhead
- date: 2026-11-13
- decision: approved
- conditions: set the session working directory to the run before `bsim session`;
  keep the attach proof, client bind predicate, and state shape unchanged; no
  new file/field.
- decision_id: D124

## Routing

- class: protected
- single home: `start` skill H0 creation step
- discovery entry: H0 confirm / `bsim session`
- earliest capture layer: the Lead's creation turn
