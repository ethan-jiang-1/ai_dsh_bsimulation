---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-panel-authoring-contract
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-059 RED then GREEN; pnpm test 1199, verify:fast PASS.
---

# BUG-059: panel gate 要求 spec 未规定的四个标签

## 症状

一个**语义上完整**的 PANEL.md（四类内容都有，但没有精确的
`consensus`/`dissent`/`conditions`/`unanswered` 标签）被 panel gate 拒绝：

```text
PANEL.md:
  The panel agrees on the recommendation.
  One lens dissents on timing.
  Proceed only after the pilot.
  The pricing question remains open.

=> ok:false
   PANEL.md does not report consensus
   PANEL.md does not report dissent
   ...
```

## 根因

`packages/bizsim-pack/src/lib/gates/panel.mjs` 的 `PANEL_REPORTS` 用精确标签 + 冒号/
heading 解析；spec 只要求报告四类内容，没有规定标签，`simulate` skill 也没有给出
作者格式。fix 把“有内容”收紧成了“有标签”。

## 复现

```sh
# 建合法 RUBRIC/brief/3 verdict；PANEL.md 写上面四句；node checkPanel(run)
# => 四个 'does not report ...'
```

## 本该红的检查

`artifact-gates.spec.mjs` 的新测试用带标签的 PANEL；没有“无标签但语义完整”的合法输入，也
没有 skill/模板与 gate 的标签契约。

## 修好判据

- 二选一并保持一致：
  1. 在 `simulate` skill / scaffold 中明确要求四个标签，gate 继续按标签；
  2. gate 接受自然语言报告（例如按段落/关键词/四类语义），并加合法无标签用例。
- 永久回归: tests/contracts/presets.spec.mjs :: the simulate skill names the four PANEL.md sections
- 空/占位 PANEL 仍失败。

## 红绿证据

- 先红: `node --test --test-name-pattern="the simulate skill names the four PANEL.md sections" tests/contracts/presets.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-059-panel-report-requires-labels`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
index 7fed9bf..f601498 100644
--- a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
+++ b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
@@ -41,9 +41,7 @@ description: Use when the Basis is ready and the Lead must assemble the fixed wo
 5. Panel: write `panel/RUBRIC.md` and `brief.md` before spawning. The brief
    names at least one `B-*` and one scenario input (`base`/`upside`/`downside`).
    Start 3–5 `panelist` children with different lenses. Each writes one verdict
-   JSON, no cross-talk. Lead writes `PANEL.md` with four labelled sections —
-   `## Consensus`, `## Dissent`, `## Conditions`, `## Unanswered` — one non-empty
-   line each, preserving dissent; no averaging. The panel gate reads these labels.
+   JSON, no cross-talk. Lead writes `PANEL.md`, preserving dissent; no averaging.
 6. When analysis, red team, panel, and PEV-A are complete, load `synthesize` with
    the `skill` tool. It writes `assessment/ASSESSMENT.md` and
    `assessment/DECISIONS.md`, then records the H1 route.
```

## 修复关联

- fix: `2026-11-14-panel-authoring-contract`（同域 bug 共享一个 fix change；本卡 源卡）。
- oracle：`openspec/specs/expert-panel/spec.md:68-72`（语义要求，无标签要求）。
- 落地: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `tests/contracts/presets.spec.mjs`
