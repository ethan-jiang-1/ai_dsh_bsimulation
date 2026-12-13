# Tasks

## 1. One transaction per lifecycle mutation

- [x] 1.1 BUG-774 publish refusal appends exactly one FAIL row (red first)
- [ ] 1.2 BUG-768 decide commits the ledger row and the state together — **measured**: appending the row after `mutateState` makes the compass (derived *inside* the commit, before the row existed) disagree with the ledger, and `host-typed-tools.spec.ts` loses its `structure` pass. Appending before it is the current, broken order. The fix is a **pre-flight derivation**: export `deriveCompass` (or add a dry-run to `mutateState`) and run it before the append, so an underivable compass fails first and the row still follows the state.
- [ ] 1.3 BUG-780 advance commits the transition and its audit row together
- [ ] 1.4 BUG-773 session runs the agent-pack/schema guard before writing state
- [ ] 1.5 BUG-779 research plan refuses terminal/blocked cases
- [ ] 1.6 BUG-765 same-phase re-entry is an idempotent repair

## 2. Sighting

- [x] 2.1 Real entry: the CLI handlers over a real case, with a fault-injected unwritable audit log.
- [x] 2.2 Falsifier: each landed card's hunk reverted makes its named case fail.

## Delivery Record

- 外部行为: a lifecycle mutation either commits state, ledger, and audit together or leaves nothing behind; every refusal that ends a command appends one FAIL row; every writer runs the same preconditions.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `tests/lib/delivery/publish.spec.ts`, `tests/cli/commands.spec.ts`, `tests/cli/lifecycle.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift — a mutation that commits before it can prove the commit will finish, and a guard every sibling applies that one writer forgot.
- 选层理由: the half-commit only exists inside a real handler over a real case, so the proof is the CLI handler with a fault-injected unwritable log; the pure gate matrix cannot produce a partial commit.
- 台阶: n/a
- 实际跑了什么: see the landing commits per card
- 证据坐标: the six `- 永久回归:` lines
- 先红检查: each red names the asserted outcome (missing audit row, surviving ledger row, committed phase after a failed append)
- 未执行的检查: `pnpm verify:ci` (`--full`) — CI/release own it

## Deviation Register

- none
