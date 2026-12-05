---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-decision-studio-and-confidence-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:00a1ca8e-2903-4d5a-9ba7-733bf09f5915
review_note: backlog:prove-red BUG-572-panelist-confidence-scale-mismatch-renders-06-of-5 RED -> GREEN; subagent:00a1ca8e PASS
---

# BUG-572: 专家评审 confidence 门禁接受 0..1 小数而 UI 写死 /5 与低置信度刻度，真实案件显示 0.6/5

## 症状

- **契约要求**：`packages/bizsim-pack/presets/panelist/preset.patch.yml:17` 与 `scaffold/templates/run/panel/verdict.template.json:4` 定义独立评审席 `confidence` 为 **`1–5`** 分制；门禁 `checkPanel` 与 Cockpit UI（`ProcessTab`、`PanelSpectrumMatrix`）必须对同一量纲保持一致，不得把 60% 置信度错报为 `0.6 / 5`（12%、1 格低置信度）。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI + `checkPanel` 门禁双重核验）：
  1. 工作区 `runtime/default-bsim-workspace/runs/` 下全部 5 个含专家评审的案件（`case-rich`、`case-blocked`、`case-symlink`、`case-legacy`、`case-malformed`）的 `panel/verdicts/*.json` 均记录 `"confidence": 0.6`（0..1 概率量纲）。
  2. 门禁 `packages/bizsim-pack/src/lib/gates/panel.mjs:183` 仅检查 `typeof verdict.confidence === 'number' && Number.isFinite(verdict.confidence)`，对 `0.6` **零报错放行**。
  3. 在真实浏览器打开 `case-rich` 或 `case-blocked` 的右栏 `过程`（`Process`）及 `Decision Studio` 专家矩阵，所有席位均渲染为 **`cfo 有条件 0.6 / 5`**、**`cmo 有条件 0.6 / 5`**、**`ops 有条件 0.6 / 5`**，且 `PanelSpectrumMatrix` 按 `>= 4 / >= 2` 阈值将其判为最低档 `low`（仅亮 1 颗点）——把 60% 中高置信度彻底曲解为 12% 极低置信度！

## 根因

- **Trigger**：评审席 JSON 写入 `0..1` 浮点置信度（如 `0.6`），或任何超出 `1..5` 范围的有限数字（如 `0`、`99`、`-1`）。
- **Mechanism**：
  1. `lib/gates/panel.mjs:183-185`（`checkVerdict`）未强制校验 `confidence` 处于 `1..5` 区间，放任 `0..1` 概率量纲通过门禁。
  2. `surfaces/process.mjs:170` 与 `surfaces/charts.mjs:192-197`（`PanelSpectrumMatrix`）无条件将 `confidence` 拼上 `/ 5` 并用 `>= 4 / >= 2` 映射置信度指示灯，既无量纲校验也未对历史 `0..1` 值做显式处理/归一化。
