---
status: 已修
opened: 2026-12-25
severity: P1
source: gate
fix: round8-rule-enforcement-truth
family: static-gate-syntactic-proxy
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-rule-enforcement
review_note: pnpm backlog:prove-red BUG-1186-charter-detector-h3-last-wins → RED → GREEN (batch, 2026-12-25)
---

# BUG-1186: charterDetectorRows: last Detector line wins and a ### N. invariant overwrites the previous detector (gate stays green)

## 症状

§1 是 prose-only detector，接着一个 `### 2. Two`（三个 # 的编号 heading）带 `pnpm verify`：
`rows: [{"n":"1","enforced":true,"refs":["pnpm verify"]}]`，gate errors `[]`——§1 的 prose-only
detector 被擦掉，且只产生一行。另一个变体：同一 invariant 有两条 `**Detector:**` 时后一条覆盖前一条，
只留最后一条 refs。

```text
rows: [{"n":"1","enforced":true,"refs":["pnpm verify"]}]
gate errors: []
```

## 根因

`checks/gates/charter-detectors.ts` 的 `current.refs = extractRefs(line)…` 是赋值而非累积；
heading 匹配只认 `^##\s+(\d+)\.\s+`，`### 2.` 既不匹配也不 close 前一个 invariant，于是当前 row 没关，
新 Detector 行改写旧 row。

owner: `checks/gates/charter-detectors.ts`（`charterDetectorRows`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f4-h3-merge.ts
```

## 本该红的检查

测试套件每个 invariant 只放一个 `## N.` + 一条 Detector 行。

## 修复编组

- 编组: cluster
- 共同契约: Rule-to-enforcer truth: exemption locks validate types/owners/local dates, the complexity gate checks its own allowlist shape, and charter detectors keep per-invariant no/ref state structurally.
- 同组: BUG-1185, BUG-1186, BUG-1187, BUG-1188, BUG-1189, BUG-1190, BUG-1191, BUG-1192
- 类别: static-gate-syntactic-proxy
- 第几轮: 2
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-rule-enforcement.test.ts

## 修好判据

