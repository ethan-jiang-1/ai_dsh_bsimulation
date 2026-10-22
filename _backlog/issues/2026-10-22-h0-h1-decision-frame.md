# Issue: Make the human control path real: frame, authorize, review

> 立卡: 2026-10-22 | 状态: 已完备 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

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
Basis digest before simulation; `bsim advance` cannot leave `intake`, `basis`, or
`reviewed` without the matching decision; a Basis `constraint` /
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
  `review_route`, but no gate requires them; `DECISION_PHASES` only restricts
  `candidate_disposition`.
- `packages/bizsim-pack/src/lib/gates/basis.mjs` checks role non-empty, not that
  a `constraint` or `decision_preference` row resolves to a human-approved frame.
- The old evidence is `<old-harness>/charter/RUN_STATE_SCHEMA.md`
  (`purpose`, `GOAL`, `Decision Preferences`), `charter/WORKFLOW_NODES.md` H0/H1,
  and the archived blueprint §1.1/§4.7 which says to retain GOAL fields as H0
  frame fields but merge H1 authorization into H0.

## 决议

**`frame/GOAL.md` is the frame authority; `RUN.md` is the cover and links to it.**
The gate path is `frame_run` at `intake` → `basis_authorize` at `basis` →
`review_route` at `reviewed`. Two changes: `run-protocol` owns the gates and
decision options; `simulation-basis` owns the frame reference in Basis rows.

Decisions:

- **Frame carrier:** a new `frame/GOAL.md` with `## Objective`,
  `## Intended outcome`, `## Success measures` (`SM-*`),
  `## Fixed constraints` (`FC-*`), `## Decision preferences` (`DP-*`),
  `## Decision owner`, `## Non-goals`, and `## Risk posture`. `RUN.md` keeps the
  decision question and links to the frame; it does not duplicate the frame
  fields. No `frame_digest` yet; the stable ids are the reference.
- **H0 authorization:** `frame_run` recorded at `intake` with finite options
  `confirm | revise | stop`. `advance --to framed` requires a `frame_run` row
  whose option is `confirm` and a filled frame (all sections, at least one `SM-*`
  and one `FC-*`; empty placeholders fail).
- **Pre-simulation authorization:** a new `basis_authorize` type at `basis` with
  options `approve | revise | stop`; the row’s note carries
  `basis_digest=<64-hex>` via a `--digest` flag. `advance --to simulated`
  requires an `approve` row whose digest equals the current version-aware
  `basisDigest(runDir)`. A changed Basis needs a new row; a stale row fails.
- **Review route:** `review_route` at `reviewed` with options
  `finalize | candidates | stop`. `advance --to closed` requires `finalize`;
  `advance --to candidates` requires `candidates` and a `decision_review` run.
  I8 adds `rerun` when the rerun command exists; do not leave a dead option in
  I3. `stop` stays at `reviewed` with the decision recorded, no fake progress.
- **Basis binding:** add a `frame_ref` column to the Basis Markdown table and
  JSON item. A `role: constraint` or `role: decision_preference` row must name
  `FC-*`/`DP-*`; the basis gate resolves it against `frame/GOAL.md`. Other roles
  leave it empty. `source_ref` stays a `SRC-*` from I2; do not overload it with a
  frame path.
- **All run types:** H0 frame and `basis_authorize` apply to every run type.
  `review_route` applies to every run type; `candidates` is valid only for
  `decision_review`. A `quick_review` uses `finalize | stop`.
- **Digest placement:** the existing `decisions/DECISIONS.md` note column carries
  `basis_digest=<hex>`; no second ledger, no new digest field.
- **State:** keep the thin `state.json`; do not add `current_node` or
  `current_stage`. Control is decisions + phase gates.

## 方案与取舍

- Keep the current thin `state.json`; do not add `current_node`/`current_stage`.
  The control points are decisions plus phase gates, not a second graph.
- Do not copy the old H0–H4/authority split. The current H0/H1/H2 has the right
  granularity; the missing piece is enforcement and a durable frame.
- `RUN.md` extension vs `frame/GOAL.md`: the frame is chosen because Basis rows
  need stable ids (`FC-1`, `DP-1`) and one authority; `RUN.md` stays a human
  cover. The rejected `RUN.md` extension would duplicate the fields and make a
  Basis reference a prose heading.
- A new frame digest is rejected for now: the frame shape is new; the ids are
  enough. Add a digest only when a later freeze needs one.
- `basis_authorize` is a human checkpoint, not a second H1 review. It authorizes
  the *material basis* before simulation; H1 reviews the *result* after
  simulation. Merging it into H0 would authorize a Basis that does not exist yet.
- The `frame_ref` column is chosen over a polymorphic `source_ref`; one field,
  one meaning. It keeps I2’s source resolution intact.
- I8 owns `rerun`; I3 does not define a dead option.

## 未决问题

None blocking. The change design owns the exact `frame/GOAL.md` placeholder
detection and the `--digest` parsing. The split into two changes is fixed by the
capability boundary: `run-protocol` gates, then `simulation-basis` binding.

## 下一步

Two OpenSpec changes, in order. Red tests first:

Change 1 — `2026-10-22-human-control-gates` (`run-protocol`):

- `advance --to framed` without a confirmed `frame_run` or with a placeholder
  frame fails and leaves state unchanged;
- `advance --to simulated` without a `basis_authorize` row matching the current
  digest fails; a stale digest fails; a new approve row passes;
- `advance --to closed` without `review_route: finalize` fails; `advance --to
  candidates` without `review_route: candidates` fails; a `candidates` option on
  a `quick_review` fails;
- an unknown decision option fails without a row.

Change 2 — `2026-10-22-frame-basis-binding` (`simulation-basis`):

- a `constraint` or `decision_preference` Basis row without a `frame_ref` fails;
- a `frame_ref` to a missing `FC-*`/`DP-*` fails;
- a valid `frame_ref` passes and the row still resolves its `SRC-*`.

Also update the skills: `intake` (write the frame and ask the H0 card), `basis`
(authorize the digest; cite the frame), `synthesize`/`deliver` (record the review
route). The playbook H1 card becomes `finalize | candidates | stop` until I8.

## 验收标准

- A run cannot reach `framed` without a confirmed `frame_run` row and a filled
  `frame/GOAL.md`; the failure names the missing decision or section.
- A run cannot reach `simulated` without a `basis_authorize` row whose
  `basis_digest` equals the current version-aware digest; the failure names the
  expected and actual digest.
- A run cannot leave `reviewed` (close or candidates) without the matching
  `review_route`; the failure names the missing route.
- A `constraint` / `decision_preference` Basis row either cites a valid
  `FC-*`/`DP-*` frame entry or fails the basis gate.
- `frame/GOAL.md` shows objective, intended outcome, success measures, fixed
  constraints, decision preferences, decision owner, non-goals, and risk posture;
  `RUN.md` links to it without duplicating the fields.
- Every decision option is finite; an unknown option or a wrong-run-type option
  fails without a row. `--owner operator` still records operator, not human.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  each gate and each option.

## 依赖与顺序

- Depends on: I2 (the digest includes the source ledger; do not authorize the
  old composition).
- Unlocks: I4 (the `reviewed` gate makes the H1 route real), I5 (FINAL’s outcome
  and human record use the review route and disposition), I9 (H0 is where a
  research preview is approved).
- Landing order is fixed: change 1, then change 2. The second change would be a
  dangling reference without the frame ids from the first.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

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

- change: `2026-10-22-human-control-gates` (archived 2026-10-22)
- change: `2026-10-22-frame-basis-binding` (planned; change 2/2)
