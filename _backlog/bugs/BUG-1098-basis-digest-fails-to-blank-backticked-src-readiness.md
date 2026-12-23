---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1098: canonicalBasisText fails to blank readiness for backticked `SRC-1` rows, breaking digest invariance

## 症状

Flipping `readiness` from `reference_only` to `evidence_ready` on a row whose `source_id` is written as `` `SRC-1` `` changes `basisDigest(runDir)`, causing false basis-freeze breakage after review.

## 根因

`packages/bizsim-pack/src/lib/digest.ts` (`canonicalBasisText`) tests `/^SRC-\d+$/` against raw `cells[sourceIdIndex]` without stripping surrounding backticks (unlike `sources.ts`/`basis.ts`). Boundary: plain `SRC-1` rows stay invariant.

## 复现

Flip `readiness` on `` `SRC-1` `` vs `SRC-1`:
- Backticked `` `SRC-1` `` digest equal?: `false` (`83f440fa982d` vs `01cf2a886635`)
- Plain `SRC-1` digest equal?: `true`

## 本该红的检查

缺少带反引号 `source_id` 的 `basisDigest` 蜕变不变性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/run/digest.spec.ts（待修时落测） :: `blanks readiness on backticked SRC-* rows in canonicalBasisText`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/digest.ts` (`canonicalBasisText`)
- 来源：Round 7 Hunter #3（RE-31 蜕变/规范化差分审计）。
