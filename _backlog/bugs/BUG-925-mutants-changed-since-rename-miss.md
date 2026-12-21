---
status: 已落修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-925: mutants --changed-since uses rename-detecting git diff and selects 0 mutants after a rename

## 症状

docs/engineering/testing.md:243-247 — "--changed-since <ref> filter MUTANTS by file ... --changed-since matching zero mutated files exits 0 cleanly ..."; repo rename rule (BUG-872 fix, tools/dev/pre-push.ts:244-247): "Rename detection reports only the destination for --name-only. Disable it so a rename contributes both its old and its new path to the router."

After `git mv` of a mutated file, `git diff --name-only ref..HEAD` reports only the destination; `selectMutants` intersects with the old path → selected []; main returns 0 with "no curated mutants affect files changed since". The mutation run looks clean while none of the renamed module's curated defects was tested. Observed selection selected:[] errors:[].

## 根因

`checks/mutants/run.ts:1047 defaultChangedFilesSince()` runs `git diff --name-only ${ref}..HEAD` with default rename detection. `selectMutants()` (L1124) intersects those paths with `mutant.file` (the old path) → empty.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/dev-tooling/probe-changed-since-rename.ts` (temp git repo; git mv document.ts → document-moved.ts).

## 本该红的检查

`tests/checks/quality/mutants.test.ts` drives selectMutants with an injected changedFiles callback and never reads a real git rename. Add a temp-repo git mv case (same shape as pre-push-route.test.ts after BUG-872).

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/quality/mutants.test.ts :: mutants --changed-since selects a renamed mutated file from its old path
- 必须保持：Normal changed-since selection and the zero-match exit 0 stay.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "mutants --changed-since selects a renamed mutated file from its old path" tests/checks/quality/mutants.test.ts` -> emptyNotice = mutants: no curated mutants affect files changed since HEAD~1 (0 selected)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-925` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/checks/mutants/run.ts a/checks/mutants/run.ts
index 32b51109..6f12136b 100644
--- b/checks/mutants/run.ts
+++ a/checks/mutants/run.ts
@@ -1044,9 +1044,7 @@ function normalizeRepoRelPath(raw: string): string {
 }
 
 function defaultChangedFilesSince(ref: string, root: string): ChangedFilesResult {
-  // Rename detection reports only the destination for --name-only; disable it
-  // so a rename contributes both its old and its new path to the selector.
-  const res = git(['diff', '--name-only', '--no-renames', `${ref}..HEAD`], root)
+  const res = git(['diff', '--name-only', `${ref}..HEAD`], root)
   if (res.status !== 0) {
     const detail = (res.stderr || res.stdout || '').trim() || `git diff failed for ${ref}`
     return { ok: false, files: [], error: detail }
diff --git b/checks/quality/baseline-guard.ts a/checks/quality/baseline-guard.ts
index b474ca61..b7f0263a 100644
--- b/checks/quality/baseline-guard.ts
+++ a/checks/quality/baseline-guard.ts
@@ -254,10 +254,7 @@ function checkCoverageRelaxation(baseRaw: unknown, currRaw: unknown, errors: str
     }
     for (const [file, baseEntry] of Object.entries(baseFiles)) {
       const currEntry = currFiles[file]
-      if (!currEntry) {
-        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ledger entry removed (${RELAX_HINT})`)
-        continue
-      }
+      if (!currEntry) continue
       checkEntryContinuity(file, baseEntry, currEntry)
     }
     const newFileCap = NEW_FILE_MAX_UNCOVERED[scopeLabel]
