# Tasks

## 1. One transaction for a decision

- [ ] 1.1 Red: `CURRENT.md` as a directory → decide throws and leaves no row;
  `frame/GOAL.md` as a directory → same. Both measured red against the current order.
- [ ] 1.2 Commit state + ledger + compass in one `writeTransaction`, deriving the
  compass from the facts that commit carries.
- [ ] 1.3 Keep `structure`, `host-typed-tools`, and the four CLI suites green.

## 2. Sighting

- [ ] 2.1 Real entry: `bsim decide` over a real case with each fault injected.
- [ ] 2.2 Falsifier: restoring the append-before-commit order turns both red.

## Delivery Record

- 外部行为: a decide either commits its row, its state, and its compass together or leaves nothing behind.
- 影响面: `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `tests/cli/commands.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: a half-commit that only exists inside the handler.
- 选层理由: the race is inside `appendDecision`; a real case with a fault-injected compass input is the lowest seam that sees it.
- 台阶: n/a
- 实际跑了什么: measured while the card was carried by `lifecycle-transaction-integrity` (rounds 60-62): `mutateStateWithAudit` + `compassAfterAppend` passes the four suites and `structure` but fails the card's compass-failure case; `pendingFacts` passes the four suites and the card but fails `structure`'s `- Gate:` comparison
- 证据坐标: the two `tests/cli/commands.spec.ts` cases
- 先红检查: both fault-injected decide paths are red against the current append-before-commit order (measured when the case existed in round 60 before the wiring was reverted)
- 未执行的检查: `pnpm verify:ci` — CI/release own it

## Deviation Register

- none
