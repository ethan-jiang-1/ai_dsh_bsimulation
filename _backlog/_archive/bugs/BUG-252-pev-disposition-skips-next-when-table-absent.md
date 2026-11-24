---
status: 已修
opened: 2026-11-24
severity: P2
fix: pev-disposition-next-closure
review: agent
reviewed: 2026-11-24
reviewer: subagent:d891fab9-ac19-49ad-9a3d-0bd6448ad13b
review_note: backlog:prove-red BUG-252 RED then GREEN; reviewer d891fab9 APPROVE (row rules moved verbatim, one error per cause, 46/46)
---

# BUG-252: pev-disposition-skips-next-when-table-absent

## 症状

在 PEV 门禁校验 `DISPOSITION.md` 时，当 `VALIDATE.md` 的 `Findings` 表为空（例如仅 hook 失败导致 `validation_verdict: fail`，或 `pass` 但 `DISPOSITION.md` 是空白占位文档且没有任何 `## Disposition` 表格）时，`checkPev` 会直接跳过 `## Next` 章节校验（既不报告 `DISPOSITION.md has no ## Next`，也不报告 `DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`）。这违反 `openspec/specs/run-gates/spec.md#L356-L362`（"A non-pass SHALL name a repair/escalate/block next step."）。

实测输出（`validation_verdict: fail`，`H-1` hook `fail`，`Findings` 为 0 行，`DISPOSITION.md` 仅有 `# DISPOSITION` 无表格无 `## Next`）：
- `checkPev(runDir)` -> `errors: [ 'pev/a/iter-1 validation_verdict is fail, not pass' ]`（漏报缺失 `## Next` 与 non-pass 下一步动作）。

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: `pev/<lane>/iter-<n>/DISPOSITION.md` 不包含 `## Disposition` / `## Finding Dispositions` 表格，同时 `VALIDATE.md` 没有 `F-*` 发现项。
- **mechanism**: `packages/bizsim-pack/src/lib/gates/pev.mjs` 的 `checkDispositions` 第 153-156 行写成 `if (!dispositions) { if (findingIds.size > 0) errors.push(...); return; }`，在表不存在时直接 `return` 提前退出整个函数，跳过了位于第 176-180 行的 `## Next` 检查以及非 `pass` 裁决下必须声明 `repair|escalate|block|human_review` 的校验。
- **owner**: `packages/bizsim-pack/src/lib/gates/pev.mjs` 中的 `checkDispositions`。
- **boundary**: 当 `DISPOSITION.md` 已有合法 `## Disposition` 表及 `## Next` 时行为不变；当 `findingIds.size === 0` 且有 `## Next`（非 pass 时命名 `repair|escalate|block|human_review`）但未写处置表时，可保留对无发现表时的宽容或按原规则处理，唯独 `## Next` 校验绝不得被提前 `return` 跳过。
- **falsifier**: 即使 `!dispositions`，仍继续执行第 176-180 行的 `## Next` 校验（不提前 `return`，仅跳过依赖 `dispositions` 表的行校验）；重跑同一复现，`errors` 中同时包含 `pev/a/iter-1: DISPOSITION.md has no ## Next`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';
import { checkPev } from './packages/bizsim-pack/src/lib/gates/pev.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug252-'));
try {
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');
  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'decision_review' });
  const stFile = path.join(runDir, 'state.json');
  const st = JSON.parse(fs.readFileSync(stFile, 'utf8'));
  st.phase = 'simulated';
  st.basis_digest = null;
  fs.writeFileSync(stFile, JSON.stringify(st, null, 2));
  const iter = path.join(runDir, 'pev/a/iter-1');
  fs.mkdirSync(iter, { recursive: true });
  fs.writeFileSync(path.join(iter, 'PLAN.md'), '# PLAN\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-1 | c | e | p |\n');
  fs.writeFileSync(path.join(iter, 'EXECUTE.md'), '# EXECUTE\n');
  fs.writeFileSync(path.join(iter, 'VALIDATE.md'), '- validation_verdict: fail\n- validated_by: validator\n\n## Hook results\n\n| hook_id | result | evidence |\n|---|---|---|\n| H-1 | fail | broken |\n\n## Findings\n\n| finding_id | severity |\n|---|---|\n');
  fs.writeFileSync(path.join(iter, 'DISPOSITION.md'), '# DISPOSITION\n');
  console.log(checkPev(runDir));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`errors` 仅含 `pev/a/iter-1 validation_verdict is fail, not pass`，未报告 `DISPOSITION.md has no ## Next`。

