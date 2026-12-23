---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-profile-patch-yaml
---

# BUG-1075: removeRows / uninstall --legacy-rows emits comments-only cordis.patch.yml breaking DSH boot

## 症状

Removing the sole remaining block row when it carries a trailing comment writes a comments-only `cordis.patch.yml` without `[]`. Upstream DSH boot rejects non-array overlays with `must be a top-level YAML array of loader patch entries`.

## 根因

`packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`removeRows`, `joinRows`, `splitTrailingTrivia`) pushes `{ lines: trivia }` into `remaining`; `joinRows` treats the comment text as truthy and omits `[]`. Boundary: non-empty remaining rows and user comments are preserved.

## 复现

- `removeRows("- id: ui-trajectory\n  disabled: true\n# user trailing comment\n", id => id === "ui-trajectory")` → `{"text":"# user trailing comment\n","removed":["ui-trajectory"],"kept":[]}`
- `uninstall.run({ flags: { home, "legacy-rows": true, json: true } })`: exit `0`, writes `"# user comment kept here\n"`.

## 本该红的检查

`profile-patch` 与 `uninstall --legacy-rows` 测试未用 `vendor/dsh` `parseEntryYaml` 校验删空后含尾注文件的合法性。

## 修复编组

- 编组: cluster
- 共同契约: `scripts/bsim/profile-patch.ts` must parse and serialize `cordis.patch.yml` consistently with upstream `vendor/dsh` YAML array overlay contracts.
- 同组: BUG-1075, BUG-1076, BUG-1077

## 修好判据

- 永久回归: tests/cli/profile-patch.spec.ts（待修时落测） :: `emits valid empty YAML array when removing sole row with trailing comment`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`removeRows`, `joinRows`)
- `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts` (`uninstall.run`)
- 来源：Round 7 Hunter #2。
