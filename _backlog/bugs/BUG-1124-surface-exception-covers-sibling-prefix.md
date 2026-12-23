---
status: 修就绪
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1124: surface.ts exceptionCovers strips trailing slash so checks/foo/* matches checks/foobar

## 症状

An exception declared for `checks/foo/*` erroneously exempts sibling directories sharing the prefix (`checks/foobar`, `checks/foo-bar`).

## 根因

`checks/gates/surface.ts` (`exceptionCovers`) runs `trimSlash(target.split("*")[0] ?? "")` and then `group.startsWith(head)` without checking `group === head || group.startsWith(`${head}/`)`. Boundary: real descendants under `checks/foo/` remain covered.

## 复现

- `exceptionCovers("checks/foo/*", "checks/foobar")` → `true`
- `exceptionCovers("checks/foo/*", "checks/foo-bar")` → `true`

## 本该红的检查

`surface.test.ts` 缺少兄弟前缀目录负向测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.ts` :: `does not let wildcard exception cover sibling prefix directories`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/gates/surface.ts` (`exceptionCovers`)
- 来源：Round 7 Hunter #5。
