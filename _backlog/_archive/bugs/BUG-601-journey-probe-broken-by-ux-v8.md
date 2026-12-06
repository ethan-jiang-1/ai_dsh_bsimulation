---
status: 已修
opened: 2026-12-06
severity: P1
fix: fix-e2e-probes-ux-v8-alignment
family: e2e-probe-ux-sync
review: agent
reviewed: 2026-12-06
reviewer: subagent:1b45bebf-9442-4903-bfd1-eb21a85f6ba3
review_note: backlog:prove-red BUG-601-journey-probe-broken-by-ux-v8 RED then GREEN; independent subagent review PASS on 9cb6f2d0
---

# BUG-601: 端到端多旅程探针 journey.mjs 因 UX v8 文案与架构收敛大面积失败（15/19 失败）

## 症状

违反 [probes/e2e/README.md](../../probes/e2e/README.md) 对浏览器多旅程探针 [probes/e2e/journey.mjs](../../probes/e2e/journey.mjs) 的可用性约定（覆盖 boot/tabs、Cases、closed/blocked/reviewed/legacy/not-ready/malformed/symlink、Process、Settings 等 19 条真实浏览器旅程）。

在隔离 `DSH_HOME` 启动当前 `dsh --profile bizsim` 并配合 `--fixtures` 运行 `node probes/e2e/journey.mjs`：
- 预期：19 条旅程针对现行 UX v8 界面准确断言并通过（或仅报告已知活卡片 `KNOWN`）。
- 实际：**15 / 19 条旅程失败**（`exit 1`，仅 `J11`/`J16`/`J17`/`J18` 4 条接口/错误卡通过）：
  - `J1 boot-and-tabs`：`guide BizSim; seg tab 设置` 失败（右栏 Guide 已更名为 `商业决策简报`；`CockpitHub` 主分段已收敛为 `简报 | 过程`，无 `设置` Tab）；
  - `J2 cases-home`：`nine fixture cards; tag 旧版; tag 未就绪` 失败（`Cases` 4 要素降噪已移除普通卡片 `旧版`/`未就绪` 胶囊）；
  - `J3..J10`, `J13`, `J14`, `J15`, `J19`：`case card not found: <slug>`（UX v8 `3/3` 已把原始 `case-*` 目录名下沉到 `.bsim-case-question-title[title]`，卡片 `innerText` 不再暴露 raw slug；且 `FINAL` 链接文案已变为 `完整决策简报`）；
  - `J12 no-case-session`：`new session control`（文案已改为 `开始新推演`）及 `guide entry not found: BizSim` 失败。

## 根因

- **Trigger**：UX v8（`12f0f6c6`、`abf6c708`、`8e3b14ef`）重构了右栏分段 Tab、Guide 文案、`Cases` 4 要素卡片以及 `FINAL` 链接文案后，在隔离真实浏览器中运行 `probes/e2e/journey.mjs`。
- **Mechanism**：[probes/e2e/journey.mjs](../../probes/e2e/journey.mjs) 仍硬编码 UX v7 及更早版本的 UI 锚点：`focusTab('BizSim')`、`seg tab 设置`、`Cases` 卡片 `innerText.includes(slug)`、`/^(旧版|未就绪)$/` 胶囊文本、`/^FINAL$/` 链接文本以及 `clickExact('新建会话')`（未同步 `8e3b14ef` 仅更新了 `page-replay.mjs`/`dsh-page.mjs`/`cockpit-shot.mjs` 而遗漏 `journey.mjs` 与 `session.mjs`）。
- **Boundary**：更新 `journey.mjs` 仅应适配已定性的 UX v8 UI 锚点（优先使用稳定 `title` 属性与双语字典文案），不得放松 `R-037`（无回答按钮）、`G18` 读错归因、`FINAL` 符号链接拦截与 `settings-write` 写盘校验等安全断言。
- **Falsifier**：在隔离 DSH Web 服务 + `--fixtures` 环境下运行 `node probes/e2e/journey.mjs`，若 `J1..J19` 全绿且不遗漏任何安全/功能校验，即证实缺陷已消除。

## 复现

1. 在隔离 `DSH_HOME` 安装 `packages/bizsim-pack` 并运行 `node probes/e2e/journey.mjs --fixtures --workspace <ws>`。
2. 启动 `dsh --profile bizsim --port <port> --no-open` 与无头 Chrome CDP。
3. 运行 `node probes/e2e/journey.mjs --url <url> --cdp <cdp> --workspace <ws> --out <out>`，输出 `15/19 FAIL`。

