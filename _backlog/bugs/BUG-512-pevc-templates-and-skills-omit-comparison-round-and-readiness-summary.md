---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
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
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
