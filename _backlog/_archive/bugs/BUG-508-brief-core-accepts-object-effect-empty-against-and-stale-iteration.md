---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-brief-validation-and-render-safety
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on cfc6097f: condition status enum, HTML comment rejection, struct/provenance guards; 143+18 PASS + verify:fast + backlog:prove-red RED->GREEN x3
---

# BUG-508: brief-core validateBrief accepts object values in change.effect, empty {} in against.dissent/red_team, and stale source_iteration

## 症状

`validateBrief(briefObj, { runType: 'decision_review' })` 面对三类明显的 `DECISION.json` 结构/时效缺陷直接返回 `{ errors: [], missing: [] }`：

1. `change[].effect` 传入 `{}` 对象（`String({}) === "[object Object]"`）；
2. `against.dissent` / `against.red_team` 传入空对象 `[{}]`（缺失 `lens`/`claim` 与 `failure_mode`/`kill_criterion`）；
3. `provenance.source_iteration` 为旧迭代 `0`（而 `state.iteration === 3`）。

## 根因

`validateChange`、`validateAgainst` 与 `validateProvenance`（`packages/bizsim-pack/src/lib/brief-core.mjs`）：

- `validateChange` 使用 `!text(String(item[key] ?? ''))` 未校验类型是否为字符串，放过了 `{}`；
- `validateAgainst` 只检查 `isObject(item)`，完全未检必须子字段；
- `validateProvenance` 未比对 `state.iteration` 与 `state.basis_digest`（不像 `gates/assessment.mjs` 会拒绝过期简报来源）。

