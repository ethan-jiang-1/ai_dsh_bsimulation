---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-cockpit-composer-and-intake-ui
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:5607d517-2ad8-4de5-9321-dc74f2bfca34
review_note: backlog:prove-red BUG RED then GREEN; archived in 2026-12-04-fix-cockpit-composer-and-intake-ui
---

# BUG-471: importFolderForSession opens native pickDirectory dialog before checking empty workspace

## 症状

当会话未绑定任何工作区（`workspace === ''` 或全空白）时，调用 `importFolderForSession` 不会在打开系统目录选择器前快速失败，而是直接弹出原生 `uiWorkspace.pickDirectory()` 对话框让用户选择目录，待用户选完目录后才向 `POST /bizsim/intake/import` 发送 `{ workspace: "", sourcePath: ... }` 并返回 HTTP 400 错误。

## 根因

`importFolderForSession`（`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`）在调用 `uiWorkspace.pickDirectory()` 之前只校验了 `uiWorkspace?.pickDirectory` 与 `isDshDefaultWorkspacePath(workspace)`，遗漏了对 `!workspace || String(workspace).trim() === ''` 的前置判断。`isDshDefaultWorkspacePath('')` 返回 `false`，于是空工作区绕过 precheck 直接触发交互式文件选择器并把无效 `workspace` 发往后端。

- Boundary：有效工作区及 `dsh-default-workspace` 的处理保持不变；缺工作区时应立即返回可理解的状态提示而不弹窗。
- Falsification：若 `importFolderForSession({ ..., workspace: "" })` 在不调用 `pickDirectory()` 的情况下直接返回错误状态，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { importFolderForSession } from "./packages/bizsim-pack/src/client/surfaces/intake-actions.mjs";
let pickedCalled = 0;
const origFetch = globalThis.fetch;
globalThis.fetch = async () => ({ ok: false, status: 400, json: async () => ({ code: "bad-request", error: "workspace required" }) });
const res = await importFolderForSession({
  ctx: { uiWorkspace: { pickDirectory: async () => { pickedCalled++; return "/tmp/src-docs"; } } },
  sessionId: "s-empty",
  workspace: "",
  t: (k) => k,
});
globalThis.fetch = origFetch;
console.log({ pickedCalled, res });
'
```

实测输出：`{ pickedCalled: 1, res: { ok: false, code: 'bad-request', error: 'workspace required' } }`。

## 本该红的检查

`tests/` 覆盖了 `isDshDefaultWorkspacePath` 前置拒绝，但未覆盖 `workspace` 为空字符串或空白时的早停前置断言。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: DSH 输入区与空白页引导在窄视口、工作区状态及草稿保护下保持布局与状态一致性。
- 同组: BUG-448

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: importFolderForSession rejects empty workspace before invoking pickDirectory
- 边界保持绿色: 有效项目工作区正常弹出目录选择器，DSH 默认工作区仍以 `dsh-default-workspace` 早停拒绝。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="importFolderForSession rejects empty workspace before invoking pickDirectory" tests/contracts/cockpit-intake-concierge.spec.mjs` -> AssertionError (`res.ok` 为 `true` 且 `pickDirectory` 与 `/bizsim/intake/import` 被调用)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-471-import-folder-opens-picker-on-empty-workspace`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
@@ -227,11 +181,6 @@ export function importFolderForSession(opts) {
     setSessionState(sessionId, { status: 'error', errorCode: 'no-picker', errorMessage: noPicker.error });
     return Promise.resolve(noPicker);
   }
-  if (!workspace || String(workspace).trim() === '') {
-    var noWs = { ok: false, code: 'no-workspace', error: tr(t, 'settings.noWorkspace') };
-    setSessionState(sessionId, { status: 'error', errorCode: 'no-workspace', errorMessage: noWs.error });
-    return Promise.resolve(noWs);
-  }
   if (isDshDefaultWorkspacePath(workspace)) {
     var wsErr = { ok: false, code: 'dsh-default-workspace', error: tr(t, 'intake.err.defaultWorkspace') };
     setSessionState(sessionId, { status: 'error', errorCode: 'dsh-default-workspace', errorMessage: wsErr.error });
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` (`importFolderForSession` + `intakeErrorKey`)
- 回归测试: `tests/contracts/cockpit-intake-concierge.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cockpit-composer-and-intake-ui/` (commit `127005ba`)
- 同类位置检查: `SettingsTab` 与 `/pace` 均已具备空工作区守卫。
