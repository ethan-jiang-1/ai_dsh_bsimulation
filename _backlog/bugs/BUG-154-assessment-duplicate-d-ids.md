---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: run-record-integrity
---

# BUG-154: the assessment register accepts duplicate D-IDs and final resolves them last-wins

## 症状

`assessment/DECISIONS.md` 里出现两条 `D-001`（一条 accepted、一条 draft）时，
`bsim check --gate assessment` 仍然 `PASS assessment`。FINAL 的
`didStatuses` 用 `statuses.set(cells[0], …)` 建 Map，后一条覆盖前一条；如果
draft 在后，一个未 settled 的 D-ID 可以被 FINAL 当成 settled 引用。D-ID 是
identity key，重复行应红。

## 根因

[assessment.mjs](../../packages/bizsim-pack/src/lib/gates/assessment.mjs) 的
register 解析没有 duplicate 检查；[final.mjs](../../packages/bizsim-pack/src/lib/gates/final.mjs)
的 `didStatuses` 是 last-wins Map。owner：
`packages/bizsim-pack/src/lib/gates/assessment.mjs` +
`packages/bizsim-pack/src/lib/gates/final.mjs`。boundary：未知 D、rejected、
draft 仍红；单条 D 的现有状态不变；重复 D 要红。证伪：两条 D-001 让
assessment 红，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first/identity/probe1.mjs` 的 P7；真 CLI：
`node packages/bizsim-pack/scripts/bsim/cli.mjs check <p7> --gate assessment` →
`PASS assessment`。重复行是 accepted + draft 两个 identity。

## 本该红的检查

assessment 的 D-ID identity-keyed register（`openspec/specs/assessment/spec.md`）
与 run-protocol 的 “Only settled D-IDs support a conclusion”。现有
[run.spec.mjs](../../tests/lib/run/run.spec.mjs) 有 duplicate B-* 测试，没有
duplicate D-*；did-settlement 只覆盖未知/rejected/draft。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-142（the run's records are cross-checked with state）
- 同组: BUG-142-current-md-partial-derived-check（primary）

## 修好判据

- 永久回归: `tests/lib/run/run.spec.mjs` :: `duplicate D-IDs are rejected`
  同时保持 duplicate B、未知 D、settled/rejected/draft 的现有行为。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/assessment.mjs` +
`final.mjs`。同类位置：
[BUG-151](BUG-151-final-human-decision-contradicts-h2.md) 的 DEC 解析也只查存在。
