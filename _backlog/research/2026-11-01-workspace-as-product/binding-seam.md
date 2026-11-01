---
topic: Session-to-run binding seam for the workspace model
intent: Prove from host source that a session opened on a workspace can be moved onto its run bundle before the first model request, name the exact APIs and failure modes, and remove the two assumptions that would otherwise break the workspace-session change.
---

# 绑定缝：从 workspace 到 run bundle

- date: 2026-11-01
- 服务：[workspace-session](../../_archive/issues/2026-11-01-workspace-session.md)（change `workspace-session`）
- 证据：**C**（宿主源码阅读）。运行证据待 U-1/U-2/U-3/U-5 探针；本页第 6 节给出探针的断言清单。

## 0. 结论

1. **不需要依赖事件时序。** `ctx.agents.get(sessionId)` 在会话创建解析完成时一定拿得到 live Agent（注册先于 `agent/created` 广播），所以「创建完再绑定」是可靠的。
2. **绑定仍然早于首个请求。** 会话创建后到用户发出第一条消息之间没有模型请求；我们的 cockpit 也不自动发首条消息。
3. **DSH 会自己告诉模型目录变了。** `workingDirectory.set` 提交 `working-directory/change` 并往 inbox 入队一条通知，产品不需要伪造一条「请读 AGENTS.md」的消息。
4. **产品不写 `setup.json`。** 页面里选目录只写 DSH workspace registry（按 canonical path 幂等）和浏览器记忆；部署记录的默认值只能由 CLI 写。这样保持「一个文件一个写者」。
5. **`agent/created` 不是主路径，是重试钩子。** 它抛错会让 agent 创建失败，所以监听器必须吞掉一切异常。

## 1. 实际调用链（读源码得到）

```text
client  sessions.create({ workspaceId, agentPreset: 'lead' })
  server  workspaceRegistry.get(id) → cwd = workspace.path        （session-controller/src/commands.ts）
          session header.cwd = workspace.path
          agent 进入 registry（store.set）                        （agent/src/index.ts，先于 created 广播）
          agent/created listeners（串行、await、抛错即回滚）
  returns sessionId
client  POST /bizsim/session/<id>/enter { run }
  host    agents.get(sessionId) → Agent
          workingDirectory.set(agent, runDir)                     （working-directory/src/index.ts）
            ├─ 断言目录存在（否则抛）
            ├─ append 'working-directory/change'
            └─ inbox 入队 "The working directory changed from … to …"
user    first message
  agent/pre-step → workingDirectory.ensure(agent) → cwd = run
                 → agent-instructions 从 project root 展开到 run
```

关键点：`sessionProjections.register({ key: 'workingDirectory', init: header => header.cwd ?? null })` —— **会话一建好，有效目录就是 workspace**，所以绑定是「从 workspace 走进 run」，不是从零设值。

## 2. 为什么 enter 之后再设还来得及

- `sessions.create` 只建会话与 agent，不产生模型请求。
- 首个请求由首条用户消息触发。cockpit 打开会话后等用户输入，不发 kickoff 消息。
- 因此 `set` 与首个 `agent/pre-step` 之间隔着一次用户操作，窗口是「人类级」的，不是「毫秒级」的。

唯一例外：如果将来产品自己做「开箱即跑」的自动首条消息，就必须改成在创建前拿到 run 并在 `agent/created` 里绑。这一条写进 design 的 Non-Goals，避免以后悄悄引入。

## 3. 失败模式与应有的行为

| 情况 | 行为 |
|---|---|
| `agents.get(id)` 为 undefined（会话已被回收/从未创建） | route 返回 4xx + 可诊断信息；不建会话、不重试 |
| run 目录不存在或不是目录 | `set` 抛错 → route 返回 4xx 点名路径；会话保持在工作目录 = workspace，仍可用 |
| run 在 workspace 之外 | route 先校验包含关系，拒绝，不调 `set` |
| `workingDirectory` 服务缺失（裁剪/headless profile） | 不绑定；cockpit 用显式 run 参数投影；必要时注入一条 sourced 指针（最后手段） |
| resume（页面重开） | 目录已持久化在 session log；`ensure` 校验，run 丢了就回退到 workspace |
| `agent/created` 监听器执行 | 必须 try/catch；只能返回 undefined；不得 await `whenIdle()` 或自身 disposal |

## 4. 不写 `setup.json` 的理由（对原方案的修正）

原方案让页面 `POST /bizsim/workspace` 把选择写进部署记录，制造了第二个写者。修正后：

| 来源 | 谁写 | 用途 |
|---|---|---|
| `BSIM_WORKSPACE` | `bsim start` 设置 | 本次启动的默认 |
| `setup.json#workspace` | 只有 `bsim setup --workspace` / `bsim workspace use` | 跨启动的默认（CLI 拥有） |
| DSH workspace registry | 客户端 `workspaces.create`（幂等） | 用户点过的项目都能在首页再次出现，**与端口/浏览器无关** |
| 浏览器记忆 | 客户端 | 「上次打开的是哪个 run」，纯 UI 偏好；换 origin 会丢，可接受 |

于是 `GET /bizsim/workspace` 是只读的：`env → setup 记录 → null`。没有 `POST`，没有新写者，没有新威胁面。

## 5. 对 requirement 的影响

只有一条新增 requirement（`host-boundary`：The host half binds a session to its run bundle）和一条修改（`cockpit`：projection 的来源从 `session.cwd` 改成「绑定的 run，缺省单 run」）。`workingDirectory.set` 本身是宿主既有能力，不构成产品契约。

## 6. 探针断言清单（`probes/e2e/workspace-session.mjs`）

1. 建临时 home + 临时 workspace，`bsim init --workspace` 造一个 run；
2. `sessions.create({ workspaceId })` 后调 enter；
3. 断言 session log 出现 `working-directory/change`，`cwd` 等于 run 绝对路径；
4. 断言首个请求的 baseline 含 run 的 `AGENTS.md` 与 `CURRENT.md`，且含用户自带的 `AGENTS.md`（若放置）；
5. 三次写：`<ws>/runs/case-x/tmp.txt` 成功、`<ws>/note.md` 成功、`<ws>/../outside.txt` 失败；
6. 记录实际输出到 `_backlog/research/` 的证据材料，change 的 Delivery Record 只写实际跑过的。

## 7. 已关闭与仍待运行

**已关闭（静态）**

- 客户端怎么知道有效工作目录：session summary 带 `projections?: SessionProjectionHints`，其中 `values` 是「provider-validated values」的投影 wire 视图；`workingDirectory` 注册时提供了 `wire: { viewSchema, view }`。所以 cockpit 读 `session.projections.values.workingDirectory` 即可，不必自己跟踪绑定；读不到就退回 enter 的返回值。**契约不变，只是实现选择变优。**

**仍待一次组合层运行（P0）**

- `U-1` 时序：`sessions.create` → enter → 首个 pre-step 之间目录是否已切换。
- `U-3` 写边界：`<ws>` 内可写、外部被拒。
- `U-5` 用户 `AGENTS.md` 与 run 手册共存时的实际注入清单。
- 机制层已有宿主测试证据（`working-directory` 22 项、`agent-instructions` 182 项全绿），见 [dsh-mechanisms](dsh-mechanisms.md) §3.5。
