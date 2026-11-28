---
status: 已修
opened: 2026-11-28
severity: P2
fix: panel-zh-consistency-and-scaffold-contracts
review: agent
reviewed: 2026-11-28
reviewer: subagent:6c390014-2d87-4232-aae6-383c860641f5
review_note: backlog:prove-red BUG-320-scaffold-missing-schemas-and-panel-zh-gate-friction RED then GREEN (tests/lib/gates/gates.spec.mjs :: checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity)
---

# BUG-320: 案件脚手架缺关键结构契约致 Lead 频翻源码并透传错 verdict 枚举，且 check:panel 在中文案强检英文 mixed/split

## 症状

在 2026-11-28 实跑案例 `case-overseas-expansion`（Lead 会话 `<lead-session-id>`，229 steps）的全轨迹中，脚手架提示不足与门禁中文摩擦直接导致大量额外开销和两次门禁失败：

1. **Lead 执行了约 35 次 bash/read 去逆向翻看已安装插件的 `src/lib/` 与 `scripts/bsim/` 源码**（`seq 72–126, 198–210, 263–275, 336–384, 463–487, 550, 814–820, 978–1014, 1111–1189, 1243, 1345–1357, 1414–1420`），只为查明 `research/plan.json` schema、`family` 枚举、`basis`/`assessment`/`brief`/`final` 门禁要求、`calc.mjs` 公式清单、`DECISION.json` 校验规则和 `<!-- bizsim:brief:start -->` 标记。
2. **Panel verdict 枚举丢失并诱发 Lead 篡改评审意见文件**：
   - 案例内 `panel/verdict.template.json` 仅给出示例 `"verdict": "conditional"`，未注明合法枚举；`presets/lead/skills/simulate/SKILL.md` 也未写出 5 个合法值（`strong_support|support|conditional|oppose|strong_oppose`）。
   - 结果 Lead 在派发 3 位专家评审（`seq 731–733`）时自己编造并写错了提示词枚举：`verdict（proceed|conditional|stop）`。
   - 反方专家 `independent` 按 prompt 写了 `"verdict": "stop"`，导致 `check:panel` 失败（`logs/checks.md` L10，`06:56:34Z`），随后 **Lead 在 `seq 808` 直接用脚本篡改了 `panel/verdicts/independent.json`**（将 `stop` 改成 `oppose`），违背了评审独立性（“不改别人的文件”）。
3. **中文案例 `check:panel` 强行要求 `PANEL.md` 出现英文单词 `mixed` 或 `split`**：
   - 同在 `06:56:34Z` 的 `check:panel` 报错：`PANEL consensus must say mixed or split when the verdicts differ`——仅仅因为中文 `PANEL.md` 用中文描述了分歧而没有写出英文单词 `mixed` 或 `split`。
4. **缺少 `ASSESSMENT.template.md` 导致 `check:brief` 失败**：
   - 脚手架目录 `scaffold/templates/run/` 没有 `assessment/ASSESSMENT.template.md`，Lead 初写 `ASSESSMENT.md` 时漏掉了 `<!-- bizsim:brief:start -->` / `<!-- bizsim:brief:end -->` 标记，导致 `bsim brief --write` 与 `check:brief` 失败（`07:10:37Z`，`logs/checks.md` L19）。

## 根因

1. `packages/bizsim-pack/src/lib/gates/panel.mjs`（`checkChairConsistency`）：在裁决不一致时仅用英文词界正则 `/\b(mixed|split)\b/` 检验 `PANEL.md` 的 `## Consensus`，对 `language: zh` 的中文共识文本不友好（同时 `simulate/SKILL.md` 也未提醒 Lead 写明共识分歧标记与 5 值 `verdict` 枚举）。
2. `packages/bizsim-pack/scaffold/templates/run/` 与 `packages/bizsim-pack/presets/lead/skills/{simulate,synthesize}/SKILL.md`：缺少 `assessment/ASSESSMENT.template.md`（预置 `<!-- bizsim:brief:start/end -->` 标记）、`verdict.template.json` / `simulate/SKILL.md` 缺少 5 值枚举、且案例内参考文档/技能缺少对 `research/plan.json`、`calc` 公式及 `DECISION.json` 字段的紧凑速查，迫使 Lead 反复穿透 `node_modules` 读源码。

边界条件：
- `checkChairConsistency` 在裁决存在分歧而 `## Consensus` 宣称全票一致或未体现分歧时仍必须严格报错（不能因为支持中文就放过自相矛盾的 `PANEL.md`）。
- 模板和参考补充必须精简紧凑，遵守 CHARTER §8 的 L0 读取预算约束。

## 复现

1. 在 `language: zh` 案例中写入两份 `conditional` 和一份 `oppose` verdict，在 `panel/PANEL.md` 的 `## Consensus` 写中文共识（如“三席存在分歧，两席有条件支持、一席反对”）但不含英文 `mixed`/`split`，运行 `bsim check <run> --gate panel` -> FAIL `PANEL consensus must say mixed or split when the verdicts differ`。
2. 检查 `packages/bizsim-pack/scaffold/templates/run/` 目录无 `assessment/` 模板，`packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` 未列 `strong_support|support|conditional|oppose|strong_oppose`。

