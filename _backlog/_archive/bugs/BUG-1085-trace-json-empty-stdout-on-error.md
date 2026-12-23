---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-cli-json-contract
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1085-trace-json-empty-stdout-on-error -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1085: bsim trace --events/--orphans --json emits empty stdout on error branches

## 症状

When `DSH_HOME` is unset, the session log is missing/unreadable, or `findWorkspaceSessions` fails, `bsim trace --events --json` and `--orphans --json` emit plain-text stderr and empty stdout, breaking JSON-parsing callers.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`trace.run`) emits JSON for `!facts.state.session_id` but forgets the `flags.json` path on the subsequent `logError`, `!lookup?.home`, `!lookup.log`, and `--orphans` failure branches. Boundary: exit code remains non-zero.

## 复现

With `state.session_id = "session-123"` and `DSH_HOME`/`BSIM_HOME` unset:
- `trace.run({ positional: ["trace", runA], flags: { events: true, json: true } })` → exit `2`, `stdout: ""`, `stderr: "bsim: DSH_HOME is unset..."`.

## 本该红的检查

`trace --json` 测试未覆盖 `DSH_HOME` 缺失与日志不可读分支的 stdout JSON 合法性。

## 修复编组

- 编组: cluster
- 共同契约: CLI commands invoked with `--json` must preserve non-zero exit codes on failure and emit structured JSON on stdout rather than empty stdout.
- 同组: BUG-1084, BUG-1085

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `emits JSON error payload on stdout for bsim trace --json failures`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "emits JSON error payload on stdout for bsim trace --json failures" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1085-trace-json-empty-stdout-on-error` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
index c362b60a..cbca615a 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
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
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`trace.run`)
- 来源：Round 7 Hunter #2。
