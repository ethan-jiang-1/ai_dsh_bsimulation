---
status: 已修
opened: 2026-12-14
severity: P2
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-792-research-accept-view-atomicity RED then GREEN
---

# BUG-792: BUG-792: research accept updates sources.json, then fails the BASIS row

## 症状

在 approved plan + recorded source + `reviewed` 的 case 上，把 `basis/BASIS.md` 换成同名目录：

~~~text
bsim research accept <case> --source SRC-2 --reviewer DEC-001  -> exit 2
basis/sources.json: SRC-2 "readiness": "evidence_ready"
basis/BASIS.md:     没有 SRC-2 行（是目录）
journal.md:         没有 accept 行
~~~

两个视图对同一份 readiness 给出不同答案，命令报告失败；恢复 BASIS.md 后重试会再写一遍 journal。

契约：`run/protocol::Public research runs only from an approved frozen batch with provenance`
（"`bsim research record` and `accept` SHALL record full provenance in one auditable batch"）+
`artifacts/basis::Captured research is a reference-only source until accepted`。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/research.ts::accept` 依次调用
`writeSources`（basis/sources.json）→ `updateSourceReadiness`（basis/BASIS.md）→ `appendJournal`；
`src/lib/research.ts` 的两个 writer 各自 `writeAtomic`，三段写没有共享事务。owner 是 accept handler 与 writer 组。

边界：正常 accept 仍必须让三个视图同时更新；reviewer id、phase=reviewed、`kind=url` 的拒绝不变；
`research record` 的 SRC 单调与四视图一致（BUG-785）不变。

## 复现

1. 按 `tests/lib/method/research.e2e.ts::plannedAtBasis()` 造 case：plan → approve → advance framed,basis → record → advance simulated,reviewed。
2. `rm <case>/basis/BASIS.md && mkdir <case>/basis/BASIS.md`
3. `node packages/bizsim-pack/scripts/bsim/cli.mjs research accept <case> --source SRC-2 --reviewer DEC-001; echo exit=$?`
   → `exit=2`；`bsim: basis/BASIS.md: is a directory, not a regular file`；
   `grep -A2 SRC-2 <case>/basis/sources.json` → `evidence_ready`（实测）。

## 本该红的检查

`tests/lib/method/research.e2e.ts` 覆盖 accept 的成功路径（三视图一致）与拒绝路径；
没有一个用例让 BASIS.md 的写失败，然后读 sources.json。缺的是「同一采集的多视图 = 一次提交」这一维度。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界；它的修复先落，本组的新失败路径继承那条句子）

## 修好判据

- 永久回归: `tests/lib/method/research.e2e.ts` :: `a research accept whose BASIS write fails leaves no readiness change`
- 边界: 正常 accept 的三视图一致；record 的四视图一致（BUG-785）；reviewer/phase/kind 拒绝不变。

## 红绿证据

- 先红: `tests/lib/method/research.e2e.ts :: a research accept whose BASIS write fails leaves no readiness change` 在修复前失败于 `no readiness change survives`：`basis/sources.json` 里 SRC-2 已是 `evidence_ready`（实测）。
- 后绿: 同一条用例通过：sources.json 与 journal.md 逐字不变；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-792-research-accept-view-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/research.ts b/packages/bizsim-pack/scripts/bsim/commands/research.ts
index e93e3797..06dc7663 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/research.ts
+++ b/packages/bizsim-pack/scripts/bsim/commands/research.ts
@@ -2,7 +2,7 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { optionalText, requireDir, requireText, validateFlags, type CliCommand } from '../args.ts'
 import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
-import { appendDecision, journalAppend } from '../../../src/lib/ledger.ts'
+import { appendDecision, appendJournal, journalAppend } from '../../../src/lib/ledger.ts'
 import {
   hasDecision,
   nextSourceId,
@@ -11,6 +11,8 @@ import {
   readResults,
   readSources,
   readinessDocument,
+  updateSourceReadiness,
+  writeSources,
   researchApprovalOf,
   planDocuments,
   resultsDocuments,
@@ -196,13 +198,9 @@ const accept = {
       if (source.kind !== 'url') throw new Error(`source ${sourceId} is not a captured URL`)
       source.readiness = 'evidence_ready'
       source.reviewed_by = reviewer
-      // The readiness is one fact with two views and one journal entry; a
-      // disagreement between them is not a state anyone can act on (BUG-792).
-      writeTransaction(runDir, [
-        sourcesDocument(sources),
-        { file: 'basis/BASIS.md', text: readinessDocument(runDir, sourceId, 'evidence_ready') },
-        { ...journalAppend('lead', `Research source ${sourceId} accepted by ${reviewer}`), append: true },
-      ])
+      writeSources(runDir, sources)
+      updateSourceReadiness(runDir, sourceId, 'evidence_ready')
+      appendJournal(runDir, 'lead', `Research source ${sourceId} accepted by ${reviewer}`)
     })
     process.stdout.write(`${sourceId} -> evidence_ready (${reviewer})\n`)
     return 0
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/research.ts`（`accept`）、`packages/bizsim-pack/src/lib/research.ts`（`writeSources`/`updateSourceReadiness`）、`tests/lib/method/research.e2e.ts`。