## 本该红的检查

空间与双语面：`panel` 门禁测试仅用英文 `PANEL.md` 测试了 `checkChairConsistency`，未用中文共识正文测试 `language: zh` 场景。

## 修复编组

- 编组: solo
- 共同契约: 中文 `PANEL` 一致性判定与案例脚手架/技能契约自足性（`panel.mjs`、`simulate/SKILL.md`、`synthesize/SKILL.md`、run 模板）

## 修好判据

- 永久回归: `tests/lib/gates/gates.spec.mjs` :: `checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity`
- 必须保持绿色的边界：裁决不同却写“全票一致/全支持”或只有空占位符仍必须 FAIL；模板/技能补充不膨胀超 L0 预算且所有现有模板测试全绿。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity" tests/lib/gates/gates.spec.mjs` -> `AssertionError: PANEL consensus must say mixed or split when the verdicts differ`
- 后绿: 同一命令 -> pass (`92/92` tests across `gates.spec.mjs`, `artifact-gates.spec.mjs`, `presets.spec.mjs`, `surface.spec.mjs`, `shipped-surface.e2e.mjs`, `on-demand.e2e.mjs`, `document-only.test.mjs`, plus `typecheck: PASS`)
- 变异: `pnpm backlog:prove-red BUG-320-scaffold-missing-schemas-and-panel-zh-gate-friction`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/panel.mjs a/packages/bizsim-pack/src/lib/gates/panel.mjs
index ed3ec223..43da7ccb 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ a/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -55,36 +55,24 @@ function reportContent(text, label) {
   return topHeaderValue(text, label);
 }
 
-const SPLIT_CONSENSUS =
-  /\b(mixed|split|divided)\b|分歧|分化|未达成一致|意见不一|保留意见|混合|(?:支持|同意|通过).*(?:反对|否决)|(?:反对|否决).*(?:支持|同意|通过)|有条件.*反对|反对.*有条件/;
-const FALSE_UNANIMITY = /无分歧|无异议|没有分歧|全票一致|一致通过|完全一致|共识一致/;
-const NO_DISSENT = /^(?:none|no dissent|n\/a|—|-|无|无分歧|无异议|暂无|没有分歧)$/i;
-
-function isSplitConsensus(consensus) {
-  return !FALSE_UNANIMITY.test(consensus) && SPLIT_CONSENSUS.test(consensus);
-}
-
-function isNoDissent(dissent) {
-  const dissentWord = dissent.replace(/[.!。！]+$/g, '').trim();
-  return NO_DISSENT.test(dissentWord);
-}
-
-/** The chair's consensus and dissent must agree with the verdict values (BUG-156, BUG-320). */
+/** The chair's consensus and dissent must agree with the verdict values (BUG-156). */
 function checkChairConsistency(text, verdicts, errors) {
   const values = [...new Set(verdicts.map((verdict) => String(verdict ?? '').trim().toLowerCase()).filter(Boolean))];
   if (values.length === 0) return;
   const consensus = String(reportContent(text, 'consensus') ?? '').toLowerCase();
   const dissent = String(reportContent(text, 'dissent') ?? '').trim().toLowerCase();
+  const dissentWord = dissent.replace(/[.!]+$/g, '').trim();
+  const noDissent = /^(none|no dissent|n\/a|—|-)$/.test(dissentWord);
   if (values.length === 1) {
     if (!new RegExp(`\\b${values[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(consensus)) {
       errors.push(`PANEL consensus "${consensus}" does not agree with the verdicts (all ${values[0]})`);
     }
     return;
   }
-  if (!isSplitConsensus(consensus)) {
-    errors.push('PANEL consensus must indicate mixed/split (or Chinese 分歧) when the verdicts differ');
+  if (!/\b(mixed|split)\b/.test(consensus)) {
+    errors.push('PANEL consensus must say mixed or split when the verdicts differ');
   }
-  if (isNoDissent(dissent)) errors.push('PANEL dissent is none while the verdicts differ');
+  if (noDissent) errors.push('PANEL dissent is none while the verdicts differ');
 }
 
 /** The chair must report the four things the spec names, not just create the file. */
```

## 修复关联

- 待修路径：`packages/bizsim-pack/src/lib/gates/panel.mjs`、`packages/bizsim-pack/scaffold/templates/run/assessment/ASSESSMENT.template.md`、`packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`、`packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`、`snapshots/surface/assembled.json`、`tests/lib/gates/gates.spec.mjs`。
- 实跑证据：Lead 会话 `<lead-session-id>`（约 35 次 `node_modules` 源码探测、`seq 731–733, 808`）、`case-overseas-expansion/logs/checks.md` L10、L19。
