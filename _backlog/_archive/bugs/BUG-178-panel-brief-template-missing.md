---
status: 已修
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
review: agent
reviewed: 2026-11-19
reviewer: subagent:cddf6c64-d7ed-482b-9974-9ddc164da946
review_note: backlog:prove-red BUG-178-panel-brief-template-missing RED then GREEN (its own named regression, minimal carrier patch)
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

- 先红: `node --test --test-name-pattern="the panel brief template exists and the skill names its required labels" tests/lib/gates/artifact-gates.spec.mjs` -> 载体文本/文件缺失，断言失败
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-178-panel-brief-template-missing`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
index de3ac18..7fed9bf 100644
--- b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
@@ -40,7 +40,3 @@ description: Use when the Basis is ready and the Lead must assemble the fixed wo
      gate checks only `state.active_candidate`.
-5. Panel: write `panel/RUBRIC.md` and `brief.md` (copy the run-local
-   `panel/brief.template.md`; the pack ships it at
-   `scaffold/templates/run/panel/brief.template.md`) before spawning; the brief carries
-   `- Run`, `- Question`, `- Basis` with a `B-*`, and `- Scenarios` with a
-   scenario id. The brief
+5. Panel: write `panel/RUBRIC.md` and `brief.md` before spawning. The brief
    names at least one `B-*` and one scenario input (`base`/`upside`/`downside`).
diff --git b/packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md a/packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md
deleted file mode 100644
index 41426fe..0000000
--- b/packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md
+++ /dev/null
@@ -1,9 +0,0 @@
-<!-- Copy to panel/brief.md and fill every field. The panel gate reads these labels. -->
-# Panel brief
-
-- Run: <run_id>
-- Question: <the decision question>
-- Basis: <B-001 and the one fact it pins>
-- Scenarios: <S-1 base / upside / downside>
-- Ask: <the H1 question the panel informs>
-- Constraints: <budget, time, or policy that bounds the answer>
```

## 修复关联

fixed by `preset-skill-contract`；owner `packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md` 等载体文件，回归在 `tests/lib/gates/artifact-gates.spec.mjs`。本卡补丁只回退该载体的文本/模板。
