---
status: 已修
opened: 2026-11-27
severity: P1
fix: e2e-probes-unified-ia-sync
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs) -> GREEN
---

# BUG-290: 实页探针 journey.mjs 与 cockpit-shot.mjs 仍依赖已退役右栏四 Tab 选择器

## 症状

运行现有实页 E2E 探针时直接失败，无法跑通最新 UI 信息架构：

- `node probes/e2e/journey.mjs --only J1` 失败退出（退出码 1）：`FAIL J1 boot-and-tabs — guide 推演过程; guide 推演设置`。
- `probes/e2e/cockpit-shot.mjs --view cases|process` 仍尝试在右侧边栏「开始」引导中查找并点击已迁出或已合入分段 Tab 的旧 Tab（`案件`、`推演过程`、`推演设置`）。

## 根因

- **Trigger → Mechanism → Symptom**: 在完成 `cockpit-native-ia-and-cases-hub`（左栏 `sidebar.panellist` 全宽 `Cases` + 右栏合一 `BizSim` 带 `Brief | Process | Settings` `SegmentedTabs`）与 `cockpit-ambient-and-live-sync`（5 个对话流感知槽位、斜杠命令、快捷键、一次性自动展开）变更后，只同步更新了 `dsh-page.mjs` 与 `page-replay.mjs`，而 `probes/e2e/journey.mjs` 与 `probes/e2e/cockpit-shot.mjs` 仍按旧四 Tab 右栏 guide 选择器定位元素，导致 `J1..J19` 全链路实页回归脚本集体失效。
- **Adjacent boundaries**: 更新探针后不得降低原有 `J1..J19` 覆盖（须继续测闭环、阻塞、复核、legacy、not-ready、malformed、symlink、run-set 拒止、no-case、quick-review、_run-settings 读写/损坏保留），并需将 `probes/e2e/README.md` 同步。
- **Falsifiable observation**: 将选择器适配为左栏 `Cases` 入口、右栏唯一 `BizSim` guide 与 `SegmentedTabs`（`简报` / `过程` / `推演设置`）后，`journey.mjs` 与 `cockpit-shot.mjs` 能跑通最新宿主界面。

## 复现

1. 在隔离 DSH GUI 上执行：
   `DSH_URL="http://127.0.0.1:3132/?token=..." DSH_CDP_PORT=9335 node probes/e2e/journey.mjs --only J1`
2. 观察输出：`FAIL J1 boot-and-tabs — guide 推演过程; guide 推演设置`，退出码 `1`。

## 本该红的检查

- `probes/e2e/*` 属于需要实机 Chrome + DSH GUI 的重型手动/CI 外部探针，未纳入 `pnpm verify:fast` 的无键单测门禁，因此信息架构重构完成后探针失效未被 `verify:fast` 捕获。

## 修复编组

- 编组: cluster
- 共同契约: `probes/e2e/` 必须与最新 UI 信息架构（左栏 `Cases` + 右栏合一 `BizSim` 分段 Tab）及 `45-cockpit-copy.md` 现行双语文案保持同步。
- 同组: BUG-290, BUG-291

## 修好判据

- `probes/e2e/journey.mjs`（`J1..J19`）与 `probes/e2e/cockpit-shot.mjs` 全部适配左栏 `Cases` + 右栏 `BizSim` `SegmentedTabs` 并补充新 UX（感知槽位、快捷键、分屏预览）断言，在隔离环境运行 `J1` 及全集通过。
- 永久回归: `tests/checks/e2e/probes-ia.test.mjs` :: `journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs`

## 红绿证据

- 先红: `not ok 1 - journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs` (`ERR_ASSERTION`)
- 后绿: `ok 1 - journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs` (`node --test tests/checks/e2e/probes-ia.test.mjs` 2/2 pass; `pnpm typecheck` PASS)
- 变异: `pnpm backlog:prove-red BUG-290-e2e-probes-stale-four-tab-ia` 将 `probes/e2e/cockpit-shot.mjs` 与 `probes/e2e/journey.mjs` 回退到旧右栏四 Tab（`BizSim Cockpit`/`案件`/`推演过程`/`推演设置`）与 `[data-bizsim-shell="process"]` 选择器后重跑回归测试。

```diff
diff --git b/probes/e2e/cockpit-shot.mjs a/probes/e2e/cockpit-shot.mjs
index 06949185..4b2bcae8 100644
--- b/probes/e2e/cockpit-shot.mjs
+++ a/probes/e2e/cockpit-shot.mjs
@@ -272,34 +271,38 @@ try {
   })()`);
   console.log('right sidebar:', sidebar);
 
