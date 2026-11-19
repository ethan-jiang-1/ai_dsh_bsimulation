---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
---

# BUG-179: synthesize says keep ASSESSMENT brief markers that no template or skill names

## 症状

[synthesize/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md)
v9+ 说 “Keep the `## Decision brief` region markers in ASSESSMENT, and run
`./bin/bsim brief <run> --write`”。但 init 后的 `assessment/` 是空的，没有
`ASSESSMENT.template.md`；`writeBrief` 要求精确的
`<!-- bizsim:brief:start -->` / `<!-- bizsim:brief:end -->`，否则失败；唯一
包含这个 literal 的文件是 `deliverables/FINAL.template.md`，不是 ASSESSMENT，
也不在任何 skill/reference。新 case 按 skill 写一个普通 `## Decision brief`
标题后，`bsim brief --write` 直接失败。

## 根因

owner：`packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md` +
`packages/bizsim-pack/src/lib/brief-render.mjs` +
`packages/bizsim-pack/scaffold/templates/run/assessment/`（缺失模板，待新增）。
boundary：已有 markers 的 ASSESSMENT 仍绿；普通标题仍失败；新 case 要有模板或
skill 明确 literal。证伪：按 skill 写能 `brief --write`，这个观察就不成立。

## 复现

init（schema 11）；写一个普通 `## Decision brief` 标题的 ASSESSMENT.md；
`./bin/bsim brief . --write` → `assessment/ASSESSMENT.md has no marked
<!-- bizsim:brief:start --> region`；`check --gate brief` 失败。

## 本该红的检查

decision-brief 的 rendered region/digest、legacy-runs 的 “write each real
artifact from its phase skill”。现有 brief 测试直接构造带 marker 的
ASSESSMENT，没有从 shipped scaffold/skill 开始。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-177（the shipped carriers name the gate contract）
- 同组: BUG-177-h1-h2-card-contract-contradiction（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `a fresh case can write the ASSESSMENT brief region from the shipped scaffold`
  同时保持已有 marker、digest、FINAL region。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `synthesize/SKILL.md` + `brief-render.mjs` + `scaffold/templates/run/assessment/`。
同类位置：[BUG-178](BUG-178-panel-brief-template-missing.md) 的缺失模板。
