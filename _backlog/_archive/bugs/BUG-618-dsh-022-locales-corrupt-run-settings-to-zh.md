---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-cockpit-locale-and-settings-sync
family: cockpit-022-locale-and-settings-sync
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-618-dsh-022-locales-corrupt-run-settings-to-zh RED then GREEN; archived with fix-cockpit-locale-and-settings-sync
---

# BUG-618: DSH 0.2.2 non-Chinese locales (ja/es/fr/de/ru/pt) overwrite _run-settings.json locale to zh

## 症状

在 DSH `0.2.2-rc.5` 新增的 6 种内置界面语言（`ja`、`es`、`fr`、`de`、`ru`、`pt`）下，DSH 的 `locale` 服务统一将它们配置为 `fallback: 'en'`（`vendor/dsh/packages/client/locale/src/client/index.ts:584`），因此 BizSim 驾驶舱界面全部按英文渲染。但当用户在这些非中文语言下打开设置或触发语言同步时，`settingsLocalePatch()` 反而把工作区 `_run-settings.json` 中的 `locale` 静默改写为 `'zh'`，导致用户读着英文/日文/欧洲语言界面，新建 H0 推演却产出中文报告。

违反 `openspec/specs/cockpit/projection/spec.md`「Run settings validate, serialize, persist per workspace, and resolve to posture」与 `openspec/specs/cockpit/ui/spec.md`「Every cockpit string is bilingual and key-complete」中界面语言与落盘 `locale` 一致的要求。

## 根因

`packages/bizsim-pack/src/client/settings-sync.mjs:36` 将 `settingsLocalePatch` 写死为 `var want = locale === 'en' ? 'en' : 'zh';`，仅把精确等于 `'en'` 的 locale 映射到 `'en'`，将 DSH `0.2.2` 新增的 `ja`、`es`、`fr`、`de`、`ru`、`pt`（以及 `en-US`）全部错误归入 `'zh'`，与 DSH `0.2.2` 对所有非中文语言的 `fallback: 'en'` 策略完全相悖。

- Boundary：`zh` 与 `zh-*`（如 `zh-CN`）以及缺省/空值仍须映射为 `'zh'`；`'en'`、`en-*` 以及 `ja`、`es`、`fr`、`de`、`ru`、`pt` 均须映射为 `'en'`。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在工作区 `_run-settings.json` 写入 `{"locale":"en","pace":"fast"}`；
2. 调用 `settingsLocalePatch(settings, 'ja')`（或在 DSH `0.2.2` 设置中将界面语言切到 `日本語` / `Español` / `Français`）；
3. 观察返回 `{ locale: 'zh', pace: 'fast' }` 并将磁盘 `_run-settings.json` 覆写为 `locale: "zh"`，而 UI 仍渲染为英文。

## 本该红的检查

`tests/contracts/cockpit-settings-client.spec.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts` 仅验证了 `'zh'` 与 `'en'` 两种 locale，未覆盖 DSH `0.2.2` 新增的 6 种内置语言（`ja`/`es`/`fr`/`de`/`ru`/`pt`）（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: DSH 0.2.2 多语言回退与工作区运行设置持久化必须保真，不得覆写既有设置或对缺失工作区误报读取失败
- 同组: BUG-619, BUG-620

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `settingsLocalePatch maps DSH 0.2.2 non-Chinese locales (ja/es/fr/de/ru/pt) to en instead of zh`
- Boundary：`zh`、`zh-CN`、空字符串与 `undefined` 仍映射为 `'zh'`；`'en'`、`en-US` 与 6 种新内置语言均映射为 `'en'`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="settingsLocalePatch maps DSH 0.2.2" tests/contracts/cockpit-settings-client.spec.mjs` -> FAIL (`AssertionError: locale=en-US must keep persisted en without overwriting to zh`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-settings-client.spec.mjs` -> PASS (38/38)
- 变异: `pnpm backlog:prove-red BUG-618-dsh-022-locales-corrupt-run-settings-to-zh`

```diff
diff --git a/packages/bizsim-pack/src/client/settings-sync.mjs b/packages/bizsim-pack/src/client/settings-sync.mjs
--- a/packages/bizsim-pack/src/client/settings-sync.mjs
+++ b/packages/bizsim-pack/src/client/settings-sync.mjs
@@ -33,8 +33,7 @@ export function settingsForSave(draft, persisted) {
 
 export function settingsLocalePatch(settings, locale) {
   if (!settings) return null;
-  var rawLocale = typeof locale === 'string' ? locale.trim() : '';
-  var want = (!rawLocale || /^zh(?:-|$)/i.test(rawLocale)) ? 'zh' : 'en';
+  var want = locale === 'en' ? 'en' : 'zh';
   if (settings.locale === want) return null;
   var next = {};
   for (var key in settings) {
```

## 修复关联

- change: `fix-cockpit-locale-and-settings-sync`
- files: `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-settings-client.spec.mjs`
