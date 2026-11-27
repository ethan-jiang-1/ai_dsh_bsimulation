---
status: 已修
opened: 2026-11-27
severity: P1
fix: e2e-probes-head-live-alignment
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED -> GREEN + live Chrome dsh-page (ok:true) and cockpit-shot --view process --dark (process-open) verified
---

# BUG-300: 正式探针 dsh-page.mjs、journey.mjs(J1/J2) 与 cockpit-shot.mjs(--view process) 在 HEAD 上失败

## 症状

在二轮验收中直接运行仓库当前 `HEAD` 自带的全部正式实页 E2E 探针时，三条核心探针均失败：

1. **`DSH_BIN="$(whence -p dsh)" node probes/e2e/dsh-page.mjs`** 退出码 `1`：
   `error: "the pane add-tab button (data-dockkit-add-tab) was not found; the BizSim guide entry is unreachable"`。
   原因是 `cecdb431` 让 `CaseProgressDock` 共享 `useOneShotAutoOpen`，在 `--new-session --bind-recent` 后自动把 `BizSim` 标签与 `开始` 标签一同开出，DSH 宿主（`TabPanel.tsx` `canAddTab`）因此在标签栏隐藏 `+` (`[data-dockkit-add-tab]`) 按钮。
2. **`node probes/e2e/journey.mjs` (`J1` / `J2`)** 失败：
   - `J1`: `focusSection('简报') -> focusTab('BizSim')` 调用 `clickExact('BizSim')`，误匹配左上角品牌文本 `'BizSim'`，而不是右侧 Start 引导卡 `'BizSim Cockpit'`，随后在 `waitFor('cockpit shell')` 超时 `15000ms`；
   - `J2`: `shellText('cases')` 查询 `[data-bizsim-shell="cases"]`，但 `Cases` 面板根节点 `<section class="bsim-cases-page">` 从未带该属性，导致明明页面可见 `待你决定` / `进行中` / `已关闭`，`J2` 却全判未找到；
   - （同时 `J3..J10` 等还受产品 `BUG-294` 阻塞。）
3. **`node probes/e2e/cockpit-shot.mjs --view process --dark`** 失败：
   控制台输出 `section view: no-seg-tab:process`，因为探针点完左侧 `Cases` 后停在全宽 `Cases` 页面并未点开右侧栏 `BizSim Cockpit` 面板就去点 `.bsim-seg-tab`。

## 根因

- **Trigger → Mechanism → Symptom**: `9d145981` 修复 `BUG-290` 时主要依赖静态 AST/文本检查与部分局部执行，未端到端整套实跑 `dsh-page.mjs`、`journey.mjs J1..J19` 与 `cockpit-shot.mjs --view process`；加之同批合入 `cecdb431`（`BUG-281`）改变了右侧栏初始已开标签组合，暴露了 `page-replay.mjs` 对 `[data-dockkit-add-tab]`、`journey.mjs` 对 `'BizSim'` / `[data-bizsim-shell="cases"]` 以及 `cockpit-shot.mjs` 对视图跳转的前提假设失准。
- **Adjacent boundaries**: 探针适配不得降低原本覆盖的任何真实门禁检查：必须同时支持「已有 `开始` 标签直接点击切换」与「需点 `+` 打开引导」两种宿主标签状态，且须验证 `Cases` 真实 `.bsim-cases-page` 容器而非靠兜底 `document.body`。
- **Falsifiable observation**: 运行 `dsh-page.mjs`、带有效活跃会话或修复 `BUG-294` 后的 `journey.mjs` `J1..J19`、以及 `cockpit-shot.mjs --view cases|process|settings` 均返回真实截图与退出码 `0`。

## 复现

