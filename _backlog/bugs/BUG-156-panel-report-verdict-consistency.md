---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: artifact-settlement-integrity
---

# BUG-156: PANEL.md consensus/dissent is not reconciled with the verdicts

## 症状

一个 decision_review 的 `panel/verdicts/*.json` 三票都是 `conditional`，但
`panel/PANEL.md` 的 `Consensus:` 被改成 `approve`、`Dissent:` 改成 `none`；
`runGate('panel')` 仍然 `ok:true`。`checkPanelReport` 只检查四个 label 非空/非
placeholder，不读 verdict JSON；一个 chair 可以写“全票通过、无异议”，而实际
三票都有异议。

## 根因

[panel.mjs](../../packages/bizsim-pack/src/lib/gates/panel.mjs) 的
`checkPanelReport` 只看 `PANEL_REPORTS` 的 `reportContent`；`checkVerdict` 只
校验单票字段；两者没有交叉。owner：
`packages/bizsim-pack/src/lib/gates/panel.mjs`。boundary：未知/空
consensus/dissent 仍红；三票一致时的 approve/none 仍绿；真正的
conditional/ dissent 要能对应。证伪：三票 conditional + PANEL approve/none
让 panel 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-panel-report.mjs`：base
`{ok:true, errors:[]}`；把 `Consensus:` 改成 `approve`、`Dissent:` 改成
`none` 后仍 `{ok:true, errors:[]}`。真实 `writePanel` 写三票 conditional。

## 本该红的检查

expert-panel 的 “SHALL NOT average verdicts or hide a disagreement”
（`openspec/specs/expert-panel/spec.md`）。现有
[artifact-gates.spec.mjs](../../tests/lib/gates/artifact-gates.spec.mjs) 的 panel
用例只覆盖空 label/缺 B-*，没有 consensus/dissent 与 verdict 的对照。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-151（an aggregate cites the decision it aggregates）
- 同组: BUG-151-final-human-decision-contradicts-h2（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `PANEL consensus and dissent agree with the verdicts`
  同时保持空/placeholder、三票一致、真实 conditional 的现有行为。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/panel.mjs`。同类位置：
[BUG-155](BUG-155-panel-brief-run-unbound.md) 的 brief 与 state、
[BUG-151](BUG-151-final-human-decision-contradicts-h2.md) 的 FINAL 与 H2。
