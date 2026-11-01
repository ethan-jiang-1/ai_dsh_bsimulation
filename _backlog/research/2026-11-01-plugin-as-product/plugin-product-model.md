---
topic: Corrected plugin-as-product model for BizSim
intent: Separate the plugin product (pack plus dedicated profile) from the user workspace, define startup workspace resolution and session identity, and state the install/first-run/data ownership rules that the previous workspace-centered round left half-landed.
---

# Plugin as product：模型与边界

- date: 2026-11-01
- note: active research；本页是活文档
- owner: product / deployment / host-boundary / cockpit
- 证据边界：DSH 更新后的 FAQ 26（2026-11-01 16:28 提交，C/T/S/R 按原页）、本仓源码/spec/测试的静态阅读，以及本轮实跑的 `bsim list --workspace`、`bsim setup`（临时 home）、`bsim --help`。**没有跑真实模型、没有跑页面**；涉及组合时序的结论标 U。逐文件证据见 [gap-audit](gap-audit.md)。

## 0. 结论

1. **产品是插件，不是 workspace。** 产品 = `dsh-bizsim-pack`（presets / skills / scaffold / CLI / host / client / locale）+ 它自己的 named profile（`dsh --profile bizsim`）。Pack 是只读内容；profile 是启动组合；`bsim start` 最多是薄 bootstrap，最终仍 `exec dsh --profile`。
2. **workspace 是用户的项目。** 它是产品工作的对象，不是产品内容的一部分，也不是插件的数据根。产品只应在项目里创建 `<workspace>/runs/`；run bundle 是产物与生产状态，位于其中。
3. **启动必须知道 workspace，或者当场询问。** 解析顺序是显式 `--workspace` → `BSIM_WORKSPACE` → `setup.json#workspace` → 最近的 `<cwd>/runs/`；都没有则在首屏向用户询问。**不静默退回 home / Documents / 进程 cwd。**
4. **会话身份是上一轮真正漏掉的地方。** 新模型要求 `header.cwd = workspace`（sandbox 写根覆盖整个项目），有效工作目录 = run（指令链与相对路径落在 run）。当前页面流程仍把 run 注册成 DSH workspace 并在 run 上建 session；这等于把产品能力关回 run，和 README 的承诺相反。见 [gap-audit P0-1](gap-audit.md)。
5. **安装面是产品的一部分，不是“环境细节”。** 更新后的 FAQ 把默认安装放在应用内 Plugins 页（web 与 Desktop 同一句），CLI `dsh plugin --profile` 只作 web/headless/sdk 自动化，`desktop` 双门禁闭；装成功是三个状态，只有进 `dsh.profile.bundles` 才算 profile layer；CLI 装完必须重启；home 层能覆盖、不能供货；`--dump-config` 不等于真启动。见 §5。
6. **内容与产物要分开命名。** Pack 里的 `workspace/` 是 run 模板资产，不是任何人的 workspace；建议改名 `scaffold/`。run 里的 `AGENTS.md` / `NODES.md` / `method-library.md` / `question-patterns.md` 是**该 run 的模板快照**，属于 run bundle，不是 pack 的第二副本；`assetsDigest` 记录它们。`runs/.bizsim.json`、`INDEX.md`、`.archive/`、`.gitignore` 是**推演集（run set）的簿记**，不是插件内容；保留在 `<workspace>/runs/` 并在数据卡里声明为 derived/administrative，或整体搬到 `$DSH_HOME/bizsim/`（DR-6）。
7. **旧模型只作为兼容读。** `BSIM_CASES`、`--data`、全局 case root、`header.cwd` 直接是 run 的旧 session 都保留可读；新写入只走 `<workspace>/runs/`，迁移只走 `bsim adopt`。0.3.0 再移除旧旗标（D89/T-022）。

## 1. 三个身份，不要互相替代

