---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-hitl-answer-integrity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-488 RED then GREEN
---

# BUG-488: readOperatorAnswerBatch silently strips non-string selections, allows duplicates, and throws on malformed question.options

## 症状

`readOperatorAnswerBatch`（文档契约声明对任何畸形、不完整或模糊输入返回 `null` 委托下一回答者，绝不猜测或崩溃）实际存在三处违约行为：

1. `human/ANSWERS.json` 中 `selected: ['OptA', 123, 'OptA']` 时，既静默丢弃非法元素 `123`，又放行 `multiSelect: true` 下的重复选项 `['OptA', 'OptA']`；
2. 当宿主 `question.options` 含非对象元素 `[null]` 时，直接抛出 `TypeError: Cannot read properties of null (reading 'label')` 而未返回 `null`。

## 根因

`readOperatorAnswerBatch`（`packages/bizsim-pack/src/hitl/answers.mjs`）用 `.filter((item) => typeof item === 'string')` 丢弃非法类型而非整批拒绝；用 `Set` 检查选项归属而未核对 `new Set(selected).size === selected.length`；并在 `question.options.map((option) => option.label)` 前未判断 `isRecord(option)`。

- Boundary：合法去重字符串数组和 `custom` 文本的正常无头 H0 自动应答保持不变。
- Falsification：若 `selected: ['OptA', 123]`、`selected: ['OptA', 'OptA']` 与 `question.options: [null]` 均安全返回 `null`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readOperatorAnswerBatch } from "./packages/bizsim-pack/src/hitl/answers.mjs";
const tmp = fs.mkdtempSync("/tmp/ans-");
const r = path.join(tmp, "ws/runs/case-a");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "human"), { recursive: true });
fs.writeFileSync(path.join(r, "human/ANSWERS.json"), JSON.stringify({
  schema: 1, operatorSupplied: true, answers: { q1: { selected: ["OptA", 123, "OptA"] } },
}));
console.log("dup+nonstring:", readOperatorAnswerBatch(r, [{ id: "q1", multiSelect: true, options: [{ label: "OptA" }] }]));
try { console.log("null opt:", readOperatorAnswerBatch(r, [{ id: "q1", options: [null] }])); } catch (e) { console.log("THREW:", e.message); }
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`dup+nonstring: { answers: [ { id: 'q1', selected: [ 'OptA', 'OptA' ] } ] }`；`THREW: Cannot read properties of null (reading 'label')`。

## 本该红的检查

`tests/hitl/` 仅测了缺失/合法答案，未测数组混入非字符串、多选重复值与畸形 `question.options` 元素。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-514-pre-execute-allows-lead-forge-human-answers-self-approving-h0
- 同组: BUG-514-pre-execute-allows-lead-forge-human-answers-self-approving-h0, BUG-488-hitl-answers-strips-nonstring-allows-dups-crashes-null-option

## 修好判据

- 永久回归: tests/hitl/hitl.spec.mjs :: readOperatorAnswerBatch rejects non-string selections, duplicates, and malformed question options
- 边界保持绿色: 合法去重 `selected` 与 `custom` 文本批处理仍正常返回应答。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="rejects non-string selections" tests/hitl/hitl.spec.mjs` -> `AssertionError: actual { answers: [{ id: 'q1', selected: ['OptA'] }] } !== null`
- 后绿: 同一命令 -> pass (`tests/hitl/hitl.spec.mjs`, 10/10 pass)
- 变异: `pnpm backlog:prove-red BUG-488-hitl-answers-strips-nonstring-allows-dups-crashes-null-option`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/hitl/answers.mjs
+++ b/packages/bizsim-pack/src/hitl/answers.mjs
@@ -21,18 +21,13 @@ export function readOperatorAnswerBatch(runDir, questions) {
     if (!isRecord(question) || typeof question.id !== 'string' || question.id.length === 0) return null;
     const entry = data.answers[question.id];
     if (!isRecord(entry)) return null;
-    let selected = [];
-    if (entry.selected !== undefined) {
-      if (!Array.isArray(entry.selected) || entry.selected.some((item) => typeof item !== 'string')) return null;
-      selected = entry.selected;
-    }
-    if (new Set(selected).size !== selected.length) return null;
+    const selected = Array.isArray(entry.selected)
+      ? entry.selected.filter((item) => typeof item === 'string')
+      : [];
     const custom = typeof entry.custom === 'string' && entry.custom.trim() !== '' ? entry.custom : undefined;
     if (selected.length === 0 && custom === undefined) return null;
     if (selected.length > 0) {
-      if (!Array.isArray(question.options) || question.options.some((opt) => !isRecord(opt) || typeof opt.label !== 'string')) {
-        return null;
-      }
+      if (!Array.isArray(question.options)) return null;
       const labels = new Set(question.options.map((option) => option.label));
       if (selected.some((label) => !labels.has(label))) return null;
       if (question.multiSelect !== true && selected.length !== 1) return null;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-hitl-answer-integrity/`
- `packages/bizsim-pack/src/hitl/answers.mjs` (`readOperatorAnswerBatch`)
- `tests/hitl/hitl.spec.mjs`
