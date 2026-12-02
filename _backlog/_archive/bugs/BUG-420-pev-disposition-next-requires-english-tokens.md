---
status: 已修
opened: 2026-12-03
severity: P2
fix: locale-invariant-gate-and-placeholder-rules
review: agent
reviewed: 2026-12-02
reviewer: subagent:d78f1fb4-00f0-443b-af7d-8d43323835f7
review_note: independent review PASS on 01a1e4b2; backlog:prove-red BUG-420-pev-disposition-next-requires-english-tokens RED then GREEN
---

# BUG-420: Non-pass PEV DISPOSITION.md ## Next rejects equivalent Chinese action text unless English tokens (repair|escalate|block|human_review) appear

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 症状

对同一份 `validation_verdict: fail` 的 PEV-A 迭代，仅将 `pev/a/iter-1/DISPOSITION.md` 的 `## Next` 由英文翻成中文：
- `en`（`Repair the scenario formula and re-run validation in iter-2.`）：仅报 1 条预期错误（`validation_verdict is fail, not pass`）。
- `zh`（`修复情景公式口径并在 iter-2 重新验证。` / `升级给人工复核...` / `阻塞当前流程...`）：全部额外多报 1 条错误：`pev/a/iter-1: DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`。

预期行为出处：`openspec/specs/run/gates/spec.md`（PEV gate 仅要求非空 `## Next`，不要求中文自由正文夹带英文 token；默认语言 `zh`）。

## 根因

- **trigger**：非 `pass` 的 PEV 迭代中，`DISPOSITION.md` 的 `## Next` 使用中文动作表述（如 `修复情景公式口径...`、`升级给人工复核...`、`阻塞当前流程...`）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/pev.mjs::checkDispositions` 硬编码仅匹配英文正则 `/repair|escalate|block|human_review/i`。
- **symptom**：默认语言 `zh` 下的等价中文处置动作被误报 `DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`。
- **boundary**：空 `## Next` 或不含明确处置动作的敷衍正文（如 `continue` / `继续下一步`）在非 `pass` 下仍必须 FAIL。

## 复现

```sh
node --test --test-name-pattern="non-pass PEV DISPOSITION\.md Next accepts equivalent Chinese repair, escalate, block, and human review phrasing" tests/lib/gates/bilingual-gates.spec.mjs
```

## 本该红的检查

- `pev` 门禁测试仅用英文 `DISPOSITION.md`，未覆盖中文 `## Next` 蜕变对。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的语言、标点与占位符判定必须双语等价且严格区分占位符与正常业务正文（Family F4）
- 同组: BUG-341, BUG-342, BUG-417, BUG-418, BUG-419, BUG-420, BUG-424
- 不并组: BUG-343/BUG-421/BUG-422（数值计算与 scenario 模型契约）；BUG-415/BUG-416/BUG-423（brief/pack/structure 渲染与多候选结构契约）

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.mjs :: non-pass PEV DISPOSITION.md Next accepts equivalent Chinese repair, escalate, block, and human review phrasing

## 红绿证据

- 先红: `node --test --test-name-pattern="non-pass PEV DISPOSITION\.md Next accepts equivalent Chinese repair, escalate, block, and human review phrasing" tests/lib/gates/bilingual-gates.spec.mjs` -> FAIL (`DISPOSITION.md Next "修复情景公式口径并在 iter-2 重新验证。" must not fail Next-action check`)
- 后绿: 同一命令 -> pass (1/1); 11 套门禁套件 173/173 pass
- 变异: `pnpm backlog:prove-red BUG-420-pev-disposition-next-requires-english-tokens`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ b/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -159,9 +159,6 @@ function checkIterationUniqueness(valid, rel, errors) {
   }
 }
 
-const NON_PASS_NEXT =
-  /\b(?:repair(?:s|ed|ing)?|escalat(?:e|es|ed|ing|ion)|block(?:s|ed|ing)?|human[_\s-]review)\b|修复|整改|修正|返工|补修|重做|重跑|升级|上报|阻塞|阻断|暂停|中止|人工复核|人工评审|人工确认|人工介入/i;
-
 function checkDispositions(disposition, findingIds, verdict, rel, errors) {
   const dispositions = tableUnder(disposition, ['Disposition', 'Finding Dispositions']);
   // A missing table yields the single table error; it is not a reason to skip
@@ -170,7 +167,7 @@ function checkDispositions(disposition, findingIds, verdict, rel, errors) {
   if (dispositions) checkDispositionRows(dispositions, findingIds, rel, errors);
   const next = sectionBody(disposition, 'Next');
   if (!next || !next.trim()) errors.push(`${rel}: DISPOSITION.md has no ## Next`);
-  else if (verdict !== 'pass' && !NON_PASS_NEXT.test(next)) {
+  else if (verdict !== 'pass' && !/repair|escalate|block|human_review/i.test(next)) {
     errors.push(`${rel}: DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`);
   }
 }
```

## 修复关联

- 修复 change：`locale-invariant-gate-and-placeholder-rules`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/pev.mjs`
- 回归测试：`tests/lib/gates/bilingual-gates.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`pev.mjs::checkDispositions` 在非 `pass` 场景下接受中英双语处置动作词，消除中文正文必须夹带英文 token 的限制。
