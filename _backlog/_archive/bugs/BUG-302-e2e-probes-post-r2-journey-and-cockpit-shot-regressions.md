---
status: 已修
opened: 2026-11-27
severity: P1
fix: e2e-probes-post-r2-alignment
review: agent
reviewed: 2026-11-27
reviewer: subagent:0d3f4b7b-177d-40d5-85c4-0e2bee0ecb01
review_note: backlog:prove-red RED->GREEN; live Chrome dsh-page 9/9, journey 19/19, and cockpit-shot 4/4 + negative exit 1 verified; subagent review findings resolved
---

# BUG-302: E2E 探针 journey (J4/J5/J9/J13) 与 cockpit-shot 在 HEAD 契约漂移或静默假绿

## 症状

在 `HEAD` 对正式 E2E 探针执行完整验证时，`probes/e2e/journey.mjs` 与 `probes/e2e/cockpit-shot.mjs` 存在多处探针回归或静默假绿问题：

1. `journey.mjs` `J4 (blocked-brief)` 与 `J5 (reviewed-hitl)` 失败：`no answer control` 断言 `[data-bizsim-shell="cockpit"] .bsim-doc button` 数量为 `0`，但在最新 UI 中 `EvidenceFooter` 会在 `.bsim-doc` 内渲染 `BASIS.md` / `SCENARIOS.md` / `ASSESSMENT.md` / `PANEL.md` 按钮，恒定返回 `4`；
2. `journey.mjs` `J9 (final-containment)` 失败：仍断言符号链接 `deliverables/FINAL.md` 场景下 `FINAL link present`，而 `BUG-298` 修复后 `finalExists === false` 时已正确隐藏 `FinalLink`；
3. `journey.mjs` `J13 (settings-write)` 失败：`clickExact('快 — 半天～1 天，直接判断')` 使用 `(el.innerText || '').trim() === wanted` 精确等值匹配 `<label class="bsim-choice">`，与多 `<span>` + CSS 布局下的 `innerText` 格式不一致导致匹配返回 `false`；
4. `cockpit-shot.mjs --workspace runs/<slug> --view brief|process|settings|decision`：文件头注释示例传入 `runs/<slug>`，脚本却用 `path.basename(workspace)` 去匹配工作区名称（实际 DSH 工作区名是项目目录如 `W1 Probe Project` 而非 `case-rich`），导致 `workspace: no-item`、`right sidebar: no-toggle`、`extra view: no-bizsim-entry`，脚本却**退出码为 `0`**，把未选工作区的空白页当成 `brief.png` 证据输出。

## 根因

二轮修复（`BUG-298`、`BUG-300` 等）更新了产品 DOM 结构（`EvidenceFooter`、缺失/越权隐藏 `FinalLink`、`SettingsGroup` 选项标签布局），`probes/e2e/journey.mjs` 中的 `J4`/`J5`/`J9`/`J13` 未同步跟进；同时 `probes/e2e/cockpit-shot.mjs` 未将 `runs/<slug>` 解析回上层项目工作区路径，也没有在工作区选择或入口打开失败时设置非零退出码。

## 复现

```sh
# 1) 运行 journey（可见 J4/J5/J9/J13 失败）
node probes/e2e/journey.mjs --url "$GUI_URL" --cdp http://127.0.0.1:$CDP --workspace "$PROJECT" --out runtime/e2e/journey

# 2) 按文件头文档运行 cockpit-shot --view brief（可见输出 no-item / no-bizsim-entry 却退出 0）
node probes/e2e/cockpit-shot.mjs --workspace "$PROJECT/runs/case-rich" --dsh-home "$HOME" --view brief --out runtime/e2e/brief.png
```

实测证据：`runtime/e2e/audit-r3/wave1/journey/report.json`、`runtime/e2e/audit-r3/wave1/shots/brief.json` 与 `runtime/e2e/audit-r3/wave1/shots/brief.png`。

## 本该红的检查

