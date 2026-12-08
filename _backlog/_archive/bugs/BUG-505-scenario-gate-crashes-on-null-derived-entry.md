---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-artifact-grammar-and-gate-fail-closed
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-505 RED then GREEN
---

# BUG-505: gates/scenario checkScenario throws uncaught TypeError on null or primitive entries in model.derived

## 症状

当 `scenarios/model.json` 的 `derived` 数组中混入 `null` 或非对象元素（例如 `{ "derived": [null] }`）且 `SCENARIOS.md` 具有正常表格头与指标行时，调用 `checkScenario(runDir)` 不返回 `{ ok: false, errors: [...] }`，而是直接抛出未捕获的 `TypeError: Cannot read properties of null (reading 'metric_id')`。

## 根因

`checkScenario`（`packages/bizsim-pack/src/lib/gates/scenario.mjs`）直接迭代 `model.derived` 读取 `entry.metric_id`，未先判断 `isRecord(entry)`（对比有效行检验前的守卫缺失）。

- Boundary：合法的 `model.derived` 对象数组继续按原门禁校验；非法元素应在 `errors` 中结构化报错而不是崩溃抛出未处理异常。
- Falsification：若 `model.derived = [null]` 时 `checkScenario(runDir)` 返回 `{ ok: false, errors: [...] }` 而不抛 `TypeError`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkScenario } from "./packages/bizsim-pack/src/lib/gates/scenario.mjs";
const tmp = fs.mkdtempSync("/tmp/scen-null-");
const r = path.join(tmp, "ws/runs/case-s");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "scenarios"), { recursive: true });
fs.writeFileSync(path.join(r, "scenarios/model.json"), JSON.stringify({ derived: [null] }));
fs.writeFileSync(path.join(r, "scenarios/SCENARIOS.md"), "# Scenarios\n\n## Driver Tree\n\n| driver_id | formula | input_basis_refs |\n|---|---|---|\n| d1 | x | B-1 |\n\n## Derived Metrics\n\n| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |\n|---|---|---|---|---|---|---|\n| M-1 | a+b | calc.revenue.v1 | B-1 | 10 | EUR | 12m |\n\n## Scenario Matrix\n\n| scenario | outputs | delta | trigger | human_owner |\n|---|---|---|---|---|\n| base | 100 | 0 | x | founder |\n| upside | 200 | +100 | y | founder |\n| downside | 50 | -50 | z | founder |\n");
console.log(checkScenario(r));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测直接抛出未捕获 `TypeError: Cannot read properties of null (reading 'metric_id')`。

## 本该红的检查

`tests/` 仅测试了缺失 `model.json` 或对象项缺字段，未对 `derived` 数组元素类型做 fuzz 检查。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence
- 同组: BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence, BUG-495-structure-gate-crlf-current-md-skips-question-mismatch, BUG-500-plan-gate-swallows-decisions-md-grammar-error, BUG-505-scenario-gate-crashes-on-null-derived-entry

## 修好判据

- 永久回归: tests/lib/gates/scenario.spec.mjs :: checkScenario returns structured error on null or primitive model.derived entries
- 边界保持绿色: 合法对象 `model.derived` 数组通过门禁，不触发类型错误。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="returns structured error on null or primitive" tests/lib/gates/scenario.spec.mjs` -> `"gate crashed: Cannot read properties of null (reading 'metric_id')"`
- 后绿: 同一命令 -> pass (`tests/lib/gates/scenario.spec.mjs`, 18/18 pass)
- 变异: `pnpm backlog:prove-red BUG-505-scenario-gate-crashes-on-null-derived-entry`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/scenario.mjs
+++ b/packages/bizsim-pack/src/lib/gates/scenario.mjs
@@ -4,7 +4,6 @@ import { isPlaceholderText } from '../document.mjs';
 import { caseFiles, readJsonObject } from '../read.mjs';
 import { sectionContentLines, sectionTable } from '../md.mjs';
 import { readState } from '../state.mjs';
-import { isRecord } from '../value.mjs';
 
 const DERIVED_COLUMNS = ['metric_id', 'formula', 'input_basis_refs', 'output'];
 const V6_DERIVED_COLUMNS = ['metric_id', 'formula', 'formula_ref', 'input_basis_refs', 'output', 'unit', 'time_scope'];
@@ -170,13 +169,6 @@ function checkDerivedV6(runDir, text, errors) {
     allowNotApplicableDerived(model, text, errors);
     return;
   }
-  const entries = new Map();
-  for (const [index, entry] of (model?.derived ?? []).entries()) {
-    if (!isRecord(entry)) {
-      errors.push(`scenarios/model.json derived[${index}] must be an object`);
-      continue;
-    }
-    entries.set(entry.metric_id, entry);
-  }
+  const entries = new Map((model?.derived ?? []).map((entry) => [entry.metric_id, entry]));
   const basisData = basisInputs(runDir, errors);
   const seen = new Set();
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-artifact-grammar-and-gate-fail-closed/`
- `packages/bizsim-pack/src/lib/gates/scenario.mjs` (`checkDerivedV6`)
- `packages/bizsim-pack/src/lib/value.mjs` (`isRecord`)
- `tests/lib/gates/scenario.spec.mjs`
