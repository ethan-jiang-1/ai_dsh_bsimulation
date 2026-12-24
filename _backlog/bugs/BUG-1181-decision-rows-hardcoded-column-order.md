---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1181: parseDecisionRows hard-codes DECISIONS.md column order and ignores the header

## 症状

一份 header 名称正确但列顺序调换（type↔node 交换）的 ledger 被误读：rows 变成
`DEC-001:intake:frame_run:confirm`，`checkFrame` 对一条合法 confirmed 行报
`no frame_run decision at intake`。

```text
rows before: [ 'DEC-001:frame_run:intake:confirm' ]
rows after reorder: [ 'DEC-001:intake:frame_run:confirm' ]
frame_run errors: [ 'no frame_run decision at intake' ]
```

## 根因

`decisions.ts` 的 `parseDecisionRows` 按 `cells[0..7]` 位置读；`registerRows`
（`document.ts`）只看 `cells[0]`，从不看 `table.headers`。其他 register 按 header 解析。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f3-decision-ledger-column-order.ts
```

## 本该红的检查

round-4 reorder 测试只覆盖 assessment/sources/judgmentState。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— reorder 后的 DECISIONS 仍按 header 读出同样字段。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/decisions.ts`
- 来源：Round 8 state-gates-cli hunter。
