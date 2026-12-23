---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: none
---

# BUG-1071: role-guard tools/result release omits str_replace_editor and reverses baseDir precedence

## 症状

After a panelist first verdict write fails before creating the file, it can be permanently blocked from writing its corrected verdict path for the rest of the host process (`BIZSIM_ROLE_WRITE_SCOPE: panelist session already owns a different verdict file`).

## 根因

`packages/bizsim-pack/src/hitl/role-guard.ts` (`installHostToolGuards` vs `evaluateGuardedInvocation`): (1) `tools/result` checks `if (!WRITE_TOOLS.has(toolName)) return`, omitting `str_replace_editor` even though `isWriteInvocation` reserves `ownedVerdicts` for non-`view` `str_replace_editor` calls; (2) `baseDir` puts `scope.run ?? scope.cases[0] ?? scope.workspace` before `effectiveWorkingDirOf`, reversing `evaluateGuardedInvocation` precedence. Boundary: successful writes and other panelist sessions remain locked.

## 复现

- `str_replace_editor(create, "panel/verdicts/market.json")` allowed → `tools/result { isError: true }` → retry `financial.json` → `BIZSIM_ROLE_WRITE_SCOPE`.
- `write("runs/case-b/panel/verdicts/tech.json")` with `effectiveWorkingDirOf = ws` allowed → `tools/result { isError: true }` → retry `ops.json` → `BIZSIM_ROLE_WRITE_SCOPE`.

## 本该红的检查

`panelist` 失败回滚测试未覆盖 `str_replace_editor` 与 `effectiveWorkingDirOf !== scope.cases[0]` 相对路径场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/hitl/role-guard.spec.ts（待修时落测） :: `releases panelist verdict reservation on failed str_replace_editor and cwd-relative writes`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/hitl/role-guard.ts` (`installHostToolGuards`, `evaluateGuardedInvocation`)
- 来源：Round 7 Hunter #1。
