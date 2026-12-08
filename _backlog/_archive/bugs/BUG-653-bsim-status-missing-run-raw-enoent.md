---
status: 已修
opened: 2026-12-09
severity: P1
fix: cockpit-route-contract-refusals
family: none
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-routes-api
review_note: backlog:prove-red BUG-653-bsim-status-missing-run-raw-enoent RED (x status on a missing run names the run instead of a lock temp file); GREEN (tests/cli/commands-errors.spec.ts)
---

# BUG-653: bsim status on a missing run exits 2 with a raw ENOENT on an internal lock temp path


## 症状

`bsim status /tmp/no-such-run` exits 2 with
`bsim: ENOENT: no such file or directory, open '/private/tmp/no-such-run/.bsim.lock.tmp-<pid>-<rand>'`.
The same verb on an existing empty directory names the real problem: `bsim: state.json missing in /tmp`.

Contract: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts:127` — `bsim status <runDir>`; the read path already names the real problem when the directory exists (`src/lib/state.ts:201-208`), so a missing run must be named too. `bsim status` is the documented "what do I do next" verb (`docs/distribution/run-playbook.md:11`).

## 根因

`status` takes the run lock before reading state (`scripts/bsim/commands/lifecycle.ts:132-139`), and `publishExclusiveToken` rethrows the `ENOENT` from creating `.bsim.lock.tmp-*` (`src/lib/state.ts:511-545`; only an archived-case hint is substituted at :530-533). The operator therefore sees an internal temp filename instead of "not a run directory". Boundary: an existing run's status and an existing empty directory's message are unchanged; the lock still serialises writers. Falsifier: after the fix, the missing-run path must name the missing run without a temp path while the existing-run path stays byte-identical.

## 复现

```sh
source tools/dev/env.sh
node packages/bizsim-pack/scripts/bsim/cli.mjs status /tmp/no-such-run-xyz; echo "exit=$?"
```
observed: `bsim: ENOENT: no such file or directory, open '/private/tmp/no-such-run-xyz/.bsim.lock.tmp-...'` / exit 2. Expected: `bsim: not a run directory: /tmp/no-such-run-xyz (state.json and RUN_RECORD.md required)` / exit 2.

## 本该红的检查

The CLI error tests cover `status` on a run directory and on an existing empty directory, but never on a missing path, so the lock's `ENOENT` was never surfaced to a test.

## 修复编组

- 编组: solo
- 不并组: BUG-643..652 属于 cockpit 路由契约家族；本卡是 CLI status names a missing run 的独立契约。

## 修好判据

`bsim status <missing>` exits 2 with a message naming the missing run and no internal temp/lock path; an existing run and an existing non-run directory keep their current output and exit codes. Boundary: `digest/calc/check/brief` on a missing run keep their current messages (they do not take the lock first).
- 永久回归: `tests/cli/commands-errors.spec.ts` :: `status on a missing run names the run instead of a lock temp file`

## 红绿证据

- 先红: 在反向补丁下 `pnpm exec vitest run --config vitest.config.ts -t "status on a missing run names the run instead of a lock temp file" tests/cli/commands-errors.spec.ts` 失败（见下 diff）
- 后绿: 同一命令在当前树通过（`pnpm test:spec` 已跑）
- 变异: `pnpm backlog:prove-red BUG-653`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index 8a9c741d..5f94731b 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -531,9 +531,6 @@ export function withLock<T>(runDir: string, fn: () => T): T {
       if (code === 'ENOENT') {
         const archived = archivedReplacementHint(dir)
         if (archived) throw new Error(archived)
-        // The lock is created inside the run directory: a missing directory is
-        // "not a run", not an errno on an internal `.bsim.lock.tmp-*` path.
-        throw new Error(`not a run directory: ${dir} (state.json and RUN_RECORD.md required)`)
       }
       if (code !== 'EEXIST') throw error
       reclaimStaleLock(lock)
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/src/lib/state.ts` (`publishExclusiveToken`), `tests/cli/commands-errors.spec.ts`
