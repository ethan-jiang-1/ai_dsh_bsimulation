---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1109: CAPS.basis = 60 truncates referenced Basis items, stripping unit/label and bypassing client unit checks

## 症状

With >60 Basis items where a derived metric references `B-65`, `studio.ts` truncates `studio.basis.items` to 60 entries while keeping `model.numericBasis["B-65"]`. The client loses `B-65` label/unit and passes `inputUnits[param] = ""`, bypassing client-side unit validation.

## 根因

`packages/bizsim-pack/src/cockpit/studio.ts` (`CAPS.basis = 60`, `readBasis`) drops referenced items beyond index 60 while `packages/bizsim-pack/src/client/contract/what-if-calc.ts` (`isValidWhatIfUnits`, `extractWhatIfDrivers`) looks up units/labels exclusively in `basis.items`. Boundary: total list display cap remains bounded while referenced IDs retain metadata.

## 复现

Create 65 Basis items with `B-65` (`{ value: 1000, unit: "EUR", label: "Item 65" }`) referenced by `calc.runway.v1`:
- `{ basisItemsCount: 60, truncated: true, b65Driver: { id: "B-65", param: "cash", label: "cash", unit: "", base: 1000 } }`.

## 本该红的检查

缺少 >60 Basis 条目时的服务端/客户端 what-if 投影一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/cockpit/studio.spec.ts（待修时落测） :: `preserves unit and label metadata for referenced basis items beyond cap`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/studio.ts` (`CAPS.basis`, `readBasis`)
- `packages/bizsim-pack/src/client/contract/what-if-calc.ts` (`isValidWhatIfUnits`, `extractWhatIfDrivers`)
- 来源：Round 7 Hunter #4（RE-51 有损投影审计）。
