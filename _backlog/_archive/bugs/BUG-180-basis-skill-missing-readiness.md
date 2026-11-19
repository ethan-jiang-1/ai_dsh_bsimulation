---
status: 已修
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
review: agent
reviewed: 2026-11-19
reviewer: subagent:cddf6c64-d7ed-482b-9974-9ddc164da946
review_note: backlog:prove-red BUG-180-basis-skill-missing-readiness RED then GREEN (its own named regression, minimal carrier patch)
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

- 先红: `node --test --test-name-pattern="the basis skill names every section and column the gate requires" tests/lib/gates/artifact-gates.spec.mjs` -> 载体文本/文件缺失，断言失败
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-180-basis-skill-missing-readiness`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/presets/lead/skills/basis/SKILL.md a/packages/bizsim-pack/presets/lead/skills/basis/SKILL.md
index 968154e..108bfb0 100644
--- b/packages/bizsim-pack/presets/lead/skills/basis/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/basis/SKILL.md
@@ -34,6 +34,4 @@ Rules:
 - A `decision_critical` row that is `missing` or `conflicting` routes
   `human_now` or `hard_stop`; `needs ...` is a gap, not a routed decision.
-- `## Readiness Summary` is required: one row per decision-critical class with
-  `readiness_class | basis_refs | safe_summary | route_or_revisit`.
 - Every row is also a full `basis.json` item with the same fields. A conflict
   register is a Markdown convention, not a second JSON schema.
```

## 修复关联

fixed by `preset-skill-contract`；owner `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md` 等载体文件，回归在 `tests/lib/gates/artifact-gates.spec.mjs`。本卡补丁只回退该载体的文本/模板。
