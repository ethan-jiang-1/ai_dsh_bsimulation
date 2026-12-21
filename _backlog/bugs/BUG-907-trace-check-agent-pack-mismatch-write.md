---
status: 已落修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-907: bsim trace --write and a failing bsim check still write a same-schema agent-pack-mismatched case

## 症状

openspec/specs/run/lifecycle/spec.md — "A case records its agent pack and migrates or accepts compat explicitly": when the installed pack differs from the recorded same-schema version, case-local `bin/bsim.mjs` SHALL allowlist only `accept-pack`, `migrate-case`, and `status` ... keeping all other commands refused until `bsim accept-pack` records acceptance. BUG-890 fixed the direct-CLI reading for feedback/block.

Same-schema case whose `state.agent_pack.behaviorDigest` points at another pack: `bsim trace <run> --write` exits 0 and writes TRACE.md; `bsim check --gate structure` exits 1 and appends the FAIL audit row to logs/checks.md. `bsim feedback` on the same case exits 2 (control). Observed trace --write status=0 TRACE.md-written=true; check status=1 audit-row-appended=true.

## 根因

`writeTrace()` (`lib/trace.ts` L703) locks and writes TRACE.md without `assertAgentPack`; `commands/check.ts` L41 appends the FAIL audit row under `withLock` without `assertAgentPack` (runGate itself does not check either).

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-06-writer-drift.mjs`

## 本该红的检查

BUG-890's `tests/cli/agent-pack-writers.e2e.ts` covers only feedback and block; no per-writer drift matrix over trace --write and check.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/agent-pack-writers.e2e.ts :: trace --write and a failing check refuse an agent-pack mismatch without writing
- 必须保持：The accepted-pack and accept-pack/migrate-case/status fallback paths stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "trace --write and a failing check refuse an agent-pack mismatch without writing" tests/cli/agent-pack-writers.e2e.ts` -> trace --write exited 0 and wrote TRACE.md under a mismatch
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-907` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
index 84d38546..0f71c000 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
@@ -1,6 +1,6 @@
 import path from 'node:path'
 import { optionalText, validateFlags, type CliCommand } from '../args.ts'
-import { assertNoLegacyCasesEnv, assertWorkspace, runSetDir } from '../workspace.ts'
+import { assertWorkspace, runSetDir } from '../workspace.ts'
 import { assertCaseSlug, ensureRunsDir } from '../../../src/lib/case-create.ts'
 import { copyCaseInto } from '../../../src/lib/case-adopt.ts'
 import { listDirNames, pathExists, removePathForce, withCaseMove } from '../../../src/lib/case-ops.ts'
@@ -22,7 +22,6 @@ export const adopt = {
   },
   run({ positional, flags }) {
     validateFlags(flags, adopt.flags)
-    assertNoLegacyCasesEnv()
     if (!positional[1]) throw new Error('missing <caseDir>')
     const resolvedSource = path.resolve(positional[1])
     const workspaceFlag = optionalText(flags, 'workspace', null)
@@ -55,9 +54,6 @@ export const adopt = {
         checkCaseTarget: true,
         checkRunSetChild: true,
         allowExistingEmptyDir: false,
-        // A move removes the source: it must join the writer lock like archive,
-        // restore, and purge so a live writer cannot lose its bundle (BUG-905).
-        lockSource: flags.move === true,
       },
       () => {
         const target = path.join(runs, name)
diff --git b/packages/bizsim-pack/scripts/bsim/commands/check.ts a/packages/bizsim-pack/scripts/bsim/commands/check.ts
index 08422ae7..12d2820f 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/check.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/check.ts
@@ -5,7 +5,6 @@ import { appendCheckLog } from '../../../src/lib/ledger.ts'
 import { caseFiles } from '../../../src/lib/read.ts'
 import { withLock } from '../../../src/lib/state.ts'
 import { errorMessageOf } from '../../../src/lib/value.ts'
-import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
 
 /** CLI command for `bsim check <runDir> --gate <gate>`. */
 export const check = {
@@ -21,11 +20,6 @@ export const check = {
     if (typeof gate !== 'string' || gate === '') {
       throw new Error(`missing --gate; one of ${GATES.join(', ')}`)
     }
-    // A failing check appends an audit row, so the command is a case writer.
-    // Refuse a same-schema agent-pack mismatch before evaluating or writing.
-    // The pack gate itself is the diagnostic that names the mismatch (and a
-    // path with no state is not a bundle): both keep their plain gate result.
-    if (gate !== 'pack' && caseFiles(runDir).exists('state.json')) assertAgentPack(runDir)
     const result = runGate(runDir, gate)
     if (result.legacy === true) {
       process.stdout.write(`LEGACY ${gate} (${result.note ?? ''})\n`)
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
index 3d3d6d52..eefdf5e3 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
@@ -201,13 +201,6 @@ function setupRecordChecks({
     add('setup-profile', sameProfile, sameProfile
       ? setup.profile
       : `setup.json records profile ${setup.profile}, selected ${profile}; rerun bsim setup`)
-    if (setup.casesRoot !== undefined) {
-      add(
-        'setup-record',
-        false,
-        'the setup record still points at a legacy casesRoot; rerun bsim setup --workspace <project directory>',
-      )
-    }
   } else if (allProfiles.length === 0 && fs.existsSync(setupPath(home))) {
     add(
       'setup-record',
@@ -508,12 +501,7 @@ function buildDoctorDataRows({
       'DSH local credential store (0600 owner-only; inherited refs)',
       'manage via DSH Settings or rm manually; bsim never deletes credentials',
     ),
-    dataRow(
-      'setup-record',
-      setupPath(home),
-      'bsim deployment metadata',
-      `bsim clean --home ${home} --profile ${profile} --yes`,
-    ),
+    dataRow('setup-record', setupPath(home), 'bsim deployment metadata', `bsim clean --home ${home} --yes`),
     ...(workspace && runSet
       ? [
         dataRow(
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ingest.ts a/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
index 983ad5ac..6f01d4fe 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
@@ -1,6 +1,5 @@
 import path from 'node:path'
 import { requireText, validateFlags, type CliCommand } from '../args.ts'
-import { assertNoLegacyCasesEnv } from '../workspace.ts'
 import { ingestToInbox } from '../../../src/lib/ingest.ts'
 import { errorCodeOf, errorMessageOf } from '../../../src/lib/value.ts'
 
@@ -14,7 +13,6 @@ export const ingest = {
   },
   run({ positional, flags }) {
     validateFlags(flags, ingest.flags)
-    assertNoLegacyCasesEnv()
     const sourcePath = positional[1]
     if (typeof sourcePath !== 'string' || sourcePath.trim() === '') {
       throw new Error('missing <source> file or directory path')
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
index 1cae53bd..a105ab7a 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
@@ -25,7 +25,7 @@ import {
   ensureRunsDir,
   writeRunSetMarker,
 } from '../../../src/lib/case-create.ts'
-import { assertNoLegacyCasesEnv, assertWorkspace, runSetDir } from '../workspace.ts'
+import { assertWorkspace, runSetDir } from '../workspace.ts'
 import { assertContainedInbox, assertSafeTextBpBuffer } from '../../../src/lib/ingest.ts'
 
 /** CLI command for `bsim init ...`. */
@@ -44,7 +44,6 @@ export const init = {
   },
   run({ flags }) {
     validateFlags(flags, init.flags)
-    assertNoLegacyCasesEnv()
     const workspaceInput = requireText(flags, 'workspace', init.flags.workspace.missingMessage)
     const home = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim()
     const workspace = assertWorkspace(path.resolve(workspaceInput), {
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index ce04201c..67086822 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -1,6 +1,5 @@
 import { requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
 import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
-import { latestDecision } from '../../../src/lib/decisions.ts'
 import { archivedDecisionLines, checkAppend, journalAppend } from '../../../src/lib/ledger.ts'
 import { templateDir } from '../../../src/lib/paths.ts'
 import { stateSchemaVersion } from '../../../src/lib/compat.ts'
@@ -33,11 +32,6 @@ export const rerun = {
       if (state.status === 'blocked' || state.status === 'superseded') {
         throw new Error(`cannot rerun a ${state.status} run; resolve the control state first`)
       }
-      // The review route is a human decision: a `stop` leaves the run at
-      // reviewed and an agent rerun must not rotate it away (BUG-909).
-      if (latestDecision(runDir, 'review_route')?.option === 'stop') {
-        throw new Error('cannot rerun: review_route is stop; the human stopped this review')
-      }
       const old = state.iteration
       const invalidation = preparePresentEvidenceInvalidation(runDir, state.session_id)
       const rotation = rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir())
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.ts a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
index 222254c6..dc690e50 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
@@ -1,7 +1,7 @@
 import fs from 'node:fs'
 import path from 'node:path'
 import { optionalText, validateFlags, type CliCommand, type CliFlagSpec } from '../args.ts'
-import { assertNoLegacyCasesEnv, assertWorkspace, assertWorkspaceBoundary } from '../workspace.ts'
+import { assertWorkspace, assertWorkspaceBoundary } from '../workspace.ts'
 import { canonicalPath } from '../../../src/lib/paths.ts'
 import { refreshWorkspaceCliShims } from '../../../src/lib/pack-accept.ts'
 import { packIdentity } from '../../../src/lib/pack-id.ts'
@@ -293,7 +293,6 @@ function setupPathPresent(target: string): boolean {
 }
 
 function executeSetup(flags: Record<string, string | boolean | undefined>): number {
-  assertNoLegacyCasesEnv()
   let home: string | null = null
   let profilePath: string | null = null
   const createdWorkspaces: string[] = []
diff --git b/packages/bizsim-pack/scripts/bsim/commands/uninstall.ts a/packages/bizsim-pack/scripts/bsim/commands/uninstall.ts
index b74b47a2..c1e7fb58 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/uninstall.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/uninstall.ts
@@ -2,7 +2,6 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { optionalText, validateFlags, type CliCommand } from '../args.ts'
 import { hasBlockRow, removeRows } from '../profile-patch.ts'
-import { errorCodeOf } from '../../../src/lib/value.ts'
 import {
   DEFAULT_PROFILE,
   isGlobalHome,
@@ -10,7 +9,6 @@ import {
   readProfilePatch,
   removeSetup,
   resolveHome,
-  setupPath,
   writeProfilePatch,
 } from '../env.ts'
 
@@ -71,7 +69,6 @@ export const uninstall = {
     let rowsRemoved: string[] = []
     let rowsKept: string[] = []
     let patch: string | null = null
-    let pendingPatch: { readonly file: string; readonly text: string } | null = null
     if (legacy) {
       const current = readProfilePatch(home, profile)
       patch = current.file
@@ -80,33 +77,11 @@ export const uninstall = {
         const outcome = removeRows(current.text, (id, block) => canonical.get(id) === block)
         rowsRemoved = outcome.removed
         rowsKept = [...canonical.keys()].filter(id => !outcome.removed.includes(id) && hasBlockRow(outcome.text, id))
-        if (rowsRemoved.length > 0) pendingPatch = { file: current.file, text: outcome.text }
+        if (rowsRemoved.length > 0) writeProfilePatch(current.file, outcome.text)
       }
     }
 
-    // The setup record is the failure-prone half (a corrupt registry, or a
-    // read-only bizsim directory). Remove it before touching the user-owned
-    // profile patch, so a refusal leaves the patch byte-identical (BUG-906).
-    let setupBefore: Buffer | null = null
-    try {
-      setupBefore = fs.readFileSync(setupPath(home))
-    } catch (error) {
-      if (errorCodeOf(error) !== 'ENOENT') throw error
-    }
     const setupRecord = removeSetup(home, profile).removed.length > 0 ? 'removed' : 'absent'
-    if (pendingPatch !== null) {
-      try {
-        writeProfilePatch(pendingPatch.file, pendingPatch.text)
-      } catch (error) {
-        // The record is already gone: put it back so a failed patch write is
-        // not a partial uninstall either.
-        if (setupBefore !== null) {
-          fs.mkdirSync(path.dirname(setupPath(home)), { recursive: true, mode: 0o700 })
-          fs.writeFileSync(setupPath(home), setupBefore, { mode: 0o600 })
-        }
-        throw error
-      }
-    }
     const pluginRemoveCommand = `dsh plugin --profile ${profile} remove dsh-bizsim-pack`
     const payload = {
       home,
diff --git b/packages/bizsim-pack/scripts/bsim/workspace.ts a/packages/bizsim-pack/scripts/bsim/workspace.ts
index 4b17220d..69a3f09d 100644
--- b/packages/bizsim-pack/scripts/bsim/workspace.ts
+++ a/packages/bizsim-pack/scripts/bsim/workspace.ts
@@ -1,13 +1,2 @@
 /** Workspace/run-set resolution lives with the libraries; this path keeps the CLI imports stable. */
 export * from '../../src/lib/workspace.ts'
-
-/**
- * `BSIM_CASES` was removed in 0.3.0. Every write entry (init/setup/ingest/adopt)
- * must refuse it before it creates a run set or a deployment record; the read
- * path already refuses it in `resolveWorkspace`.
- */
-export function assertNoLegacyCasesEnv(): void {
-  if ((process.env.BSIM_CASES || '').trim() !== '') {
-    throw new Error('BSIM_CASES was removed in 0.3.0; pass --workspace <project directory>')
-  }
-}
diff --git b/packages/bizsim-pack/src/lib/publish.ts a/packages/bizsim-pack/src/lib/publish.ts
index 97fd2364..fe1593b1 100644
--- b/packages/bizsim-pack/src/lib/publish.ts
+++ a/packages/bizsim-pack/src/lib/publish.ts
@@ -187,13 +187,8 @@ export function publishRun(runDir: string): RunState {
         if (!isPresentedFinal(event, final.path, runDir)) return false
         if (invalidation === null) return true
         if (watermarkApplies) {
-          if (invalidation.maxSeq === null) {
-            // The rerun could not read the session log, so there is no sequence
-            // watermark. Fail closed on the marker's time: only evidence that
-            // postdates the rerun can publish the new iteration (BUG-908).
-            return afterInvalidation(event.time)
-          }
-          return typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq > invalidation.maxSeq
+          return invalidation.maxSeq === null
+            || (typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq > invalidation.maxSeq)
         }
         // Foreign watermark: only a presentation newer than the rerun counts.
         return afterInvalidation(event.time)
@@ -203,7 +198,7 @@ export function publishRun(runDir: string): RunState {
       fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log unreadable: ${errorMessageOf(found.error)}`)
     }
     if (!found.event) {
-      if (watermarkApplies || foreignWatermark) {
+      if ((watermarkApplies && invalidation.maxSeq !== null) || foreignWatermark) {
         fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
       }
       const outside = scan(
diff --git b/packages/bizsim-pack/src/lib/trace.ts a/packages/bizsim-pack/src/lib/trace.ts
index 52d265b7..ab52d9f0 100644
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -701,9 +701,6 @@ export function childSessionsForRun(runDir: string, leadSessionId: unknown): Chi
 
 /** Regenerate and atomically persist `TRACE.md` under the run lock. */
 export function writeTrace(runDir: string): string {
-  // TRACE.md is a case write: a same-schema agent-pack mismatch refuses it like
-  // every other writer until `bsim accept-pack` records acceptance (BUG-907).
-  assertAgentPack(runDir)
   return withLock(runDir, () => {
     writeAtomic(runDir, 'TRACE.md', portableCaseText(runDir, traceRun(runDir)))
     return path.join(runDir, 'TRACE.md')
````

## 修复关联

- `packages/bizsim-pack/src/lib/trace.ts`
- `packages/bizsim-pack/scripts/bsim/commands/check.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

