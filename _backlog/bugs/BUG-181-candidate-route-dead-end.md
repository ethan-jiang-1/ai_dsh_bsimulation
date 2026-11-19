---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
---

# BUG-181: no skill advances to candidates or validated, so H2 is unreachable

## 症状

按 shipped skill 走 candidate route：[synthesize/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md)
在 H1 `review_route candidates` 后说 “load candidate”，但没有
`advance --to candidates`；[candidate/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md)
记录 `candidate_selection`、建 PLAN、跑 `check --gate plan/pev`，但没有
`advance --to validated`。[deliver/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md)
只在 validated/closed 入口。照字面执行会停在 reviewed/candidates，H2/FINAL
不可达；advance 只藏在 `reference/PHASES.md` 的 gate 表里。

## 根因

owner：`packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` +
`synthesize/SKILL.md`。boundary：已有 review_route/H2 的显式 advance 不变；
candidate route 的 skill 要像 basis/simulate/deliver 一样命名 advance+gate。
证伪：按两个 skill 能到 validated，这个观察就不成立。

## 复现

文本：`grep -n "advance" packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`
→ 没有 candidates/validated 的 advance；对照
[PHASES.md](../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md)
的 reviewed/candidates 行。行为影响：按 skill 走会卡住（未跑完整 run）。

## 本该红的检查

run-protocol 的 “entry skill resolves from case state” 与 CHARTER §9
(skill is the procedure)。没有测试读 skill 步骤；run-protocol 测试直接
`advance`。[presets.spec.mjs](../../tests/contracts/presets.spec.mjs) 只
pattern-match frontmatter。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-177（the shipped carriers name the gate contract）
- 同组: BUG-177-h1-h2-card-contract-contradiction（primary）

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the candidate route skills name their advance and gate`
  同时保持 PHASES 表、deliver/start/simulate 的现有步骤。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `candidate/SKILL.md` + `synthesize/SKILL.md`。同类位置：
[BUG-177](BUG-177-h1-h2-card-contract-contradiction.md) 的 skill 文本不一致。
