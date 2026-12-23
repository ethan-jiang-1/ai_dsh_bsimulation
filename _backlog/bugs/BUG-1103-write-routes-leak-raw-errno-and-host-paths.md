---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1103: Cockpit write routes leak raw EACCES errno and host absolute paths on unhandled fs errors

## 症状

Residual after Round 6 `BUG-1036` (which fixed symlink settings / missing workspace / dup slug): under `EACCES`/`EPERM`/`ENOSPC`, `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, and `POST /bizsim/intake/import` still return raw kernel errno and full host absolute paths in HTTP 400 JSON bodies.

## 根因

`packages/bizsim-pack/src/cockpit/routes.ts` (`newCaseRoute`, `runSettingsRoute` POST, `intakeImportRoute`) falls through to raw `rawMessage`/`msg` for fs errors outside narrow allowlists. Boundary: legitimate validation errors keep their `code` and `field`.

## 复现

- `chmod 0o500 ws` + `POST /bizsim/cases/new` → `400 {"error":"EACCES: permission denied, mkdir '/private/var/.../ws/runs'","code":"EACCES"}`
- `chmod 0o500 ws` + `POST /bizsim/run-settings` → `400 {"error":"EACCES: permission denied, mkdir '/private/var/.../ws/runs'","code":"EACCES"}`
- `chmod 0o000 src-dir/secret.md` + `POST /bizsim/intake/import` → `400 {"error":"EACCES: permission denied, open '/private/var/.../src-dir/secret.md'","code":"EACCES"}`

## 本该红的检查

写路由故障注入测试未覆盖 `chmod 0o500`/`0o000` 下的 `EACCES` 路径脱敏。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/cockpit/routes-boundary.spec.ts（待修时落测） :: `redacts host paths and raw errno on EACCES across write routes`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`newCaseRoute`, `runSettingsRoute`, `intakeImportRoute`)
- 关联：Round 6 `BUG-1036` 未收口残留。
- 来源：Round 7 Hunter #4。
