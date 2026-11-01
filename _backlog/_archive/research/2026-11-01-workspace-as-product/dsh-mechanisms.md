---
topic: DSH mechanisms that decide where BizSim data can live
intent: Record the exact host behaviors (sandbox root, working directory, instruction loading, agent creation, workspace registry, directory picker, first-use) that constrain the workspace model, with source paths, evidence grade, and the probes that would close the open ones.
---

# DSH 机制证据

- date: 2026-11-01
- 证据分级沿用 FAQ 26：**T** 可复现实验 · **C** 当前 DSH docs/types/源码 · **H** 历史记录 · **P** 未实现提案 · **S** 第三方源码 · **R** 第三方声明 · **U** 未确认。
- 本轮全部是 **C**；**没有任何 T**。凡标 **U** 的，是在写契约之前必须先跑的探针。

## 1. 机制表

| # | 机制 | 事实（原文要点） | 出处 | 对本设计的含义 |
|---|---|---|---|---|
| M1 | profile 是组合，不是隔离 | profile 选有序 bundle + patch 层；同一 `$DSH_HOME` 下 profile 共享 session / workspace registry / 凭据 | FAQ 26 §10/§15/§16（`_faq_on_digested/26_plugin-as-product/10-foundations/`） | 数据边界只能靠目录约定与归属规则，不能靠 profile 名 |
| M2 | 写根是 header cwd | `workspace-write` 允许写 workspace root + 平台临时区；`workspaceRoot` 来自调用 session 的**不可变 cwd** | [sandbox.md](../../../../vendor/dsh/docs/subsystems/sandbox.md) | 模型要能写用户项目，`header.cwd` 必须是 workspace |
| M3 | 读不被写围栏限制 | 写围栏只管写；读取不受同一 fence 约束 | [sandbox.md](../../../../vendor/dsh/docs/subsystems/sandbox.md) + FAQ 26 §17 | 「能读用户项目」不需要额外设计；「能写」才需要 |
| M4 | 有效工作目录可改 | header 标识原始项目；`working-directory/change` 记录后续目录操作使用的有效目录；`ctx.workingDirectory.set(agent, path)` 校验并记录 | [working-directory.md](../../../../vendor/dsh/docs/subsystems/working-directory.md) | 这是把「项目身份」和「当前操作目录」分开的官方通道 |
| M5 | 相对操作、skills、指令发现跟有效目录 | "Relative filesystem operations, newly started processes, instruction discovery, skills, and file completion use the active directory … Sandbox writable roots and project membership remain anchored to the original project." | [working-directory.md](../../../../vendor/dsh/docs/subsystems/working-directory.md) | 工作目录设成 run bundle ⇒ 注入与相对路径都对；写根仍是 workspace |
| M6 | 指令链按目录展开 | 首请求注入 `$DSH_HOME/AGENTS.md` → agents home，然后 project root 到 session working directory，broad→specific；改工作目录会在下一个请求前重载 | [agent-instructions README](../../../../vendor/dsh/packages/context/agent-instructions/README.md) | `CURRENT.md` 之所以被注入，是因为它被加进 candidates 且工作目录在 case 里 |
| M7 | 根标记默认 `.git` | `projectRootMarkers: ['.git']`；找不到标记会继续向上；candidates 与 `maxBytes` 可配 | 同上 | 用户项目没有 `.git` 时，链会从更高层展开；最具体的 run 手册仍优先 |
| M8 | `agent/created` 是串行、早于首轮，且**抛错会失败创建** | 监听器按序 await，AgentLoop 在所有监听器结束前扣住排队输入；"A throw or rejection fails creation and skips later listeners"；`source` 覆盖 fresh / resume / clear / compaction；禁止 await `whenIdle()` 或自己 owner 的 disposal | [core.md](../../../../vendor/dsh/docs/subsystems/core.md) §agent/created | 这是「发布后、首轮前」唯一的稳定绑定窗口；**绑定监听器必须自己吞掉一切异常**，否则 user 建不出 session |
| M9 | WorkspaceId 不是路径 | `WorkspaceId` 是生成 uuid，永不是路径；`workspace.create({path})` 要求目录已存在且绝对 | [workspace.md](../../../../vendor/dsh/docs/subsystems/workspace.md) + FAQ 26 §15 | 产品不能用 registry id 当 project id；路径是路径，id 是登记身份 |
| M10 | session 位置二选一 | `workspaceId`（取 canonical path 并 attach）与 `cwd`（只给起始目录）互斥 | FAQ 26 §16 + `26_plugin-as-product/90-advisor/00-index.md` | onboarding 两路都要支持；attach 失败要保留已建 session id |
| M11 | picker 有两种能力 | `pick()` 返回绝对路径或 null（取消）；browse 用 `list()` / `createDirectory()`；组合不支持的 verb 会被拒绝而不是近似替代 | [workspace.md](../../../../vendor/dsh/docs/subsystems/workspace.md) §DirectoryPicker | onboarding 必须写 native/browse 两条分支，取消不写盘 |
| M12 | Web 首用自建默认 workspace | 仅当 registry 为空且无 session 历史时 `initializeDefault()`，解析 Documents 下的 `deepseek-harness/default-workspace` | FAQ 26 §16（`16-startup-resolution.md`） | 产品入口必须是自己的 onboarding，不能依赖首页默认 |
| M13 | 卸载不删用户数据 | 移除 bundle 只改 profile；不删项目文件、workspace 内容或 session | FAQ 26 §18 | 手册的卸载段必须写「case 不会被删」 |
| M14 | 我们的 preset 已依赖「工作目录 = case」 | Lead preset 把 `CURRENT.md` 加进 `instructionFileCandidates`；persona 写「工作目录就是一个 case」 | [presets/lead/preset.patch.yml](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml) | 改模型必须同步改 persona 与候选清单，否则手册不再注入 |
| M15 | 投影初值就是 header cwd | `sessionProjections.register({ key: 'workingDirectory', init: header => header.cwd ?? null, … })` | [working-directory/src/index.ts](../../../../vendor/dsh/packages/session/working-directory/src/index.ts) | 会话一建好，有效目录 = workspace；绑定是「从 workspace 走进 run」，不是从零设值 |
| M16 | `set` 会留事件并发通知 | `set(agent, path)` 校验目录存在后 `commit`：追加 `working-directory/change`，并向 inbox 入队一条 “The working directory changed from … to …” 的用户上下文 | 同上 | 绑定成功后模型**自动知道**自己在哪个 run；不需要产品再注入一条指路消息 |
| M17 | 指令链在 pre-step 取当前目录 | `agent/pre-step` 里 `const cwd = await ctx.workingDirectory.ensure(agent, signal)`，再 `findProjectRoot(cwd)` 展开 baseline | [agent-instructions/src/index.ts](../../../../vendor/dsh/packages/context/agent-instructions/src/index.ts) | 只要 set 早于首个 pre-step，`AGENTS.md` / `CURRENT.md` 就按 run bundle 注入 |
| M18 | `workspace.create` 按路径幂等 | `create()` 先 `realpathNormalize`，`createCanonical` 遍历已有实体，`entity.path === canonical` 直接返回 | [workspace/src/index.ts](../../../../vendor/dsh/packages/workspace/workspace/src/index.ts) | 客户端可以无脑 `workspaces.create({path})`，不会产生重复登记 |
| M19 | session 位置二选一且有失败态 | `session.create` 传 `workspaceId` 与 `cwd` 同时存在即 `gateway/bad-request`；attach 失败抛 `session/workspace-attach-failed`，payload 带已创建的 `sessionId` | [session-controller/src/commands.ts](../../../../vendor/dsh/packages/api/session-controller/src/commands.ts) | onboarding 必须处理「session 已建、attach 失败」并保留 id，不能盲目重试 |
| M20 | 按 session id 取 live Agent 是公开 API | `ctx.agents: AgentRegistry`；`get(id: SessionId): Agent \| undefined`（另有 `list()` / `roots()`）；typert 用同一个 `get` 解析 `agentId` | [agent/src/index.ts](../../../../vendor/dsh/packages/core/agent/src/index.ts) §AgentRegistry | enter route 不需要自己维护 session→agent 表：`agents.get(sessionId)` 直接给 agent |
| M21 | registry 写入早于 created 广播 | `store.set(id, entry)` 在 `agent/created` 广播之前完成；注释写明 "Marking happens before the created emit" | 同上 | `sessions.create` 解析返回时 `agents.get(id)` 必命中；`agent/created` 只是重试钩子，不是主路径 |

