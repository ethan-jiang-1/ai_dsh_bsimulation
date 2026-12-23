---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1083-cli-allow-flag-like-swallows-inline-flag -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1083: parseCommand and isHelpRequest fail to strip =value when checking knownFlag

## 症状

Passing `--text --source=system` swallows `--source=system` as the literal value of `--text`, and `feedback runA --text --source=system --help` prints full help instead of rejecting the missing `--text` value.

## 根因

`packages/bizsim-pack/scripts/bsim/args.ts` (`parseCommand`) and `packages/bizsim-pack/scripts/bsim/cli-main.ts` (`isHelpRequest`) check `Object.hasOwn(schema, next.slice(2))` without stripping `=value`. Boundary: arbitrary non-flag text values starting with `--` remain allowed for `allowFlagLike` flags.

## 复现

- `parseCommand(["--text", "--source=system"], { text: { type: "string", allowFlagLike: true }, source: { type: "string" } })` → `{"positional":[],"flags":{"text":"--source=system"}}`
- `cliMain(["feedback", runA, "--text", "--source=system", "--help"])` → prints help instead of error.

## 本该红的检查

CLI `args.ts` 测试未覆盖 `allowFlagLike` 后紧跟 `--known=value` 的情况。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `strips inline =value when checking knownFlag in parseCommand and isHelpRequest`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "strips inline =value when checking knownFlag in parseCommand and isHelpRequest" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1083-cli-allow-flag-like-swallows-inline-flag` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/args.ts a/packages/bizsim-pack/scripts/bsim/args.ts
index dd119f2c..5cce897d 100644
--- b/packages/bizsim-pack/scripts/bsim/args.ts
+++ a/packages/bizsim-pack/scripts/bsim/args.ts
@@ -114,10 +114,7 @@ export function parseCommand(argv: readonly string[], schema: Readonly<Record<st
     }
     const next = argv[i + 1]
     const looksLikeFlag = next !== undefined && next.startsWith('--')
-    const nextRawKey = next !== undefined && next.startsWith('--') ? next.slice(2) : ''
-    const nextEq = nextRawKey.indexOf('=')
-    const nextKey = nextEq >= 0 ? nextRawKey.slice(0, nextEq) : nextRawKey
-    const knownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, nextKey)
+    const knownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2))
     const literalValue = looksLikeFlag && spec.allowFlagLike === true && !knownFlag
     if (next === undefined || next.trim() === '' || (looksLikeFlag && !literalValue)) {
       throw missingValueError(key, spec)
diff --git b/packages/bizsim-pack/scripts/bsim/cli-main.ts a/packages/bizsim-pack/scripts/bsim/cli-main.ts
index 456a5c84..9757b0e0 100644
--- b/packages/bizsim-pack/scripts/bsim/cli-main.ts
+++ a/packages/bizsim-pack/scripts/bsim/cli-main.ts
@@ -104,17 +104,11 @@ function isHelpRequest(raw: readonly string[]): boolean {
     const spec = schema[key]
     if (eqIdx >= 0) continue
     const next = raw[i + 1]
-    const nextRawKey = next !== undefined && next.startsWith('--') ? next.slice(2) : ''
-    const nextEq = nextRawKey.indexOf('=')
-    const nextKey = nextEq >= 0 ? nextRawKey.slice(0, nextEq) : nextRawKey
-    const knownNext = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, nextKey)
+    const knownNext = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2))
     const takesValue = next !== undefined && (!next.startsWith('--') || (spec?.allowFlagLike === true && !knownNext))
-    if (spec && spec.type !== 'boolean' && spec.type !== 'removed') {
-      if (takesValue) {
-        i += 1
-      } else if (next !== undefined && next !== '--help') {
-        return false
-      }
+    if (spec && spec.type !== 'boolean' && spec.type !== 'removed'
+      && takesValue) {
+      i += 1
     }
   }
   return false
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/args.ts` (`parseCommand`)
- `packages/bizsim-pack/scripts/bsim/cli-main.ts` (`isHelpRequest`)
- 来源：Round 7 Hunter #2。
