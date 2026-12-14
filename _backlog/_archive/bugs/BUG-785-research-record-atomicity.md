---
status: 已修
opened: 2026-12-14
severity: P1
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-785-research-record-atomicity RED then GREEN
---

# BUG-785: research record writes results and sources, then fails the BASIS row

## 症状

`basis/BASIS.md` 换成同名目录后：

~~~text
bsim research record <case> --url ...   -> exit 2
research/results.json: 多出 SRC-2
basis/sources.json: 多出 SRC-2
research/RESULTS.md: 多出 SRC-2
basis/BASIS.md: 没有 SRC-2 行（写不进去）
~~~

重试会再分配 SRC-3，把同一 URL 的第二条结果写进 results.json；命令永远失败，两个 JSON 视图
与人类表格永久不一致。

契约：`research record` 的四个产物（results.json、RESULTS.md、sources.json、BASIS.md 的
`## Sources` 行）描述同一次采集；任一失败不得留下另三份孤儿。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/research.ts` 的 `record` 依次调用
`writeResults`（内部两次 `writeAtomic`）、`writeSources`、`appendSourceRow`（读 BASIS.md 后
再 `writeAtomic`），四段写没有共享事务；`nextSourceId` 在重试时从已写出的 sources 计算，
所以失败会递增 ID。owner 是 `record` handler + `src/lib/research.ts` 的 writer 组。

边界：正常 record 仍必须同时更新四个视图；`SOURCE_ID` 单调、`appendSourceRow` 的
`## Sources` 表头/转义规则不变；不改变 `research record` 的 phase 限制。

## 复现

~~~sh
# 在已批准 plan、init 后带 writeBasis 的 case 上：
rm <case>/basis/BASIS.md && mkdir <case>/basis/BASIS.md
node packages/bizsim-pack/scripts/bsim/cli.mjs research record <case> \
  --url https://example.test/a --sha256 <64hex> --retrieved-at <iso> \
  --license test --freshness fresh --quality high; echo exit=$?
# exit=2; "basis/BASIS.md: is a directory, not a regular file"
grep -o 'SRC-[0-9]*' <case>/research/results.json <case>/basis/sources.json
# results.json has SRC-2; sources.json has SRC-1,SRC-2; BASIS.md has no row
# retry adds SRC-3 to both JSONs
~~~

## 本该红的检查

`tests/cli/commands.spec.ts` 只有正常 record 断言，没有在 `appendSourceRow` 读/写 BASIS.md
失败时检查前三个文件。`tests/lib/method/read.spec.ts` 覆盖了单文件读失败，但没有覆盖
「多文件采集记录」的提交边界。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界）；BUG-768/780（同一契约的 decide/advance 已修，本组补完其余命令）

## 修好判据

- 永久回归: `tests/lib/method/research.e2e.ts` :: `a research record whose BASIS append fails leaves no result and no source`
- 边界: 正常 record 的四个视图一致；重试不产生 SRC-3；`nextSourceId` 单调性不变。

## 红绿证据

- 先红: `tests/lib/method/research.e2e.ts :: a research record whose BASIS append fails leaves no result and no source` 在修复前失败于 `no results machine view survives`：`research/results.json` 已写、`basis/sources.json` 已加 SRC-2（实测）。
- 后绿: 同一条用例通过：results.json/RESULTS.md 不存在、sources.json 逐字不变；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-785-research-record-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/research.ts b/packages/bizsim-pack/scripts/bsim/commands/research.ts
index e93e3797..3387e384 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/research.ts
+++ b/packages/bizsim-pack/scripts/bsim/commands/research.ts
@@ -6,6 +6,7 @@ import { appendDecision, journalAppend } from '../../../src/lib/ledger.ts'
 import {
   hasDecision,
   nextSourceId,
+  appendSourceRow,
   basisWithSourceRow,
   readPlan,
   readResults,
@@ -15,6 +16,8 @@ import {
   planDocuments,
   resultsDocuments,
   sourcesDocument,
+  writeResults,
+  writeSources,
   validatePlan,
   writePlan,
 } from '../../../src/lib/research.ts'
@@ -157,14 +160,9 @@ const record = {
         note: `research ${currentPlan.plan_id}; license ${license}; freshness ${freshness}; quality ${quality}`,
       }
       sources.sources.push(source)
-      // One capture is four views of the same row: results.json, RESULTS.md,
-      // sources.json, and the ## Sources row land together or not at all, so a
-      // retry cannot allocate SRC-3 for the same URL (BUG-785).
-      writeTransaction(runDir, [
-        ...resultsDocuments(results),
-        sourcesDocument(sources),
-        { file: 'basis/BASIS.md', text: basisWithSourceRow(runDir, source) },
-      ])
+      writeResults(runDir, results)
+      writeSources(runDir, sources)
+      appendSourceRow(runDir, source)
       return id
     })
     process.stdout.write(`${sourceId}\n`)
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/research.ts`（`record`）、
`packages/bizsim-pack/src/lib/research.ts`（`writeResults`/`writeSources`/`appendSourceRow`）、
`packages/bizsim-pack/src/lib/write.ts`（`writeTransaction`）、`tests/cli/commands.spec.ts`。
