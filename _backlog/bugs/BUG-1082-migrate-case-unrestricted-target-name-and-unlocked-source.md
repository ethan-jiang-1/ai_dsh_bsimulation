---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1082: migrate-case allows .hidden/.archive/non-case names in runs/, omits lockSource, and skips markers

## 症状

`bsim migrate-case` creates invisible or breaking directories (`.hidden`, `.archive`, `not-case`) directly inside `runs/`, reads the source without `lockSource: true`, and skips creating run-set markers (`.bizsim.json`/`.gitignore`) when initializing `runs/`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/migrate.ts` (`migrateCase`) omits the `/^case-/` and hidden/`_`/`.archive` guards enforced by `adopt.ts`/`case-export.ts`, omits `lockSource: true` in `withCaseMove`, and does not call `ensureRunsDir`/`writeRunSetMarker`. Boundary: valid `case-<slug>` migrations remain supported.

## 复现

- `migrateCase.run({ positional: ["migrate-case", runA, "$tmp/pack-ws/runs/.hidden"] })` → creates `.hidden/state.json`
- `migrateCase.run({ positional: ["migrate-case", runA, "$tmp/mig-ws/runs/.archive"] })` → `mig-ws/runs` has only `[".archive"]`, `listRuns` returns `[]`.

## 本该红的检查

缺少 `adopt` / `import` / `migrate-case` 三者的 `runs/` 目标命名与 marker 创建一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/cli/migrate.e2e.ts（待修时落测） :: `refuses hidden, .archive, and non-case targets in runs/ and writes markers`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/migrate.ts` (`migrateCase`)
- 来源：Round 7 Hunter #2。
