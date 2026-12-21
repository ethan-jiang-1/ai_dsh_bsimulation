---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-885: at phase closed an edited - Gate: line passes checkStructure (only a missing line is caught)

## 症状

reviewed quick_review seed → `setState {phase:'closed',status:'closed_unpublished'}` → `writeCurrent`（写 `- Gate: none (decision step; see \`reference/PHASES.md\`)`）→ 把该行改成 `- Gate: closed: \`none\`` 后 `checkStructure(runDir)` 的 gate-line 错误为空（前后都只有 `missing deliverables/FINAL.md`）。删除该行会被抓，篡改不会被抓；`accepted_working_view` 同理。违反 gates spec「Its - Gate: line SHALL equal the exact gate set … (or the documented decision-step text), so a weakened or edited line fails structure」。

## 根因

gates/structure.ts 的 `expectedGateLine()` 在 closed 返回 null（没有 next target）；`compassFieldErrors` 只在 `expectedGate !== null` 时比较（缺失分支仍会报）。`deriveCompass` 实际仍写 `- Gate: none (decision step; …)`。即 closed 阶段的 Gate 行只有「存在性」检查，没有「等于派生值」检查。

## 复现

`pnpm exec tsx runtime/round2-hunt/owner-pair-roundtrip/poc-closed-gate-line.ts`

## 本该红的检查

BUG-847 的回归只覆盖 reviewed；没有 closed（closed_unpublished / accepted_working_view）的 Gate-line 篡改用例。

## 修复编组

- 编组: solo
- 不并组: BUG-847: 旧 reviewed Gate 行检查；此卡是 closed 的 expectedGateLine 早退

## 修好判据

- 永久回归: tests/lib/gates/round2-closed-gate-line.spec.ts :: `an edited Gate line at closed fails structure`
- 必须保持：closed 正常 Gate 行与缺失行报错。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/structure.ts`（`expectedGateLine` / `compassFieldErrors`）
- `packages/bizsim-pack/src/lib/navigation.ts`（`deriveCompass`）
- 契约：`openspec/specs/run/gates/spec.md`
