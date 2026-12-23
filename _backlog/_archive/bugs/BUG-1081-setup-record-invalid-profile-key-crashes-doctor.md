---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-doctor-and-setup-parity
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1081-setup-record-invalid-profile-key-crashes-doctor -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1081: readSetupRegistry accepts ./../node_modules profile names and crashes doctor --json

## 症状

A `setup.json` containing profile name `".."`, `"."`, or `"node_modules"` passes `readSetupRegistry`, then throws an unhandled `Error: invalid profile name: ".."` in `doctor --json` outside its structured `setupError` catch.

## 根因

`packages/bizsim-pack/src/lib/setup-record.ts` (`readSetupRegistry`, `validateSetupRecord`) only forbids `""`, `"/"`, and `"\\"`, while `packages/bizsim-pack/scripts/bsim/env.ts` (`profileDir`) also rejects `"."`, `".."`, and `"node_modules"`. Boundary: valid profile slugs remain accepted.

## 复现

Write `setup.json` with `schema: 2, profiles: { "..": { ... profile: ".." } }`:
- `readSetupRegistry(home)` accepts `[".."]`
- `doctor.run({ flags: { home, "no-port": true, json: true } })` throws unhandled `Error: invalid profile name: ".."` (exit `2`, empty stdout).

## 本该红的检查

`setup-record` schema 与 `profileDir` 之间缺少共享校验及 `doctor --json` 负向用例。

## 修复编组

- 编组: cluster
- 共同契约: `doctor`, `start`, and `setup-record` must agree with `profileDir` and `vendor/dsh` on `dshArgs`, profile keys, `dsh.bundle.patch`, and `lstat` symlink reporting.
- 同组: BUG-1080, BUG-1081, BUG-1087, BUG-1088

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `rejects invalid profile keys like ., .., and node_modules in readSetupRegistry`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects invalid profile keys like ., .., and node_modules in readSetupRegistry" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1081-setup-record-invalid-profile-key-crashes-doctor` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/setup-record.ts a/packages/bizsim-pack/src/lib/setup-record.ts
index ad8e6480..05c4583c 100644
--- b/packages/bizsim-pack/src/lib/setup-record.ts
+++ a/packages/bizsim-pack/src/lib/setup-record.ts
@@ -165,7 +165,7 @@ export function readSetupRegistry(home: string): SetupRegistry | null {
   }
   const profiles = Object.create(null) as Record<string, SetupRecord>
   for (const [name, record] of Object.entries(value.profiles)) {
-    if (name === '' || name === '.' || name === '..' || name === 'node_modules' || name.includes('/') || name.includes('\\')) {
+    if (name === '' || name.includes('/') || name.includes('\\')) {
       throw invalid(`invalid profile key ${JSON.stringify(name)}`)
     }
     if (isPlainRecord(record) && (record.profile === undefined || record.profile === name)) {
```

## 修复关联

- `packages/bizsim-pack/src/lib/setup-record.ts` (`readSetupRegistry`, `validateSetupRecord`)
- `packages/bizsim-pack/scripts/bsim/env.ts` (`profileDir`)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`doctor.run`)
- 来源：Round 7 Hunter #2。
