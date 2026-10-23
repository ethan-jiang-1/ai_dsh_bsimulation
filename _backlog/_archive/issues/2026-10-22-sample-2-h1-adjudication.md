# Issue: sample-2 H1 adjudication

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Decision | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

`runs/sample-2` is at `simulated` with an official PEV-A `fail` (iter-3) and a
Lead disproof of the disputed cells. The run advanced to `simulated` before a
human accepted the finding; `H1-REVIEW.md` records the conflict. The next step
is a human decision, not a code fix.

Expected: the human chooses one of the three options in
`runs/sample-2/H1-REVIEW.md`; the decision is recorded in the run's
`decisions/DECISIONS.md`, and the run is either re-validated, revised, or
stopped. No agent may sign this as a human decision.

## 当前情况

- Run: `runs/sample-2`, phase `simulated`, revision 5.
- Session: `session-<redacted>`.
- PEV-A iter-1/2/3: official `fail`; iter-3 F-301 is disputed by the Lead with a
  direct month-by-month simulation.
- `bsim check --gate pev` now correctly fails after the G9 gate fix.
- Human packet: `runs/sample-2/H1-REVIEW.md`.

## 未决问题

- Accept the Lead disproof and commission a fourth independent validator?
- Reject the disproof and revise the scenarios to the validator's values?
- Stop/defer the run and keep the artifacts as an unvalidated draft?

## 下一步

Human chooses; record the choice in the run. If the choice is a fourth
validator, that is a new validation round outside the repair budget; if the
choice is revise, use a normal PEV repair; if stop, do not advance.

## 方案与取舍

No code change is justified until the human decides. The gate fix already
ensures that a failed PEV cannot advance silently. Reversing `simulated` is a
state decision for the human, not a hand edit by an agent.

## 验收标准

- A named human decision is recorded in the run.
- The run is re-run/re-validated/stopped consistently with that decision.
- No agent claims the PEV dispute was resolved without evidence.

## Change map

- change_count: 0
- changes: none
- why_this_many: this is a human adjudication of an existing run, not a
  repository behavior change
- not_split_because: no code or contract change is being requested
- landing_order: n/a

## 落地关联

- change: none (human decision)
- decision: **option (a)** — accept the Lead's arithmetic disproof as the working
  finding and commission a fourth independent validator with a simulation-only
  mandate, outside the 2-round repair budget. The human owner authorized the
  agent to decide on their behalf (session instruction, 2026-10-23).
- decision carrier: `runs/sample-2/human/FEEDBACK.md` (human / `human_decision` /
  `accepted`). `bsim decide` has no PEV-adjudication type; the append-only human
  feedback ledger is the honest carrier, not a fabricated `DEC-*`.
- evidence: `runs/sample-2/verification/iter-4-adjudication/VALIDATE.md` —
  `validation_verdict: pass`; 18/18 published output cells reproduce by direct
  month-by-month simulation, largest absolute delta 0.48 EUR. The report was
  moved out of `pev/a` because a non-numeric lane name breaks the PEV gate.
  Caveat (not a defect): the cells reproduce against the printed 2-dp drivers;
  the unrounded parents move only ending cash (base +5, upside −60, downside
  +48), with no sign, ordering, or trigger change.
- run state: `runs/sample-2` stays at `simulated`, revision 5; the official PEV-A
  iter-3 verdict remains `fail`; the run was not advanced, no FINAL, and no PEV
  validation is claimed. H1 items (B-016..B-022 missing, B-010/B-007 overlap,
  month-12 cash convention, basis_digest timing) remain open for the human.
- triggers: T-004 still waits for a real BP + human reviewer; T-013 waits for a
  real cases-home need. T-002 fired and T-015 resolved; no other trigger fired.
