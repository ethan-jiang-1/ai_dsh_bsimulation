---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-cli-flags-contract
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1007-cli-json-ignored-trace-brief-write: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1007: CLI --json flag silently ignored by trace --events, trace --write, and brief --write

## 症状

以下三个公开 CLI 命令组合都接受 `--json` 且退出码为 `0`，但实际向 stdout 输出非 JSON 纯文本，且没有任何互斥或忽略提示：
1. `bsim trace <runDir> --events --json` 输出 `'no session log to replay'` 或纯文本时间线行。
2. `bsim trace <runDir> --write --json` 输出 `wrote <path>/TRACE.md`。
3. `bsim brief <runDir> --write --json` 输出裸 64 位 hex digest。

这与 `bsim trace --orphans --json`、`bsim pack --out ... --json`（`BUG-966` 修复后的契约）等 CLI JSON 输出契约不一致。

## 根因

Trigger → mechanism → symptom：
- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` 的 `trace.run` 在 `else if (flags.json)` 之前优先匹配 `if (flags.events)` 与 `else if (flags.write)`，直接写出纯文本并返回 `0`。
- `packages/bizsim-pack/scripts/bsim/commands/brief.ts` 的 `brief.run` 在 `if (flags.write)` 分支内直接输出 `${result.digest}\n` 并返回 `0`，忽略了 `flags.json`。

Owner：`packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`trace`）与 `packages/bizsim-pack/scripts/bsim/commands/brief.ts`（`brief`）。

Boundary：
- 不带 `--json` 的 `trace --events`、`trace --write` 与 `brief --write` 输出保持不变。
- 单独的 `trace --json`、`trace --orphans --json` 与 `brief --json` 输出保持不变。

## 复现

1. `trace --events --json` 与 `trace --write --json`（`laneC-repro2.ts` C-11）：创建带有效 `sessions/grp-1/session-c11/session.v4.jsonl` 的案件，分别调用：
   - `trace.run({ positional: ['trace', runDir], flags: { events: true, json: true } })`
   - `trace.run({ positional: ['trace', runDir], flags: { write: true, json: true } })`

观察输出：

```text
C-11 REAL OBSERVED: {
  traceEventsJsonValid: false,
  traceEventsOut: 'no session log to replay',
  traceWriteJsonValid: false,
  traceWriteOut: 'wrote /var/folders/.../ws-c11/runs/case-c11/TRACE.md'
}
```

2. `brief --write --json`：在含合法 `assessment/DECISION.json` 和 `<!-- bizsim:brief:start -->` 标记的 `ASSESSMENT.md` 案件上调用 `brief.run({ positional: ['brief', runDir], flags: { write: true, json: true } })`。

观察输出：

```text
BRIEF_OUT="de289b5bf7583d607c03a3113c22b3c387df4ebb5748997ec65591cbd63db7ca\n"
```

预期输出：传入 `--json` 时输出合法 JSON（或明确以非零退出码拒绝不支持的标志组合）。

## 本该红的检查

**缺失检查面：CLI 参数组合/执行断言**。现有测试只覆盖了 `trace --json`、`trace --orphans --json` 与 `brief --json` 单独使用，未覆盖与 `--events` / `--write` 的组合。

## 修复编组

