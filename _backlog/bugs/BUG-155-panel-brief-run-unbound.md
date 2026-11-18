---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: artifact-settlement-integrity
---

# BUG-155: panel/brief.md Run is not bound to state.run_id

## 症状

一个 reviewed 的 `decision_review` 运行，`panel/brief.md` 第 4 行是
`- Run: fixture-run`，而 `state.run_id` 是 `case-run`；`runGate('panel')` 仍然
`ok:true`，且 `panel/brief.md` 里的 question/B-*/scenario 也没有和 state/basis
对照。stock 的 `writePanel` helper 自己就写 `fixture-run`，所以所有“panel 绿”
的测试都把这个错 baked in。一个 panel brief 可以指向另一个 case，chair 仍按它
出 verdict。

## 根因

[panel.mjs](../../packages/bizsim-pack/src/lib/gates/panel.mjs) 的 `checkBrief`
只检查 labeled 值非空、unfenced 文本里有一个 `B-\d+` 和一个 scenario token；
不读 `state.run_id`/`basisDigest`/scenario id，也不查 `- Run:` 的值。owner：
`packages/bizsim-pack/src/lib/gates/panel.mjs`。boundary：空 label、无 B-*、
无 scenario 仍红；真正的同 run brief 仍绿；`writePanel` 的 fixture 要改成
state.run_id。证伪：`- Run: fixture-run` 对 `case-run` 让 panel 红，这个观察就
不成立。

## 复现

`runtime/tmp/explore/contract-first/identity/probe2.mjs`：构建 decision_review，
打印 `base panel: true []`；`panel/brief.md` 的 `- Run:` 是 `fixture-run`，
`state.json` 的 `run_id` 是 `case-run`。再改 `- Run:` 到另一个值仍绿（同一个
`checkBrief` 路径）。

## 本该红的检查

expert-panel 的“brief freezes the Basis/scenario inputs before verdicts”
（`openspec/specs/expert-panel/spec.md`）。现有
[artifact-gates.spec.mjs](../../tests/lib/gates/artifact-gates.spec.mjs) 的 panel
用例只覆盖空 label/缺 B-*；没有 state.run_id 绑定。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-151（an aggregate cites the decision it aggregates）
- 同组: BUG-151-final-human-decision-contradicts-h2（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `panel/brief.md Run must match state.run_id`
  同时保持空 label、无 B-*、无 scenario、真正同 run 的 brief。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/panel.mjs`。同类位置：
[BUG-151](BUG-151-final-human-decision-contradicts-h2.md) 的 FINAL 引用、
[BUG-152](BUG-152-final-evidence-basis-unresolved.md) 的 B-* 解析。
