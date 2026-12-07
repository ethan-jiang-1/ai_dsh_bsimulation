---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-cockpit-locale-and-settings-sync
family: cockpit-022-locale-and-settings-sync
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-620-settings-labels-misreport-no-workspace-as-unread-error RED then GREEN; archived with fix-cockpit-locale-and-settings-sync
---

# BUG-620: settingsEntryLabel and heroPaceLabel misreport missing workspace (no-workspace) as unread error

## 症状

当会话尚未绑定工作区（`workspace === ''`）时，`useSettings('')` 返回 `{ loading: false, settings: null, error: 'no-workspace' }`。此时：
1. 输入栏 `SettingsEntry` 的 `settingsEntryLabel(t, view)` 错误展示「设置 · 未读取」（`"Settings · Unread"`），仿佛后端读取 `_run-settings.json` 发生故障；
2. 空白 Hero 顶栏 `HeroOptionsEntry` 的 `heroPaceLabel(t, entry)` 同样错误展示「设置 · 未读取」，而非干净的「设置」（`"Settings"`）。

违反 `openspec/specs/cockpit/ui/spec.md` 与 `surfaces/settings.mjs` 顶栏注释显式声明的契约（「a missing workspace show the bare entry」）。

## 根因

`packages/bizsim-pack/src/client/surfaces/settings.mjs:23` 与 `packages/bizsim-pack/src/client/surfaces/settings.mjs:49` 对任意真值 `view.error` 无条件返回 `tr(t, 'settings.entryUnread', base)`，未区分真正的读盘失败与 `useSettings('')` 产出的 `'no-workspace'` 状态码（且 `settingsEntryLabel` 未显式在 `view.unavailable` 时提前返回 `base`）。

- Boundary：真正的网络/HTTP 500 读盘错误（`error !== 'no-workspace'`）仍须返回 `settings.entryUnread`；`unavailable === 'dsh-default-workspace'` 或 `error === 'no-workspace'` 须返回干净的 `settings.entry`；已有有效工作区加载中/已加载时维持现有节奏展示。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 用 `{ loading: false, settings: null, error: 'no-workspace' }` 调用 `settingsEntryLabel(t, view)` 与 `heroPaceLabel(t, view)`；
2. 观察两者均返回 `'设置 · 未读取'` / `'Settings · Unread'` 而非 `'设置'` / `'Settings'`。

## 本该红的检查

`tests/contracts/cockpit-settings-client.spec.mjs` 仅构造 `{ settings: null, error: null }` 测试缺失工作区，未传入 `useSettings('')` 实际产出的 `{ error: 'no-workspace' }` 快照（假定输入偏离真实运行时形状）。

## 修复编组

- 编组: cluster
- 共同契约: DSH 0.2.2 多语言回退与工作区运行设置持久化必须保真，不得覆写既有设置或对缺失工作区误报读取失败
- 同组: BUG-618, BUG-619

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `settingsEntryLabel and heroPaceLabel render bare settings entry on no-workspace instead of unread error`
- Boundary：真正读盘失败（如 `error: 'HTTP 500'`）仍显示 `settings.entryUnread`；正常已加载工作区仍显示当前节奏。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="settingsEntryLabel and heroPaceLabel render bare" tests/contracts/cockpit-settings-client.spec.mjs` -> FAIL (`AssertionError: '设置 · 未读取' !== '设置'`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-settings-client.spec.mjs` -> PASS (38/38)
- 变异: `pnpm backlog:prove-red BUG-620-settings-labels-misreport-no-workspace-as-unread-error`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/settings.mjs b/packages/bizsim-pack/src/client/surfaces/settings.mjs
--- a/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -18,10 +18,9 @@ import { fill, tr } from '../style.mjs';
     export function settingsEntryLabel(t, view) {
       var base = tr(t, 'settings.entry');
       if (!view) return base;
-      if (view.unavailable) return base;
       // A failed read outranks the empty snapshot: a first-load failure has no
       // settings object, and the entry must still say the file was not read.
-      if (view.error && view.error !== 'no-workspace') return tr(t, 'settings.entryUnread', base);
+      if (view.error) return tr(t, 'settings.entryUnread', base);
       if (!view.settings) return base;
       // H0 falls back to zh when the locale write never lands; the entry says so
       // instead of pretending the language will follow the interface.
@@ -46,7 +45,7 @@ import { fill, tr } from '../style.mjs';
 
     export function heroPaceLabel(t, entry) {
       var base = tr(t, 'settings.entry');
-      if (entry && (entry.unavailable || entry.error === 'no-workspace')) return base;
+      if (entry && entry.unavailable) return base;
       if (entry && entry.error) return tr(t, 'settings.entryUnread', base);
       if (entry && entry.localeError) return tr(t, 'settings.entryLocaleLost', base);
       if (entry && entry.saveError) return base;
```

## 修复关联

- change: `fix-cockpit-locale-and-settings-sync`
- files: `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-settings-client.spec.mjs`
