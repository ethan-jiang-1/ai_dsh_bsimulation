---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-949-cashflow-period-unit-currency-mismatch → RED then GREEN（反向补丁见下）。
---

# BUG-949: Cashflow accepts annual currency on a monthly model

## 症状

一份实际由 `bsim calc` 计算的 `bizsim-timeseries/1` 同时声明 `currency: "EUR/year"` 和 `period_unit: "month"`；模型只有 3 个自然月，Basis 锚点也是月度模型里的基础金额 `EUR`。`bsim calc` 退出 0，`process.exitCode` 为 0；产物原样保留 `currency: "EUR/year"`、`period_unit: "month"`，实际 scenario gate 返回 `ok: true, errors: []` 并接受计算结果。把同样的 `EUR/year` 放进非现金锚点的 Basis 引用，产品却把它作为 period 不匹配拒绝。

这违反 [multi-period-cashflow 合同](../../openspec/specs/artifacts/scenarios/spec.md#L50-L62)：它要求对 `currency/scale/period` 不一致 fail closed，并特别列出 unaligned period unit。这里是**声明层的时间单位错配被准入**，不是声称产品按年复利或做了错误汇率换算；数值结果没有被证实失真。

## 根因

模型头校验与单位一致性校验对同一个词的解析域不同。`validateModelHeader` 调 `normalizeCashflowCurrency(input.currency)`；后者验过词法、币种和基础数量级后只返回 `spec.currency`，明确丢掉 `spec.period`。校验器随后只拿到字符串 `period_unit` 并检查它是 `month` 或 `quarter`，不从 currency 的合成单位再检一次时间维度。而 `validateCashflowUnitConsistency` 会逐条解析引用单位，对非现金锚点检查 `spec.period !== periodUnit`，现金存量锚点则禁止 period。结果：一个合法的 `EUR/month` Basis 引用与一个写成 `EUR/year` 的模型抬头能同时通过；同一时间单位违规若写在引用上就会被拒绝。

边界：普通 `EUR`、`CNY/month` 等合法基础抬头仍通过；非基础缩放及不匹配币种仍受检查；缺 `period_unit` 或非法值也被拒。故不能简单禁止货币字符串里的全部 `/`，也不能用单位换算猜测用户的意图。若把 `EUR/year` 规范化后回写成 `EUR` 再与 monthly 模型混用，就会无声掩盖声明矛盾；本卡要求的是先拒绝或明确消解该矛盾，不指定产品修复方案。相邻入口是同一共享 header/normalizer 的 Node、typed tool、client 和 scenario validator。

## 复现

2026-12-22，`0fe378a5`，Node `v24.23.0`。实际 CLI 建立的 case 保留在 `runtime/tmp/round4-hunt/numbers-calc/n3-cur/project/runs/case-n3-save`。其 `runtime/tmp/round4-hunt/numbers-calc/n3-cur/project/runs/case-n3-save/scenarios/timeseries.json` 抬头及 base 摘要：

```json
{"schema":"bizsim-timeseries/1","currency":"EUR/year","period_unit":"month","horizon_periods":3,"opening_cash_basis_ref":"B-001","strategies":[{"id":"base","periods":[{"t":1,"revenue":29000,"cogs":17000,"fixed_opex":12000,"ar_days":0,"ap_days":0},{"t":2,"revenue":29000,"cogs":17000,"fixed_opex":12000,"ar_days":0,"ap_days":0},{"t":3,"revenue":29000,"cogs":17000,"fixed_opex":12000,"ar_days":0,"ap_days":0}]}]}
```

该实际 case 另有 `direct` 策略；B-001 是开局现金 `45000`，单位为 `EUR`。对留下的 case 执行真实 `bsim calc`、`bsim check --gate scenario` 以及原生 `runGate`，`runtime/tmp/round4-hunt/numbers-calc/n3-currency-proof.json` 记录 `calc: 0`、gate `ok: true, errors: []`、输出 `afterCurrency: "EUR/year"`、`min_cash: 45000`、`ending_cash: 45000`、`tco_total: 87000`。工件只证明输入被接受及声明原样保留；不把它作为真实换算错误的证据。

## 本该红的检查

缺的是 **输入/语义断言**：当前单位矩阵检查了混合币种、缩放与 Basis 引用的 period，但没有模型头自己的 `EUR/year` + `period_unit: month` 对照；常规合法月度模型与非法 period 字符串也不足以发现。回归应按同一单位词法同时判 header 与引用，断言 header 矛盾被拒绝；原先混合币种、缩放、现金锚点无 period、合法 monthly/quarterly 正控保持通过。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/method/multi-period-cashflow.spec.ts` :: `multi-period-cashflow rejects a period-qualified model currency`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/method/multi-period-cashflow.spec.ts` :: `multi-period-cashflow rejects a period-qualified model currency` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-949-cashflow-period-unit-currency-mismatch` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
index f887ce67..96dde618 100644
--- b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
+++ a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
@@ -210,8 +210,8 @@ export function normalizeCashflowCurrency(raw: unknown): string {
   const vocabulary = unitVocabularyError(text)
   if (vocabulary) throw new Error(`currency "${text}" is invalid: ${vocabulary}`)
   const spec = parseUnitSpec(text)
-  if (!spec.currency || spec.scale !== 'base' || spec.period !== null) {
-    throw new Error(`currency "${text}" must be an unscaled ISO currency without a period (e.g. EUR, USD, CNY)`)
+  if (!spec.currency || spec.scale !== 'base') {
+    throw new Error(`currency "${text}" must be an unscaled ISO currency (e.g. EUR, USD, CNY)`)
   }
   return spec.currency
 }
```

## 修复关联

- `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts` 的 `normalizeCashflowCurrency` / `validateModelHeader` / `validateCashflowUnitConsistency`；`packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts` 的 `resolveAnchorsFromMaps` 和 `bsim calc` / scenario gate。
- 复核 [`R-033`](../../openspec/rejected/artifacts.md) 禁止静默单位缩放；这里不应靠猜测换算来“修绿”。fix change: `2026-12-22-round4-contract-truth-remediation`。
