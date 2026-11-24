---
status: 已修
opened: 2026-11-24
severity: P1
fix: table-integrity
review: agent
reviewed: 2026-11-24
reviewer: subagent:17f5140b-112d-4ed6-8143-cbc4339c1183
review_note: backlog:prove-red BUG-261 RED then GREEN; reviewer 17f5140b APPROVE; comparison normalized for backticks/whitespace and checkBasis split so the complexity allowlist entry is gone
---

# BUG-261: basis-twin-views-disagree

## 症状

Basis 账本的两个视图（`basis/BASIS.md` 与 `basis/basis.json`）只在"id 集合"上被交叉校验，**字段值可以任意背离**，`basis`/`sources` 门禁全部 `PASS`：

| 用例 | Markdown | JSON | `check basis` | cockpit `basisCounts`（只读 JSON） |
|---|---|---|---|---|
| V1 | Readiness Summary 写 `supporting / none` | 仍是 `decision_critical` | **PASS** | `usable:1` |
| V2 | `status: usable` | `status: missing` | **PASS** | `{ missing: 1 }` |
| V3 | `value: 120` | `value: 999` | **PASS** | — |
| V4 | `materiality: decision_critical` | `materiality: supporting` | **PASS** | — |

于是同一账本同时存在两个"真相"：人读 `BASIS.md`（写着可用），Cockpit 读 `basis.json`（写着缺失），门禁对两者都不做对照。

违反的契约意图：

- `docs/design/30-simulation-method.md#L30-L32` 把 `role`/`materiality`/`use_mode` 定义为账本字段，`BASIS.md` 与 `basis.json` 是同一账本的两个视图；
- `openspec/specs/simulation-basis/spec.md` 的 "Every run owns one Basis ledger" 与 "Basis rows declare role, use, and readiness" 要求**每个 `B-*` 行**（不是每个视图各一份行）具备这些字段；
- `openspec/specs/simulation-basis/spec.md` 的 decision-critical 路由规则（`A decision-critical missing or conflicting row SHALL route human_now or hard_stop`）只在两视图**恰好都**写对时成立 —— V4 让 JSON 侧降级为 `supporting`，路由规则对该行不再适用。

## 根因

- **trigger**：`basis/BASIS.md` 的 `## Basis Items` 行与 `basis/basis.json` 的同一 `B-*` item 在 `role`、`source_ref`、`value_kind`、`value`、`unit`、`materiality`、`use_mode`、`status`、`route_or_revisit`、`frame_ref` 任一字段上取值不同；或 `## Readiness Summary` 的结论与 items 不符。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/basis.mjs` 把两个视图分别校验（Markdown 循环 → `checkFrameRef`/`checkRoute`；JSON 循环 → 同一组函数），最后只用 `allMarkdownIds` / `jsonIds` 两个 **id 集合**互相对账（`for (const id of allMarkdownIds) if (!jsonIds.has(id)) …`）。没有任何一处比较字段值，也没有任何消费者把 `## Readiness Summary` 与 items 对照。下游因此各取所需：`packages/bizsim-pack/src/cockpit/basis-counts.mjs` 只吃 JSON，`packages/bizsim-pack/src/lib/gates/sources.mjs` 的 `checkBasisRefs` 两个视图都读但只取 `source_ref` token。
- **owner**：`packages/bizsim-pack/src/lib/gates/basis.mjs`（`checkBasis` 的收口处）。
- **boundary**：两视图一致时结论不变；`value`/`unit` 在 Markdown 里允许写单位文本而 JSON 写裸数字（现存 fixture 即是如此），因此字段级对齐必须按"声明字段"（`role`/`source_ref`/`value_kind`/`materiality`/`use_mode`/`status`/`route_or_revisit`/`frame_ref`）而不是全部列；legacy 案例（无 `basis.json` 契约）不变；B/SRC 的 id 对账与 `## Coverage` 规则不变。
- **falsifier**：在 id 对账之后按 id 联结两个视图，对上述八个声明字段逐一比较（不同即报 `<id> basis.json <field> X != Basis Items Y`），并让 `## Readiness Summary` 的 `basis_refs`/`readiness_class` 与 items 的 `materiality`/`status` 对照；四个复现全部变成 `ok: false`，正常 fixture 仍 PASS。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { freshRun, writeBasis } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';
import { basisCounts } from './packages/bizsim-pack/src/cockpit/basis-counts.mjs';

const rd = (d, r) => JSON.parse(fs.readFileSync(path.join(d, r), 'utf8'));
const wr = (d, r, v) => fs.writeFileSync(path.join(d, r), JSON.stringify(v, null, 2) + '\n');
const g = (d, n) => { const r = runGate(d, n); return r.ok ? 'PASS' : 'FAIL ' + JSON.stringify(r.errors.slice(0, 2)); };

