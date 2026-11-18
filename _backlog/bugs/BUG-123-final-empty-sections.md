---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: gate-content-presence
---

# BUG-123: final accepts empty or fenced required sections

## 症状

`checkFinal` 对每个 required section 只做 `sectionBody(text, section) === null`。
把 `## Risks and triggers` 的正文清空，或把 `## 90-day actions` 的正文换成一个
空的 fenced block，`bsim check --gate final` 仍返回 `ok:true`。
`TBD`/`TODO` 只被全文正则拦；空 body 和空 fence 都不触发。

## 根因

[final.mjs](../../packages/bizsim-pack/src/lib/gates/final.mjs) 只检查 heading
存在；`Evidence map` 有专门的空表检查，`Open gaps` 有 `=== ''` 检查，
其他 required section 没有。owner：`packages/bizsim-pack/src/lib/gates/final.mjs`。
boundary：v9 brief region/digest、Evidence map 的 source-map 行、Human decision
record 的 DEC-*、outcome_kind、H2 disposition 不变。证伪：空/仅 fence 的 required
section 让 gate 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/low-confidence/probe-gate-empties.mjs` 的
`final-empty-risks-and-triggers` 与 `final-fenced-90-day-actions`。
Observed：`green`；Expected：红，说明 required section 没有内容。

## 本该红的检查

`final` 自己。一个 FINAL 的“风险与触发”“90 天行动”空着，和“Open gaps 空着”
是同一类形状；后者已有检查。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-120（a required section's content is data, not structure）
- 同组: BUG-120-assessment-empty-sections（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `final rejects an empty or fenced required section`
  同时保持 `Evidence map` 行、`Open gaps` 的 `none`、Human decision record 的
  DEC-* 和 v9 brief digest 检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/final.mjs`。同类位置：
`assessment` 的空 section（[BUG-120](BUG-120-assessment-empty-sections.md)）
是同一类 heading-only 接受。
