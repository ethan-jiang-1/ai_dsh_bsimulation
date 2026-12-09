# Tasks

- [x] 1.1 Block banner + legacy notice, options dropped (BUG-704, BUG-705)
- [x] 1.2 Waiting sentence for a not-ready run (BUG-706)
- [x] 1.3 Neutral revise consequence (BUG-707)
- [x] 1.4 Per-run ledger attribution in the Cases row (BUG-708)
- [x] 1.5 Red/green: `cockpit-state-honesty.spec.ts` (4) + `cases-ledger-attribution.spec.ts` (1)

## Delivery Record

- 外部行为: blocked/legacy/waiting states are explicit and offer no dead actions; a closed case with a corrupt ledger is attributed.
- 影响面: `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/cockpit/cases.ts`, `tests/contracts/cockpit-state-honesty.spec.ts`, `tests/lib/cockpit/cases-ledger-attribution.spec.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: ui state drift (a case looks answerable while it is blocked)
- 选层理由: rendering the real projection is the lowest seam that sees the state; a browser probe adds no shape.
- 台阶: 1
- 实际跑了什么: `pnpm typecheck`; `pnpm lint`; `pnpm test`; `pnpm verify:fast`; `pnpm backlog:prove-red` per card
- 证据坐标: `tests/contracts/cockpit-state-honesty.spec.ts` (4 tests), `tests/lib/cockpit/cases-ledger-attribution.spec.ts` (1)
- 先红检查: reverse-applying the render patch makes each named test fail
- 未执行的检查: `pnpm test:mutants` (no mutant entry)

## Deviation Register

- none: rendering corrected to the projection; no payload/host change.
