---
topic: Workspace as the product boundary for BizSim
intent: Replace the side-placed case root with a user-owned workspace whose runs/ directory holds every run bundle, and define the directory, startup-resolution, session-binding, ownership, and migration contracts before opening changes.
---

# Workspace 即产品边界

- date: 2026-11-01
- note: active research；本页是活文档
- owner: product / deployment / run-protocol / cockpit
- evidence boundary: 静态阅读 DSH 文档与源码、FAQ 26、本仓 specs 与测试；未运行、未改码。见 §8
- 材料清单、消费者与产出的卡住在[题名页](README.md)；机制出处见 [dsh-mechanisms.md](dsh-mechanisms.md)；**绑定的源码证据与探针断言**见 [binding-seam.md](binding-seam.md)；**命令面与解析表**见 [cli-contract.md](cli-contract.md)；影响面见 [repo-inventory.md](repo-inventory.md)；待拍板项见 [decision-register.md](decision-register.md)

## 0. 结论

1. **产品形态不变，数据形态变。** `dsh --profile bizsim` 仍是唯一入口；改的是「数据落哪儿」和「启动时怎么知道落哪儿」。
2. **workspace 必须是 session 的不可变 `header.cwd`。** DSH 的 `workspace-write` 写根来自它（`sandbox.md`）；否则模型只能写 run bundle，碰不到用户项目里的其它文件，产品能力就只覆盖了半个 workspace。
3. **run bundle 必须同时对模型「可注入」。** 指令链跟着*有效 working directory*走（`working-directory.md`），不跟 `header.cwd`。所以目标态是：`header.cwd = workspace`，**有效工作目录 = run bundle**，用公开服务在首个请求之前设置。
4. **`<workspace>/runs/` 是产品在用户项目里唯一创建的东西。** 一个 workspace 可含多个 run bundle；run bundle 仍是可移动、可导出、可归档的单位；归属关系靠包含关系，不在 `state.json` 里加字段。
5. **术语必须让位。** 现在三份文档把 `runs/` 叫 workspace（[docs/CONTEXT.md](../../../../docs/CONTEXT.md)、[CONTEXT-MAP](../../../../CONTEXT-MAP.md)、[10-architecture](../../../../docs/design/10-architecture.md)）。这个用法和你说的 workspace 正面冲突，必须先改名，否则每个后来者都会写错。
6. **这是 6 个 change、3 张 issue、1 个 protected 授权的量级。** 单 change 的硬上限（2 capability / 4 条 A+M / 6 block）决定了不能再压成 1–2 个；`N > 3` 的 smell 决定了不能再挂在一张卡上。

## 1. 现状

```text
$DSH_HOME/profiles/bizsim/           启动组合
  node_modules/dsh-bizsim-pack/       插件内容（presets / skills / 模板 / CLI / client）
<pack>/workspace/                      run 模板资产（名字与「用户 workspace」冲突）
~/BizSim/cases/                       case root（bsim setup 默认，home 的同级）
  case-<slug>/                        一个问题的全部产物
```

- session 以 case 目录为 `header.cwd` 创建；`CURRENT.md` 靠「工作目录 = case」被 `agent-instructions` 注入（Lead preset 把 `CURRENT.md` 加进了 `instructionFileCandidates`）。
- cockpit 把「DSH Workspace registry 里的一条记录」直接当成 run bundle；`new-case` 先建 case 目录，再 `workspaces.create({path: casePath})`，再 `sessions.create({workspaceId})`。
- `bsim setup` 解析 case root 的优先级是 `--data` → `BSIM_CASES` → 旧记录 → `<home>/../BizSim/cases`。

这意味着今天的产品语义是：**一个 case 就是一个 DSH workspace**。你要的语义是：**一个 workspace 是用户的项目，case 在它里面**。

产品本身要评审什么（Decision Review）、H0/H1/H2 的语义，不变——那是 [2026-10-29-bizsim-product-journey](../../issues/2026-10-29-bizsim-product-journey.md) 拥有的契约。本程序只改它的**入口载体与 L4 验收基线**：新建流程前移为「选项目目录 → 建 run」，首屏的 D88 任务陈述必须保留。