## 2. 三条关键机制的展开

### 2.1 写根 = header cwd（M2/M3）

沙箱模式只治理文件效果：`read-only` / `workspace-write` / `danger-full-access`。`workspace-write` 的语料是「workspace root + backend temp」。root 的来源是 session 的不可变 cwd，deployment config 只是无 session 时的 fallback。

**推论**：`header.cwd` 选错，后面所有工具权限设计都白做。选 run bundle ⇒ 用户项目其它位置不可写；选 workspace ⇒ 全部可写，但注入链要从别处补。

### 2.2 有效工作目录是「操作中心」（M4/M5/M6）

DSH 明确把两件事分开：

- **项目身份**（immutable header cwd）：sandbox 写根、project membership；
- **当前目录**（working directory）：相对路径、新进程、**指令发现**、skills、补全。

并且「改工作目录会在下一个请求前重新加载指令链」。这就是 A/B 约束可以同时满足的原因：`set` 到 run bundle，注入与相对操作都在 run 里，写权限仍在整个 workspace。

需要注意：`set` 会写一条 `working-directory/change` 事件（durable），所以恢复 session 时目录仍在 run bundle；若 run 被移动/删除，`ensure(agent)` 会校验并回退到原始项目（workspace）——这是可接受的降级。

### 2.3 绑定窗口（M8/M15/M16/M17）

