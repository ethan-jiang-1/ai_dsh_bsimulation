---
status: 已修
opened: 2026-11-27
severity: P2
fix: final-deliverable-containment-and-existence-guard
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - briefNotReady omits FinalLink when deliverables FINAL.md does not exist) -> GREEN
---

# BUG-298: not_ready 缺失 FINAL.md 时仍渲染可点击链接并弹出文件不存在错误页

## 症状

当案件尚处于 `not_ready`（例如刚立项还缺 `brief`、连 `deliverables/FINAL.md` 都尚未生成）时：

- `Brief`（及预览面板）中的提示框 `简报还没准备好: 还缺 brief` 下方依然直接展示了一个蓝色的可点击 **`FINAL`** 链接；
- 用户出于好奇点击这个 `FINAL` 后，右侧直接分屏打开一个空文档 Tab：`FINAL.md` → 居中提示 **`文件不存在，可能已被移动或删除`**，体验像是产品链接坏掉了。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/brief.mjs` 的 `briefNotReady` 直接无条件渲染了 `FinalLink`，而未判断当前案件是否真的存在可读产物 `p.final && p.final.exists`；点击后 `openCaseDocument` 无条件调用宿主 `openResource` 去打开不存在的 `deliverables/FINAL.md`，触发 DSH 文档浏览器的文件缺失错误占位页。
- **Adjacent boundaries**: 当处于 `not_ready` 但历史/提前已生成可读 `deliverables/FINAL.md`（或处于 `legacy` 模式且 `FINAL.md` 真实存在）时，链接仍应保持可用；只有缺失或受 symlink containment 阻断时才不该引导点击一个必然报错的空链。
- **Falsifiable observation**: 对无 `deliverables/FINAL.md` 的 `case-notready` 查看简报与预览，修复前点击 `FINAL` 弹出「文件不存在」空页（`runtime/e2e/audit-r2/wave2a/06-notready-final-click.png`）；修复后不再呈现死链接或仅在 `p.final?.exists` 时提供可点预览。

## 复现

1. 打开无 `deliverables/FINAL.md` 的 `not_ready` 案件（如刚 `init` 完的新案）。
2. 在右侧 `BizSim` 简报中点击蓝色 `FINAL` 链接。
3. 实机截图：`runtime/e2e/audit-r2/wave2a/06-notready-final-click.png`。

## 本该红的检查

- 既有测试只测了 `briefNotReady` 输出包含 `brief.final` 文案，没有对“缺失 `FINAL.md` 文件时点击该入口在真实宿主上的反馈”做端到端可见性校验。

## 修复编组

- 编组: cluster
- 共同契约: 客户端 `FinalLink` / `EvidenceFooter` / `DeliverableTurnCard` 与投影 `final`/`errors` 必须对缺失文件与符号链接拒止保持一致的门禁，未验证通过的受阻路径不得送入宿主 `openResource('dsh-resource://file/...')`。
- 同组: BUG-292

## 修好判据

- 当 `FINAL.md` 不存在（`!p.final?.exists`）时，`briefNotReady` / `EvidenceFooter` 不再给出误导性死链（或明确标注尚未产出），不再触发「文件不存在」分屏报错框。
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `briefNotReady omits FinalLink when deliverables FINAL.md does not exist`

## 红绿证据

- 先红: `node --test --test-name-pattern="briefNotReady omits FinalLink when deliverables FINAL.md does not exist" tests/contracts/cockpit-documents.spec.mjs` -> AssertionError (`not_ready case without FINAL.md must omit FinalLink`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-298-not-ready-final-link-opens-missing-file-preview`（反向补丁见下）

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

- `packages/bizsim-pack/src/client/surfaces/brief.mjs`（`briefNotReady`、`Brief`、`briefDocument`、`DecisionView`、`decisionDocument`）
- `packages/bizsim-pack/src/client/primitives.mjs`（`FinalLink`、`EvidenceFooter`）
- `packages/bizsim-pack/src/client/surfaces/process.mjs`（`ProcessTab`、`processDocument`）
- `packages/bizsim-pack/src/client/client.js`
- `tests/contracts/cockpit-documents.spec.mjs`
