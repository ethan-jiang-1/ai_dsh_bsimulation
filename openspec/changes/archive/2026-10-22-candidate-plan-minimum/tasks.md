# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/candidate-plan.test.mjs`: a draft plan passes; a sketch
  passes with only its three sections; a candidate-level plan missing Objective
  And Boundary/Main Bets fails; a `TBD` owner fails; `unknown — owner/route`
  passes; `--gate plan` on a quick_review is not-applicable.
- [x] 1.2 `tests/cli/lifecycle.test.mjs`: the decision_review candidate reaches
  `validated` only with a passing plan; a VALIDATE without `PLAN.md` fails.

## 2. Implementation

- [x] 2.1 `state.mjs`: v7.
- [x] 2.2 `gates/plan.mjs`: level matrix, section/table rows, concrete values,
  active candidate, not-applicable for non-decision runs.
- [x] 2.3 `check.mjs`: register `plan`, `min_schema: 7`, add it to `validated`.
- [x] 2.4 `gates/pev.mjs`: PEV-C `VALIDATE.md` source set names `PLAN.md`.
- [x] 2.5 `CANDIDATE.template.md`: 12 sections + `plan_level`.
- [x] 2.6 `candidate` Lead skill.
- [x] 2.7 Test helper: a full draft candidate.

## 3. Docs

- [x] 3.1 `docs/design/50`, `docs/guides/61`, `workspace/AGENTS.md`,
  `workspace/NODES.md`, `docs/decisions.md` (D25).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.

## Delivery Record

- 外部行为: a v7 candidate `PLAN.md` declares `plan_level`; the `plan` gate
  checks the required sections/rows and concrete values; `validated` includes
  `plan`; PEV-C `VALIDATE.md` names `PLAN.md`; a non-decision run reports
  not-applicable.
- 影响面: new `candidate-plan` capability, plan gate, check/pev/state wiring,
  template, candidate skill, docs, tests. v0–v6 runs skip the plan gate; no
  migration.
- 实际跑了什么: `pnpm test` — 264 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; candidate-plan tests cover levels, placeholders,
  unknown, not-applicable, validated, and PEV source.
- 未执行的检查: no real candidate/model run; strategy quality remains PEV/human.

## Deviation Register

- The fixture candidate is `draft`; the candidate-level sections are tested only
  by their missing-section failure, not by a full 12-section fixture. The matrix
  is the same gate code.
- The `plan` gate checks table rows/columns and concrete cells; it does not judge
  strategy quality. This is the card’s stated boundary.
- The `validated` matrix lists `plan` for every run type; only `decision_review`
  can reach the phase, and `--gate plan` is not-applicable elsewhere.
