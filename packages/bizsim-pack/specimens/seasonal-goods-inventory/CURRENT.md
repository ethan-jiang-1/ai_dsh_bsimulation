# CASE — specimen-seasonal-goods-inventory

> Derived compass. Do not edit. Regenerate with `bsim status` or `bsim advance`.

## Question

冬季旺季备货加上 30% 预付、MOQ 起订与 2 期交期，如果少卖三成会压死多少流动资金？

## Where this is

- phase: closed
- status: closed, awaiting publish (closed_unpublished)
- run_type: stress_test
- posture: family=underwriting, evidence=bp_only, output=brief
- language: zh
- simulation: inventory-working-capital
- iteration: 1
- schema: 14
- active_decision: none
- active_candidate: none

## Next

- Entry skill: `deliver`
- Present FINAL and run `./bin/bsim publish`.
- Gate: none (decision step; see `reference/PHASES.md`)
- FINAL: `deliverables/FINAL.md` (exists)

## Read budget

L0 is this compass plus the injected AGENTS chain. Do not scan the tree; load the
named skill and read only its files. If lost, read `README.md` or
`reference/PHASES.md`.
