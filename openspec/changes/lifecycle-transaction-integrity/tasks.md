# Tasks

## 1. <group>

- [ ] 1.1 <red test first at the lowest real seam (DSH real runtime / in-process over slow E2E), named with its lane suffix (.spec / .e2e / .entry; tests/checks/**/*.test)>
- [ ] 1.2 <implementation>
- [ ] 1.3 <docs + openspec/rejected/ entry if promoted>

## 2. Sighting

- [ ] 2.1 Real entry: <who> does <what> at <entry>; record where you saw it
- [ ] 2.2 Falsifier: break <line>; <check> must go red; restore it

## Delivery Record

- 外部行为:
- 影响面:
- 验收面: L0
- 证据等级: deterministic test
- 失败类: <what this change can break (schema / prompt / loader / persistence / browser / CLI exit / rule drift)>
- 选层理由: <why the chosen lane is the lowest one that sees that class — name the cheaper rung and why it is blind>
- 台阶: <1-5 per docs/engineering/testing.md "Evidence ladder for the pack", or n/a>
- 实际跑了什么:
- 证据坐标:
- 先红检查:
- 未执行的检查: <!-- `none` ONLY when all required suites actually ran; otherwise list every unrun required suite explicitly -->

## Deviation Register

- none: <reason> | <deviation + basis + landing place>

## Probe notes (round 34)

- **BUG-774** site found: `scripts/bsim/commands/lifecycle.ts:298` refuses `blocked`/`superseded` *before* `publishRun`, so no audit row is appended (the fix is three lines: build the message, `appendCheckLog(runDir,'publish',false,message)`, throw). The fixture is the blocker: `publish.run` on a `freshRun` with `status` forced to `blocked` throws something *other* than `cannot publish a …` before that line, so the regression needs a case that satisfies `assertAgentPack` and the earlier publish preconditions first — start from the fixture `tests/lib/delivery/publish.spec.ts` already uses for its receipt refusals.
- **BUG-780/768** both own the "one transaction" rule: `advance` calls `mutateState` then `appendCheckLog` (`lifecycle.ts:196..282`), `decide` appends the ledger row then mutates state (`lib/ledger.ts appendDecision`). A shared commit helper is the likely shape.
