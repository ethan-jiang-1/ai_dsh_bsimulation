# Issue: Make the failure and rerun surface real

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness treated a true blocker as a routed state, not a chat apology:
`blocked`/`superseded` were reachable, a hard stop returned to the legal human
node, and a rerun archived the prior iteration before incrementing. The current
repo has `blocked` and `superseded` in the status enum but no command writes
them; `state.iteration` is dead; the playbook is a happy path; `FEEDBACK.md`
records feedback but has no routing table.

Expected: an agent can record a block or pause without faking progress; only a
human decision clears it; a rerun increments the material iteration and
invalidates prior evidence; the playbook has a failure-route and rerun table.

## 当前情况

- `packages/bizsim-pack/src/lib/state.mjs` declares `blocked`/`superseded`;
  `docs/design/50-run-state.md` says they are reserved and no command writes
  them.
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
- The original's governance report identifies this as high severity: a true
  blocker currently forces either a forbidden mid-phase ask or faked progress.

## 未决问题

- Block command shape: `bsim block <run> --reason <text>` sets `status=blocked`
  and records a decision/feedback row; a human `bsim decide` clears it. Should
  the agent be allowed to set `blocked`, or only request a block and wait for a
  human? The former is honest; the latter avoids agent self-declaration.
- Superseded: only a human route should set it (close/cancel). Do not let an
  agent self-supersede.
- Rerun: `bsim rerun <run>` increments `iteration`, archives the prior
  ASSESSMENT/candidates, and keeps the same question/context. A changed question
  is a new run; a changed context is a new project. The routing table should say
  which is which.
- Failure playbook: one table of `failed gate -> owning artifact -> command`,
  and one table of `H0/H1/H2 option -> phase -> cost`. Keep one playbook, not 17.

## 下一步

One `run-protocol` change plus a docs/playbook update. Red tests:

- `bsim block` writes `blocked` and a reason; `advance` refuses while blocked;
  only a human decision clears it;
- `bsim rerun` increments `iteration` and invalidates prior evidence;
- a failed gate's error names the owning artifact and the next command;
- the playbook has the two tables and the hard-stop route.

## 方案与取舍

- Do not copy the old 17 playbooks or the `NEXT <JSON>` router. Two tables and
  one honest status path are enough.
- Do not add a second event log; the decision row + `logs/checks.md` are the
  existing carriers.
- `blocked` is not a business decision; it is a control state. The human decision
  that clears it is the business decision.
- A rerun is material, not an expression polish; the iteration/digest fields from
  the artifact-binding issue make the invalidation visible.

## 验收标准

- `bsim block` records `blocked`, the reason, and the phase; `advance` refuses
  until a human decision clears it.
- `bsim rerun` increments `iteration`, archives or invalidates prior
  ASSESSMENT/candidates/PEV, and keeps the same question/context.
- A command on a blocked run names the block and the clearing decision.
- The playbook has a failure-repair table and an H0/H1/H2 route table; a failed
  gate names the next command.
- `FEEDBACK.md` links each material feedback item to a route (polish/rerun/new
  run/new project/human decision).
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: 2026-10-22-failure-and-rerun-surface
- why_this_many: block/pause, rerun, and the repair tables are one failure
  surface; the docs are the same contract's operator view
- not_split_because: a block command without a playbook leaves the agent blind;
  a playbook without a rerun command is prose
- landing_order: 1/1

## 落地关联

- change: none yet
