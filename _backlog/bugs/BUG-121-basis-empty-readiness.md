---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: gate-content-presence
---

# BUG-121: basis accepts an empty Readiness Summary

## 症状

`checkBasis` 只对 `## Readiness Summary` 做 `hasSection`；把该节的表头和分隔行
留下、数据行全部删掉，`bsim check --gate basis` 仍返回 `ok:true`。一个没有
readiness 结论的 Basis 因此能通过自己的 gate。

## 根因

[basis.mjs](../../packages/bizsim-pack/src/lib/gates/basis.mjs) 用 `hasSection` 检查
Readiness Summary，只对 `## Basis Items` 用 `sectionTable` 校验行/列；
`sources` gate 也不读 Readiness Summary。owner：
`packages/bizsim-pack/src/lib/gates/basis.mjs`。boundary：`Basis Items`、`Sources`、
`basis.json` 的现有校验不变；Readiness 的 `readiness_class`/`basis_refs` 至少要有
一行。证伪：空 Readiness Summary 让 gate 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/low-confidence/probe-gate-empties.mjs` 的
`basis-empty-readiness-summary` case；或手工把 `basis/BASIS.md` 的
`## Readiness Summary` 数据行删掉，`runGate(runDir, 'basis')`。
Observed：`green`；Expected：红，说明 readiness 没有结论。

## 本该红的检查

`basis` 自己。`Readiness Summary` 是 `Basis Items` 的人类结论面，空表等于没有
readiness；`sources` 只覆盖 `Sources`/`Coverage`，不覆盖它。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-120（a required section's content is data, not structure）
- 同组: BUG-120-assessment-empty-sections（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `basis rejects an empty Readiness Summary`
  同时保持 `Basis Items` 的 required columns、frame_ref、route 检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/basis.mjs`。同类位置：
`## Coverage` 的空表由 [BUG-122](BUG-122-sources-empty-coverage.md) 覆盖。
