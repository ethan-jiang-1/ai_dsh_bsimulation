---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-gate-section-fence
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-068 RED then GREEN; pnpm test 1206, verify:fast PASS.
---

# BUG-068: gate 的 section 检查用 substring，代码块标题也能通过

## 症状

三个 gate 把“section 存在”实现成对全文的子串查找；把标题放进代码块就能通过：

```text
structure: CURRENT.md 实际 `- phase: intake`，代码块里写 `- phase: framed`
           -> runGate(run,'structure') ok:true
assessment: `## Core conclusion` 只在 fenced code block 里
           -> checkAssessment ok:true
basis: `## Readiness Summary` 只在 fenced code block 里
           -> checkBasis ok:true
```

`CURRENT.md` 实际是 stale（phase 不匹配），但 structure 仍 PASS。

## 根因

- `packages/bizsim-pack/src/lib/gates/structure.mjs` 用
  `has(read(current), '- phase: ' + state.phase)`；
- `gates/assessment.mjs` 用 `has(text, '## Core conclusion')` 与
  `has(text, '## Human decisions needed')`；
- `gates/basis.mjs` 用 `has(text, '## Readiness Summary')`。

`has()` 是大小写不敏感的全文包含，不区分 fenced code block、引用或普通 prose；
没有复用 `sectionBody`，也没有 fence-aware 的 section 解析。

## 复现

```sh
# 1) 建 quick_review，confirmFrame，advance framed；
#    把 CURRENT.md 的 - phase 改成 intake，并在代码块写 - phase: framed；
#    runGate(run,'structure') => ok:true
# 2) 复制 case-setv；把 ## Core conclusion / ## Readiness Summary
#    各放进 fenced code block；checkAssessment/checkBasis => ok:true
```


## 本该红的检查

各 gate 只测“真实 section 缺失”，没有“标题只在代码块/prose 里”的负例；
`sectionBody` 已有 fence-unaware 行为，但 gate 没用/没测 fence。

## 修好判据

- 永久回归: tests/lib/gates/artifact-gates.spec.mjs :: a heading inside a fenced block does not satisfy the gate
- 提供/复用一个 fence-aware 的 section 检测（跳过 ``` / ~~~ 块内的 `##`），
  gate 用 section 而非 `has`；CURRENT 的 phase 必须是真实行。
- 保持真实 section 的通过。

## 红绿证据

- 先红: `node --test --test-name-pattern="a heading inside a fenced block does not satisfy the gate" tests/lib/gates/artifact-gates.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-068-gate-heading-substring`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/assessment.mjs a/packages/bizsim-pack/src/lib/gates/assessment.mjs
index d6ce40e..05db433 100644
--- b/packages/bizsim-pack/src/lib/gates/assessment.mjs
+++ a/packages/bizsim-pack/src/lib/gates/assessment.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { decisionRows } from '../ledger.mjs';
 import { exists, read } from '../read.mjs';
-import { hasSection, headerValue, sectionBody } from '../md.mjs';
+import { has, headerValue, sectionBody } from '../md.mjs';
 import { readState } from '../state.mjs';
 
 const STATUSES = ['draft', 'accepted', 'revised', 'rejected'];
@@ -80,8 +80,8 @@ export function checkAssessment(runDir) {
   const assessment = path.join(runDir, 'assessment/ASSESSMENT.md');
   if (!exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] };
   const text = read(assessment);
-  if (!hasSection(text, '## Core conclusion')) errors.push('missing ## Core conclusion');
-  if (!hasSection(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed');
+  if (!has(text, '## Core conclusion')) errors.push('missing ## Core conclusion');
+  if (!has(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed');
 
   let state = null;
   try {
diff --git b/packages/bizsim-pack/src/lib/gates/basis.mjs a/packages/bizsim-pack/src/lib/gates/basis.mjs
index 49ab568..18be9a5 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.mjs
+++ a/packages/bizsim-pack/src/lib/gates/basis.mjs
@@ -1,6 +1,6 @@
 import path from 'node:path';
 import { exists, read } from '../read.mjs';
-import { hasSection, sectionTable } from '../md.mjs';
+import { has, sectionTable } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { isRecord } from '../value.mjs';
 
@@ -87,7 +87,7 @@ export function checkBasis(runDir) {
   const basis = path.join(runDir, 'basis/BASIS.md');
   if (!exists(basis)) return { ok: false, errors: ['missing basis/BASIS.md'] };
   const text = read(basis);
-  if (!hasSection(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');
+  if (!has(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');
 
   const markdownIds = new Set();
   const table = sectionTable(text, 'Basis Items');
diff --git b/packages/bizsim-pack/src/lib/gates/structure.mjs a/packages/bizsim-pack/src/lib/gates/structure.mjs
index 4d20a84..2c1ce0f 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ a/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -1,7 +1,7 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { exists, read } from '../read.mjs';
-import { hasLine } from '../md.mjs';
+import { has } from '../md.mjs';
 import { basisDigest } from '../digest.mjs';
 import { hasDecisionTypeAt } from '../ledger.mjs';
 import { readState, sha256 } from '../state.mjs';
@@ -116,7 +116,7 @@ export function checkStructure(runDir) {
       if (actual !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256');
     }
     const current = path.join(runDir, 'CURRENT.md');
-    if (exists(current) && !hasLine(read(current), `- phase: ${state.phase}`)) {
+    if (exists(current) && !has(read(current), `- phase: ${state.phase}`)) {
       errors.push('CURRENT.md is not derived from state.json (phase mismatch)');
     }
     const final = path.join(runDir, 'deliverables/FINAL.md');
```

## 修复关联

- fix: `2026-11-14-gate-section-fence`（同域 bug 共享一个 fix change）。
- oracle：`run-protocol` 的 `CURRENT.md` 派生要求；
  `openspec/specs/assessment/spec.md` 的 Core conclusion；
  `openspec/specs/simulation-basis/spec.md` 的
  Readiness Summary。
- 落地: `packages/bizsim-pack/src/lib/md.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
