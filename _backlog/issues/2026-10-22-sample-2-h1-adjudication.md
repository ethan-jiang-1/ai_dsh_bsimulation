# Issue: sample-2 H1 adjudication

> 立卡: 2026-10-22 | 状态: 需要人 | 类型: Decision | 毕业门: 已过 | 可关闭: 否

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
