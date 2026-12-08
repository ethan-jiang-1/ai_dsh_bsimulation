---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-skills-and-pevc-template-alignment
family: none
review: agent
reviewed: 2026-12-04
reviewer: agent
review_note: Archived with Batch C cluster fix-skills-and-pevc-template-alignment; 29/29 presets+carrier tests PASS; backlog:prove-red RED->GREEN verified.
---

# BUG-512: PEV-C templates/pev-validate omit required comparison_round and candidate/SKILL.md misnames Execution Readiness Summary

## 症状

随插件下发的模板与技能说明存在两处直接导致门禁失败的契约漂移：

1. `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` 指示 `candidates/C*/PLAN.md` 写章节标题 `## Execution Readiness`，而 `gates/plan.mjs` 强制要求 `## Execution Readiness Summary`（缺后者导致 `plan` 门禁失败）；
2. `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md`、`VALIDATE.template.md` 以及 `presets/validator/skills/pev-validate/SKILL.md` 均遗漏了 `gates/pev.mjs` 在 `comparison_round >= 1` 时强制要求的头部字段 `comparison_round: <n>`，按模板/技能填写会被 `bsim check --gate pev` 拒绝。

## 根因

新增多候选轮次门槛（`comparison_round` in `gates/pev.mjs`）及 `## Execution Readiness Summary`（`gates/plan.mjs`）后，对应的 skill 提示词与脚手架 PEV-C 模板未同步更新。

- Boundary：门禁代码校验要求本身不变，需修正的是 `candidate/SKILL.md`、`pev-validate/SKILL.md` 与 PEV-C 模板文件。
- Falsification：若 `candidate/SKILL.md` 写明 `## Execution Readiness Summary` 且 `PEV-C/*.template.md` 与 `pev-validate/SKILL.md` 均声明 `comparison_round`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
const cand = fs.readFileSync("./packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md", "utf8");
const tpl = fs.readFileSync("./packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md", "utf8");
const pval = fs.readFileSync("./packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md", "utf8");
console.log({
  candMissingSummaryHeading: cand.includes("Execution Readiness") && !cand.includes("Execution Readiness Summary"),
  tplMissingComparisonRound: !tpl.includes("comparison_round"),
  pevValMissingComparisonRound: !pval.includes("comparison_round"),
});
'
```

实测输出：`{ candMissingSummaryHeading: true, tplMissingComparisonRound: true, pevValMissingComparisonRound: true }`。

## 本该红的检查

`checks/gates/` 文档一致性检查未交叉核对技能/模板里的必需章节名和 `comparison_round` 头字段与 `gates/plan.mjs`、`gates/pev.mjs` 的一致。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-497-candidate-skill-orders-advance-before-candidate-selection
- 同组: BUG-497-candidate-skill-orders-advance-before-candidate-selection, BUG-512-pevc-templates-and-skills-omit-comparison-round-and-readiness-summary, BUG-513-deliver-skill-omits-candidate-flag-and-cites-missing-step-2b

## 修好判据

- 永久回归: tests/contracts/presets.spec.mjs :: PEV-C templates pev-validate skill and candidate skill align comparison_round and Execution Readiness Summary
- 边界保持绿色: `gates/plan.mjs`, `gates/pev.mjs`, and `CANDIDATE.template.md` contracts stay unchanged and green.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="PEV-C templates pev-validate skill and candidate skill align" tests/contracts/presets.spec.mjs` -> failed (`Execution Readiness Summary` and `comparison_round` missing)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-512-pevc-templates-and-skills-omit-comparison-round-and-readiness-summary`

```diff
--- a/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
+++ b/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
@@ -13,5 +13,5 @@
    - `sketch`: Plan At A Glance, Decision Basis, Scenario Fit.
    - `draft`: + Workstreams, KPI And Guardrails, Risks, Triggers, And Contingencies.
-   - `candidate`: + Validation And Open Decisions, Execution Readiness Summary,
+   - `candidate`: + Validation And Open Decisions, Execution Readiness,
      Objective And Boundary, Main Bets, Cadence And Decision Rights,
      Dependencies And Preconditions.
--- a/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md
+++ b/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md
@@ -8,13 +8,11 @@
 1. Read `pev/<lane>/iter-<n>/PLAN.md`; enumerate its hooks and output contract.
    The PLAN carries `source_iteration` and either `source_basis_digest` (PEV-A)
-   or `plan_digest` (and `comparison_round` when `>= 1`) (PEV-C); copy those
-   values into VALIDATE unchanged.
+   or `plan_digest` (PEV-C); copy those values into VALIDATE unchanged.
 2. Read the validated artifact, `basis/`, `scenarios/`, and only the sources
    the PLAN names. Do not read `EXECUTE.md`.
 3. For each hook, record pass/fail and the exact evidence.
 4. Write `pev/<lane>/iter-<n>/VALIDATE.md`:
-   - `source_iteration` and `source_basis_digest` (PEV-A) or `plan_digest` and
-     `comparison_round` when applicable (PEV-C), copied from PLAN without
-     backticks;
+   - `source_iteration` and `source_basis_digest` (PEV-A) or `plan_digest`
+     (PEV-C), copied from PLAN without backticks;
    - `validation_verdict: pass | fail | human_review_required`;
    - `## Hook results` table (`result` is strictly `pass` or `fail`, never notes);
--- a/packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md
+++ b/packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md
@@ -3,5 +3,4 @@
 - source_iteration: <n>
 - plan_digest: <64-hex>
-- comparison_round: <n>
 
 ## Candidate
--- a/packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md
+++ b/packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md
@@ -3,4 +3,3 @@
 - source_iteration: <n>
 - plan_digest: <64-hex>
-- comparison_round: <n>
 - validated_by: validator
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-skills-and-pevc-template-alignment/`
- `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`
- `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`
- `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md`
- `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`
- `tests/contracts/presets.spec.mjs`
