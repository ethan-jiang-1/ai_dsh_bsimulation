# Issue: 会话绑定到 workspace 里的 run bundle，cockpit 以项目目录为入口

> 立卡: 2026-11-01 | 状态: 已结 | 类型: Feature

研究：[2026-11-01-workspace-as-product](../research/2026-11-01-workspace-as-product/README.md) · 机制证据 [dsh-mechanisms](../research/2026-11-01-workspace-as-product/dsh-mechanisms.md) · 待拍板 [decision-register](../research/2026-11-01-workspace-as-product/decision-register.md)

上游卡：[workspace-placement](../_archive/issues/2026-11-01-workspace-placement.md)（先落 `workspace-placement` / `workspace-creation`，本卡才有 `<ws>/runs/` 可绑）。

## 问题与期望结果

`workspace-placement` 决定 run bundle 落在 `<workspace>/runs/` 之后，还有一个运行时缺口：**会话开在 workspace 上，但产品的一切能力都要作用在某个 run bundle 上**。

两件事必须同时成立（[dsh-mechanisms](../research/2026-11-01-workspace-as-product/dsh-mechanisms.md) M2/M5/M6）：

- `header.cwd` = workspace ⇒ `workspace-write` 的写根是整个用户项目；
- 有效工作目录 = run bundle ⇒ `AGENTS.md` / `CURRENT.md` 照旧被注入，相对路径与 `./bin/bsim` 照旧可用。

同时：

- host 半（HITL answerer、egress guard、present receipt、session link、cockpit 投影）今天把「session 目录」当 case；它必须改成「workspace → 绑定的 run」。
- cockpit 今天把「一条 DSH workspace registry 记录」当 run bundle，新建流程先建 case 目录再 `workspaces.create({path: casePath})`；它必须改成「先选/确认用户项目目录，再在里面建 run」。

期望结果（可观察）：

- 用户在页面里选一个项目目录（或产品记着上次的选择），点开/新建一个 run，会话就落在这个 workspace 上、干在这个 run 里。
- 用户在 HITL 卡上回答、在 `present` 交付、发布时读 session log，全部指向正确的 run。
- 取消选择不写盘、不建 session；目录被删/无权限时进入重选，不代建。

## 当前情况

- `src/index.js#sessionDirectoryOf` = `ctx.workingDirectory.get(session)`，回退 `session.header.cwd`；`host/session-link.mjs` 用「cwd 下有 `state.json`」判断是不是 case。
- `cockpit/new-case.mjs#resolveCaseRoot` = `BSIM_CASES` → setup 记录；`cockpit/cases.mjs` 读客户端 POST 的 run 路径；client 的 `createNewCase` 先 POST 建 case，再 `workspaces.create({path: casePath})`，再 `sessions.create({workspaceId, agentPreset:'lead'})`。
- cases home 列出「DSH workspace registry 里、路径看起来是 run 目录」的行。
- Lead preset 已经把 `CURRENT.md` 加进 `instructionFileCandidates`，persona 写「工作目录就是一个 case」——这条依赖必须随绑定方式一起改。

## 未决问题

1. **DR-5** 绑定主路径：`agent/created` + `ctx.workingDirectory.set`（推荐）。代码路径已读实（投影初值 = header.cwd；`set` 提交事件并入队通知；pre-step 用当前目录展开指令链），剩余风险只是时序与失败态。
2. **U-1 / U-2 / U-5 已由 P0 实跑关闭**（[证据](../research/2026-11-01-workspace-as-product/2026-11-01-p0-probe-evidence.md)）；**U-3（写围栏）受本机沙箱后端缺失阻塞**，只在具备后端的宿主上复跑，探针用 `danger-full-access` 时不得声称围栏成立。
3. **U-4** browse 型 directory picker 在真实构建里的可用性（远程 / SSH 部署的唯一入口）。
4. 一个 workspace 多 run 时「打开哪个」：已绑定用绑定；未绑定且只有一个 run 时直接用；多个则让用户选，**不猜最新**。

## 方案与取舍

- **绑定**：客户端在 `sessions.create` 之后调 `POST /bizsim/session/<id>/enter {run}`；host 用公开 API `ctx.agents.get(sessionId)` 取 live Agent（registry 写入早于 `agent/created` 广播，创建解析返回时必命中），再 `workingDirectory.set(agent, runDir)`。**不依赖事件时序**；`agent/created` 只作重试钩子，且必须吞掉一切异常（该事件抛错会让 agent 创建失败）。降级：服务缺失时在首步注入一条 sourced 指针，并让客户端始终显式传 run 参数。详见 [binding-seam](../research/2026-11-01-workspace-as-product/binding-seam.md)。
- **host 解析**：先按 workspace 绑定解析 run；若 session 的 cwd 本身就是一个 run 目录（旧世界），保留 legacy 分支，旧 session 继续可读可写。
- **cockpit**：cases home 改为「workspace 首页」——列 registry 里是 BizSim workspace 的目录（含 `runs/` 或标记），展开显示其 run；新建入口先确认 workspace 再要问题/BP/类型。 **选择项目目录是任务陈述前面的一步，不替代它**：D88 的三行任务陈述、输出承诺、拍板人与缺项提示必须原样保留在新首屏（`2026-10-29-bizsim-product-journey` 的 L4 依赖它）。
- **preset 与 run 手册口径**：Lead persona 的「工作目录就是一个 case」改成「项目根是 workspace，当前工作目录是 workspace 里的这个 run；项目里其它文件可读，按用户要求可写，但产品只往 `runs/` 里写」；run 的 `AGENTS.md` 加一句：用户项目自带的 `AGENTS.md` 是用户的约定，必须先遵守，run 手册是产品流程的权威——两者不冲突时都要满足。
- **否掉的**：会话 cwd = run bundle（写根只剩 run，用户项目其它位置不可写）；纯客户端 `cd`（没有远程通道）；把「最新 run」当默认（制造静默错误）。

