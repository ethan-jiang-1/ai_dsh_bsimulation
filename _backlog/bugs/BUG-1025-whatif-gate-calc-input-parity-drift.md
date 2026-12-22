---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-whatif-math-parity
---

# BUG-1025: Parity drift between `checkWhatIfScenario` (v12) and `runWhatIfCalc` on non-string and non-`B-*` inputs

## 症状

同一份 `scenarios/model.json`（`run_schema_version: 12`）在 `scenario` gate 与 `runWhatIfCalc` 上得出相反结论：
1. `inputs: { customers: ['B-1'], arpu: 'B-2' }`（数组而非字符串）：
   - `checkScenario` → `{ ok: true, errors: [] }`
   - `runCalc` → 抛出 `rev input B-1 is missing or non-numeric`
2. `inputs: { customers: 'cust_raw', arpu: 'B-2' }`（`basis.json` 含非 `B-*` 键 `cust_raw`）：
   - `checkScenario` → `{ ok: false, errors: ['derived metric rev input customers is not a B-* id', 'derived metric rev: calc.revenue.v1 missing parameter: customers'] }`
   - `runCalc` → 成功返回 `{ method: 'what-if', outputs: [{ metric_id: 'rev', formula_ref: 'calc.revenue.v1', value: 500, unit: 'EUR' }], modelPath: 'scenarios/model.json' }`

## 根因

`checkDerivedRow` 与 `runWhatIfCalc`（`packages/bizsim-pack/src/lib/methods/what-if.ts`）各自用不同谓词解析 `entry.inputs` 值：`checkDerivedRow` 使用 `asText(basisIdRaw)`（将单元素数组 `['B-1']` 强转为 `'B-1'`）并校验 `/^B-\d+$/`，而 `runWhatIfCalc` 要求 `typeof rawBasisId === 'string'` 却未校验 `/^B-\d+$/`。

边界：合法的字符串 `B-*` 引用必须同时被两者接受并算出完全相同的数值与单位。

## 复现

创建临时 case 目录，写入 `basis/basis.json`（含 `B-1=10`, `cust_raw=10`, `B-2=50`）、`scenarios/SCENARIOS.md`（合法 v12 表），以 `{ run_schema_version: 12 }` 分别调用 `whatIf.checkScenario` 与 `whatIf.runCalc(dir, { write: false })`：
- Case 1 `customers: ['B-1']`:
  - Observed: `checkScenario={ ok: true, errors: [] }`, `runCalc` throws `rev input B-1 is missing or non-numeric`
  - Expected: 两者一致拒绝非字符串引用。
- Case 2 `customers: 'cust_raw'`:
  - Observed: `checkScenario={ ok: false, ... }`, `runCalc` succeeds with `value: 500`
  - Expected: 两者一致拒绝非 `B-*` 引用。

## 本该红的检查

缺少对 `checkWhatIfScenario` 与 `runWhatIfCalc` 共享输入校验的差分测试（仅测试了合法字符串 `B-*`）。

## 修复编组

- 编组: cluster
- 共同契约: 确定性财务计算与单位校验（`shared/what-if.ts`、`lib/calc.ts`、`shared/methods/multi-period-cashflow.ts`、`lib/methods/what-if.ts`）必须对币种、量级、周期、舍入、原型键和 gate/calc 输入语义保持 fail-closed 与完全一致。
- 同组: BUG-1021, BUG-1022, BUG-1023, BUG-1024, BUG-1025
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: checkWhatIfScenario and runWhatIfCalc agree on non-string and non-B-* inputs
- 必须保持：合法字符串 `B-*` 引用在两个入口保持一致结果。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/methods/what-if.ts`（`checkDerivedRow`, `runWhatIfCalc`）
- 本轮来源：Round 6 Lane D（differential testing）。
