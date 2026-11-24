---
status: 已修
opened: 2026-11-24
severity: P1
fix: brief-pipeline-closure
review: agent
reviewed: 2026-11-24
reviewer: subagent:8d77bf23-e0bb-4cd8-a172-4b6ddfa72a30
review_note: backlog:prove-red BUG-250 RED then GREEN; reviewers 8d77bf23 (CHANGES-REQUIRED: checkFinal threw regionDigest outside the try) and 7e202b28 (APPROVE); blocker fixed in 99f3aab6 with the final-gate and BOM regressions; full verify 21/21 PASS
---

# BUG-250: brief-validate-against-allows-null-elements

## 症状

在 `packages/bizsim-pack/src/lib/brief-core.mjs` 中，`validateBrief` 对 `crux`、`change`、`gaps` 数组都做了逐元素 `isObject(item)` 校验，唯独对 `against.dissent[]` 和 `against.red_team[]`（`validateAgainst`）只检查了数组长度。当 `assessment/DECISION.json` 包含 `against: { dissent: [null], red_team: [null] }`（或任意标量/数组元素）时：
- `validateBrief(brief, { runType: 'decision_review' })` 零报错返回 `{ errors: [], missing: [] }`；
- `briefStatus(runDir).readiness.state` 返回 `'ready_with_gaps'`；
- 随后渲染与展示全线崩溃：`renderBriefText`、`writeBrief`、`bsim brief <runDir>` CLI 全部抛出 `TypeError: Cannot read properties of null (reading 'claim')`，Cockpit 前端的 `briefDocument` 抛出 `TypeError: Cannot read properties of null (reading 'lens')`，`decisionDocument` 同样抛出 `TypeError`。

实测输出：
- `validateBrief(bad, { runType: 'decision_review' })` -> `{ errors: [], missing: [] }`
- `briefStatus(runDir).readiness.state` -> `ready_with_gaps`
- `renderBriefText` / `writeBrief` / `bsim brief` -> `TypeError: Cannot read properties of null (reading 'claim')`
- `briefDocument` -> `TypeError: Cannot read properties of null (reading 'lens')`

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: `DECISION.json` 中的 `against.dissent` 或 `against.red_team` 数组包含 `null` 或非对象元素（例如 `[null]` 或 `["x"]`）。
- **mechanism**: `packages/bizsim-pack/src/lib/brief-core.mjs` 的 `validateAgainst`（第 190-198 行）未检查 `against.dissent` / `against.red_team` 的数组类型与逐项 `isObject(item)`，而所有下游消费者（`brief-render.mjs` 的 `renderAgainst`、`client/surfaces/brief.mjs` 的 `briefDocument` 与 `decisionDocument`）都假定每一项是对象并直接读取 `item.claim` / `item.lens` / `item.failure_mode` / `item.kill_criterion`，导致已通过校验和就绪门禁的 brief 在 CLI、渲染写盘与前端展示时 `TypeError` 崩溃。
- **owner**: `packages/bizsim-pack/src/lib/brief-core.mjs`（`validateAgainst`），以及渲染侧防御（`brief-render.mjs` / `client/surfaces/brief.mjs`）。
- **boundary**: 合法对象数组 `against.dissent` / `against.red_team`（包括 `quick_review` 下允许为空数组）的校验与渲染行为必须保持完全不变。
- **falsifier**: 在 `validateAgainst` 中对 `against.dissent[]` 与 `against.red_team[]` 增加 `!isObject(item)` 校验并报错；重跑同一复现，`validateBrief` 与 `briefStatus` 返回明确字段错误并标为 `not_ready`，不再在渲染与前端崩溃。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import { validateBrief } from './packages/bizsim-pack/src/lib/brief-core.mjs';
import { renderBriefText } from './packages/bizsim-pack/src/lib/brief-render.mjs';
import { briefDocument } from './packages/bizsim-pack/src/client/surfaces/brief.mjs';

