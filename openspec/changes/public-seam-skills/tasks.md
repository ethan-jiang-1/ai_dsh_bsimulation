# Tasks

## 1. Skill carriers name the real contract

- [x] 1.1 Add a contract test in `tests/contracts/preset-instruction-truth.spec.ts` for: intake has no `human/ANSWERS.json`; validator skill+preset name `pev/a/iter-<n>/PLAN.md` and `candidates/<id>/pev/c/iter-<n>/PLAN.md`; basis skill names the top-level `"schema":1` sources shape and the `--seed-sources` prerequisite.
- [x] 1.2 Edit `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md` (drop the answer-file name), `presets/validator/skills/pev-validate/SKILL.md` + `presets/validator/preset.patch.yml` (concrete lanes), `presets/lead/skills/basis/SKILL.md` (sources schema + seed prerequisite + step-1 order).
- [x] 1.3 `pnpm build:pack` and `pnpm surface:record`; confirm `sizes.totals.patchBytes <= 16500`, lead patch <= 6200, catalog <= 2200.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm exec vitest run tests/contracts/preset-instruction-truth.spec.ts tests/contracts/presets.spec.ts tests/contracts/surface.spec.ts tests/contracts/carrier-consistency.spec.ts tests/contracts/template-skill-gate-conformance.spec.ts` → PASS; `pnpm verify:fast` PASS; organic `--self-check` PASS 7; legacy PASS 29.
- [x] 2.2 Falsifier: revert the carrier text edits → the new contract assertion goes red; restore → green.

## Delivery Record

- 外部行为: `intake` 不再出现 `human/ANSWERS.json`；validator skill+preset 写出 `pev/a/iter-<n>/PLAN.md` 与 `candidates/<id>/pev/c/iter-<n>/PLAN.md`；`basis/SKILL.md` 带 `basis/sources.json` 最小 schema（顶层 `"schema":1`）与 `--seed-sources` 前置（先写 `basis/BASIS.md` 的 `## Sources`）；surface snapshot 重录。
- 影响面: `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `snapshots/surface/assembled.json`, `tests/contracts/preset-instruction-truth.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: agent carrier drift / missing gate-field carrier
- 选层理由: contract test is the lowest seam that sees shipped skill text; the model-visible behavior itself needs a live eval (BLOCKED, no credential).
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run tests/contracts/preset-instruction-truth.spec.ts tests/contracts/presets.spec.ts tests/contracts/surface.spec.ts tests/contracts/carrier-consistency.spec.ts tests/contracts/template-skill-gate-conformance.spec.ts`（59/59 PASS）；`pnpm build:pack`；`pnpm surface:record`（surface PASS）；`pnpm verify:fast`；`pnpm probe:eval -- --self-check --track organic` PASS 7；legacy PASS 29
- 证据坐标: `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`; `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`; `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`; `packages/bizsim-pack/presets/validator/preset.patch.yml`; `snapshots/surface/assembled.json`; `tests/contracts/preset-instruction-truth.spec.ts`
- 先红检查: 回滚四个 carrier 文件的文本（保留新 contract 断言）→ `1 failed | 11 passed`；恢复后 12/12 绿。
- 未执行的检查: live `pnpm probe:eval -- --track organic --repeat 3` — **BLOCKED**（无凭据）；`--self-check` 只校准 gold
- 删除项: 删掉了 intake 的 `human/ANSWERS.json` 字面、validator 的 `<lane>` 占位、basis 的「seed 无需已有 BASIS.md」隐含假设；没有新增 gate。
- 归属文件: `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `snapshots/surface/assembled.json`, `tests/contracts/preset-instruction-truth.spec.ts`

## Deviation Register

- none: no deviation from the issue's change map.