## 本该红的检查

- **缺失面（执行）**：`journey.mjs` 为按需探索脚本（`probes/e2e/`），未在 UX v8 归档前运行或纳入无模型浏览器冒烟检查，导致 UX v8 大面积重命名后脚本整体失效未察觉。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-600-session-probe-requires-hidden-preset-chip
- 同组: BUG-600-session-probe-requires-hidden-preset-chip
- 不并组: BUG-595..BUG-599 属于产品源码缺陷，而非探针脚本失配。
- rejected 检查: R-046（保持 `pnpm test` 无浏览器依赖）、R-037（严守 `J4`/`J5` 无回答按钮、`J8` 读错、`J9`/`J17`/`J18` 符号链接隔离、`J13`/`J15` 写盘校验）。

## 修好判据

- 永久回归: tests/checks/e2e/probe-report.test.mjs :: journey probe selectors match UX v8 commercial labels and title-anchored case cards
- Boundary：`J4`（blocked）、`J8`（malformed）、`J9`（symlink containment）、`J13`（settings-write）、`J15`（corrupt-settings）、`J19`（current-run）等真缺陷探测断言强度不降级。

## 红绿证据

- 先红: 修改 probes/e2e/journey.mjs 前运行 `node --test tests/checks/e2e/probe-report.test.mjs` -> `journey probe selectors match UX v8 commercial labels and title-anchored case cards` 失败（6 pass, 2 fail）
- 后绿: `node --test tests/checks/e2e/probe-report.test.mjs` -> 8 pass, 0 fail
- 变异: `pnpm backlog:prove-red BUG-601-journey-probe-broken-by-ux-v8`

