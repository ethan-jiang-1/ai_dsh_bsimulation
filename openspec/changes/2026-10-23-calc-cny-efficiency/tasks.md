# Tasks

## 1. Formula and test

- [ ] 1.1 Red test: `calc.human_efficiency.v1` computes 200000000 / 800 = 250000
  `CNY/person` at zero decimals; missing, extra, and non-numeric inputs fail.
- [ ] 1.2 Implement the formula in the closed `FORMULAS` registry; leave the
  existing EUR formulas unchanged.
- [ ] 1.3 Use the formula in the T-004 acme scenario derived metric with
  `B-004`/`B-005`; `bsim check --gate scenario` passes without a hand-written
  output.

## 2. Docs and closeout

- [ ] 2.1 Update the scenario-model spec and the bug card's fix association.
- [ ] 2.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [ ] 2.3 Archive; close the bug; re-check T-004.

## Delivery Record

- 外部行为: pending
- 影响面: pending
- 实际跑了什么: pending
- 未执行的检查: pending

## Deviation Register

- none: pending implementation
