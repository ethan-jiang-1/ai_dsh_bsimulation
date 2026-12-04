---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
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

- 编组: solo

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
