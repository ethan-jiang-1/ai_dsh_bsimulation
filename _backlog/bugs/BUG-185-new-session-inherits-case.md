---
status: 调查中
opened: 2026-11-21
severity: P1
fix: none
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

触发：同一项目 workspace 里先打开一个案件（`POST /bizsim/session/enter` 把该会话的
effective working directory 指向 run），再点「新会话」创建第二个会话。

机制：`resolveRunForSession`（`packages/bizsim-pack/src/host/workspace.mjs`）在
session 的 header.cwd 不是 run 时，先查 `workingDirectory.get(session)`；如果返回一个
run，就直接当 `source: 'binding'`。新会话本身没有 bound run，但 working-directory
服务返回了上一个会话设置/继承的 run，于是 `/bizsim/projection?session=<new>` 被
`bindRoute` 改写成 `?run=<case-rich>` 并返回 200。客户端按 `session:<id>` 请求，
拿到什么就渲染什么，没有第二道所有权检查；因此它无法区分“本会话绑定的 run”和
“同 workspace 上一个会话残留的 effective directory”。

责任分层：直接触发点是 pack 的 `resolveRunForSession` 把 `workingDirectory.get`
当成显式 binding，没有校验 `state.session_id` 是否属于该会话；但 working-directory
projection 为什么在新会话里是 case-rich（而不是它自己 header.cwd 的 project），
需要 owner 回查 DSH 的 session projection 是否在新建会话时继承了当前会话状态。
本卡不把根因只归给 pack；修复至少要在 pack 侧加所有权/显式 view 的判定，并确认
vendor 侧是否需要重置。

owner：`packages/bizsim-pack/src/host/workspace.mjs` 的 `resolveRunForSession`
（以及 `enterSession` 对 `workingDirectory.set` 的使用方式；必要时回报
`vendor/dsh` 的 working-directory projection 继承问题）。
boundary：**显式 bind** 的会话仍必须读到自己的 run；`mode: view` 打开的只读案件仍必须
可看；另一个会话拥有的 run 仍不能被新会话静默认领；`state.session_id` 不得被这个
修复改写；项目 workspace 下真正多 run 的 no-run 仍回 404 `no-run`。
证伪：如果新会话的 `workingDirectory.get` 返回 null 且路由回 404 `no-run`，本判断不成立。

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

## 修复关联

- owner: `packages/bizsim-pack/src/host/workspace.mjs`（`resolveRunForSession` / `enterSession`）
- 路由: `packages/bizsim-pack/src/cockpit/routes.mjs`（`bindRoute` 把 `?session=` 改写成 `?run=`）
- 客户端: `packages/bizsim-pack/src/client/store.mjs`（`session:<id>` 的 key 假定 host 解析正确）
- 相邻消费者: `probes/e2e/journey.mjs` J12；`tests/lib/cockpit/` 的 no-case 场景
- 关联 spec: `openspec/specs/cockpit/spec.md` “A session without a case reads as empty”
- 本地证据: `runtime/e2e/journey/J12-no-case-session.png`、`runtime/e2e/journey/report.json`（gitignored）
