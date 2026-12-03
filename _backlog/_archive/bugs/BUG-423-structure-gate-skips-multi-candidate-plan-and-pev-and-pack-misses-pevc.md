---
status: 已修
opened: 2026-12-03
severity: P2
fix: brief-pack-and-structure-gate-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:cd7fc9dd-b65c-45e4-ab3d-5b7a22f9c9da
review_note: PASS by subagent:cd7fc9dd-b65c-45e4-ab3d-5b7a22f9c9da on 1e2c2b15; backlog:prove-red RED->GREEN PASS
---

# BUG-423: structure gate skips PLAN.md and pev/c checks on 2-3 candidate comparison sets (active_candidate=null) and bsim pack looks for PEV-C at nonexistent pev/c

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 症状

1. **多候选比较集（2–3 候选）基数蜕变翻转（红转绿）**：
   - 1 候选（`--candidates C1`）：`state.active_candidate = "C1"`，推进到 `validated` 后删除 `candidates/C1/PLAN.md` 与 `candidates/C1/pev/c` → `bsim check --gate structure` **FAIL (1)**。
   - 2 候选（`C1,C2`）或 3 候选（`C1,C2,C3`）：按设计 `state.active_candidate = null`，推进到 `validated` 后删除全部 `candidates/C*/PLAN.md` 与 `candidates/C*/pev/c` → `bsim check --gate structure` **PASS (0)**（`structure.mjs:169-174` 只看 `state.active_candidate`，从未读 `comparisonSet(runDir)`）。
2. **`bsim pack` 永远读不到任何候选的 PEV-C**：
   - `pack.mjs:218-219`（`validationAppendix`）查找 `pev/a` 与 `pev/c`，但真实 PEV-C 路径为 `candidates/<id>/pev/c`。无论 1/2/3 候选，`### Validation` 永远只输出 `pev/a`，丢弃全部 PEV-C 验证结果。

预期行为出处：`openspec/specs/run/evidence/spec.md`（PEV follows the active confirmed candidate set）；`openspec/specs/artifacts/decision-brief/spec.md`。

## 根因

- **trigger**：在 2–3 候选比较集（按设计 `state.active_candidate = null`、`comparison_round >= 1`）上运行 `bsim check --gate structure`，或在含 `candidates/<id>/pev/c` 的任意候选案件上运行 `bsim pack` / `renderDecisionPack`。
- **mechanism**：(1) `packages/bizsim-pack/src/lib/gates/structure.mjs::v8Required` 只检查 `state.active_candidate`，未读取 `comparisonSet(runDir)`（对比同契约的 `gates/plan.mjs` 与 `gates/pev.mjs`）；(2) `packages/bizsim-pack/src/lib/pack.mjs::validationAppendix` 仅扫描 `pev/a` 与旧路径 `pev/c`，未扫描真实候选路径 `candidates/<id>/pev/c`。
- **symptom**：2–3 候选比较集删除全部 `candidates/C*/PLAN.md` 与 `candidates/C*/pev/c` 仍 PASS `structure` 门禁；`bsim pack` 永远丢弃所有候选的 PEV-C 验证结果。
- **boundary**：单候选（`active_candidate` 非空）与旧路径 `pev/c` 案件必须继续兼容通过。

## 复现

```sh
node --test --test-name-pattern="structure gate requires PLAN\.md and pev/c for multi-candidate comparison sets and renderDecisionPack includes candidate pev/c verdicts" tests/lib/gates/artifact-gates.spec.mjs
```

## 本该红的检查

- `structure` 门禁与 `pack` 渲染缺少 2/3 候选比较集（`active_candidate = null`）的负向与附录断言。

## 修复编组

- 编组: cluster
- 共同契约: decision-brief 校验/渲染、一页纸决策包与多候选 structure 门禁必须保真读取并校验所有合法字段与候选路径（Family F4）
- 同组: BUG-415, BUG-416, BUG-423
- 不并组: BUG-341/342/417/418/419/420/424（双语与占位符门禁契约）；BUG-343/421/422（数值计算与 scenario 门禁契约）

## 修好判据

- 永久回归: tests/lib/gates/artifact-gates.spec.mjs :: structure gate requires PLAN.md and pev/c for multi-candidate comparison sets and renderDecisionPack includes candidate pev/c verdicts

## 红绿证据