- 编组: cluster
- 共同契约: CLI 参数解析与 `--json` / 路径标志合同不得静默忽略、覆盖或篡改调用方显式传入的参数。
- 同组: BUG-1007, BUG-1014, BUG-1015

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `trace --events/--write and brief --write honor --json or reject it explicitly`
- boundary：无 `--json` 的既有输出与单独 `--json` 行为保持不变。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/cli/commands.spec.ts -t "trace --events/--write and brief --write honor --json or reject it explicitly"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/cli/commands.spec.ts -t "trace --events/--write and brief --write honor --json or reject it explicitly"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1007-cli-json-ignored-trace-brief-write` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/brief.ts a/packages/bizsim-pack/scripts/bsim/commands/brief.ts
index 99ae36a5..3bac51ab 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/brief.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/brief.ts
@@ -16,11 +16,7 @@ export const brief = {
     if (flags.write) {
       const result = withGuardedCaseLock(runDir, () => writeBrief(runDir))
       if (!result.ok) throw new Error(result.errors.join('; '))
-      if (flags.json) {
-        process.stdout.write(`${JSON.stringify({ ok: true, digest: result.digest }, null, 2)}\n`)
-      } else {
-        process.stdout.write(`${result.digest}\n`)
-      }
+      process.stdout.write(`${result.digest}\n`)
       return 0
     }
     const status = briefStatus(runDir)
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
index cbca615a..f9d0dc94 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
@@ -8,7 +8,7 @@ import { asText, errorMessageOf } from '../../../src/lib/value.ts'
 
 /** CLI command for `bsim decide <runDir> ...`. */
 export const decide = {
-  usage: 'bsim decide <runDir> --type <frame_run|basis_authorize|review_route|research_approve|block_disposition|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--candidates <id,id,id>]   # candidates: one H1 answer, 1-3 distinct ids, [--digest <64-hex>] [--owner human|operator] [--note <text>] [--call-id <id>] [--authorize-candidates]   # authorize-candidates: frame_run confirm only, owner human',
+  usage: 'bsim decide <runDir> --type <frame_run|basis_authorize|review_route|block_disposition|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--candidates <id,id,id>]   # candidates: one H1 answer, 1-3 distinct ids, [--digest <64-hex>] [--owner human|operator] [--note <text>] [--call-id <id>] [--authorize-candidates]   # authorize-candidates: frame_run confirm only, owner human',
   positionalMax: 1,
   flags: {
     type: { type: 'string' },
@@ -175,11 +175,7 @@ export const trace = {
     if (flags.events) {
       const facts = traceFacts(runDir)
       if (!facts.state.session_id) {
-        if (flags.json) {
-          process.stdout.write(`${JSON.stringify({ session_id: null, events: [], error: 'no session linked' }, null, 2)}\n`)
-        } else {
-          process.stdout.write('no session linked; run bsim session <run> --id <sessionId>, then retry\n')
-        }
+        process.stdout.write('no session linked; run bsim session <run> --id <sessionId>, then retry\n')
         return 0
       }
       if (facts.logError) {
@@ -203,24 +199,15 @@ export const trace = {
       const tail = flags.tail === undefined ? 50 : Number(flags.tail)
       if (!Number.isInteger(tail) || tail <= 0) throw new Error('--tail must be a positive integer')
       const rows = traceEvents(runDir, { limit: tail })
-      if (flags.json) {
-        process.stdout.write(`${JSON.stringify({ session_id: facts.state.session_id, events: rows }, null, 2)}\n`)
-      } else {
-        if (rows.length === 0) process.stdout.write('no session log to replay\n')
-        for (const row of rows) {
-          // Full ISO instant: a symptom timeline can span midnight, and HH:MM:SS
-          // alone is ambiguous when grepping across days.
-          const when = row.time ? new Date(row.time).toISOString() : '--'
-          process.stdout.write(`${when} ${row.type.padEnd(18)} ${row.detail}\n`)
-        }
+      if (rows.length === 0) process.stdout.write('no session log to replay\n')
+      for (const row of rows) {
+        // Full ISO instant: a symptom timeline can span midnight, and HH:MM:SS
+        // alone is ambiguous when grepping across days.
+        const when = row.time ? new Date(row.time).toISOString() : '--'
+        process.stdout.write(`${when} ${row.type.padEnd(18)} ${row.detail}\n`)
       }
     } else if (flags.write) {
-      const written = writeTrace(runDir)
-      if (flags.json) {
-        process.stdout.write(`${JSON.stringify({ wrote: written }, null, 2)}\n`)
-      } else {
-        process.stdout.write(`wrote ${written}\n`)
-      }
+      process.stdout.write(`wrote ${writeTrace(runDir)}\n`)
     } else if (flags.json) {
       process.stdout.write(`${JSON.stringify(traceFacts(runDir), null, 2)}\n`)
     } else {
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`trace`）
- `packages/bizsim-pack/scripts/bsim/commands/brief.ts`（`brief`）
- `tests/cli/commands.spec.ts`
- 相关历史卡：`BUG-966`
