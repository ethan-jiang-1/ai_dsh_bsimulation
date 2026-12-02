---
status: 已修
opened: 2026-12-03
severity: P2
fix: locale-invariant-gate-and-placeholder-rules
review: agent
reviewed: 2026-12-02
reviewer: subagent:d78f1fb4-00f0-443b-af7d-8d43323835f7
review_note: independent review PASS on 01a1e4b2; backlog:prove-red BUG-419-panel-gate-split-asymmetry-multiline-truncation-and-fullwidth-colon RED then GREEN
---

# BUG-419: panel gate passes English false-unanimity under split verdicts, rejects Chinese support+conditional split, truncates multi-line Consensus, and rejects full-width colon in brief.md

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。注：区别于 `BUG-341`（仅覆盖全票一致 `values.length === 1`）。

## 症状

1. **英文虚假一致绕过分歧门禁（红转绿，中英不对称）**：三席分歧（`support`/`oppose`/`conditional`）时，中文写 `全票一致通过，无分歧。` FAIL；英文写 `Unanimous approval — no split among panelists.` 因 `\bsplit\b` 命中 `SPLIT_CONSENSUS` 且 `FALSE_UNANIMITY` 无英文否定词表 → **PASS (0)**。
2. **中文「支持 + 有条件」分歧误杀（绿转红）**：两席 `support` + 一席 `conditional` 时，英文 `Mixed: two seats support and one seat is conditional.` PASS；中文 `两席支持，一席有条件支持。` **FAIL (1)**（`SPLIT_CONSENSUS` 漏 `支持.*有条件`）。
3. **多行 `## Consensus` 截断到首行误杀**：`reportContent` 仅读 `sectionContentLines(text, label)[0]`，写引导行 + 结论行在中英文两侧均 **FAIL (1)**。
4. **`panel/brief.md` 全角冒号被拒**：`document.mjs::LABELED_LINE` 仅认 ASCII `:`，中文写 `- Run：...` / `- 问题：...` → **FAIL (1)**。

预期行为出处：`openspec/specs/artifacts/expert-panel/spec.md`（The chair preserves dissent）；`CHARTER.md` §3。

## 根因

- **trigger**：专家评审存在分歧时，主席在 `PANEL.md` 写英文否定虚假一致（如 `Unanimous approval — no split among panelists.`）、中文 `support+conditional` 分歧（如 `两席支持，一席有条件支持。`）、多行 `## Consensus`（首行引导 + 次行结论），或在 `panel/brief.md` 用中文全角冒号 `- Run：...`。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/panel.mjs` 中 `FALSE_UNANIMITY` 缺英文否定短语，`SPLIT_CONSENSUS` 缺中文 `支持 + 有条件` 组合，`reportContent` 仅截断取 `sectionContentLines(...)[0]`；`packages/bizsim-pack/src/lib/document.mjs::LABELED_LINE` 仅匹配 ASCII 冒号 `:`。
- **symptom**：英文虚假一致误过闸、中文合理分歧与多行 Consensus 被误杀、全角冒号 `panel/brief.md` 被拒。
- **boundary**：真实分歧搭配非空异议继续 PASS，空异议（`none`/`无分歧`）与虚假一致继续 FAIL，重复标签仍受 G15 约束。

## 复现

```sh
node --test --test-name-pattern="panel gate rejects English false unanimity, accepts Chinese support-conditional split, multi-line Consensus, and full-width colon in brief\.md" tests/lib/gates/bilingual-gates.spec.mjs
```

## 本该红的检查

- `panel` 门禁缺少英文否定短语虚假一致（`"no split"`）、中文 `support+conditional` 分歧、多行 `## Consensus` 与全角冒号的蜕变测试。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的语言、标点与占位符判定必须双语等价且严格区分占位符与正常业务正文（Family F4）
- 同组: BUG-341, BUG-342, BUG-417, BUG-418, BUG-419, BUG-420, BUG-424
- 不并组: BUG-343/BUG-421/BUG-422（数值计算与 scenario 模型契约）；BUG-415/BUG-416/BUG-423（brief/pack/structure 渲染与多候选结构契约）

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.mjs :: panel gate rejects English false unanimity, accepts Chinese support-conditional split, multi-line Consensus, and full-width colon in brief.md

## 红绿证据

- 先红: `node --test --test-name-pattern="panel gate rejects English false unanimity, accepts Chinese support-conditional split, multi-line Consensus, and full-width colon in brief\.md" tests/lib/gates/bilingual-gates.spec.mjs` -> FAIL (`English false unanimity with "no split" must fail when verdicts differ`)
- 后绿: 同一命令 -> pass (1/1); 11 套门禁套件 173/173 pass
- 变异: `pnpm backlog:prove-red BUG-419-panel-gate-split-asymmetry-multiline-truncation-and-fullwidth-colon`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ b/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -49,13 +49,12 @@ export const PANEL_REPORTS = ['consensus', 'dissent', 'conditions', 'unanswered'
 
-/** The content of one report: all real grammar section lines or a document-header key. */
+/** The content of one report: a real grammar section or a document-header key. */
 function reportContent(text, label) {
   const body = sectionBody(text, label);
-  if (body !== null) return sectionContentLines(text, label).join('\n');
+  if (body !== null) return sectionContentLines(text, label)[0] ?? '';
   return topHeaderValue(text, label);
 }
 
 const SPLIT_CONSENSUS =
-  /\b(mixed|split|divided)\b|分歧|分化|未达成一致|意见不一|保留意见|混合|(?<!有条件|附条件)(?:支持|同意|通过|赞成)[\s\S]*(?:反对|否决|有条件|附条件)|(?:反对|否决)[\s\S]*(?:支持|同意|通过|赞成|有条件|附条件)|(?:有条件|附条件)[\s\S]*(?:反对|否决|(?<!有条件|附条件)(?:支持|同意|通过|赞成))/;
-const FALSE_UNANIMITY =
-  /(?<!\b(?:not|no|never)\s+)(?<!\bnon-)\b(?:unanimous(?:ly)?|full\s+consensus|complete\s+agreement|all\s+(?:seats|panelists)\s+agree)\b|\b(?:no|without)\s+(?:split|dissent|disagreement|division|objection)\b|无分歧|无异议|没有分歧|全票一致|一致通过|完全一致|共识一致/i;
+  /\b(mixed|split|divided)\b|分歧|分化|未达成一致|意见不一|保留意见|混合|(?:支持|同意|通过).*(?:反对|否决)|(?:反对|否决).*(?:支持|同意|通过)|有条件.*反对|反对.*有条件/;
+const FALSE_UNANIMITY = /无分歧|无异议|没有分歧|全票一致|一致通过|完全一致|共识一致/;
 const NO_DISSENT = /^(?:none|no dissent|n\/a|—|-|无|无分歧|无异议|暂无|没有分歧)$/i;
```

## 修复关联

- 修复 change：`locale-invariant-gate-and-placeholder-rules`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/panel.mjs`、`packages/bizsim-pack/src/lib/document.mjs`
- 回归测试：`tests/lib/gates/bilingual-gates.spec.mjs`
- 关联开放卡：`_backlog/bugs/BUG-341-panel-consensus-gate-requires-english-token.md`
- 删掉了哪份事实副本或调用者义务：`panel.mjs` 统一读取多行 `Consensus`、对称拦截英文虚假一致并覆盖中文 `支持+有条件` 分歧，`document.mjs::LABELED_LINE` 接受全角冒号 `：`。
