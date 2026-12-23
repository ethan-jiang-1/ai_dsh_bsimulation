---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: backlog:prove-red BUG-1091 RED -> GREEN (verified in task-1062 batch at 88186969); independent review APPROVED by f8aebb69 + 3434cba0
---

# BUG-1091: bsim feedback --source system spoofs block_disposition and erases open human block request

## 症状

Any caller invoking `bsim feedback --source system --text "block_disposition resume"` silently erases an open human block request without any accepted/confirmed human decision in `decisions/DECISIONS.md`.

## 根因

`packages/bizsim-pack/src/lib/ledger.ts` (`pendingBlockRequest`) clears the block whenever `source === "system" && /^block_disposition\b/.test(textVal)` without checking `disposition === "accepted"` or matching a confirmed `block_disposition` row in `decisions/DECISIONS.md`; and `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`feedback`) accepts `--source system` directly from the public CLI. Boundary: legitimate internal system resolution backed by a confirmed `decisions/DECISIONS.md` row stays supported.

## 复现

- `appendFeedback(runDir, { source: "human", text: "please approve stop", disposition: "pending", route: "human_decision" })` → `pendingBlockRequest`: `"please approve stop"`
- `appendFeedback(runDir, { source: "system", text: "block_disposition resume", disposition: "pending", route: "human_decision", evidence: "" })` → `pendingBlockRequest`: `null`.

## 本该红的检查

`pendingBlockRequest` 测试未验证伪造 `--source system` 或未确认 `block_disposition` 不得解除阻塞。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `does not clear pending block request on spoofed system feedback row without confirmed DEC-id`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "does not clear pending block request on spoofed system feedback row without confirmed DEC-id" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1091-feedback-cli-spoofs-system-clears-pending-block` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
index a58d21dd..cbca615a 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
@@ -97,7 +97,7 @@ export const block = {
 
 /** CLI command for `bsim feedback <runDir> --text <text> ...`. */
 export const feedback = {
-  usage: 'bsim feedback <runDir> --text <text> [--source human] [--disposition <state>] [--route <route>] [--evidence <ref>]',
+  usage: 'bsim feedback <runDir> --text <text> [--source human|system] [--disposition <state>] [--route <route>] [--evidence <ref>]',
   positionalMax: 1,
   flags: {
     text: { type: 'string', allowFlagLike: true },
@@ -109,12 +109,8 @@ export const feedback = {
   run({ positional, flags }) {
     validateFlags(flags, feedback.flags)
     const runDir = requireDir(positional[1])
-    const source = optionalText(flags, 'source', 'human')
-    if (source === 'system') {
-      throw new Error('bsim feedback does not accept --source system; use block_disposition or internal commands')
-    }
     const row = withGuardedCaseLock(runDir, () => appendFeedback(runDir, {
-      source,
+      source: optionalText(flags, 'source', 'human'),
       text: requireText(flags, 'text'),
       disposition: optionalText(flags, 'disposition', 'pending'),
       route: optionalText(flags, 'route', 'polish'),
@@ -153,12 +149,7 @@ export const trace = {
       try {
         sessions = findWorkspaceSessions(runDir)
       } catch (error) {
-        const msg = `cannot scan sessions: ${errorMessageOf(error)}`
-        if (flags.json) {
-          process.stdout.write(`${JSON.stringify({ run_id: state.run_id, linked_session_id: state.session_id ?? null, orphans: [], error: msg }, null, 2)}\n`)
-        } else {
-          process.stderr.write(`bsim: ${msg}\n`)
-        }
+        process.stderr.write(`bsim: cannot scan sessions: ${errorMessageOf(error)}\n`)
         return 2
       }
       const orphans = sessions.filter(entry => entry.id !== state.session_id)
@@ -191,22 +182,17 @@ export const trace = {
         }
         return 0
       }
-      const emitEventsError = (msg: string): number => {
-        if (flags.json) {
-          process.stdout.write(`${JSON.stringify({ session_id: facts.state.session_id, events: [], error: msg }, null, 2)}\n`)
-        } else {
-          process.stderr.write(`bsim: ${msg}\n`)
-        }
-        return 2
-      }
       if (facts.logError) {
-        return emitEventsError(`session log unreadable: ${facts.logError}`)
+        process.stderr.write(`bsim: session log unreadable: ${facts.logError}\n`)
+        return 2
       }
       if (!facts.lookup?.home) {
-        return emitEventsError('DSH_HOME is unset; cannot resolve the session log')
+        process.stderr.write('bsim: DSH_HOME is unset; cannot resolve the session log\n')
+        return 2
       }
       if (!facts.lookup.log) {
-        return emitEventsError(`session log not found under ${facts.lookup.sessions} for ${facts.state.session_id}`)
+        process.stderr.write(`bsim: session log not found under ${facts.lookup.sessions} for ${facts.state.session_id}\n`)
+        return 2
       }
       if (facts.cwdMismatch) {
         process.stderr.write(
diff --git b/packages/bizsim-pack/src/lib/ledger.ts a/packages/bizsim-pack/src/lib/ledger.ts
index 0f081010..f9f5fc12 100644
--- b/packages/bizsim-pack/src/lib/ledger.ts
+++ a/packages/bizsim-pack/src/lib/ledger.ts
@@ -134,11 +134,7 @@ export function archivedDecisionLines(runDir: string, iteration: string | number
     if (!(error instanceof Error && error.name === 'GrammarError')) throw error
     return []
   }
-  const ids = new Set(
-    rows
-      .filter(row => row.type === type && row.status === 'confirmed' && (type !== 'frame_run' || row.option === 'confirm'))
-      .map(row => row.id),
-  )
+  const ids = new Set(rows.filter(row => row.type === type && row.status === 'confirmed').map(row => row.id))
   const lines: string[] = []
   for (const raw of files.read(file).split('\n')) {
     const line = raw.trim()
@@ -590,16 +586,9 @@ export function pendingBlockRequest(runDir: string, problems: string[] | null =
     // Only the writer's own answer resolves a request. A free-form human row on
     // the same route (`bsim feedback --route human_decision`) is not a
     // block_disposition and must not clear one.
-    const evidence = cells[7] ?? ''
-    if (source === 'system' && disposition === 'accepted' && /^block_disposition\b/.test(textVal)) {
-      const decId = /\b(DEC-\d+)\b/.exec(evidence)?.[1] ?? null
-      const confirmed = decId !== null && decisionRows(runDir).some(
-        row => row.id === decId && row.type === 'block_disposition' && row.status === 'confirmed',
-      )
-      if (confirmed) {
-        latest = null
-        continue
-      }
+    if (source === 'system' && /^block_disposition\b/.test(textVal)) {
+      latest = null
+      continue
     }
     if (disposition === 'pending') latest = textVal
   }
```

## 修复关联

- `packages/bizsim-pack/src/lib/ledger.ts` (`pendingBlockRequest`, `appendFeedback`)
- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`feedback`)
- 来源：Round 7 Hunter #3（RE-31 隐式权限逻辑审计）。
