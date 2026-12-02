---
status: 已修
opened: 2026-12-02
severity: P1
fix: calc-numeric-strictness-and-scenario-gate
review: agent
reviewed: 2026-12-03
reviewer: subagent:f367f899-f307-4868-b547-e1a245e8a7f4
review_note: independent review PASS on 704602b2; backlog:prove-red BUG-343 RED then GREEN
---

# BUG-343: 1.234,56 in a basis value is silently read as 1.23456 (1000x low), and the wrong number passes the gate

## 症状

basis 里用 `1.234,56`（德语式千分位 + 小数逗号，在 EUR 案件里完全合法的书面格式）写数值时，数值解析把 `,` 当千分位删掉、把 `.` 当小数点，读成 `1.23456`：

```text
输入 1.234,56（诚实值 1 234.56 → scenario 计算的 1481472.00 EUR）
bsim calc → M-1 calc.revenue.v1 = 1481.47 EUR        ← 静默 1000× 低估，无任何告警
```

后果不是"读不懂就拒绝"，而是**错值过闸**：

- 诚实写 `1481472`：`bsim check --gate scenario` → **FAIL** `derived metric M-1 output 1481472 != computed 1481.47`
- 照着门禁数字写 `1481.47`：`bsim check --gate scenario` → **PASS**

对照：en `1,234.56` → 1481472（正确）；en `1234.56` → 1481472（正确）；全角数字 `１２３４.５６` → 明确 FAIL（fail-closed，可接受）。

契约出处：没有任何成文规则说 basis 数值只接受英文千分位；`Derived metrics use a registered formula` 要求数值可复算，静默 1000× 不满足。owner 初判：`packages/bizsim-pack/src/lib/calc.mjs` 的数值归一（gate 侧同逻辑 `src/lib/gates/scenario.mjs`）。

同族：BUG-341、BUG-342（同属"门禁/解析默认只对英文与 en 数值格式成立"）。

## 根因

- **trigger**：`basis/basis.json` 或 `scenarios/SCENARIOS.md` 中数值使用德语/欧洲式千分位与小数逗号格式（如 `"1.234,56"` 或 `"12,34"`）。
- **mechanism**：`packages/bizsim-pack/src/lib/calc.mjs::numericBasisValues` 与 `packages/bizsim-pack/src/lib/gates/scenario.mjs::numberFrom` 盲目执行 `.replaceAll(',', '')` 后再调用 `Number(...)`，把 `"1.234,56"` 改写成 `"1.23456"`（静默缩水 1000×）并产出有限浮点数。
- **symptom**：`bsim calc` 静默输出错误结果（`1481.47` 而非 `1481472`），`bsim check --gate scenario` 拒绝诚实结果却放行被错算 1000× 的输出。
- **boundary**：合法标准数字与英文千分位格式（`1234.56`、`"1,234.56"`、`"1,000,000"`、`"-0.5"`、`0`）必须继续正常解析；未决货币/符号/精度策略见 `_backlog/issues/2026-12-03-calc-unit-consistency-and-sign-domain-contract.md`（不在此卡越权改动）。

## 复现

```sh
node --test --test-name-pattern="numericBasisValues and scenario gate fail closed on European comma-decimal format instead of silently rescaling" tests/lib/method/calc.spec.mjs
```

## 本该红的检查

- **类型/输入面**：数值解析没有"地区格式必须拒绝或正确换算"的负例；`1.234,56` 从未被喂过。
- **闭环**：scenario 门禁只比较"输出 vs 重算"，不校验重算本身是否丢了量级；没有"同一数值不同书写必须同值"的断言。

## 修复编组

- 编组: cluster
- 共同契约: 确定性计算器与 scenario 门禁必须共用严格十进制数值解析并校验 model.json / 列头 / 备选情景契约（Family F4）
- 同组: BUG-343, BUG-421, BUG-422
- 不并组: BUG-341/342/417/418/419/420/424（自然语言与占位符门禁契约，已在 C5a 归档）；BUG-415/416/423（brief/pack/structure 契约）；2026-12-03-calc-unit-consistency-and-sign-domain-contract（待人工定夺货币/符号域规则）

## 修好判据

- 永久回归: tests/lib/method/calc.spec.mjs :: numericBasisValues and scenario gate fail closed on European comma-decimal format instead of silently rescaling

## 红绿证据

- 先红: `node --test --test-name-pattern="numericBasisValues and scenario gate fail closed on European comma-decimal format instead of silently rescaling" tests/lib/method/calc.spec.mjs` -> FAIL (`1.234,56 must not silently parse as 1.23456`)
- 后绿: 同一命令 -> pass (1/1); 6 套 calc/scenario/studio/defensive 套件 84/84 pass
- 变异: `pnpm backlog:prove-red BUG-343-numeric-basis-locale-format-silently-rescales`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/calc.mjs
+++ b/packages/bizsim-pack/src/lib/calc.mjs
@@ -58,12 +58,14 @@ export function parseStrictNumeric(raw) {
   return Number.isFinite(value) ? value : null;
 }
 
-/** Numeric Basis values only; rules, statements, gaps, and invalid/ambiguous types are skipped. */
+/** Numeric Basis values only; rules, statements, and gaps are skipped. */
 export function numericBasisValues(items) {
   const values = new Map();
   for (const item of items ?? []) {
     if (!item || typeof item.basis_id !== 'string') continue;
-    const number = parseStrictNumeric(item.value);
-    if (number !== null) values.set(item.basis_id, number);
+    const text = String(item.value ?? '').replaceAll(',', '').trim();
+    if (text === '') continue;
+    const number = Number(text);
+    if (Number.isFinite(number)) values.set(item.basis_id, number);
   }
   return values;
 }
```

## 修复关联

- 修复 change：`calc-numeric-strictness-and-scenario-gate`
- 落地系统路径：`packages/bizsim-pack/src/lib/calc.mjs`、`packages/bizsim-pack/src/lib/gates/scenario.mjs`
- 回归测试：`tests/lib/method/calc.spec.mjs`
- 删掉了哪份事实副本或调用者义务：删除 `numericBasisValues` 与 `scenario.mjs::numberFrom` 各自盲目 `.replaceAll(',', '')` 的副本，统一委托 `calc.mjs::parseStrictNumeric`。
