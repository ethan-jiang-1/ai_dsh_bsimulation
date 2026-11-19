---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
---

# BUG-177: shipped carriers disagree on whether H1 and H2 are one card or two

## 症状

同一个 pack 里三套互相矛盾的 H1/H2 指示：

- Lead preset persona、[OPERATIONS.md](../../packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md)、
  [synthesize/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md)：
  no-candidate run 把 H1+H2 合成一张卡，无 timeout，无 `(Recommended)`。
- [deliver/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md)
  step 2：no-candidate run 的 H1 route 和 H2 disposition 是**两张独立卡**。
- [COMMUNICATION.md](../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md)
  §3：三个检查点各一张 `ask_user_question` 卡，H1/H2 的 option 1 带
  `(Recommended)`。

run-protocol 的 “Each human checkpoint is one decision card” 支持“每个
H0/H1/H2 一张”，从没有授权合并两个 checkpoint；模型读到哪份文件，行为就不同。

## 根因

owner 文件：[lead preset](../../packages/bizsim-pack/presets/lead/preset.patch.yml)、
`scaffold/templates/run/reference/OPERATIONS.md`、`presets/lead/skills/synthesize/SKILL.md`
vs `presets/lead/skills/deliver/SKILL.md`、`scaffold/templates/run/reference/COMMUNICATION.md`。
boundary：H0/H1/H2 各一张（或 spec 明确记录合并 exception）要一致；现有
preset pattern 测试不变。证伪：三份文本一致，这个观察就不成立。

## 复现

`grep -n "separate cards" packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`；
`grep -n "合成一张\|without candidates" packages/bizsim-pack/presets/lead/preset.patch.yml packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`；
`grep -n "Recommended\|三个检查点" packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`。
四份都随 pack 发布。

## 本该红的检查

run-protocol 的 one-card checkpoint 规则与 skill/persona 的一致性。
[presets.spec.mjs](../../tests/contracts/presets.spec.mjs) 只 pattern-match
Lead preset 文本；没有测试 cross-check card-count/tag prose。

## 修复编组

- 编组: cluster
- 共同契约: the shipped carriers (preset, skills, scaffold/reference, templates) name the contract the gates enforce — one card per checkpoint, the panel brief fields, the ASSESSMENT brief region, the basis sections and columns, and the candidate route's advance/gate.
- 同组: BUG-178-panel-brief-template-missing, BUG-179-assessment-brief-markers-impossible, BUG-180-basis-skill-missing-readiness, BUG-181-candidate-route-dead-end
- 不并组: 前三组是 parser/protocol/CLI 代码；本组只改随包发布的文本、模板与 skill，不改 `src/**`。

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the human checkpoint card contract agrees across carriers`
  同时保持 preset pattern、COMMUNICATION、OPERATIONS 的其它规则。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `presets/lead/preset.patch.yml` + `scaffold/templates/run/reference/*` +
`presets/lead/skills/{synthesize,deliver}/SKILL.md`。同类位置：
[BUG-178](BUG-178-panel-brief-template-missing.md) / [BUG-180](BUG-180-basis-skill-missing-readiness.md)
的 skill 与 gate 不一致。
