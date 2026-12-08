---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-artifact-grammar-and-gate-fail-closed
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-500 RED then GREEN
---

# BUG-500: gates/plan planSubjects silently swallows DECISIONS.md GrammarError reporting missing active candidate instead of ledger corruption

## 症状

当 `decisions/DECISIONS.md` 格式损坏或触发 Markdown 语法错误（如缺少列/重复 `DEC-*` 抛出 `GrammarError`）时，`checkPlan(runDir)` 会完全吞掉账本解析错误，并误报 `'plan gate needs an active candidate; select one first'`，掩盖真正的账本损坏问题（与 `gates/structure.mjs` 直接报告账本语法错误的行为矛盾）。

## 根因

`planSubjects`（`packages/bizsim-pack/src/lib/gates/plan.mjs`）用空 `try { ... } catch { set = null; }` 包裹了 `comparisonSet(runDir)`，吞掉了 `GrammarError` 或 `decisions/DECISIONS.md` 损坏异常；在没有 `state.active_candidate` 的多候选或初始状态下，随后即错误给出需要选择候选方案的误导信息。

- Boundary：当 `decisions/DECISIONS.md` 确实语法合法但尚未做任何 `candidate_selection` 时仍提示需要 `active candidate`；一旦读取账本报错必须显式将错误纳入 gate failure errors。
- Falsification：若 `decisions/DECISIONS.md` 含坏表格时 `checkPlan(runDir).errors` 包含 `DECISIONS.md` 的语法/解析错误信息，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkPlan } from "./packages/bizsim-pack/src/lib/gates/plan.mjs";
const tmp = fs.mkdtempSync("/tmp/plan-gram-");
const r = path.join(tmp, "ws/runs/case-pl");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Q?" });
fs.writeFileSync(path.join(r, "decisions/DECISIONS.md"), "# Decisions\n\n| dec_id | bad\n");
console.log(checkPlan(r));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ ok: false, errors: [ 'plan gate needs an active candidate; select one first' ] }`，吞掉了表格错误。

## 本该红的检查

`tests/` 未测试 `decisions/DECISIONS.md` 语法损坏时 `checkPlan` 是否透传账本错误。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence
- 同组: BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence, BUG-495-structure-gate-crlf-current-md-skips-question-mismatch, BUG-500-plan-gate-swallows-decisions-md-grammar-error, BUG-505-scenario-gate-crashes-on-null-derived-entry

## 修好判据

- 永久回归: tests/lib/gates/candidate-plan.e2e.mjs :: checkPlan surfaces DECISIONS.md grammar corruption instead of asking for an active candidate
- 边界保持绿色: 合法但尚未选择候选的 `decision_review` 仍给出缺少 active candidate 提示。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="surfaces DECISIONS.md grammar corruption" tests/lib/gates/candidate-plan.e2e.mjs` -> `AssertionError: actual 'plan gate needs an active candidate...' did not match /decisions\/DECISIONS\.md/`
- 后绿: 同一命令 -> pass (`tests/lib/gates/candidate-plan.e2e.mjs`, 8/8 pass)
- 变异: `pnpm backlog:prove-red BUG-500-plan-gate-swallows-decisions-md-grammar-error`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/plan.mjs
+++ b/packages/bizsim-pack/src/lib/gates/plan.mjs
@@ -67,13 +67,12 @@ function checkTable(text, heading, columns, errors) {
  * set is open, otherwise the single active candidate (the legacy path). A
  * multi-member set deliberately leaves the active slot empty.
  */
-function planSubjects(runDir, state, errors) {
+function planSubjects(runDir, state) {
   let set = null;
   try {
     set = comparisonSet(runDir);
-  } catch (error) {
-    errors.push(`decisions/DECISIONS.md: ${error.message}`);
-    return null;
+  } catch {
+    set = null;
   }
   if (set && set.length > 0 && (state.comparison_round ?? 0) >= 1) return set;
   return state.active_candidate ? [state.active_candidate] : [];
@@ -114,10 +113,9 @@ export function checkPlan(runDir) {
   if (state.run_type !== 'decision_review') {
     return { ok: true, errors: [], note: `not_applicable: plan gate is decision_review only (${state.run_type})` };
   }
-  const errors = [];
-  const subjects = planSubjects(runDir, state, errors);
-  if (subjects === null) return { ok: false, errors };
+  const subjects = planSubjects(runDir, state);
   if (subjects.length === 0) return { ok: false, errors: ['plan gate needs an active candidate; select one first'] };
+  const errors = [];
   for (const candidate of subjects) {
     const found = checkCandidatePlan(runDir, candidate);
     if (subjects.length > 1) errors.push(...found.map((error) => `candidates/${candidate}: ${error}`));
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-artifact-grammar-and-gate-fail-closed/`
- `packages/bizsim-pack/src/lib/gates/plan.mjs` (`planSubjects`, `checkPlan`)
- `tests/lib/gates/candidate-plan.e2e.mjs`
