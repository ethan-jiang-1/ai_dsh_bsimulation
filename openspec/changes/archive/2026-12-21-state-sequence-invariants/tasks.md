# Tasks

## 1. Seeded sequence invariants

- [x] 1.1 Add `tests/lib/run/state-sequence-invariants.spec.ts`: seeded phase-graph walk over `TRANSITIONS` / `RUN_TYPES` + the two named command sequences.
- [x] 1.2 Add the per-step derived-view invariant helper (CURRENT === deriveCompass, projection state/gates, nextGate/phaseGates, structure Gate line).
- [x] 1.3 Document the asset in `tests/lib/README.md` and `docs/engineering/testing.md`.
- [x] 1.4 Run the new spec, `pnpm test:spec`, `pnpm test:checks`, and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: the new spec drives `rerun → present → publish` and `approve → reject → approve → block` through the real commands and re-reads disk state after each step.
- [x] 2.2 Falsifier: setting `watermarkApplies = false` in `publish.ts` turns the `rerun → present → publish` sequence red; restoring it turns all 3 tests green.

## Delivery Record

- 外部行为: 新增 seeded phase-graph 序列测试与 `rerun → present → publish`、`approve → reject → approve → block` 两条真实命令序列，每一步后重推导 CURRENT/compass/projection/gate；旧 receipt 与 research approval 失效，被拒绝的 publish 不改 state/磁盘。
- 影响面: `tests/lib/run/state-sequence-invariants.spec.ts`, `tests/lib/README.md`, `docs/engineering/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: state-sequence invariant drift / stale receipt or approval / derived-view disagreement
- 选层理由: in-process spec drives the real command functions on temp run dirs and re-reads disk after each step; no runtime change, no browser/model.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/run/state-sequence-invariants.spec.ts` = 3 tests passed; `pnpm test:spec` = 157 files / 1588 tests passed; `pnpm test:checks` = 104 files / 862 tests passed; `pnpm verify` = 32 gates PASS.
- 证据坐标: `tests/lib/run/state-sequence-invariants.spec.ts`, `tests/lib/README.md`, `docs/engineering/testing.md`
- 先红检查: 把 `publish.ts` 的 `watermarkApplies` 改为 `false` 后新 spec 1 failed / 2 passed（`assert.throws(... /predates the latest rerun/)` 不再抛），恢复后 3 passed。
- 未执行的检查: `pnpm test:e2e`, `pnpm test:mutants`, `pnpm verify:ci` (not required for this tests/docs-only change).

## Deviation Register

- none: all acceptance criteria landed as scoped; no deviation from the issue's change map.
