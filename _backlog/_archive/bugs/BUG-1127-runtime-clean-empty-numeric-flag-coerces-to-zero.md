---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1127-runtime-clean-empty-numeric-flag-coerces-to-zero RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1127: runtime-clean coerces empty --ttl-days "" / --keep-logs "" to 0, disabling cleanup retention

## 症状

Passing `--ttl-days "" --keep-logs ""` silently coerces both flags to `0` (`Number("") === 0`), disabling TTL and log retention and scheduling all `tmp/` entries and logs for deletion (also accepts fractional values like `1.5`).

## 根因

`tools/dev/runtime-clean.ts` (`parseCli`) uses `Number(argv[idx + 1])` without rejecting blank strings or non-integers. Boundary: explicit `0` or positive integers stay accepted per CLI contract.

## 复现

`node tools/dev/runtime-clean.ts --ttl-days "" --keep-logs ""` exited `0` (dry-run) accepting both empty flags (`573 target(s), 139.0 MB`).

## 本该红的检查

`runtime-clean.test.ts` 缺少空串与非整数数值参数反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/dev/runtime-clean.test.ts` :: `rejects empty or non-integer --ttl-days and --keep-logs flags`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects empty or non-integer --ttl-days and --keep-logs flags" tests/checks/dev/runtime-clean.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1127-runtime-clean-empty-numeric-flag-coerces-to-zero`（反向补丁见下）

```diff
diff --git b/tools/dev/runtime-clean.ts a/tools/dev/runtime-clean.ts
index 44bd59d0..84ff3432 100644
--- b/tools/dev/runtime-clean.ts
+++ a/tools/dev/runtime-clean.ts
@@ -530,10 +530,8 @@ function parseCli(argv: string[]): CliOptions {
   const num = (flag: string, fallback: number): number => {
     const idx = argv.indexOf(flag)
     if (idx < 0) return fallback
-    const raw = argv[idx + 1]
-    if (raw === undefined || !/^\d+$/.test(raw)) throw new Error(`invalid number for ${flag}`)
-    const value = Number(raw)
-    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`invalid number for ${flag}`)
+    const value = Number(argv[idx + 1])
+    if (!Number.isFinite(value) || value < 0) throw new Error(`invalid number for ${flag}`)
     return value
   }
   return {
```

## 修复关联

- `tests/checks/dev/runtime-clean.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `tools/dev/runtime-clean.ts` (`parseCli`)
- 来源：Round 7 Hunter #5。