- 先红: `node --test --test-name-pattern="structure gate requires PLAN\.md and pev/c for multi-candidate comparison sets and renderDecisionPack includes candidate pev/c verdicts" tests/lib/gates/artifact-gates.spec.mjs` -> FAIL (`pack Validation appendix must include C1 PEV-C`)
- 后绿: 同一命令 -> pass (1/1); 5 套 pack/brief/artifact/comparison 套件 121/121 pass
- 变异: `pnpm backlog:prove-red BUG-423-structure-gate-skips-multi-candidate-plan-and-pev-and-pack-misses-pevc`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ b/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -2,7 +2,6 @@ import path from 'node:path';
 import { caseFiles, finalFile, readJsonObject } from '../read.mjs';
 import { basisDigest } from '../digest.mjs';
 import { keyLines, parseDocument } from '../document.mjs';
-import { comparisonSet } from '../decisions.mjs';
 import { hasDecisionTypeAt } from '../ledger.mjs';
 import { readState, sha256 } from '../state.mjs';
 import { postureSummary } from '../posture.mjs';
@@ -145,25 +144,7 @@ function hasIteration(files, dir) {
   return files.list(dir).some((name) => /^iter-\d+$/.test(name));
 }
 
-function structureCandidates(runDir, state, errors, index) {
-  const isComparison = Number.isInteger(state.comparison_round) && state.comparison_round >= 1;
-  const needsCandidates = index >= PHASE_ORDER.indexOf('candidates');
-  if (isComparison && runDir) {
-    try {
-      const set = comparisonSet(runDir);
-      if (set && set.length > 0) return set;
-    } catch (error) {
-      if (needsCandidates) errors.push(`decisions/DECISIONS.md: ${error.message}`);
-      return state.active_candidate ? [state.active_candidate] : [];
-    }
-    if (needsCandidates && !state.active_candidate) {
-      errors.push('comparison_round >= 1 requires a non-empty candidate_selection comparison set in decisions/DECISIONS.md');
-    }
-  }
-  return state.active_candidate ? [state.active_candidate] : [];
-}
-
-function v8Required(state, runDir, errors) {
+function v8Required(state) {
   const required = [...V8_BASE];
   const index = PHASE_ORDER.indexOf(state.phase);
   if (index >= PHASE_ORDER.indexOf('basis')) {
@@ -185,12 +166,11 @@ function v8Required(state, runDir, errors) {
       required.push('panel/RUBRIC.md', 'panel/brief.md', 'panel/verdicts');
     }
   }
-  const candidates = structureCandidates(runDir, state, errors, index);
-  if (index >= PHASE_ORDER.indexOf('candidates')) {
-    for (const candidate of candidates) required.push(`candidates/${candidate}/PLAN.md`);
+  if (index >= PHASE_ORDER.indexOf('candidates') && state.active_candidate) {
+    required.push(`candidates/${state.active_candidate}/PLAN.md`);
   }
-  if (index >= PHASE_ORDER.indexOf('validated')) {
-    for (const candidate of candidates) required.push(`candidates/${candidate}/pev/c`);
+  if (index >= PHASE_ORDER.indexOf('validated') && state.active_candidate) {
+    required.push(`candidates/${state.active_candidate}/pev/c`);
   }
   if (state.phase === 'closed') required.push('deliverables/FINAL.md');
   return required;
@@ -206,7 +186,7 @@ export function checkStructure(runDir) {
     errors.push(`state: ${error.message}`);
   }
   const v8 = Boolean(state && Number.isInteger(state.run_schema_version) && state.run_schema_version >= 8);
-  const required = v8 ? v8Required(state, runDir, errors) : LEGACY_REQUIRED;
+  const required = v8 ? v8Required(state) : LEGACY_REQUIRED;
   // "Exists" must mean "is a regular file": a directory (or another entry type)
   // at a required path would either crash the next read or silently pass.
   const wrongType = [];
```

## 修复关联

- 修复 change：`brief-pack-and-structure-gate-integrity`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/structure.mjs`、`packages/bizsim-pack/src/lib/pack.mjs`
- 回归测试：`tests/lib/gates/artifact-gates.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`structure.mjs` 复用 `decisions.mjs::comparisonSet` 校验多候选 `PLAN.md`/`pev/c`，`pack.mjs::validationAppendix` 扫描真实 `candidates/<id>/pev/c` 路径。
