---
status: 已修
opened: 2026-11-27
severity: P2
fix: e2e-probes-unified-ia-sync
review: agent
reviewed: 2026-11-26
reviewer: agent
review_note: backlog:prove-red RED (not ok 2 - dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens) -> GREEN
---

# BUG-291: probes/e2e/dom-replay.mjs --locale en 断言旧文案 No go 导致失败

## 症状

运行英文无模型 DOM 回放探针 `node probes/e2e/dom-replay.mjs --locale en --out runtime/e2e/audit/wave1/dom-en.png` 失败退出（退出码 1）：`real DOM replay failed: {"exit":true,"screenshot":true,"doc":true,"run":true,"copy":false,...}`，虽然截图生成正确（实际渲染为 `No-go` 且 `296` 条字典无任何键泄露）。同时探针内嵌的 `THEME` 缺少 `--dsw-radius-*` 与深色主题完整语义变量，无法覆盖浅/深双色与其余 5 个表面检查。

## 根因

- **Trigger → Mechanism → Symptom**: `dictionaries-en.mjs` 已按最新双语文案规范使用连字符 `'No-go'`，而 `probes/e2e/dom-replay.mjs` 的 `checks.copy` 仍硬编码检查不含连字符的旧文案 `visible.includes('No go')`，导致英文 `dom-replay` 必败；此外该探针尚未同步 `Brief`/`Cases`/`Process`/`Ambient`/暗色主题回放能力。
- **Adjacent boundaries**: 修复 `--locale en` 文案检查与补充扩展矩阵后，`--locale zh` 现有检查与零字典键泄露校验必须继续保持严格有效。
- **Falsifiable observation**: 将断言改为匹配字典真实值 `'No-go'` 后，`node probes/e2e/dom-replay.mjs --locale en` 立即返回 `ok: true`（退出码 `0`）。

## 复现

```sh
node probes/e2e/dom-replay.mjs --locale en --out runtime/e2e/audit/wave1/dom-en.png
```
实测输出报错退出 `1`，`checks.copy: false`。

## 本该红的检查

- `pnpm verify:fast` 只在部分默认路径跑 `dom-replay.mjs --locale zh`，未将 `--locale en` 纳入默认必跑检查，致使英文文案微调后探针失同步。

## 修复编组

- 编组: cluster
- 共同契约: `probes/e2e/` 必须与最新 UI 信息架构（左栏 `Cases` + 右栏合一 `BizSim` 分段 Tab）及 `45-cockpit-copy.md` 现行双语文案保持同步。
- 同组: BUG-290, BUG-291

## 修好判据

- `node probes/e2e/dom-replay.mjs --locale zh` 与 `node probes/e2e/dom-replay.mjs --locale en` 均零报错通过（退出码 `0`），并具备覆盖新面板与深浅双色的回放检查。
- 永久回归: `tests/checks/e2e/probes-ia.test.mjs` :: `dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens`

## 红绿证据

- 先红: `not ok 2 - dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens` (`ERR_ASSERTION`)
- 后绿: `ok 2 - dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens` (`node --test tests/checks/e2e/probes-ia.test.mjs` 2/2 pass; `dom-replay --locale zh`, `dom-replay --locale en`, and `dom-replay --locale en --dark` all `ok: true`)
- 变异: `pnpm backlog:prove-red BUG-291-dom-replay-en-stale-nogo-copy` 将 `probes/e2e/dom-replay.mjs` 的 `No-go` 检查、radius/surface token 与深色主题切换回退到旧实现后重跑回归测试。

