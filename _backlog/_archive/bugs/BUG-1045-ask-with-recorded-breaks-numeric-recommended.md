---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-cockpit-and-client-truth
family: round6-client-state-sync
review: agent
reviewed: 2026-12-22
reviewer: subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
review_note: pnpm backlog:prove-red BUG-1045-ask-with-recorded-breaks-numeric-recommended: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1045: `askWithRecorded()` wipes numeric `ask.recommended: 1` to `null` and shifts `recommended: 0` onto the wrong option after filtering

## 症状

Round 4 `BUG-955` 修复了 `askOptions()` 与 `brief-render.ts` 对数字下标 `ask.recommended` 的解析，但 `askWithRecorded()` 仍按字符串/真值处理数字下标：
1. 当 `ask.recommended: 1`（指向第二个合法选项）时，`askWithRecorded()` 将其错误清空为 `null`。
2. 当 `ask.recommended: 0`（指向过滤前的第一个选项）且该选项被 `kept` 过滤掉时，`askWithRecorded()` 原样保留 `0`，随后 `askOptions()` 将索引 `0` 解析到过滤后的**错误选项**（把 `obsolete` 的推荐移花接木到 `candidates` 上）。

违反 `openspec/specs/artifacts/decision-brief/spec.md`（合法数字下标 `ask.recommended` 须准确指向原选项）。

## 根因

`askWithRecorded`（`packages/bizsim-pack/src/client/contract/format.ts`）在用 `allowedSet` 过滤 `authored` 得到 `kept` 之后，执行：
`if (ask.recommended) { const rec = ask.recommended; const stillPresent = kept.some(item => item.label === rec || item.protocol_option === rec); if (!stillPresent) ask.recommended = null }`.
这里有两个缺陷：(a) `0` 为 falsy 被跳过检查，过滤后索引发生偏移；(b) 数字 `1` 直接与字符串 `label`/`protocol_option` 比较必然为 false，导致合法推荐被清空。

Boundary: 字符串 `label`/`protocol_option` 推荐及越界/已移除选项的置 `null` 语义须保持不变。

## 复现

动态复现脚本（`pnpm exec tsx`），均配 `proj = { ask: { hitl: { type: 'review_route', phase: 'reviewed', options: 'finalize|candidates|stop' } } }`：

1. `brief.ask = { question: 'Pick route', options: [{ label: 'Go fast', protocol_option: 'finalize' }, { label: 'Compare', protocol_option: 'candidates' }], recommended: 1 }`，调用 `askWithRecorded(brief, proj)` 与 `askOptions(merged, true)`。
2. `brief.ask = { question: 'Pick route', options: [{ label: 'Removed opt', protocol_option: 'obsolete' }, { label: 'Compare', protocol_option: 'candidates' }, { label: 'Go fast', protocol_option: 'finalize' }], recommended: 0 }`，调用 `askWithRecorded(brief, proj)` 与 `askOptions(merged, true)`。

**Observed**:
- (1) `after: null`, `askOptionsView.recommended: null`
- (2) `intendedOption: 'Removed opt (obsolete)'`, `afterRecommended: 0`, `askOptionsView` 将 `{ index: 1, label: 'Compare', protocol: 'candidates', recommended: true }` 标为推荐！

**Expected**:
- (1) 保留推荐 `'Compare'`（或对应原选项 label/protocol）。
- (2) 原索引 `0` 指向的 `obsolete` 已被过滤移除，应置 `recommended: null`（若仍保留，须指向原选项而非偏移后的第 0 项）。

## 本该红的检查

**缺失检查面：组合路径断言**。Round 4 `BUG-955` 回归直接测试 `askOptions()`，未经过 `askWithRecorded()` 的 `allowedSet` 过滤路径。

## 修复编组

- 编组: cluster
- 同组: BUG-1038
- 不并组: BUG-955（仅覆盖 `askOptions` 和 `brief-render`，已归档）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.ts` :: `askWithRecorded resolves numeric recommended indices before filtering options`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/contracts/cockpit-client.spec.ts -t "askWithRecorded resolves numeric recommended indices before filtering options"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/contracts/cockpit-client.spec.ts -t "askWithRecorded resolves numeric recommended indices before filtering options"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1045-ask-with-recorded-breaks-numeric-recommended` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/format.ts a/packages/bizsim-pack/src/client/contract/format.ts
index de75cd4f..dadb7a83 100644
--- b/packages/bizsim-pack/src/client/contract/format.ts
+++ a/packages/bizsim-pack/src/client/contract/format.ts
@@ -200,22 +200,10 @@ export function askWithRecorded(b?: ProjectionBrief | null, p?: ProjectionData |
           }
         })
         ask.options = kept
-        const rawRec = ask.recommended
-        if (typeof rawRec === 'number' && Number.isInteger(rawRec) && rawRec >= 0) {
-          const intended = authored[rawRec]
-          const match = intended
-            ? kept.find(item => (
-              intended.protocol_option
-                ? item.protocol_option === intended.protocol_option
-                : Boolean(intended.label && item.label === intended.label)
-            ))
-            : undefined
-          ask.recommended = match ? (match.label || match.protocol_option || null) : null
-        } else if (rawRec) {
-          const stillPresent = kept.some(item => item.label === rawRec || item.protocol_option === rawRec)
+        if (ask.recommended) {
+          const rec = ask.recommended
+          const stillPresent = kept.some(item => item.label === rec || item.protocol_option === rec)
           if (!stillPresent) ask.recommended = null
-        } else if (rawRec === '') {
-          ask.recommended = null
         }
       }
     }
@@ -299,9 +287,6 @@ export function projectionState(view?: ProjectionViewState | null): ProjectionUi
   if (code === 'run-set-as-workspace') {
     return { kind: 'run-set', workspace: failure?.workspace ?? null }
   }
-  if (code === 'not-a-run' || code === 'state-unreadable' || code === 'state-invalid' || code === 'symlink-run' || code === 'symlink-runs') {
-    return { kind: 'error', code, detail: typeof view.error === 'string' ? view.error : '' }
-  }
   if (view.data && view.data.code === 'no-run') return { kind: 'no-case' }
   if (view.data) return { kind: 'ready', data: view.data, stale: Boolean(view.syncStale), lastSuccessAt: view.lastSuccessAt ?? null }
   if (view.loading) return { kind: 'loading' }
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/format.ts` (`askWithRecorded`, `askOptions`)
- `openspec/specs/artifacts/decision-brief/spec.md`
