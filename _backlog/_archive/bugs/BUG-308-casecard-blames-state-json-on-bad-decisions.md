---
status: 已修
opened: 2026-11-27
severity: P2
fix: casecard-decisions-unreadable-copy
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED -> GREEN; 73/73 reachability+client tests PASS
---

# BUG-308: decisions/DECISIONS.md 损坏时 Cases 卡片仍误报 state.json 无法读取

## 症状

当案件目录中的 `state.json` 合法可读、而 `decisions/DECISIONS.md` 无法读取（例如损坏、不可解析或为目录）时，`/bizsim/cases` 正确在行数据中返回 `row.error: "decisions/DECISIONS.md: ..."`，但 `Cases` 页面的 `CaseCard` 仍渲染「`这个案件的 state.json 无法读取；修复后刷新再打开`」（英文 `"This case state.json cannot be read; repair it and refresh"`），误导用户去排查本来完好的 `state.json`。

证据：
- 截图：`runtime/e2e/audit-r3/wave4/01-cases-bad-decisions-copy.png`（`case-bad-decisions` 卡片同时显示已读出的 `phase: closed`，却展示「`这个案件的 state.json 无法读取；修复后刷新再打开`」）
- 报告：`runtime/e2e/audit-r3/wave4/report.json`（`C3.casecard-unreadable-decisions-not-blaming-state-json`: `qText: "这个案件的 state.json 无法读取；修复后刷新再打开"`, `qTitle: "decisions/DECISIONS.md: EISDIR: illegal operation on a directory, read"`）

## 根因

后端诊断粒度细于前端错误文案槽位：

1. Trigger：某案件 `state.json` 正常，但 `decisions/DECISIONS.md` 读取失败。
2. Mechanism：`packages/bizsim-pack/src/cockpit/cases.mjs` 中的 `readCase` 捕获到 `pendingHitl` 返回的 `decisions/DECISIONS.md: ...` 错误并写入 `row.error`；但 `packages/bizsim-pack/src/client/surfaces/cases.mjs` 中的 `CaseCard` 对所有 `if (row.error)` 分支一律渲染固定的 `tr(t, 'cases.unreadableHint')`，而 `dictionaries-zh.mjs` / `dictionaries-en.mjs` 把 `cases.unreadableHint` 硬编码为专指 `state.json`。
3. Symptom：用户界面直接把账算到 `state.json` 头上（真实错误只藏在 DOM `title` 属性的悬停提示里），造成排障方向错误。
4. Boundary & falsification：`state.json` 本身确实不可读时，仍应展示针对 `state.json`（或含准确文件名）的提示；相邻 `brief.unreadableHint` 已明确指向 `assessment/DECISION.json` 且独立处理，不应受影响。若当 `row.error` 以 `decisions/DECISIONS.md:` 开头时 `CaseCard` 正文不再提及 `state.json` 而明确指向 `decisions/DECISIONS.md`，则该问题消除。

## 复现

1. 复制任意合法案件目录，保持 `state.json` 完整可读，将 `decisions/DECISIONS.md` 破坏（或替换为目录/非法表结构）。
2. 打开 DSH Web 左侧导航「`案件` / `Cases`」。
3. 观察该案件卡片正文：直接显示「`这个案件的 state.json 无法读取；修复后刷新再打开`」。

## 本该红的检查

`tests/lib/cockpit/reachability.spec.mjs` 仅构造了损坏 `state.json` 的案件并断言 `EN['cases.unreadableHint']` 出现，未覆盖“`state.json` 有效但 `decisions/DECISIONS.md` 损坏”这一 `readCase` 支持的第二类 `row.error`。

## 修复编组

- 编组: solo
- 共同契约: `CaseCard` 展示 `row.error` 时提示词不得将非 `state.json`（如 `decisions/DECISIONS.md`）的损坏误归因到 `state.json`
- 不并组: BUG-309: Process 阶段阻塞态作用域契约

## 修好判据

- 永久回归: tests/lib/cockpit/reachability.spec.mjs :: CaseCard distinguishes unreadable decisions/DECISIONS.md from state.json
- `state.json` 损坏时原有提示保持有效；`decisions/DECISIONS.md` 损坏时不再在卡片正文输出 `state.json`。

## 红绿证据

