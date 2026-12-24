---
status: 调查中
opened: 2026-12-25
severity: P1
source: contract
fix: none
family: none
---

# BUG-1163: TSV quoted fields spanning a newline are split into separate rows again (BUG-1028 regression)

## 症状

TSV `Widget\t"line one\nline two"\t10` 被拆成两行：
`| Widget | "line one |  |` 与 `| line two" | 10 |  |`；CSV 对照得到正确的单 cell。
契约 lifecycle spec:112（`.tsv` conversion）。

```text
--- csv ---   | Widget | line one line two | 10 |
--- tsv ---   | Widget | "line one |  |
              | line two" | 10 |  |
```

## 根因

`lib/ingest.ts` 的 `parseDelimitedTextRows` 中 BUG-1028 的 recovery 只在当前行找 closing quote；
合法 multiline quoted TSV 的 closer 在后面的行，于是 quote 被当 literal，newline 结束行。
边界：CSV multiline 与单行 quoted TSV 正确。

owner: `packages/bizsim-pack/src/lib/ingest.ts`（`parseDelimitedTextRows` 的 `hasCloseOnLine` 分支）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-tsv-multiline.ts
```

## 本该红的检查

BUG-1028 的测试只覆盖未闭合的 leading TSV quote；没有 closer 在后续行的 multiline 用例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— multiline quoted TSV 必须合成单个 cell。
- 保持绿色: CSV multiline 与单行 quoted TSV 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest.ts`
- 来源：Round 8 ingest-parsers hunter（BUG-1028 的 inverse regression）。
