---
status: 已修
opened: 2026-12-02
severity: P1
fix: locale-invariant-gate-and-placeholder-rules
review: agent
reviewed: 2026-12-03
reviewer: subagent:d78f1fb4-00f0-443b-af7d-8d43323835f7
review_note: independent review PASS on 01a1e4b2; backlog:prove-red BUG-341 RED then GREEN
---

# BUG-341: panel unanimous verdict passes only when the consensus sentence contains an English token

## 症状

三席全为 `conditional` 时，panel 门禁要求结论句里出现英文 verdict token：

- en 案 consensus `All three seats are conditional` → **PASS panel**（0 error）
- zh 案 consensus `三席一致：有条件支持，须在流失率证据落定后再放款。` → **FAIL panel**，唯一错误：
  `PANEL consensus "三席一致：有条件支持，须在流失率证据落定后再放款。" does not agree with the verdicts (all conditional)`
- 在 zh 句尾追加一个英文单词 `conditional` → **PASS**（0 error）

即门禁结论只取决于一个与语义无关的英文关键词：只换语言、其余逐字相同，结论翻转。

契约出处：expert-panel spec 只在**分歧**时要求写 `mixed`/`split` 或"分歧"，对全票一致没有任何英文 token 要求；BUG-320 修的是分歧分支。owner 初判：`packages/bizsim-pack/src/lib/gates/panel.mjs`。默认 `language=zh`（`src/lib/state.mjs::DEFAULT_LANGUAGE`）的案件会红。

同族：BUG-342（门禁的英文假设）、BUG-343（数值解析的地区假设）。

## 根因

- **trigger**：三席专家全部给出相同 verdict（例如全为 `conditional`、`support` 或 `oppose`），且 `panel/PANEL.md` 的 `## Consensus` 使用默认语言中文书写（如 `三席一致：有条件支持，须在流失率证据落定后再放款。`）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/panel.mjs::checkChairConsistency` 在 `values.length === 1` 分支仅用英文词边界正则 `/\b${values[0]}\b/` 匹配 `consensus`，既不识别对应中文结论词（如 `有条件`、`支持`、`反对`），也未做双语等价判定；而同一文件的分歧分支已支持中文表达。
- **symptom**：完全等价的中文全票一致结论被 `panel` 门禁误报 `PANEL consensus ... does not agree with the verdicts`，在句尾机械拼入英文单词即变为 PASS。
- **boundary**：与全票 verdict 相矛盾的结论（如全员 `conditional` 却写 `approve: all good.` 或 `一致反对`）必须继续 FAIL；分歧分支规则不受此项削弱。

## 复现

```sh
node --test --test-name-pattern="panel unanimous verdict passes symmetrically in English and Chinese while rejecting contradictory consensus" tests/lib/gates/bilingual-gates.spec.mjs
```

## 本该红的检查

- **语言矩阵**：panel 门禁没有 zh 全票一致的负例；双语等价从未被断言过。
- **蜕变**：`bsim check` 没有任何"只换语言、gate 结论必须一致"的测试面。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的语言、标点与占位符判定必须双语等价且严格区分占位符与正常业务正文（Family F4）
- 同组: BUG-341, BUG-342, BUG-417, BUG-418, BUG-419, BUG-420, BUG-424
- 不并组: BUG-343/BUG-421/BUG-422（数值计算与 scenario 模型契约）；BUG-415/BUG-416/BUG-423（brief/pack/structure 渲染与多候选结构契约）

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.mjs :: panel unanimous verdict passes symmetrically in English and Chinese while rejecting contradictory consensus

## 红绿证据

- 先红: `node --test --test-name-pattern="panel unanimous verdict passes symmetrically in English and Chinese while rejecting contradictory consensus" tests/lib/gates/bilingual-gates.spec.mjs` -> FAIL (`zh unanimous conditional must pass: PANEL consensus "三席一致：有条件支持..." does not agree with the verdicts (all conditional)`)
- 后绿: 同一命令 -> pass (1/1); 11 套门禁套件 173/173 pass
- 变异: `pnpm backlog:prove-red BUG-341-panel-consensus-gate-requires-english-token`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ b/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -98,14 +98,14 @@ function isNoDissent(dissent) {
   return NO_DISSENT.test(dissentWord);
 }
 
-/** The chair's consensus and dissent must agree with the verdict values (BUG-156, BUG-320, BUG-341, BUG-419). */
+/** The chair's consensus and dissent must agree with the verdict values (BUG-156, BUG-320). */
 function checkChairConsistency(text, verdicts, errors) {
   const values = [...new Set(verdicts.map((verdict) => String(verdict ?? '').trim().toLowerCase()).filter(Boolean))];
   if (values.length === 0) return;
   const consensus = String(reportContent(text, 'consensus') ?? '').toLowerCase();
   const dissent = String(reportContent(text, 'dissent') ?? '').trim().toLowerCase();
   if (values.length === 1) {
-    if (!matchesUnanimousVerdict(consensus, values[0])) {
+    if (!new RegExp(`\\b${values[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(consensus)) {
       errors.push(`PANEL consensus "${consensus}" does not agree with the verdicts (all ${values[0]})`);
     }
     return;
```

## 修复关联

- 修复 change：`locale-invariant-gate-and-placeholder-rules`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/panel.mjs`
- 回归测试：`tests/lib/gates/bilingual-gates.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`checkChairConsistency` 全票分支不再要求中文结论句机械夹带英文 verdict token，改由 `UNANIMOUS_AGREEMENT` 统一做中英双语一致与反义拦截。
