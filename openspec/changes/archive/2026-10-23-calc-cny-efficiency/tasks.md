# Tasks

## 1. Formula and test

- [x] 1.1 Red test: `calc.human_efficiency.v1` computes 200000000 / 800 = 250000
  `CNY/person` at zero decimals; missing, extra, and non-numeric inputs fail.
- [x] 1.2 Implement the formula in the closed `FORMULAS` registry; leave the
  existing EUR formulas unchanged.
- [x] 1.3 Use the formula in the T-004 acme scenario derived metric with
  `B-004`/`B-005`; `bsim check --gate scenario` passes without a hand-written
  output.
- [x] 1.4 Fix `bsim calc` to skip non-numeric basis values and share
  `numericBasisValues` with the scenario gate; the command computes M-1 on the
  acme Basis.

## 2. Docs and closeout

- [x] 2.1 Update the scenario-model spec and the bug card's fix association.
- [x] 2.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [x] 2.3 Archive; close the bug; re-check T-004.

## Delivery Record

- 外部行为: `calc.human_efficiency.v1` computes CNY human efficiency (200M/800 = 250000 CNY/person); `bsim calc` skips non-numeric rule/statement/gap rows and computes derived metrics, while a missing/non-numeric named input still fails. Existing formulas and the scenario gate are unchanged.
- 影响面: `src/lib/calc.mjs`, `scripts/bsim/commands/calc.mjs`, `src/lib/gates/scenario.mjs`, `tests/lib/calc.test.mjs`, the scenario-model and run-protocol deltas, the T-004 scenario. No vendor edit, no run-bundle write.
- 实际跑了什么: calc tests 4/4; `bsim calc runs/case-acme-ai-cost` -> `M-1 calc.human_efficiency.v1 = 250000 CNY/person`; `bsim check --gate scenario` PASS; `pnpm test` 330/330; `pnpm verify` 9/9; `pnpm openspec:check` PASS.
- 未执行的检查: no FX/other-currency formula; not required. The T-004 analysis/panel/PEV remain after this calculator fix; they are not part of this change.

## Deviation Register

- none: the formula is narrow and additive; the command now matches the gate; no gate or run output was weakened.
