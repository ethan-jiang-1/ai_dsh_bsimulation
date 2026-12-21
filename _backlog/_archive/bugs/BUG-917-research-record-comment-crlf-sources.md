---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-917-research-record-comment-crlf-sources RED then GREEN
---

# BUG-917: bsim research record still writes a Sources row its own checkSources rejects: URL with <!-- or CR/LF

## 症状

openspec/specs/artifacts/basis/spec.md — "Every versioned run SHALL contain `basis/sources.json` and a `BASIS.md ## Sources` table naming identical unique `SRC-*` IDs with `kind`, `locator`, `owner`, `sha256` (or `not_available`), `readiness`, and `sensitivity`."

`bsim research record` accepts a URL containing `<!--` or a newline/CR (exit 0, writes all views), then `checkSources` fails: `G21: an HTML comment is never closed` (comment open) or `SRC-2 locator disagrees between ## Sources (https://example.com/a b) and basis/sources.json (https://example.com/a\nb)` (CR/LF). Observed `[comment-open] record ACCEPTED ... checkSources.ok=false`, `[newline] ... checkSources.ok=false`, `[cr] ...`.

## 根因

`research.ts:escapeMdCell` (line 81) added backtick/backslash for BUG-881 but is still a separate implementation from `ledger.ts:cell` / `brief-render.ts:cell`: it does not neutralise `<!--` / `-->`, and it folds CR/LF to a space only in the Markdown view while `basis/sources.json` keeps the original string. `basisWithSourceRow` inserts the raw comment opener into the ## Sources row.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-research-comment.ts`

## 本该红的检查

`tests/lib/run/round2-writer-roundtrip.spec.ts` only exercises backtick and backslash URLs. No `research record → checkSources` corpus for comment delimiters or CR/LF; `validatePlan`/`record` never rejects a URL carrying those characters.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-writer-roundtrip.spec.ts :: research record round-trips a comment delimiter or CRLF URL through checkSources
- 必须保持：Backtick and backslash URLs still round-trip; ordinary URLs unchanged.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "research record round-trips a comment delimiter or CRLF URL through checkSources" tests/lib/run/round2-writer-roundtrip.spec.ts` -> "https://example.com/a<!--b": G21: an HTML comment is never closed
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-917` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index 84516cdf..ce236159 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -10,23 +10,18 @@ import { readVersionedGateState, type GateCheckResult } from './read-state.ts'
 const KINDS = ['bp', 'local_file', 'url', 'human_statement', 'model_inference', 'tool_output']
 const READINESS = ['evidence_ready', 'reference_only', 'missing', 'stale']
 const SENSITIVITY = ['public', 'internal', 'restricted', 'secret']
-/** Reverse the research table-cell escapes (backslash, pipe, backtick, comment, CR/LF). */
+/** Reverse escapeMdCell's backslash, pipe, and backtick escapes for comparison. */
 function unescapeMdCell(text: string): string {
   let out = ''
   for (let index = 0; index < text.length; index += 1) {
     const ch = text[index] ?? ''
     if (ch === '\\' && index + 1 < text.length) {
       const next = text[index + 1] ?? ''
-      if (next === '\\' || next === '|' || next === '`' || next === '!' || next === '>') {
+      if (next === '\\' || next === '|' || next === '`') {
         out += next
         index += 1
         continue
       }
-      if (next === 'n' || next === 'r') {
-        out += next === 'n' ? '\n' : '\r'
-        index += 1
-        continue
-      }
     }
     out += ch
   }
diff --git b/packages/bizsim-pack/src/lib/research.ts a/packages/bizsim-pack/src/lib/research.ts
index 0af81782..b425ed93 100644
--- b/packages/bizsim-pack/src/lib/research.ts
+++ a/packages/bizsim-pack/src/lib/research.ts
@@ -78,27 +78,8 @@ function jsonText(data: unknown): string {
   return `${JSON.stringify(data, null, 2)}\n`
 }
 
-/**
- * The shared table-cell escape. Comment delimiters are broken inside the token
- * (`<\!--`, `--\>`) so the artifact grammar never reads a source cell as an
- * HTML comment (G21); the Sources gate reverses these escapes for comparison.
- */
-function escapeMdCellBody(value: unknown): string {
-  return asText(value)
-    .replaceAll('\\', '\\\\')
-    .replaceAll('|', '\\|')
-    .replaceAll('`', '\\`')
-    .replaceAll('<!--', '<\\!--')
-    .replaceAll('-->', '--\\>')
-}
-
 function escapeMdCell(value: unknown): string {
-  return escapeMdCellBody(value).replaceAll(/[\r\n]+/g, ' ')
-}
-
-/** A cell whose value must round-trip exactly: CR/LF become `\r`/`\n` escapes. */
-function escapeMdCellExact(value: unknown): string {
-  return escapeMdCellBody(value).replaceAll('\r', '\\r').replaceAll('\n', '\\n')
+  return asText(value).replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll('`', '\\`').replaceAll(/[\r\n]+/g, ' ')
 }
 
 function tableRow(cells: readonly unknown[]): string {
@@ -343,11 +324,13 @@ function sourceRow(source: SourceEntry, headers: readonly string[] | null = null
     sensitivity: source.sensitivity,
     note: source.note ?? '',
   }
-  const names = headers && headers.length > 0
-    ? headers.map(header => header.trim().toLowerCase())
-    : ['source_id', 'kind', 'locator', 'owner', 'sha256', 'readiness', 'sensitivity', 'note']
-  const cells = names.map(name => (name === 'locator' ? escapeMdCellExact(byHeader[name] ?? '') : escapeMdCell(byHeader[name] ?? '')))
-  return `| ${cells.join(' | ')} |`
+  if (headers && headers.length > 0) {
+    return tableRow(headers.map(header => byHeader[header.trim().toLowerCase()] ?? ''))
+  }
+  return tableRow([
+    source.source_id, source.kind, source.locator, source.owner,
+    source.sha256, source.readiness, source.sensitivity, source.note ?? '',
+  ])
 }
 
 /** The BASIS text with one source row appended (the JSON is the machine view). */
````

## 修复关联

- `packages/bizsim-pack/src/lib/research.ts`
- `packages/bizsim-pack/src/lib/ledger.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

