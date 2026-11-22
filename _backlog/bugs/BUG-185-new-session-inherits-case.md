---
status: 需要人
opened: 2026-11-21
severity: P1
fix: none
blocked_by: human:owner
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

**决策：`需要人`。** 三个可行方向都需要用户/上游拍板：

1. **上游 DSH**：blank 复用排除 effective directory 已偏离 `header.cwd` 的会话（推荐；
   这是 DSH 的 session 语义）。
2. **产品**：pack 打开 view 时改开 owner 会话，或要求 DSH 提供“不可复用 blank”的公开
   入口；前者会改变 view 的只读会话边界。
3. **接受**：新会话回到当前 blank 案件，改 spec/预期；不推荐，和 J12 的 no-case 期望冲突。

owner：`packages/bizsim-pack/src/host/workspace.mjs` 的 `resolveRunForSession`
（以及 `enterSession` 对 `workingDirectory.set` 的使用方式；必要时回报
`vendor/dsh` 的 working-directory projection 继承问题）。
boundary：**显式 bind** 的会话仍必须读到自己的 run；`mode: view` 打开的只读案件仍必须
可看；另一个会话拥有的 run 仍不能被新会话静默认领；`state.session_id` 不得被这个
修复改写；项目 workspace 下真正多 run 的 no-run 仍回 404 `no-run`。
证伪：如果新会话的 `workingDirectory.get` 返回 null 且路由回 404 `no-run`，本判断不成立。

## 决策备忘（2026-11-22 只读诊断；状态保持 `需要人`）

本轮只读重放，不改代码、不改状态：

- `runtime/harness-home/storages/session_projcache/sessions/` 的 121 个缓存会话里，**65 个**
  同时满足 `identity.cwd` = 项目目录、`workingDirectory.val` = `.../runs/case-<slug>`、
  `sessionListMetadata.blank: true`。也就是说“blank 会话的有效目录是某个案件”不是一次事故，
  而是 view 打开留下的常态。
- vendor 的复用谓词在 `vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts` 的
  `createInWorkspace`：`summary.blank && summary.cwd === workspace.path`（再按 preset/archived
  过滤），**不比较 effective working directory**。pack 的 `enterSession`（view）只
  `workingDirectory.set`、不开 turn；`blank` 只在 `turn/start` 翻 false。两者组合即本卡症状。
- pack 侧没有公开的“把该 blank 标成不可复用”入口；`state.session_id` 仍是 owner 会话，
  所以严格 ownership 会破坏 view。

三个方向（供拍板）：

1. **上游 DSH（推荐）**：`createInWorkspace` 的 blank 复用排除 effective directory 已偏离
   `summary.cwd` 的会话（或给 `enterSession` 一个公开的“不可复用 blank”入口）。
   代价：vendor/上游版本；收益：一次修好所有“新会话回到旧案件”的实例。
2. **产品**：pack 打开 view 时改开 owner 会话，或要求 DSH 提供上述入口。
   代价：改变 view 的只读会话边界；收益：不依赖上游。
3. **接受**：改 spec/预期，让“新会话回到当前 blank 案件”成为产品行为。代价：与 spec 的
   no-case 空态和 J12 冲突；不推荐。

拍板后：方向 1/2 开对应 change（同步 `openspec/specs/cockpit/spec.md` 的会话/空态要求）；
方向 3 是 spec 变更（issue，不是 bug fix）。在此之前本卡保持 `需要人`。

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

- 永久回归: `tests/lib/cockpit/cockpit.e2e.mjs` :: `a new session in the same project does not inherit the previous case`
  （host 侧可复用 `tests/lib/host/host-workspace.spec.mjs` 的夹具）；必须覆盖：S1 打开 run → S2 新建 →
  `resolveRunForSession(S2)` 不是 `case-rich`，且 `/bizsim/projection?session=S2` 回
  404 `no-run`。
- boundary: 显式 bind 的 S1 仍返回自己的 run；`mode: view` 的只读打开仍可读；
  `state.session_id` 不变；多 run workspace 的 no-run 仍 404 `no-run`。

## 红绿证据

（待修；本卡只登记，不修。）

## 决策

- 2026-11-22：用户选 **A**（上游 DSH 修 blank 复用），见
  [2026-11-22-dsh-blank-session-reuse](../issues/2026-11-22-dsh-blank-session-reuse.md)。
- 本卡保持 `需要人`，直到 DSH 上游确认修复并 pin 新版本；届时重跑 J12，
  再决定是否新建 fix change（若语义改变，按新契约开卡）。
- 不做 pack-only workaround：严格 ownership 会破坏 `mode: view`，pack 也没有公开的
  non-blank 标记入口。

## 修复关联

- owner: `packages/bizsim-pack/src/host/workspace.mjs`（`resolveRunForSession` / `enterSession`）
- 路由: `packages/bizsim-pack/src/cockpit/routes.mjs`（`bindRoute` 把 `?session=` 改写成 `?run=`）
- 客户端: `packages/bizsim-pack/src/client/store.mjs`（`session:<id>` 的 key 假定 host 解析正确）
- 相邻消费者: `probes/e2e/journey.mjs` J12；`tests/lib/cockpit/` 的 no-case 场景
- 关联 spec: `openspec/specs/cockpit/spec.md` “A session without a case reads as empty”
- 本地证据: `runtime/e2e/journey/J12-no-case-session.png`、`runtime/e2e/journey/report.json`（gitignored）