## 验收标准

1. **探针证据**（`probes/e2e/workspace-session.mjs`，临时 home + 临时 workspace）：session log 有 `working-directory/change`；首个请求的 baseline 含 run 的 `AGENTS.md` 与 `CURRENT.md`；写 `<ws>/runs/**` 与 `<ws>/note.md` 成功、写 workspace 外被拒；用户自带 `AGENTS.md` 时两份都被注入，run 手册处于链的最具体层级、不被吞掉。证据落 `_backlog/research/` 并在 change 的 Delivery Record 里引用。
2. host 半对「绑定到 workspace 的 session」解析出正确 run；对「cwd 直接是 run 的旧 session」保持原行为。
3. `POST /bizsim/session/<id>/enter` 对未知 session 返回可诊断错误；绑定意图在一次重试内生效；失败不影响 session 本身。
4. 无 workspace 时首屏是 onboarding；选中已存在目录后 `workspaces.create`（幂等）建/复用登记并建 session；**取消不写任何文件**。页面选目录**不写** `setup.json`（部署记录只有 `bsim` 写）。
5. 目录被删或无权限时进入重选态，不 `mkdir`；错误文案点名路径与原因。
6. cases home 按 workspace 分组显示 run；打开某 run 得到绑定 session；投影、FINAL 链接、HITL 指到该 run。
7. 只有 run、没有标记的旧 workspace 目录仍能被识别（兼容读）。
8. `workspaces.create({path})` 对已登记路径幂等：重复选中同一项目不产生第二条 registry 记录（DSH 按 canonical path 去重）。
9. session 已建但 attach 失败（`session/workspace-attach-failed`）时保留 `sessionId`，给出恢复动作，不盲目重试、不重复建 session。
10. `bsim start --workspace W` 启动时，页面在**没有本地选择**的情况下也能拿到 W 作为默认：host 的 `GET /bizsim/workspace` 解析顺序为 env（`BSIM_WORKSPACE`）→ setup 记录 → null，客户端再进入 onboarding。
11. headless / 无客户端：`<cwd>/runs` 里只有一个 run 时直接绑；多个且无显式 run 时报错并列出候选，不猜。
12. preset 文案已改口径：`presets/*/preset.patch.yml` 不再出现「工作目录就是一个 case」，run 手册写明用户 `AGENTS.md` 的优先级；U-5 探针里两份手册同时注入，模型先遵守用户约定再走 run 流程。
13. 新首屏保留 D88：进入新建流程后，用户仍能在「选目录」之外看到三行任务陈述（评审什么 / 需要什么 / 交付什么与谁拍板），缺项提交仍点名缺失输入；`start-new-first-screen` 的断言不回归。
14. `pnpm test`、`pnpm verify`、`pnpm test:page:dsh` 通过；页面证据（截图或日志）入 `runtime/`，不入库。

## Change map

- change_count: 2
- changes: `workspace-session`, `workspace-entry`
- why_this_many: 两个独立可验收的契约面。`workspace-session` = host-boundary 2 条（改 session 目录解析 + 新增 run 绑定）+ cockpit 1 条（投影来源）= 2M+1A；`workspace-entry` = cockpit 3 条（cases home、new 入口、分组）= 3M。合起来是 5M+1A，超过单 change 的 4 条 A+M 上限，所以必须拆；绑定先落，界面才有东西可开。
- not_split_because: 界面离开绑定就只能继续把 cwd 当 run；绑定离开界面也能被 CLI/手工 session 用。两者是「先有解析、再有入口」的依赖对，不按文件拆。
- landing_order: `workspace-session`（探测 + 绑定 + host 解析 + 投影）→ `workspace-entry`（onboarding + 首页 + 新建流程）

## 下一步

0. 顺序与门见 [landing-plan](../research/2026-11-01-workspace-as-product/landing-plan.md)：P0 探针 → P3 change 4 → P4 change 5。
1. 先跑 **U-1..U-5 探针**（不需要 UI，CLI + 一次真 session 即可），把结果补进 [dsh-mechanisms](../research/2026-11-01-workspace-as-product/dsh-mechanisms.md) §4。
2. 回答 **DR-5**；若探针否掉 A，改走降级 C，并同步修改本卡的验收标准第 1 条。
3. `workspace-placement` / `workspace-creation` 落地后，`pnpm openspec:new workspace-session --issue 2026-11-01-workspace-session --count 2 --this-change 1/2`。
4. 两个 change 依次归档，最后一个用 `--close` 关闭本卡。

## 明确不做

- 不在客户端实现对 Workspace registry 或 storage 的写。
- 不把 session log 或 receipt 复制进 workspace。
- 不在 cockpit 增加第二个回答/写入面；HITL 仍只在原生对话卡里。
- 不为「一个 workspace 多个 run」发明 run 切换器以外的新状态。

## 落地关联

- change: `workspace-session` (archived 2026-11-01)
- change: `workspace-entry` (archived 2026-11-01)
