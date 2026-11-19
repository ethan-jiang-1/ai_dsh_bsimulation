---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
---

# BUG-178: the panel gate names a brief template the pack does not ship

## 症状

[simulate/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md)
step 5 只说 panel brief “names a B-* and a scenario input”；实际
[panel.mjs](../../packages/bizsim-pack/src/lib/gates/panel.mjs) 的 `checkBrief`
要求 labeled `- Run:`/`- Decision question:` 等非空字段，失败信息还说
“copy the template and fill it”。但 `scaffold/templates/run/panel/` 只有
`PANEL.md` 和 `verdict.template.json`，没有 `brief.template.md`（也没有
`RUBRIC` 模板）。一个按 skill 写的 brief 会红，gate 指向一个不存在的模板。

## 根因

owner：`packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` +
`packages/bizsim-pack/src/lib/gates/panel.mjs` +
`packages/bizsim-pack/scaffold/templates/run/panel/`。boundary：真正的 labeled
brief 仍绿；空 label 仍红；template 存在或 skill 明确 labels；gate 不应命名
不存在的文件。证伪：skill 按 gate 要求写，这个观察就不成立。

## 复现

init 一个 stress_test/decision_review；按 skill 写
`panel/brief.md`（heading + “B-001 base”）；`bin/bsim check . --gate panel`
→ `brief.md: no labeled fields; copy the template and fill it`；
`ls packages/bizsim-pack/scaffold/templates/run/panel/` → 只有 `PANEL.md`、
`verdict.template.json`。

## 本该红的检查

expert-panel 的 “Rubric precedes verdicts”（label values、`- Run:` = run_id）
与 docs/guides/67 的 scaffold 资产集。现有
[artifact-gates.spec.mjs](../../tests/lib/gates/artifact-gates.spec.mjs) 手写
brief，没有 skill→gate 的路径；没有测试读 skill 文本或检查模板存在。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-177（the shipped carriers name the gate contract）
- 同组: BUG-177-h1-h2-card-contract-contradiction（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `the panel brief template exists and the skill names its required labels`
  同时保持无 label/空 label 红、真实 brief 绿。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `simulate/SKILL.md` + `panel.mjs` + `scaffold/templates/run/panel/`。
同类位置：[BUG-180](BUG-180-basis-skill-missing-readiness.md) 的 skill 省略
gate-required section。