| 身份 | 是什么 | 谁拥有 | 不是什么 |
|---|---|---|---|
| **插件产品（pack）** | 发布单元：presets、skills、scaffold、CLI、host 半、cockpit client、locale、默认值 | 产品 / 包版本 | 不是 workspace，不是 profile，不是用户数据 |
| **启动 profile** | `$DSH_HOME/profiles/bizsim/`：base + web-app + pack 的有序组合，加 profile patch、默认 preset/locale、workspace-controller 行 | 用户（产品只通过 `bsim setup` 创建/修复，不覆盖已有 patch） | 不是数据隔离边界，不是产品数据目录 |
| **用户 workspace** | 用户的项目目录；`<workspace>/runs/` 是产品唯一创建的数据面 | 用户 | 不是 pack 目录，不是 DSH home，不是 profile |
| **run bundle** | `<workspace>/runs/case-<slug>/`：一个问题的一份生产状态与产物 | 用户（目录）/ `bsim`（state.json 单写者） | 不是 DSH workspace，不是 session cwd（新模型） |

一句话：**profile 决定“产品怎么启动”，workspace 决定“产品在谁的项目里干活”，run bundle 决定“这一次评审的产物在哪里”。**

## 2. 三个面与四个空间

### 2.1 三个面

```text
① 产品面（只读内容 + 启动组合）
   pack: packages/bizsim-pack/**  →  profile/node_modules/dsh-bizsim-pack/**
   profile: $DSH_HOME/profiles/bizsim/**（base → web-app → pack 的有序 roster）
   deployment record: $DSH_HOME/bizsim/setup.json（workspace / pack identity / port）

② 用户面（用户项目）
   <workspace>/**                 用户文件；产品不改
   <workspace>/runs/              推演集：产品唯一创建的目录
     .bizsim.json                 标记（可重建）
     INDEX.md                     派生索引（可重建）
     .archive/                    归档 + purge 审计
     case-<slug>/                 run bundle（生产状态 + 产物）

③ 宿主面（DSH 拥有，不归产品）
   $DSH_HOME/sessions/**          session log（执行证据）
   $DSH_HOME/storages/workspace.json  Workspace registration
   browser localStorage           UI 选择
```

### 2.2 四个空间（FAQ 15 的映射）

| 空间 | 本产品的载体 | Owner | 丢失/卸载后 |
|---|---|---|---|
| 发布 bundle | pack 文件；`assetsDigest` / `behaviorDigest` | 产品 / 包版本 | 随版本升级；不写回包 |
| 用户项目目录 | `<workspace>/**`，其中 `runs/` 由产品创建 | 用户 | 不随 bundle 卸载删除 |
| 插件状态 | `setup.json`（部署记录）；`runs/.bizsim.json` + `INDEX.md` + `.archive/`（推演集簿记，derived/admin）；run 内 `state.json`（run 状态，权威） | `bsim` / run set | 记录可重建；run 随目录 |
| 产品设置 | 目前没有独立设置文件；profile patch 承载用户覆盖 | 用户 / `bsim setup` | 随 profile；不跨 profile 自动共享 |

**不要给整款产品套一个“数据类别”。** 每一行事实分别写 authority、mechanism/path、scope/key、readers、writers、rebuildability、retention。最终表在 `docs/design/80-case-data.md` 重写（见 [landing-plan](landing-plan.md) 任务 3.4）。

## 3. 启动解析与首启

### 3.1 解析顺序

```text
1  bsim start --workspace <dir>           显式参数（最高）
2  BSIM_WORKSPACE                         环境
3  setup.json#profiles.<p>.workspace.path 该 profile 记住的默认（bsim setup --workspace）
4  从 cwd 向上最近的、含合格 runs/ 的目录   已存在的项目（含标记或带 state.json 的 run）
5  首屏询问（DSH directory picker）        没有可用路径时
6  都没有                                 报错并给出三条可执行命令；不静默换根
```

- **不代建**：选中的 workspace 必须已存在；`bsim setup --create` 才建；页面取消不写盘、不建 session（FAQ 16）。
- **不猜**：多个 profile 记录且无显式路径时报错列名；多个 run 且未绑定时让用户选，不选“最新”。
- **直接启动也要成立**：`dsh --profile bizsim` 不带 `bsim start` 时，Host 通过 `GET /bizsim/workspace` 读 env → setup record → null，客户端据此决定是否 onboarding。**这条路由目前不存在**（[gap-audit P0-4](gap-audit.md)）。

### 3.2 首启不是安装

