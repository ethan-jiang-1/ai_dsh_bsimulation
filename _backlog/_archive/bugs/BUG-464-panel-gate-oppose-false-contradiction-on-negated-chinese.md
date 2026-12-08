---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-panel-gate-consistency
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:8c2ce557-512b-4872-8088-3a078a55d86f
review_note: backlog:prove-red BUG-464 RED then GREEN; archived in 2026-12-04-fix-panel-gate-consistency
---

# BUG-464: checkPanel 一致反对正则对“没有任何席位支持”等带隔字否定的中文表态误报矛盾拒绝

## 症状

当 3 个专家席位一致投 `oppose` 且 `panel/PANEL.md` 的 `## consensus` 写成常见中文一致反对表述（如 `全部席位一致反对，没有任何席位支持该方案。`、`一致反对，无一支持`、`全员否决，并不赞成进入`）时，`checkPanel` 失败并报错：`PANEL consensus "全部席位一致反对，没有任何席位支持该方案。" does not agree with the verdicts (all oppose)`。

## 根因

`packages/bizsim-pack/src/lib/gates/panel.mjs` 中 `UNANIMOUS_AGREEMENT.oppose.contradict` 使用固定负向后行断言 `(?<!不|无|无人|没有|非)(?:支持|赞成|通过|同意)` 来检测是否存在相反表态；一旦中文否定词与“支持/赞成”之间隔了任意量词或修饰语（如“**没有**任何席位**支持**”、“**无**一**支持**”、“**不**予**支持**”），定长 lookbehind 即失效，“支持”直接命中 `contradict` 导致误拒。trigger 为 `oppose`/`strong_oppose` 一致结论中包含隔字否定的“支持/赞成/同意”，mechanism 为正则 lookbehind 仅能匹配紧邻前缀而无法识别中文否定作用域，symptom 为规范中文一致反对结论无法通过 `panel` 门禁。Adjacent boundary：真实含矛盾陈述的 consensus（如“全部反对，但财务席位支持”）仍须拒绝；可通过对比“全部席位一致反对，没有任何席位支持该方案”与“全部席位一致反对，仅某席位支持”证伪。

## 复现

```sh
# 3 个席位 verdict 均为 "oppose"，PANEL.md 的 ## consensus 为：
# "全部席位一致反对，没有任何席位支持该方案。"
node packages/bizsim-pack/scripts/bsim/cli.mjs check <runDir> --gate panel
# 报错: PANEL consensus ... does not agree with the verdicts (all oppose)
```

## 本该红的检查

`tests/` 中一致反对的中文样例未包含“没有任何席位支持”“无一支持”等隔字否定修饰语。

## 修复编组

- 编组: cluster
- 共同契约: `artifacts/expert-panel::The chair preserves dissent`（`gates/panel.mjs::checkChairConsistency` 阵营一致与中文否定语义一致判定）。
- 同组: BUG-463

## 修好判据

- 永久回归: tests/lib/gates/gates.spec.mjs :: checkPanel accepts negated Chinese support phrases in unanimous oppose consensus while rejecting real contradictions
- 边界保持绿色: 含转折或未否定支持的矛盾表态（如`全部席位一致反对，仅财务席位支持`）仍必须被拒绝。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="checkPanel accepts negated Chinese support phrases in unanimous oppose consensus while rejecting real contradictions" tests/lib/gates/gates.spec.mjs` -> AssertionError: `PANEL consensus "..." does not agree with the verdicts (all oppose)`
- 后绿: 同一命令 -> pass (27/27 gate tests pass)
- 变异: `pnpm backlog:prove-red BUG-464-panel-gate-oppose-false-contradiction-on-negated-chinese`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ b/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -75,36 +75,16 @@ const UNANIMOUS_AGREEMENT = {
   },
   oppose: {
     match: /\boppose\b|反对|否决|拒绝|不通过|不支持|不建议进入/i,
-    contradict: /(?<!\b(?:not|no|never|without)\s+)\b(?:support|strong_support)\b/i,
-    checkZhContradict: true,
+    contradict: /(?<!\b(?:not|no|never|without)\s+)\b(?:support|strong_support)\b|(?<!不|无|无人|没有|非)(?:支持|赞成|通过|同意)/i,
   },
   strong_oppose: {
     match: /\b(?:strong[_\s-]?oppose|oppose)\b|强烈反对|坚决反对|反对|否决|拒绝|不通过/i,
-    contradict: /(?<!\b(?:not|no|never|without)\s+)\b(?:support|strong_support)\b/i,
-    checkZhContradict: true,
+    contradict: /(?<!\b(?:not|no|never|without)\s+)\b(?:support|strong_support)\b|(?<!不|无|无人|没有|非)(?:支持|赞成|通过|同意)/i,
   },
 };
 
-const ZH_CLAUSE_SPLIT = /[，,。；;：:（）()、.!！\n—]+|(?=(?:但|不过|然而|只是|唯独|却|而))/;
-const ZH_CLAUSE_NEGATION = /(?:没有|无一|无人|绝无|并无|均无|均不|并不|并未|不再|不予|不作|不会|不能|不应|不可(?!否认)|无法|难以|未能|未见|未予|并非|绝非|不建议)/;
-const ZH_IMMEDIATE_NEGATION = /(?:(?<!得)不|无|未|没|非)$/;
-
-function hasUnnegatedChineseSupport(consensus) {
-  const clauses = String(consensus).split(ZH_CLAUSE_SPLIT);
-  for (const clause of clauses) {
-    for (const match of clause.matchAll(/支持|赞成|通过|同意/g)) {
-      const prefix = clause.slice(0, match.index);
-      if (!ZH_CLAUSE_NEGATION.test(prefix) && !ZH_IMMEDIATE_NEGATION.test(prefix)) return true;
-    }
-  }
-  return false;
-}
-
 function matchesUnanimousVerdict(consensus, verdict) {
   const rule = UNANIMOUS_AGREEMENT[verdict];
-  if (rule) {
-    if (!rule.match.test(consensus) || rule.contradict.test(consensus)) return false;
-    return rule.checkZhContradict ? !hasUnnegatedChineseSupport(consensus) : true;
-  }
+  if (rule) return rule.match.test(consensus) && !rule.contradict.test(consensus);
   return new RegExp(`\\b${verdict.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(consensus);
 }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/gates/panel.mjs` (`hasUnnegatedChineseSupport` 按 `ZH_CLAUSE_SPLIT` 分句并检查 `ZH_CLAUSE_NEGATION` / `ZH_IMMEDIATE_NEGATION`)
- 回归测试: `tests/lib/gates/gates.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-panel-gate-consistency/` (commit `6717de43`)
- 同类位置检查: `UNANIMOUS_AGREEMENT` 其余规则（`support`、`strong_support`、`conditional`）已检查，均无同类长距离负向后瞻误伤问题。
