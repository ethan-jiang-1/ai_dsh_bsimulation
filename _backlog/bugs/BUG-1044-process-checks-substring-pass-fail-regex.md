---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-projection-truth
---

# BUG-1044: `process.ts` substring regex `/FAIL/i` and `/PASS/i` misclassify `PASS (0 failed)` as `blocked` and `NOT_PASS` as `PASS`

## 症状

在 `buildProcessDetail()` 解析 `logs/checks.md` 时：
1. 结果文本为 `PASS (0 failed)` 的检查行被计为 `fails: 1`、加入 `unresolved`，并把当前阶段 `stage` 错判为 `blocked`（附带 `exception: { key: 'gate' }`）。
2. 先有 `FAIL` 行、后有 `NOT_PASS` 行时，`NOT_PASS` 被当作 `PASS`，清除了未解决的 `FAIL`，阶段从 `blocked` 错变为 `active`。

违反 `openspec/specs/cockpit/projection/spec.md`（过程投影须忠实汇总 gate 通过/失败态）。

## 根因

`markCoveredGates`、`aggregateGates` 与 `stageOf`（`packages/bizsim-pack/src/cockpit/process.ts`）使用无锚点子串正则 `/FAIL/i`（先于 `/PASS/i` 执行）与 `/PASS/i` 判定检查结果，而不是词首锚定或闭集枚举匹配（如 `/^PASS\b/i` / `/^FAIL\b/i`）。

Boundary: 标准 `'PASS'`、`'FAIL'` 行以及 `advance:<phase> PASS` 清除已覆盖失败门禁的现有语义必须保持不变。

## 复现

动态复现脚本（`pnpm exec tsx`），在 `phase: 'basis'` 的 case 下：

1. 将 `logs/checks.md` 写为含 `| 2026-12-22T00:00:00Z | check:basis | PASS (0 failed) | ok |`，调用 `buildProcessDetail(runDir, readState(runDir))`。
2. 将 `logs/checks.md` 写为含 `| 2026-12-22T00:00:00Z | check:basis | FAIL | bad |` 与 `| 2026-12-22T00:01:00Z | check:basis | NOT_PASS | still bad |`，再次调用。

**Observed**:
- (1) `gates: [{ gate: 'check:basis', attempts: 1, fails: 1, last: 'PASS (0 failed)', at: '2026-12-22T00:00:00Z' }]`, `basisPhaseStage: 'blocked'`, `basisException: { key: 'gate' }`
- (2) `gates: [{ gate: 'check:basis', attempts: 2, fails: 1, last: 'NOT_PASS', at: '2026-12-22T00:01:00Z' }]`, `basisPhaseStage: 'active'`

**Expected**:
- (1) `fails: 0`，`basisPhaseStage: 'active'`，`basisException: null`。
- (2) `NOT_PASS` 不得匹配 `PASS` 清除先前 `FAIL`。

## 本该红的检查

**缺失检查面：输入变体断言**。现有 `process` 测试只使用字面量 `'PASS'` 和 `'FAIL'`，未覆盖带修饰语的结果文本。

## 修复编组

- 编组: cluster
- 同组: BUG-1037

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.ts` :: `process gate aggregation anchors PASS and FAIL tokens`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.ts` (`markCoveredGates`, `aggregateGates`, `stageOf`)
- `openspec/specs/cockpit/projection/spec.md`
