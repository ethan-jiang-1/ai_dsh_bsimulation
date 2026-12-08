---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-artifact-grammar-and-gate-fail-closed
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-494 RED then GREEN; 133/133 grammar/gates/defensive pass
---

# BUG-494: document scanStructure misparses single-line inline triple-backtick code span at column 0 as unclosed G4 fence

## 症状

当 Markdown 文档行首出现单行三反引号行内代码片段（例如 ```` ```foo``` ````）后跟普通文本时，`parseDocument` 误将其视为未闭合围栏代码块并报错 `{ rule: 'G4', message: 'fence opened at line 1 is never closed' }`，进而导致后续门禁失败或忽略整篇内容。

## 根因

`scanStructure`（`packages/bizsim-pack/src/lib/document.mjs`）用正则 `/^\s*(`{3,}|~{3,})(.*)$/` 识别围栏起止行，未按照 CommonMark 规范禁止反引号围栏的 info string（捕获组 2）中继续出现反引号字符 `` ` ``，从而把单行行内代码 ```` ```foo``` ```` 错误当成多行围栏开端。

- Boundary：真正的多行围栏代码块（例如 ```` ```json ```` 配对闭合 ```` ``` ````）与 `~~~` 围栏保持原有行为；真正的未闭合围栏仍报 `G4`。
- Falsification：若 `parseDocument('```foo```\nhello\n').issues` 为空且 `hello` 保持在围栏外（`fences[1] === false`），则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { parseDocument } from "./packages/bizsim-pack/src/lib/document.mjs";
console.log(parseDocument("```foo```\nhello\n").issues);
'
```

实测输出：`[ { rule: 'G4', message: 'fence opened at line 1 is never closed' } ]`。

## 本该红的检查

`tests/lib/` 中 `parseDocument` 测试未包含行首单行三反引号行内代码 ```` ```foo``` ```` 样本。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `run/gates` — Markdown 结构解析与门禁（structure/plan/scenario）必须严格按规范解析并 fail-closed 暴露原始错误。
- 同组: BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence, BUG-495-structure-gate-crlf-current-md-skips-question-mismatch, BUG-500-plan-gate-swallows-decisions-md-grammar-error, BUG-505-scenario-gate-crashes-on-null-derived-entry
- 不并组: BUG-499, BUG-501, BUG-491, BUG-492 (column-index / ID regex / dissent matching)

## 修好判据

- 永久回归: tests/lib/method/document.spec.mjs :: parseDocument ignores single-line inline triple-backtick code span while still gating unclosed multiline fences
- 边界保持绿色: 多行 ```` ```json ```` / `~~~` 围栏以及未闭合多行围栏仍报 `G4`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ignores single-line inline triple-backtick" tests/lib/method/document.spec.mjs` -> `actual: [{ rule: 'G4', message: 'fence opened at line 1 is never closed' }] !== []`
- 后绿: 同一命令 -> pass (`tests/lib/method/document.spec.mjs`, 22/22 pass)
- 变异: `pnpm backlog:prove-red BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/document.mjs
+++ b/packages/bizsim-pack/src/lib/document.mjs
@@ -238,10 +238,9 @@ export function scanStructure(lines) {
       }
       continue;
     }
-    const match = line.match(/^\s*(?:(`{3,})([^`]*)|(~{3,})(.*))$/);
+    const match = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
     if (match) {
-      const fence = match[1] ?? match[3];
-      openFence = { char: fence[0], length: fence.length, index };
+      openFence = { char: match[1][0], length: match[1].length, index };
       fences[index] = true;
       visible[index] = line;
       continue;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-artifact-grammar-and-gate-fail-closed/`
- `packages/bizsim-pack/src/lib/document.mjs` (`scanStructure`)
- `tests/lib/method/document.spec.mjs`