`agent/created` 是 serial 事件，且在排队的输入被处理之前 await。它拿到 `{agent}`，正好可以调 `workingDirectory.set(agent, runDir)`，赶在首个 prompt 组装前。

代码路径已经读实（**C**，不是猜测）：

1. 会话创建时投影初值 = `header.cwd` = workspace（M15）；
2. `agent/created` 里 `set(agent, runDir)` 校验目录存在 → `commit`：写 `working-directory/change` + 入队一条变更通知（M16）；
3. 首个 `agent/pre-step` 用 `ensure(agent)` 取当前目录，从 project root 展开到该目录（M17）；
4. 模型在首个请求里同时看到「工作目录已变到 run」的通知和 run 的 `AGENTS.md` / `CURRENT.md`。

剩下的风险只有时序（`agent/created` 是否一定早于首个 pre-step）与失败态（run 目录不可用）。所以仍要一次运行证据，但**不再是「方案是否成立」的问题，而是「在这版宿主上是否按预期顺序发生」的问题**。

「谁告诉 host 绑哪个 run」也已读实（M20/M21）：`agent/created` 的 payload 没有产品参数，但 `ctx.agents.get(sessionId)` 是公开 API，且 agent 在 `created` 广播前就进了 registry，所以 `sessions.create` 解析返回后立刻绑定是可靠的。

- 主路径：客户端 `sessions.create` 后调 `POST /bizsim/session/<id>/enter {run}` → `agents.get(id)` → `workingDirectory.set`。**不依赖事件时序。**
- 重试钩子：`agents.get` 落空（极端情况）时记意图，在 `agent/created` / 首次 `session/event` 再试一次；监听器必须吞异常（M8）。
- 兜底：workspace 里只有一个 run 时直接用它；多个且无绑定时不猜，交给界面选。
- headless：没有客户端，规则同兜底；`bsim` 侧始终显式给 run 路径。

## 3. 与 FAQ 26 的对照

| FAQ 26 的结论 | 本设计的回应 | 残留风险 |
|---|---|---|
| profile 不是隔离边界（§10） | 不靠 profile 隔离；数据边界 = workspace 目录 + 归属规则 | 同一 home 多 profile 打开同一 workspace 时，谁的默认？→ 记在 setup.json，按 profile 分 |
| 四个「目录」不是一个根（§16） | 显式区分 workspace / header.cwd / working dir / 产品根，并在数据卡里各占一行 | 文档容易再次混用 → 术语改动（DR-2） |
| DSH Workspace 只是登记，不给权限（§15） | 登记只为侧栏/分组；写权限来自 sandbox policy | 用户可能误以为「加进侧栏=授权」→ 文案说清 |
| 产品自建目录选择要处理缺失/权限/取消（§16） | 解析链 + 不代建 + 取消可恢复 | 需要真实 picker 证据（U-4） |
| 安装/卸载不删用户数据（§18） | 手册与 doctor 明确边界 | 旧 `casesRoot` 迁移期的删除说明要更谨慎 |
| 四层装配状态（§35） | 上线后提供四条读回：包版本、roster、row enabled、effective config | doctor 已有前三条；第 4 条仍靠 `--dump-config` |

## 3.5 已执行的宿主测试（T）

