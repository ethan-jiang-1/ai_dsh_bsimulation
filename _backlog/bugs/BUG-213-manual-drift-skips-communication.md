---
status: 已落修
opened: 2026-11-22
severity: P2
fix: per-item-completeness
---

# BUG-213: the manual drift check skips reference/COMMUNICATION.md

## 症状

每个新案件都会把 pack 的 `reference/` 手册复制进 run（7 个文件），但
`packages/bizsim-pack/src/lib/manual.mjs` 的 `REFERENCE_FILES` 只列了 **6** 个：漏了
`COMMUNICATION.md`。

后果（本轮已复现）：把 run 内 `reference/COMMUNICATION.md` 改脏后，
`manualDrift(runDir)` 返回 `{stale:[],missing:[],unreadable:[]}`、`describeManualDrift` 返回 `null`
——状态行说“手册与 pack 一致”，实际那份沟通规则已经过期。模块自己的注释写着
“the copy is allowed to age, but an agent must not trust it silently”，这里正是静默信任。

## 根因

`REFERENCE_FILES` 是**手抄**的文件清单，与 `packages/bizsim-pack/scaffold/templates/run/reference/`
的真实内容没有对照。新增 `COMMUNICATION.md` 时复制逻辑（按目录 cp）自动带上，清单没跟上，
没有任何 guard 会发现。boundary：真缺失仍报 missing；stale 判定不变；案件内 symlink 可读；
`MANUAL_FILES`（根目录 4 个）与 scaffold 根一致，无同类缺口。

## 复现

1. `bsim init …` 得到 `case-a1/reference/`（含 COMMUNICATION.md）；
2. `echo stale >> case-a1/reference/COMMUNICATION.md`；
3. `manualDrift(case-a1)` → 三个数组全空；期望：`stale` 含 `reference/COMMUNICATION.md`。

## 本该红的检查

`tests/lib/run/run.spec.mjs` 的 drift 用例只改 `AGENTS.md` 与 `reference/PHASES.md`（都在清单里）；
没有任何用例对照“scaffold 的 reference 文件集合 = 被检查的集合”。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: 其余（目标解析 / doctor / 手抄常量 / receipt / audit）

## 修好判据

- 永久回归: `tests/lib/run/run.spec.mjs` :: `the drift check covers every reference file the pack ships`
- boundary: 真缺失仍 missing；stale 判定不变；旧 run（无 `reference/PHASES.md`）跳过规则不变；
  清单改为从 scaffold 派生（删掉手抄副本），未来新增文件自动被覆盖。

## 红绿证据

- 先红: `558b371c` 的 `tests/lib/run/run.spec.mjs`：`the drift check covers every reference file the pack ships`：`reference/COMMUNICATION.md` 不在 `stale` 里
- 后绿: 同一用例 PASS（host 6/6、run suite 27/27；`pnpm test` 185 files、`pnpm verify` 21 gates）。
- 变异: `pnpm backlog:prove-red BUG-213-manual-drift-skips-communication` 在下面的反向补丁上 RED（同一用例红（漏掉 COMMUNICATION.md）），HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/lib/manual.mjs b/packages/bizsim-pack/src/lib/manual.mjs
index fc0a8d27..cb483184 100644
--- a/packages/bizsim-pack/src/lib/manual.mjs
+++ b/packages/bizsim-pack/src/lib/manual.mjs
@@ -15,2 +15,6 @@ const MANUAL_FILES = ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-pa
 /** Every reference file the pack ships; the drift loop iterates exactly this. */
+const REFERENCE_FILES = [
+  'PHASES.md', 'OWNERS.md', 'EVIDENCE.md', 'OPERATIONS.md', 'method-library.md', 'question-patterns.md',
+];
+
 export function referenceFiles(root = packRoot()) {
@@ -62,3 +66,3 @@ export function manualDrift(runDir) {
   if (runText(path.join(runDir, 'reference/PHASES.md')) !== null) {
-    for (const name of referenceFiles()) {
+    for (const name of REFERENCE_FILES) {
       const rel = `reference/${name}`;
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/manual.mjs`（`referenceFiles()` 从
  `scaffold/templates/run/reference` 派生；`manualDrift` 迭代它）
- 契约: `openspec/specs/run-gates/spec.md` 新增 “The drift warning covers every shipped reference file”
- 回归: `tests/lib/run/run.spec.mjs`
- change: `per-item-completeness`
