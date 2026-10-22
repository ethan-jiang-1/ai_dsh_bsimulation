# Issue: Gate the candidate plan minimum

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness had a hard plan-content contract: a candidate is not executable
merely because it has strategic prose. `Plan At A Glance`, Decision Basis,
Scenario Design, Workstreams, KPI/guardrails, dependencies, risks/triggers, and
validation routes each have row-level fields; levels (`sketch`/`draft`/
`candidate`) decide which are required; placeholders fail. The current candidate
template has good headings but no gate, and the `candidates` phase has no
advance gate.

Expected: `bsim check --gate plan` (or candidate) enforces the minimum for the
target level; a thin prose plan cannot reach `validated`; PEV validates the plan
content, not just lane files. Restore the four missing sections, or explicitly
document them as out of scope; a `sketch` and a `candidate` have different
required rows.

## 当前情况

- `packages/bizsim-pack/workspace/templates/run/candidates/CANDIDATE.template.md`
  has Plan At A Glance, Decision Basis, Scenario Fit, Workstreams, KPI, Risks,
  Validation, and Execution Readiness, but no gate reads them. The original's
  12-section minimum also had Objective And Boundary, Main Bets, Cadence And
  Decision Rights, and Dependencies And Preconditions; the current template
  dropped those four and has no level matrix or concrete-value rule.
- `packages/bizsim-pack/src/lib/check.mjs` `PHASE_GATES` has no entry for
  `candidates`, and `validated` checks only `structure` + `pev`.
- `packages/bizsim-pack/src/lib/gates/pev.mjs` checks lane file presence and the
  newest `validation_verdict`, not the plan's rows.
- The old evidence is
  `<old-harness>/charter/PLAN_CANDIDATE_MINIMUM.md`
  (sections, levels, concrete-value rule, advancement rule) and
  `playbook/candidate-workflow.md`.
- The archived blueprint §1.1 says the candidate minimum is a retained idea.

## 未决问题

- Candidate level: add `sketch | draft | candidate` to state or a `PLAN.md`
  header? The old level model is useful; a simple `level:` line may be enough.
- Gate name: `plan`/`candidate`/`plan-content`; the gate should be callable
  standalone and in the `validated` advance set.
- Concrete-value rule: reject `TBD`, `unknown`, `as needed`, `pending`, `-` in
  required cells; allow `unknown` only with a validation owner/route.
- PEV source set: should `VALIDATE.md` explicitly list `PLAN.md` in its source
  set? The current PEV gate does not.
- Is a candidate gate needed for `quick_review`/`stress_test`? No; only
  `decision_review` reaches candidates. Keep it run-type aware.

## 下一步

One change (new `candidate-plan` capability or `run-protocol` extension). Red
tests:

- a candidate with headings but `TBD` workstream owners fails;
- a candidate missing `Decision Basis` fails;
- a valid candidate at `draft` passes; the same at `candidate` with missing KPI
  fails;
- `advance --to validated` without a plan fails.

## 方案与取舍

- Do not copy the 200-line contract verbatim. Keep the section/row requirements
  and the concrete-value rule; leave prose quality to PEV/human review.
- A candidate state file is not needed yet; the run's `active_candidate` plus
  `PLAN.md` is enough. Add candidate state only when multiple candidates share a
  parent.
- The candidate gate should be structural; it must not pretend to judge whether
  the strategy is good.

## 验收标准

- A candidate plan declares a level and has the required sections/rows for that
  level.
- Required cells reject empty/TBD/vague placeholders; `unknown` is accepted only
  with a validation owner and route.
- `bsim check --gate plan` fails a thin plan and names the section/row.
- `advance --to validated` refuses without a passing plan gate.
- PEV's `VALIDATE.md` names `PLAN.md` as an input; a validator verdict without
  the plan is invalid.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: 2026-10-22-candidate-plan-minimum
- why_this_many: one plan-content contract and one gate; PEV wiring is part of
  the same validation seam
- not_split_because: a plan gate with no advance enforcement is optional prose;
  advance enforcement without the plan gate is a blind check
- landing_order: 1/1

## 落地关联

- change: none yet