```sh
DSH_BIN="$(whence -p dsh)" node probes/e2e/dsh-page.mjs --out runtime/e2e/audit-r2/wave1/dsh-page/replay.png
node probes/e2e/journey.mjs --url "$GUI_URL" --cdp http://127.0.0.1:9372 --workspace "$PROJECT" --only J1,J2
node probes/e2e/cockpit-shot.mjs --workspace "$RUN" --view process --dark --out runtime/e2e/audit-r2/wave1/shots/process-dark.png
```
实测结果证据：`runtime/e2e/audit-r2/wave1/dsh-page/report.json`、`runtime/e2e/audit-r2/wave1/journey/report.json`、`runtime/e2e/audit-r2/wave1/wave1-summary.json`。

## 本该红的检查

- `probes/e2e/` 探针仅由人工或重型端到端流程按需跑，`pnpm verify:fast` 与 `tests/checks/e2e/probes-ia.test.mjs` 只做静态选择器/文案匹配而不启真实 Chrome + DSH，因而上述 3 个运行期选择器错配未能自动拦截。

## 修复编组

- 编组: solo
- 不并组: 属于 `probes/e2e/` 测试探针自身与现行宿主 DOM 同步契约。

## 修好判据

- `DSH_BIN="$(whence -p dsh)" node probes/e2e/dsh-page.mjs`、`node probes/e2e/cockpit-shot.mjs --view cases|process|settings` 与 `journey.mjs`（至少 `J1`/`J2`/`J11`/`J16`/`J18` 不依赖产品阻塞用例及全套联调后 `J1..J19`）全部实机通过。
- 永久回归: `tests/checks/e2e/probes-ia.test.mjs` :: `e2e probes handle auto-opened right tabs, scoped BizSim focus, and .bsim-cases-page`

## 红绿证据

- 先红: `node --test --test-name-pattern "e2e probes handle auto-opened right tabs" tests/checks/e2e/probes-ia.test.mjs` -> AssertionError (`page-replay must not unconditionally fail when data-dockkit-add-tab is absent due to auto-opened right tabs`)
- 后绿: `node --test tests/checks/e2e/probes-ia.test.mjs` -> 3/3 pass
- 变异: `pnpm backlog:prove-red BUG-300-e2e-probes-head-regressions-dsh-page-journey-shot`（反向补丁见下）