`probes/e2e/journey.mjs` 与 `probes/e2e/cockpit-shot.mjs` 为浏览器探针，未纳入 `pnpm verify:fast` 无模型静态检查；`tests/checks/e2e/` 对新按钮选择器和 `cockpit-shot` 工作区解析与失败退出码缺少契约覆盖。

## 修复编组

- 编组: solo
- 共同契约: E2E 探针（`journey.mjs` 与 `cockpit-shot.mjs`）必须匹配当前客户端 DOM 与交互契约，并在找不到目标工作区或入口时显式失败而非退出 0。
- 同组: none

## 修好判据

- 永久回归: `tests/checks/e2e/probes-ia.test.mjs :: journey J4/J5/J9/J13 selectors and cockpit-shot run-path workspace resolution match HEAD`
- 真机验证: 实跑 `journey.mjs` 全绿、`cockpit-shot --view cases|brief|process|settings|decision` 真实截到目标页面

## 红绿证据

- 先红: `node --test tests/checks/e2e/probes-ia.test.mjs` -> fail 1/4 (`J4 excludes read-only .bsim-doc-actions evidence buttons when counting HITL answer controls`)
- 后绿: `node --test tests/checks/e2e/probes-ia.test.mjs && pnpm typecheck` -> 4/4 PASS + typecheck PASS
- 变异: `pnpm backlog:prove-red BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions`

```diff
diff --git b/probes/e2e/cockpit-shot.mjs a/probes/e2e/cockpit-shot.mjs
index 5b30882e..c4e7af19 100644
--- b/probes/e2e/cockpit-shot.mjs
+++ a/probes/e2e/cockpit-shot.mjs
@@ -194,8 +194,5 @@ try {
   console.log('step: navigated');
 
-  const isRunPath = path.basename(path.dirname(workspace)) === 'runs';
-  const projectWorkspace = isRunPath ? path.dirname(path.dirname(workspace)) : workspace;
-  const wanted = path.basename(projectWorkspace);
-  const wantedCase = path.basename(workspace);
+  const wanted = path.basename(workspace);
   for (let i = 0; i < 60; i += 1) {
     const ready = await evaluate(`Boolean(document.querySelector('button, [role=button]'))`);
@@ -236,7 +233,4 @@ try {
   })()`);
   console.log('workspace:', picked);
-  if (picked === 'no-picker' || picked.startsWith('no-item:')) {
-    throw new Error(`workspace picker failed (${wanted}): ${picked}`);
-  }
 
   // Close any open menu before looking for the tab.
@@ -271,5 +265,4 @@ try {
   // The right sidebar starts collapsed; its toggle is the only way to the tabs.
   const sidebar = await evaluate(`(async () => {
-    if (document.querySelector('[data-sidebar-right-tab], [data-bizsim-shell="cockpit"], [aria-label="收起右侧边栏"], [aria-label="Collapse right sidebar"]')) return 'already-open';
     const toggle = document.querySelector('[aria-label="打开右侧边栏"], [aria-label="Open right sidebar"]');
     if (!toggle) return 'no-toggle';
@@ -279,5 +272,4 @@ try {
   })()`);
   console.log('right sidebar:', sidebar);
-  if (sidebar === 'no-toggle') throw new Error('right sidebar toggle not found');
 
   // Open left-sidebar Cases hub directly (sidebar.panellist); right-sidebar
@@ -297,5 +289,4 @@ try {
     })()`);
     console.log('cases hub:', openedCases);
-    if (openedCases === 'no-cases-panellist') throw new Error('cases panellist entry not found');
   }
 
@@ -333,5 +324,4 @@ try {
     })()`);
     console.log('extra view:', picked);
-    if (picked === 'no-bizsim-entry') throw new Error('BizSim right-sidebar entry not found');
   }
 