更新后的 FAQ 16/37 明确：DSH 原生首启只有 token 门（无 token 401；带 token 303 + 30 天 HttpOnly cookie → SPA），**没有欢迎页/向导**；`settings.onboarding` 只是设置面板里一次一个 step，`welcome-notice` 在 Desktop 不注册。所以“第一次看到什么”必须由产品的 bundle/client 回答：

- 首屏先说明产品是什么、需要什么、交付什么、谁拍板（D88），再给“选择/确认项目目录”的入口；
- 首启可推迟，不阻塞 Host boot；用户取消保持可恢复空态；
- Desktop 上不能依赖 `welcome-notice`；产品自己的 client 面板要有替代路径（U：Desktop 未实测）。

## 4. 会话身份（本轮的核心修正）

### 4.1 目标态

```text
sessions.create({ workspaceId: <用户项目>, agentPreset: 'lead' })
  header.cwd          = <workspace>                 → sandbox 写根覆盖整个项目
  初始工作目录         = <workspace>                 → DSH 自己保证的起点
  POST /bizsim/session/<id>/enter { run }
  有效工作目录         = <workspace>/runs/case-<slug> → 指令注入、相对路径、./bin/bsim
```

- **不是“cwd 设成 run”**：那会把 `workspace-write` 的写根缩到 run，用户项目其它位置不可写；这正是当前页面流程在做的事。
- **不是“只改 working directory”**：`workingDirectory.set` 不扩大 sandbox roots，必须先让 session 以 workspace 为 `header.cwd`。
- **绑定是显式的**：客户端在 `sessions.create` 之后调 `POST /bizsim/session/<id>/enter { run }`；Host 用 `ctx.agents.get(sessionId)` 取 live Agent，再 `workingDirectory.set(agent, runDir)`；失败时留在 workspace 并可见报错，不伪造消息、不改 header。
- **旧 session 兼容**：`header.cwd` 本身就是 run 的旧 session 继续走 legacy 分支；新 session 不再产生这种形态。

### 4.2 页面流程

```text
首启：GET /bizsim/workspace
  → 有：显示 workspace chip，直接可用
  → 无：directory picker；取消 = 零写入
新建：确认 workspace → 问题/BP/类型 → POST /bizsim/cases/new { workspace }
  → Host 建 <workspace>/runs/case-<slug>
  → 客户端 sessions.create({ workspaceId: <workspace>, agentPreset: 'lead' })
  → POST /bizsim/session/enter { sessionId, run }
  → uiWorkspace.openSession(sessionId)
打开：Cases 首页列项目 workspace 与其 runs
  → 选 run：sessions.create({ workspaceId: <该 run 所属 workspace> })
  → enter → openSession
```

**禁止**：`workspaces.create({ path: created.casePath })` 把 run 注册成 workspace；`sessions.create({ workspaceId: <run 的 workspace> })` 把 session 开在 run 上；Cases 首页把“registry 里路径像 run 的行”当成产品 workspace。当前代码三处都还在做（[gap-audit P0-1/P0-2](gap-audit.md)）。

### 4.3 session link 与证据

现有的 `bsim session <case> --id <session>` 用“session header cwd == case”证明链接；新模型下 header cwd 是 workspace，这个判据会失效。需要改为：

- 链接时校验 session 的 workspace 包含该 run，且（若可读）有效工作目录/绑定指向该 run；
- `TRACE.md` / `publish` 的证据行写明 workspace 与 run 的相对关系；
- 旧 session（cwd=run）保持旧判据，作为 legacy 分支。

这是 `run-protocol` / `host-boundary` 的契约变化，不能只在客户端修。

**当前实现的三处断点**（不修就等于没修模型）：

1. `src/lib/session-log.mjs` 的 `summary.cwd` 只从 `session` header 读，不读 `working-directory/change`；
2. `src/lib/trace.mjs#attachSession` 与 `src/lib/gates/trace.mjs` 要求 `session.cwd == runDir`；`openspec/specs/run-gates/spec.md` 也这么写；
3. `enterSession` 只 `workingDirectory.set`，不写 `state.session_id`；`installSessionLink` 失败后被降级成 warning。

结果是**新模型 run 永远 link 不上，trace/publish 永远不过**。修正必须把“绑定/有效目录”作为证据，或者接受 legacy `header.cwd = run`；`state.session_id` 仍只由 `bsim session` 写，host 不直写 state。

