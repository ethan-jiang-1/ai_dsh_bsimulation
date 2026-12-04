---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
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

- 编组: cluster
- 共同契约: see BUG-543-synthesize-skill-wrong-assessment-decisions-columns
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
