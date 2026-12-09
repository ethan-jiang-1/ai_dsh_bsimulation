---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: brief-and-cases-state-honesty
family: brief-state-honesty
---

# BUG-708: a closed case with an unreadable decisions ledger is attributed, not shown healthy

## 症状

a closed case with an unreadable decisions ledger is attributed, not shown healthy

## 根因

见 `packages/bizsim-pack/src/cockpit/cases.ts`：投影里的状态（blocked / legacy / 等待人工）齐全，但渲染层把它们与“可继续推进”混为一谈，于是隐藏了阻塞原因、仍给出无效拍板项，或把等待说成推进中。

## 复现

真实入口是 Cases / Brief / Process；永久回归见 `tests/lib/cockpit/cases-ledger-attribution.spec.ts`。

## 本该红的检查

现有渲染回归只覆盖 happy path，未覆盖 blocked / legacy / waiting 三种投影。

## 修复编组

- 编组: cluster
- 共同契约: 投影里的终态与等待态必须在 UI 上如实呈现，并且不再提供无效的拍板项。
- 同组: BUG-704, BUG-705, BUG-706, BUG-707
- primary: BUG-704

## 修好判据

永久回归断言：a closed case with an unreadable decisions ledger is attributed, not shown healthy
- 永久回归: `tests/lib/cockpit/cases-ledger-attribution.spec.ts` :: `a closed case with an unreadable decisions ledger is attributed, not shown healthy`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/cockpit/cases.ts`