@@ -379,5 +369,4 @@ try {
     })()`);
     console.log('decision view:', opened);
-    if (opened.startsWith('no-decision-tab:')) throw new Error(`Decision tab not found: ${opened}`);
   }
 
@@ -393,5 +382,5 @@ try {
     const openedRow = await evaluate(`(async () => {
       const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
-      const wanted = ${JSON.stringify(wantedCase)};
+      const wanted = ${JSON.stringify(path.basename(workspace))};
       const cards = [...document.querySelectorAll('.bsim-case')]
         .filter((el) => (el.textContent || '').includes(wanted));
@@ -462,7 +451,4 @@ try {
     }
     console.log('section view:', detail);
-    if (detail === 'no-case-row' || detail === 'no-open-button' || detail.startsWith('no-seg-tab:')) {
-      throw new Error(`section view ${view} failed: ${detail}`);
-    }
   }
 
@@ -475,5 +461,5 @@ try {
   const seen = JSON.parse(visible);
   const report = {
-    workspace: wantedCase,
+    workspace: path.basename(workspace),
     view,
     width,
diff --git b/probes/e2e/journey.mjs a/probes/e2e/journey.mjs
index 89975491..83e67b01 100644
--- b/probes/e2e/journey.mjs
+++ a/probes/e2e/journey.mjs
@@ -499,5 +499,5 @@ const journeys = [
       check(result, 'retry cap named', text.includes('retry cap exhausted'));
       check(result, 'verdict not passing', text.includes('验证 未通过'));
-      const controls = await evaluate(`[...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-doc button')].filter((b) => !b.closest('.bsim-doc-actions') && !b.classList.contains('bsim-link') && !b.hasAttribute('aria-expanded')).length`);
+      const controls = await evaluate(`document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-doc button').length`);
       check(result, 'no answer control', controls === 0, controls);
     },
@@ -509,5 +509,5 @@ const journeys = [
       const text = await openCase('case-c2-e2e');
       check(result, 'review_route is pending', text.includes('待你决定：路线选择'), text.slice(-200));
-      const controls = await evaluate(`[...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-doc button')].filter((b) => !b.closest('.bsim-doc-actions') && !b.classList.contains('bsim-link') && !b.hasAttribute('aria-expanded')).length`);
+      const controls = await evaluate(`document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-doc button').length`);
       check(result, 'no answer control', controls === 0, controls);
     },
@@ -555,8 +555,10 @@ const journeys = [
       check(result, 'symlink case opens', text.includes('case-symlink'), text.slice(0, 80));
       const href = await finalHref();
-      check(result, 'symlink FINAL link omitted', !href, href);
-      const response = await fetchRoute('/bizsim/final?run=' + encodeURIComponent(path.join(workspace, 'runs', 'case-symlink')));
-      check(result, 'symlink refused', response.status === 400, response.status);
-      check(result, 'symlink-final code', response.body.includes('symlink-final'), response.body.slice(0, 120));
+      check(result, 'FINAL link present', Boolean(href));
+      if (href) {
+        const response = await fetchRoute(href);
+        check(result, 'symlink refused', response.status === 400, response.status);
+        check(result, 'symlink-final code', response.body.includes('symlink-final'), response.body.slice(0, 120));
+      }
       await focusSection('过程');
       await waitFor('process rail', `Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-rail'))`);
@@ -640,13 +642,5 @@ const journeys = [
         await focusSection('推演设置');
         await sleep(500);
-        const clicked = await evaluate(`(() => {
-          const want = ${JSON.stringify(target.label)}.replace(/\\s+/g, ' ').trim();
-          const row = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] label.bsim-choice')]
-            .find((el) => el.querySelector('input[name="pace"]') && (el.textContent || '').replace(/\\s+/g, ' ').trim() === want);
-          const input = row?.querySelector('input[name="pace"]') ?? null;
-          if (!row || !input) return false;
-          input.click();
-          return true;
-        })()`);
+        const clicked = await clickExact(target.label);
         check(result, 'pace option clicked', clicked);
         await sleep(1200);
```

## 修复关联

- `probes/e2e/journey.mjs`
- `probes/e2e/cockpit-shot.mjs`
- `tests/checks/e2e/probes-ia.test.mjs`