## 2. 为什么不能只改默认路径

四条硬约束把「换个默认目录」排除掉了（机制原文与出处见 [dsh-mechanisms.md](dsh-mechanisms.md)）：

| 约束 | 事实 | 如果无视会怎样 |
|---|---|---|
| A 写根 | `workspace-write` 的 `workspaceRoot` 取自 session 的不可变 `header.cwd` | cwd 设成 run bundle ⇒ 模型写不到 `<workspace>/报告.md`，"能力施加到 workspace"只在名义上成立 |
| B 注入 | 指令链从 project root 沿有效 working directory 展开；改 working directory 会在下一个请求前重载 | cwd 设成 workspace 而工作目录不动 ⇒ run 的 `AGENTS.md` / `CURRENT.md` 不注入，Lead 失去入口手册 |
| C 首用 | DSH Web 只在 registry 空且无 session 历史时 `initializeDefault()`，指向 Documents 下的默认目录 | 依赖它当产品入口 ⇒ 第一个页面永远不是用户的项目 |
| D 归属 | profile 不是隔离边界；卸载 bundle 不删项目文件、不删 session | 把「装了 profile」当成「数据归我管」⇒ 卸载/升级说明全错 |

A 和 B 看似互斥，其实可以同时满足：DSH 把「项目身份」和「当前目录」分成两个东西，正是为这种场景准备的。这是本设计的关键发现。

## 3. 目标模型

### 3.1 三层

```text
① 插件内容（只读，随包版本走）      packages/bizsim-pack/**  →  profile/node_modules/dsh-bizsim-pack/**
② 启动组合（DSH 拥有，可丢弃）      $DSH_HOME/profiles/bizsim/**  +  setup.json
③ 用户 workspace（用户拥有）        /path/to/project/**
                                     └─ runs/                       ← 产品唯一创建的目录
                                          .gitignore                ← 内容 `*`：默认不进用户的 git
                                          .bizsim.json              ← 标记（可重建，非权威）
                                          INDEX.md                  ← 派生索引
                                          case-<slug>/              ← run bundle
                                          .archive/                 ← 归档 + purge 审计
```

- ①不改：插件所有能力（presets / skills / 模板 / CLI / client / locale）都在包里，安装后在 profile 里只有一份副本。
- ②是部署元数据：`setup.json` 记录 home / profile / pack 身份 / 默认 workspace / 端口；不是业务状态。
- ③是交付面：用户能看、能拷、能删；`bsim` 只创建 `runs/`，其余一律不碰。

### 3.2 启动解析链

```text
1  bsim start --workspace <dir>        显式命令行（最高）
2  $BSIM_WORKSPACE                     环境
3  setup.json#workspace                该 profile 记住的默认（bsim setup --workspace）
4  从当前目录向上找到 <dir>/runs/        已存在的工作区（含 runs/.bizsim.json 或带 state.json 的 run）
5  Web 首次：cockpit 里选项目目录         directoryPicker（native pick → browse list/createDirectory）
6  都没有                              报错并给出可执行命令；绝不静默退回 home / Documents / process cwd
```

规则：

- **不代建用户目录。** 选中的 workspace 必须已存在；缺失 ⇒ 重新选择，不在原路径造空目录（FAQ 16 的明确要求）。
- **不猜。** 多个候选（例如多 profile 记录）时要显式指定，不挑一个。
- **取消是可恢复的空态，不是错误**：onboarding 取消后不写盘、不建 session。

### 3.3 会话绑定

```text
sessions.create({ workspaceId | cwd: <workspace>, agentPreset: 'lead' })
  header.cwd        = <workspace>                  → sandbox 写根 / project membership（不可变）
  初始工作目录       = header.cwd（投影 init）      → DSH 自己保证的起点
  绑定后工作目录     = <workspace>/runs/case-<slug>  → 指令注入 / 相对路径 / skills / ./bin/bsim

绑定时机：agent/created（serial，首个 prompt 组装前被 await）
  1. 客户端 sessions.create 之后调 POST /bizsim/session/<id>/enter {run}
  2. host 找 live agent → ctx.workingDirectory.set(agent, runDir)
  3. DSH 自动写 working-directory/change + 入队一条「工作目录已变到 …」的上下文（模型无需被告知）
  4. 首个 pre-step 用当前目录展开指令链 → run 的 AGENTS.md / CURRENT.md 注入
```

