---
status: 已修
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-759-pack-brief-state-omitted RED then GREEN (own case, own reverse patch)
---

# BUG-759: bsim pack renders a clean page for a brief the brief gate rejects on state-bound provenance

## 症状

冻结的 v12 案件上，`assessment/DECISION.json` 的 `provenance.source_basis_digest: null`（或 stale `source_iteration`）：

~~~text
bsim check <case> --gate brief
  FAIL brief - provenance.source_basis_digest: null does not match state 8291…
  FAIL brief - readiness not_ready: provenance.source_basis_digest: null does not match state …
bsim pack <case> --json
  { "degraded": false, "errors": [] }     <- 期望 degraded/errors
~~~

完整 `bsim pack` 页面正常渲染，没有降级提示。契约：`openspec/specs/artifacts/decision-brief/spec.md`「The decision pack renders one page and degrades explicitly」。

## 根因

`packages/bizsim-pack/src/lib/pack.ts` 调用 `validateBrief(brief, { runType: state.run_type })` 时没有传 `state`，因此 `brief-core.ts` 的两个 state-bound 校验（`source_iteration`、`source_basis_digest`）从不运行；注释「Any brief the gate would reject degrades the page explicitly」与实现不符。边界：与 state 无关的 brief 校验（schema/字段）必须继续；正常 brief 仍不降级。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F5-brief-gate exit=1（列出 provenance 不匹配）
# F5-pack-json exit=0 {"degraded":false,"errors":[]}
~~~

## 本该红的检查

gate-space：pack 的「与 gate 同参」面；BUG-742 只覆盖 validateBrief 返回的错误被吞，没有覆盖「调用方少传 state」。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-768（decide 的半写）、BUG-763（checks.md 可写）——那是写路径的权威与事务
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `bsim pack degrades a brief whose state-bound provenance the brief gate rejects`
- 边界: 正常 brief 的 pack 页面、schema 错误既有路径不变。

## 红绿证据

- 先红: gate 因 stale `source_iteration` 拒绝，`renderDecisionPack` 仍 `degraded:false`；`pnpm backlog:prove-red BUG-759-pack-brief-state-omitted` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/lib/gates/artifact-gates.spec.ts :: bsim pack degrades a brief whose state-bound provenance the brief gate rejects`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-759-pack-brief-state-omitted` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/pack.ts a/packages/bizsim-pack/src/lib/pack.ts
index d1e66568..8113eef3 100644
--- b/packages/bizsim-pack/src/lib/pack.ts
+++ a/packages/bizsim-pack/src/lib/pack.ts
@@ -426,5 +426,3 @@ export function renderDecisionPack(runDir: string): RenderDecisionPackResult {
   // or invalid brief is not a clean page, and the reason is named (BUG-742).
-  // The gate passes `state`; the pack did not, so the two state-bound provenance
-  // checks never ran and a clean page rendered for a brief the gate rejects (BUG-759).
-  const invalid = validateBrief(brief, { runType: state.run_type, state })
+  const invalid = validateBrief(brief, { runType: state.run_type })
   const degraded = invalid.errors.length > 0
```

## 修复关联

`packages/bizsim-pack/src/lib/pack.ts`（`validateBrief` 调用）、`packages/bizsim-pack/src/lib/brief-core.ts`、`tests/lib/gates/artifact-gates.spec.ts`。
