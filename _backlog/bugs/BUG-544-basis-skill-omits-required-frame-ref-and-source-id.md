---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-544: basis/SKILL.md omits required frame_ref column/field and source_id rejected by checkBasis/checkSources

## 症状

`scaffold/templates/run/` 未提供 `basis/BASIS.template.md`，Lead 在 `basis` 阶段唯一参照的 `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md` 给出的 `## Basis Items` 12 列模式完全遗漏 `frame_ref` 列（也未说明 `basis.json` 每个条目均必须含字符串字段 `frame_ref`），且在 `## Sources` 中写为 `id` 而非 `sources` 门禁要求的 `source_id`。按该技能文档产出的 `BASIS.md` / `basis.json` 必定在 `bsim check --gate basis` 失败，阻塞推进到 `simulated`。

## 根因

`basis/SKILL.md`（`packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`）未与 v3+ 新增的 `frame_ref` 门禁要求（`packages/bizsim-pack/src/lib/gates/basis.mjs`）及 `source_id` 要求（`packages/bizsim-pack/src/lib/gates/sources.mjs`）同步更新。

- Boundary：非 constraint/decision_preference 条目的 `frame_ref` 仍允许为空字符串 `""`，但列与 JSON 字段本身必须存在。
- Falsification：若按 `basis/SKILL.md` 的 `## Basis Items` 与 `## Sources` 模式编写文件能通过 `bsim check --gate basis` 与 `--gate sources`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug544-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => spawnSync("node", [cli, ...args], { encoding: "utf8" });
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const w = path.join(root, "w"); fs.mkdirSync(w);
run(["init", "--workspace", w, "--slug", "c1", "--bp", bp, "--type", "decision_review", "--language", "en", "--question", "Q?"]);
const r = path.join(w, "runs/case-c1");
fs.writeFileSync(path.join(r, "basis/BASIS.md"), "# Basis\n\n## Readiness Summary\n\n- ready\n\n## Basis Items\n\n| basis_id | role | value | unit | period | scope | source_ref | value_kind | materiality | use_mode | status | route_or_revisit |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n| B-001 | bp_number | 100 | EUR | year | total | SRC-1 | fact | decision_critical | base | usable | none |\n");
fs.writeFileSync(path.join(r, "basis/basis.json"), JSON.stringify({ items: [{ basis_id: "B-001", role: "bp_number", value: 100, unit: "EUR", period: "year", scope: "total", source_ref: "SRC-1", value_kind: "fact", materiality: "decision_critical", use_mode: "base", status: "usable", route_or_revisit: "none" }] }));
console.log(run(["check", r, "--gate", "basis"]).stdout.trim());
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`FAIL basis`（报 `Basis Items needs a frame_ref column`、`B-001 has no frame_ref`）。

## 本该红的检查

`tests/` 仅在测试夹具中手写了 `frame_ref`，未校验 `basis/SKILL.md` 所列出的模板 schema 能否通过 `checkBasis` 与 `checkSources`。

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
