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

# BUG-545: PEV-C/VALIDATE.template.md and pev-validate/SKILL.md omit PLAN.md reference required by checkPev

## 症状

`packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md` 与 `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`（及 `validator/preset.patch.yml`）均未提及需要在候选验证文件 `VALIDATE.md` 中包含 `PLAN.md` 引用。当 Validator 按自身技能与官方 `PEV-C/VALIDATE.template.md` 模板填写所有占位符后，`bsim check --gate pev` 直接失败并报错 `candidates/C1/pev/c/iter-1/VALIDATE.md source set does not name PLAN.md`。

## 根因

`checkPev`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）对 v7+ 候选通道强校验 `/PLAN\.md/.test(validateText)`，但 `PEV-C/VALIDATE.template.md`、`pev-validate/SKILL.md` 与 `validator/preset.patch.yml` 均未在模板或指令中提供 `PLAN.md` 行或引用规范（而 `BUG-512` 补修了 `comparison_round` 却遗漏了这一条）。

- Boundary：assessment 通道（`pev/a`）无需强制包含候选 `PLAN.md`；候选通道 `candidates/*/pev/c/iter-*/VALIDATE.md` 在按模板填写后必须一次性通过 `checkPev`。
- Falsification：若按 `PEV-C/VALIDATE.template.md` 填写所有字段后 `bsim check --gate pev` 不报 `source set does not name PLAN.md`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug545-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => spawnSync("node", [cli, ...args], { encoding: "utf8" });
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const w = path.join(root, "w"); fs.mkdirSync(w);
run(["init", "--workspace", w, "--slug", "c1", "--bp", bp, "--type", "decision_review", "--language", "en", "--question", "Q?"]);
const r = path.join(w, "runs/case-c1");
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.phase = "candidates"; st.active_candidate = "C1";
fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st, null, 2));
fs.mkdirSync(path.join(r, "candidates/C1/pev/c/iter-1"), { recursive: true });
fs.writeFileSync(path.join(r, "candidates/C1/PLAN.md"), "# Plan\n");
fs.writeFileSync(path.join(r, "candidates/C1/pev/c/iter-1/PLAN.md"), "# Plan\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-001 | c | e | p |\n");
fs.writeFileSync(path.join(r, "candidates/C1/pev/c/iter-1/EXECUTE.md"), "# Exec\n\n- ok\n");
const valTpl = fs.readFileSync("packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md", "utf8")
  .replace("<n>", "1").replace("<64-hex>", "a".repeat(64)).replace("pass | fail | human_review_required", "pass")
  .replace("<validator or validator subagent session id>", "validator")
  .replace("| H-001 | pass | fail |  |", "| H-001 | pass | ok |");
fs.writeFileSync(path.join(r, "candidates/C1/pev/c/iter-1/VALIDATE.md"), valTpl);
fs.writeFileSync(path.join(r, "candidates/C1/pev/c/iter-1/DISPOSITION.md"), "# Disp\n\n## Next\n\ndone\n");
console.log(run(["check", r, "--gate", "pev"]).stdout.trim());
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`FAIL pev`（含 `candidates/C1/pev/c/iter-1/VALIDATE.md source set does not name PLAN.md`）。

## 本该红的检查

`tests/` 中的 PEV-C 测试仅在测试内自构造含 `PLAN.md` 的 `VALIDATE.md` 字符串，未直接套用 `scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md` 跑 `checkPev`。

## 修复编组

- 编组: cluster (fix-skill-and-template-gate-schema)
- 共同契约: see BUG-543-synthesize-skill-wrong-assessment-decisions-columns
- 同组: BUG-543-synthesize-skill-wrong-assessment-decisions-columns, BUG-544-basis-skill-omits-required-frame-ref-and-source-id, BUG-545-pevc-validate-template-and-skill-omit-plan-md

## 修好判据

- 永久回归: tests/contracts/presets.spec.mjs :: PEV-C VALIDATE template pev-validate skill and validator preset include PLAN.md reference accepted by checkPev
- Boundary: PEV-A validation lane remains exempt from mandatory candidate PLAN.md source_set checks

## 红绿证据

- 先红: `node --test --test-name-pattern="PEV-C VALIDATE template pev-validate skill and validator preset include PLAN.md reference accepted by checkPev" tests/contracts/presets.spec.mjs` -> AssertionError (`R3=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-545`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/presets/validator/preset.patch.yml
+++ b/packages/bizsim-pack/presets/validator/preset.patch.yml
@@ -14,7 +14,7 @@
               prefix: |-
                 你是 BizSim 的独立验证者（Validator）。你只做一件事：按 pev/<lane>/iter-<n>/PLAN.md 的 hooks，验证被指定的 assessment 或 candidate，写 VALIDATE.md。
                 可读：PLAN.md、被验证产物、basis/、scenarios/、brief 点名的 sources。不可读：EXECUTE.md 的推理、其他评审的 verdict。你不改被验证的产物，不写 PLAN/EXECUTE，不问人，不 present，不委派。
-                输出：pev/<lane>/iter-<n>/VALIDATE.md。固定内容：validation_verdict（pass/fail/human_review_required）、逐 hook 的检查结果、finding（finding_id/severity/basis_refs/required_action）、未覆盖项；PEV-C 须含 source_set（含 PLAN.md）。
+                输出：pev/<lane>/iter-<n>/VALIDATE.md。固定内容：validation_verdict（pass/fail/human_review_required）、逐 hook 的检查结果、finding（finding_id/severity/basis_refs/required_action）、未覆盖项。
                 规则：PASS 只在零 CRITICAL 且 hooks 全过时给；不能降级判据凑 PASS；读不到输入就 fail 并写原因；发现需要人决定的，给 human_review_required 并说明。
                 语气：短、逐条、可核对。
                 面向用户的文字（含工具调用 description 与步骤间叙述）用案件的交付语言（优先读 CURRENT.md 的 language，或任务书/输入 brief 指定的语言；都没有时用简体中文）；标识符、枚举、文件名、代码保持英文。
--- a/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md
+++ b/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md
@@ -13,9 +13,9 @@ description: Use when the Lead assigns a PEV lane and the validator must check t
    the PLAN names. Do not read `EXECUTE.md`.
 3. For each hook, record pass/fail and the exact evidence.
 4. Write `pev/<lane>/iter-<n>/VALIDATE.md`:
-   - `source_iteration` and `source_basis_digest` (PEV-A) or `plan_digest`,
-     `comparison_round`, and `source_set` naming `PLAN.md` (PEV-C), copied from
-     PLAN without backticks;
+   - `source_iteration` and `source_basis_digest` (PEV-A) or `plan_digest` and
+     `comparison_round` when applicable (PEV-C), copied from PLAN without
+     backticks;
    - `validation_verdict: pass | fail | human_review_required`;
    - `## Hook results` table (`result` is strictly `pass` or `fail`, never notes);
    - exact `## Findings` table (one table per section, matching column count):
--- a/packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md
+++ b/packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md
@@ -4,6 +4,5 @@
 - plan_digest: <64-hex>
 - comparison_round: <n>
 - validated_by: validator
-- source_set: candidates/<candidate-id>/PLAN.md, pev/c/iter-<n>/PLAN.md
 
 validation_verdict: pass | fail
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-skill-and-template-gate-schema`
- Implementation: `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`
- Regression: `tests/contracts/presets.spec.mjs`
