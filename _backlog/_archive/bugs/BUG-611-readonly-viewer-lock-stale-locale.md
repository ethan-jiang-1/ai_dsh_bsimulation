---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-readonly-viewer-and-resume-hardening
family: cockpit-022-readonly-viewer-and-resume-hardening
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-611-readonly-viewer-lock-stale-locale RED then GREEN; whole-client vitest + cockpit specs PASS
---

# BUG-611: Read-only case viewer composer lock stays frozen in previous language after live locale switch

## 症状

在 DSH `0.2.2-rc.5` Web GUI 中以中文（`zh`）打开任意历史案件只读复盘视图（如 `case-h2` / `case-whatif`），随后在 Settings 切换界面语言为 English（`en`）：上方 `CaseProgressDock` 立即切换为英文 `"Historical Case · Read-Only"`，但下方锁定输入框的 placeholder（`conversation.blocks` reason）依然停留在中文 `"当前为历史案件只读复盘模式；如需继续决策或开始新推演，请使用上方复盘操作栏。"`，且不再与当前语言的 `tr(t, 'viewer.composerBlocked')` 匹配。违反 `openspec/specs/cockpit/ui/spec.md` 双语同步与只读复盘隔离要求。

## 根因

`packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs` 中的 `installReadOnlyViewerComposerLock` 仅订阅 `sessions.list` 与 `composerBlockSyncers`，未订阅 `ctx.locale.subscribe(sync)`。当用户实时切换 DSH 界面语言时，`sync()` 不会重跑，导致 `conversation.blocks.set(id, { reason: tr(t, 'viewer.composerBlocked') })` 保留旧语言文案；同时 `intake-actions.mjs::canShowBlankIntake` 依赖 `composerBlock.reason === tr(opts.t, 'viewer.composerBlocked')` 判定只读锁定，在语言切换后会静默失配。

- Boundary：正常可写的空白 Lead 会话与非空白活跃会话的 `conversation.blocks` 不得被误锁；插件 `dispose()` 时必须同时注销 locale 订阅并清空我们写入的 blocks。
- Checked rejected：`R-001`（零 `vendor/dsh` 改动）、`R-040`（不 monkey-patch `ctx.locale`，仅使用官方 `ctx.locale.subscribe`）。

## 复现

1. 启动隔离 dev GUI（`source tools/dev/env.sh && bash tools/dev/gui.sh --json --verify`），在中文界面打开 Cases 中任一历史案件的只读复盘会话；
2. 打开 Settings → General → Language 切换为 English；
3. 观察 `[data-composer-card]` 输入框占位符仍为中文，或运行永久回归 `tests/contracts/dsh-whole-client.vitest.ts` :: `installReadOnlyViewerComposerLock updates conversation.blocks reason immediately on live locale switch`。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 已测 `installReadOnlyViewerComposerLock` 初始上锁与解锁，但未在锁定时动态调用 `ctx.locale.setLocale('en')` 断言 `conversation.blocks` 文案同步刷新（断言覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 只读复盘视图、预览窗格与断点续接流在双语切换及能力边界上必须与真实只读状态严格一致（不残留旧语言锁定文案、不暴露无法发送的聊天入口或原始协议枚举）
- 同组: BUG-611, BUG-612, BUG-613, BUG-616
- 不并组: BUG-614/BUG-615/BUG-617（属于 Cases 筛选/键盘、侧边栏悬停与 Hero 设置如实展示契约家族）

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `installReadOnlyViewerComposerLock updates conversation.blocks reason immediately on live locale switch`
- Boundary：切换 `zh` → `en` → `zh` 后锁定文案立即同步，`canShowBlankIntake` 维持隐藏，`dispose()` 卸载后不再响应 locale 变更且清空 block。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "installReadOnlyViewerComposerLock updates"` -> `Timed out waiting for en readonly viewer block reason updated (actual="当前为历史案件只读复盘模式；如需继续决策或开始新推演，请使用上方复盘操作栏。")`
- 后绿: 同一命令 -> pass（`zh` → `en` → `zh` 实时切换立即更新 `conversation.blocks` reason）
- 变异: `pnpm backlog:prove-red BUG-611-readonly-viewer-lock-stale-locale`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
@@ -269,15 +269,11 @@ export function installReadOnlyViewerComposerLock(ctx, t) {
     };
     sync();
     var unsub = list && typeof list.subscribe === 'function' ? list.subscribe(sync) : null;
-    var unsubLocale = ctx && ctx.locale && typeof ctx.locale.subscribe === 'function'
-      ? ctx.locale.subscribe(sync)
-      : null;
     composerBlockSyncers.push(sync);
     return function () {
       var idx = composerBlockSyncers.indexOf(sync);
       if (idx >= 0) composerBlockSyncers.splice(idx, 1);
       if (typeof unsub === 'function') unsub();
-      if (typeof unsubLocale === 'function') unsubLocale();
       Object.keys(blockedByUs).forEach(function (id) {
         blocks.set(id, undefined);
       });
```

## 修复关联

- change: `cockpit-ui-022-readonly-viewer-and-resume-hardening`
- files: `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
