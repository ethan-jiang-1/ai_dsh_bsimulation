---
status: 已修
opened: 2026-11-22
severity: P2
fix: derived-fact-guards
review: agent
reviewed: 2026-11-22
reviewer: subagent:9d5a3c85-4633-4ca0-9996-e8fe129d25e2
review_note: backlog:prove-red BUG-210-contracts-readme-suite-count RED then GREEN; carried BUG-212-spec-current-schema-v10 (RED then GREEN). REVIEW PASS (subagent 9d5a3c85): both guards compare against their source (directory count, RUN_SCHEMA_VERSION), both carriers state the true values, no product change, and the delta keeps every existing scenario. Findings addressed after PASS: the brief requirement keeps a v11 pair and names v10 as a supported older schema, and the schema guard now fails when the phrase disappears.
---

# BUG-210: the contracts README's suite count is a stale hand copy

## 症状

`tests/contracts/README.md:6` 写 “**Thirty-one** `.spec.mjs` suites”，而目录里实际有 **33** 个
`.spec.mjs`。同一 README 的表格（doc-maps gate 强制逐个命名）是完整的，所以“数量”这句是
**唯一没有被任何 guard 覆盖的手抄事实**：两个新增 suite（`retired-entry-carrier` 迁走后新增的
`cockpit-settings-client` 等）没有更新这句话。

契约：`tests/contracts/README.md` 是该目录的唯一地图（`checks/gates/doc-maps.mjs` 的 `MAPS`），
它的开篇陈述该目录的性质与规模；`checks-layout.spec.mjs` 是同一目录的布局 guard。

## 根因

数量是手抄的派生事实，没有 owner、没有 guard：`doc-structure.spec.mjs` 只断言“每个 suite 都在
表里”，不断言“开篇数字 = 目录里的 suite 数”。新增/删除 suite 时表会被更新（因为 gate 红），
数字不会（没人检查）。

boundary：表格与其它断言不变；数字改成派生表述或与目录一致；新增一条机械 guard 让该句
不可能再次漂移。

## 复现

1. `ls tests/contracts/*.spec.mjs | wc -l` → 33；
2. `grep -n "Thirty-one" tests/contracts/README.md` → 第 6 行仍是 Thirty-one。

## 本该红的检查

`tests/contracts/doc-structure.spec.mjs` 有“tests/lib map names every suite”，但没有等价的
“contracts README count matches the directory”。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-207/209（目标解析）、BUG-208（doctor 检查）

## 修好判据

- 永久回归: `tests/contracts/doc-structure.spec.mjs` :: `the contracts README counts the suites it lists`
- boundary: README 的表格与既有断言不变；数字与目录一致（或在改写时改为不写死数量）。

## 红绿证据

- 先红: `b759716d` 的 `tests/contracts/doc-structure.spec.mjs`：`the README says Thirty-one but 33 spec suites exist`（31 !== 33）
- 后绿: 同一断言 PASS（`pnpm test` 185 files 全绿；`pnpm verify` 21 gates）。
- 变异: `pnpm backlog:prove-red BUG-210-contracts-readme-suite-count` 在下面的反向补丁上 RED（同一断言的 RED 形态（Thirty-one vs 33）），HEAD 上 GREEN。
- 评审跟进（2026-11-22）：run-gates 的 brief requirement 保留一对 v11 当前 schema 场景、v10 命名为
  “supported older schema”；schema 守卫在整句消失时也失败（不再可能空过）。
- 反向补丁（把该事实改回旧值）：

```diff
diff --git a/tests/contracts/README.md b/tests/contracts/README.md
index 4d81fa1e..18601037 100644
--- a/tests/contracts/README.md
+++ b/tests/contracts/README.md
@@ -5,3 +5,3 @@
 
-Thirty-three `.spec.mjs` suites, one subject each, all in the spec lane: in-process,
+Thirty-one `.spec.mjs` suites, one subject each, all in the spec lane: in-process,
 no child process, no model, no browser. They assert the **written and shipped
```

## 修复关联

- owner: `tests/contracts/README.md`（“Thirty-three suites”）
- guard: tests/contracts/doc-structure.spec.mjs
- 派生源: `tests/contracts/*.spec.mjs` 的实际数量
- change: `derived-fact-guards`
