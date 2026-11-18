---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: artifact-settlement-integrity
---

# BUG-151: FINAL Human decision record accepts any existing DEC, even one that contradicts H2

## 症状

一个已经关闭的 quick_review 基线里，H2 是 `DEC-004 adopt`，但 FINAL 的
`## Human decision record` 写的是 `DEC-001 adopted.`（DEC-001 是
`frame_run confirm`）；把 FINAL 改成 `DEC-002 rejected outright.`（DEC-002 是
`basis_authorize approve`），`bsim check --gate final` 仍然 `PASS final`。
FINAL 记录的人类决定可以与真正的 H2 disposition/outcome 相反，gate 只检查
“DEC 存在”。

## 根因

[final.mjs](../../packages/bizsim-pack/src/lib/gates/final.mjs) 的
`Human decision record` 检查只对 `DEC-\d+` 调 `decisionExists`，不读该行的
`type`/`option`/`candidate`，也不与 H2 `candidate_disposition` 或
`outcome_kind` 对照。owner：`packages/bizsim-pack/src/lib/gates/final.mjs`。
boundary：未知 DEC 仍红；H2 缺失仍红；真正的 adopt/revise/alternative/reject
行仍绿。证伪：FINAL 引用 `DEC-002 rejected` 而 H2 是 adopt 时 final 红，这个
观察就不成立。

## 复现

`runtime/tmp/explore/contract-first/identity/probe1.mjs` 的 P5；用真 gate engine
和真 CLI：
`node packages/bizsim-pack/scripts/bsim/cli.mjs check <p5> --gate final` →
`PASS final`。基线 helper `tests/helpers/bundle/final.mjs` 本身写
`DEC-001 adopted.`，与 H2 DEC-004 不一致，所有绿测试把这个错 baked in。

## 本该红的检查

decision-brief 的 “Human decision record 记录真实决定”
（`openspec/specs/decision-brief/spec.md`）与 run-protocol 的 H2。现有
[did-settlement.e2e.mjs](../../tests/lib/gates/did-settlement.e2e.mjs) 只测未知
`DEC-999`，没有测“存在但错”的 DEC。

## 修复编组

- 编组: cluster
- 共同契约: an aggregate must cite the decision it aggregates — FINAL's human record names the H2 decision, its source map resolves the basis/evidence it cites, the panel brief is bound to the run, and the chair's consensus/dissent agree with the verdicts.
- 同组: BUG-152-final-evidence-basis-unresolved, BUG-155-panel-brief-run-unbound, BUG-156-panel-report-verdict-consistency
- 不并组: BUG-142..154 是 run 记录/结构（已归档）；本组是 FINAL/panel 的跨文件引用与一致性。

## 修好判据

- 永久回归: `tests/lib/gates/did-settlement.e2e.mjs` :: `FINAL Human decision record must cite the H2 decision`
  同时保持未知 DEC、H2 缺失、真正匹配的 adopt/revise/alternative/reject。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/final.mjs`。同类位置：
[BUG-152](BUG-152-final-evidence-basis-unresolved.md) 的 FINAL 引用解析。
