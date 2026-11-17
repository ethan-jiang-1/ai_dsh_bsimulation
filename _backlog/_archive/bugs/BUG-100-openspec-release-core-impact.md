---
status: 已修
opened: 2026-11-17
severity: P2
fix: gate-scope-structure
review: agent
reviewed: 2026-11-17
reviewer: subagent:175040ed-1da3-41dd-bfb3-fff525a1e9a7
review_note: "backlog:prove-red BUG-100 RED then GREEN (not ok 1 - a Delivery Record must name a modified release gate or release act); independent review of gate-scope-structure: PASS WITH FINDINGS, addressed; verify:fast PASS"
---

# BUG-100: a Delivery Record may omit a modified release gate or release act

## 症状

[checks/gates/openspec.mjs](../../checks/gates/openspec.mjs) 的 `impactReconciliationErrors` 要求
修改过的 “core” 文件必须出现在 change 的 `Delivery Record.影响面` 里；否则红
（`omits modified core file`）。当前 core 集合是 `CHARTER.md`、`packages/bizsim-pack/src/`、
`checks/gates/`、`tools/openspec/`、`tools/backlog/`、`checks/mutants/`，**不含**
`checks/release/` 和 `tools/release/`。所以一个同时修改 `tools/dev/env.sh` 与
`checks/release/artifact.mjs`（release gate 的 predicate）的 change，只声明 `tools/dev/env.sh`
就能通过；`tools/release/export-dist.mjs`（写 artifact record 的 act）同样通过。

## 根因

`isCoreImpactFile` / `isAllowedCoreDirPrefix` 是手写路径集合；2026-11-16 的 `054833c` 把
`checks/openspec|backlog` 改成 `tools/openspec|backlog`，但 `checks/release/` 拆分后没有进入
core，`tools/release/` 也没有。owner：`checks/gates/openspec.mjs`。boundary：`checks/gates/`、
`tools/backlog/`、`tools/openspec/`、`checks/mutants/`、`packages/bizsim-pack/src/` 的现有行为
不变；release gate/act 应和它们同级。证伪：省略 `checks/release/artifact.mjs` 时
`impactReconciliationErrors` 返回错误，这个观察就不成立。

## 复现

纯函数，不需要改树：

```sh
node --input-type=module -e "
import { impactReconciliationErrors } from './checks/gates/openspec.mjs';
const tasks = '## Delivery Record\n- 外部行为: x\n- 影响面: \`tools/dev/env.sh\`\n- 验收面: x\n- 证据等级: deterministic test\n- 实际跑了什么: x\n- 未执行的检查: none\n';
for (const file of ['checks/gates/surface.mjs','checks/release/artifact.mjs','tools/release/export-dist.mjs']) {
  console.log(file, impactReconciliationErrors(tasks, ['tools/dev/env.sh', file], { force: true }));
}
"
```

Observed：`checks/gates/surface.mjs` → `omits modified core file`；
`checks/release/artifact.mjs` 和 `tools/release/export-dist.mjs` → `[]`（漏报）。
Expected：三者都应红，或 core 集合明确 documented 排除 release。

## 本该红的检查

`openspec` 的 `Delivery Record.影响面` 双向对账。release gate/act 与 `checks/gates/`、
`tools/backlog/` 是同一类“改了会影响裁决/交付记录”的文件，不能只在 release 卡里靠人记。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-099（a gate's scope is the class, not a list that can omit a member）
- 同组: BUG-099（primary）, BUG-102

## 修好判据

- 永久回归: `tests/checks/gates/openspec-flow.test.mjs` :: `a Delivery Record must name a modified release gate or release act`
  同时保持 `checks/gates/`、`tools/backlog/`、`tools/openspec/`、`checks/mutants/` 的
  `omits modified core file` 行为；`_backlog`/`openspec/changes`/`runtime` 仍不在 core 里。

## 红绿证据

- 先红: `node --test --test-name-pattern="a Delivery Record must name a modified release gate or release act" tests/checks/gates/openspec-flow.test.mjs` -> release gate/act must be core / `[]` !== 2 个 `omits modified core file`
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-100-openspec-release-core-impact`（反向补丁见下）

```diff
diff --git b/checks/gates/openspec.mjs a/checks/gates/openspec.mjs
index 4f69f35..67304b8 100644
--- b/checks/gates/openspec.mjs
+++ a/checks/gates/openspec.mjs
@@ -290,28 +290,21 @@ export function skipSpecsRuntimeErrors(proposalText, tasksText, changedFiles = [
   return [`skip_specs: true cannot be used when modifying runtime code under packages/bizsim-pack/src/ (${hits.join(', ')}); write a capability spec delta`];
 }
 
-/**
- * Core = a file whose change can move a verdict or the delivery record: the judge
- * half (`checks/`), the operate half (`tools/`), the product source, and CHARTER.
- * The rule is face-level, not a path list. The hand-written list it replaces
- * omitted `checks/release/` (the release verdicts) and `tools/release/` (the acts
- * that write the record) after the 2026-11-16 split (BUG-100), and the same drift
- * is how `_dist` and the pack CHANGELOG escaped `docs-links` (BUG-099/102). A new
- * judge or operate subdirectory is core by default; over-inclusion costs one line
- * in the record, under-inclusion is the bug.
- */
 function isCoreImpactFile(rel) {
   return rel === 'CHARTER.md'
     || rel.startsWith('packages/bizsim-pack/src/')
-    || rel.startsWith('checks/')
-    || rel.startsWith('tools/');
+    || rel.startsWith('checks/gates/')
+    || rel.startsWith('tools/openspec/')
+    || rel.startsWith('tools/backlog/')
+    || rel.startsWith('checks/mutants/');
 }
 
-/** The face itself is too broad to declare; narrow to a subdirectory, as for `src/`. */
 function isAllowedCoreDirPrefix(dir) {
   return (dir.startsWith('packages/bizsim-pack/src/') && dir !== 'packages/bizsim-pack/src/')
-    || (dir.startsWith('checks/') && dir !== 'checks/')
-    || (dir.startsWith('tools/') && dir !== 'tools/');
+    || dir.startsWith('checks/gates/')
+    || dir.startsWith('tools/openspec/')
+    || dir.startsWith('tools/backlog/')
+    || dir.startsWith('checks/mutants/');
 }
 
 /** Bidirectional reconciliation between an applied `Delivery Record.影响面` and actual changed files. */
```

## 修复关联

fixed by `gate-scope-structure`；落地 `checks/gates/openspec.mjs`（core = CHARTER + pack src + `checks/` + `tools/`，face 级规则）。同类位置：`checks/gates/docs-links.mjs` 的载体清单（BUG-099/102）。`tools/dev/`、`checks/test/`、`checks/verify/` 一并进入 core（over-inclusion 接受，注释里写明规则）。