要点：

- **不是从零设值，是「从 workspace 走进 run」。** 投影初值就是 `header.cwd`（M15），所以失败时留在 workspace 是可理解的中间态，不是坏状态。
- **失败降级**：`set` 抛错（run 目录被删/无权）时，工作目录留在 workspace；host 记录一次告警，cockpit 仍用显式 run 参数投影并把错误显示出来——不注入伪消息、不改 header。只有 `workingDirectory` 服务整个缺失（headless/裁剪 profile）时，才注入一条 sourced 指针，作为最后手段。
- **谁告诉 host 绑哪个 run（已读实）**：`ctx.agents.get(sessionId)` 在 `sessions.create` 解析完成时一定拿得到 live Agent（registry 写入先于 `agent/created` 广播），所以客户端创建后调 `POST /bizsim/session/<id>/enter {run}` 即可直接 `set`，不依赖事件时序。细节见 [binding-seam.md](binding-seam.md)。
- **谁告诉 host 绑哪个 run**：`agent/created` 的 payload 不带产品参数，所以用「session-enter 意图表 + 一次重试」；同 workspace 单 run 时兜底直接绑，多 run 时让用户选，不猜。
- **headless 没有客户端**：规则同兜底——单 run 直接绑，多 run 要求显式 run 路径；`bsim` 侧永远显式。
- **恢复**：run 被移动/删除时，DSH 的 `ensure` 会把目录回退到原始项目（workspace），session 仍可用；`bsim doctor` 与 cockpit 报「run 不在原位」。
- **监听器纪律**：`agent/created` 的抛错会让 agent 创建失败（M8）。绑定回调必须 `try/catch` 全部吞掉、只记 warning；`source` 为 `resume` 时也要重绑一次，但 run 不存在时只是不绑，不阻断恢复。

为什么需要 host 半而不是纯客户端：`workingDirectory.set(agent, …)` 是 host 服务方法，客户端没有这条通道；而 `agent/created` 正是 DSH 给出的「发布后、首轮前」窗口。

为什么不在 `state.json` 里记 workspace：run 的可移动性（D59/D67）已经保证；归属 = 包含关系；多一个字段就多一份要同步的权威。

### 3.4 写入与归属规则

| 位置 | 谁写 | 约束 |
|---|---|---|
| `<workspace>/runs/case-<slug>/**` | `bsim`（`state.json` 单写者）、agents（产物）、host 半（`logs/present.jsonl`） | 只在该 run 目录内 |
| `<workspace>/runs/.gitignore` | `bsim init` | 内容只有 `*`：产物默认不进用户的 git；想提交审计就删掉/改写它 |
| `<workspace>/runs/.bizsim.json` | `bsim init` | 可重建；删了能自动补 |
| `<workspace>/runs/INDEX.md` | `bsim index` | 派生，自述非权威 |
| `<workspace>/**` 其它文件 | **只有用户/明确授权的工具** | 产品不建、不改、不删；不 `git init`、不写用户 `AGENTS.md` |
| `$DSH_HOME/**` | DSH / `bsim setup` | 只走公开 CLI；不直写 registry/storage。**`setup.json` 只有 `bsim` 写**：页面选目录只写 DSH workspace registry（幂等）+ 浏览器记忆 |

写入前要展示影响面：onboarding 的文案先说「只会在你的项目里创建 `runs/`，不会改动现有文件」，再让用户确认（FAQ 35 的 ownership-aware 写入纪律）。

### 3.5 一个 workspace，多个 run

- `runs/case-<slug>/` 并存，`bsim list` 一行一个；`runs/.archive/` 收纳归档。
- 打开某个 run = 一次绑定；换 run = 新 session（或重新绑定）。旧 session 的工作目录不会因为新 run 而变。
- 只有一个 run 时，cockpit 直接投影它；有多个且未绑定时，先让用户选，不猜「最新」。

## 4. 术语