- 永久回归: `tests/checks/gates/round8-rule-enforcement.test.ts` :: `a level-3 numbered invariant and accumulated detector lines keep their own rows`
## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a level-3 numbered invariant and accumulated detector lines keep their own rows" tests/checks/gates/round8-rule-enforcement.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1186-charter-detector-h3-last-wins` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/checks/gates/charter-detectors.ts a/checks/gates/charter-detectors.ts
index 757dbd72..f6a8f78e 100644
--- b/checks/gates/charter-detectors.ts
+++ a/checks/gates/charter-detectors.ts
@@ -131,8 +131,7 @@ export function charterDetectorRows(root: string): DetectorRow[] {
     current = null
   }
   for (const [index, line] of lines.entries()) {
-    // Numbered invariants may be written at any heading level; each one is its own row.
-    const heading = line.match(/^#{2,6}\s+(\d+)\.\s+(.*)$/)
+    const heading = line.match(/^##\s+(\d+)\.\s+(.*)$/)
     if (heading) {
       close()
       current = {
@@ -146,23 +145,16 @@ export function charterDetectorRows(root: string): DetectorRow[] {
       }
       continue
     }
-    if (/^#{1,6}\s+/.test(line)) {
+    if (/^##\s+/.test(line)) {
       close()
       continue
     }
     if (!current) continue
     if (!/^\s*-\s+\*\*[^*]*Detector[^*]*:\*\*/.test(line)) continue
+    current.refs = extractRefs(line).map(raw => classifyRef(root, raw, gates, scripts, tests))
     const none = line.match(NONE_DECLARATION)
-    if (none) {
-      // An explicit `无` wins: the reason is prose, not a detector reference.
-      current.refs = []
-      current.declaresNone = true
-      current.noneReason = (none[1] ?? '').trim()
-      continue
-    }
-    const combinedOwner = /\*\*[^*]*Owner\s*\/\s*Detector[^*]*:\*\*/.test(line)
-    const refs = extractRefs(line).map(raw => classifyRef(root, raw, gates, scripts, tests))
-    current.refs.push(...(combinedOwner ? refs.filter(ref => ref.kind !== 'doc') : refs))
+    current.declaresNone = Boolean(none)
+    current.noneReason = none ? (none[1] ?? '').trim() : null
   }
   close()
   return rows.sort((a, b) => Number(a.number) - Number(b.number))
diff --git b/checks/gates/complexity.ts a/checks/gates/complexity.ts
index deac9d5a..7cfc2c7d 100644
--- b/checks/gates/complexity.ts
+++ a/checks/gates/complexity.ts
@@ -204,12 +204,6 @@ export function complexityProblems(
       errors.push(`${row.key}: allowlist limit must be a positive integer`)
       continue
     }
-    // The complexity gate owns the same shape as baseline-guard: a reason is mandatory.
-    const reason = (entry as { reason?: unknown }).reason
-    if (typeof reason !== 'string' || reason.trim() === '') {
-      errors.push(`${row.key}: allowlist needs a reason`)
-      continue
-    }
     if (row.complexity > allowed) {
       errors.push(`${row.key}: complexity ${row.complexity} exceeds allowlist ${allowed}`)
     }
diff --git b/checks/gates/openspec.ts a/checks/gates/openspec.ts
index b9862ecf..397f482a 100644
--- b/checks/gates/openspec.ts
+++ a/checks/gates/openspec.ts
@@ -147,24 +147,6 @@ function isPlaceholderValue(value: string | null | undefined): boolean {
   return false
 }
 
-/** The Delivery Record 删除项 field only, ignoring fenced examples and sibling fields. */
-// (See BUG-1187: the earlier field() reader borrowed the next indented line and saw fence text.)
-function subtractionDeliveryValue(delivery: string): string | null {
-  let fenced = false
-  for (const line of delivery.split('\n')) {
-    if (/^\s*(?:```|~~~)/.test(line)) { fenced = !fenced; continue }
-    if (fenced) continue
-    const match = /^\s*[-*]\s+删除项\s*[:：]\s*(.*)$/.exec(line)
-    if (match) return (match[1] ?? '').trim()
-  }
-  return null
-}
-
-function isSubtractionPlaceholder(value: string): boolean {
-  const text = value.replaceAll('`', '').trim()
-  return text === '' || isPlaceholderValue(value) || /^[—–-]+$/.test(text) || /^(?:todo|none)\b/i.test(text)
-}
-
 function subSection(text: string | null | undefined, name: string): string | null {
   const lines = (text ?? '').split('\n')
   const start = lines.findIndex(line => new RegExp(`^###\\s+${name}\\s*$`, 'i').test(line.trim()))
@@ -1529,13 +1511,13 @@ export function checkChangeShape(
         }
       }
       if (revision >= 4) {
-        const value = subtractionDeliveryValue(stripComments(delivery))
+        const value = field(stripComments(delivery), SUBTRACTION_FIELD)
         if (!value) {
           errors.push(
             `Delivery Record.${SUBTRACTION_FIELD} is empty — name the rule, doc sentence, gate, or lane this change made `
             + 'redundant and deleted, or say why nothing could be deleted yet',
           )
-        } else if (isSubtractionPlaceholder(value)) {
+        } else if (isPlaceholderValue(value)) {
           errors.push(`Delivery Record.${SUBTRACTION_FIELD} is a placeholder`)
         }
       }
diff --git b/checks/quality/coverage-gate.ts a/checks/quality/coverage-gate.ts
index 16c3129b..ef732be3 100644
--- b/checks/quality/coverage-gate.ts
+++ a/checks/quality/coverage-gate.ts
@@ -1,5 +1,4 @@
 import fs from 'node:fs'
-import { localDate } from '../gates/lib.ts'
 
 export const LINE_ALLOWANCE = 2
 export const CLIENT_LINE_ALLOWANCE = 5
@@ -95,8 +94,7 @@ function lineLabel(lines: number[]): string {
 /** `YYYY-MM-DD`; an exemption or ignore must say when it stops being allowed. */
 export const EXPIRY_DATE = /^\d{4}-\d{2}-\d{2}$/
 /** The owner an exemption names: a human, not a team or a placeholder. */
-// Placeholders, teams and roles are not the named human an exemption lock needs.
-export const OWNER_ID = /^human:\s*(?!(?:<[^>]*>|(?:pending|tbd|n\/a)\b|(?:team|agent|operator|assistant|model|ai|system|bot)\b))\S.*$/i
+export const OWNER_ID = /^human:\s*\S+/
 
 export interface ExemptionClock {
   /** Today as `YYYY-MM-DD`; injected so a suite never depends on the wall clock. */
@@ -104,7 +102,7 @@ export interface ExemptionClock {
 }
 
 function today(): string {
-  return localDate()
+  return new Date().toISOString().slice(0, 10)
 }
 
 /** A YYYY-MM-DD string that is a real calendar date (2027-02-30 is not). */
@@ -121,21 +119,15 @@ export function isCalendarDate(value: string): boolean {
  */
 export function exemptionLockErrors(
   label: string,
-  entry: { owner?: unknown; expires?: unknown },
+  entry: { owner?: string | undefined; expires?: string | undefined },
   clock: ExemptionClock = {},
 ): string[] {
   const errors: string[] = []
-  const rawOwner = entry.owner
-  const owner = typeof rawOwner === 'string' ? rawOwner.trim() : ''
-  if (rawOwner !== undefined && rawOwner !== null && typeof rawOwner !== 'string') {
-    errors.push(`${label}: owner ${JSON.stringify(rawOwner)} must be human:<name>`)
-  } else if (!owner) errors.push(`${label}: needs an owner (human:<name>)`)
+  const owner = (entry.owner ?? '').trim()
+  if (!owner) errors.push(`${label}: needs an owner (human:<name>)`)
   else if (!OWNER_ID.test(owner)) errors.push(`${label}: owner "${owner}" must be human:<name>`)
-  const rawExpires = entry.expires
-  const expires = typeof rawExpires === 'string' ? rawExpires.trim() : ''
-  if (rawExpires !== undefined && rawExpires !== null && typeof rawExpires !== 'string') {
-    errors.push(`${label}: expires ${JSON.stringify(rawExpires)} must be YYYY-MM-DD`)
-  } else if (!expires) errors.push(`${label}: needs an expiry date (YYYY-MM-DD)`)
+  const expires = (entry.expires ?? '').trim()
+  if (!expires) errors.push(`${label}: needs an expiry date (YYYY-MM-DD)`)
   else if (!EXPIRY_DATE.test(expires)) errors.push(`${label}: expires "${expires}" must be YYYY-MM-DD`)
   else if (!isCalendarDate(expires)) errors.push(`${label}: expires "${expires}" is not a real calendar date`)
   else if (expires < (clock.now ?? today())) {
```

## 修复关联

- `checks/gates/charter-detectors.ts`
- 来源：Round 8 rule-enforcement hunter。
- 回归: `tests/checks/gates/round8-rule-enforcement.test.ts`
