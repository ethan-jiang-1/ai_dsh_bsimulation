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

## Round 66: the `- Gate:` hypothesis is wrong; the gate's own message is needed

Read `gates/structure.ts` before touching anything: `expectedGateLine(state)` derives from the **phase alone** (no facts) and returns `null` for `reviewed`, so the Gate line is not compared at all at that phase. The round-62 explanation ("the Gate line disagrees") is therefore **incorrect** and must not guide the fix.

Then implemented the `pending` shape again (`deriveCompass(runDir, state, pending)`, `mutateStateWithAudit({ pending })`, `appendDecision` passes the route/disposition it is committing). Result, measured again: the four CLI suites pass, `host-typed-tools` fails its `structure` assertion — and the assertion is `parts.some(p => p.name === 'structure' && p.ok)`, which **hides the gate's errors**.

Reverted to keep the tree green. The blocking unknown is now narrow and specific: *what does `structure` report on the `makeWhatIfRun` fixture after a decide with pending facts?* The next attempt must print `parts` (or call `runGate(runDir, 'structure')` on that fixture) **before** changing anything else — the last three rounds were spent guessing at that message.

This change stays open with no code landed.

## Round 67: the hidden error, printed

Instrumented the assertion (temporary `console.error('PARTS:…)`, reverted) and applied the `pending` shape. `structure` reports exactly one error:

```
CURRENT.md Question is not derived from the case (Question mismatch)
```

Not the Gate line, not active_decision — **the Question section**. `structure` compares the `## Question` body in `CURRENT.md` against `readQuestionSafe(runDir)`, and the compass renders that body from `RUN.md`. So rendering the compass inside the transaction means it is derived at a moment when the run's question source has not been finalised — the same class of ordering bug as before, but on a different field, and one the previous three rounds never looked at because the assertion hid the message.

**Next attempt (narrow):** find what the H0 decide path writes to `RUN.md`/`run-question` and in which order relative to `appendDecision`; the compass must be derived after that source is stable, or `readQuestionSafe` must be given the value the commit will produce. Everything else about the transaction is already known-good (four suites + the ledger race).

Reverted; the tree is green and no code landed.