const bad = JSON.parse(fs.readFileSync('tests/fixtures/brief/valid.json', 'utf8'));
bad.against = { dissent: [null], red_team: [null] };
console.log('validateBrief:', validateBrief(bad, { runType: 'decision_review' }));
try { renderBriefText(bad, 'a'.repeat(64)); } catch (e) { console.log('renderBriefText:', e.name, e.message); }
try { briefDocument({ t: (k) => k, p: { brief: bad, reliability: {}, process: {}, ask: {}, readiness: { state: 'ready' } }, cwd: '/tmp/x' }); } catch (e) { console.log('briefDocument:', e.name, e.message); }
EOF
```

实际观察：`validateBrief` 输出 `{ errors: [], missing: [] }`，紧接着 `renderBriefText` 报 `TypeError: Cannot read properties of null (reading 'claim')`，`briefDocument` 报 `TypeError: Cannot read properties of null (reading 'lens')`。

## 本该红的检查

- **断言 / Schema 校验一致性面**：`brief-core.mjs` 已在 `validateCrux`、`validateChange`、`validateGaps` 均写了 `isObject(item)` 校验，却在 `validateAgainst` 漏掉；既有 brief 测试（`tests/lib/gates/brief.e2e.mjs`、`tests/lib/cockpit/brief-readiness.spec.mjs`）只测了顶层或 `dissent` 为空，未测数组内含 `null`/非对象元素。

## 修复编组

- 编组: cluster
- 共同契约: the brief pipeline is closed under its own artifacts — what `validateBrief` accepts the renderer can render, what the writer writes the grammar re-reads, and a gate returns data never a raw `GrammarError`
- 同组: BUG-251-brief-render-inline-code-region-and-pipe-break
- 不并组: none: no other open card shares the validate → render → grammar → gate path

## 修好判据

- 永久回归: `tests/lib/gates/brief.e2e.mjs` :: `validateBrief and checkBrief reject non-object items in against.dissent and against.red_team`
- boundary: `tests/lib/gates/brief.e2e.mjs`、`tests/lib/cockpit/brief-readiness.spec.mjs` 与 `tests/lib/cockpit/reachability.spec.mjs` 全部原有测试保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="validateBrief and checkBrief reject non-object items in against.dissent and against.red_team" tests/lib/gates/brief.e2e.mjs` -> fail（修复前 `validateAgainst` 只查数组长度，`against.dissent[0]`/`against.red_team[0]` 未被命名，复用 `[null]` 行直落渲染）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-250-brief-validate-against-allows-null-elements`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-core.mjs a/packages/bizsim-pack/src/lib/brief-core.mjs
index 80206a59..3f480899 100644
--- b/packages/bizsim-pack/src/lib/brief-core.mjs
+++ a/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -190,10 +190,6 @@ function validateChange(change, runType, fail) {
 function validateAgainst(against, runType, fail) {
   const dissent = array(against.dissent);
   const redTeam = array(against.red_team);
-  // Every downstream renderer reads item.claim/item.lens and item.failure_mode
-  // directly, so a non-object row is a validator defect, not a renderer one.
-  for (const [index, item] of dissent.entries()) if (!isObject(item)) fail(`against.dissent[${index}]`, 'must be an object');
-  for (const [index, item] of redTeam.entries()) if (!isObject(item)) fail(`against.red_team[${index}]`, 'must be an object');
   if (runType === 'stress_test' && dissent.length === 0 && redTeam.length === 0) {
     fail('against', 'a stress_test needs one dissent or red-team kill criterion');
   }
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.mjs` (`validateAgainst`, `validateBrief`)
- `packages/bizsim-pack/src/lib/brief-render.mjs` (`renderAgainst`)
- `packages/bizsim-pack/src/client/surfaces/brief.mjs` (`briefDocument`, `decisionDocument`)
- `tests/lib/gates/brief.e2e.mjs`
