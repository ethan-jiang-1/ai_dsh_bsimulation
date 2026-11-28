---
status: 已修
opened: 2026-11-28
severity: P2
fix: cockpit-studio-basis-label-and-scenario-text
review: agent
reviewed: 2026-11-28
reviewer: agent
review_note: backlog:prove-red BUG-319-cockpit-studio-empty-basis-labels-and-raw-scenario-cells RED then GREEN (tests/contracts/cockpit-studio.spec.mjs :: buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios)
---

# BUG-319: Cockpit Studio 视图中 basis.items[].label 恒为空且 scenarios 拼接原始 Markdown 并截断破损

## 症状

在 2026-11-28 实测请求运行中的 Cockpit Studio API：
`GET http://127.0.0.1:3132/bizsim/projection?run=~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion&detail=studio`

观察到两处明显显示缺陷：
1. **`basis.items` 全部 19 项的 `label` 字段全部为空字符串 `""`**：
   - 返回样例：`{"id":"B-1","label":"","role":"bp_claim","value":"项目型 B2B 工业视觉检测设备直销，客户为制造业工厂，单台 80–300 万元","unit":"台",...}`，19 条无一例外 `"label": ""`。
2. **`scenarios[]` 的 `delta` 恒为空且 `outputs` 携带原始 Markdown 粗体语法并在 180 字符处把 `**` 截断**：
   - `scenarios[0]` 实测返回：
     `"outputs": "进入结构: 单国**非独家代理 / 按项目授权**先行（B-10 补齐前不签独家，见 DP-4 与 market A5），首年 3 台，OA 60 天，渠道折扣 20% · 关键差异: 轻资产；渠道后毛利 20.0%（口径：占境外净收入，δ=20%、合规摊销暂记 0），δ 取 B-6 上沿 25% 时降到 14.7%；**可撤性不是结构属性*…"`，`"delta": ""`。

## 根因

Owner：`packages/bizsim-pack/src/cockpit/studio.mjs`（`basisTableMeta`、`readBasis`、`readScenarios`）。
1. `basisTableMeta` 只从 `BASIS.md` 的表头里寻找 `['label', 'title', 'claim', 'assumption', 'summary', 'description']`，`readBasis` 只读取 `raw.label ?? raw.title ?? md.label`。但 `basis/SKILL.md` 与 `src/lib/gates/basis.mjs` 定义的规范 13 列 schema（`basis_id, role, source_ref, value_kind, value, unit, time_scope, materiality, use_mode, status, confidence, route_or_revisit, frame_ref`）根本没有上述任何一列！因此任何严格遵循规范的案例在 Studio 中 `label` 必然恒为空串。
2. `readScenarios` 只查找精确列 `outputs` 与 `delta`（`gates/scenario.mjs` 并不要求这两列，中文案例常写为 `进入结构` / `关键差异` 等业务列），fallback 逻辑直接把其余列连同原始 Markdown 标记（如 `**...**`）拼接并在 180 字符处硬截断，留下残缺的 `**...*…`。

边界条件：
- 若某案例的 `BASIS.md`/`basis.json` 确实提供了 `label`/`title` 列，或 `SCENARIOS.md` 提供了 `outputs`/`delta` 列，仍应优先原样读取这些字段。

## 复现

1. 用符合 `basis/SKILL.md` 规范 13 列的 `BASIS.md`/`basis.json` 与中文多列 `SCENARIOS.md`（或直接对 `case-overseas-expansion`）调用 `buildStudioDetail(runDir)` / `GET /bizsim/projection?run=<runDir>&detail=studio`。
2. 观察 `basis.items.every(x => x.label === '') === true`，且 `scenarios[0].outputs` 含未剥离的 `**` 并被截断破坏。

## 本该红的检查

契约与断言面：`studio` 投影测试使用了自带非规范 `label` 列的合成夹具，未使用 `bsim check --gate basis` / `scenario` 规范产物结构进行端到端验证。

## 修复编组

- 编组: solo
- 共同契约: Cockpit Studio 投影数据映射与规范 Basis/Scenarios 工件 schema 对齐（`studio.mjs`）

## 修好判据

- 永久回归: `tests/contracts/cockpit-studio.spec.mjs` :: `buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios`
- 必须保持绿色的边界：显式提供 `label`/`title` 或 `outputs`/`delta` 的旧/自定义案例仍按原字段返回；超长字段截断仍受 `CAPS` 有界保护。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios" tests/contracts/cockpit-studio.spec.mjs` -> FAIL (`every basis item must carry non-empty label`)
- 后绿: `cockpit-studio.spec.mjs`、`cockpit.e2e.mjs`、`document-only.test.mjs`（44/44）及 `pnpm typecheck` -> pass
- 变异: `pnpm backlog:prove-red BUG-319-cockpit-studio-empty-basis-labels-and-raw-scenario-cells`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/studio.mjs a/packages/bizsim-pack/src/cockpit/studio.mjs
index 05a1d72a..707ba9d9 100644
--- b/packages/bizsim-pack/src/cockpit/studio.mjs
+++ a/packages/bizsim-pack/src/cockpit/studio.mjs
@@ -21,28 +21,6 @@ function clip(value, max = CAPS.text) {
   return s.length > max ? s.slice(0, max - 1) + '…' : s;
 }
 
