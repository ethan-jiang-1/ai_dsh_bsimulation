---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-462: research.mjs writePlan 与 writeResults 未转义表格单元格中的 | 和换行符，导致生成的 Markdown 触发 G11 语法错误

## 症状

调用 `writePlan` 或 `writeResults`（`packages/bizsim-pack/src/lib/research.mjs`）写入研究计划或结果时，若 `urls[i].purpose` 或 `results[i].note` 中包含管道符 `|` 或换行符 `\n`（如 `"A | B competitor"` 或 `"Q1 | Q2\nInjected"`），生成的 `research/RESEARCH_PLAN.md` 与 `research/RESULTS.md` 表格直接被拆裂；用项目自身的 `parseDocument` 解析即报 `G11: table under document header row 1 has 3 cells, header has 2`（以及 `has 9 cells, header has 8`）结构错误。

## 根因

`packages/bizsim-pack/src/lib/research.mjs` 中 `writePlan` 和 `writeResults` 将字段直接字符串插值拼接进 Markdown 表格行（如 `| ${entry.url} | ${entry.purpose} |`、`row.note` 等所有列），既未转义 `|` 为 `\|`，也未将 `\r`/`\n` 规范化为空格（对比 `brief-render.mjs` 的 `cell()`）。trigger 为研究计划用途或来源备注中出现 `|` 或换行符，mechanism 为 Markdown 表格生成器未执行单元格转义，symptom 为自身生成的 Markdown 工件违反文档语法规则 G11。Adjacent boundary：不含特殊字符的正常 URL/备注的表格输出以及表头列定义不得改变；可通过对比传入 `'A | B'` 后 `parseDocument` 的 `documentTableIssues` 证伪。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import { writeResults } from "./packages/bizsim-pack/src/lib/research.mjs";
import { parseDocument } from "./packages/bizsim-pack/src/lib/document.mjs";
// 在任意初始化的 caseDir 上写入含 | 与 \n 的 note：
// writeResults(runDir, { schema: 1, results: [{ source_id: "S-1", url: "https://example.com", retrieved_at: "2026-12-01T00:00:00Z", sha256: "a".repeat(64), license: "public", freshness: "2026", quality: "high", note: "Q1 | Q2\nInjected" }] });
// parseDocument(fs.readFileSync(`${runDir}/research/RESULTS.md`, "utf8")).documentTableIssues
// => [{ rule: "G11", message: "table under document header row 1 has 9 cells, header has 8" }]
'
```

## 本该红的检查

`tests/` 对 `research.mjs` 的测试仅使用无 `|` / 换行的简单字符串，且未对生成的 `RESEARCH_PLAN.md` / `RESULTS.md` 回跑 `parseDocument` 检查 `documentTableIssues`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
