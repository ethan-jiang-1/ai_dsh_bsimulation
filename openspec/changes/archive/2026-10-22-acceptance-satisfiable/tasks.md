# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/run.test.mjs`: blank `BASIS.md` and `assessment/DECISIONS.md` fail their gates; a filled row passes
- [x] 1.2 `tests/lib/gates.test.mjs`: `runGate('all')` on a blank bundle is red; `full` equals `all`; unknown gate throws; `GATES` lists every gate
- [x] 1.3 `tests/lib/run.test.mjs`: `iter-2 pass` + `iter-10 fail` => gate red; `decision_review` at `candidates` without PEV-C => gate red
- [x] 1.4 `tests/cli/lifecycle.test.mjs`: one CLI sequence reaches `closed`; without FINAL it stays red; `check` without `--gate` exits 2
- [x] 1.5 `tests/cli.test.mjs`: existing advance paths seed a real Basis and assessment row instead of relying on placeholders

## 2. Implementation

- [x] 2.1 `gates/structure.mjs`: allow FINAL at `validated` and `closed`
- [x] 2.2 `gates/final.mjs`: require a `candidate_disposition` row
- [x] 2.3 `gates/basis.mjs`: parse the Basis table; every row needs a non-empty `source_ref`; at least one row
- [x] 2.4 `gates/assessment.mjs`: require a `D-*` row with a non-empty claim
- [x] 2.5 `gates/pev.mjs`: numeric iteration order, candidate lane required for `decision_review` at `candidates`, name lane and iteration in errors
- [x] 2.6 `src/lib/check.mjs`: `all` and `full` both mean every gate
- [x] 2.7 `scripts/bsim/commands/check.mjs`: require `--gate`
- [x] 2.8 Run template: remove the populated `B-001` and `D-001` rows

## 3. Docs

- [x] 3.1 `workspace/AGENTS.md`, `workspace/NODES.md`, `docs/design/50-run-state.md`: one order, FINAL from `validated`
- [x] 3.2 `workspace/NODES.md`: PEV-C lives at `candidates/C*/pev/c/iter-<n>/`
- [x] 3.3 `docs/design/30-simulation-method.md`: FINAL sections include open gaps
- [x] 3.4 `presets/lead/skills/deliver/SKILL.md`: order matches the gate set

## Delivery Record

- 外部行为: a compliant run now reaches `closed` (`tests/cli/lifecycle.test.mjs`);
  `bsim check` without `--gate` exits 2; `--gate all` evaluates eight gates; a
  blank Basis/assessment scaffold is red; PEV reads `iter-10` over `iter-2`; a
  `decision_review` without a candidate lane fails `pev`.
- 影响面: `src/lib/check.mjs`, `src/lib/gates/{structure,final,basis,assessment,pev}.mjs`,
  `src/lib/ledger.mjs`, `scripts/bsim/commands/check.mjs`, two run templates,
  `workspace/{AGENTS,NODES}.md`, `docs/design/{30,50}`, `deliver` skill.
- 实际跑了什么: `pnpm test` 75/75; `pnpm verify` 9/9; `openspec validate
  2026-10-22-acceptance-satisfiable --strict` valid; `bsim check` on the three
  live bundles (sample-1 basis PASS but structure FAIL on the historical null
  digest; sample-2 assessment now red on its untouched D-001; acme pev red on a
  failing iter-1).
- 未执行的检查: no live model turn; `publish` still needs a real session log; the
  gate/phase table refactor and trace provenance are separate cards.

## Deviation Register

- The change first specified "FINAL allowed at `validated`". Implementation
  showed a `quick_review` takes H2 at `reviewed` and closes from there, so the
  rule became "FINAL allowed from `reviewed`, gated on the H2 row". `design.md`
  records the correction; the delta spec states the final rule.
- `--gate all` on a compliant `quick_review` still reports `panel`/`trace`, which
  that run type does not carry. Kept literal ("all" means every gate) and
  documented as a maximal audit; a run's obligations are its phase set.
