# Issue: Make the failure and rerun surface real

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old Harness treated a true blocker as a routed state, not a chat apology:
`blocked`/`superseded` were reachable, a hard stop returned to the legal human
node, and a rerun archived the prior iteration before incrementing. The current
repo has `blocked` and `superseded` in the status enum but no command writes
them; `state.iteration` is dead; the playbook is a happy path; `FEEDBACK.md`
records feedback but has no routing table.

Expected: an agent can record a blocker without faking progress; **only a human
decision** sets `blocked` or `superseded`; a rerun increments the material
iteration, archives the prior evidence, and returns the run to `basis` for a new
authorization; the playbook has a failure-route and rerun table.

## 当前情况

- `packages/bizsim-pack/src/lib/state.mjs` declares `blocked`/`superseded`;
  `docs/design/50-run-state.md` says they are reserved and **no command writes
  them**, and “an agent must not self-declare a block or a supersession”.
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` only advances
  forward; there is no `bsim block`, `bsim pause`, or `bsim rerun`.
- `packages/bizsim-pack/src/lib/state.mjs` initializes `iteration: 0`; no command
  increments it, and `docs/design/70-feedback-and-traces.md` has no
  expression-vs-material routing.
- `docs/guides/61-run-playbook.md` is a happy path: no failed-gate repair, no
  per-H-node option table, no hard-stop route.
- `human/FEEDBACK.md` rows have a disposition but no route to rerun/new run.
- The old evidence is
  `<old-harness>/charter/WORKFLOW_NODES.md` (hard stops,
  legal H routing), `playbook/rerun-feedback.md` (same-bundle/new-bundle/new-
  project routing), and `ops/GATE_PROCEDURE.md` (repair table).
- The original’s governance report identifies this as high severity: a true
  blocker currently forces either a forbidden mid-phase ask or faked progress.

## 决议

**`bsim block` records a block *request*; a human `bsim decide --type
block_disposition` sets `blocked`, `superseded`, or `resume`. `bsim rerun`
increments the iteration, archives the prior evidence, and returns the run to
`basis` for a new authorization. One `run-protocol` change.**

Decisions:

- **Block authority:** the design doc’s “agent must not self-declare a block” is
  kept. `bsim block <run> --reason <text>` appends a `FEEDBACK.md` row with
  `route: human_decision` and a journal entry, and prints “block requested”; it
  does **not** change `status`. `bsim status` warns on a pending block request.
  A human records `block_disposition` with `block | resume | supersede`:
  - `block` sets `status=blocked`; `advance` refuses; only `block_disposition`
    is accepted while blocked;
  - `resume` clears it (`human_review_needed` at `reviewed`, else
    `draft_by_agent`);
  - `supersede` sets `status=superseded`; the run is terminal for advance and
    decisions, but no `closed` phase is faked.
- **Block phase:** `block_disposition` is allowed at any non-closed phase; the
  row records the phase. `supersede` is human-only; an agent cannot request it.
- **Rerun:** `bsim rerun <run> --reason <text>` is allowed at
  `simulated|reviewed|validated` and only on a non-legacy run (schema ≥ 4):
  - increments `iteration`;
  - archives `assessment/`, `candidates/`, `pev/`, `panel/`, `work/`,
    `scenarios/`, and `deliverables/` into `history/iter-<old>/`;
  - restores those directories from the pack templates;
  - sets `phase=basis`, `status=draft_by_agent`, `basis_digest=null`,
    `active_candidate=null`; keeps `input/` and `basis/` for editing;
  - writes a journal entry and a `logs/checks.md` row; the old evidence is not
    read by gates.
  A changed question is a **new run**; a changed context is a new run with a new
  BP hash. Neither is a rerun.
- **Rerun is a governed backward edge:** it is not available via `bsim advance`;
  `advance` keeps refusing illegal transitions. The rerun command performs the
  phase change, increments the revision, and writes the state atomically.
- **Authorization:** a rerun returns to `basis`; the old `basis_authorize` row is
  stale. The human edits the Basis if needed and records a new
  `basis_authorize` with the new digest (I3) before simulation.
- **Failure playbook:** one table `failed gate → owning artifact → command`, one
  table `H0/H1/H2 option → phase → cost`, and a rerun route. Keep one playbook,
  not 17. A failed gate’s error names the owning artifact and the next command.
- **Feedback route:** add a `route` column to `human/FEEDBACK.md` with
  `polish | rerun | new_run | new_project | human_decision`; `bsim feedback
  --route` validates. The route is a plan; it does not execute a rerun.
- **No second event log:** the decision row, `logs/checks.md`, and the journal
  are the carriers. `superseded`/`blocked` are statuses, not a new store.

## 方案与取舍

- Do not copy the old 17 playbooks or the `NEXT <JSON>` router. Two tables and
  one honest status path are enough.
- Do not add a second event log; the decision row + `logs/checks.md` are the
  existing carriers.
- `blocked` is not a business decision; it is a control state. The human decision
  that sets/clears it is the business decision. The agent records a request, not
  a self-declared status; this resolves the `docs/design/50` conflict without
  weakening the agent’s ability to report a blocker.
- `superseded` is human-only; an agent must not be able to abandon a run.
- A rerun is material, not an expression polish; the iteration/digest fields from
  I4 make the invalidation visible. Returning to `basis` is honest: a material
  change starts at the material basis, not at a stale simulation.
- `bsim pause` is rejected for v1: a pause is either a block request or a new
  run; a third command would add a state with no consumer.

## 未决问题

None blocking. The change design owns the exact archive directory list and the
`history/iter-<n>/` naming. The block authority and the rerun return-to-`basis`
are fixed.

## 下一步

One `run-protocol` change plus the playbook/docs update. Red tests first:

- `bsim block` appends a feedback/journal row and does **not** set `status`;
- a human `block_disposition --option block` sets `blocked`; `advance` refuses;
  a second `block_disposition --option resume` clears it;
- `supersede` is human-only and makes the run terminal for advance;
- `bsim rerun` increments `iteration`, archives the evidence, restores the
  templates, returns to `basis`, and clears `basis_digest`/`active_candidate`;
- old evidence in `history/` is not read by any gate;
- a failed gate names the owning artifact and the next command;
- the playbook has the two tables and the rerun route; a feedback row with an
  unknown route fails.

Update `docs/guides/61-run-playbook.md`, `docs/design/50-run-state.md` (the
reserved-status paragraph and the rerun edge), `docs/design/70` (route table),
`workspace/NODES.md`, and the `simulate`/`deliver` skills.

## 验收标准

- `bsim block` records a request without changing `status`; a human
  `block_disposition` sets/clears `blocked` or sets `superseded`.
- `advance` refuses while blocked and names the clearing decision; only
  `block_disposition` is accepted while blocked.
- `bsim rerun` increments `iteration`, archives `assessment/`, `candidates/`,
  `pev/`, `panel/`, `work/`, `scenarios/`, `deliverables/`, restores the
  templates, returns to `basis`, and clears `basis_digest`/`active_candidate`.
- A changed question/context is routed to a new run, not a rerun, in the playbook.
- The playbook has a failure-repair table, an H0/H1/H2 route table, and a rerun
  route; a failed gate names the next command.
- `FEEDBACK.md` has a route column and `bsim feedback --route` validates
  `polish | rerun | new_run | new_project | human_decision`.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  the block request, the refusal, the rerun, and the unknown route.

## 依赖与顺序

- Depends on: I4 (the evidence headers that make a rerun’s invalidation visible;
  the 4th schema version is the minimum for rerun).
- Unlocks: a run can fail honestly and restart at the material basis; I1’s
  continuation path gains the rerun branch.
- Must follow I4. A rerun before I4 increments a number no artifact reads.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

## Change map

- change_count: 1
- changes: 2026-10-22-failure-and-rerun-surface
- why_this_many: block/pause, rerun, and the repair tables are one failure
  surface; the docs are the same contract’s operator view
- not_split_because: a block command without a playbook leaves the agent blind;
  a playbook without a rerun command is prose
- landing_order: 1/1 (after I4)

## 落地关联

- change: `2026-10-22-failure-and-rerun-surface` (archived 2026-10-22)
