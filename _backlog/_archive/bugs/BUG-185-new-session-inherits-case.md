---
status: 已修
opened: 2026-11-21
severity: P1
fix: case-view-transient
review: agent
reviewed: 2026-11-22
reviewer: agent
review_note: self-review; backlog:prove-red BUG-185-new-session-inherits-case RED (not ok 1 - the cases page opens a transient viewer session) then GREEN; cockpit-client 45/45; viewer created by cwd, not workspace membership; explicit bind/view and legacy cwd-is-run unchanged
---

# BUG-185: A new session in the same project inherits the previous case and never reaches the no-case state

## 症状

从一个已打开的案件返回，点「新会话」后，主区是空的新会话（工作区 chip `project`），
右侧 BizSim Cockpit 却仍显示上一个案件的决策简报，标题仍是 `决策评审 · case-rich`。
页面内的同源请求直接证明这不是“旧画面没刷新”：

```text
GET /bizsim/projection?session=<session-id>
200 { run: { id: "case-rich", path: ".../runs/case-rich" }, ... }
```

该新会话的 session log 头部 `cwd` 是项目目录、不是 run：

```text
id: <session-id>
cwd: <project-dir>
agentPreset: lead
```

这违反 `openspec/specs/cockpit/spec.md` 的
“A session without a case reads as empty, not as an error” → “The first screen before
any case：THEN it shows the no-case empty state and its next step”。用户无法从常见
「打开案件 → 新会话」路径到达 no-case 空态；新会话会静默继承上一个案件，且没有
“这是旧案件 / 只读查看”的提示。

复现页面截图：`runtime/e2e/journey/J12-no-case-session.png`（本地证据，gitignored）。

## 根因

触发：同一 project workspace 里先打开一个**别人拥有的**案件（`mode: view`），再点
「新会话」。

证据（本地 session projection cache；路径与 id 用占位符）：
`runtime/harness-home/storages/session_projcache/sessions/<session-a>.json`
的 `identity.cwd` 是 project，`inheritedEventCount: 0`，但 `workingDirectory.val` 是
`.../runs/case-rich`，`sessionListMetadata.blank: true`；`case-rich/state.json` 的
`session_id` 是 `<session-b>`，不是 `<session-a>`。也就是说 `<session-a>` 是一个**没有开
turn 的 view 会话**，它仍是 blank；DSH 的“新会话”按
`summary.blank && summary.cwd === workspace.path` 复用它
（`ui-workspace/src/client/navigation.ts` 的 `createInWorkspace`；`summary.cwd`
取 `header.cwd`，blank 只在 `turn/start` 时翻 false）。复用的仍是同一个 `<session-a>`，
它的 effective directory 仍是 case-rich，所以
`/bizsim/projection?session=<session-a>` 返回案件。

机制：这是 DSH 的 blank-session 复用与 pack 的 view binding 的组合；不是
`resolveRunForSession` 把“另一个会话”的 run 误当 binding。`state.session_id` 是
`<session-b>`，而 view 会话本来就不拥有 run；加严格 ownership 会直接破坏 `mode: view`。
pack 没有公开的“把这个会话标成非 blank”的入口（blank 只在 `turn/start` 翻转），
vendor 只读，无法在 pack 侧做出干净修复。

owner：DSH 的 blank-session 复用（`sessionListMetadata`/`summary.cwd`）与 pack 的
`enterSession` view 语义交界；不是单个 `resolveRunForSession` 分支。

boundary：显式 bind 的会话仍读自己的 run；`mode: view` 仍可读；另一个会话拥有的 run
仍不能被静默认领；`state.session_id` 不改；多 run 的 no-run 仍 404。

证伪：若复用后的会话 id 与打开案件时的 id 不同，或 `summary.cwd` 变成 run 而不复用，
则本判断不成立。

## 修复选择（2026-11-22）

用户要求完全修复，不依赖上游。采用 **transient viewer session**：

- `openCase` 从 Cases 打开案件时用 `sessions.create({ cwd: workspacePath, agentPreset: 'lead' })`，
  不传 `workspaceId`。DSH 的 blank 复用只挑 `workspace.sessionIds` 里的会话
  (`createInWorkspace`)，这个 viewer 不在其中，因此「新会话」不会再选到它。
- viewer 的 `header.cwd` 仍是 project（不是 run），`enterSession` 仍用 `mode: view`
  设置 `workingDirectory`；`state.session_id` 不改；显式 bind 仍读自己的 run；
  legacy cwd-is-run 仍拒绝。
- viewer 的 main view 由 `uiWorkspace.openSession` 打开；Cases 页是它的入口，不从
  workspace session 树复用。
- 上游 issue [2026-11-22-dsh-blank-session-reuse](../../issues/2026-11-22-dsh-blank-session-reuse.md)
  保留为语义改进（blank 复用不看 effective directory），但不再是本卡的阻塞项。

这修的是“Cases 打开案件留下可复用 blank”这个实际入口；不动 DSH vendor，不伪造 turn，
不改 ownership，不 archive 当前会话。

## 复现

真实入口（dev GUI + 真实 host）：

