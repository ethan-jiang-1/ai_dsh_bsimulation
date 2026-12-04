---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-547: ExpertToolCard Open artifact passes run-relative path to openFile resolving against workspace cwd instead of runPath

## 症状

在 Live Expert Room 中，`analyst`、`critic`、`panelist`、`validator` 的 `ExpertToolCard` 渲染出的“打开产物 / Open artifact”按钮点击后无法打开任何文件，DSH 宿主返回 `workspace-file/not-found`（`no entry at "basis/BASIS.md"`）。

## 根因

`extractArtifactPath`（`packages/bizsim-pack/src/client/surfaces/tool-views.mjs`）剥离了 `runs/<slug>/` 前缀并只返回相对案件的路径（如 `basis/BASIS.md`），随后 `ExpertToolCard` 直接把该相对路径传给 `props.openFile(artifactRel)`。但在真实 DSH `ui-chat`（`vendor/dsh/packages/client/ui-chat/src/client/apply.ts`）与 `workspace-files` 中，`openFile` 始终按会话头部 `session.cwd`（即项目工作区根目录，而非 `runs/<slug>/`）解析相对路径，导致访问 `<workspace>/basis/BASIS.md` 而失败。

- Boundary：打开子代理会话（`openResource`）与无产物的普通卡片不受影响；在多案件工作区中打开产物必须解析到当前案件 `runPath`（或 `runs/<slug>/<rel>`）。
- Falsification：若 `ExpertToolCard` 点击打开产物向 `openFile`/`openResource` 传入了包含当前案件路径的地址并能通过真实 DSH `workspaceFiles.read` 读取，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { setReact } from "./packages/bizsim-pack/src/client/react.mjs";
setReact({ createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) });
const { ExpertToolCard } = await import("./packages/bizsim-pack/src/client/surfaces/tool-views.mjs");
const opened = [];
const el = ExpertToolCard({
  t: (k) => k,
  toolName: "analyst",
  sessionId: "session-1",
  block: { kind: "tool-result", isError: false, call: { args: { description: "Analyze", prompt: "Inspect runs/case-rich/basis/BASIS.md" } }, content: [] },
  openFile: (p) => opened.push(p),
});
function walk(node) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (typeof node.props?.onClick === "function") node.props.onClick();
  walk(node.props?.children);
}
walk(el);
console.log("ExpertToolCard openFile called with:", JSON.stringify(opened));
'
```

实测输出：`ExpertToolCard openFile called with: ["basis/BASIS.md"]`（且在运行态 DSH RPC `workspaceFiles/read` 中读取 `"basis/BASIS.md"` 返回 `workspace-file/not-found`）。

## 本该红的检查

`tests/` 仅在组件单元测试中断言 `openFile` 回调收到了 `'basis/BASIS.md'` 字符串，未对照 `vendor/dsh` `ui-chat` `openFile` 实际按工作区 `session.cwd` 解析的宿主行为。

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