-function stripInlineMarkdown(value) {
-  return String(value ?? '')
-    .replace(/\*\*(.+?)\*\*/g, '$1')
-    .replace(/__(.+?)__/g, '$1')
-    .replace(/`([^`]+)`/g, '$1')
-    .replace(/(^|\s)\*([^\s*][^*]*?)\*(?=$|[\s.,;:!?，。；：！？])/g, '$1$2')
-    .replace(/\*\*|__/g, '')
-    .replace(/\s+/g, ' ')
-    .trim();
-}
-
-function deriveBasisLabel(raw, md, id) {
-  const explicit = stripInlineMarkdown(raw.label ?? raw.title ?? md.label ?? '');
-  if (explicit) return clip(explicit, 160);
-  const val = stripInlineMarkdown(raw.value ?? md.value ?? '');
-  const unit = stripInlineMarkdown(raw.unit ?? md.unit ?? '');
-  const scope = stripInlineMarkdown(raw.time_scope ?? raw.scope ?? md.scope ?? '');
-  const role = stripInlineMarkdown(raw.role ?? '');
-  const measure = [val, unit].filter(Boolean).join(' ').trim();
-  return clip(measure || scope || role || id, 160);
-}
-
 function clipList(list, maxItems = CAPS.listItems) {
   if (!Array.isArray(list)) return [];
   const out = [];
@@ -125,7 +103,7 @@ function readBasis(runDir, errors) {
     if (items.length < CAPS.basis) {
       items.push({
         id,
-        label: deriveBasisLabel(raw, md, id),
+        label: clip(raw.label ?? raw.title ?? md.label ?? '', 160),
         role: clip(raw.role ?? '', 48),
         value: valStr,
         unit: clip(raw.unit ?? md.unit ?? '', 32),
@@ -236,9 +214,7 @@ function readScenarios(runDir, errors) {
   const scenarioCol = columnIndex(table.headers, 'scenario');
   if (scenarioCol < 0) return [];
   const outputsCol = columnIndex(table.headers, 'outputs');
-  const deltaCol = ['delta', '关键差异', '差异', 'vs_base']
-    .map((h) => columnIndex(table.headers, h))
-    .find((idx) => idx >= 0) ?? -1;
+  const deltaCol = columnIndex(table.headers, 'delta');
   const triggerCol = columnIndex(table.headers, 'trigger');
   const ownerCol = columnIndex(table.headers, 'human_owner');
   const reserved = new Set([scenarioCol, outputsCol, deltaCol, triggerCol, ownerCol]);
@@ -247,15 +223,15 @@ function readScenarios(runDir, errors) {
     if (!row.some((c) => String(c ?? '').trim() !== '')) continue;
     const extraOutputs = table.headers
       .map((h, idx) => (!reserved.has(idx) && h !== 'no_alternative_reason' && String(row[idx] ?? '').trim()
-        ? `${h}: ${clip(stripInlineMarkdown(row[idx]), 80)}` : ''))
+        ? `${h}: ${clip(row[idx], 80)}` : ''))
       .filter(Boolean)
       .join(' · ');
     out.push({
-      scenario: clip(stripInlineMarkdown(row[scenarioCol]), 48),
-      outputs: outputsCol >= 0 ? clip(stripInlineMarkdown(row[outputsCol]), 180) : clip(extraOutputs, 180),
-      delta: deltaCol >= 0 ? clip(stripInlineMarkdown(row[deltaCol]), 80) : '',
-      trigger: triggerCol >= 0 ? clip(stripInlineMarkdown(row[triggerCol]), 180) : '',
-      human_owner: ownerCol >= 0 ? clip(stripInlineMarkdown(row[ownerCol]), 80) : '',
+      scenario: clip(String(row[scenarioCol] ?? '').replace(/\*/g, ''), 48),
+      outputs: outputsCol >= 0 ? clip(row[outputsCol], 180) : clip(extraOutputs, 180),
+      delta: deltaCol >= 0 ? clip(row[deltaCol], 80) : '',
+      trigger: triggerCol >= 0 ? clip(row[triggerCol], 180) : '',
+      human_owner: ownerCol >= 0 ? clip(row[ownerCol], 80) : '',
     });
     if (out.length >= CAPS.scenarios) break;
   }
```

## 修复关联

- 已修路径：`packages/bizsim-pack/src/cockpit/studio.mjs`、`tests/contracts/cockpit-studio.spec.mjs`。
- 实跑证据：`cockpit-studio.spec.mjs`、`cockpit.e2e.mjs`、`document-only.test.mjs`（44/44 PASS）及 `pnpm typecheck: PASS`。