```diff
diff --git b/probes/e2e/dom-replay.mjs a/probes/e2e/dom-replay.mjs
index 379fde23..4afb43ae 100644
--- b/probes/e2e/dom-replay.mjs
+++ a/probes/e2e/dom-replay.mjs
@@ -27,7 +27,6 @@ const flag = (name, fallback) => {
 const out = path.resolve(flag('--out', 'runtime/e2e/dom/replay.png'));
 const timeoutMs = Number(flag('--timeout-ms', '60000'));
 const active = flag('--locale', 'zh');
-const dark = process.argv.includes('--dark');
 if (!['zh', 'en'].includes(active)) throw new Error(`--locale must be zh or en, got ${active}`);
 // The clock starts here, before the client is loaded and before Chrome is
 // spawned. Both report stamps used to be adjacent `new Date()` calls at write
@@ -100,68 +99,22 @@ function registeredDictionaries(client) {
  * every token the surface CSS reads so the screenshot exercises product rules,
  * not a test-only table override.
  */
-function themeCss(isDark) {
-  return isDark
-    ? `
+const THEME = `
 :root {
-  color-scheme: dark;
-  --dsw-alias-bg-base: #14161a;
-  --dsw-alias-bg-layer-1: #181b20;
-  --dsw-alias-bg-layer-2: #22262e;
-  --dsw-alias-bg-module-platform: #1b1e24;
-  --dsw-elevation-panel: #1f232b;
-  --dsw-alias-fg: #f1f3f5;
-  --dsw-alias-label-primary: #f1f3f5;
-  --dsw-alias-label-secondary: #b8c0cc;
-  --dsw-alias-label-tertiary: #8c96a6;
-  --dsw-alias-label-shimmer: #2a2f3a;
-  --dsw-alias-border-l1: #2a2f3a;
-  --dsw-alias-border-l2: #363c48;
-  --dsw-alias-border-l3: #4b5363;
-  --dsw-alias-brand-primary: #6690ff;
-  --dsw-alias-link: #6690ff;
-  --dsw-alias-interactive-bg-hover: #252a34;
-  --dsw-alias-state-business-primary: #6690ff;
-  --dsw-alias-state-business-tertiary: #1e2a45;
-  --dsw-alias-state-success-primary: #34c77b;
-  --dsw-alias-state-success-secondary: #153123;
-  --dsw-alias-state-success-tertiary: #1e4230;
-  --dsw-alias-state-warn-primary: #f0a63a;
-  --dsw-alias-state-warn-label: #f5b95b;
-  --dsw-alias-state-warn-secondary: #332512;
-  --dsw-alias-state-warn-tertiary: #423015;
-  --dsw-alias-state-error-primary: #ff6b6b;
-  --dsw-alias-state-error-secondary: #381b1e;
-  --dsw-alias-state-error-tertiary: #4a2226;
-  --dsw-radius-xs: 4px;
-  --dsw-radius-sm: 6px;
-  --dsw-radius-md: 8px;
-  --dsw-radius-lg: 12px;
-  --dsw-radius-full: 9999px;
-}
-body { margin: 0; background: #14161a; color: #f1f3f5; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
-`
-    : `
-:root {
-  color-scheme: light;
   --dsw-alias-bg-base: #fff;
   --dsw-alias-bg-layer-1: #fff;
   --dsw-alias-bg-layer-2: #f5f5f5;
-  --dsw-alias-bg-module-platform: #fafafa;
-  --dsw-elevation-panel: #fff;
   --dsw-alias-fg: #111;
   --dsw-alias-label-primary: #111;
   --dsw-alias-label-secondary: #444;
   --dsw-alias-label-tertiary: #666;
+  --dsw-alias-label-error: #a12828;
   --dsw-alias-label-shimmer: #e6e6e6;
   --dsw-alias-border-l1: #e2e2e2;
   --dsw-alias-border-l2: #ddd;
   --dsw-alias-border-l3: #bbb;
   --dsw-alias-brand-primary: #3b6cf0;
-  --dsw-alias-link: #3b6cf0;
   --dsw-alias-interactive-bg-hover: #f2f4f8;
-  --dsw-alias-state-business-primary: #3b6cf0;
-  --dsw-alias-state-business-tertiary: #eef3fe;
   --dsw-alias-state-success-primary: #176b3a;
   --dsw-alias-state-success-secondary: #e8f5ed;
   --dsw-alias-state-success-tertiary: #9fceb3;
@@ -172,16 +125,9 @@ body { margin: 0; background: #14161a; color: #f1f3f5; font-family: system-ui, -
   --dsw-alias-state-error-primary: #a12828;
   --dsw-alias-state-error-secondary: #fdecec;
   --dsw-alias-state-error-tertiary: #efb3b3;
-  --dsw-radius-xs: 4px;
-  --dsw-radius-sm: 6px;
-  --dsw-radius-md: 8px;
-  --dsw-radius-lg: 12px;
-  --dsw-radius-full: 9999px;
 }
 body { margin: 0; background: #fff; color: #111; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
 `;
-}
-const THEME = themeCss(dark);
 
 /** The UMD build of a React package, so the page mounts real React in Chrome. */
 function umdSource(prefix, file) {
@@ -373,7 +319,7 @@ function run() {
     run: dom.includes('case-fixture'),
     copy: active === 'zh'
       ? visible.includes('不进入') && visible.includes('决策')
-      : visible.includes('No-go') && visible.includes('Decision'),
+      : visible.includes('No go') && visible.includes('Decision'),
     noLeakedKey: leaked.length === 0,
     relativeTime: !visible.includes('2026-10-28T00:00:00.000Z'),
     noUndefined: !/undefined|\[object Object\]/.test(dom),
```

## 修复关联

- `probes/e2e/dom-replay.mjs`
- `tests/checks/e2e/probes-ia.test.mjs`
- `checks/test/suite-census.json`