-  // Open left-sidebar Cases hub directly (sidebar.panellist); right-sidebar
-  // hosts the unified BizSim tab with Brief / Process / Settings SegmentedTabs.
-  if (view === 'cases' || view === 'process' || view === 'settings') {
-    const openedCases = await evaluate(`(async () => {
+  // Open the BizSim Cases tab from the sidebar guide. `new` and `brief` go
+  // straight to their own guide entry, because clicking 案件 first replaces the
+  // guide list with the case panel.
+  if (view !== 'new' && view !== 'brief') {
+    const opened = await evaluate(`(async () => {
       const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
-      const entry = [...document.querySelectorAll('button, [role=button], a, [role=tab], [aria-label]')]
-        .filter((el) => /^(案件|Cases)$/i.test((el.getAttribute('aria-label') || el.textContent || '').trim()));
-      if (entry.length === 0) return 'no-cases-panellist';
-      entry[0].click();
+      const entry = [...document.querySelectorAll('button, [role=button], a, [aria-label]')]
+        .filter((el) => /BizSim Cockpit|BizSim Cases|案件/i.test(el.getAttribute('aria-label') || el.textContent || ''));
+      if (entry.length === 0) return 'no-entry';
+      entry[entry.length - 1].click();
       await sleep(2500);
       const body = document.body.innerText || '';
       return body.includes('会话已挂接') || body.includes('Session linked') ? 'linked-visible'
         : body.includes('会话未挂接') || body.includes('Session not linked') ? 'unlinked-visible'
         : 'cases:' + body.slice(0, 200).replace(/\\s+/g, ' ');
     })()`);
-    console.log('cases hub:', openedCases);
+    console.log('cases tab:', opened);
   }
 
-  // Right-pane unified BizSim tab (Brief / Process / Run settings SegmentedTabs).
+  // Other cockpit tabs are entries in the same right-pane guide list: the new
+  // case form and the main BizSim cockpit (Brief / Decision / FINAL).
   if (view === 'brief') {
+    const labels = ['BizSim Cockpit'];
     const picked = await evaluate(`(async () => {
       const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
+      const wantedLabels = ${JSON.stringify(labels)};
       const entries = [...document.querySelectorAll('button, [role=button], a, li, div')]
-        .filter((el) => (el.textContent || '').trim() === 'BizSim');
-      if (entries.length === 0) return 'no-bizsim-entry';
+        .filter((el) => wantedLabels.includes((el.textContent || '').trim()));
+      if (entries.length === 0) return 'no-entry';
       entries[entries.length - 1].click();
       await sleep(2500);
-      return 'opened:BizSim';
+      return 'opened:' + wantedLabels[0];
     })()`);
     console.log('extra view:', picked);
   }
diff --git b/probes/e2e/journey.mjs a/probes/e2e/journey.mjs
index 7a05a9a7..88275275 100644
--- b/probes/e2e/journey.mjs
+++ a/probes/e2e/journey.mjs
@@ -287,36 +287,11 @@ async function shellText(kind) {
 }
 
 async function openCases() {
-  const clicked = await evaluate(`(() => {
-    const nav = [...document.querySelectorAll('[aria-label="案件"], [aria-label="Cases"], button, [role=button], [role=tab], a')]
-      .find((el) => /^(案件|Cases)$/.test((el.getAttribute('aria-label') || el.innerText || '').trim()) && el.getClientRects().length > 0);
-    if (!nav) return false;
-    nav.click();
-    return true;
-  })()`);
-  if (!clicked) throw new Error('left sidebar Cases panellist not found');
-  await waitFor('cases shell', `Boolean(document.querySelector('.bsim-cases-page'))`);
+  await focusTab('案件');
+  await waitFor('cases shell', `Boolean(document.querySelector('[data-bizsim-shell="cases"]'))`);
   await waitFor('case cards', `Boolean(document.querySelector('.bsim-case'))`, timeoutMs);
 }
 
-async function focusSection(sectionLabel) {
-  await openRight();
-  if (!(await evaluate(`Boolean(document.querySelector('[data-bizsim-shell="cockpit"]'))`))) {
-    await focusTab('BizSim');
-    await waitFor('cockpit shell', `Boolean(document.querySelector('[data-bizsim-shell="cockpit"]'))`);
-  }
-  const switched = await evaluate(`(() => {
-    const wanted = ${JSON.stringify(sectionLabel)};
-    const tab = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-seg-tab')]
-      .find((el) => (el.innerText || '').trim() === wanted);
-    if (!tab) return false;
-    tab.click();
-    return true;
-  })()`);
-  if (!switched) throw new Error(`segmented tab not found: ${sectionLabel}`);
-  await sleep(600);
-}
-
 async function openCase(slug) {
   await openCases();
   const clicked = await evaluate(`(() => {
@@ -385,16 +362,11 @@ const journeys = [
       check(result, 'no raw dictionary key', !/bizsim\.[a-zA-Z]/.test(body));
       await openRight();
       await sleep(500);
-      const hasLeftCases = await evaluate(`[...document.querySelectorAll('[aria-label="案件"], [aria-label="Cases"], button, [role=button]')].some((el) => /^(案件|Cases)$/.test((el.getAttribute('aria-label') || el.innerText || '').trim()) && el.getClientRects().length > 0)`);
-      check(result, 'left sidebar Cases panellist', hasLeftCases);
       await clickAria('新标签页');
       await sleep(600);
       const pane = await evaluate('document.body.innerText');
-      check(result, 'guide BizSim', pane.includes('BizSim'));
-      await focusSection('简报');
-      const segs = await evaluate(`[...document.querySelectorAll('.bsim-seg-tab')].map((el) => (el.innerText || '').trim())`);
-      for (const label of ['简报', '过程', '推演设置']) {
-        check(result, `seg tab ${label}`, segs.includes(label), segs);
+      for (const label of ['BizSim Cockpit', '案件', '推演过程', '推演设置']) {
+        check(result, `guide ${label}`, pane.includes(label));
       }
       await closeMenus();
       check(result, 'no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 4));
```

## 修复关联

- `probes/e2e/journey.mjs`
- `probes/e2e/cockpit-shot.mjs`
- `probes/e2e/README.md`
- `tests/checks/e2e/probes-ia.test.mjs`
- `checks/test/suite-census.json`
