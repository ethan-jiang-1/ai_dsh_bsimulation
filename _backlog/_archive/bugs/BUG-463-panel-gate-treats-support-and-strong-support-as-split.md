---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-panel-gate-consistency
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:8c2ce557-512b-4872-8088-3a078a55d86f
review_note: backlog:prove-red BUG-463 RED then GREEN; 38/38 gate tests + verify:fast pass
---

# BUG-463: checkPanel 把同为支持阵营的 support 与 strong_support（或 oppose 与 strong_oppose）强判为分歧，否定一致结论

## 症状

当专家评审团 3 个席位全部支持进入（例如 2 位投 `support`、1 位投 `strong_support`；或全员反对但 2 位 `oppose` + 1 位 `strong_oppose`），主席在 `PANEL.md` 的 `## consensus` 写明一致支持（如 `"All 3 seats support proceeding (2 support, 1 strong_support)."`）且 `## dissent` 写 `"None."` 时，`checkPanel`（`bsim check --gate panel`）失败报错：
- `PANEL consensus must indicate mixed/split (or Chinese 分歧) when the verdicts differ`
- `PANEL dissent is none while the verdicts differ`

## 根因

`packages/bizsim-pack/src/lib/gates/panel.mjs` 中 `checkChairConsistency` 用原始字符串去重 `[...new Set(verdicts)]`，只要出现 `values.length > 1` 就直接要求主席声明分歧（`isSplitConsensus`）与反对意见（`!isNoDissent`），没有按同一文件的 `panelVerdictClass`（`support` 与 `strong_support` 同属 `'support'` 桶、`oppose` 与 `strong_oppose` 同属 `'oppose'` 桶）先归类方向。trigger 为同一方向内部同时存在普通与强烈表态（`support` + `strong_support` 或 `oppose` + `strong_oppose`），mechanism 为阵营一致判定未复用 `panelVerdictClass` 单一桶映射，symptom 为全票支持的评审团被门禁强迫捏造“分歧/反对意见”。Adjacent boundary：跨桶组合（`support` + `conditional`、`support` + `oppose`、`conditional` + `oppose`）仍必须要求 `isSplitConsensus` 与非空 `dissent`；可通过分别测试 `[support, support, strong_support]` 与 `[support, support, conditional]` 对 `checkPanel` 的结果证伪。

## 复现

```sh
# 在任意有效 v4+ decision_review case 中：
# panel/verdicts/{a,b}.json -> verdict: "support"
# panel/verdicts/c.json -> verdict: "strong_support"
# panel/PANEL.md -> ## consensus: "All 3 seats support proceeding." / ## dissent: "None."
node packages/bizsim-pack/scripts/bsim/cli.mjs check <runDir> --gate panel
# 退出码 1，报错 PANEL consensus must indicate mixed/split & PANEL dissent is none
```

## 本该红的检查

`tests/lib/gates/` 对 `checkChairConsistency` 的测试仅测了完全相同字符串（全 `support`）和跨阵营分歧（`support` + `oppose`），未测同阵营强弱混合（`support` + `strong_support`）。

## 修复编组

- 编组: cluster
- 共同契约: `artifacts/expert-panel::The chair preserves dissent`（`gates/panel.mjs::checkChairConsistency` 阵营一致与中文否定语义一致判定）。
- 同组: BUG-463, BUG-464
- 不并组: BUG-462（`research` 表格转义）、BUG-467（`calc` 域校验）。

## 修好判据

- 永久回归: tests/lib/gates/gates.spec.mjs :: checkPanel treats same-polarity support and strong_support or oppose and strong_oppose as unanimous while requiring split on cross-polarity
- 边界保持绿色: 跨阵营组合（`support`+`conditional`、`support`+`oppose`）仍强制要求 `mixed/split`/`分歧` 与非空 `dissent`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="checkPanel treats same-polarity support and strong_support or oppose and strong_oppose as unanimous while requiring split on cross-polarity" tests/lib/gates/gates.spec.mjs` -> AssertionError: `PANEL consensus must indicate mixed/split (or Chinese 分歧) when the verdicts differ`
- 后绿: 同一命令 -> pass (27/27 gate tests pass)
- 变异: `pnpm backlog:prove-red BUG-463-panel-gate-treats-support-and-strong-support-as-split`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ b/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -124,13 +124,11 @@ function isNoDissent(dissent) {
 function checkChairConsistency(text, verdicts, errors) {
   const values = [...new Set(verdicts.map((verdict) => String(verdict ?? '').trim().toLowerCase()).filter(Boolean))];
   if (values.length === 0) return;
   const consensus = String(reportContent(text, 'consensus') ?? '').toLowerCase();
   const dissent = String(reportContent(text, 'dissent') ?? '').trim().toLowerCase();
-  const buckets = [...new Set(values.map((v) => panelVerdictClass(v)))];
-  if (buckets.length === 1 && buckets[0] !== 'other') {
-    const target = values.length === 1 ? values[0] : buckets[0];
-    if (!matchesUnanimousVerdict(consensus, target)) {
-      errors.push(`PANEL consensus "${consensus}" does not agree with the verdicts (all ${target})`);
+  if (values.length === 1) {
+    if (!matchesUnanimousVerdict(consensus, values[0])) {
+      errors.push(`PANEL consensus "${consensus}" does not agree with the verdicts (all ${values[0]})`);
     }
     return;
   }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/gates/panel.mjs` (`checkChairConsistency` 改用 `panelVerdictClass` 聚合同一极性阵营 `support`/`strong_support` 与 `oppose`/`strong_oppose`)
- 回归测试: `tests/lib/gates/gates.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-panel-gate-consistency/` (commit `1fe75ea3`)
- 同类位置检查: `matchesUnanimousVerdict` 中 `strong_support`/`strong_oppose`/`conditional` 同极性规则已核对，跨阵营组合（如 `support`+`conditional`、`support`+`oppose`）因 `buckets.length > 1` 仍走分歧路径。
