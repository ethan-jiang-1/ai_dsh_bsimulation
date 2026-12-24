---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1151: what-if-calc driverBounds returns max < base for tiny valid values (1e-21)

## 症状

合法数值 Basis 值 `1e-21` 得到 `{base: 1e-21, min: 0, max: 1e-22, step: 1e-22}`；`base` 落在
`[min, max]` 之外，`<input type="range">` 会把显示的 driver 值夹掉。`extractWhatIfDrivers` 是 slider
bounds 的唯一 owner。

```text
{"id":"B-1","param":"customers","base":1e-21,"min":0,"max":1e-22,"step":1e-22}
base within [min,max]: false | step > 0: true
```

## 根因

`packages/bizsim-pack/src/client/contract/what-if-calc.ts` 的 `roundCoord` 用
`Number(value.toFixed(dp))` 且 dp 上限 20；`1e-21` 及更小的 `toFixed(20)` 为 0，算出的 max 归零；
`max <= min` 的 fallback（`max = min + step`）仍远低于 base。边界：≥1e-20 的 base 正常；
`Number.MIN_VALUE` 已由 BUG-1112 的另一机制（niceStep）修过。阈值扫出来是 1e-21。

owner: `packages/bizsim-pack/src/client/contract/what-if-calc.ts`（`roundCoord` / `driverBounds`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/07-whatif-tiny-bounds.ts
```

## 本该红的检查

BUG-1112 的回归只测 `Number.MIN_VALUE`；没有对 roundCoord toFixed(20) 边界的指数扫描。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— 任意有限正 base 必须落在 `[min, max]` 内。
- 保持绿色: 普通数量级的 slider bounds 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/what-if-calc.ts`
- 来源：Round 8 cockpit-client hunter（BUG-1112 的另一机制）。
