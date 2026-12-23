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
review_note: backlog:prove-red BUG-1126-lint-native-config-drops-rust-rules-with-js-plugins RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1126: ensureNativeOxlintConfig drops entire override block when jsPlugins is present, losing native Rust rules

## 症状

In `verify:fast` native-only mode, any `.oxlintrc.json` override that declares `jsPlugins` alongside native Rust lint rules (like `no-var`) is dropped entirely, silently skipping all native rules in that override.

## 根因

`checks/gates/lint.ts` (`ensureNativeOxlintConfig`) filters out the whole override object whenever `entry.jsPlugins.length > 0` instead of stripping only `jsPlugins` and plugin-prefixed rules. Boundary: plugin-free overrides remain unchanged.

## 复现

Input `{ overrides: [{ files: ["src/**/*.ts"], jsPlugins: ["./my-plugin.js"], rules: { "no-var": "error", "my-plugin/rule": "error" } }] }`:
- `ensureNativeOxlintConfig` writes `{"overrides": []}`.

## 本该红的检查

`lint.test.ts` 未断言原生 Rust 规则在与 `jsPlugins` 同组时仍被保留。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/lint.test.ts` :: `preserves native Rust rules when stripping jsPlugins overrides`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "preserves native Rust rules when stripping jsPlugins overrides" tests/checks/gates/lint.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1126-lint-native-config-drops-rust-rules-with-js-plugins`（反向补丁见下）

```diff
diff --git b/checks/gates/lint.ts a/checks/gates/lint.ts
index 67577e68..72b846a1 100644
--- b/checks/gates/lint.ts
+++ a/checks/gates/lint.ts
@@ -70,43 +70,18 @@ export function ensureNativeOxlintConfig(root: string): string {
   const ignorePatterns = Array.isArray(parsed.ignorePatterns)
     ? parsed.ignorePatterns.filter((entry): entry is string => typeof entry === 'string').map(rebasePattern)
     : undefined
-  const pluginNamespaceOf = (plugin: string): string => {
-    const base = plugin.trim().split('/').pop() ?? ''
-    if (plugin.startsWith('@') && plugin.includes('/')) return plugin.split('/')[0] ?? ''
-    return base.replace(/^eslint-plugin-/, '').replace(/\.[^.]+$/, '')
-  }
   const overrides = Array.isArray(parsed.overrides)
     ? parsed.overrides
-      .filter((entry): entry is OxlintOverrideLike => Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry))
+      .filter((entry): entry is OxlintOverrideLike => {
+        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false
+        const jsPlugins = (entry as OxlintOverrideLike).jsPlugins
+        return !Array.isArray(jsPlugins) || jsPlugins.length === 0
+      })
       .map((entry) => {
         const files = Array.isArray(entry.files)
           ? entry.files.filter((item): item is string => typeof item === 'string').map(rebasePattern)
           : entry.files
-        const jsPlugins = Array.isArray(entry.jsPlugins)
-          ? entry.jsPlugins.filter((item): item is string => typeof item === 'string')
-          : []
-        if (jsPlugins.length === 0) {
-          return { ...entry, ...(files !== undefined ? { files } : {}) }
-        }
-        const prefixes = jsPlugins.map(pluginNamespaceOf).filter(Boolean).map(ns => `${ns}/`)
-        const { jsPlugins: _dropPlugins, rules: rawRules, ...entryRest } = entry
-        const keptRules: Record<string, unknown> = {}
-        if (rawRules && typeof rawRules === 'object' && !Array.isArray(rawRules)) {
-          for (const [rule, level] of Object.entries(rawRules as Record<string, unknown>)) {
-            if (prefixes.some(prefix => rule.startsWith(prefix))) continue
-            keptRules[rule] = level
-          }
-        }
-        return {
-          ...entryRest,
-          ...(files !== undefined ? { files } : {}),
-          rules: keptRules,
-        }
-      })
-      .filter((entry) => {
-        const rules = (entry as OxlintOverrideLike).rules
-        if (!rules || typeof rules !== 'object' || Array.isArray(rules)) return true
-        return Object.keys(rules).length > 0
+        return { ...entry, ...(files !== undefined ? { files } : {}) }
       })
     : undefined
   const { $schema: _dropSchema, ...rest } = parsed
```

## 修复关联

- `tests/checks/gates/lint.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/gates/lint.ts` (`ensureNativeOxlintConfig`)
- 来源：Round 7 Hunter #5。
