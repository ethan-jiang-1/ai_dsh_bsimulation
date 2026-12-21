---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-927-runner-multilane-filter-ignored RED then GREEN
---

# BUG-927: checks/test/run.ts --lane A --lane B ignores the filter and runs every lane

## 症状

checks/test/run.ts:87 usage — "usage: tsx checks/test/run.ts [--all | --lane <id>]..." (the --lane flag is repeatable); docs/engineering/testing.md:35-38 — the runner "discovers the tree, assigns each suite to exactly one lane" and `pnpm test:spec` / `test:checks` select a lane.

`--lane spec --lane checks` on a 4-suite fixture hands all four lane files (e2e + entry included) to vitest while the summary prints `(spec=1 checks=1)`. Observed the files handed to vitest included tests/e2e/c.e2e.ts and tests/entry/d.entry.ts; exit 0.

## 根因

`checks/test/run.ts` L592-595: `const targets = options.coverage || selected.length > 1 || !firstSelected ? files.map(entry => entry.rel) : (byLane.get(firstSelected) ?? [])`. `files` is the full discovery result, not the union of selected lanes, so any multi-lane request (or --coverage) drops the filter; the summary still prints the selected-lane counts.

## 复现

`bash runtime/round3-hunt/dev-tooling/probe-runner-multilane-filter.sh`

## 本该红的检查

No test invokes the runner with more than one --lane (executed-guard / suite-discovery use a single lane). Add a fixture test with two --lane flags asserting only those lanes' files are handed to the child runner.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/test/suite-discovery.test.ts :: multiple --lane flags run only the selected lanes
- 必须保持：Single-lane and --all selection stay as today.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "multiple --lane flags run only the selected lanes" tests/checks/test/suite-discovery.test.ts` -> files handed to vitest included tests/e2e/c.e2e.ts + tests/entry/d.entry.ts (4 vs 2)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-927` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/checks/test/run.ts a/checks/test/run.ts
index 139ccb53..998aecd9 100644
--- b/checks/test/run.ts
+++ a/checks/test/run.ts
@@ -589,9 +589,9 @@ async function main(): Promise<void> {
     ? 'runtime/reports/test/junit.xml'
     : `runtime/reports/test/junit-${firstSelected}.xml`
 
-  const targets = files
-    .filter(entry => selected.includes(entry.lane))
-    .map(entry => entry.rel)
+  const targets = options.coverage || selected.length > 1 || !firstSelected
+    ? files.map(entry => entry.rel)
+    : (byLane.get(firstSelected) ?? [])
 
   if (targets.length === 0) {
     if (empty.length === selected.length && selected.length === 1 && options.allowEmpty) {
````

## 修复关联

- `checks/test/run.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