```diff
diff --git b/probes/e2e/cockpit-shot.mjs a/probes/e2e/cockpit-shot.mjs
index c4e7af19..06949185 100644
--- b/probes/e2e/cockpit-shot.mjs
+++ a/probes/e2e/cockpit-shot.mjs
@@ -294,33 +294,12 @@ try {
   if (view === 'brief') {
     const picked = await evaluate(`(async () => {
       const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
-      const minLeft = window.innerWidth * 0.35;
-      const openBizsimRight = async () => {
-        if (document.querySelector('[data-bizsim-shell="cockpit"]')) return 'already-open';
-        const tab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
-          .find((el) => /^BizSim$/.test((el.textContent || '').trim()));
-        if (tab) { tab.click(); await sleep(1500); return 'opened:tab'; }
-        const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
-          .find((el) => /^(开始|Start)$/.test((el.textContent || '').trim()));
-        if (startTab) { startTab.click(); await sleep(600); }
-        else {
-          const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
-          if (addBtn) { addBtn.click(); await sleep(600); }
-        }
-        const entry = document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]')
-          || [...document.querySelectorAll('button, [role=button], [role=menuitem], [role=option], [role=treeitem]')]
-            .find((el) => {
-              const rect = el.getBoundingClientRect();
-              if (rect.width === 0 || rect.left <= minLeft) return false;
-              const firstLine = (el.innerText || '').trim().split('\\n')[0].trim();
-              return /^BizSim(?:\\s+Cockpit)?$/.test(firstLine);
-            });
-        if (!entry) return 'no-bizsim-entry';
-        entry.click();
-        await sleep(1800);
-        return 'opened:guide';
-      };
-      return openBizsimRight();
+      const entries = [...document.querySelectorAll('button, [role=button], a, li, div')]
+        .filter((el) => (el.textContent || '').trim() === 'BizSim');
+      if (entries.length === 0) return 'no-bizsim-entry';
+      entries[entries.length - 1].click();
+      await sleep(2500);
+      return 'opened:BizSim';
     })()`);
     console.log('extra view:', picked);
   }
@@ -379,7 +358,7 @@ try {
       await sleep(400);
     }
     const sectionPattern = view === 'settings' ? '推演设置|Run settings|Settings' : '过程|Process';
-    const openedRow = await evaluate(`(async () => {
+    const detail = await evaluate(`(async () => {
       const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
       const wanted = ${JSON.stringify(path.basename(workspace))};
       const cards = [...document.querySelectorAll('.bsim-case')]
@@ -389,66 +368,25 @@ try {
         .find((b) => /^(打开|Open)$/.test((b.textContent || '').trim()));
       if (!openBtn) return 'no-open-button';
       openBtn.click();
-      await sleep(2500);
-      return 'opened-case';
-    })()`);
-    let detail = openedRow;
-    if (openedRow === 'opened-case') {
-      detail = await evaluate(`(async () => {
-      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
+      await sleep(3000);
       const toggle = document.querySelector('[aria-label="打开右侧边栏"], [aria-label="Open right sidebar"]');
       if (toggle) {
         toggle.click();
-        await sleep(1000);
+        await sleep(1200);
       }
-      const minLeft = window.innerWidth * 0.35;
-      for (let attempt = 0; attempt < 4 && !document.querySelector('[data-bizsim-shell="cockpit"]'); attempt += 1) {
-        const bizsimTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
-          .find((el) => /^BizSim$/.test((el.textContent || '').trim()));
-        if (bizsimTab) {
-          bizsimTab.click();
-          await sleep(600);
-          continue;
-        }
-        const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
-          .find((el) => /^(开始|Start)$/.test((el.textContent || '').trim()));
-        if (startTab) {
-          startTab.click();
-          await sleep(400);
-        } else {
-          const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
-          if (addBtn) {
-            addBtn.click();
-            await sleep(400);
-          }
-        }
-        const guideEntry = document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]')
-          || [...document.querySelectorAll('button, [role=button], [role=menuitem], [role=option], [role=treeitem]')]
-            .find((el) => {
-              const rect = el.getBoundingClientRect();
-              if (rect.width === 0 || rect.left <= minLeft) return false;
-              const firstLine = (el.innerText || '').trim().split('\\n')[0].trim();
-              return /^BizSim(?:\\s+Cockpit)?$/.test(firstLine);
-            });
-        if (guideEntry) {
-          guideEntry.click();
-          await sleep(700);
-        } else {
-          await sleep(400);
-        }
+      const bizsimEntry = [...document.querySelectorAll('button, [role=button], a, li, div')]
+        .find((el) => (el.textContent || '').trim() === 'BizSim');
+      if (bizsimEntry && !document.querySelector('[data-bizsim-shell="cockpit"]')) {
+        bizsimEntry.click();
+        await sleep(1500);
       }
       const rx = new RegExp('^(' + ${JSON.stringify(sectionPattern)} + ')$');
-      let seg = null;
-      for (let attempt = 0; attempt < 4 && !seg; attempt += 1) {
-        seg = [...document.querySelectorAll('.bsim-segmented [role="tab"], .bsim-seg-tab')].find((el) => rx.test((el.textContent || '').trim()));
-        if (!seg) await sleep(400);
-      }
+      const seg = [...document.querySelectorAll('.bsim-seg-tab')].find((el) => rx.test((el.textContent || '').trim()));
       if (!seg) return 'no-seg-tab:' + ${JSON.stringify(view)};
       seg.click();
-      await sleep(1500);
+      await sleep(2000);
       return ${JSON.stringify(view)} + '-open';
-      })()`);
-    }
+    })()`);
     console.log('section view:', detail);
   }
 
diff --git b/probes/e2e/journey.mjs a/probes/e2e/journey.mjs
index 83e67b01..7a05a9a7 100644
--- b/probes/e2e/journey.mjs
+++ a/probes/e2e/journey.mjs
@@ -256,68 +256,31 @@ async function openRight() {
   return opened;
 }
 
-const hasTopTab = (label) => evaluate(`(() => {
-  const wanted = ${JSON.stringify(label)};
-  const rightTabs = [...document.querySelectorAll('[data-sidebar-right-tab]')];
-  if (rightTabs.some((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0)) return true;
-  const minLeft = window.innerWidth * 0.35;
-  return [...document.querySelectorAll('div,button,[role=tab]')]
-    .some((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0 && el.getBoundingClientRect().top < 80 && el.getBoundingClientRect().left > minLeft);
-})()`);
+const hasTopTab = (label) => evaluate(`(() => [...document.querySelectorAll('div,button,[role=tab]')]
+  .some((el) => (el.innerText || '').trim() === ${JSON.stringify(label)} && el.getClientRects().length > 0 && el.getBoundingClientRect().top < 80))()`);
 
 async function focusTab(label) {
   if (await hasTopTab(label)) {
-    const clickedTab = await evaluate(`(() => {
-      const wanted = ${JSON.stringify(label)};
-      const tab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
-        .find((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0);
-      if (tab) { tab.click(); return true; }
-      const minLeft = window.innerWidth * 0.35;
-      const topEl = [...document.querySelectorAll('div,button,[role=tab]')]
-        .find((el) => (el.innerText || '').trim() === wanted && el.getClientRects().length > 0 && el.getBoundingClientRect().top < 80 && el.getBoundingClientRect().left > minLeft);
-      if (!topEl) return false;
-      topEl.click();
-      return true;
-    })()`);
-    if (clickedTab) {
-      await sleep(600);
-      return;
-    }
+    await clickExact(label, { top: true });
+    await sleep(600);
+    return;
   }
-  const ensuredGuide = await evaluate(`(() => {
-    const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
-      .find((el) => /^(开始|Start)$/.test((el.innerText || '').trim()) && el.getClientRects().length > 0);
-    if (startTab) { startTab.click(); return 'start-tab'; }
-    const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
-    if (addBtn) { addBtn.click(); return 'add-tab'; }
-    return document.body.innerText.includes('更多工具') || document.body.innerText.includes('More tools') ? 'guide-open' : '';
-  })()`);
-  if (!ensuredGuide) throw new Error(`no add-tab button or Start tab for ${label}`);
-  await sleep(500);
-  const clicked = await evaluate(`(() => {
-    const wanted = ${JSON.stringify(label)};
-    const minLeft = window.innerWidth * 0.35;
-    const hit = [...document.querySelectorAll('button, [role=button], [role=menuitem], [role=option], [role=treeitem]')]
-      .find((el) => {
-        const rect = el.getBoundingClientRect();
-        if (rect.width === 0 || rect.left <= minLeft) return false;
-        const firstLine = (el.innerText || '').trim().split('\\n')[0].trim();
-        return firstLine === wanted || firstLine === wanted + ' Cockpit';
-      });
-    if (!hit) return false;
-    hit.click();
-    return true;
-  })()`);
+  // The add-tab guide may already be open (it has no "新标签页" button while
+  // open); click its entry directly, otherwise open it first.
+  const guideOpen = await evaluate(`(() => !document.querySelector('[aria-label="新标签页"]') && document.body.innerText.includes('更多工具'))()`);
+  if (!guideOpen) {
+    const opened = await clickAria('新标签页');
+    if (!opened) throw new Error(`no add-tab button for ${label}`);
+    await sleep(500);
+  }
+  const clicked = await clickExact(label);
   if (!clicked) throw new Error(`guide entry not found: ${label}`);
   await sleep(700);
 }
 
 async function shellText(kind) {
   return evaluate(`(() => {
-    const selector = ${JSON.stringify(kind)} === 'cases'
-      ? '[data-bizsim-shell="cases"], .bsim-cases-page'
-      : '[data-bizsim-shell="' + ${JSON.stringify(kind)} + '"]';
-    const node = [...document.querySelectorAll(selector)]
+    const node = [...document.querySelectorAll('[data-bizsim-shell="${kind}"]')]
       .find((el) => el.getClientRects().length > 0);
     return node ? node.innerText : '';
   })()`);
@@ -344,7 +307,7 @@ async function focusSection(sectionLabel) {
   }
   const switched = await evaluate(`(() => {
     const wanted = ${JSON.stringify(sectionLabel)};
-    const tab = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-segmented [role="tab"], [data-bizsim-shell="cockpit"] .bsim-seg-tab')]
+    const tab = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-seg-tab')]
       .find((el) => (el.innerText || '').trim() === wanted);
     if (!tab) return false;
     tab.click();
@@ -424,25 +387,12 @@ const journeys = [
       await sleep(500);
       const hasLeftCases = await evaluate(`[...document.querySelectorAll('[aria-label="案件"], [aria-label="Cases"], button, [role=button]')].some((el) => /^(案件|Cases)$/.test((el.getAttribute('aria-label') || el.innerText || '').trim()) && el.getClientRects().length > 0)`);
       check(result, 'left sidebar Cases panellist', hasLeftCases);
-      await evaluate(`(() => {
-        const startTab = [...document.querySelectorAll('[data-sidebar-right-tab]')]
-          .find((el) => /^(开始|Start)$/.test((el.innerText || '').trim()) && el.getClientRects().length > 0);
-        if (startTab) { startTab.click(); return true; }
-        const addBtn = document.querySelector('button[data-dockkit-add-tab], [aria-label="新标签页"], [aria-label="New tab"]');
-        if (addBtn) { addBtn.click(); return true; }
-        return false;
-      })()`);
+      await clickAria('新标签页');
       await sleep(600);
-      const pane = await evaluate(`(() => {
-        const minLeft = window.innerWidth * 0.35;
-        return [...document.querySelectorAll('[data-sidebar-right-tab], button, [role=button], [role=menuitem], [role=option]')]
-          .filter((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().left > minLeft)
-          .map((el) => (el.innerText || '').trim())
-          .join('\\n');
-      })()`);
-      check(result, 'guide BizSim', /\bBizSim\b/.test(pane));
+      const pane = await evaluate('document.body.innerText');
+      check(result, 'guide BizSim', pane.includes('BizSim'));
       await focusSection('简报');
-      const segs = await evaluate(`[...document.querySelectorAll('.bsim-segmented [role="tab"], .bsim-seg-tab')].map((el) => (el.innerText || '').trim())`);
+      const segs = await evaluate(`[...document.querySelectorAll('.bsim-seg-tab')].map((el) => (el.innerText || '').trim())`);
       for (const label of ['简报', '过程', '推演设置']) {
         check(result, `seg tab ${label}`, segs.includes(label), segs);
       }
diff --git b/probes/e2e/page-replay.mjs a/probes/e2e/page-replay.mjs
index 19694109..c9be7aa6 100644
--- b/probes/e2e/page-replay.mjs
+++ a/probes/e2e/page-replay.mjs
@@ -495,55 +495,33 @@ try {
 
   // The Start guide and the left-sidebar Cases hub are what a new user touches,
   // and the Decision assertions above never open them. Verify both:
-  // 1) Right-sidebar Start guide (via `data-dockkit-add-tab`, already-open
-  //    Start/开始 tab, or auto-opened BizSim tab) exposes the unified
-  //    `BizSim` chip + `SegmentedTabs`.
+  // 1) Right-sidebar Start guide (`data-dockkit-add-tab`) opens `BizSim Cockpit`
+  //    and renders the unified `BizSim` chip + `SegmentedTabs`.
   // 2) Left-sidebar `sidebar.panellist` opens the full-width `Cases` hub.
-  const tabState = await evaluate(`(() => {
-    const rightTabs = [...document.querySelectorAll('[data-sidebar-right-tab]')];
-    const bizsimTab = rightTabs.find((node) => /^BizSim$/.test((node.innerText || '').trim()));
-    if (bizsimTab) {
-      bizsimTab.click();
-      return { mode: 'bizsim-open' };
-    }
-    const startTab = rightTabs.find((node) => /^(开始|Start)$/.test((node.innerText || '').trim()));
-    if (startTab) {
-      startTab.click();
-      return { mode: 'start-open' };
-    }
-    const addButton = document.querySelector('button[data-dockkit-add-tab]');
-    if (addButton) {
-      addButton.click();
-      return { mode: 'add-tab' };
-    }
-    return { mode: 'missing' };
+  const addTabHit = await evaluate(`(() => {
+    const button = document.querySelector('button[data-dockkit-add-tab]');
+    if (!button) return { clicked: false };
+    button.click();
+    return { clicked: true };
   })()`);
-  if (tabState.mode === 'missing') {
-    throw new Error('neither data-dockkit-add-tab nor an open Start/BizSim right-sidebar tab was found; the BizSim guide entry is unreachable');
+  if (!addTabHit.clicked) {
+    throw new Error('the pane add-tab button (data-dockkit-add-tab) was not found; the BizSim guide entry is unreachable');
   }
-  if (tabState.mode !== 'bizsim-open') {
-    let guideHit = null;
-    for (let attempt = 0; attempt < 8 && !guideHit?.clicked; attempt += 1) {
-      await sleep(500);
-      guideHit = await evaluate(`(() => {
-        const target = /^(BizSim Cockpit|BizSim)$/;
-        const minLeft = window.innerWidth * 0.35;
-        const nodes = [...document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="option"], [role="treeitem"]')];
-        const hit = nodes.find((node) => {
-          const rect = node.getBoundingClientRect();
-          if (rect.width === 0 || rect.left <= minLeft) return false;
-          const firstLine = (node.innerText || '').trim().split('\\n')[0].trim();
-          return target.test(firstLine);
-        });
-        if (!hit) return { clicked: false };
-        hit.click();
-        return { clicked: true };
-      })()`);
-    }
-    if (!guideHit?.clicked) {
-      const labels = await evaluate(`(() => [...new Set([...document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="option"]')].map((node) => (node.innerText || '').trim()).filter(Boolean))].slice(0, 40))()`);
-      throw new Error(`the guide did not list a BizSim entry; visible entries: ${JSON.stringify(labels)}`);
-    }
+  let guideHit = null;
+  for (let attempt = 0; attempt < 8 && !guideHit?.clicked; attempt += 1) {
+    await sleep(500);
+    guideHit = await evaluate(`(() => {
+      const target = /^(BizSim Cockpit|BizSim)$/;
+      const nodes = [...document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="option"], [role="treeitem"]')];
+      const hit = nodes.find((node) => target.test((node.innerText || '').trim().split('\\n')[0].trim()));
+      if (!hit) return { clicked: false };
+      hit.click();
+      return { clicked: true };
+    })()`);
+  }
+  if (!guideHit?.clicked) {
+    const labels = await evaluate(`(() => [...new Set([...document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="option"]')].map((node) => (node.innerText || '').trim()).filter(Boolean))].slice(0, 40))()`);
+    throw new Error(`the guide did not list a BizSim entry; visible entries: ${JSON.stringify(labels)}`);
   }
 
   let bizsimChip = null;
```

## 修复关联

- `probes/e2e/page-replay.mjs`
- `probes/e2e/dsh-page.mjs`
- `probes/e2e/journey.mjs`
- `probes/e2e/cockpit-shot.mjs`
- `tests/checks/e2e/probes-ia.test.mjs`
