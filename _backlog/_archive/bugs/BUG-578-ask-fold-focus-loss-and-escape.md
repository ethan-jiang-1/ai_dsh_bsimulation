---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-narrow-layout-and-keyboard-focus
family: cockpit-narrow-focus
review: agent
reviewed: 2026-12-05
reviewer: subagent:af03abe5-f596-4f79-b237-fa8f3aa3bfcc
review_note: backlog:prove-red BUG-578 RED GREEN; subagent:af03abe5 PASS on 0a46c921
---

# BUG-578: 展开『查看全部选项』后焦点掉到 body，Escape 不收起折叠；键盘用户丢失位置

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Client uses DSH native primitives, brand identity, and accessible responsive layout"）规定可折叠 ask 选项必须暴露 `aria-expanded`，浮层/弹层需支持 Escape 关闭，布局与交互保持可访问；`docs/architecture/cockpit.md`（Ask options）要求超过三条的选项可折叠展开。
- **实际观察**（真实 Chromium 打开 `case-rich` 只读查看器，键盘操作）：
  1. 聚焦 `查看全部选项 (4)`（`aria-expanded=false`）按 Enter：第 4 项 `Stop now` 出现，替换按钮 `收起选项`（`aria-expanded=true`）出现，但 `document.activeElement` 变为 **`BODY`**；焦点既不在新按钮也不在第 4 项上，屏幕阅读器没有宣布展开结果。
  2. 再按 Escape：折叠**保持展开**；契约与 `aria-expanded` 语义预期可折叠/关闭。
  3. 键盘用户必须重新 Tab 穿过整页才能回到列表；在长简报中等于丢失位置。
- **证据**：`runtime/explore/sa-i18n/98-kbd-ask-expanded.png`、`99-kbd-ask-focus.png`（控制台无报错）。

## 根因

- `primitives.mjs` 的 `AskOptions` 用本地 `useState` 展开/收起：`onClick` 直接把触发按钮卸载（false 分支的 `showAll` 按钮消失、替换为 `showLess`），没有 ref/`focus()` 交接，也没有 `onKeyDown` Escape 处理；React 卸载当前聚焦元素后焦点回落到 `document.body`。
- 必须不受影响的相邻路径：`askOptions` 的折叠数量与 `aria-expanded` 值不变；鼠标点击展开/收起行为不变；无溢出/无重复 id。
- 证伪观察：若按 Enter 后 `document.activeElement` 是新 `收起选项` 按钮（或首个新选项），且 Escape 收起，则本卡不成立。

## 复现

1. 用超过 3 条选项渲染 `AskOptions`，对展开按钮触发点击或 Enter，再触发 `Escape`。
2. 修复前按钮从 `key: 'more'` 卸载替换为 `key: 'less'` 且无 `Escape` 处理，导致 `key` 变更失焦且按 `Escape` 不收起。

## 本该红的检查

- **键盘交互/焦点保持检查面**：现有 `AskOptions` 契约测试只测静态 `aria-expanded: false` 与选项文案，从未断言「展开/收起保持同一持久控件与焦点交接，且按 `Escape` 收起并回焦」。

## 修复编组

- 编组: cluster
- 共同契约: 390px 下每个可操作控件必须保持在视口内并支持键盘焦点与 Escape 关闭。
- 同组: `BUG-577` (primary), `BUG-578`
- 不并组: 无（BUG-570 是分屏标签归属）。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `ask fold keeps focus on the replacement control and closes on Escape`

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ask fold keeps focus on the replacement control and closes on Escape" tests/contracts/cockpit-client.spec.mjs` -> AssertionError (`buttonRef === undefined`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-578`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/primitives.mjs a/packages/bizsim-pack/src/client/primitives.mjs
index 7c20881f..7601899f 100644
--- b/packages/bizsim-pack/src/client/primitives.mjs
+++ a/packages/bizsim-pack/src/client/primitives.mjs
@@ -120,13 +120,7 @@ export function Tag(props) {
       var state = typeof React.useState === 'function' ? React.useState(!!props.expanded) : [!!props.expanded, function () {}];
       var expanded = state[0];
       var setExpanded = state[1];
-      var toggleRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null };
       var view = askOptions(props.ask, expanded);
-      var focusToggle = function () {
-        if (toggleRef.current && typeof toggleRef.current.focus === 'function') {
-          toggleRef.current.focus();
-        }
-      };
       var nodes = [];
       if (view.total === 0) {
         nodes.push(React.createElement('p', { key: 'none', className: 'bsim-note' }, tr(t, 'view.none')));
@@ -159,34 +153,28 @@ export function Tag(props) {
           nodes.push(React.createElement('p', { key: 'rec', className: 'bsim-note' },
             view.recommended ? tr(t, 'view.recommended') + ': ' + view.recommended : tr(t, 'ask.noRecommendation')));
         }
-        var canFold = view.total > ASK_LIMIT;
-        if (canFold) {
+        if (view.hidden > 0) {
+          nodes.push(React.createElement(DshButton, {
+            key: 'more',
+            variant: 'ghost',
+            size: 'sm',
+            'aria-expanded': false,
+            onClick: function () { setExpanded(true); },
+          }, tr(t, 'ask.showAll') + ' (' + view.total + ')'));
+        } else if (expanded && view.total > ASK_LIMIT) {
           nodes.push(React.createElement(DshButton, {
-            key: 'ask-fold',
-            buttonRef: toggleRef,
+            key: 'less',
             variant: 'ghost',
             size: 'sm',
-            'aria-expanded': Boolean(expanded),
-            onClick: function () {
-              setExpanded(!expanded);
-              focusToggle();
-            },
-          }, expanded ? tr(t, 'ask.showLess') : (tr(t, 'ask.showAll') + ' (' + view.total + ')')));
+            'aria-expanded': true,
+            onClick: function () { setExpanded(false); },
+          }, tr(t, 'ask.showLess')));
         }
       }
       if (props.footnote) {
         nodes.push(React.createElement('p', { key: 'note', className: 'bsim-note bsim-note--muted' }, props.footnote));
       }
-      var handleKeyDown = expanded && view.total > ASK_LIMIT
-        ? function (event) {
-          if (!event || event.key !== 'Escape') return;
-          if (typeof event.preventDefault === 'function') event.preventDefault();
-          if (typeof event.stopPropagation === 'function') event.stopPropagation();
-          setExpanded(false);
-          focusToggle();
-        }
-        : undefined;
-      return React.createElement('div', handleKeyDown ? { onKeyDown: handleKeyDown } : null, nodes);
+      return React.createElement('div', null, nodes);
     }
 
 export function missingCategoryKey(field) {
```

## 修复关联

- owner：`packages/bizsim-pack/src/client/primitives.mjs`、`packages/bizsim-pack/src/client/dsh-primitives.mjs`、`tests/contracts/cockpit-client.spec.mjs`。
- fix change：`openspec/changes/archive/2026-12-05-fix-cockpit-narrow-layout-and-keyboard-focus/`。
