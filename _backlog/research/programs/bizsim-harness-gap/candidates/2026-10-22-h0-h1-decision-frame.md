# Issue: Make the human control path real: frame, authorize, review

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness made the human frame an input and the context authorization a
gate: a v2 `GOAL` (objective, intended outcome, success measures, fixed
constraints, flexible dimensions, decision preferences, decision owner), an H0
framing row, and an H1 authorization bound to the exact effective-context digest
before silent simulation. The current repo keeps the phase names but not the
control: `advance --to framed` has no gate, `advance --to simulated` computes
`basis_digest` with no human row, and a `review_route` row is not required before
leaving `reviewed`.

Expected: H0 writes one structured frame; a human authorization row binds the
Basis digest before simulation; `bsim advance` cannot leave `intake`, `basis`,
or `reviewed` without the matching decision; a Basis `constraint` /
`decision_preference` row resolves to the frame rather than free text.

## 当前情况

- `packages/bizsim-pack/workspace/templates/run/RUN.md` has decision question,
  decision owner, success measures, and non-goals, but no fixed constraints,
  decision preferences, risk posture, or intended outcome.
- `presets/lead/skills/intake/SKILL.md` extracts fixed constraints and decision
  owner, but nothing persists them as an authority.
- `packages/bizsim-pack/src/lib/check.mjs` `PHASE_GATES` has no gate for
  `framed`, `basis`, or leaving `reviewed`; only `final` requires H2.
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` computes
  `basis_digest` inside `advance --to simulated`; no human row carries it.
- `packages/bizsim-pack/src/lib/ledger.mjs` knows `frame_run` and
  `review_route`, but no gate requires them.
- `packages/bizsim-pack/src/lib/gates/basis.mjs` checks role non-empty, not that
  a `constraint` or `decision_preference` row resolves to a human-approved frame.
- The old evidence is `<old-harness>/charter/RUN_STATE_SCHEMA.md`
  (`purpose`, `GOAL`, `Decision Preferences`), `charter/WORKFLOW_NODES.md` H0/H1,
  and the archived blueprint §1.1/§4.7 which says to retain GOAL fields as H0
  frame fields but merge H1 authorization into H0.

## 未决问题

- Frame carrier: extend `RUN.md`, or a new `frame/GOAL.md` with a schema and a
  digest? The latter gives a stable authority reference for Basis rows.
- Pre-simulation authorization: a new `basis_authorize` row at `basis` (carrying
  `basis_digest`) or an H1 `authorize_run` row? The blueprint merged H1 into H0,
  but H0 happens before the Basis exists; a second row at `basis` is the honest
  minimum.
- Does a `quick_review` need a separate basis authorization, or is the same row
  enough with a lighter gate?
- How strict should the Basis binding be? An exact normalized statement is
  strong but brittle; an id reference (`frame/fixed_constraints#FC-1`) is more
  mechanical.
- Where does the digest live in the decision row? The current `DECISIONS.md` has
  an evidence/note column; use it rather than adding a second ledger.

## 下一步

Two OpenSpec changes. Red tests first:

- `advance --to framed` without a confirmed `frame_run` fails and leaves state
  unchanged;
- `advance --to simulated` without a `basis_authorize` row matching the current
  `basis_digest` fails;
- `advance --to closed` (or candidates) without `review_route` fails;
- a Basis `constraint` row with no frame ref fails; with a valid ref passes.

## 方案与取舍

- Keep the current thin `state.json`; do not add `current_node`/`current_stage`.
  The control points are decisions plus phase gates, not a second graph.
- Do not copy the old H0–H4/authority split. The current H0/H1/H2 has the right
  granularity; the missing piece is enforcement and a durable frame.
- A new frame digest is useful for the later freeze work, but do not add it
  until the frame shape is stable.
- A `basis_authorize` row is a human checkpoint, not a second H1 review. It
  authorizes the *material basis* before simulation; H1 reviews the *result*
  after simulation.

## 验收标准

- A run cannot reach `framed` without a confirmed `frame_run` row; the failure
  names the missing decision.
- A run cannot reach `simulated` without a `basis_authorize` row whose digest
  equals the current `basisDigest(runDir)`.
- A run cannot leave `reviewed` (close or candidates) without a `review_route`
  row; the failure names the missing route.
- A Basis `constraint` / `decision_preference` row either cites a frame entry or
  fails the basis gate.
- `RUN.md` (or the frame artifact) shows objective, success measures, fixed
  constraints, decision preferences, decision owner, and non-goals.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests exist
  for each new gate.

## Change map

- change_count: 2
- changes: 2026-10-22-human-control-gates, 2026-10-22-frame-basis-binding
- why_this_many: the frame/authorization/review gates are `run-protocol`; the
  Basis authority binding is `simulation-basis`; each can land and be verified
  alone
- not_split_because: splitting the frame from its gate would create a frame with
  no enforcement; splitting the binding from the frame would create a dangling
  reference
- landing_order: 1/2 human-control-gates; 2/2 frame-basis-binding

## 落地关联

- change: none yet
