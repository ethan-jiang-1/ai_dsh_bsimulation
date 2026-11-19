---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
---

# BUG-180: the basis skill never names the gate-required Readiness Summary

## 症状

[basis/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/basis/SKILL.md)
定义了 Basis Items 列、Coverage route、`## Sources` mirror，但从未提
`## Readiness Summary`、`source_id`、`item|requirement|state|route` 这些
gate-required 名称。`basis` gate 硬失败 “missing ## Readiness Summary” 和
“has no data rows”；一个严格按 skill 写的 BASIS.md 会红。`scaffold` 里也没有
`BASIS.template.md`，`reference/PHASES.md` 也不点名该 section。

## 根因

owner：`packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`
（+ `scaffold/templates/run/reference/PHASES.md`）。boundary：已有
Readiness/Sources/Coverage 的 BASIS 仍绿；缺 section/列仍红；skill 要命名与
gate 相同的 section/列。证伪：按 skill 写能过 basis，这个观察就不成立。

## 复现

init；严格按 skill 写 `basis/BASIS.md` + `basis.json` + `sources.json`
（B-* 表、Sources 用 `id`、Coverage）；`bin/bsim check . --gate basis` →
`missing ## Readiness Summary`（以及 `sources` 的列错误）。静态：
[basis.mjs](../../packages/bizsim-pack/src/lib/gates/basis.mjs) 的
`Readiness Summary`；`find packages/bizsim-pack/scaffold -iname '*basis*'` →
空。

## 本该红的检查

simulation-basis spec、PHASES 的 per-phase minimum。现有
[artifact-gates.spec.mjs](../../tests/lib/gates/artifact-gates.spec.mjs) 直接
构造已含 section 的 BASIS，没有 skill→gate 路径。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-177（the shipped carriers name the gate contract）
- 同组: BUG-177-h1-h2-card-contract-contradiction（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `the basis skill names every section and column the gate requires`
  同时保持缺 section/列红、已有 BASIS 绿。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `basis/SKILL.md` + `PHASES.md`。同类位置：
[BUG-178](BUG-178-panel-brief-template-missing.md) 的 skill 省略 gate 要求。
