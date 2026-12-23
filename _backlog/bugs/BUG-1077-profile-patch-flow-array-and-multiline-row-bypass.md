---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-profile-patch-yaml
---

# BUG-1077: profile-patch skips unsupported-shape refusal for --- prefix and multiline flow rows

## 症状

Valid YAML overlays starting with `---` before a flow array or containing a multiline flow mapping silently return `{ found: false, unsupported: null }` instead of failing loudly with an unsupported-shape error.

## 根因

`packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`nonEmptyFlowArray`, `flowWorkspaceRow`) checks `text.startsWith("[")` without skipping `---` and matches single-line `[^\n]*` only. Boundary: standard block rows and empty `[]` stay accepted.

## 复现

- `findBlockRow("---\n[{ id: workspace-controller, disabled: true }]\n", "workspace-controller")` → `{"found":false,"unsupported":null}`
- `findBlockRow("- {\n  id: workspace-controller,\n  disabled: true\n}\n", "workspace-controller")` → `{"found":false,"unsupported":null}`

## 本该红的检查

`profile-patch` 单元测试未覆盖 YAML 文档分隔符 `---` 与多行 flow mapping。

## 修复编组

- 编组: cluster
- 共同契约: `scripts/bsim/profile-patch.ts` must parse and serialize `cordis.patch.yml` consistently with upstream `vendor/dsh` YAML array overlay contracts.
- 同组: BUG-1075, BUG-1076, BUG-1077

## 修好判据

- 永久回归: tests/cli/profile-patch.spec.ts（待修时落测） :: `refuses --- flow arrays and multiline flow mappings`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`nonEmptyFlowArray`, `flowWorkspaceRow`, `findBlockRow`)
- 来源：Round 7 Hunter #2。
