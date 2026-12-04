---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-543: synthesize/SKILL.md specifies invalid assessment/DECISIONS.md columns rejected by checkAssessment

## 症状

`scaffold/templates/run/assessment/` 未提供 `DECISIONS.template.md`，Lead 在 `synthesize` 阶段唯一参照的 `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md` 要求写入 `assessment/DECISIONS.md` 的表头列为 `id`、`basis refs`、`evidence refs`、`plan effect`（含空格和裸 `id`）。按该技能文档写入后，`bsim check --gate assessment` 直接拒绝并报错缺少 `d-id`、`basis_refs`、`evidence_refs`、`plan_effect` 列，导致每次运行无法推进到 `reviewed`。

## 根因

`synthesize/SKILL.md` 中的表格列名与 `checkSettlement`（`packages/bizsim-pack/src/lib/gates/assessment.mjs`）强校验的蛇形/带连字符列名（`d-id`、`basis_refs`、`evidence_refs`、`plan_effect`）长期漂移，且缺少模板或技能-门禁一致性测试守卫。

- Boundary：既有按 `d-id`/`basis_refs`/`evidence_refs`/`plan_effect` 编写的 `assessment/DECISIONS.md` 必须继续通过 `checkAssessment`。
- Falsification：若按 `synthesize/SKILL.md` 给出的列名编写 `assessment/DECISIONS.md` 能够通过 `bsim check --gate assessment`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug543-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => spawnSync("node", [cli, ...args], { encoding: "utf8" });
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const w = path.join(root, "w"); fs.mkdirSync(w);
run(["init", "--workspace", w, "--slug", "c1", "--bp", bp, "--type", "decision_review", "--language", "en", "--question", "Q?"]);
const r = path.join(w, "runs/case-c1");
fs.writeFileSync(path.join(r, "assessment/ASSESSMENT.md"), "# Assessment\n\n## Core conclusion\n\nGo.\n\n## Key judgments\n\nD-001.\n\n## Risks\n\n- market\n\n## Human decisions needed\n\n- H1\n\n## Decision-brief boundary\n\n- pending\n");
fs.writeFileSync(path.join(r, "assessment/DECISIONS.md"), "# Decisions\n\n| id | claim | basis refs | evidence refs | confidence | impact | status | reviewer | plan effect |\n|---|---|---|---|---|---|---|---|---|\n| D-001 | Demand holds | B-001 | SRC-1 | high | high | accepted | human:a | go |\n");
console.log(run(["check", r, "--gate", "assessment"]).stdout.trim());
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`FAIL assessment`（报缺少 `d-id`、`basis_refs`、`evidence_refs`、`plan_effect` 列）。

## 本该红的检查

`tests/` 仅测试了手工编写的正确 `assessment/DECISIONS.md` 夹具，没有校验 `synthesize/SKILL.md` 文本中的表头列定义与 `checkAssessment` 契约的一致性。

## 修复编组

- 编组: cluster
- 共同契约: `openspec/specs/agent/orchestration/spec.md` — 随包交付的 `SKILL.md` 与 `scaffold/templates/` 中的文档表头/字段/引用路径契约必须与 `bsim check` 门禁严格对齐。
- 同组: BUG-543-synthesize-skill-wrong-assessment-decisions-columns, BUG-544-basis-skill-omits-required-frame-ref-and-source-id, BUG-545-pevc-validate-template-and-skill-omit-plan-md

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
