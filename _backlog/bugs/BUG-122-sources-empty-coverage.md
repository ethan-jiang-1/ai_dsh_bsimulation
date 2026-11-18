---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: gate-content-presence
---

# BUG-122: sources accepts an empty Coverage table

## 症状

`checkCoverage` 要求 `## Coverage` 表存在、列存在，但**不要求任何数据行**。
把 `| item | requirement | state | route |` 的表头留下、数据行删掉，
`bsim check --gate sources` 仍返回 `ok:true`。一个完全没有 coverage 记录的
Basis 因此通过 sources gate。

## 根因

[sources.mjs](../../packages/bizsim-pack/src/lib/gates/sources.mjs) 的
`checkCoverage` 只遍历 `table.data.filter(...)`；空数组不产生错误。
owner：`packages/bizsim-pack/src/lib/gates/sources.mjs`。boundary：
`basis/sources.json` 的非空数组、`## Sources` 的 SRC-* 双向对账、
required+missing 的 route 规则不变。证伪：空 Coverage 表让 gate 红，这个观察
就不成立。

## 复现

`node runtime/tmp/explore/low-confidence/probe-more-gates.mjs` 的
`sources-empty-coverage` case；或手工删掉 `basis/BASIS.md` 的 Coverage 数据行，
`runGate(runDir, 'sources')`。Observed：`green`；Expected：红，说明没有 coverage
条目。

## 本该红的检查

`sources` 自己。Basis Items 有 item/requirement/state/route 的语义；一张空表
证明不了“每个 required item 都被覆盖”。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-120（a required section's content is data, not structure）
- 同组: BUG-120-assessment-empty-sections（primary）

## 修好判据

- 永久回归: `tests/lib/gates/sources.spec.mjs` :: `sources rejects an empty Coverage table`
  同时保持 `Sources` 表的 SRC-* 双向对账和 required+missing 的 route 检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/sources.mjs`。同类位置：
`basis` 的空 `Readiness Summary` 是 [BUG-121](BUG-121-basis-empty-readiness.md)。
