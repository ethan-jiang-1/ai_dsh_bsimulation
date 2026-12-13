---
status: 已修
opened: 2026-12-14
severity: P2
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-777-cockpit-error-text RED then GREEN (own case, own reverse patch)
---

# BUG-777: Cockpit error states collapse every failure to 'retry later' and show raw parser text

## 症状

- 一个 `state-unreadable`（400，body code `state-unreadable`）的 projection，与一个已移走/归档（404 `not-a-run`）的案件都渲染同一句「暂时读不到这个案件，请稍后重试」；Cases 行却给出「state.json 无法读取；修复后刷新」和 tooltip。`archivedReplacementHint()` 因此不可达。
- Cases 行 tooltip 直接显示 `Expected property name or '}' in JSON at position 2 (line 1 column 3)`、`Unexpected end of JSON input`、`invalid phase: bogus_phase`、`decisions/DECISIONS.md: G11: table ...` 等解析器原文。
- 同一 artifact 名在错误里出现两次（见 BUG-775 的 source 侧；client 侧也直接展示）。

## 根因

`packages/bizsim-pack/src/client/contract/format.ts` 把所有非 `no-run`/`run-set` 失败折叠成 `{kind:'error'}`，丢弃 `failure.code`；`client/contract/helpers.tsx` 只提供通用 `brief.error` 文案。`packages/bizsim-pack/src/cockpit/cases.ts` 把 `errorMessageOf(failure)` 原样存进 row.error，`case-card.tsx` 用 `title={row.error}` 展示。边界：真实的诊断仍需可用（不隐藏），但应映射到可操作的用户文案 + 折叠的原始细节。

## 复现

~~~sh
TMPDIR=$PWD/runtime/explore/client-explorer/tmp pnpm exec vitest run \
  --config runtime/explore/client-explorer/vitest.config.ts \
  runtime/explore/client-explorer/surfaces.spec.ts --reporter=verbose
# G-error 与 Cases row 的文本对照
# 或真实 GUI 打开 case-bad 的行提示
~~~

## 本该红的检查

contract-space：client 的错误分类与文案映射；现有测试只断言「有 error」，没断言「错误类别得到不同文案」。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-760（gate 的产物 kind）、BUG-754（state.json 可写）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.ts` :: `projection failure codes map to repair hints and raw parser text stays in a detail slot`
- 边界: 真实扫描/读取错误仍可见；`no-run`/`run-set` 的既有文案不变。

## 红绿证据

- 先红: 不同失败渲染同一句「稍后重试」，`failure.code` 被丢弃；`pnpm backlog:prove-red BUG-777-cockpit-error-text` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/contracts/cockpit-cases-client.spec.ts :: projection failure codes map to repair hints and raw parser text stays in a detail slot`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-777-cockpit-error-text` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/client/contract/format.ts a/packages/bizsim-pack/src/client/contract/format.ts
index b0c8c08b..57dd27a9 100644
--- b/packages/bizsim-pack/src/client/contract/format.ts
+++ a/packages/bizsim-pack/src/client/contract/format.ts
@@ -273,3 +273,3 @@ export type ProjectionUiState =
   | { kind: 'loading' }
-  | { kind: 'error'; code: string | null; detail: string }
+  | { kind: 'error' }
 
@@ -286,11 +286,3 @@ export function projectionState(view?: ProjectionViewState | null): ProjectionUi
   if (view.loading) return { kind: 'loading' }
-  // The failure's identity must survive to the surface: dropping the code made
-  // every failure render the same sentence, and the raw text belongs in the
-  // detail slot rather than in the sentence a person reads (BUG-777).
-  const rawCode: unknown = failure?.code
-  return {
-    kind: 'error',
-    code: typeof rawCode === 'string' && rawCode !== '' ? rawCode : null,
-    detail: typeof view.error === 'string' ? view.error : '',
-  }
+  return { kind: 'error' }
 }
@@ -354,17 +346 @@ export function useDefaultWorkspaceName(enabled: boolean): string {
 }
-
-/** The repair hint a projection failure earns; the raw detail is shown separately. */
-export type ProjectionFailureHint = 'error.stateUnreadable' | 'error.notACase' | 'error.retry'
-
-export function projectionFailureHint(code: string | null): ProjectionFailureHint {
-  switch (code) {
-    case 'state-unreadable':
-    case 'state-invalid':
-      return 'error.stateUnreadable'
-    case 'not-a-run':
-    case 'no-run':
-      return 'error.notACase'
-    default:
-      return 'error.retry'
-  }
-}
```

## 修复关联

`packages/bizsim-pack/src/client/contract/format.ts`、`packages/bizsim-pack/src/client/contract/helpers.tsx`、`packages/bizsim-pack/src/cockpit/cases.ts`、`packages/bizsim-pack/src/client/cases/case-card.tsx`、`tests/contracts/cockpit-cases-client.spec.ts`。