{ // V2：Markdown usable，JSON missing
  const d = freshRun({ type: 'quick_review' });
  writeBasis(d);
  const b = rd(d, 'basis/basis.json');
  b.items[0].status = 'missing';
  b.items[0].route_or_revisit = 'human_now';
  wr(d, 'basis/basis.json', b);
  console.log('MD usable / JSON missing ->', g(d, 'basis'), '| cockpit:', JSON.stringify(basisCounts(rd(d, 'basis/basis.json').items)));
}
{ // V1：Readiness Summary 与 items 不符
  const d = freshRun({ type: 'quick_review' });
  writeBasis(d);
  const p = path.join(d, 'basis/BASIS.md');
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('| decision_critical | B-001 | priced seats | none |', '| supporting | none | nothing critical | none |'));
  console.log('Readiness Summary says supporting ->', g(d, 'basis'));
}
EOF
```

实际观察：两行均为 `PASS`。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/lib/gates/artifact-gates.spec.mjs` 的每个负例都只改**一个**视图（要么只改 Markdown，要么只改 JSON），因此"两个视图各自合法、合起来矛盾"这一整类向量从未被断言；`docs/design/30-simulation-method.md` 的字段表也没有被任何测试当作对齐清单使用。

## 修复编组

- 编组: cluster
- 共同契约: 一份账本两个视图必须在声明字段上一致；只有 id 一致不算一致。
- 同组: `BUG-261`（primary），`BUG-266`（同属"表格语义未被核对"，但对象是 `frame`/`coverage` 的 id 唯一性）
- 不并组: `BUG-259`: different artifact (`decision-brief` 渲染)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `the two Basis views must agree on every declared field`
- boundary: `tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/gates/sources.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/cli/brief.e2e.mjs` 保持绿色；`writeBasis` 产出的正常 fixture 仍 PASS。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="the two Basis views must agree on every declared field" tests/lib/gates/artifact-gates.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-261-basis-twin-views-disagree`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/basis.mjs a/packages/bizsim-pack/src/lib/gates/basis.mjs
index c92dd8af..98de5256 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.mjs
+++ a/packages/bizsim-pack/src/lib/gates/basis.mjs
@@ -1,5 +1,5 @@
 import path from 'node:path';
-import { caseFiles, describeReadFailure, readJsonObject } from '../read.mjs';
+import { caseFiles } from '../read.mjs';
 import { hasSection, hasSectionContent, sectionTable } from '../md.mjs';
 import { readRunState } from './read-state.mjs';
 import { isRecord } from '../value.mjs';
@@ -114,72 +114,6 @@ function checkRoute(errors, id, status, materiality, route) {
   }
 }
 
-/**
- * One ledger, two views: an id in both must declare the same values. `value`
- * and `unit` are excluded on purpose — the Markdown view may carry a unit text
- * where the JSON carries the bare number.
- */
-function checkViewAgreement(errors, table, markdownRows, jsonItems) {
-  const DECLARED = ['role', 'source_ref', 'value_kind', 'materiality', 'use_mode', 'status', 'route_or_revisit', 'frame_ref'];
-  for (const [id, item] of jsonItems) {
-    const row = markdownRows.get(id);
-    if (!row || !table) continue;
-    for (const field of DECLARED) {
-      const column = table.headers.indexOf(field);
-      if (column < 0) continue;
-      // Authored cells may wrap a value in backticks or pad it; compare the value.
-      const cellValue = (raw) => String(raw ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
-      const left = cellValue(item[field]);
-      const right = cellValue(row[column]);
-      if (left !== right) errors.push(`${id} basis.json ${field} "${left}" != Basis Items "${right}"`);
-    }
-  }
-}
-
-/** The JSON view of the ledger: ids, items by id, and every per-item rule. */
-function checkJsonView(runDir, errors, frame, requireFrame) {
-  const jsonIds = new Set();
-  const jsonItems = new Map();
-  const result = readJsonObject(runDir, 'basis/basis.json');
-  if (!result.ok) {
-    errors.push(result.status === 'absent' ? 'missing basis/basis.json' : `basis.json: ${describeReadFailure(/** @type {any} */ (result))}`);
-    return { jsonIds, jsonItems };
-  }
-  const data = result.value;
-  if (!Array.isArray(data.items)) {
-    errors.push('basis.json items must be an array');
-    return { jsonIds, jsonItems };
-  }
-  if (data.items.length === 0) errors.push('basis.json items is empty');
-  for (const [index, item] of data.items.entries()) {
-    const label = isRecord(item) && typeof item.basis_id === 'string' ? item.basis_id : `items[${index}]`;
-    if (!isRecord(item)) {
-      errors.push(`${label} is not an object`);
-      continue;
-    }
-    if (typeof item.basis_id === 'string') jsonItems.set(item.basis_id, item);
-    if (typeof item.basis_id !== 'string' || !/^B-\d+/.test(item.basis_id)) {
-      errors.push(`${label} has no B-* basis_id`);
-    } else if (jsonIds.has(item.basis_id)) {
-      errors.push(`${label} is duplicated`);
-    } else {
-      jsonIds.add(item.basis_id);
-    }
-    for (const key of REQUIRED_COLUMNS) {
-      if (typeof item[key] !== 'string' || item[key].trim() === '') {
-        errors.push(`${label} has no ${key}`);
-      }
-    }
-    checkEnums(errors, label, item.role, item.materiality, item.use_mode);
-    if (requireFrame) {
-      if (typeof item.frame_ref !== 'string') errors.push(`${label} has no frame_ref`);
-      else checkFrameRef(errors, label, item.role, item.frame_ref, frame);
-    }
-    checkRoute(errors, label, item.status, item.materiality, item.route_or_revisit);
-  }
-  return { jsonIds, jsonItems };
-}
-
 export function checkBasis(runDir) {
   const files = caseFiles(runDir);
   const errors = [];
@@ -197,7 +131,6 @@ export function checkBasis(runDir) {
   else if (!hasSectionContent(text, 'Readiness Summary')) errors.push('## Readiness Summary has no data rows');
 
   const markdownIds = new Set();
-  const markdownRows = new Map();
   const table = sectionTable(text, 'Basis Items');
   if (!table) {
     errors.push('missing ## Basis Items table');
@@ -212,8 +145,6 @@ export function checkBasis(runDir) {
     const rows = table.data.filter((row) => row.some((cell) => cell !== ''));
     if (rows.length === 0) errors.push('no B-* row');
     for (const row of rows) {
-      const rowId = row[columns.basis_id];
-      if (rowId && !markdownRows.has(rowId)) markdownRows.set(rowId, row);
       const id = row[columns.basis_id] || '(no basis_id)';
       if (!/^B-\d+/.test(id)) errors.push(`Basis row "${id}" has no B-* basis_id`);
       else if (markdownIds.has(id)) errors.push(`Basis row "${id}" is duplicated`);
@@ -241,12 +172,51 @@ export function checkBasis(runDir) {
   // full basis.json item, so cross-check against every table row in the file.
   const allMarkdownIds = new Set(registerRows(parseDocument(text), /^B-\d+$/).map((cells) => cells[0]));
 
-  const { jsonIds, jsonItems } = checkJsonView(runDir, errors, frame, requireFrame);
+  const json = path.join(runDir, 'basis/basis.json');
+  const jsonIds = new Set();
+  if (!files.exists(json)) {
+    errors.push('missing basis/basis.json');
+  } else {
+    try {
+      const data = JSON.parse(files.read(json));
+      if (!Array.isArray(data.items)) {
+        errors.push('basis.json items must be an array');
+      } else {
+        if (data.items.length === 0) errors.push('basis.json items is empty');
+        for (const [index, item] of data.items.entries()) {
+          const label = isRecord(item) && typeof item.basis_id === 'string' ? item.basis_id : `items[${index}]`;
+          if (!isRecord(item)) {
+            errors.push(`${label} is not an object`);
+            continue;
+          }
+          if (typeof item.basis_id !== 'string' || !/^B-\d+/.test(item.basis_id)) {
+            errors.push(`${label} has no B-* basis_id`);
+          } else if (jsonIds.has(item.basis_id)) {
+            errors.push(`${label} is duplicated`);
+          } else {
+            jsonIds.add(item.basis_id);
+          }
+          for (const key of REQUIRED_COLUMNS) {
+            if (typeof item[key] !== 'string' || item[key].trim() === '') {
+              errors.push(`${label} has no ${key}`);
+            }
+          }
+          checkEnums(errors, label, item.role, item.materiality, item.use_mode);
+          if (requireFrame) {
+            if (typeof item.frame_ref !== 'string') errors.push(`${label} has no frame_ref`);
+            else checkFrameRef(errors, label, item.role, item.frame_ref, frame);
+          }
+          checkRoute(errors, label, item.status, item.materiality, item.route_or_revisit);
+        }
+      }
+    } catch (error) {
+      errors.push(`basis.json: ${error.message}`);
+    }
+  }
 
   if (allMarkdownIds.size > 0 && jsonIds.size > 0) {
     for (const id of allMarkdownIds) if (!jsonIds.has(id)) errors.push(`${id} is missing from basis.json`);
     for (const id of jsonIds) if (!allMarkdownIds.has(id)) errors.push(`${id} is missing from the Markdown tables`);
   }
-  checkViewAgreement(errors, table, markdownRows, jsonItems);
   return { ok: errors.length === 0, errors };
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/basis.mjs`（`checkBasis` 的视图对账）
- `packages/bizsim-pack/src/cockpit/basis-counts.mjs`（只读 JSON 的下游）
- `docs/design/30-simulation-method.md`（字段清单）
- `tests/lib/gates/artifact-gates.spec.mjs`
- fix change: 待开（建议 `basis-view-parity`）
