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
review_note: pnpm backlog:prove-red BUG-1082-migrate-case-unrestricted-target-name-and-unlocked-source -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1082: migrate-case allows .hidden/.archive/non-case names in runs/, omits lockSource, and skips markers

## 症状

`bsim migrate-case` creates invisible or breaking directories (`.hidden`, `.archive`, `not-case`) directly inside `runs/`, reads the source without `lockSource: true`, and skips creating run-set markers (`.bizsim.json`/`.gitignore`) when initializing `runs/`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/migrate.ts` (`migrateCase`) omits the `/^case-/` and hidden/`_`/`.archive` guards enforced by `adopt.ts`/`case-export.ts`, omits `lockSource: true` in `withCaseMove`, and does not call `ensureRunsDir`/`writeRunSetMarker`. Boundary: valid `case-<slug>` migrations remain supported.

## 复现

- `migrateCase.run({ positional: ["migrate-case", runA, "$tmp/pack-ws/runs/.hidden"] })` → creates `.hidden/state.json`
- `migrateCase.run({ positional: ["migrate-case", runA, "$tmp/mig-ws/runs/.archive"] })` → `mig-ws/runs` has only `[".archive"]`, `listRuns` returns `[]`.

## 本该红的检查

缺少 `adopt` / `import` / `migrate-case` 三者的 `runs/` 目标命名与 marker 创建一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `refuses hidden, .archive, and non-case targets in runs/ and writes markers on migrate-case`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "refuses hidden, .archive, and non-case targets in runs/ and writes markers on migrate-case" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1082-migrate-case-unrestricted-target-name-and-unlocked-source` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
index 2b21ca24..e753c784 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
@@ -1,6 +1,5 @@
 import path from 'node:path'
 import { statusOf, validateFlags, type CliCommand } from '../args.ts'
-import { ensureRunsDir, writeRunSetMarker } from '../../../src/lib/case-create.ts'
 import {
   copyCaseTree,
   copyKernelFile,
@@ -54,8 +53,7 @@ export const migrateCase = {
     if (!positional[1] || !positional[2]) throw new Error('usage: bsim migrate-case <oldRunDir> <newRunDir>')
     const rawSource = path.resolve(positional[1])
     const rawTarget = path.resolve(positional[2])
-    const runsParent = path.dirname(rawTarget)
-    const workspace = path.dirname(runsParent)
+    const workspace = path.dirname(path.dirname(rawTarget))
 
     return withCaseMove(
       {
@@ -70,13 +68,8 @@ export const migrateCase = {
         checkCaseTarget: true,
         checkRunSetChild: true,
         allowExistingEmptyDir: true,
-        lockSource: true,
       },
       ({ targetExists }) => {
-        const targetName = path.basename(rawTarget)
-        if (path.basename(runsParent) === 'runs' && (!/^case-/.test(targetName) || targetName.startsWith('.') || targetName.startsWith('_'))) {
-          refuse(`migrate target inside runs/ must be named case-<slug> (got "${targetName}")`)
-        }
         const state = readState(rawSource)
         const declaredVersion = declaredRecordVersion(rawSource)
         if (!isSupportedSchema(state.run_schema_version) || (declaredVersion !== null && !isSupportedSchema(declaredVersion))) {
@@ -90,10 +83,6 @@ export const migrateCase = {
           at,
           bumpMeta: true,
         })
-        if (path.basename(runsParent) === 'runs') {
-          ensureRunsDir(workspace)
-          writeRunSetMarker(runsParent)
-        }
         return withStagedCaseDir(
           { target: rawTarget, prefix: `.${path.basename(rawTarget)}.migrate-`, replaceEmptyTarget: targetExists },
           (staging) => {
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/migrate.ts` (`migrateCase`)
- 来源：Round 7 Hunter #2。
