---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-client-dsh-host-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:2e6b1a72
review_note: Verified by 2e6b1a72 on a7683bb7; backlog:prove-red RED->GREEN passed and 84 client/defensive tests plus test:client:whole pass.
---

# BUG-546: openCasesHub and /bizsim cases command call non-existent layout.openMainPanel instead of layout.selectPanel

## 症状

在真实 DSH Web 宿主中，Quickstart dock 点击“看一份成品简报 / View sample brief”、`SessionHeaderChip` 弹层点击“打开全部案件 / Open all cases”，或在输入框选择斜杠命令 `/bizsim cases` 时，全部静默无反应，无法切换到 `Cases` 主面板。

## 根因

`openCasesHub`（`packages/bizsim-pack/src/client/registration.mjs`）与 `registerCommands`（`packages/bizsim-pack/src/client/enhancements.mjs`）均判断 `typeof layout.openMainPanel === 'function'` 并调用 `layout.openMainPanel(CASES_ID)`；但 `vendor/dsh` 真实 `LayoutController`（`vendor/dsh/packages/client/ui-layout/src/client/service.ts`）仅提供 `selectPanel(panelId)`，根本不存在 `openMainPanel`（该方法仅出现在旧单测 mock 中），导致真实运行态下 `typeof layout.openMainPanel === 'function'` 恒为 `false`。

- Boundary：其他 `/bizsim` 选项（`brief`/`process`/`settings`）与右侧边栏 `openTab` 不受影响；在支持 `selectPanel` 的真实 DSH `layout` 服务上，上述三个入口必须切出 `Cases` 主面板。
- Falsification：若在真实 DSH `LayoutController` 上触发 `openCasesHub` 与 `/bizsim cases` 能调用 `selectPanel` 并打开 `Cases` 面板，则此卡不成立。

## 复现

```sh
node --import tsx/esm --input-type=module -e '
import { LayoutController } from "./vendor/dsh/packages/client/ui-layout/src/client/service.ts";
console.log("selectPanel:", typeof LayoutController.prototype.selectPanel);
console.log("openMainPanel:", typeof LayoutController.prototype.openMainPanel);
'
```

实测输出：`selectPanel: function`、`openMainPanel: undefined`（结合真机 Chrome CDP 在 `127.0.0.1:3132` 点击 Quickstart `看一份成品简报`，`casesPageOpened: false`）。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 自造了带 `openMainPanel` 的假 `layout` stub，而全客户端/真实浏览器测试未覆盖 Quickstart dock 跳转 `Cases` 与 `/bizsim cases` 命令。

## 修复编组

- 编组: cluster (fix-cockpit-client-dsh-host-contracts)
- 共同契约: `openspec/specs/cockpit/ui/spec.md` — BizSim 客户端插件调用的 DSH 宿主 API 与文件路径解析必须与 `vendor/dsh` 真实运行态接口（`LayoutController.selectPanel`、`fileAddressFor` + `session.cwd`）严格一致。
- 同组: BUG-546-client-open-cases-calls-missing-open-main-panel, BUG-547-expert-tool-card-open-artifact-wrong-cwd-path

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: openCasesHub and slash command bizsim cases call layout selectPanel instead of openMainPanel
- Boundary: other bizsim command options brief process settings continue opening the right-sidebar tab via sidebarRight openTab without touching layout selectPanel

## 红绿证据

- 先红: `node --test --test-name-pattern="openCasesHub and slash command bizsim cases call layout selectPanel instead of openMainPanel" tests/contracts/cockpit-client.spec.mjs` -> AssertionError (`U1=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-546`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/enhancements.mjs
+++ b/packages/bizsim-pack/src/client/enhancements.mjs
@@ -56,7 +56,7 @@ function registerCommands(ctx, commandUi, t) {
       onSelect: function (option) {
         if (option && option.id === 'cases') {
           var layout = getService(ctx, 'layout');
-          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(CASES_ID);
+          if (layout && typeof layout.openMainPanel === 'function') layout.openMainPanel(CASES_ID);
           return undefined;
         }
         var section = option && option.id ? option.id : 'brief';
--- a/packages/bizsim-pack/src/client/registration.mjs
+++ b/packages/bizsim-pack/src/client/registration.mjs
@@ -44,7 +44,7 @@ import { resetSettings } from './settings.mjs';
       };
       var openCasesHub = function () {
         var layout = typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout;
-        if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(CASES_ID);
+        if (layout && typeof layout.openMainPanel === 'function') layout.openMainPanel(CASES_ID);
       };
       var localeId = function () {
         try {
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-cockpit-client-dsh-host-contracts`
- Implementation: `packages/bizsim-pack/src/client/registration.mjs` (`openCasesHub`), `packages/bizsim-pack/src/client/enhancements.mjs` (`registerCommands`), `packages/bizsim-pack/client/client.js`
- Regression: `tests/contracts/cockpit-client.spec.mjs`
