---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-cases-sidebar-and-hero-truthfulness
family: cockpit-022-cases-sidebar-and-hero-truthfulness
review: agent
reviewed: 2026-12-06
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-617-hero-options-pace-lies-on-error-or-unpersisted-custom RED then GREEN; archived with cockpit-ui-022-cases-sidebar-and-hero-truthfulness
---

# BUG-617: HeroOptionsEntry displays stale Auto or unpersisted custom pace when settings fail or are unavailable

## 症状

空白会话 Hero 顶栏右侧的 `HeroOptionsEntry` 设置按钮在三种边界态下向用户展示失实的「推演节奏」标签：
1. 当工作区为 DSH 默认工作区（`runView.unavailable === 'dsh-default-workspace'`，尚未切换到 BizSim 项目工作区，设置不可保存）时，仍显示「推演节奏：自动」（`"Pace: Auto"`），误导用户以为工作区设置已生效；
2. 当读取 `/bizsim/run-settings` 失败（`runView.error`）或语言写入失败（`runView.localeError`）时，仍显示「推演节奏：自动」，而非如实提示未读取/语言未记录；
3. 当用户在右侧 `SettingsTab` 点击「自定义」但尚未输入内容并保存（未落盘草稿 `settings.pace === 'custom', settings.pace_text === ''`）时，`HeroOptionsEntry` 回退读到未落盘的 `settingsEntry(cwd).settings.pace` 并误报「推演节奏：自定义」。

违反 `openspec/specs/cockpit/ui/spec.md` 与 `BUG-550`/`BUG-571` 建立的「未读取、不可用或未落盘草稿不得冒充已生效档位」如实展示契约。

## 根因

`packages/bizsim-pack/src/client/surfaces/quickstart.mjs` 中的 `HeroOptionsEntry` 直接拼装 `(runView.persisted || runView.settings).pace || settingsEntry(cwd).settings.pace || 'auto'`，完全绕过了 `surfaces/settings.mjs` 已验证的如实状态判定规则（`unavailable`、`error`、`localeError`、`saveError` 及空 `custom` 草稿回退 `persisted`）。

- Boundary：正常已加载或初始加载中的项目工作区仍显示「推演节奏：<当前已落盘档位>」（如「推演节奏：自动」/「推演节奏：快」），点击按钮仍正常打开右侧 `SettingsTab`；已有案件数 `casesCount > 0` 时「历史案件 (N) ↗」按钮不受影响。
- Checked rejected：`R-001`、`R-042`。

## 复现

在 `tests/contracts/dsh-whole-client.vitest.ts` 中分别以 (a) `dsh-default-workspace`（`unavailable`）、(b) `/bizsim/run-settings` 返回 500（`error`）、(c) 未落盘空 `custom` 草稿（`persisted.pace = 'fast'`，`settings.pace = 'custom', pace_text = ''`）渲染 `HeroOptionsEntry`，观察按钮仍误报「推演节奏：自动」或「推演节奏：自定义」。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 仅对非空白会话的 `SettingsEntry` 验证了 500 / 空 `custom` 草稿如实展示（`BUG-550/571`），未对 UX v7 新增的空白 Hero 入口 `HeroOptionsEntry` 施加同一契约断言（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 侧边栏悬停卡片、Cases Hub 筛选/键盘交互与 Hero 快捷设置在所有边界态必须如实反映当前业务语义且不泄露内部状态
- 同组: BUG-614

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `HeroOptionsEntry reports truthful settings state when workspace settings are unavailable, errored, or unpersisted custom`
- Boundary：正常项目工作区加载中/已就绪仍按 `intake.hero.pace` 展示已落盘档位，且点击可打开右侧设置面板；现有 `cockpit-intake-concierge.spec.mjs` 0 案件与 >=1 案件测试全绿。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "HeroOptionsEntry reports truthful settings"` -> FAIL (timed out waiting for unavailable workspace to drop fake `自动` pace)
- 后绿: `node checks/test/run-whole-client.mjs -t "HeroOptionsEntry reports truthful settings"` -> PASS (1/1); `node --test tests/contracts/cockpit-*.spec.mjs` -> PASS (267/267)
- 变异: `pnpm backlog:prove-red BUG-617-hero-options-pace-lies-on-error-or-unpersisted-custom`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -380,7 +380,10 @@ export function HeroOptionsEntry(props) {
 
   var groups = casesView && casesView.view && Array.isArray(casesView.view.rows) ? casesView.view.rows : [];
   var casesCount = groups.reduce(function (sum, g) { return sum + (Array.isArray(g && g.runs) ? g.runs.length : 0); }, 0);
-  var paceText = heroPaceLabel(t, runView, cwd);
+  var pace = (runView && (runView.persisted || runView.settings) && (runView.persisted || runView.settings).pace)
+    || ((settingsEntry(cwd) || {}).settings && settingsEntry(cwd).settings.pace)
+    || 'auto';
+  var paceLabel = tr(t, 'settings.pace.' + (pace === 'fast' || pace === 'medium' || pace === 'slow' || pace === 'custom' ? pace : 'auto'));
 
   return React.createElement('div', { className: 'bsim-hero-options' },
     casesCount > 0 && typeof props.onOpenCases === 'function'
@@ -389,24 +392,6 @@ export function HeroOptionsEntry(props) {
       : null,
     typeof props.onOpenSettings === 'function'
       ? React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: props.onOpenSettings },
-        paceText)
+        fill(tr(t, 'intake.hero.pace'), { pace: paceLabel }))
       : null);
 }
-
-function heroPaceLabel(t, view, cwd) {
-  var base = tr(t, 'settings.entry');
-  var entry = view || settingsEntry(cwd) || null;
-  if (entry && entry.unavailable) return base;
-  if (entry && entry.error) return tr(t, 'settings.entryUnread', base);
-  if (entry && entry.localeError) return tr(t, 'settings.entryLocaleLost', base);
-  if (entry && entry.saveError) return base;
-  var persisted = entry && entry.persisted !== undefined ? entry.persisted : (entry && entry.settings);
-  var pace = persisted && persisted.pace;
-  if (pace === 'custom' && String(persisted.pace_text || '').trim() === '') {
-    pace = 'auto';
-  }
-  if (pace !== 'fast' && pace !== 'medium' && pace !== 'slow' && pace !== 'custom') {
-    pace = 'auto';
-  }
-  return fill(tr(t, 'intake.hero.pace'), { pace: tr(t, 'settings.pace.' + pace) });
-}
```

## 修复关联

- change: `cockpit-ui-022-cases-sidebar-and-hero-truthfulness`
- files: `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