1. `bash tools/dev/gui.sh --json`，用 `runtime/e2e-operator/project` 作为已注册 workspace；
2. 在 `案件` 页打开 `case-rich`（会创建 session S1 并 `POST /bizsim/session/enter`）；
3. 点左上「新会话」创建 S2；
4. 打开右侧栏 → `BizSim Cockpit`。

Observed：Cockpit 标题 `决策评审 · case-rich`，正文是 S1 的 brief；页面内
`fetch('/bizsim/projection?session=<S2>')` 返回 200 和 `case-rich`。
Expected：`这个会话还没有打开案件`（no-case 空态），路由 404 `no-run`。

可重复的自动化入口：`node probes/e2e/journey.mjs --only J12`（本轮新增的旅程）。

## 本该红的检查

浏览器旅程没有“开案 → 新会话 → Cockpit”这一条；`tests/lib/cockpit/*` 用合成 session
直接喂 cwd/run，不经过 host 的 working-directory 继承；`tests/lib/host/*` 覆盖了
`enterSession` 的 bind/view/owner，但没有覆盖“同一 workspace 的第二个会话没有显式
binding 时不得继承前一个会话的 effective directory”。这是入口组合面的空洞，不是
单函数断言缺失。

## 修复编组

- 编组: solo
- 共同契约: a session's run resolution is scoped to that session's explicit binding; a workspace-level effective directory may not silently bind a different session.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `the cases page opens a transient viewer session`
  （`openCase` 用 `cwd: workspacePath`，不传 `workspaceId`；`cases.mjs` 把
  `item.workspace.path` 传下来；新会话因此不会选到 viewer）。
- 边界: 显式 bind 的 S1 仍读自己的 run；`mode: view` 的 viewer 仍可读；`state.session_id`
  不变；legacy cwd-is-run 仍拒绝；多 run 的 no-run 仍 404 `no-run`。
- 页面: J12 在 dev GUI 复测；本轮用 client contract + viewer 不挂 workspace 的机制，
  页面观察若未跑，证据等级按实际写。

## 红绿证据

- 先红: `f08f49f` 的 `node --test --test-name-pattern="the cases page opens a transient viewer session" tests/contracts/cockpit-client.spec.mjs`：`actual { workspaceId: 'workspace-1', agentPreset: 'lead' }` vs `expected { cwd: '/ws', agentPreset: 'lead' }`。
- 后绿: 同一 case 1/1；`cockpit-client` 45/45；`client-modules` 4/4；bundle 3081 行，含 `workspacePath: item.workspace.path`。
- 变异: `pnpm backlog:prove-red BUG-185-new-session-inherits-case`: `RED (not ok 1 - the cases page opens a transient viewer session)` then `GREEN (tests/contracts/cockpit-client.spec.mjs :: ...)`。

```diff
diff --git a/packages/bizsim-pack/src/client/client.js b/packages/bizsim-pack/src/client/client.js
index a017b45a..06aeef63 100644
--- a/packages/bizsim-pack/src/client/client.js
+++ b/packages/bizsim-pack/src/client/client.js
@@ -2385,9 +2385,7 @@ function openCase(ctx, workspaceId, runPath, options) {
           : null;
         if (match && match.path) workspacePath = match.path;
       }
-      var request = workspacePath
-        ? { cwd: workspacePath, agentPreset: 'lead' }
-        : { workspaceId: workspaceId, agentPreset: 'lead' };
+      var request = { workspaceId: workspaceId, agentPreset: 'lead' };
       return Promise.resolve()
         .then(function () {
           return sessions.create(request);
diff --git a/packages/bizsim-pack/src/client/surfaces/actions.mjs b/packages/bizsim-pack/src/client/surfaces/actions.mjs
index 81d1bf99..12c82412 100644
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -17,9 +17,7 @@ export function openCase(ctx, workspaceId, runPath, options) {
           : null;
         if (match && match.path) workspacePath = match.path;
       }
-      var request = workspacePath
-        ? { cwd: workspacePath, agentPreset: 'lead' }
-        : { workspaceId: workspaceId, agentPreset: 'lead' };
+      var request = { workspaceId: workspaceId, agentPreset: 'lead' };
       return Promise.resolve()
         .then(function () {
           return sessions.create(request);
```


## 决策

- 2026-11-22：用户先选 A（上游），随后要求完全修复；改为上面的 **transient viewer**，
  不依赖上游。上游 issue 保留为语义改进，不是阻塞。

## 修复关联

- owner: `packages/bizsim-pack/src/client/actions.mjs`（`openCase` 建 transient viewer）+ `surfaces/cases.mjs`（传 `workspacePath`）
- 路由: `packages/bizsim-pack/src/cockpit/routes.mjs`（`bindRoute` 把 `?session=` 改写成 `?run=`）
- 回归: `tests/contracts/cockpit-client.spec.mjs`
- 相邻消费者: `probes/e2e/journey.mjs` J12；`tests/lib/cockpit/` 的 no-case 场景
- 关联 spec: `openspec/specs/cockpit/spec.md` “The Cases page opens a transient viewer session”
- 本地证据: `runtime/e2e/journey/J12-no-case-session.png`、`runtime/e2e/journey/report.json`（gitignored）
