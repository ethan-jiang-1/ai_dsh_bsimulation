---
status: 调查中
opened: 2026-12-25
severity: P1
source: gate
fix: none
family: none
---

# BUG-1179: checkFinal resolves D-IDs by cells[0] instead of the header-named column (reorder breaks it)

## 症状

把 `assessment/DECISIONS.md` 的列顺序换成 `status` 在首、`D-ID` 第二（`checkAssessment` /
`judgmentState` 接受这个形状）：`checkAssessment` 仍 true，`checkFinal` 却报
`FINAL source map summary cites D-001, which is not a settled D-ID in assessment/DECISIONS.md`。

```text
checkFinal before reorder: true
checkAssessment after reorder: true
checkFinal after reorder: false [ 'FINAL source map summary cites D-001, …' ]
```

## 根因

`gates/final.ts` 的 `didStatuses` 用 `registerRows(doc,/^D-\d+$/)` 再取 `cells[0]`；重复检测循环同。
`registerRows` 的 filter 看 `cells[0]`，从不看 `table.headers`。其他 register 按 header 解析
（`checkSettlement`、`judgmentState`、`checkSources`）。边界：默认列顺序正常。

owner: `packages/bizsim-pack/src/lib/gates/final.ts`（`didStatuses` / 重复循环）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f4-final-did-column-order.ts
```

## 本该红的检查

reorder 测试没有跑 `checkFinal`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— reorder 后的 DECISIONS 仍能让 checkFinal 通过。
- 保持绿色: 默认列顺序的 checkFinal 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts`
- 来源：Round 8 state-gates-cli hunter（BUG-1092/757 的 sibling）。
