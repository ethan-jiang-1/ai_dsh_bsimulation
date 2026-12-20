# Tasks

## 1. Producer-shaped session-event builder

- [x] 1.1 Add `tests/helpers/session-events.ts` (`sessionHeader`, `toolCallEvent`, `writeSessionEvents`, `readSessionEvents`, `producerShapeErrors`).
- [x] 1.2 Add `tests/fixtures/session/tool-call.golden.v4.jsonl` (copied from the authored lead-bsim-init snapshot) and `tests/fixtures/session/tool-call.arguments-object.v4.jsonl` plus README.
- [x] 1.3 Rewrite the BUG-844 PEV regression to use the builder (write→read→gate) and add the golden/counterexample shape test.
- [x] 1.4 Document the builder/fixture entry in `tests/helpers/README.md`, `tests/README.md`, and `docs/engineering/testing.md`.
- [x] 1.5 Run the two specs, `pnpm test:checks`, `pnpm test:spec`, and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: `tests/lib/run/round1-protocol-evidence.spec.ts` feeds the builder-written JSONL through the real PEV gate and still gets `ok:false` for write/bash tampering.
- [x] 2.2 Falsifier: switching `toolCallEvent`'s `arguments` back to an object turns the 844 regression and the golden shape test red; restoring it turns both green.

## Delivery Record

- 外部行为: 测试 fixture 的 DSH v4 session event 统一由共享 builder 生成 `data.arguments` JSON 字符串；BUG-844 PEV 回归走 builder→写盘→读回→gate 仍判红；golden/counterexample 形状可断言。
- 影响面: `tests/helpers/session-events.ts`, `tests/fixtures/session/README.md`, `tests/fixtures/session/tool-call.golden.v4.jsonl`, `tests/fixtures/session/tool-call.arguments-object.v4.jsonl`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/README.md`, `tests/helpers/README.md`, `docs/engineering/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: fixture/producer shape drift (object-arguments fake green)
- 选层理由: the regression is in-process spec (`tests/lib`) with the real PEV gate reading a temp JSONL file; no runtime change, no browser/model.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/run/round1-protocol-evidence.spec.ts tests/lib/evidence/session-log.spec.ts` = 2 files / 34 tests passed; `pnpm test:checks` = 104 files / 862 tests; `pnpm test:spec` = 156 files / 1585 tests; `pnpm verify` = 32 gates PASS.
- 证据坐标: `tests/helpers/session-events.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`
- 先红检查: 把 `toolCallEvent` 的 `arguments` 改回对象后两文件 2 failed / 32 passed（`producerShapeErrors` 报 `data.arguments must be a JSON string (got object)`，844 回归在 `makePevCase` 断言处红）；恢复后 34 passed。
- 未执行的检查: `pnpm test:e2e`, `pnpm test:mutants`, `pnpm verify:ci` (not required for this test/docs-only change).

## Deviation Register

- none: all acceptance criteria landed as scoped; no deviation from the issue's change map.