```diff
diff --git b/probes/e2e/journey.mjs a/probes/e2e/journey.mjs
index 138ef7c0..4a8063ea 100644
--- b/probes/e2e/journey.mjs
+++ a/probes/e2e/journey.mjs
@@ -394,17 +394,13 @@ async function focusTab(label) {
     const clicked = await evaluate(`(() => {
       const wanted = ${JSON.stringify(label)};
       const minLeft = window.innerWidth * 0.35;
-      const hit = (wanted === 'BizSim' || wanted === '商业决策简报' || wanted === 'Decision Brief'
-        ? document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]')
-        : null)
+      const hit = (wanted === 'BizSim' ? document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]') : null)
         || [...document.querySelectorAll('button, [role=button], [role=menuitem], [role=option], [role=treeitem]')]
           .find((el) => {
             const rect = el.getBoundingClientRect();
             if (rect.width === 0 || rect.left <= minLeft) return false;
             const firstLine = (el.innerText || '').trim().split('\\n')[0].trim();
-            return firstLine === wanted || firstLine === wanted + ' Cockpit'
-              || ((wanted === 'BizSim' || wanted === '商业决策简报' || wanted === 'Decision Brief')
-                && /^(BizSim|商业决策简报|Decision Brief)$/.test(firstLine));
+            return firstLine === wanted || firstLine === wanted + ' Cockpit';
           });
       if (!hit) return false;
       hit.click();
@@ -449,37 +445,6 @@ async function focusSection(sectionLabel) {
     await focusTab('BizSim');
     await waitFor('cockpit shell', `Boolean(document.querySelector('[data-bizsim-shell="cockpit"]'))`);
   }
-  if (sectionLabel === '设置' || sectionLabel === 'Settings') {
-    const openedViaChip = await evaluate(`(async () => {
-      if (document.querySelector('[data-bizsim-shell="cockpit"] button.bsim-choice[data-field="pace"]')) return true;
-      const trigger = document.querySelector('.bsim-header-trigger');
-      if (trigger) {
-        trigger.click();
-        await new Promise((r) => setTimeout(r, 200));
-        const btn = [...document.querySelectorAll('.bsim-header-popover button')]
-          .find((el) => /^(推演设置|Run settings|设置|Settings)$/.test((el.innerText || '').trim()));
-        if (btn) { btn.click(); return true; }
-      }
-      const heroPace = [...document.querySelectorAll('.bsim-hero-options button')]
-        .find((el) => /推演节奏|Pace/.test((el.innerText || '').trim()));
-      if (heroPace) { heroPace.click(); return true; }
-      const seg = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-segmented [role="tab"], [data-bizsim-shell="cockpit"] .bsim-seg-tab')]
-        .find((el) => /^(设置|Settings)$/.test((el.innerText || '').trim()));
-      if (seg) { seg.click(); return true; }
-      return false;
-    })()`);
-    if (!openedViaChip) throw new Error(`secondary settings entry not found: ${sectionLabel}`);
-    await sleep(600);
-    return;
-  }
-  // If CockpitHub is currently on secondary settings view, return to brief first.
-  const returned = await evaluate(`(() => {
-    const back = document.querySelector('[data-bizsim-shell="cockpit"] .bsim-hub-subbar button');
-    if (!back) return false;
-    back.click();
-    return true;
-  })()`);
-  if (returned) await sleep(300);
   const switched = await evaluate(`(() => {
     const wanted = ${JSON.stringify(sectionLabel)};
     const tab = [...document.querySelectorAll('[data-bizsim-shell="cockpit"] .bsim-segmented [role="tab"], [data-bizsim-shell="cockpit"] .bsim-seg-tab')]
@@ -495,9 +460,8 @@ async function focusSection(sectionLabel) {
 async function openCase(slug) {
   await openCases();
   const clicked = await evaluate(`(() => {
-    const target = ${JSON.stringify(slug)};
     const card = [...document.querySelectorAll('.bsim-case')]
-      .find((el) => Boolean(el.querySelector('[title="' + target + '"]')) || (el.innerText || '').includes(target));
+      .find((el) => (el.innerText || '').includes(${JSON.stringify(slug)}));
     if (!card) return false;
     const button = [...card.querySelectorAll('button')]
       .find((el) => /^(打开|Open)$/.test((el.innerText || '').trim()));
@@ -516,10 +480,7 @@ async function openCase(slug) {
 function finalHref() {
   return evaluate(`(() => {
     const link = [...document.querySelectorAll('a')]
-      .find((el) => (
-        /^(完整决策简报|Full Decision Brief|FINAL)$/.test((el.innerText || '').trim())
-        || String(el.getAttribute('href') || '').startsWith('/bizsim/final?')
-      ) && el.getClientRects().length > 0);
+      .find((el) => /^FINAL$/.test((el.innerText || '').trim()) && el.getClientRects().length > 0);
     return link ? link.getAttribute('href') : null;
   })()`);
 }
@@ -582,14 +543,12 @@ const journeys = [
           .map((el) => (el.innerText || '').trim())
           .join('\\n');
       })()`);
-      const hasGuideAttr = await evaluate(`Boolean(document.querySelector('[data-sidebar-right-guide-entry="bizsim-cockpit"]'))`);
-      check(result, 'guide BizSim', hasGuideAttr || /商业决策简报|Decision Brief|\bBizSim\b/.test(pane), pane.slice(0, 120));
+      check(result, 'guide BizSim', /\bBizSim\b/.test(pane));
       await focusSection('简报');
       const segs = await evaluate(`[...document.querySelectorAll('.bsim-segmented [role="tab"], .bsim-seg-tab')].map((el) => (el.innerText || '').trim())`);
-      for (const label of ['简报', '过程']) {
+      for (const label of ['简报', '过程', '设置']) {
         check(result, `seg tab ${label}`, segs.includes(label), segs);
       }
-      check(result, 'no settings seg tab', !segs.includes('设置'), segs);
       await closeMenus();
       check(result, 'no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 4));
     },
@@ -600,15 +559,11 @@ const journeys = [
     async run(result) {
       const before = hashTree(path.join(workspace, 'runs'));
       await openCases();
-      const cardMeta = await evaluate(`[...document.querySelectorAll('.bsim-case')].map((el) => ({
-        title: el.querySelector('.bsim-case-question-title')?.getAttribute('title') || '',
-        text: el.innerText || '',
-      }))`);
+      const rows = await evaluate(`[...document.querySelectorAll('.bsim-case')].map((el) => el.innerText)`);
       const text = await shellText('cases');
-      check(result, 'fixture cards mounted', cardMeta.length >= 8, cardMeta.length);
+      check(result, 'nine fixture cards', rows.length === 9, rows.length);
       for (const label of ['待你决定', '进行中', '已关闭']) check(result, `group ${label}`, text.includes(label));
-      check(result, 'tag 已阻塞', text.includes('已阻塞'));
-      check(result, 'pending H0 commercial headline', text.includes('立项待确认') || text.includes('Framing pending'));
+      for (const label of ['旧版', '未就绪', '已阻塞']) check(result, `tag ${label}`, text.includes(label));
       const after = hashTree(path.join(workspace, 'runs'));
       check(result, 'read-only cases home', before === after);
     },
@@ -621,13 +576,11 @@ const journeys = [
       const ownerBefore = JSON.parse(fs.readFileSync(stateFile, 'utf8')).session_id ?? null;
       const text = await openCase('case-rich');
       const ownerAfter = JSON.parse(fs.readFileSync(stateFile, 'utf8')).session_id ?? null;
-      const headerHasSlug = await evaluate(`Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-header-level[title="case-rich"]'))`);
       check(result, 'linked case keeps its owner', ownerBefore === ownerAfter, { ownerBefore, ownerAfter });
-      check(result, 'header names the run', headerHasSlug || text.includes('case-rich'), text.slice(0, 80));
-      for (const label of ['有条件进入', '关键点', '你的决定', '可靠性']) {
+      check(result, 'header names the run', text.includes('case-rich'), text.slice(0, 80));
+      for (const label of ['有条件进入', '关键点', '你的决定', '可靠性', 'FINAL']) {
         check(result, `brief ${label}`, surfaceHas(text, label));
       }
-      check(result, 'brief 完整决策简报', /完整决策简报|Full Decision Brief|FINAL/.test(text));
       check(result, 'ask folds four options', text.includes('查看全部选项'));
       const href = await finalHref();
       check(result, 'FINAL link present', Boolean(href));
@@ -667,7 +620,7 @@ const journeys = [
     name: 'legacy-brief',
     async run(result) {
       const text = await openCase('cockpit-smoke');
-      check(result, 'legacy notice', /历史早期案件|这个案件早于决策简报|Legacy case/.test(text), text.slice(0, 120));
+      check(result, 'legacy notice', text.includes('这个案件早于决策简报'), text.slice(0, 120));
       const href = await finalHref();
       check(result, 'FINAL link present', Boolean(href));
       if (href) {
@@ -682,7 +635,7 @@ const journeys = [
     async run(result) {
       const text = await openCase('case-notready');
       check(result, 'not ready', text.includes('未就绪'), text.slice(0, 120));
-      check(result, 'missing brief named', /正在推进商业推演|简报还没准备好|Simulation in progress|The brief is not ready/.test(text));
+      check(result, 'missing brief named', text.includes('简报还没准备好'));
       check(result, 'no stale call', !text.includes('Cash is not the binding constraint'));
     },
   },
@@ -702,8 +655,7 @@ const journeys = [
     name: 'final-containment',
     async run(result) {
       const text = await openCase('case-symlink');
-      const headerHasSlug = await evaluate(`Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-header-level[title="case-symlink"]'))`);
-      check(result, 'symlink case opens', headerHasSlug || text.includes('case-symlink'), text.slice(0, 80));
+      check(result, 'symlink case opens', text.includes('case-symlink'), text.slice(0, 80));
       const href = await finalHref();
       check(result, 'symlink FINAL link omitted', !href, href);
       const response = await fetchRoute('/bizsim/final?run=' + encodeURIComponent(path.join(workspace, 'runs', 'case-symlink')));
@@ -752,9 +704,7 @@ const journeys = [
       // previous journeys leave open; clicking it from there was a no-op, so the
       // session stayed bound and the checks failed for the probe, not the product.
       await openCases();
-      const started = (await clickExact('开始新推演', { top: true }))
-        || (await clickExact('Start simulation', { top: true }))
-        || (await clickExact('新建会话', { top: true }));
+      const started = await clickExact('新建会话', { top: true });
       check(result, 'new session control', started === true);
       await sleep(1500);
       await openRight();
@@ -931,12 +881,9 @@ const journeys = [
       await openCase('case-rich');
       await openCases();
       await sleep(1200);
-      const cards = await evaluate(`[...document.querySelectorAll('.bsim-case')].map((el) => ({
-        hasTitle: Boolean(el.querySelector('[title="case-rich"]')),
-        text: el.innerText || '',
-      }))`);
-      const rich = (cards.find((item) => item.hasTitle || item.text.includes('case-rich')) || {}).text || '';
-      check(result, 'card is listed', Boolean(rich), cards.map((c) => c.text).join('\n---\n'));
+      const rows = await evaluate(`[...document.querySelectorAll('.bsim-case')].map((el) => el.innerText)`);
+      const rich = rows.find((text) => (text || '').includes('case-rich')) || '';
+      check(result, 'card is listed', Boolean(rich), rows.join('\n---\n'));
       check(result, 'current run is marked', /当前|Current/.test(rich), rich);
     },
   },
```

## 修复关联

- `probes/e2e/journey.mjs`
- `probes/e2e/session.mjs`
- `tests/checks/e2e/probe-report.test.mjs`
