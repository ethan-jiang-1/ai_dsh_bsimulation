---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-id-regex-boundary
---

# BUG-972: Unbounded ID regexes in `final.ts`, `assessment.ts`, and `sources.ts` cause false rejects

## 症状

正常的商业/技术文本（如 `R&D-1`、`USD-100`、`ID-12`、`B2B-1`、`SUB-1`、`DB-1`、`CODEC-1`、`MYSRC-99`）触发 `final`、`assessment`、`sources` 门禁误报不存在或未结算的 `D-*`/`B-*`/`DEC-*`/`SRC-*` 引用。

## 根因

多处引用提取正则缺少前置词/标识符边界（如 `(?<![A-Za-z0-9_])`），直接对文本执行 `/D-\d+/g`、`/B-\d+/g`、`/DEC-\d+/g`、`/SRC-\d+/g` 子串匹配：
- `packages/bizsim-pack/src/lib/gates/final.ts`：`referenceErrors`（`B-*`、`SRC-*`、`DEC-*`）、`checkSourceMap`（`D-*`）、`checkFinalInner` 的 `Key judgments`（`D-*`）与 `Human decision record`（`DEC-*`）。
- `packages/bizsim-pack/src/lib/gates/assessment.ts`：`checkSettlement` 中 `Core conclusion`（`D-*`）与 `evidence`（`SRC-*`）。
- `packages/bizsim-pack/src/lib/gates/sources.ts`：`sourceTokens`（`SRC-*`）。

Boundary：真实的独立引用（包括紧跟标点、反引号、括号或中文之后，如 `见D-1`、`（B-001）`、`` `SRC-1` ``）仍必须被提取并校验。

## 复现

在有效 reviewed/finalized case 上执行对应门禁：

- `FINAL.md` `Key judgments` 含 `"R&D-1 investment and USD-100 budget stay flat. Check PRD-1 and ID-12."`
  → 观察：`runGate(dir, 'final')` 返回 `ok=false`，报错 `FINAL Key judgments cites D-1 / D-100 / D-12`（预期：`ok=true`）
- `FINAL.md` `Evidence map` 含 `"| Real claim | B-001 | USD-999 | none | BP |"`
  → 观察：`ok=false`，报错 `FINAL source map Real claim cites D-999`（预期：`ok=true`）
- `FINAL.md` `Risks and triggers` 含 `"B2B-1 pipeline and SUB-1 churn drive DB-1 load."`
  → 观察：`ok=false`，报错 `FINAL cites B-1, which is not in basis/basis.json`（预期：`ok=true`）
- `FINAL.md` `Human decision record` 含 `"CODEC-1 hardware spec was reviewed alongside DEC-1."`
  → 观察：`ok=false`，报错 `FINAL cites DEC-1`（预期：`ok=true`）
- `ASSESSMENT.md` `Core conclusion` 含 `"Budget is USD-1 per unit for R&D-2."`
  → 观察：`runGate(dir, 'assessment')` 返回 `ok=false`，报错 `Core conclusion cites D-1 / D-2`（预期：`ok=true`）
- `assessment/DECISIONS.md` `evidence_refs` 含 `"| SRC-1 MYSRC-99 |"`
  → 观察：`runGate(dir, 'sources')` 返回 `ok=false`，报错 `D-001 evidence cites SRC-99`（预期：`ok=true`）

## 本该红的检查

现有 gate 测试夹具未在正文中包含 `R&D-1`、`USD-100`、`B2B-1`、`CODEC-1` 等常见复合词。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `id extraction ignores embedded alphanumeric prefixes in prose`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts`
- `packages/bizsim-pack/src/lib/gates/assessment.ts`
- `packages/bizsim-pack/src/lib/gates/sources.ts`
