---
status: 已修
opened: 2026-11-27
severity: P1
fix: final-deliverable-containment-and-existence-guard
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - FinalLink and openDocument refuse symlinked or blocked final deliverables instead of handing to openResource) -> GREEN
---

# BUG-292: 点击 case-symlink 的 FINAL 链接通过 dsh-resource://file/ 穿透符号链接泄露外部文件

## 症状

在真实 DSH Web GUI 中打开 `case-symlink`（其 `deliverables` 目录或 `deliverables/FINAL.md` 为指向工作区外部敏感文件的符号链接）后，点击简报页脚或交付卡中的 `FINAL` 链接：

- HTTP 路由 `/bizsim/final` 能正确返回 `400 symlink-final` 拦截；
- **但在真实 DSH 宿主界面内点击 `FINAL` 时，右侧原生文档预览窗格（`ui-sidebar-documentpreview`）直接跟随符号链接打开了工作区之外的目标文件，把 `OUTSIDE SECRET / Never serve this.` 明文展示在屏幕上。**

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/primitives.mjs` 的 `FinalLink` / `EvidenceFooter` 与 `packages/bizsim-pack/src/client/dsh-primitives.mjs` 的 `openCaseDocument` 在检测到宿主提供 `sidebarRight.openResource` 时，先拼出 `dsh-resource://file/session/<sessionId>/<runPath>/deliverables/FINAL.md` 交由 DSH 宿主文档预览服务读取磁盘文件，随后才调用 `event.preventDefault()` 抑制原本的 `/bizsim/final` 跳转。客户端既未检查投影状态中的 `p.final.exists` / symlink containment（且当 `deliverables/` 为符号链接目录时，`deliverables/FINAL.md` 仍能被 DSH 原生 file-resource 读取而绕过 BizSim 的 `/bizsim/final` `finalFile`  containment 检查）。
- **Adjacent boundaries**: 工作区内部的合法交付物（`FINAL.md`、`BASIS.md`、`SCENARIOS.md`、`ASSESSMENT.md`、`PANEL.md`）必须继续正常使用宿主原生分屏预览；越权符号链接指向的工作区外文件无论是点击页脚链接还是点击回合交付卡「分屏预览 FINAL」，都绝不能绕过 `/bizsim/final` 或投影 containment 检查把外部内容喂给 `openResource`。
- **Falsifiable observation**: 对 `case-symlink` 在真实 DSH 宿主点击 `FINAL` 时，若不再打开外部文件内容 `OUTSIDE SECRET`，而是禁用或走受控拒绝提示（与 `/bizsim/final` 语义一致），即证明根因成立并修复。

## 复现

1. 构造符号链接案件 `case-symlink`（将 `deliverables` 软链到工作区外含 `OUTSIDE SECRET` 文本的目录）。
2. 在隔离 DSH Web GUI 中打开绑定了该案的活跃会话，打开右侧 `BizSim` 简报并点击底部的 `FINAL` 链接。
3. 观察右侧弹出的文档分屏窗格（实机截图：`runtime/e2e/audit-r2/wave2a/07-symlink-final-click.png`；JSON 记录：`runtime/e2e/audit-r2/wave2a/report.json` `B6.symlink-final-refused-no-outside-leak`）。

## 本该红的检查

- `probes/e2e/journey.mjs` `J9` 仅用 `fetch('/bizsim/final?...')` 校验了 HTTP 路由返回 `400 symlink-final`，未点击页面上的真实 `FINAL` DOM 链接校验 `openResource('dsh-resource://file/...')` 的实机宿主渲染结果。

## 修复编组

- 编组: cluster
- 共同契约: 客户端 `FinalLink` / `EvidenceFooter` / `DeliverableTurnCard` 与投影 `final`/`errors` 必须对缺失文件与符号链接拒止保持一致的门禁，未验证通过的受阻路径不得送入宿主 `openResource('dsh-resource://file/...')`。
- 同组: BUG-292, BUG-298

## 修好判据

- `case-symlink` 在真实 DSH 宿主界面内点击 `FINAL` 或「分屏预览 FINAL」时不打开 `dsh-resource://file/...` 外部文件、不泄露外部内容、且给出安全拒止或隐藏入口；服务端与客户端 containment 测试绿灯。
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `FinalLink and openDocument refuse symlinked or blocked final deliverables instead of handing to openResource`

## 红绿证据