2026-11-01 在 `vendor/dsh` 下用其自带 vitest 实跑：

| 测试文件 | 结果 | 证了什么 | 没证什么 |
|---|---|---|---|
| `packages/session/working-directory/tests/working-directory.spec.ts` | **22 passed**（1.37s） | `set` / `ensure` 的语义、事件提交、校验与失败路径在这一版宿主成立 | 我们的组合里 `agent/created` 后调 `set` 的时序 |
| `packages/context/agent-instructions/tests/agent-instructions.spec.ts` | **182 passed**（6.40s） | 指令链按目录展开、候选文件、重载在这一版宿主成立 | 我们的 run 手册在真实 session 里的注入清单 |

这是**机制层 T**；组合层仍是 C，靠 [landing-plan](landing-plan.md) 的 P0 一次运行关闭。

| `packages/sandbox/sandbox-local/tests/{local,packed-workspace-closure}.spec.ts` | **41 passed**（4.57s） | `workspace-write` 的三种后端策略都把 workspace root 加进允许集合（bwrap 还加临时区），且 root 会被 canonical 化 | 本机 Seatbelt 的实际执行（后端不可用，见下） |
| `probes/e2e/workspace-session.mjs` 的前身（`runtime/p0/`，2026-11-01） | **PASS** | 组合层：`header.cwd`=workspace、`set` 后工具 cwd=run、run 的 `AGENTS.md` 注入、项目与 run 手册共存；mock LLM 驱动，keyless | 沙箱围栏（本机无后端）、`CURRENT.md`（preset 级）、真实模型行为 |

## 4. 未验证项与关闭方式

| # | 未验证 | 为什么要紧 | 关闭探针 |
|---|---|---|---|
| U-1 | `workingDirectory.set` 在 `agent/created` 内生效且早于首个 pre-step | 绑定方案的时序前提；**调用点已确认（M15–M17），机制测试已绿（§3.5），缺的是组合层运行证据** | 临时 home + workspace，`sessions.create({cwd})` → 断言 log 里有 `working-directory/change` 且首个 request 前目录已变 |
| U-2 | 设置后首轮注入的确实是 run 的 `AGENTS.md` / `CURRENT.md` | 没有它，Lead 找不到入口；**调用点已确认（M17），缺的是注入清单的运行证据** | 同上，检查 baseline 消息里的路径清单 |
| U-3 | cwd=workspace 时能写 `runs/**` 与 `报告.md`，写外部被拒 | 产品承诺的核心；sandbox 文档已确认写根来源（M2），缺一次实测 | 同一 session 三次写（runs / 项目根 / 上级目录） |
| U-4 | browse picker 在真实构建可用、取消不写盘 | 远程/SSH 部署的唯一入口 | `pnpm test:page:dsh` + 真 Chrome |
| U-5 | 用户自带 `AGENTS.md` 与 run 手册共存 | 用户项目通常已有约定 | 同 U-2 探针，放一份用户 `AGENTS.md` |
| U-6 | Windows 路径与盘符下的解析/写根 | 已有 T-019 记录 Windows 未支持 | 只在触碰 Windows 时再证，不在本轮承诺 |

## 5. 引用清单

- DSH：[sandbox](../../../../vendor/dsh/docs/subsystems/sandbox.md)、[working-directory](../../../../vendor/dsh/docs/subsystems/working-directory.md)、[agent-instructions](../../../../vendor/dsh/packages/context/agent-instructions/README.md)、[core](../../../../vendor/dsh/docs/subsystems/core.md)、[workspace](../../../../vendor/dsh/docs/subsystems/workspace.md)
- FAQ 26（本仓之外，DSH FAQ 工作区）：
  - `_faq_on_digested/26_plugin-as-product/10-foundations/15-four-spaces.md`
  - `_faq_on_digested/26_plugin-as-product/10-foundations/16-startup-resolution.md`
  - `_faq_on_digested/26_plugin-as-product/10-foundations/17-config-layers.md`
  - `_faq_on_digested/26_plugin-as-product/30-external/35-profile-assembly-ownership.md`
  - `_faq_on_digested/26_plugin-as-product/90-advisor/93-app-plugin-walkthrough.md`
- 本仓：[80-case-data](../../../../docs/design/80-case-data.md)、[deployment spec](../../../../openspec/specs/deployment/spec.md)、[host-boundary spec](../../../../openspec/specs/host-boundary/spec.md)