| 词 | 现状含义 | 目标含义 | 载体 |
|---|---|---|---|
| workspace | `runs/`（一个 case 集合） | **用户的项目目录** | DSH Workspace registry / `header.cwd` |
| 推演集 run set | —（新词） | `<workspace>/runs/`：一个 workspace 内的 run bundle 容器 + 派生索引 + 归档 | 目录约定 |
| 推演包 run bundle | 一个 case 目录 | 不变：`<workspace>/runs/case-<slug>/` | 目录 |
| case | 业务词，等于 run bundle | 不变 | — |
| case root | 全局数据根 `~/BizSim/cases` | **退役**；只剩 `bsim adopt` 的读入路径与 `BSIM_CASES` 兼容期 | — |

同时建议把包内 `packages/bizsim-pack/workspace/` 改名为 `scaffold/`：它是「run 模板资产」，不是任何人的 workspace。改名会动 `assetsDigest`（本来也会因为模板改动而变），但不改 `run_schema_version`。

## 5. 数据卡（目标态）

替代 [docs/design/80-case-data.md](../../../../docs/design/80-case-data.md) 的「Case facts / Deployment facts」两张表。

| 事实 | 权威 | 位置 | scope | 谁写 | 删除 / 迁移 |
|---|---|---|---|---|---|
| 用户项目文件 | 用户 | `<workspace>/**` | workspace | 用户 / 授权工具 | 产品永不删 |
| run 状态（phase/status/iteration/digest） | `bsim` | `<run>/state.json` | run | `bsim` 单写者 | 随 run 目录 |
| run 身份（write-once） | `bsim` | `<run>/RUN_RECORD.md` | run | `bsim init` | 随 run |
| 阶段产物 | agents，经 gate 成权威 | `<run>/{frame,basis,scenarios,assessment,candidates,panel,pev}/**` | run | agents；`bsim` 只回写派生边 | 随 run |
| 交付件 | 用户 | `<run>/deliverables/FINAL.md` | run | agent + `present` | 用户 |
| present 声明 | host 半 | `<run>/logs/present.jsonl` | run + session id | host 半 | 删它回落到 session log |
| 推演集标记 | 无（可重建） | `<workspace>/runs/.bizsim.json` | workspace | `bsim init` | 删了自动补 |
| 索引 | 无（派生） | `<workspace>/runs/INDEX.md` | run set | `bsim index` | 删除即重建 |
| 归档 + 审计 | run set | `<workspace>/runs/.archive/**` | run set | `bsim archive/purge` | restore / purge |
| 部署记录 | `bsim` | `$DSH_HOME/bizsim/setup.json`（schema 2，新增可选 `workspace`） | profile | `bsim setup` | `bsim clean` |
| 执行证据 | DSH | `$DSH_HOME/sessions/**` | session | DSH | 不归产品；无删除 API |

保留原有两条判断：**present 的可读 session log 才是证据，receipt 只做对账**（D76）；**evidence 文本里机器路径要便携化**（`.` / `$DSH_HOME` / `~`）。

## 6. 迁移与兼容（0.1.6 → 0.2.0）

| 场景 | 处理 |
|---|---|
| 旧 case root 下的 `case-*` | 只读：`bsim list <root>` 照旧；`bsim adopt <case> --workspace <dir>` 默认 **copy** 到 `<dir>/runs/`，`--move` 才搬；写入 `migrated_from` 审计 |
| `BSIM_CASES` | 0.2.x 兼容为「run set 覆盖」并打一次弃用提示；0.3.0 移除 |
| `--data` | 0.2.0 直接报错并给出 `--workspace <项目目录>`：它表示「case 放这里」，与 `--workspace` 语义不同，不能映射 |
| `setup.json` | **不升 schema**：schema 2 的每条 profile 记录新增可选 `workspace {path}`；`casesRoot` 只读保留，供 adopt 与 doctor 提示。少一次格式迁移 |
| `run_schema_version` | 不变（v10）；`behaviorDigest` / `assetsDigest` 会因 presets/模板/src 变化而变 ⇒ 在途 case 需 `bsim accept-pack` |
| 已发布的 `_dist` 手册 | 由生成器重写，不手改；升级章节给 adopt 的完整命令 |
| 仓库自己的 `runs/` | 仓库根即开发 workspace，`runs/` 就是它的推演集；**现有 dev runs 不需要迁移**（路径不变），`.gitignore` 不动 |