## 5. 安装、启动、设置（FAQ 16:28 更新后的口径）

### 5.1 安装通道

| 通道 | 谁执行 | profile | 跨面 | 本产品怎么用 |
|---|---|---|---|---|
| 应用内 Plugins 页 / `plugin_manager` | 运行中的宿主 | 当前 profile，无参数 | **是**（web 与 Desktop 同一句） | **默认**，但前提是 pack 在可安装的 registry 里；当前 pack 是私有 tarball，尚未发布 npm（DR-4） |
| `dsh plugin --profile <p> ...` | CLI，转发 pnpm | 显式 profile；首次自动初始化 | 面绑定，不能 `desktop` | **仅 web/headless/sdk 自动化**；安装说明必须标“仅 `dsh web`” |
| `bsim setup` | 本产品 CLI | 创建/修复专用 profile | 仅它碰得到的 profile | 自托管/离线/开发；不得冒充跨面安装 |

**现实约束**：本仓 pack 目前 `private: true`、未发布 registry，所以“Plugins 页安装”今天**不能诚实声称**；README/手册必须二选一：发布到 registry，或明说当前只有 tarball/自托管/CLI。另一个坑是 README 把 `--from-default-profile` 当第一步——它会重置同名 profile 的 dependencies 与用户 patch；Quick start 应改用只在 profile 缺失时创建的 `bsim setup`，把 `--from-default-profile` 留到“全新/救援”并加警告。

**三个成功**：pnpm exit 0 → dependency 写入 → `dsh.profile.bundles` 含 pack；只有第三个让功能存在。`bsim setup`/`bsim doctor` 必须读回 roster，而不是只看安装命令退出码。

**生效**：CLI 装完宿主不知道，必须重启 profile；应用内装可能返回 `restart-required`；`--dump-config` 只合成补丁栈、不 import 模块，不能证明 row 能跑。`bsim doctor` 应增加“真启动诊断”一项（stderr 无 `did not activate` / `skipping profile bundle`）。

**home 层能覆盖、不能供货**：不要用 `$DSH_HOME/cordis.patch.yml` 插入未安装的 pack；每个 profile 各自安装。

**版本门**：`engines.dsh` / peer 在写入前检查；不匹配时 `nothing was installed`；exemption 只对 exact package + exact dsh version。

### 5.2 启动

- 产品入口是 `dsh --profile bizsim`；`bsim start` 是薄 bootstrap：解析 workspace → 设 `BSIM_WORKSPACE` → `spawn dsh --profile ... --port ...` → 转发信号。**不创建 profile、不探端口、不写 run。**
- **页面拿到 workspace 的桥**：`GET /bizsim/workspace`（env → setup record → null）。没有它，`bsim start --workspace` 只对 CLI 有意义，浏览器仍然不知道；README 现在的“so the page knows”是假的。
- 直接 `dsh --profile bizsim` 也要能用：同样的路由读 setup record；没有记录就 onboarding。
- 端口默认 3132；3080 是全局 GUI，开发/文档都不能占。
- `bsim start` 目前没有 `--home`，且解析失败被 `catch { workspace = null }` 吞掉；这会让“setup 用了 `--home H`、start 没 export `DSH_HOME`”静默变成“没有 workspace”。修正要么加 `--home`，要么明确要求 `DSH_HOME` 前置并在解析失败时打印。

### 5.3 设置与隔离

- 产品默认值放 bundle patch；用户覆盖放 profile patch；机器级偏好留 home patch；秘密走 env/credentials，不进 patch。
- **profile 不是隔离边界**：同一 `$DSH_HOME` 的 profiles 共享 sessions、Workspace registry、凭据等；安装说明必须写这一句，避免“装了 profile 就隔离了”的误解。
- `setup.json` 是产品部署记录（schema 2 的 per-profile registry），不是 DSH 服务；`bsim clean` 只删它，不删 workspace/run/session。

### 5.4 生命周期四阶段（DSH 约定，不另造）

FAQ 37 把“从拿到到第一次成功”拆成四段；本产品每一段都必须按 DSH 给的载体做，不能自建第二套：