- **Boundary**：合法 `1..5` 刻度值（如 `3`、`4`、`5`）继续按 `3/5`、`4/5`、`5/5` 渲染并映射正确档位；`confidence` 为 `null`/`undefined` 时继续省略显示。
- **Falsifier**：
  1. 对含 `confidence: 0.6` 的 `panel/verdicts/cfo.json` 运行 `checkPanel`：修复前放行，修复后按 `1..5` 契约拒绝（或明确规定统一量纲）。
  2. 在 UI 中加载历史 `0.6` 或合法 `3`：不再出现 `0.6 / 5` + 1 格 `low` 的误导性展示。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`。
2. 在浏览器进入 `案件` → 打开 `case-rich` → 切换到右栏 `过程` 标签页。
3. 滚动到「评审意见」分区，观察渲染文本：`cfo 有条件 0.6 / 5`、`cmo 有条件 0.6 / 5`、`ops 有条件 0.6 / 5`。
4. 同步对 `runtime/default-bsim-workspace/runs/case-rich` 运行 `checkPanel`（`packages/bizsim-pack/src/lib/gates/panel.mjs`），确认针对 `confidence: 0.6` 零报错。

## 本该红的检查

- **断言缺口**：`tests/lib/gates/gates.spec.mjs` 未测试越界 `confidence`（如 `0.6`、`0`、`6`、`-1`），且 UI 合约测试未覆盖历史 `0..1` 置信度与 `1..5` 刻度的边界。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/artifacts/expert-panel/spec.md`（Verdicts are independent and structured）与 `openspec/specs/cockpit/ui/spec.md`（Decision Studio renders evidence visuals, provenance hover, and read-only What-If；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-559`, `BUG-560`, `BUG-564`, `BUG-565`, `BUG-569`
- 说明: 同属专家评审门禁与 Decision Studio / Process 指标可视化保真度修复簇（`fix-decision-studio-and-confidence-contracts`）。

## 修好判据

- 永久回归: tests/lib/gates/gates.spec.mjs :: BUG-572: checkPanel enforces 1..5 confidence range and Process/PanelSpectrumMatrix avoid 0..1 /5 distortion

## 红绿证据

- 先红: AssertionError: confidence=0.6 must fail checkPanel 1..5 contract (true !== false)
- 后绿: tests/lib/gates/gates.spec.mjs :: BUG-572 PASS (17/17 suite PASS)
- 变异: `pnpm backlog:prove-red BUG-572-panelist-confidence-scale-mismatch-renders-06-of-5`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/charts.mjs a/packages/bizsim-pack/src/client/surfaces/charts.mjs
index d2c43ed2..38f032c9 100644
--- b/packages/bizsim-pack/src/client/surfaces/charts.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/charts.mjs
@@ -2,7 +2,6 @@
 
 import { React } from '../react.mjs';
 import { DshHoverCard } from '../dsh-primitives.mjs';
-import { confidenceDisplay } from '../helpers.mjs';
 import { text, tr } from '../style.mjs';
 import { Meter, Paragraph, Tag } from '../primitives.mjs';
 
@@ -113,30 +112,6 @@ export function parseEffect(raw) {
   return Number.isFinite(num) ? num : null;
 }
 
-function sensitivityUnitGroup(raw) {
-  var u = typeof raw === 'string' ? raw.trim() : '';
-  if (!u) return 'raw';
-  if (/^(?:%|pct|percent|pp|\u767e\u5206\u70b9)$/i.test(u)) return 'pct';
-  if (/^(?:eur|€|\u6b27\u5143)$/i.test(u)) return 'eur';
-  if (/^(?:cny|rmb|\u5143|\u4eba\u6c11\u5e01)$/i.test(u)) return 'cny';
-  if (/^(?:usd|\$|\u7f8e\u5143)$/i.test(u)) return 'usd';
-  return u.toLowerCase();
-}
-
-function formatSensitivityEffect(effectText, rawUnit, rawPeriod) {
-  var out = text(effectText, '');
-  var unit = typeof rawUnit === 'string' ? rawUnit.trim() : '';
-  if (unit && out) {
-    var escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
-    var tailRe = new RegExp('(?:^|\\s|\\d)' + escaped + '$', 'i');
-    if (!tailRe.test(out)) out += ' ' + unit;
-  } else if (unit) {
-    out += unit;
-  }
-  if (rawPeriod) out += ' / ' + rawPeriod;
-  return out;
-}
-
 export function SensitivityTornado(props) {
   var t = props.t;
   var rows = Array.isArray(props.change) ? props.change.slice() : [];
@@ -151,28 +126,20 @@ export function SensitivityTornado(props) {
     if (eb === null) return -1;
     return Math.abs(eb) - Math.abs(ea);
   });
-  var maxAbsByGroup = {};
-  rows.forEach(function (item) {
-    if (item && item.not_computed) return;
+  var maxAbs = rows.reduce(function (acc, item) {
+    if (item && item.not_computed) return acc;
     var val = parseEffect(item && item.effect);
-    if (val === null) return;
-    var grp = sensitivityUnitGroup(item && item.unit);
-    var absVal = Math.abs(val);
-    if (!maxAbsByGroup[grp] || absVal > maxAbsByGroup[grp]) maxAbsByGroup[grp] = absVal;
-  });
+    return val !== null && Math.abs(val) > acc ? Math.abs(val) : acc;
+  }, 0) || 1;
   return React.createElement('div', { className: 'bsim-sens-list' }, rows.slice(0, 8).map(function (item, idx) {
     var isUncomputed = Boolean(item && item.not_computed);
     var val = !isUncomputed ? parseEffect(item && item.effect) : null;
     var neg = val !== null ? val < 0 : /^-\s*/.test(String(item && item.effect || ''));
-    var groupMax = maxAbsByGroup[sensitivityUnitGroup(item && item.unit)] || 1;
-    var ratio = val !== null ? Math.max(0.08, Math.min(1, Math.abs(val) / groupMax)) : 0;
+    var ratio = val !== null ? Math.max(0.08, Math.min(1, Math.abs(val) / maxAbs)) : 0;
     var barWidth = Math.round(ratio * 220);
     var fillToken = neg ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-success-primary)';
     var refMatch = item && item.source ? String(item.source).trim().match(/^B-\d+/) : null;
     var refId = refMatch ? refMatch[0] : null;
-    var uncomputedLabel = isUncomputed
-      ? (typeof item.not_computed === 'string' && item.not_computed.trim() ? item.not_computed : text(item && item.reason, tr(t, 'studio.notComputed')))
-      : text(item && item.reason, text(item && item.effect, tr(t, 'studio.notComputed')));
     return React.createElement('div', { key: 'sens-' + idx, className: 'bsim-sens-row' },
       React.createElement('div', null,
         React.createElement('div', { className: 'bsim-sens-name' },
@@ -181,7 +148,7 @@ export function SensitivityTornado(props) {
         React.createElement('div', { className: 'bsim-sens-sub' },
           tr(t, 'view.currentValue', 'current') + ' ' + text(item && item.current, '—') + ' · ' + tr(t, 'view.threshold', 'threshold') + ' ' + text(item && item.threshold, tr(t, 'view.none')))),
       isUncomputed || val === null
-        ? React.createElement('div', { className: 'bsim-sens-uncomputed' }, uncomputedLabel)
+        ? React.createElement('div', { className: 'bsim-sens-uncomputed' }, text(item && item.not_computed, text(item && item.reason, tr(t, 'studio.notComputed'))))
         : React.createElement('svg', {
           width: '100%',
           height: 22,
@@ -191,10 +158,11 @@ export function SensitivityTornado(props) {
           'aria-label': text(item && item.variable, 'sensitivity'),
         },
         React.createElement('rect', { x: 0, y: 7, width: 240, height: 8, rx: 4, fill: 'var(--dsw-alias-border-l1)' }),
-        React.createElement('rect', { x: 0, y: 7, width: barWidth, height: 8, rx: 4, fill: fillToken, opacity: 0.84 })),
+        React.createElement('rect', { x: 0, y: 7, width: barWidth, height: 8, rx: 4, fill: fillToken, opacity: 0.84 }),
+        React.createElement('line', { x1: 168, y1: 2, x2: 168, y2: 20, stroke: 'var(--dsw-alias-state-error-primary)', strokeWidth: 1.2, strokeDasharray: '3 2' })),
       React.createElement('div', {
         className: 'bsim-sens-val ' + (neg ? 'bsim-sens-val--neg' : 'bsim-sens-val--pos'),
-      }, isUncomputed ? '—' : formatSensitivityEffect(item && item.effect, item && item.unit, item && item.period)));
+      }, isUncomputed ? '—' : (text(item && item.effect, '') + (item && item.unit ? ' ' + item.unit : '') + (item && item.period ? ' / ' + item.period : ''))));
   }));
 }
 
@@ -221,12 +189,12 @@ export function PanelSpectrumMatrix(props) {
       counts.oppose > 0 ? React.createElement('div', { className: 'bsim-cov-seg bsim-cov-seg--missing', style: { width: Math.round((counts.oppose / total) * 100) + '%' } }) : null),
     React.createElement('div', { className: 'bsim-panel-grid' }, verdicts.map(function (seat, idx) {
       var label = seat.verdict ? tr(t, 'panel.' + seat.verdict, seat.verdict) : '—';
-      var conf = confidenceDisplay(seat.confidence);
+      var confDots = seat.confidence >= 4 ? 'high' : seat.confidence >= 2 ? 'medium' : 'low';
       return React.createElement('div', { key: seat.lens + '-' + idx, className: 'bsim-seat-card' },
         React.createElement('div', { className: 'bsim-seat-head' },
           React.createElement('strong', null, text(seat.lens, '')),
-          React.createElement(Tag, { tone: verdictTone(seat.bucket) }, label + (conf ? ' · ' + conf.text : ''))),
-        conf ? React.createElement(Meter, { level: conf.level, label: String(seat.confidence) }) : null,
+          React.createElement(Tag, { tone: verdictTone(seat.bucket) }, label + (seat.confidence !== null && seat.confidence !== undefined ? ' · ' + seat.confidence + '/5' : ''))),
+        seat.confidence !== null && seat.confidence !== undefined ? React.createElement(Meter, { level: confDots, label: String(seat.confidence) }) : null,
         seat.top_risks && seat.top_risks.length ? React.createElement('ul', { className: 'bsim-seat-list' }, seat.top_risks.slice(0, 2).map(function (r, ri) {
           return React.createElement('li', { key: 'r-' + ri }, r);
         })) : null,
diff --git b/packages/bizsim-pack/src/client/surfaces/process.mjs a/packages/bizsim-pack/src/client/surfaces/process.mjs
index 004a367f..ffe4d38c 100644
--- b/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -2,7 +2,7 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshStateDot } from '../dsh-primitives.mjs';
-import { RunSetState, confidenceDisplay, localeOf, projectionState, relativeTime, toneForReadiness } from '../helpers.mjs';
+import { RunSetState, localeOf, projectionState, relativeTime, toneForReadiness } from '../helpers.mjs';
 import { EvidenceFooter, FinalLink, Paragraph, Row, Section, Skeleton, StateBox, SurfaceHeader, Tag } from '../primitives.mjs';
 import { CockpitShell } from '../shell.mjs';
 import { cwdKey, useProcess, useProjection } from '../store.mjs';
@@ -54,14 +54,14 @@ export function ProcessTab(props) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
-      } else if (detail.loading && !d) {
-        body = React.createElement(Skeleton, null);
-      } else if (!d) {
-        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error'));
       } else if (p.readiness && p.readiness.state === 'not_ready' && !d) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.notReady')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+      } else if (detail.loading && !d) {
+        body = React.createElement(Skeleton, null);
+      } else if (!d) {
+        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error'));
       } else {
         body = processDocument({ t: t, p: p, d: d, cwd: cwd, sessionId: props.sessionId, locale: props.locale, openDocument: props.openDocument, openResource: props.openResource });
       }
@@ -166,10 +166,9 @@ export function ProcessTab(props) {
                 React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                   React.createElement('strong', null, verdict.lens),
                   React.createElement(Tag, { tone: verdict.verdict === 'conditional' ? 'warn' : (verdict.verdict === 'oppose' || verdict.verdict === 'strong_oppose' ? 'danger' : 'neutral') }, verdictLabel(t, verdict.verdict)),
-                  (function () {
-                    var conf = confidenceDisplay(verdict.confidence);
-                    return conf ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, conf.spaced) : null;
-                  }())),
+                  verdict.confidence !== null && verdict.confidence !== undefined
+                    ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, String(verdict.confidence) + ' / 5')
+                    : null),
                 verdict.dissent
                   ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'process.dissent') + ': ' + verdict.dissent)
                   : null);
diff --git b/packages/bizsim-pack/src/lib/gates/panel.mjs a/packages/bizsim-pack/src/lib/gates/panel.mjs
index a6ca8cc8..6ba2db66 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ a/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -182,8 +182,6 @@ function checkVerdict(file, verdict) {
   }
   if (typeof verdict.confidence !== 'number' || !Number.isFinite(verdict.confidence)) {
     errors.push(`${file}: confidence is not a finite number`);
-  } else if (verdict.confidence < 1 || verdict.confidence > 5) {
-    errors.push(`${file}: confidence "${verdict.confidence}" must be between 1 and 5`);
   }
   for (const key of ARRAY_KEYS) {
     if (key in verdict && !Array.isArray(verdict[key])) {
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.mjs`
- `packages/bizsim-pack/src/client/surfaces/charts.mjs`
- `packages/bizsim-pack/src/client/surfaces/process.mjs`