### 6.1 与既有决定的关系

| 决定 | 关系 |
|---|---|
| D60（standalone 是 L2：setup 组 home/profile，数据在 pack 外） | **保留**；setup 仍是组合入口，只是不再挑 case root |
| D61（首用 workspace 限制到 `<home>/workspace-documents`） | **保留但降级**：它治的是 DSH 自己的首用页面；产品入口改由 onboarding 承担 |
| D67（case 是 P2 项目内容；默认 `<home>/../BizSim/cases`） | **被取代**：默认 workspace，不再有全局 case root |
| D70（`setup.json` 的按 profile registry） | **保留不动**，只加一个可选字段 |
| D71（root 解析优先级与保护根） | **被取代**：换成 workspace 解析链 + 新的保护根集合 |
| D73（export / archive / purge 语义） | **保留**；归档位置移到 `<workspace>/runs/.archive` |
| D76（present 证据 log-first） | 不变 |
| D77（用户方法只有两扇门） | 不变 |
| D80（新问题 = 新 case，host 创建） | **保留意图**；创建位置与参数变，仍是唯一 host 写路径 |
| D59 / D69（run 身份、schema 与 digest） | 不变；`run_schema_version` 不升 |

## 7. 契约切分

单 change 的硬上限是 2 capability / 4 条 A+M / 6 block；`N > 3` 是 smell。按能力与落地边界切，**每条 requirement 只归一个 change**（两个 change 改同一条会在归档合并时打架）：

| # | change | capability | requirement（原 header，不改名） | 类型 |
|---|---|---|---|---|
| 1 | `workspace-placement` | deployment | `Setup defaults the case root outside the DSH home` | M |
| | | deployment | `Case-root discovery consults the setup record` | M |
| | | deployment | `Case data stays outside the pack` | M |
| | | run-protocol | `A case entry and discovery are relocatable`（含 `bsim adopt` 的搬迁语义） | M |
| 2 | `workspace-creation` | deployment | `Setup creates an isolated home and web profile` | M |
| | | deployment | `Setup resolves the host home and validates data roots` | M |
| | | deployment | `The new-case route writes only under the configured case root` | M |
| | | run-protocol | `A case cannot be created inside a DSH-owned root` | M |
| 3 | `workspace-lifecycle` | deployment | `The case archive lives under the case root` | M |
| | | run-protocol | `Archive, restore, and purge are explicit lifecycle commands` | M |
| | | run-protocol | `The workspace view uses case language` | M |
| | | run-protocol | `The workspace index is manual and derived` | M |
| 4 | `workspace-session` | host-boundary | `The host half reads the effective session directory from the public service` | M |
| | | host-boundary | 新增：`The host half binds a session to its run bundle` | A |
| | | cockpit | `The cockpit reads one host projection` | M |
| 5 | `workspace-entry` | cockpit | `The cockpit has a cases home` | M |
| | | cockpit | `The client offers one new-simulation entry` | M |
| | | cockpit | `The cases home groups cases by what the manager must do` | M |
| 6 | `workspace-launch` | deployment | 新增：`bsim start resolves a workspace and launches the profile` | A |
| | | deployment | `Doctor reports environment readiness` | M |
| | | deployment | `Doctor exposes the deployment data inventory` | M |
| | | distribution | `The repository exposes one generated handoff directory` | M |

计数：1 = 4M/4 block，2 = 4M/4，3 = 4M/4，4 = 2M+1A/3，5 = 3M/3，6 = 3M+1A/4。全部在 2 capability / 4 A+M / 6 block 之内。

**刻意不动的 requirement**（内部自洽，改了只是制造迁移）：`Setup can install a release tarball`、`Setup confines the first-use workspace to the standalone home`、`Clean removes only deployment metadata`、`The setup record is a per-profile registry`（保持 schema 2）、`The run index is derived data`、`Export writes a verifiable case package`、`Import verifies a package and creates a new case`（两者都以 `<case>` / `<new-dir>` 为参数，不引用 case root）。

