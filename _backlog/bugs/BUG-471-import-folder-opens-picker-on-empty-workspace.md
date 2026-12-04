---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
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
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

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
