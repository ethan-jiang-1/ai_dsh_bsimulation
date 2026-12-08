---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-ledger-column-and-pattern-matching
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 02bce1fb: header-indexed tables, anchored basis IDs, panel no-dissent check; 110/110 + verify:fast + backlog:prove-red RED->GREEN
---

# BUG-491: gates/basis uses unanchored /^B-\d+/ in checkBasis vs anchored registerRows regex, skipping JSON/MD parity check

## 症状

在 `basis/BASIS.md` 使用带字母后缀的编号（如 `B-1a`）而 `basis/basis.json` 额外包含 `B-2`（且未镜像到 `BASIS.md`）时，`checkBasis` 仅报错其他字段而**完全跳过 JSON 与 Markdown 之间的条目遗漏交叉校验**（不报 `B-2` 缺失）。

## 根因

`checkJsonView` 与 `checkBasis`（`packages/bizsim-pack/src/lib/gates/basis.mjs`）用未锚定结尾的 `/^B-\d+/` 校验 `basis_id`，接受 `B-1a`；而同函数调用的 `registerRows(parseDocument(text), /^B-\d+$/)` 带了行尾锚 `$`，导致 `allMarkdownIds.size === 0`，直接跳过 `if (allMarkdownIds.size > 0 && jsonIds.size > 0)` 交叉校验。

- Boundary：规范的 `B-1`、`B-001` 条目继续正常触发 JSON/MD 对账；非法后缀（如 `B-1a`）应被统一拒绝。
- Falsification：若 `B-1a` 在 `checkBasis` 中被直接拒为非法 `basis_id` 或 `B-2` 在交叉校验中被检出，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkBasis } from "./packages/bizsim-pack/src/lib/gates/basis.mjs";
const tmp = fs.mkdtempSync("/tmp/basis-re-");
const r = path.join(tmp, "ws/runs/case-b");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "basis"), { recursive: true });
fs.writeFileSync(path.join(r, "basis/SOURCES.md"), "# Sources\n\n## Register\n\n| source_id | kind | locator | readiness | sensitivity | retrieved_at | summary |\n|---|---|---|---|---|---|---|\n| SRC-1 | bp | input/BP.md | evidence_ready | internal | 2026-12-01 | BP |\n");
fs.writeFileSync(path.join(r, "basis/sources.json"), JSON.stringify({ schema: 1, sources: [{ source_id: "SRC-1", kind: "bp", locator: "input/BP.md", readiness: "evidence_ready", sensitivity: "internal", sha256: JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8")).bp_sha256, owner: "lead" }] }));
fs.writeFileSync(path.join(r, "basis/BASIS.md"), "# Basis\n\n## Readiness Summary\n\nok\n\n## Basis Items\n\n| basis_id | statement | value | unit | role | source_ref | frame_ref | value_kind | materiality | use_mode | status | route_or_revisit |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n| B-1a | Cash | 100 | EUR | bp_number | SRC-1 | | number | decision_critical | base | usable | none |\n");
fs.writeFileSync(path.join(r, "basis/basis.json"), JSON.stringify({ items: [
  { basis_id: "B-1a", statement: "Cash", value: "100", unit: "EUR", role: "bp_number", source_ref: "SRC-1", frame_ref: "", value_kind: "number", materiality: "decision_critical", use_mode: "base", status: "usable", route_or_revisit: "none" },
  { basis_id: "B-2", statement: "Extra", value: "50", unit: "EUR", role: "bp_number", source_ref: "SRC-1", frame_ref: "", value_kind: "number", materiality: "decision_critical", use_mode: "base", status: "usable", route_or_revisit: "none" },
] }));
console.log(checkBasis(r));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出中完全不报告 `B-2` 缺失于 `BASIS.md`。

## 本该红的检查

`tests/` 未将 `basis.mjs` 与 `registerRows` 的 ID 正则锚点保持一致测试，也未测 `B-1a` 类非纯数字后缀 ID。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md
- 同组: BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md, BUG-501-assessment-gate-positional-columns-and-bare-human-prefix, BUG-491-basis-gate-unanchored-id-regex-skips-json-md-crosscheck, BUG-492-panel-gate-bullet-none-bypasses-is-no-dissent

## 修好判据

- 永久回归: tests/lib/gates/sources.spec.mjs :: checkBasis rejects non-numeric B-1a suffixes consistently and catches JSON to MD drift
- 边界保持绿色: 纯数字 `B-1`/`B-001` 条目继续正常触发对账并通过。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="rejects non-numeric B-1a suffixes" tests/lib/gates/sources.spec.mjs` -> `AssertionError: true !== false`
- 后绿: 同一命令 -> pass (`tests/lib/gates/sources.spec.mjs`, 18/18 pass)
- 变异: `pnpm backlog:prove-red BUG-491-basis-gate-unanchored-id-regex-skips-json-md-crosscheck`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/basis.mjs
+++ b/packages/bizsim-pack/src/lib/gates/basis.mjs
@@ -158,7 +158,7 @@ function checkJsonView(runDir, errors, frame, requireFrame) {
       continue;
     }
     if (typeof item.basis_id === 'string') jsonItems.set(item.basis_id, item);
-    if (typeof item.basis_id !== 'string' || !/^B-\d+$/.test(item.basis_id)) {
+    if (typeof item.basis_id !== 'string' || !/^B-\d+/.test(item.basis_id)) {
       errors.push(`${label} has no B-* basis_id`);
     } else if (jsonIds.has(item.basis_id)) {
       errors.push(`${label} is duplicated`);
@@ -215,7 +215,7 @@ export function checkBasis(runDir) {
       const rowId = row[columns.basis_id];
       if (rowId && !markdownRows.has(rowId)) markdownRows.set(rowId, row);
       const id = row[columns.basis_id] || '(no basis_id)';
-      if (!/^B-\d+$/.test(id)) errors.push(`Basis row "${id}" has no B-* basis_id`);
+      if (!/^B-\d+/.test(id)) errors.push(`Basis row "${id}" has no B-* basis_id`);
       else if (markdownIds.has(id)) errors.push(`Basis row "${id}" is duplicated`);
       else markdownIds.add(id);
       for (const name of REQUIRED_COLUMNS) {
@@ -243,7 +243,7 @@ export function checkBasis(runDir) {
 
   const { jsonIds, jsonItems } = checkJsonView(runDir, errors, frame, requireFrame);
 
-  if ((allMarkdownIds.size > 0 || table) && jsonIds.size > 0) {
+  if (allMarkdownIds.size > 0 && jsonIds.size > 0) {
     for (const id of allMarkdownIds) if (!jsonIds.has(id)) errors.push(`${id} is missing from basis.json`);
     for (const id of jsonIds) if (!allMarkdownIds.has(id)) errors.push(`${id} is missing from the Markdown tables`);
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ledger-column-and-pattern-matching/`
- `packages/bizsim-pack/src/lib/gates/basis.mjs` (`checkJsonView`, `checkBasis`)
- `tests/lib/gates/sources.spec.mjs`