**文档归属**：`docs/design/80-case-data.md` 由 #1 重写主体（workspace / run set / 归属），#3 更新归档与导出几行，#4 更新 receipt 与 session 几行，#6 收口校对；`README` 与 `_dist/安装手册.md` 只在 #6 一次写准。

**两条纪律**：

- **不改 requirement header 名**。`docs/spec-trace.md` 要求每条 requirement 恰好一行；改名要走 RENAMED block，会连带 proof 行与测试。本轮只改正文与场景。
- **protected 判定有先例**：`2026-10-27-case-data-contract`（改数据落点）是 protected（D67）；`2026-10-27-case-root-resolution`（只改解析与保护根）是 contract。`workspace-placement` 同时改落点与解析，按前者定 protected，需要 D89。

落地顺序 **1 → 2 → 3 → 4 → 5 → 6**：先把数据面（placement / creation / lifecycle）钉死，再做运行时与界面（session / entry），发行面（`bsim start` 与手册）最后——手册在最后一个 change 关闭时一次写准。

## 8. 证据边界与未验证项

证据分两层：**机制层已有 T**——宿主自带测试实跑，`working-directory` 22 项、`agent-instructions` 182 项全绿（见 [dsh-mechanisms §3.5](dsh-mechanisms.md)）；**组合层仍是 C**——我们的 profile、preset、binder 没有跑过。U-1/U-2 的代码路径已读实（M15–M17），剩下的问题不是「设计是否成立」，而是「在我们的组合里是否按此顺序发生」。

| # | 待证 | 关闭方式 |
|---|---|---|
| U-1 | `workingDirectory.set` 在 `agent/created` 里生效，且首个请求前完成 | 探针：临时 home + 临时 workspace，跑一次真 session，读 session log 的 `working-directory/change` 与首轮注入 |
| U-2 | 设置后指令链确实加载 run 的 `AGENTS.md` / `CURRENT.md` | 同上，检查首轮 baseline 消息里的文件清单 |
| U-3 | cwd = workspace 时可写 `<workspace>/runs/**` 与 `<workspace>/其它文件`，写 workspace 外被拒 | 同一探针里跑三次写 |
| U-4 | browse 型 picker（远程/SSH）在真实构建里可用，取消不写盘 | `pnpm test:page:dsh` + 真 Chrome |
| U-5 | 用户自己的 `AGENTS.md` 与 run 手册同时注入、互不吞掉；模型遵守用户约定，同时按 run 手册走流程 | 同一探针里放一份用户 `AGENTS.md` |

未证之前，任何文档不得声称「已支持」。关闭顺序与止损选项见 [landing-plan](landing-plan.md) P0。

## 9. 风险

| 风险 | 缓解 |
|---|---|
| 绑定窗口在真实时序里不成立 | 先做探针；降级路径写死：`set` 失败 ⇒ 留在 workspace + 显式 run 参数 + 可见错误；服务缺失 ⇒ 一条 sourced 指针。不临时发明第三条路 |
| 往用户项目写东西越界 | 硬规则：只建 `runs/`；onboarding 先说明再写；adopt 默认 copy |
| 模板/presets 变动打翻在途 case | 手册写清 `accept-pack`；0.2.0 升级章节给命令 |
| 6 个 change 拖长 | 1+2 落完即自成闭环（CLI 已可用）；后续每个 change 独立可回退 |
| 术语改动引发大面积文档返工 | 先改 `CONTEXT.md` / `CONTEXT-MAP.md` 两处定义，再动代码与其余文档；`docs-links` gate 兜底 |

## 10. 明确不做

- 不 fork DSH、不改 `vendor/`、不做第二 runtime；
- 不把 session log 或凭据搬进 workspace；
- 不自动迁移旧 case（只提供 `adopt`）；
- 不改 run 协议的状态机、gate、PEV 语义（只改位置与解析）；
- 不做多租户 / 跨机同步 / 自建 workspace registry；
- 不在用户项目里「顺手整理」任何非 `runs/` 的文件。
