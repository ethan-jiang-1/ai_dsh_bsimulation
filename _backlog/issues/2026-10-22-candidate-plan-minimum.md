# Issue: Gate the candidate plan minimum

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old Harness had a hard plan-content contract: a candidate is not executable
merely because it has strategic prose. `Plan At A Glance`, Decision Basis,
Scenario Design, Workstreams, KPI/guardrails, dependencies, risks/triggers, and
validation routes each have row-level fields; levels (`sketch`/`draft`/
`candidate`) decide which are required; placeholders fail. The current candidate
template has good headings but no gate, and the `candidates` phase has no plan
gate.

Expected: `bsim check --gate plan` enforces the minimum for the declared level; a
thin prose plan cannot reach `validated`; PEV validates the plan content, not just
lane files; a `sketch` and a `candidate` have different required rows.

## 当前情况

- `packages/bizsim-pack/workspace/templates/run/candidates/CANDIDATE.template.md`
  has Plan At A Glance, Decision Basis, Scenario Fit, Workstreams, KPI, Risks,
  Validation, and Execution Readiness, but no gate reads them. The original’s
  12-section minimum also had Objective And Boundary, Main Bets, Cadence And
  Decision Rights, and Dependencies And Preconditions; the current template
  dropped those four and has no level matrix or concrete-value rule.
- `packages/bizsim-pack/src/lib/check.mjs` `PHASE_GATES` has an **empty**
  `candidates: { all: [] }` entry; `validated` checks only `structure` + `pev`.
  There is no `plan` gate.
- `packages/bizsim-pack/src/lib/gates/pev.mjs` checks lane file presence and the
  newest `validation_verdict`, not the plan’s rows; `VALIDATE.md` does not list
  `PLAN.md` as an input.
- There is no `candidate` skill: `presets/lead/skills/simulate/SKILL.md` ends at
  H1, and `deliver` starts at H2. The candidate step is unguided.
- The old evidence is
  `<old-harness>/charter/PLAN_CANDIDATE_MINIMUM.md`
  (sections, levels, concrete-value rule, advancement rule) and
  `playbook/candidate-workflow.md`.
- The archived blueprint §1.1 says the candidate minimum is a retained idea.

## 决议

**Create a `candidate-plan` capability for the plan content/levels and add a
`run-protocol` delta for the `validated` advance gate. One change, two adjacent
capabilities, one plan-quality seam.**

Decisions:

- **Level:** `plan_level: sketch | draft | candidate` in the `PLAN.md` header;
  no state field. The candidate skill sets it; the gate reads it.
- **Level matrix:**
  - all levels: Plan At A Glance, Decision Basis, Scenario Fit;
  - `draft`: + Workstreams, KPI And Guardrails, Risks/Triggers/Contingencies;
  - `candidate`: + Validation And Open Decisions, Execution Readiness, and the
    four restored sections: Objective And Boundary, Main Bets, Cadence And
    Decision Rights, Dependencies And Preconditions.
- **Concrete-value rule:** required cells reject empty, `TBD`, `TODO`, `unknown`,
  `as needed`, `pending`, `-`, and `n/a`. `unknown` is allowed only with an
  explicit validation owner and route, e.g. `unknown — owner: ..., route: ...`.
  The gate names the section, row, and cell.
- **Gate:** `bsim check --gate plan`, callable standalone and part of the
  `validated` advance set (`structure` + `plan` + `pev`). A `quick_review`/
  `stress_test` never reaches candidates; the gate reports not-applicable, and
  `--gate all` still lists it. The gate is structural; it does not judge whether
  the strategy is good.
- **PEV:** `VALIDATE.md` names `PLAN.md` in its source set; the PEV gate checks
  the `plan_digest` (I4) and the plan gate. A verdict without the plan is
  invalid.