- 先红: `node --test tests/lib/cockpit/reachability.spec.mjs` (`CaseCard distinguishes unreadable decisions/DECISIONS.md from state.json` FAIL: `cases.unreadableDecisionsHint` undefined / `state.json` blamed)
- 后绿: `pnpm build:client && node --test tests/lib/cockpit/reachability.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs` 73/73 PASS + `pnpm typecheck` PASS
- 变异: `pnpm backlog:prove-red BUG-308-casecard-blames-state-json-on-bad-decisions`

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index b306769b..f273eb66 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -430,5 +430,4 @@ var ZH = {
       'cases.unreadable': '案件读不了',
       'cases.unreadableHint': '这个案件的 state.json 无法读取；修复后刷新再打开',
-      'cases.unreadableDecisionsHint': '这个案件的 decisions/DECISIONS.md 无法读取；修复后刷新再打开',
       'cases.unlinked': '会话未挂接',
       'cases.opening': '正在打开…',
@@ -735,5 +734,4 @@ var EN = {
       'cases.unreadable': 'Case unreadable',
       'cases.unreadableHint': 'This case state.json cannot be read; repair it and refresh',
-      'cases.unreadableDecisionsHint': 'This case decisions/DECISIONS.md cannot be read; repair it and refresh',
       'cases.unlinked': 'Session not linked',
       'cases.opening': 'Opening…',
@@ -2804,12 +2802,9 @@ function CaseCard(props) {
     : { className: cls };
   if (row.error) {
-    var errorHint = /^decisions\/DECISIONS\.md:/i.test(String(row.error))
-      ? tr(t, 'cases.unreadableDecisionsHint')
-      : tr(t, 'cases.unreadableHint');
     return React.createElement('div', cardProps,
       React.createElement('div', { className: 'bsim-case-head' },
         React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
         React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
-      React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, errorHint),
+      React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, tr(t, 'cases.unreadableHint')),
       React.createElement('div', { className: 'bsim-case-meta' },
         React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
diff --git b/packages/bizsim-pack/src/client/dictionaries-en.mjs a/packages/bizsim-pack/src/client/dictionaries-en.mjs
index 17e26fd9..7ac7ade3 100644
--- b/packages/bizsim-pack/src/client/dictionaries-en.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-en.mjs
@@ -128,5 +128,4 @@ export var EN = {
       'cases.unreadable': 'Case unreadable',
       'cases.unreadableHint': 'This case state.json cannot be read; repair it and refresh',
-      'cases.unreadableDecisionsHint': 'This case decisions/DECISIONS.md cannot be read; repair it and refresh',
       'cases.unlinked': 'Session not linked',
       'cases.opening': 'Opening…',
diff --git b/packages/bizsim-pack/src/client/dictionaries-zh.mjs a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
index b09e6194..0e58a996 100644
--- b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
@@ -129,5 +129,4 @@ export var ZH = {
       'cases.unreadable': '案件读不了',
       'cases.unreadableHint': '这个案件的 state.json 无法读取；修复后刷新再打开',
-      'cases.unreadableDecisionsHint': '这个案件的 decisions/DECISIONS.md 无法读取；修复后刷新再打开',
       'cases.unlinked': '会话未挂接',
       'cases.opening': '正在打开…',
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index b0958f4b..499fe0aa 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -35,12 +35,9 @@ export function CaseCard(props) {
     : { className: cls };
   if (row.error) {
-    var errorHint = /^decisions\/DECISIONS\.md:/i.test(String(row.error))
-      ? tr(t, 'cases.unreadableDecisionsHint')
-      : tr(t, 'cases.unreadableHint');
     return React.createElement('div', cardProps,
       React.createElement('div', { className: 'bsim-case-head' },
         React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
         React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
-      React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, errorHint),
+      React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, tr(t, 'cases.unreadableHint')),
       React.createElement('div', { className: 'bsim-case-meta' },
         React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
```

## 修复关联

- [`packages/bizsim-pack/src/cockpit/cases.mjs`](../../packages/bizsim-pack/src/cockpit/cases.mjs) (`readCase`)
- [`packages/bizsim-pack/src/client/surfaces/cases.mjs`](../../packages/bizsim-pack/src/client/surfaces/cases.mjs) (`CaseCard`)
- [`packages/bizsim-pack/src/client/dictionaries-zh.mjs`](../../packages/bizsim-pack/src/client/dictionaries-zh.mjs) (`cases.unreadableHint`)
- [`packages/bizsim-pack/src/client/dictionaries-en.mjs`](../../packages/bizsim-pack/src/client/dictionaries-en.mjs) (`cases.unreadableHint`)
- [`tests/lib/cockpit/reachability.spec.mjs`](../../tests/lib/cockpit/reachability.spec.mjs)
