---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: redirect-declared-targets
---

# BUG-136: surface accepts a same-basename redirect target that is the wrong product

## 症状

把 redirect 表的 `checks/release/<market-index>.mjs` 行改成
`| ... | tools/dev/<market-index>.mjs |`（目标是一个同 basename 的假文件），
`checkSurface` 仍 `ok:true`。BUG-101/127/128 的修复要求“目标存在/kind 对/不同
basename 要有 successor 命令”，但 basename 相同时直接返回，不验证目标是不是
这个 entry 的当前产品。

## 根因

[surface.mjs](../../checks/gates/surface.mjs) 的 `redirectTargetErrors`：
`if (path.basename(from) === path.basename(target)) return [];`——同名的另一个文件
被当作 product。owner：`checks/gates/surface.mjs`。boundary：directory row 的
directory 检查、不同 basename 的 retired/script 检查、`RETIRED_PREFIXES` 双向
一致不变；same-basename 的错误产品要红。证伪：same-basename 假目标让 gate 红，
这个观察就不成立。

## 复现

一次性副本；把 `tools/release/market-index.mjs` 的目标改成
`tools/dev/<market-index>.mjs`，并在副本里创建这个假文件；`checkSurface`。
Observed：`{ok:true}`；Expected：红，说明目标不是该 retired entry 的产品。
完整探针：`runtime/tmp/explore/low-confidence-2/probe-round38b.mjs` 的
`surface-same-basename-wrong-target`。

## 本该红的检查

surface 的 redirect ledger。BUG-101 的 contract 是“names the current product”；
basename 相同不等于 product 相同。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a same-basename redirect target must be the current product`
  同时保持不同 basename 的 retired/script 检查、directory row 检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/surface.mjs`。同类位置：
[BUG-127](../_archive/bugs/BUG-127-surface-redirect-directory.md) / [BUG-128](../_archive/bugs/BUG-128-surface-redirect-script.md)
是同一“目标存在 ≠ 目标正确”的家族；修复者可以引入一份 declared mapping
（rename map）而不是继续按 basename 猜。
