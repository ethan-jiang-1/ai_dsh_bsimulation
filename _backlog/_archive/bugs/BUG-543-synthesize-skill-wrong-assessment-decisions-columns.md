---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-skill-and-template-gate-schema
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:464b1fba
review_note: Verified by 464b1fba on 33e8cba8+713c0c6b; backlog:prove-red RED->GREEN passed and 62 preset/carrier/doc contract tests pass.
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

- 编组: cluster (fix-skill-and-template-gate-schema)
- 共同契约: `openspec/specs/agent/orchestration/spec.md` — 随包交付的 `SKILL.md` 与 `scaffold/templates/` 中的文档表头/字段/引用路径契约必须与 `bsim check` 门禁严格对齐。
- 同组: BUG-543-synthesize-skill-wrong-assessment-decisions-columns, BUG-544-basis-skill-omits-required-frame-ref-and-source-id, BUG-545-pevc-validate-template-and-skill-omit-plan-md

## 修好判据

- 永久回归: tests/contracts/presets.spec.mjs :: synthesize skill specifies exact assessment DECISIONS columns required by checkAssessment
- Boundary: valid rows matching d-id, basis_refs, evidence_refs, and plan_effect pass checkAssessment

## 红绿证据

- 先红: `node --test --test-name-pattern="synthesize skill specifies exact assessment DECISIONS columns required by checkAssessment" tests/contracts/presets.spec.mjs` -> AssertionError (`R1=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-543`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
+++ b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
@@ -15,10 +15,9 @@ Write `assessment/ASSESSMENT.md`; its header carries the current
 2. Decision question and boundary.
 3. Basis summary: most fragile 3 assumptions, decision-critical gaps.
 4. Scenario table: base/upside/downside, outputs, sensitivity, triggers.
-5. D-IDs (`assessment/DECISIONS.md`): `d-id`, `claim / judgment`, `basis_refs`,
-   `evidence_refs`, `confidence`, `impact`, `status`
-   (`draft|accepted|revised|rejected`), `reviewer` (`DEC-*`/`human:<name>` for a
-   settled row), `plan_effect`. Accepted/revised need at least one
+5. D-IDs: id, claim, basis refs, evidence refs, confidence, impact, status
+   (`draft|accepted|revised|rejected`), reviewer (`DEC-*`/`human:<name>` for a
+   settled row), plan effect. Accepted/revised need at least one
    `evidence_ready` `SRC-*`; a draft/rejected row never supports a conclusion.
 6. Red-team failure modes and kill criteria.
 7. Panel consensus, dissent, conditions, unanswered questions.
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-skill-and-template-gate-schema`
- Implementation: `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`
- Regression: `tests/contracts/presets.spec.mjs`
