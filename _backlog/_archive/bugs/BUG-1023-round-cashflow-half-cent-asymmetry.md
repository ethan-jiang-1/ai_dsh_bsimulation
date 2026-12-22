---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-parser-and-math-hardening
family: round6-whatif-math-parity
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1023-round-cashflow-half-cent-asymmetry: RED (× roundCashflow2 rounds half-cents symmetrically across signs and magnitudes 5ms) / prove-red BUG-1023-round-cashflow-half-cent-asymmetry: GREEN (tests/lib/method/multi-period-cashflow.spec.ts :: roundCashflow2 rounds half-cents symmetrically across signs and magnitudes); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1023: `roundCashflow2` misrounds negative and larger positive half-cents

## 症状

`roundCashflow2` 对同一小数模式 `.xx5` 的正负与不同数量级给出不一致且偏离 half-away-from-zero 的舍入结果：
- `roundCashflow2(1.005)` → `1.01`
- `roundCashflow2(-1.005)` → `-1`（预期 `-1.01`）
- `roundCashflow2(35.855)` → `35.85`（预期 `35.86`）
- `roundCashflow2(10.075)` → `10.07`（预期 `10.08`）
- `roundCashflow2(100.005)` → `100.01`
- `roundCashflow2(10000.005)` → `10000`（预期 `10000.01`）

## 根因

`roundCashflow2`（`packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`）实现为 `Math.round((value + Number.EPSILON) * 100) / 100`。固定的 `+Number.EPSILON` 对负数方向相反（使 `-1.005` 更接近 `-1`），且当 `|value| >= 1` 时远小于 IEEE-754 ULP（例如 `10000 + Number.EPSILON === 10000`），完全失效。

边界：`-0` 仍须归一化为 `+0`；非有限溢出仍须抛错；现金守恒精度误差应保持不变或更小。

## 复现

调用 `roundCashflow2` 传入 `-1.005`、`35.855`、`10.075`、`10000.005`：
- Observed: `-1`, `35.85`, `10.07`, `10000`
- Expected: `-1.01`, `35.86`, `10.08`, `10000.01`（或统一采用文档声明的精确十进制/half-away-from-zero 规则且正负对称）。

## 本该红的检查

现有 cashflow 测试主要使用整数或非半厘小数，未覆盖负半厘与大数值半厘的对称性断言。

## 修复编组

- 编组: cluster
- 共同契约: 确定性财务计算与单位校验（`shared/what-if.ts`、`lib/calc.ts`、`shared/methods/multi-period-cashflow.ts`、`lib/methods/what-if.ts`）必须对币种、量级、周期、舍入、原型键和 gate/calc 输入语义保持 fail-closed 与完全一致。
- 同组: BUG-1021, BUG-1022, BUG-1023, BUG-1024, BUG-1025
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/method/multi-period-cashflow.spec.ts :: roundCashflow2 rounds half-cents symmetrically across signs and magnitudes
- 必须保持：`-0` 归一化为 `0`，非有限值抛错，1000 次随机现金流守恒不退化。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/method/multi-period-cashflow.spec.ts :: roundCashflow2 rounds half-cents symmetrically across signs and magnitudes` 失败（见 `pnpm backlog:prove-red BUG-1023-round-cashflow-half-cent-asymmetry`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1023-round-cashflow-half-cent-asymmetry`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
index 6b1e5baf..f887ce67 100644
--- b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
+++ a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
@@ -171,17 +171,9 @@ const STRATEGY_ID_RE = /^[a-z0-9_-]+$/
 const BASIS_REF_RE = /^B-\d+$/
 const EXPECTED_SHAPE_HINT = 'expected schema "bizsim-timeseries/1" with { currency, period_unit: "month"|"quarter", horizon_periods: 3..60, opening_cash_basis_ref: "B-*", strategies: [{ id: "base", periods: [{ t: 1..N, revenue, gross_margin|cogs, fixed_opex }] }] }'
 
-/** Round a finite number to 2 decimal places half-away-from-zero, normalizing `-0` to `0`. */
+/** Round a finite number to 2 decimal places, normalizing `-0` to `0`. */
 export function roundCashflow2(value: number): number {
-  if (!Number.isFinite(value)) throw new Error('cashflow arithmetic overflowed to a non-finite value')
-  const sign = value < 0 ? -1 : 1
-  const abs = Math.abs(value)
-  // Scale via exponential notation to avoid IEEE-754 half-cent drift on values
-  // such as 35.855, 10.075, and 10000.005 while keeping sign symmetry (BUG-1023).
-  const scaled = Number(`${abs}e2`)
-  const rounded = Number.isFinite(scaled)
-    ? sign * (Math.floor(scaled + 0.5 + 1e-12) / 100)
-    : Math.round(value * 100) / 100
+  const rounded = Math.round((value + Number.EPSILON) * 100) / 100
   if (!Number.isFinite(rounded)) throw new Error('cashflow arithmetic overflowed to a non-finite value')
   return Object.is(rounded, -0) ? 0 : rounded
 }
```

## 修复关联

- `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`（`roundCashflow2`）
- 本轮来源：Round 6 Lane D（financial math boundary testing）。