## 本该红的检查

- **断言 / 逻辑分支面**：现有 `pev` 测试中使用的 `DISPOSITION.md` 均通过测试 helper 自动带出空 `## Disposition` 表（`tests/helpers/bundle/panel.mjs#L61`），未测试“无表且无 `## Next`”时 `checkDispositions` 早退跳过后半段校验的路径。

## 修复编组

- 编组: solo
- 不并组: BUG-242: different module (`manual.mjs`)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `pev gate still requires a Next section when the Disposition table is absent`
- boundary: `tests/lib/gates/` 与 `tests/helpers/bundle/panel.mjs` 相关测试全部保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="pev gate still requires a Next section when the Disposition table is absent" tests/lib/gates/artifact-gates.spec.mjs` -> fail（缺少 `DISPOSITION.md has no ## Next`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-252-pev-disposition-skips-next-when-table-absent`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/pev.mjs a/packages/bizsim-pack/src/lib/gates/pev.mjs
index d04e2d76..321c1ab6 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ a/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -150,19 +150,10 @@ function checkValidateEvidence(validate, hookIds, rel, errors) {
 
 function checkDispositions(disposition, findingIds, verdict, rel, errors) {
   const dispositions = tableUnder(disposition, ['Disposition', 'Finding Dispositions']);
-  // A missing table yields the single table error; it is not a reason to skip
-  // the document: `## Next` is required whatever the table says.
-  if (!dispositions && findingIds.size > 0) errors.push(`${rel}: DISPOSITION.md has no disposition table for its findings`);
-  if (dispositions) checkDispositionRows(dispositions, findingIds, rel, errors);
-  const next = sectionBody(disposition, 'Next');
-  if (!next || !next.trim()) errors.push(`${rel}: DISPOSITION.md has no ## Next`);
-  else if (verdict !== 'pass' && !/repair|escalate|block|human_review/i.test(next)) {
-    errors.push(`${rel}: DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`);
+  if (!dispositions) {
+    if (findingIds.size > 0) errors.push(`${rel}: DISPOSITION.md has no disposition table for its findings`);
+    return;
   }
-}
-
-/** The row rules a present disposition table owes. */
-function checkDispositionRows(dispositions, findingIds, rel, errors) {
   const idCol = column(dispositions, ['finding_id']);
   const actionCol = column(dispositions, ['disposition']);
   const reasonCol = column(dispositions, ['reason']);
@@ -182,6 +173,11 @@ function checkDispositionRows(dispositions, findingIds, rel, errors) {
     const found = dataRows(dispositions).some((cells) => String(cells[idCol] ?? '').trim() === id);
     if (!found) errors.push(`${rel}: DISPOSITION.md has no disposition for ${id}`);
   }
+  const next = sectionBody(disposition, 'Next');
+  if (!next || !next.trim()) errors.push(`${rel}: DISPOSITION.md has no ## Next`);
+  else if (verdict !== 'pass' && !/repair|escalate|block|human_review/i.test(next)) {
+    errors.push(`${rel}: DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`);
+  }
 }
 
 function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes }) {
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/pev.mjs` (`checkDispositions`, `checkPev`)
- `tests/lib/gates/artifact-gates.spec.mjs`