| 阶段 | DSH 给什么 | 本产品必须做什么 | 不能做什么 |
|---|---|---|---|
| **① 装** | 应用内 Plugins 页（当前 profile）/ CLI `--profile`（web/headless/sdk）/ Electron carrier | 声明 `dsh.bundle.patch`；GUI 说明一句话“在 Plugins 页装”；CLI 标“仅 `dsh web`”；无 registry 时明确 tarball/自托管例外 | 不发布 profile 目录；不手写 `dsh.profile.bundles`；不 `--profile desktop`；不把 CLI exit 0 当装成功 |
| **② 起** | profile 四件套 + 有序 patch；bundle 层 → profile → home → `--patch` | `bsim setup` 建/修 profile；pack 在 roster 后方；新增 row 用 `insert:`；CLI 装完提示重启；真启动读 stderr | 不假设 dump 有 row 就能跑；不忽略 `did not activate`/`skipping profile bundle`；不把 HMR 语义套到 CLI |
| **③ 配** | bundle patch / profile patch / home patch / `--patch`；Config/Settings | 产品默认值放 bundle patch；用户覆盖放 profile patch；跨 profile 才用 home/产品文件；写明整对象替换 | 不用 home 层“供货”未安装的包；不把字面值写进 `webserver` config 让 `--port` 失效；不造第二设置真值 |
| **④ 首启** | token URL → 303 + 30 天 HttpOnly cookie → SPA；无欢迎页/向导 | 产品 client 自己回答首屏（D88 + 选/确认 workspace）；首启可推迟；Desktop 有替代路径 | 不依赖 `welcome-notice`（Desktop 不注册）；不阻塞 Host boot；不把“装完”当“第一次打开有人在” |

**发布前八条判据（FAQ 37）**，本产品逐条对应：

1. 包声明 `dsh.bundle.patch`；装完进 `dsh.profile.bundles`；`--dump-config` 有自己的 row。
2. GUI 安装说明一句 Plugins 页；CLI 标“仅 `dsh web`”；全文无 `--profile desktop`。
3. 真启动一次，stderr 无 `did not activate`；文档写对重启/刷新/HMR。
4. 默认值在 bundle patch；跨 profile 才用 home/自有文件；home 不供货。
5. 首启可推迟；不依赖 `welcome-notice`；Desktop 有替代路径。
6. `npm pack --dry-run` 清单包含 README 提到的所有脚本/资源。
7. 版本门两处都写：`engines.dsh` + 兼容范围；不匹配安装前拒绝。
8. 升级先升版本号再打包；同名同版本重装不刷新。

**证据纪律**：机制齐 ≠ 产品成立（FAQ 37 的反例）。本产品的“装/起/配/首启”必须分别有观察；不能拿单测、dump、静态字符串替代真启动/页面。15 张阶段样本只作对照，不是本产品的兼容性证明。

## 6. 内容与产物的边界

| 东西 | 位置 | 性质 | 谁写 |
|---|---|---|---|
| presets / skills / scaffold / CLI / host / client / locale | pack | 只读内容，随包版本 | 包作者 |
| run 手册与模板快照（`AGENTS.md`、`NODES.md`、`method-library.md`、`question-patterns.md`、`reference/`） | `<run>/` | run bundle 的一部分；来自 pack 的 `scaffold/`，带 `assetsDigest` | `bsim init` |
| run 状态 | `<run>/state.json` | 唯一可变产品状态 | `bsim` |
| run 产物 | `<run>/{frame,basis,scenarios,...}/`、`deliverables/FINAL.md` | 生产状态/交付件 | agents；`bsim` 只写派生边 |
| present 声明 | `<run>/logs/present.jsonl` | 便携声明，可对账 session log | host 半 |
| 推演集簿记 | `<workspace>/runs/.bizsim.json`、`INDEX.md`、`.archive/`、`.gitignore` | derived/admin；不是插件内容 | `bsim init/index/archive` |
| 部署记录 | `$DSH_HOME/bizsim/setup.json` | 产品部署状态 | `bsim setup` |
| session log | `$DSH_HOME/sessions/**` | DSH 执行证据 | DSH |

