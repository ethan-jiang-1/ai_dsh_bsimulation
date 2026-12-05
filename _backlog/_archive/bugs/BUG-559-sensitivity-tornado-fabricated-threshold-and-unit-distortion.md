---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-decision-studio-and-confidence-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:00a1ca8e-2903-4d5a-9ba7-733bf09f5915
review_note: backlog:prove-red BUG-559-sensitivity-tornado-fabricated-threshold-and-unit-distortion RED -> GREEN; subagent:00a1ca8e PASS
---

# BUG-559: Decision Studio 灵敏度龙卷风图在所有行硬编码伪造 70% 红色阈值线且跨单位直接比较数值导致柱长严重失真

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Decision Studio renders evidence visuals, provenance hover, and read-only What-If"）与 `docs/architecture/cockpit-copy.md` 规定决策工作台的证据可视化必须忠实呈现决策敏感变量，不得向决策者展示伪造指标或失真数值。
- **实际观察**（直接渲染 `packages/bizsim-pack/src/client/surfaces/charts.mjs` 的 `SensitivityTornado`）：
  1. **硬编码伪造红色阈值线**：`SensitivityTornado` 对每一行可解析数值的 SVG 都固定渲染一条位于 `x1="168"`（宽 `240` 的 `70%`）的红色虚线（`--dsw-alias-state-error-primary`），与该行的 `item.threshold`、`item.current` 或 `item.effect` 毫无关系——即便 `threshold: "none"` 也照画不误；视觉上最大那一行（`width="220"`）永远“突破红线”，严重误导决策者认为该变量已触发风险/翻盘阈值。
  2. **跨单位裸值缩放失真**：`maxAbs` 与排序直接拿不同量纲的数值做比较（例如 `-15%` 解析为 `15`、`+120000 EUR` 解析为 `120000`），导致关键的 `-15%` 敏感变量被排在最底且柱长压成最小兜底宽度 `18px`（`8%`），视觉上看起来微不足道。
  3. **重复拼接单位**：当 `item.effect` 已含单位符号（如 `"-15%"`）且 `item.unit` 也为 `"%"` 时，渲染出 `-15% %`。
  4. **合法 `not_computed: true` 渲染字面量 `"true"` 且吞掉 `item.reason`，文本型 `effect` 被误标「未重算」**：`brief-core.mjs:185` 定义 `change[].not_computed` 为布尔值 `true` 并配 `item.reason`，而 `charts.mjs:151` 执行 `text(item && item.not_computed, text(item && item.reason, ...))`，`text(true, fallback)` 返回字面量 **`"true"`** 彻底隐藏真正原因；同时合法的非纯数字文本影响（如 `"-4 months runway"`）因 `val === null` 落入 `isUncomputed || val === null`，在已计算的数值旁赫然显示 **`未重算` / `Not computed`**！

## 根因

- **Trigger**：`DecisionView` 的 `SensitivityTornado` 渲染 `brief.change` 敏感性列表（尤其是含不同单位的行或无具体数值阈值的行）。
- **Mechanism**：`surfaces/charts.mjs`（`SensitivityTornado`）在 SVG 中写死 `<line x1={168} ... stroke="var(--dsw-alias-state-error-primary)" strokeDasharray="3 2" />` 作为装饰性“阈值线”，未基于真实阈值计算；同时跨所有行共享单一无量纲 `maxAbs`，且右侧文本无条件拼接 `item.effect + ' ' + item.unit`。
- **Boundary**：所有行共享同一量纲（如全为 EUR）且有真实数值影响时，仍按绝对影响幅度清晰排序并渲染正负色条；`not_computed` 行继续展示原因文本不画虚假条形。
- **Falsifier**：传入 `[{ variable: 'Gross Margin', current: '60%', threshold: 'none', effect: '-15%', unit: '%' }, { variable: 'Starting Cash', current: '600000', threshold: '>= 500000', effect: '+120000', unit: 'EUR' }]` 渲染 `SensitivityTornado`：修复前两行均出现 `x1="168"` 红虚线、`-15%` 柱宽仅 `18` 且文案显示 `-15% %`；修复后不再绘制与数据无关的硬编码红线，不同量纲行不共用虚假比例尺，也不重复拼接单位。

## 复现

1. 用 Node 直接通过 ReactDOMServer 渲染 `packages/bizsim-pack/src/client/surfaces/charts.mjs` 导出的 `SensitivityTornado`：
   ```js
   React.createElement(SensitivityTornado, {
     t: k => k,
     change: [
       { variable: 'Gross Margin', current: '60%', threshold: 'none', effect: '-15%', unit: '%' },
       { variable: 'Starting Cash', current: '600000', threshold: '>= 500000', effect: '+120000', unit: 'EUR' },
     ],
   })
   ```
2. 观察输出 HTML：`Gross Margin`（`threshold: 'none'`）仍绘制 `<line x1="168" ... stroke="var(--dsw-alias-state-error-primary)" stroke-dasharray="3 2">`，柱宽仅 `18`（对比 `Starting Cash` `220`），且数值显示 `-15% %`。

## 本该红的检查

- **断言缺口**：`tests/contracts/cockpit-studio*.spec.mjs` 仅检查 `SensitivityTornado` 渲染出 `<svg>` 与排序，未检查红虚线语义真实性、异量纲行缩放及单位去重。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Decision Studio renders evidence visuals, provenance hover, and read-only What-If；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-560`, `BUG-564`, `BUG-565`, `BUG-569`, `BUG-572`
- 说明: 同属 Decision Studio / What-If / Process / Panelist 数据保真度与错误显式性修复簇（`fix-decision-studio-and-confidence-contracts`）。

## 修好判据

- 永久回归: tests/contracts/cockpit-charts-whatif.spec.mjs :: BUG-559: SensitivityTornado omits fabricated threshold line, groups bars by unit, avoids duplicate units, and formats boolean not_computed or prose effects cleanly

## 红绿证据

- 先红: AssertionError: Expected 2 to strictly equal 0 (fixed x1=168 line present; cross-unit bar squashed; -15% % duplicated; not_computed=true rendered as true)
- 后绿: tests/contracts/cockpit-charts-whatif.spec.mjs :: BUG-559 PASS (17/17 suite PASS)
- 变异: `pnpm backlog:prove-red BUG-559-sensitivity-tornado-fabricated-threshold-and-unit-distortion`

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
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/charts.mjs`