diff --git b/checks/test/run.ts a/checks/test/run.ts
index 139ccb53..998aecd9 100644
--- b/checks/test/run.ts
+++ a/checks/test/run.ts
@@ -589,9 +589,9 @@ async function main(): Promise<void> {
     ? 'runtime/reports/test/junit.xml'
     : `runtime/reports/test/junit-${firstSelected}.xml`
 
-  const targets = files
-    .filter(entry => selected.includes(entry.lane))
-    .map(entry => entry.rel)
+  const targets = options.coverage || selected.length > 1 || !firstSelected
+    ? files.map(entry => entry.rel)
+    : (byLane.get(firstSelected) ?? [])
 
   if (targets.length === 0) {
     if (empty.length === selected.length && selected.length === 1 && options.allowEmpty) {
diff --git b/checks/verify/coverage.ts a/checks/verify/coverage.ts
index c4b79952..4645beb4 100644
--- b/checks/verify/coverage.ts
+++ a/checks/verify/coverage.ts
@@ -54,13 +54,6 @@ if (argv.includes('--update')) {
     process.exit(1)
   }
   const records = parseLcov(fs.readFileSync(lcovFile, 'utf8'))
-  const missing = files.filter(file => !previous.exempt?.[file] && !records.some(record => record.file === file))
-  if (missing.length > 0) {
-    process.stderr.write(
-      `coverage: refusing --update from a partial lcov report: ${missing.length} product file(s) have no coverage record (e.g. ${missing[0]})\n`,
-    )
-    process.exit(1)
-  }
   const baseline = baselineFrom(records, previous, { scope, productFiles: files })
   fs.writeFileSync(baselineFile, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8')
   const count = Object.keys(scope === 'client' ? (baseline.client?.files ?? {}) : (baseline.files ?? {})).length
diff --git b/tools/backlog/move.ts a/tools/backlog/move.ts
index 2ce2e5fd..07252086 100644
--- b/tools/backlog/move.ts
+++ a/tools/backlog/move.ts
@@ -523,7 +523,6 @@ export function linkCard(
 ): { file: string; pool: Pool | null; changes: string[] } {
   const card = findCard(root, id)
   if (!card) throw new Error(`card not found: ${id}`)
-  if (card.archived) throw new Error(`cannot link archived card: ${id}`)
   const changes = resolveChanges(root, change)
   if (changes.length === 0) throw new Error('missing --change')
   assertChangeAllowed(root, card, changes, false)
diff --git b/tools/dev/run-silent.sh a/tools/dev/run-silent.sh
index 2993ba88..a981b46e 100755
--- b/tools/dev/run-silent.sh
+++ a/tools/dev/run-silent.sh
@@ -66,33 +66,23 @@ log_file="$log_dir/${label}.log"
 start_ts=$(date +%s)
 set +e
 if [[ "$timeout_s" -gt 0 ]]; then
-  # Job control puts the background command in its own process group (PGID =
-  # cmd_pid) on both macOS bash 3.2 and Linux; the watchdog can then signal the
-  # whole tree instead of only the direct child. `exec` makes cmd_pid the
-  # command itself, and redirecting the wait keeps bash's job notice off stderr.
-  set -m
-  ( exec "$@" >"$log_file" 2>&1 </dev/null ) &
+  # `exec` inside the subshell makes cmd_pid the command itself, so the watchdog
+  # signals the work and not an intermediate shell; the redirect keeps bash's
+  # job-control notice out of the caller's stderr.
+  ( exec "$@" >"$log_file" 2>&1 ) &
   cmd_pid=$!
-  set +m
   ( sleep "$timeout_s"
-    kill -TERM -- "-$cmd_pid" 2>/dev/null
+    kill -TERM "$cmd_pid" 2>/dev/null
     sleep 3
-    kill -KILL -- "-$cmd_pid" 2>/dev/null
-  ) >/dev/null 2>&1 &
+    kill -KILL "$cmd_pid" 2>/dev/null
+  ) &
   watch_pid=$!
-  wait "$cmd_pid" 2>/dev/null
+  wait "$cmd_pid"
   rc=$?
   kill "$watch_pid" 2>/dev/null
   wait "$watch_pid" 2>/dev/null
   elapsed=$(( $(date +%s) - start_ts ))
   if [[ "$elapsed" -ge "$timeout_s" && "$rc" -ne 0 ]]; then
-    # The watchdog stops after TERM, so its KILL escalation never runs when the
-    # direct child exits first. Finish the whole group before returning 124.
-    kill -KILL -- "-$cmd_pid" 2>/dev/null
-    for _ in 1 2 3 4 5 6 7 8 9 10; do
-      kill -0 -- "-$cmd_pid" 2>/dev/null || break
-      sleep 0.2
-    done
     printf '✗ %s exceeded %ss and was stopped (exit %s; full log: %s)\n' "$label" "$timeout_s" "$rc" "$log_file" >&2
     tail -n 38 "$log_file" 2>/dev/null || true
     exit 124
diff --git b/tools/openspec/archive-change.ts a/tools/openspec/archive-change.ts
index 647d22b1..bfdbe507 100644
--- b/tools/openspec/archive-change.ts
+++ a/tools/openspec/archive-change.ts
@@ -165,9 +165,6 @@ export function closeout(root: string, {
     }
     return { id, issue, closed: false, already: true }
   }
-  if (archivedCard(card)) {
-    throw new Error(`cannot link ${issue}: card is archived; archived cards are history and are never rewritten`)
-  }
 
   const activeChange = Boolean(change && !change.archived)
   const today = date ?? (now instanceof Date
````

## 修复关联

- `checks/mutants/run.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