**命名**：`packages/bizsim-pack/workspace/` 建议改 `scaffold/`（DR-5）。它现在的名字和用户的 workspace 正面冲突，是上一轮术语没让位留下的坑。改名会动 `assetsDigest`，在途 run 需要 `bsim accept-pack`；`run_schema_version` 不变。

**“所有插件内容在插件内部”** 的严格读法：pack 里不出现用户数据；run 里的模板快照是**该 run 的产物**，不是 pack 的运行时副本；推演集簿记是 run set 的数据，不是插件内容。数据卡要把这三句话写死，否则下一轮又会把 `INDEX.md` 当插件状态。

## 7. 旧模型：不做兼容，只留一次性迁移

用户明确“不需要兼容考虑”。所以 0.3.0 直接切断旧模型，不保留 `BSIM_CASES`、`--data`、`casesRoot` 解析或旧根默认；旧数据要么留在原地由用户自行处理，要么用 `bsim adopt` 一次性搬进 workspace。`adopt` 不是兼容路径，只是一个受控的 copy 工具。

| 旧东西 | 0.3.0 处理 |
|---|---|
| 全局 case root（`~/BizSim/cases`） | 产品不再读取、不再写入；`adopt <case> --workspace W` 可显式 copy 一个旧 case（可选） |
| `BSIM_CASES` | 移除；出现即报错，提示 `--workspace` |
| `--data` | 移除；出现即报错，提示 `--workspace` |
| `setup.json#casesRoot` | 不再读取；`bsim clean` 可清记录；旧记录只保留 workspace 字段 |
| `header.cwd` = run 的旧 session | 不保证；trace 不再把它当新模型证据（旧 run 可读，但链接/发布需新 session 或显式迁移） |
| DSH workspace registry 里指向 run 的旧记录 | 不删；新 Cases 首页忽略/标 legacy；用户自行移除 |

**为什么可以这么硬**：用户明确说“做对最重要，不需要兼容考虑”；继续保留旧路径，正是上一轮双重真相的来源。`adopt` 只作为一次性迁移工具，不出现在正常启动/新建/列表路径里。

## 8. FAQ 16:28 更新同步

本轮同步的更新（提交 `6aa365f6e7`）把“装/起/配/首启”回填到基础层，新增了四条对产品有直接约束的事实：

1. **默认安装是应用内 Plugins 页**，CLI 是 web/headless/sdk 自动化，`desktop` 双门禁闭 → README/手册不能只写 CLI；如果 pack 还没发布到 registry，必须显式说明“当前只能自托管/CLI”，不能假装 Plugins 页可用。
2. **装成功三状态**（pnpm / dependency / roster）→ `bsim setup`/`doctor` 要读回 `dsh.profile.bundles` 和 row，不只报 exit 0。
3. **home 层能覆盖、不能供货**；`--dump-config` 不等于真启动 → 安装验收要加一次真启动，读 stderr 的 `did not activate` / `skipping profile bundle`。
4. **首启只有 token 门**，没有欢迎页；`welcome-notice` 在 Desktop 不注册 → 首屏/onboarding 必须由产品 client 自己承担，且 Desktop 有替代路径。

这些事实把“profile 是启动组合”从一句口号变成可验收的安装面；上一轮的 README/手册只写了 `bsim start` 和数据面，没有回答这四条，所以“plugin as product”只落了一半。

## 9. 不做什么

- 不把 workspace 当产品数据根，也不把插件状态塞进用户项目（除声明过的 run set 簿记）。
- 不新造第二 runtime/launcher/桌面壳；`bsim start` 只 exec 原生 `dsh`。
- 不把 run 注册成 DSH workspace（新流程）；旧记录保留，不删。
- 不把 `BSIM_CASES`/`--data` 永久保留为第二模型；只作兼容读。
- 不在 pack 未发布时声称 Plugins 页安装可用。
- 不把静态测试、单元测试或 operator 走查说成页面/真人验收。

## See also

- 逐文件证据：[gap-audit](gap-audit.md)
- 计划：[landing-plan](landing-plan.md)
- 拍板项：[decision-register](decision-register.md)
- 上一轮数据面研究：[2026-11-01-workspace-as-product](../2026-11-01-workspace-as-product/README.md)
- 产品定义：[2026-10-29-bizsim-product-journey](../../issues/2026-10-29-bizsim-product-journey.md)
