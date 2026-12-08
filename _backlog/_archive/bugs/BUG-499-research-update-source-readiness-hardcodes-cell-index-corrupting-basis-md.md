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

# BUG-499: research updateSourceReadiness hardcodes cells[5] and cells[0] overwriting wrong column when BASIS.md ## Sources is reordered

## 症状

`gates/sources.mjs` 与 `digest.mjs` 允许 `BASIS.md` `## Sources` 表头按任意列顺序排列，并通过表头名定位 `readiness`；但调用 `updateSourceReadiness(runDir, 'SRC-2', 'evidence_ready')`（对应 `bsim research accept`）时，若列序与默认不同，它会保留 `readiness` 为 `needs_check` 不变，反而把 `owner` 列（第 6 列）覆盖成 `evidence_ready`，破坏 `BASIS.md` 与摘要校验。

## 根因

`updateSourceReadiness`（`packages/bizsim-pack/src/lib/research.mjs`）硬编码按 `cells[0] === sourceId` 匹配行并覆写 `cells[5] = readiness`，既未解析 `table.headers` 索引 `source_id` / `readiness`，且直接使用原始 `doc.lines[i]` 拆分，容易与 `table.headers` 顺序脱节。

- Boundary：默认列顺序的 `## Sources` 更新结果不变；重排列或含可缺省中间列时必须严格依据 `table.headers` 找 `source_id` 与 `readiness` 列。
- Falsification：若在列序为 `source_id | readiness | kind | sensitivity | locator | owner` 时调用 `updateSourceReadiness(..., 'SRC-2', 'evidence_ready')`，`readiness` 更新为 `'evidence_ready'` 且 `owner` 保持 `'analyst'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { updateSourceReadiness } from "./packages/bizsim-pack/src/lib/research.mjs";
const tmp = fs.mkdtempSync("/tmp/res-col-");
const r = path.join(tmp, "ws/runs/case-r");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "basis"), { recursive: true });
fs.writeFileSync(path.join(r, "basis/BASIS.md"), [
  "# Basis", "", "## Sources", "",
  "| source_id | readiness | kind | sensitivity | locator | owner |",
  "|---|---|---|---|---|---|",
  "| SRC-2 | needs_check | public_web | public | https://example.com | analyst |",
].join("\n"));
updateSourceReadiness(r, "SRC-2", "evidence_ready");
console.log(fs.readFileSync(path.join(r, "basis/BASIS.md"), "utf8"));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出行变成 `| SRC-2 | needs_check | public_web | public | https://example.com | evidence_ready |`。

## 本该红的检查

`tests/` 仅在标准默认列顺序下测试 `updateSourceReadiness` 与 `bsim research accept`，未测非默认列顺的 `## Sources` 表头。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `run/gates` — Markdown 台账读写与门禁解析（`research`/`assessment`/`basis`/`panel`）必须按表头列名定位并用锚定格式校验。
- 同组: BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md, BUG-501-assessment-gate-positional-columns-and-bare-human-prefix, BUG-491-basis-gate-unanchored-id-regex-skips-json-md-crosscheck, BUG-492-panel-gate-bullet-none-bypasses-is-no-dissent
- 不并组: BUG-494, BUG-495, BUG-500, BUG-505 (document grammar & swallowed gate errors)

## 修好判据

- 永久回归: tests/lib/method/research.e2e.mjs :: updateSourceReadiness resolves source_id and readiness by column header order instead of fixed indices
- 边界保持绿色: 默认 8 列顺序 `## Sources` 追加与就绪更新保持原转义及结果不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="updateSourceReadiness resolves source_id and readiness" tests/lib/method/research.e2e.mjs` -> `actual: 'needs_check' !== 'evidence_ready'`
- 后绿: 同一命令 -> pass (`tests/lib/method/research.e2e.mjs`, 11/11 pass)
- 变异: `pnpm backlog:prove-red BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/research.mjs
+++ b/packages/bizsim-pack/src/lib/research.mjs
@@ -102,21 +102,7 @@ export function writeSources(runDir, data) {
   writeJson(runDir, SOURCES_FILE, data);
 }
 
-/** @param {any} source @param {readonly string[] | null} [headers] */
-function sourceRow(source, headers = null) {
-  const byHeader = {
-    source_id: source.source_id,
-    kind: source.kind,
-    locator: source.locator,
-    owner: source.owner,
-    sha256: source.sha256,
-    readiness: source.readiness,
-    sensitivity: source.sensitivity,
-    note: source.note ?? '',
-  };
-  if (Array.isArray(headers) && headers.length > 0) {
-    return tableRow(headers.map((header) => byHeader[String(header).trim().toLowerCase()] ?? ''));
-  }
+function sourceRow(source) {
   return tableRow([source.source_id, source.kind, source.locator, source.owner, source.sha256, source.readiness, source.sensitivity, source.note ?? '']);
 }
 
@@ -128,7 +114,7 @@ export function appendSourceRow(runDir, source) {
   const table = tableOf(section);
   if (!table) throw new Error('basis/BASIS.md ## Sources has no table');
   const lines = [...doc.lines];
-  lines.splice(table.endLine, 0, sourceRow(source, table.headers));
+  lines.splice(table.endLine, 0, sourceRow(source));
   writeAtomic(runDir, 'basis/BASIS.md', lines.join('\n'));
 }
 
@@ -137,18 +123,12 @@ export function updateSourceReadiness(runDir, sourceId, readiness) {
   const doc = parseDocument(caseFiles(runDir).read('basis/BASIS.md'));
   const table = tableOf(findSection(doc, 'Sources'));
   if (!table) throw new Error(`source ${sourceId} is missing from ## Sources`);
-  const headers = table.headers.map((header) => String(header).trim().toLowerCase());
-  const idCol = headers.indexOf('source_id');
-  const readinessCol = headers.indexOf('readiness');
-  if (idCol < 0 || readinessCol < 0) {
-    throw new Error('basis/BASIS.md ## Sources table must include source_id and readiness columns');
-  }
   const lines = [...doc.lines];
   let updated = false;
   for (let i = table.startLine + 2; i < table.endLine; i += 1) {
     const cells = splitRow(lines[i]);
-    if (cells[idCol] === sourceId) {
-      cells[readinessCol] = escapeMdCell(readiness);
+    if (cells[0] === sourceId) {
+      cells[5] = readiness;
       lines[i] = `| ${cells.join(' | ')} |`;
       updated = true;
       break;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ledger-column-and-pattern-matching/`
- `packages/bizsim-pack/src/lib/research.mjs` (`updateSourceReadiness`, `appendSourceRow`, `sourceRow`)
- `tests/lib/method/research.e2e.mjs`
