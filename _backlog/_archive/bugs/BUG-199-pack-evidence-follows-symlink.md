---
status: 已修
opened: 2026-11-22
severity: P1
fix: case-read-containment-residuals
review: agent
reviewed: 2026-11-22
reviewer: subagent:a755c31b-f6ce-4f63-99cd-90ac6a1b4ebd
review_note: backlog:prove-red BUG-199-pack-evidence-follows-symlink RED then GREEN; cluster carried BUG-200/201/204 (each RED then GREEN). REVIEW PASS (subagent a755c31b): all four owners read through caseFiles, escapes surface (pack G18, receipt G18, host throw, manual unreadable), missing/malformed boundaries hold, no test bent. Residuals recorded: the raw-case-read static rule scans lib+cockpit only so host/manual rely on their named tests; isBizSimCase folds a tampered state to false; readPresentReceipts' throw contract is covered by the receipt scenario.
---

# BUG-199: pack counts evidence through an escaping symlink

## 症状

`bsim pack` 的附录从案件内文件读证据（`basis/basis.json`、`basis/sources.json`、
`panel/verdicts/*.json`、`pev/{a,c}/iter-*/VALIDATE.md`）。当其中一个叶子是指向案件外的
symlink 时，这些读会**跟随 symlink**，把案件外的内容当成案件证据计数/渲染。

`openspec/specs/run-gates/spec.md` “Every case document read is contained” 说：
“The product SHALL read case documents through one reader … A symlink resolving outside
SHALL fail with `G18` and SHALL NOT be followed.” 这里既没走一个 reader，也没报 G18。

## 根因

`packages/bizsim-pack/src/lib/pack.mjs` 的 `evidenceAppendix`、`panelAppendix`、
`validationAppendix` 用裸 `fs.existsSync` + `fs.readFileSync` + `fs.readdirSync` 读案件文件，
而不是 `caseFiles`；它们自己的 `catch` 把任何读取失败折成 “未提供”，所以即使 symlink
指向案件外也不会暴露。`checks/gates/document-only.mjs` 的 `raw case read` 规则只覆盖
`src/lib/gates/**`、`cockpit/projection.mjs`、`cockpit/process.mjs`，`lib/pack.mjs`
不在其中，因此这条回归不会被任何 gate 抓到。boundary：正常 pack 输出逐字节不变；
缺失/畸形 basis 仍是 “未提供”；panel/sources/PEV 的正常路径不变。

## 复现

1. 取 `tests/lib/delivery/pack.e2e.mjs` 的 `case-rich` fixture；
2. 把 `runs/case-rich/basis/basis.json` 换成指向案件外 JSON 的 symlink
   （外部 JSON 的 `items` 数量与 fixture 不同）；
3. `pnpm bsim pack <case>`：附录按**外部** items 计数；
4. 期望：命令以 `G18` 失败，且不读外部内容。

## 本该红的检查

漏的是“静态规则覆盖面”：`raw case read` 的 owner 列表是手写的，`lib/pack.mjs` 从未被
纳入；也没有一条 fixture 用 escaping symlink 跑 `pack`。这不是新的检查面，是既有规则
没覆盖到的 owner。

## 修复编组

- 编组: cluster
- 共同契约: a case document read goes through the one containment reader; an escaping symlink fails G18 and is never followed; a missing file stays missing.
- 同组: BUG-200, BUG-201
- 不并组: BUG-202（run-bundle 谓词一致性，不是读路径）

## 修好判据

- 永久回归: `tests/lib/delivery/pack.e2e.mjs` :: `an escaping basis symlink fails the pack instead of counting outside evidence`
- boundary: 正常 pack 输出不变；缺失/畸形 basis 仍是 “未提供”；panel/sources/PEV 正常路径不变；
  `raw case read` 规则覆盖 `lib/pack.mjs`，且该文件不再有裸读。

## 红绿证据

- 先红: `3052c664` 的 `node --test --test-name-pattern="an escaping basis symlink fails the pack instead of counting outside evidence" tests/lib/delivery/pack.e2e.mjs`：`AssertionError: an escaping appendix symlink must fail the pack, not be counted`（pack 正常渲染，外部 3 个 usable 被计数）
- 后绿: 同一用例 PASS；affected 七个 suite 95/95；`pnpm test` 全 lane 仅两条 release-record
  用例外绿（重切 `c3699d82` 后全绿）。
- 变异: `pnpm backlog:prove-red BUG-199-pack-evidence-follows-symlink` 在下面的反向补丁上 RED，
  HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/lib/pack.mjs b/packages/bizsim-pack/src/lib/pack.mjs
index 55808a00..c9a2ecff 100644
--- a/packages/bizsim-pack/src/lib/pack.mjs
+++ b/packages/bizsim-pack/src/lib/pack.mjs
@@ -1,2 +1,3 @@
 import path from 'node:path';
+import fs from 'node:fs';
 import { readBrief } from './brief.mjs';
@@ -137,3 +138,4 @@ function line(label, value, c) {
 function caseText(files, rel) {
-  return files.exists(rel) ? files.read(rel) : null;
+  const target = path.join(files.root, rel);
+  return fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
 }
```

## 修复关联

- 读 owner: `packages/bizsim-pack/src/lib/pack.mjs`（`caseText` + `evidenceAppendix` / `scenarioAppendix` / `panelAppendix` / `validationAppendix`）
- 唯一 reader: `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles`）
- 机械 guard: `checks/gates/document-only.mjs` 的 `raw case read` owner 列表（新增 `lib/pack.mjs`、`lib/present-receipt.mjs`）
- 回归: `tests/lib/delivery/pack.e2e.mjs`
- change: `case-read-containment-residuals`（primary）