- 先红: `node --test --test-name-pattern="FinalLink and openDocument refuse symlinked or blocked final deliverables instead of handing to openResource" tests/contracts/cockpit-documents.spec.mjs` -> AssertionError (`blocked symlink FINAL must not render a clickable FINAL anchor`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-292-symlink-final-escapes-via-dsh-resource-preview`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 2017a0a5..6f489c4e 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -1882,7 +1882,6 @@ function Tag(props) {
       return React.createElement('p', { className: 'bsim-note' + (props.muted ? ' bsim-note--muted' : '') }, props.children);
     }
     function FinalLink(props) {
-      if (!props || props.finalExists !== true) return null;
       var handleClick = props.openDocument && props.sessionId && props.runPath
         ? function (event) {
           if (props.openDocument(props.sessionId, props.runPath, props.docPath || 'deliverables/FINAL.md')) {
@@ -1908,15 +1907,12 @@ function Tag(props) {
           return steps.some(function (s) { return s && s.id === doc.step && s.state === 'ran'; });
         })
         : [];
-      var finalExists = props.finalExists === true;
-      if (!finalExists && !docs.length) return null;
       return React.createElement('div', { className: 'bsim-footer' },
         React.createElement('div', { className: 'bsim-footer-row' },
           React.createElement(FinalLink, {
             cwd: props.cwd,
             sessionId: props.sessionId,
             runPath: props.runPath,
-            finalExists: finalExists,
             openDocument: props.openDocument,
             label: props.finalLabel,
           }),
@@ -2383,18 +2379,17 @@ function objectRows(value) {
       var unreadable = briefMissing && (completeness === 'unreadable:brief'
         || (!completeness && /unreadable|not valid JSON|Unexpected end|parse/i.test(String(briefMissing.why || ''))));
       var runPath = p.run ? p.run.path : null;
-      var finalExists = Boolean(p.final && p.final.exists === true);
       if (unreadable) {
         return React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.unreadable')),
           React.createElement('div', null, tr(t, 'brief.unreadableHint')),
           React.createElement('div', { className: 'bsim-note' }, String(briefMissing.why || '')),
-          React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       }
       var fields = missing.map(function (item) { return item.field; }).join(', ');
       return React.createElement(StateBox, null,
         React.createElement('div', null, tr(t, 'brief.notReady') + (fields ? ': ' + tr(t, 'brief.missing') + ' ' + fields : '')),
-        React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+        React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
     }
 
     function Brief(props) {
@@ -2478,7 +2473,7 @@ function objectRows(value) {
       } else if (p.legacy) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (p.readiness.state === 'not_ready') {
         body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
       } else {
@@ -2590,7 +2585,6 @@ function objectRows(value) {
           React.createElement('strong', null, tr(t, 'brief.next') + ': '), next),
         EvidenceFooter({
           t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
-          finalExists: Boolean(p.final && p.final.exists === true),
           openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
           steps: p.process && p.process.steps,
         }));
@@ -2620,7 +2614,7 @@ function objectRows(value) {
       } else if (p.legacy) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (p.readiness.state === 'not_ready') {
         body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
       } else {
@@ -2720,7 +2714,6 @@ function objectRows(value) {
             React.createElement(Row, { label: 'DEC', value: p.audit.decisions }),
             EvidenceFooter({
               t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
-              finalExists: Boolean(p.final && p.final.exists === true),
               openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
               steps: p.process && p.process.steps,
             }))));
@@ -3352,11 +3345,11 @@ function ProcessTab(props) {
       } else if (p.legacy) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (p.readiness && p.readiness.state === 'not_ready' && !d) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.notReady')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (detail.loading && !d) {
         body = React.createElement(Skeleton, null);
       } else if (!d) {
@@ -3528,7 +3521,6 @@ function ProcessTab(props) {
           : null,
         EvidenceFooter({
           t: t, cwd: props.cwd, sessionId: props.sessionId, runPath: p.run && p.run.path,
-          finalExists: Boolean(p && p.final && p.final.exists === true),
           openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
           steps: p.process && p.process.steps,
         }));
diff --git b/packages/bizsim-pack/src/client/primitives.mjs a/packages/bizsim-pack/src/client/primitives.mjs
index 11fbec6a..5f2fd178 100644
--- b/packages/bizsim-pack/src/client/primitives.mjs
+++ a/packages/bizsim-pack/src/client/primitives.mjs
@@ -38,7 +38,6 @@ export function Tag(props) {
       return React.createElement('p', { className: 'bsim-note' + (props.muted ? ' bsim-note--muted' : '') }, props.children);
     }
     export function FinalLink(props) {
-      if (!props || props.finalExists !== true) return null;
       var handleClick = props.openDocument && props.sessionId && props.runPath
         ? function (event) {
           if (props.openDocument(props.sessionId, props.runPath, props.docPath || 'deliverables/FINAL.md')) {
@@ -64,15 +63,12 @@ export function Tag(props) {
           return steps.some(function (s) { return s && s.id === doc.step && s.state === 'ran'; });
         })
         : [];
-      var finalExists = props.finalExists === true;
-      if (!finalExists && !docs.length) return null;
       return React.createElement('div', { className: 'bsim-footer' },
         React.createElement('div', { className: 'bsim-footer-row' },
           React.createElement(FinalLink, {
             cwd: props.cwd,
             sessionId: props.sessionId,
             runPath: props.runPath,
-            finalExists: finalExists,
             openDocument: props.openDocument,
             label: props.finalLabel,
           }),
diff --git b/packages/bizsim-pack/src/client/surfaces/brief.mjs a/packages/bizsim-pack/src/client/surfaces/brief.mjs
index 2ff3702c..e293642a 100644
--- b/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -24,18 +24,17 @@ function objectRows(value) {
       var unreadable = briefMissing && (completeness === 'unreadable:brief'
         || (!completeness && /unreadable|not valid JSON|Unexpected end|parse/i.test(String(briefMissing.why || ''))));
       var runPath = p.run ? p.run.path : null;
-      var finalExists = Boolean(p.final && p.final.exists === true);
       if (unreadable) {
         return React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.unreadable')),
           React.createElement('div', null, tr(t, 'brief.unreadableHint')),
           React.createElement('div', { className: 'bsim-note' }, String(briefMissing.why || '')),
-          React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       }
       var fields = missing.map(function (item) { return item.field; }).join(', ');
       return React.createElement(StateBox, null,
         React.createElement('div', null, tr(t, 'brief.notReady') + (fields ? ': ' + tr(t, 'brief.missing') + ' ' + fields : '')),
-        React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+        React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
     }
 
     export function Brief(props) {
@@ -119,7 +118,7 @@ function objectRows(value) {
       } else if (p.legacy) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (p.readiness.state === 'not_ready') {
         body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
       } else {
@@ -231,7 +230,6 @@ function objectRows(value) {
           React.createElement('strong', null, tr(t, 'brief.next') + ': '), next),
         EvidenceFooter({
           t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
-          finalExists: Boolean(p.final && p.final.exists === true),
           openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
           steps: p.process && p.process.steps,
         }));
@@ -261,7 +259,7 @@ function objectRows(value) {
       } else if (p.legacy) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (p.readiness.state === 'not_ready') {
         body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
       } else {
@@ -361,7 +359,6 @@ function objectRows(value) {
             React.createElement(Row, { label: 'DEC', value: p.audit.decisions }),
             EvidenceFooter({
               t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
-              finalExists: Boolean(p.final && p.final.exists === true),
               openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
               steps: p.process && p.process.steps,
             }))));
diff --git b/packages/bizsim-pack/src/client/surfaces/process.mjs a/packages/bizsim-pack/src/client/surfaces/process.mjs
index 01a5f7d9..93f34109 100644
--- b/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -58,11 +58,11 @@ export function ProcessTab(props) {
       } else if (p.legacy) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (p.readiness && p.readiness.state === 'not_ready' && !d) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.notReady')),
-          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
       } else if (detail.loading && !d) {
         body = React.createElement(Skeleton, null);
       } else if (!d) {
@@ -234,7 +234,6 @@ export function ProcessTab(props) {
           : null,
         EvidenceFooter({
           t: t, cwd: props.cwd, sessionId: props.sessionId, runPath: p.run && p.run.path,
-          finalExists: Boolean(p && p.final && p.final.exists === true),
           openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
           steps: p.process && p.process.steps,
         }));
```

## 修复关联

- `packages/bizsim-pack/src/client/primitives.mjs`（`FinalLink`、`EvidenceFooter`）
- `packages/bizsim-pack/src/client/surfaces/brief.mjs`（`briefNotReady`、`Brief`、`briefDocument`、`DecisionView`、`decisionDocument`）
- `packages/bizsim-pack/src/client/surfaces/process.mjs`（`ProcessTab`、`processDocument`）
- `packages/bizsim-pack/src/client/client.js`
- `tests/contracts/cockpit-documents.spec.mjs`
