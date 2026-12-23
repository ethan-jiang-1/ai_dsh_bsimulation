---
status: 已修
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1124-surface-exception-covers-sibling-prefix RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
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

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "does not let wildcard exception cover sibling prefix directories" tests/checks/gates/surface.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1124-surface-exception-covers-sibling-prefix`（反向补丁见下）

```diff
diff --git b/checks/gates/surface.ts a/checks/gates/surface.ts
index 74c83c44..96697697 100644
--- b/checks/gates/surface.ts
+++ a/checks/gates/surface.ts
@@ -272,7 +272,7 @@ export function exceptionCovers(row: string | undefined, group: string): boolean
   const target = pathCell(row)
   const head = trimSlash(target.split('*')[0] ?? '')
   if (head === group || head.startsWith(`${group}/`)) return true
-  return target.includes('*') && head !== '' && group.startsWith(`${head}/`)
+  return target.includes('*') && head !== '' && group.startsWith(head)
 }
 
 export function isEntry(file: string): boolean {
```

## 修复关联

- `tests/checks/gates/surface.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/gates/surface.ts` (`exceptionCovers`)
- 来源：Round 7 Hunter #5。
