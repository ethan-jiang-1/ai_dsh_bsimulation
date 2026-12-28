# Tasks

## 1. Text check hints + schema hint

- [x] 1.1 Add red e2e assertions in `tests/cli/check-json-hints.e2e.ts`: default `bsim check` failure text includes `hints:` and the same file/allowed values as `--json` hints, for `basis` and `sources`; `--json` payload unchanged.
- [x] 1.2 Add `formatGateHint` and a `schema` rule to `packages/bizsim-pack/src/lib/gate-hints.ts`; append `deriveGateHints()` hints to the text branch of `packages/bizsim-pack/scripts/bsim/commands/check.ts` (≤5, after the error lines).
- [x] 1.3 Add a gate-hints test for `basis/sources.json schema must be 1` naming the top-level `schema` key (in `tests/contracts/preset-instruction-truth.spec.ts`).

## 2. Single-owner Sources projection

- [x] 2.1 Add red e2e in `tests/cli/projection-levers.e2e.ts`: after `--seed-sources --write`, edit `basis/sources.json` owner and run `bsim basis --write`; `## Sources` reflects the new owner and `bsim check --gate sources` passes; with no `sources.json`, `basis --write` leaves `## Sources` unchanged.
- [x] 2.2 Implement `writeBasisProjection` re-projecting `## Sources` from `basis/sources.json` in `packages/bizsim-pack/src/lib/basis-render.ts` (absent → skip; malformed → fail closed).

## 3. Sighting

- [x] 3.1 Real entry: `pnpm exec vitest run tests/lib/gates/basis-v13.e2e.ts tests/cli/check-json-hints.e2e.ts tests/cli/projection-levers.e2e.ts tests/contracts/preset-instruction-truth.spec.ts` → 27/27 PASS; `pnpm verify:fast` → PASS; `pnpm probe:eval -- --self-check --track organic` PASS 7; legacy `--self-check` PASS 29.
- [ ] 3.2 Falsifier: revert the text-hint call / Sources projection / schema rule → the new assertions go red; restore → green.

## Delivery Record

- 外部行为: `bsim check` 默认文本失败输出在 errors 后追加至多 5 条 `deriveGateHints()` 的 hint（与 `--json`/`bizsim_check` 同源）；`sources.json schema must be 1` 得到顶层 `schema` 的 hint；`bsim basis <run> --write` 从 `basis/sources.json` 重新投影 `## Sources`（缺文件跳过，坏 JSON/schema 失败关闭）。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/src/lib/basis-render.ts`, `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`, `tests/contracts/preset-instruction-truth.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate feedback / duplicated projection drift
- 选层理由: CLI e2e is the lowest seam that sees the real default text output; unit contract covers the hint rule.
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run tests/cli/check-json-hints.e2e.ts tests/cli/projection-levers.e2e.ts tests/contracts/preset-instruction-truth.spec.ts`（22/22 PASS）；`pnpm build:pack`；`pnpm verify:fast`；`pnpm probe:eval -- --self-check --track organic` PASS 7；legacy PASS 29
- 证据坐标: `packages/bizsim-pack/scripts/bsim/commands/check.ts`; `packages/bizsim-pack/src/lib/gate-hints.ts` (`formatGateHint`, `SOURCES_HINT_RULES` schema rule); `packages/bizsim-pack/src/lib/basis-render.ts` (`writeBasisProjection`); `tests/cli/check-json-hints.e2e.ts`; `tests/cli/projection-levers.e2e.ts`; `tests/contracts/preset-instruction-truth.spec.ts`
- 先红检查: 回滚 `check.ts` / `gate-hints.ts` / `basis-render.ts` 的实现（保留新测试）→ `3 failed | 19 passed`；恢复实现后 22/22 绿。
- 未执行的检查: none
- 删除项: 删掉了「文本 check 只给裸 errors」「`## Sources` 由 seed 才投影」这两个会让 Lead 去猜/越界读的假假设；没有新增 gate。
- 归属文件: `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/src/lib/basis-render.ts`, `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`, `tests/contracts/preset-instruction-truth.spec.ts`

## Deviation Register

- none: no deviation from the issue's change map.