- Boundary：所有必填键类型合法、非空且 `source_iteration` 匹配的正常简报继续零错误通过。
- Falsification：若上述 `{}` 效应、空 `{}` 异议/红队与过期 `source_iteration` 分别被 `validateBrief` 报告明确错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { validateBrief } from "./packages/bizsim-pack/src/lib/brief-core.mjs";
const res = validateBrief({
  schema: "decision-brief/1",
  call: { recommendation: "conditional_go", confidence: "medium", confidence_reason: "ok", owner: "Founder", clock: "before Q4", reversibility: "two_way", review_date: "2026-12-31" },
  criteria: { opposite_branch: "Reject", used: ["Runway >= 12m"] },
  crux: [{ id: "C1", claim: "Churn < 3%", why: "CAC", refs: ["B-1"], owner: "Founder", resolve_by: "2026-12-15", status: "verified" }],
  change: [{ variable: "churn", current: "3%", threshold: "< 5%", effect: {}, effect_kind: "delta", unit: "EUR", period: "12m", source: "B-1" }],
  against: { dissent: [{}], red_team: [{}] },
  gaps: [{ basis_id: "B-2", gap: "Survey", critical: true, impact: "high", owner: "GTM", route: "interviews", route_kind: "evidence", due: "2026-12-15" }],
  instrument: { inputs: "1 BP", analysis: "3 scenarios", panel: { nature: "split", confidence: 0.7, scale: "1..5" }, validation: { assessment: "pass", candidate: "A1", conditions: [{ id: "C1", severity: "minor", text: "LOI", status: "satisfied", owner: "Founder", due: "2026-12-20" }] }, not_done: "Field survey" },
  ask: { question: "Approve pilot?", recommended: "Conditional go", options: [{ label: "Conditional go", protocol_option: "conditional_go", consequence: "Cap" }, { label: "Hold", protocol_option: "hold", consequence: "Defer" }] },
  provenance: { as_of: "2026-12-04T00:00:00Z", decisions_recorded: [], source_iteration: 0, source_basis_digest: "0".repeat(64) },
}, { runType: "decision_review" });
console.log(res);
'
```

实测输出：`{ errors: [], missing: [] }`。

## 本该红的检查

`tests/` 依赖 `writeBrief` 事后字符串扫 `[object Object]` 兜底，未测 `validateBrief` 单体对非字符串 `{}`、空 `{}` 数组项与过期 `source_iteration` 的拦截。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-498-brief-core-rejects-condition-status-pending-as-placeholder
- 同组: BUG-498-brief-core-rejects-condition-status-pending-as-placeholder, BUG-507-brief-render-html-comment-in-decision-json-bricks-final-and-assessment, BUG-508-brief-core-accepts-object-effect-empty-against-and-stale-iteration

## 修好判据

- 永久回归: tests/lib/gates/brief.e2e.mjs :: validateBrief rejects object change effect, empty against rows, and stale source_iteration against state
- 边界保持绿色: valid string/finite-numeric `effect`, populated `against` rows (including legacy `dissent`/`criterion`), and matching `source_iteration` pass cleanly.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="object change effect" tests/lib/gates/brief.e2e.mjs` -> failed (`change[0].effect` accepted `{}`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-508-brief-core-accepts-object-effect-empty-against-and-stale-iteration`

```diff
--- a/packages/bizsim-pack/src/lib/brief-core.mjs
+++ b/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -179,4 +179,3 @@ function validateChange(change, runType, fail) {
     if (!isObject(item)) { fail(where, 'must be an object'); continue; }
-    for (const key of ['variable', 'unit', 'period']) if (!text(item[key])) fail(`${where}.${key}`, 'is required');
-    if (!hasFiniteOrText(item.effect)) fail(`${where}.effect`, 'is required');
+    for (const key of ['variable', 'unit', 'period', 'effect']) if (!text(String(item[key] ?? ''))) fail(`${where}.${key}`, 'is required');
     if (!EFFECT_KINDS.includes(item.effect_kind)) fail(`${where}.effect_kind`, `must be ${EFFECT_KINDS.join('|')}`);
@@ -196,14 +195,4 @@ function validateAgainst(against, runType, fail) {
   // directly, so a non-object row is a validator defect, not a renderer one.
-  for (const [index, item] of dissent.entries()) {
-    const where = `against.dissent[${index}]`;
-    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
-    if (!text(item.lens)) fail(`${where}.lens`, 'is required');
-    if (!text(item.claim) && !text(item.dissent)) fail(`${where}.claim`, 'is required');
-  }
-  for (const [index, item] of redTeam.entries()) {
-    const where = `against.red_team[${index}]`;
-    if (!isObject(item)) { fail(where, 'must be an object'); continue; }
-    if (!text(item.failure_mode) && !text(item.criterion)) fail(`${where}.failure_mode`, 'is required');
-    if (!text(item.kill_criterion) && !text(item.criterion)) fail(`${where}.kill_criterion`, 'is required');
-  }
+  for (const [index, item] of dissent.entries()) if (!isObject(item)) fail(`against.dissent[${index}]`, 'must be an object');
+  for (const [index, item] of redTeam.entries()) if (!isObject(item)) fail(`against.red_team[${index}]`, 'must be an object');
   if (runType === 'stress_test' && dissent.length === 0 && redTeam.length === 0) {
@@ -278,9 +267,3 @@ function validateAsk(ask, fail) {
 
-/**
- * Validate brief provenance metadata and, when state is supplied, its freshness.
- * @param {Record<string, any>} provenance
- * @param {{ iteration?: number, basis_digest?: string | null } | null} state
- * @param {(field: string, message: string) => void} fail
- */
-function validateProvenance(provenance, state, fail) {
+function validateProvenance(provenance, fail) {
   if (!ISO_INSTANT.test(text(provenance.as_of))) fail('provenance.as_of', 'must be an ISO instant');
@@ -288,9 +271,4 @@ function validateProvenance(provenance, state, fail) {
   if (!Number.isInteger(provenance.source_iteration)) fail('provenance.source_iteration', 'must be an integer');
-  else if (state && Number.isInteger(state.iteration) && provenance.source_iteration !== state.iteration) {
-    fail('provenance.source_iteration', `${provenance.source_iteration} does not match state ${state.iteration}`);
-  }
   if (provenance.source_basis_digest !== null && !/^[a-f0-9]{64}$/.test(text(provenance.source_basis_digest))) {
     fail('provenance.source_basis_digest', 'must be null or 64 hex');
-  } else if (state && typeof state.basis_digest === 'string' && provenance.source_basis_digest !== null && provenance.source_basis_digest !== state.basis_digest) {
-    fail('provenance.source_basis_digest', `${provenance.source_basis_digest} does not match state ${state.basis_digest}`);
   }
@@ -335,8 +305,3 @@ function checkScalarLines(value, where, fail) {
 
-/**
- * Validate one brief and return `{errors, missing}`; no prose grading.
- * @param {any} brief
- * @param {{ runType?: string, state?: { iteration?: number, basis_digest?: string | null } | null }} [options]
- */
-export function validateBrief(brief, { runType = 'quick_review', state = null } = {}) {
+export function validateBrief(brief, { runType = 'quick_review' } = {}) {
   const errors = [];
@@ -364,3 +329,3 @@ export function validateBrief(brief, { runType = 'quick_review', state = null }
   validateAsk(isObject(brief.ask) ? brief.ask : {}, fail);
-  validateProvenance(isObject(brief.provenance) ? brief.provenance : {}, state, fail);
+  validateProvenance(isObject(brief.provenance) ? brief.provenance : {}, fail);
   validatePlaceholders(brief, fail);
--- a/packages/bizsim-pack/src/lib/brief-readiness.mjs
+++ b/packages/bizsim-pack/src/lib/brief-readiness.mjs
@@ -72,7 +72,7 @@ export function readiness(runDir, { state = null, brief = null, validation = nul
       errors: [`assessment/DECISION.json: ${briefError}`],
     };
   }
-  const result = validation ?? (brief ? validateBrief(brief, { runType: runState?.run_type, state: runState }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] });
+  const result = validation ?? (brief ? validateBrief(brief, { runType: runState?.run_type }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] });
   const errors = result.errors;
   if (!brief) {
     return {
@@ -151,7 +151,7 @@ export function briefStatus(runDir) {
       digest: null,
     };
   }
-  const validation = brief ? validateBrief(brief, { runType: state.run_type, state }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] };
+  const validation = brief ? validateBrief(brief, { runType: state.run_type }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] };
   const stateResult = readiness(runDir, { state, brief, validation });
   let digest = null;
   if (brief) {
--- a/packages/bizsim-pack/src/lib/brief-render.mjs
+++ b/packages/bizsim-pack/src/lib/brief-render.mjs
@@ -294,7 +294,7 @@ export function writeBrief(runDir, deps = {}) {
   } catch (error) {
     return { ok: false, errors: [error.message] };
   }
-  const validation = validateBrief(synced, { runType: state.run_type, state });
+  const validation = validateBrief(synced, { runType: state.run_type });
   if (validation.errors.length > 0) return { ok: false, errors: validation.errors };
   const digest = briefDigest(runDir, synced);
   const block = renderBriefText(synced, digest);
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-brief-validation-and-render-safety/`
- `packages/bizsim-pack/src/lib/brief-core.mjs` (`validateChange`, `validateAgainst`, `validateProvenance`, `validateBrief`)
- `packages/bizsim-pack/src/lib/brief-readiness.mjs` (`readiness`, `briefStatus`)
- `packages/bizsim-pack/src/lib/brief-render.mjs` (`writeBrief`)
- `tests/lib/gates/brief.e2e.mjs`