- **Skill:** add `presets/lead/skills/candidate/SKILL.md` — the H1 candidate
  step (select/build alternatives, write `PLAN.md`, set `plan_level`, fill the
  required rows, run `bsim check --gate plan`, then PEV-C). Without the skill, the
  gate only rejects; it does not guide.
- **No candidate state file:** `state.active_candidate` + the directory +
  `PLAN.md` is enough. A state machine is only justified when two candidates
  share a parent and are revised independently; not now.
- **Restored sections:** they are required at `candidate` level, not at `sketch`;
  the old 12-section minimum is a guide, not a form to copy at every level.

## 方案与取舍

- Do not copy the 200-line contract verbatim. Keep the section/row requirements
  and the concrete-value rule; leave prose quality to PEV/human review.
- A candidate state file is not needed yet; the run’s `active_candidate` plus
  `PLAN.md` is enough.
- The candidate gate should be structural; it must not pretend to judge whether
  the strategy is good.
- New `candidate-plan` vs extending `scenario-model`: the candidate plan is an
  execution plan, not a scenario model; `scenario-model` already owns the driver
  tree and scenarios. Rejected: a spec that owns both models.
- The `run-protocol` delta is the advance gate only; the content contract stays
  in `candidate-plan`.
- A new `candidate` skill is chosen over extending `simulate`: `simulate` ends at
  H1 and is already long; the candidate step has a different trigger (after
  `review_route: candidates`) and its own output.

## 未决问题

None blocking. The change design owns the exact section list check and the
`unknown — owner/route` parser. The level names and the matrix above are fixed;
adding a section is a later issue.

## 下一步

One change (`candidate-plan` + `run-protocol` delta). Red tests first:

- a candidate with headings but a `TBD` workstream owner fails;
- a candidate missing `Decision Basis` fails;
- a valid candidate at `draft` passes; the same content at `candidate` with a
  missing KPI fails;
- a `candidate`-level plan missing `Objective And Boundary`/`Main Bets`/`Cadence
  And Decision Rights`/`Dependencies And Preconditions` fails;
- `advance --to validated` without a passing plan gate fails;
- `VALIDATE.md` without `PLAN.md` in its source set fails;
- a `quick_review` `--gate plan` reports not-applicable, not FAIL.

Update `CANDIDATE.template.md` (level header, 12 sections, placeholder rule),
`PHASE_GATES.validated`, `VALIDATE.template.md` (source set), the `candidate`
skill, and `docs/design/20`/`50` where the candidate step is described.

## 验收标准

- A candidate plan declares `plan_level` and has the required sections/rows for
  that level.
- Required cells reject empty/TBD/vague placeholders; `unknown` is accepted only
  with a validation owner and route; the gate names the section/row.
- `bsim check --gate plan` fails a thin plan and passes a complete one at the
  declared level.
- `advance --to validated` refuses without a passing `plan` gate; a
  `quick_review`/`stress_test` is not blocked by it.
- PEV’s `VALIDATE.md` names `PLAN.md` as an input; a verdict without the plan is
  invalid.
- A `candidate` skill exists and is referenced by the Lead’s H1 → candidates
  procedure.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  each level and the missing-source PEV case.

## 依赖与顺序

- Depends on: I4 (active candidate + `plan_digest`), I6 (deterministic values for
  KPI/guardrails).
- Unlocks: a candidate that can be PEV-validated and adopted; I10 can show the
  active candidate’s plan level.
- Must follow I4 and I6. A plan gate without an active candidate validates the
  wrong directory; without a calculator it forces mental math.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

## Change map

- change_count: 1
- changes: 2026-10-22-candidate-plan-minimum
- why_this_many: one plan-content contract and one gate; PEV wiring is part of
  the same validation seam
- not_split_because: a plan gate with no advance enforcement is optional prose;
  advance enforcement without the plan gate is a blind check
- landing_order: 1/1 (after I4 and I6)

## 落地关联

- change: `2026-10-22-candidate-plan-minimum` (archived 2026-10-22)
