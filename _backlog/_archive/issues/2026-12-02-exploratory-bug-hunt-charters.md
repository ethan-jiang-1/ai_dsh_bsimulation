---
status: 已结
opened: 2026-12-02
type: Task
review: agent
reviewed: 2026-12-03
reviewer: agent:owner
review_note: C1-C9 R1+R2 completed, BUG-337..424 all fixed and archived, 5 contract issues split out, 3 tooling recommendations landed; 0-change campaign closeout.
---

# Issue: 探索式找 BUG：风险排序与 SBTM 章程（交给多个 Agent 执行）

> 本卡是**探索式测试的作战卡**：给出风险排序、每个探测方向的理由，以及可以分别交给
> 不同 Agent 独立执行的 SBTM 章程（C1–C9）。执行 Agent **只需读本卡 + 本卡点名的文件**
> 就能开工；不要求读过产生本卡的对话。
> 本卡本身不授权任何产品改动：产出是**证据包 + 新 BUG 卡**，修复走
> [bug-fix](../../openspec/methods/bug-fix.md)。

## 问题与期望结果

**问题**。截至 2026-12-02，`_backlog/bugs/` 与 `_backlog/issues/` 下没有开放卡，
`pnpm verify` / `pnpm test` 都是绿的。但历史数据说明，绿灯和"没有缺陷"是两回事：

- 全部 327 张 BUG 卡里，`node probes/analyze/escape-rate.mjs` 统计到 P1=95、P2=232。
  按逃逸位置分：client-and-host-ui 76、gates-and-contracts 66、containment-and-fs 58、
  cli-and-e2e 33、host-state-and-concurrency 11。
- 永久回归落在哪条车道：spec 169、e2e 80、checks 42，**wholeClient = 0、entry = 0**。
  也就是说，没有一条回归是在"真实宿主 + 整个客户端装配"这个入口上抓到的。
- 最近一次探索会话（2026-12-01，提交 `d8d22dd4` + `ebbfabd5`）**一次就找出 4 个真
  缺陷**（BUG-332/333/334/335），后来又牵出了 BUG-331、BUG-336。这些缺陷全都是
  确定性套件在"干净的临时 home"里永远碰不到的。

**期望结果**。按 SBTM 方式（每个章程一个时间盒，每次会话结束做复盘）把下面 C1–C9
章程逐个跑完。每个章程交付：

1. 一个**会话证据包**，放在 `runtime/explore/<charter>-<date>/`，gitignored、只留本地；
2. 发现的每个真缺陷建一张 `pnpm backlog:new bug` 卡（状态 `调查中`），复现步骤、权威
   证据、怀疑的 owner 文件都要写清；
3. 在本卡 `## 会话记录` 里追加一行：章程、日期、执行者、发现、误报数、下一步。

## 当前情况

### 1. 缺陷聚集在哪（证据，2026-12-02 实测）

| 维度 | 数据 | 来源 |
|---|---|---|
| fix 提交总量 | 191 / 1700；W47 = 40、**W48 = 122（峰值）**、W49 截至 12-02 已有 18 | `git log --format=%s \| grep ^fix` |
| fix 的 scope | **cockpit 47**，其余都 ≤ 6（pack/gates/cli/brief 各 6，host/archive 各 5） | 同上 |
| fix 改动最多的源文件 | `packages/bizsim-pack/client/client.js` 41（这是构建产物，每次源码改动都会重新生成，计数偏高）、`packages/bizsim-pack/src/client/surfaces/cases.mjs` 13、`packages/bizsim-pack/src/cockpit/routes.mjs` 12、`packages/bizsim-pack/src/client/surfaces/actions.mjs` 10，`packages/bizsim-pack/src/lib/session-log.mjs`、`packages/bizsim-pack/src/lib/check.mjs`、`packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/client/store.mjs` 各 9 | `git log --since=60.days` |
| BUG 卡 slug 前缀 | cases 16、settings 12、setup 10、panel 8、doctor 8、pack/brief/archive 各 7 | `_backlog/_archive/bugs/` |

**近 30 张 BUG 卡（306–336）的根因类别**，章程就是照着这几类设计的：

- **投影 / 权威状态不一致**：306、309、311、313、329、**333**。最近一例是
  `projection.mjs::pendingHitl` 不读 `state.status`，终态阻塞的 run 在界面上仍显示可作答。
- **读取无界 / 性能随 home 大小退化**：334、**335**（`bsim trace --json` 在已有历史的
  home 上要 1m26s，空 home 上只要 0.063s）、336（性能回归测试里的"毒药"日志根本不是
  合法 zstd，测试实际没在测性能）。
- **隔离 / 启动器报告的事实是假的**：326、331（继承了调用方的沙箱）、**332**（home
  非空时 `BSIM_WORKSPACE` 被忽略，`gui.sh --json` 却仍然报告它）。
- **宿主形状假设**：312（子会话是裸 UUID）、321（Cordis inject 代理）、324、325（composer
  不绑定挂起的 ask）。
- **门禁 / 领域硬编码**：310、314、315（`calc.mjs` 写死 EUR）、316、320（panel 门用英文
  正则判共识）。
- **并发 / 锁**：322、330（`withLock` 默认等待预算 2000ms，满载并行时出 flake）。
- **React 渲染副作用 / i18n / 宿主 UI chrome**：304、305、307、319、324、328。
- **测试 oracle 空转**：323、336。断言观察的是实现自己打印的公告，而不是真正的效果。

### 2. 上次探索会话的做法：最有效的部分要继承

上次会话的方法论可以压成三条，本卡全部继承：

- **对账"报告的事实"和"权威状态"**：拿 `gui.sh --json` / `runtime/gui.state` 去对宿主的
  `storages/workspace.json`；拿 cockpit 投影去对 `state.json`。
- **故意用非空、真实、脏的 home**，不用干净的临时 home。
- **用 profile 定位卡顿**：CPU profile 显示 38% 在 session-log 的 `feed()`、23% 在 zlib，
  据此定位到了 BUG-335。

### 3. 现有的探索工具（复用，不要重造）

| 工具 | 用途 | 需要什么 |
|---|---|---|
| `probes/e2e/journey.mjs`（J1–J19）| 多案件 UI 旅程雷达，走 CDP | 运行中的 dev GUI + Chrome；`--fixtures-from <runs-dir>` 可重建 fixture |
| `probes/e2e/consistency.mjs`（`pnpm probe:consistency -- --workspace <dir>`）| 逐案件把 `state.json` 和宿主投影读取器做对照 | 什么都不需要 |
| `probes/e2e/page-replay.mjs` / `dsh-page.mjs` | 真实页面 + `noPageErrors` / `noSseWarnings` 绊线 | 构建好的 Web + Chrome |
| `probes/e2e/session.mjs` | 一次真实模型回合，把 UI 文本和会话日志对上 | 模型 |
| `probes/eval`（`pnpm probe:eval -- --self-check`）| L3.5 keyless 校准，19 个 slice | — |
| `probes/analyze/*` | escape-rate、surface-audit、trajectory、runs | — |
| `tools/dev/gui.sh --json`、`source tools/dev/env.sh` | 隔离的 dev GUI（`DSH_HOME=runtime/harness-home`）| — |

现有覆盖的缺口：journey 和 consistency 都是**按需跑、不进 CI**；测试几乎都在干净的
临时 `DSH_HOME` 里跑；真模型回合和故障注入**没人在跑**；并发写者只有
`tests/cli/concurrency.e2e.mjs` 和 `tests/lib/run/comparison-set.e2e.mjs`；窄屏几何只覆盖
了 505px 的 Studio。

### 4. 可以借鉴的 DSH 原生测试做法（只读参考，**不得修改 vendor**）

- [`vendor/dsh/docs/testing.md`](../../vendor/dsh/docs/testing.md)：只 mock 昂贵或不确定的
  边界（LLM、网络、时钟），其余全部用真实实现；**验证外部世界，不信 agent 自述**；走
  真实入口；record once / replay forever。
- `vendor/dsh/.agents/notes/implemented/testing/2026-07-24-web-gui-browser-e2e-lane.md`：
  浏览器车道的确定性规则。禁止 `networkidle`（SSE 连接一直挂着）；禁止对瞬时 DOM 做
  一次性断言；出现 `pageerror` 或"连接丢失 / 补洞"类 console warning 就判失败；不开
  retry；每个场景一个新 context、一个新 host；选择器只认 role、`data-*` 和可见文本；
  locale 固定。
- `vendor/dsh/apps/web/tests/smoke-real.e2e.ts`：**keyless 真实宿主冒烟**。spawn
  `dsh web --no-open --port 0`，配临时的 `DSH_HOME`，`DEEPSEEK_API_KEY=keyless-…`，
  `DEEPSEEK_BASE_URL` 指向自建的 Messages-SSE mock；解析 ready URL 拿到 token，换
  cookie，调 RPC（session/create、prompt、history）断言持久化状态，最后再断言 UI。
- `vendor/dsh/packages/test-support/llm-mock-server/src/{bin,cli}.ts`：可脚本化的
  `/v1/messages` SSE 服务器，内置 `connection_reset`、`stream_disconnect`、`stall`、
  `malformed_json`、`rate_limit`、`server_error`、`auth_error`，以及用 `--seed` 复现的
  `random` 序列，可以直接拿来做**故障注入**。它是 vendor 的 devDependency，只能只读
  运行（`node --import tsx …/bin.ts`）或参照它在本仓库另写一个约 50 行的 mock。
- `vendor/dsh/packages/test-support/llm-replay`：从录好的会话 JSONL 回放模型流，
  `replay.override.json` 可以注入失败、取消、挂起，teardown 时用 `assertConsumed()`
  检查有没有多余的模型调用。**在已安装的 profile 下能不能解析到这个包，还没实测过**。
- `dsh web --patch <overlay.yml>`（公开 CLI）：用 `disabled: true` 加 `insert` 改组合，
  例如关掉 `llm-deepseek`、插入 replay。参考 `apps/web/tests/pin-browse-picker.overlay.yml`。

### 5. 来自 RE-03 手册的约束（为什么不让 Agent 全自主探索）

参考资料：`~/ai_dev_harness_testing/20-deliverables/re-03-e2e-and-exploratory/`，重点读
`05-human-vs-agent-exploratory.md` 和 `06-e2e-slimming-and-triage-loop.md`。

- **Goal-Oriented Masking / Execution-Bias Attribution**：以"跑通"为目标的 Agent 遇到坏
  按钮会绕路，遇到异常渲染会怪自己点偏。所以本卡的章程**目标是证伪，不是跑通**；
  "绕过去了"本身就是一条发现。
- **探索误报率可能过半**（ISSTA'26 实测精确率 46.4%）：任何发现都必须有**权威证据**
  （`state.json`、bsim CLI 输出、宿主 storages、HTTP 响应体、宿主日志）并经人类分诊，
  **严禁把探索输出直接接进 PR 门禁**。
- **截图 + VLM 判绿不可信**：截图只能作为辅证，判定依据必须是确定性读数。
- **自愈放水**：执行 Agent **不得**为了让既有测试或探针变绿去削弱断言、加 skip、删用例。
  发现探针本身坏了，要单独记一条"探针缺陷"，不和产品缺陷混在一起。
- 真缺陷要**下沉到能稳定抓住它的最低一层**确定性测试（spec 优于 e2e 优于页面），
  这一步走 bug-fix 流程，不在探索会话里做。

## 风险排序：最想试探哪里，以及理由

排序综合三个因素：历史缺陷密度、现有确定性覆盖有多薄、一旦出问题伤害多大。

| # | 章程 | 为什么最想试探（一句话） |
|---|---|---|
| C1 | Cockpit 投影 ↔ `state.json` ↔ CLI 三方一致性 | 47 个 cockpit fix，同类缺陷（306/309/311/313/329/333）一再复发；状态组合空间大，现有 fixture 只覆盖了几个点 |
| C2 | `/bizsim/*` 路由的路径边界与文件系统约束 | 路由直接收客户端给的 `?run=<绝对路径>`；containment-and-fs 逃逸 58 次；越界伤害最大 |
| C3 | 脏 home、大 home、坏 home 下的会话发现与性能 | 334/335/336 只在已有历史的 home 上出现；最新的 fix 就在这里（`ad052f27`） |
| C4 | 启动器、多 home、多工作区隔离的"报告事实"对账 | 326/331/332 都属于"报的是一回事，实际是另一回事" |
| C5 | 模型边界故障注入（断流、卡死、坏 JSON、限流） | **完全没人跑过**；回合中途失败后的半成品状态、重试、投影表现都是未知数 |
| C6 | 并发：多 tab、多会话、CLI 与 GUI 同时写一个 run | 322/330 已证明锁预算在负载下会失效；多入口同时写的场景从没系统试过 |
| C7 | 门禁的领域硬编码（币种、语言、行业、tier） | 310/314/315/316/320 反复出现；gates-and-contracts 逃逸 66 次 |
| C8 | 客户端 UI：i18n、窄屏、StrictMode、HMR、宿主 UI chrome | 客户端源码是全库 fix 最密集的区域（构建产物 `client.js` 改动 41 次）；wholeClient 车道上零回归 |
| C9 | 安装、升级、迁移：旧 profile、旧 `state.json` schema、重复安装 | L2 只证明了干净安装；真实用户都是在旧版本上升级 |

建议的执行顺序：先跑 **C1、C2、C3**，三者可以并行；然后 C4、C6；C5 需要先造工具，
单独排；C7、C8、C9 排在最后。

## 章程（每个章程交给一个 Agent）

### 所有章程共用的规则（执行前必读）

- 入口文档：[AGENTS.md](../../AGENTS.md)、[CHARTER.md](../../CHARTER.md)、
  [dev-environment](../../docs/engineering/dev-environment.md)、
  [evaluation](../../docs/engineering/evaluation.md)、[testing](../../docs/engineering/testing.md)。
- **隔离**：先 `source tools/dev/env.sh`。每次会话自建一个 home，放在
  `runtime/explore/<charter>-<date>/home`。**不写 `~/.dsh`，不绑 3080 端口，不跑全局
  `dsh plugin` 安装，不修改 `vendor/dsh/` 下的任何文件。**
- **状态只经产品入口生成**：要构造某种 run 状态，优先用 `bsim` CLI（init、accept-pack、
  decide、block、close、migrate 等，先用 `bsim --help` 确认实际有哪些子命令）。只有在
  **故意模拟损坏或遗留数据**时才允许手写 `state.json`，并在证据里写明"手写"。
- **Oracle 优先级**：`state.json` / bsim CLI 读数 / 宿主 storages 与日志 / HTTP 响应体
  > DOM 文本 > 截图。**Agent 自己的结论不算证据。**
- **绊线**：会话期间出现以下任何一种，都要记录：`pageerror`、未处理的 Promise rejection、
  SSE 断连或补洞告警、宿主日志里的 warn/error、HTTP 4xx/5xx、单个操作耗时超过 2s。
- **时间盒**：每个章程默认 90 分钟。到时不管有没有发现都要停下来写复盘；还想继续，
  就在本卡开一个新的会话行。
- **去重**：下面这些已经登记过，不要重复报：T-029（composer 和 ask 卡不绑定挂起的
  提问）、T-030（宿主不限制 ask 的 timeout）、T-031（附件读取行显示内容哈希路径）、
  danger-full-access 的权限表述偏大（见 `docs/engineering/dev-environment.md`），以及
  `_backlog/_archive/bugs/` 里所有已修的卡。动手前先 `grep` 一遍 archive。
- **证据包结构**（`runtime/explore/<charter>-<date>/`）：`SESSION.md`（章程、时间盒、
  执行步骤、观察、发现、误报、复盘）、`commands.log`、`repro/`（最小复现脚本）、
  `evidence/`（state 快照、HTTP 响应、日志摘录、必要时截图或 CDP trace）。
- **建卡**：`pnpm backlog:new bug --slug <slug>`。卡里写清症状（含复现命令）、权威证据、
  怀疑的 owner 文件、预期行为的出处（CHARTER、openspec spec 或文档）。**只建卡，不修**，
  严重度留空等人分诊。

### C1 · Cockpit 投影 ↔ `state.json` ↔ CLI 三方一致性

- **风险假设**：在 `phase × status × 决策账本 × 重试耗尽 × brief 新旧 × check 历史`
  的组合里，还有 cockpit 显示和权威状态对不上的点。比如显示可作答、显示阶段、
  显示 FINAL 状态、显示下一步。
- **owner 文件**：`packages/bizsim-pack/src/cockpit/{projection,process,routes,cases,studio}.mjs`、
  `src/client/surfaces/{cases,brief,actions,ambient}.mjs`、`src/client/` 下其余源码（构建产物 `packages/bizsim-pack/client/client.js` 由它们生成）、
  `src/lib/{state,ledger,decisions,brief-readiness,check}.mjs`。
- **手段**：
  1. 造工具：写一个一次性的**状态组合生成器**，用 bsim CLI 批量派生 run，至少覆盖
     blocked+exhausted、closed 后又出现 check FAIL、legacy brief、not-ready、多候选、
     回滚后重跑（`rerun`）、archive 后再 adopt 这几种。
  2. 对每个 run 跑 `pnpm probe:consistency -- --workspace <ws>`，再直接请求
     `/bizsim/projection?run=…`（含 `detail=process|studio`）和 `/bizsim/final`，把结果和
     bsim CLI 的读数（`bsim runs` / `bsim check` / `bsim brief` 等）**三方 diff**。
  3. 用 `journey.mjs --fixtures-from <生成的 runs>` 跑 UI，核对 DOM 上的可作答控件、
     阶段、按钮是否和投影一致。
- **Oracle**：CLI 和 `state.json` 是权威。投影和 DOM 必须与之一致，不能多给决策入口，
  也不能少给。
- **停止条件**：组合覆盖到上面列的全部类别，或者时间盒到。

### C2 · `/bizsim/*` 路由的路径边界与文件系统约束

- **风险假设**（只是假设，尚未验证）：`routes.mjs::runFrom` 直接拿客户端给的 `run`
  查询参数当路径用，`projectionRoute` 只检查 `isRunDir(run)`。如果没有其他地方约束
  "run 必须在已注册的工作区之内"，带有效 token 的页面就能读到工作区之外任何长得像
  run bundle 的目录（同机另一个用户的工作区、别的 home 的 runs）。同类入口还有
  `/bizsim/final`、`/bizsim/run-settings`（**写**）、`/bizsim/cases/new`（**写**）、
  `/bizsim/workspace`、`/bizsim/workspace/default`、`/bizsim/session/enter`。
- **owner 文件**：`packages/bizsim-pack/src/cockpit/routes.mjs`、`new-case.mjs`、
  `src/lib/{paths,workspace,run-settings}.mjs`、`src/host/workspace.mjs`。
- **手段**：在本地 dev GUI 上用 `curl` 或 CDP 的 `fetch` 带合法 token 构造请求，逐个试：
  工作区外的绝对路径、`..` 穿越、symlink 指向工作区外、URL 编码绕过、Windows 风格
  路径、超长路径、`run` 和 `session` 同时出现、写路由用非 POST 方法或带畸形 body、
  对另一个 home 的 run 发写请求。J17/J18 已经覆盖了部分 symlink 读场景，**跑之前先
  读这两条**，不要重复。
- **Oracle**：先在 CHARTER、openspec specs 和 `docs/` 里查清楚"路由允许读写哪些路径"
  这条约束到底写在哪里。**没有成文约束本身就是一条发现**，记成 issue 而不是 bug。
  有成文约束时，越界读写判为 bug，并附上响应体和越界读到的内容摘要（不要把敏感内容
  原样贴进卡里）。
- **伤害上限**：只在 `runtime/explore/` 下自建的目标上试写操作，**绝不对真实用户目录
  执行写请求**。

### C3 · 脏 home、大 home、坏 home 下的会话发现与性能

- **风险假设**：BUG-335 修了"读会话日志的头部"，`ad052f27` 把子会话发现限定在父会话
  自己的记录里。但别的读取路径（trace、check pev、doctor、runs、cockpit 投影里的会话
  解析）可能还在全量扫描或全量解压，或者遇到坏日志就整体失败。
- **owner 文件**：`packages/bizsim-pack/src/lib/{session-log,trace,trajectory-diagnose,check}.mjs`、
  `src/host/{session-link,trace-log}.mjs`、`scripts/bsim/commands/{doctor,runs}.mjs`。
- **手段**：
  1. 造工具：写一个**脏 home 生成器**，产出 N（建议取 100 / 1000 / 5000）个会话日志，
     混入**合法 zstd** 的大日志（这一点很重要，BUG-336 就是栽在"毒药"不合法上）、
     截断的帧、零字节文件、裸 UUID 子会话、父会话在别的 home、同名但不同 home 的
     会话、超长单行。
  2. 在空 home 和脏 home 上分别对同一个 run 跑 `bsim trace --json`、
     `bsim check --gate pev`、`bsim doctor`、`bsim runs`，以及 `/bizsim/projection`，
     **差分比较输出和耗时**。
  3. 慢的路径用 `node --cpu-prof` 定位热点。
- **Oracle**：两种 home 下输出必须一致；耗时不能随 home 大小线性增长，参照基线
  `trace` 在空 home 上 0.063s；坏日志只能跳过并给出可读告警，不能让整条命令失败或
  卡住。

### C4 · 启动器、多 home、多工作区隔离

- **风险假设**：`gui.sh` 报告的端口、pid、workspace、权限，和宿主实际状态在边角情况下
  对不上。可能的边角：复用已有进程（`status: reused`）、`runtime/gui.state` 已过期、
  pid 被其他进程复用、两个工作区 basename 相同、`BSIM_WORKSPACE` 指向不存在的目录或
  run set、改 workspace 后重启。
- **owner 文件**：`tools/dev/gui.sh`、`tools/dev/env.sh`、
  `packages/bizsim-pack/src/host/{default-workspace,workspace,credentials}.mjs`、
  `scripts/bsim/commands/{setup,doctor,start}.mjs`。
- **手段**：建一张"操作序列 × 预期事实"矩阵逐行执行，每一步都对账三处：
  `gui.sh --json` 的输出、`runtime/gui.state`、宿主 storages（`workspace.json` 等）加上
  页面上的工作区 chip。另外跑一次 `bsim setup` 的第二个隔离部署，确认它和 dev home
  互不串扰。
- **Oracle**：三处事实必须一致；任何一处"报告的事实"和权威对不上，就是一条发现。

### C5 · 模型边界故障注入（需要先造工具）

- **风险假设**：Lead 或子 agent 回合中途遇到断流、卡死、坏 JSON、429、5xx 时，
  `state.json` 可能被写了一半，产物可能残缺，cockpit 可能显示"进行中"却永远不结束，
  重试可能写出重复的账本行，用户再发消息可能被吞掉。
- **手段**：
  1. 造工具：照 `smoke-real.e2e.ts` 的模式，在**本仓库的 `runtime/explore/`** 下写一个
     一次性驱动脚本。spawn `dsh web --no-open --port 0`，配临时 `DSH_HOME`，
     `--patch` 本仓库自写的 overlay，`DEEPSEEK_BASE_URL` 指向 mock。mock 可以只读
     运行 vendor 的 `llm-mock-server`，也可以参照它自写；用 `--seed` 让 `random` 序列
     可复现。
  2. 在 BizSim 的几个关键阶段注入故障：建案、basis、scenario、panel、PEV、brief。
     每个阶段至少注入一次 `stream_disconnect` 和一次 `stall`。
  3. 每次故障之后读 `state.json`、run 目录树、cockpit 投影和会话 history，然后
     "恢复模型、再发一条消息"，看系统能否继续。
- **Oracle**：`state.json` 必须满足 CHARTER 里的不变量（单写者、revision 单调递增）；
  不能有残缺产物被当成完成；投影不能永远停在进行中；恢复后能继续推进。
- **前置风险**：回放插件在已安装 profile 下能否解析还没验证过。先花 15 分钟做可行性
  验证，不可行就只用 mock server 这条路。

### C6 · 并发与多入口同时写

- **风险假设**：两个 tab、两个会话或 CLI 与 GUI 同时操作一个 run 时，可能出现账本
  重复行、revision 回退、settings 互相覆盖（J13 只测了单写者）、在 run 打开时 archive
  导致投影 500、`withLock` 等待超时后错误信息不可读。
- **owner 文件**：`src/lib/{state,write,ledger,decisions,run-settings,case-archive}.mjs`、
  `src/cockpit/routes.mjs`。
- **手段**：写一个并发驱动脚本，N 个 `bsim decide` 或 settings 写入加上 GUI 轮询同时
  进行。用 `BSIM_LOCK_WAIT_MS` 调小等待预算，或者用 CPU 压力放大竞态窗口。每轮结束
  检查账本、`state.json` 和投影。参照 `tests/cli/concurrency.e2e.mjs`，找它**没覆盖到**
  的写入入口。
- **Oracle**：恰好一个写者成功，或者全部按顺序落账；revision 单调递增；失败一方拿到
  可读的错误。

### C7 · 门禁的领域硬编码（属性 / 蜕变测试）

- **风险假设**：门禁和计算里还残留只对 SaaS、EUR、英文、三档 tier 成立的硬编码。
- **owner 文件**：`src/lib/gates/*.mjs`、`src/lib/{calc,ledger,value,posture}.mjs`、
  `presets/`、`scaffold/` 下的模板。
- **手段**：**蜕变关系**。同一个案件只换币种（EUR→CNY/JPY，JPY 没有小数位）、只换
  语言（英→中，包括全角标点）、只换行业（SaaS→制造/零售）、只改 tier 数量（2 档或
  5 档），然后跑 `bsim check` 各个 gate 和 `bsim calc`。**门禁结论不应该随这些无关
  变换而翻转**。另外用一次性脚本扫 `gates/` 里的英文正则、币种字面量和魔法数，
  整理成清单。
- **Oracle**：蜕变前后门禁结论一致；数值结果按汇率或单位换算后闭环，不出现 NaN、
  负值或精度丢失。

### C8 · 客户端 UI 的稳健性

- **风险假设**：客户端源码是全库 fix 最密集的区域（构建产物 `client.js` 改动 41 次），wholeClient 车道上零回归。可能的问题：
  会话中途切换 zh/en 后残留另一种语言、在 320 / 375 / 768px 宽度下布局崩、React
  StrictMode 双渲染下出现重复卡片（BUG-307 的同类）、HMR dispose 后有残留的 interval
  或 fetch、长历史下轮询退化、宿主 chrome（右栏、tab、trajectory）可见性和预期不符。
- **手段**：复用 `journey.mjs` 的 CDP 工具函数，或者照搬 DSH web 车道的确定性规则
  自写；在多个视口和 locale 下走 J1–J19 的主要旅程；用
  `Performance.getMetrics` 和网络计数观察轮询频率与内存；用 `pnpm test:bilingual`、
  `pnpm test:client:whole` 做基线。
- **Oracle**：没有 `pageerror`；文案和 locale 一致；同一份投影只渲染一次；dispose 之后
  网络请求降到 0。

### C9 · 安装、升级、迁移

- **风险假设**：L2 只证明了干净安装。在已经装过旧版 pack 的 profile 上升级、卸载后
  重装、拿旧 schema 的 `state.json` 跑 `bsim migrate`、预设被用户改过后升级，这些路径
  都没有证据。
- **手段**：用 `git worktree` 取历史 tag 打出旧 tarball，装进
  `runtime/explore/c9/home`，建案并推进几步，然后装当前的 `_dist` tarball。之后跑
  `bsim doctor`、`bsim migrate`，打开 GUI 看旧案件。安装后的依赖树检查参照 DSH 的
  `apps/cli/tests/profiles/packed-installation.ts`：断言没有指回 workspace 的链接。
- **Oracle**：旧案件可读，迁移后 `state.json` 合规，doctor 结论和实际状态一致，不残留
  旧版本的 client bundle。

## 未决问题

1. **造的工具要不要入库**？状态组合生成器、脏 home 生成器、故障注入驱动这三个，
   可以先只留在 `runtime/explore/`，证明有价值之后再走 change 进 `probes/`。是否进
   `probes/` 的 Change map 届时另定。
2. **能否以只读方式 import / 运行 vendor 的 `test-support` 包**？这不改 vendor 文件，
   但要确认 `checks/gates/vendor.mjs` 和依赖解析不会受影响。
3. **C5 的真模型预算**：是只用 mock，还是另外允许少量真实模型回合（`probe:eval`、
   `session.mjs`）？
4. **分诊人**：探索发现要由谁复现、定级？RE-03 要求功能正确性的终审归人。
5. C2 如果证实存在越界读写，按安全问题处理：是否需要先私下通报再建公开卡？

## 下一步

- [x] 人确认章程优先级，并回答未决问题 1–5（至少回答 2 和 4）。→ 2026-12-02 用户指示：9 个章程全部派发；同日叫停探索，转入修复轮。
- [x] 并行派发 C1 / C2 / C3 给三个 Agent，每个 Agent 拿到的指令是"读本卡 + 共用规则
      + 自己那个章程"。
- [x] 每次会话结束，在本卡 `## 会话记录` 追加一行；真缺陷建 BUG 卡并在这里链接。
- [x] 第一轮跑完后复盘：哪些章程命中率高、哪些工具值得入库。据此决定本卡转
      `待落地`（届时写 Change map），还是以 `change: none` 结卡。

## 方案与取舍

- **选择：人持章程，Agent 在四个切口上放大**（按 RE-03 的划分：造工具 / 超量发散 /
  领域不变量 / 异步沙箱线索）。**不选**全自主的"让 Agent 随便点一点"：RE-03 引用的
  实证显示全自主探索检出率低，还会绕开故障；上次会话的 4 个缺陷也都来自有明确假设
  的对账。
- **选择：用权威状态对账作 oracle**。**不选**截图 + VLM 判定，原因是盲评和副作用失明。
- **选择：keyless mock 加故障注入**，真模型只做受控观察。真模型 CI 会腐化，成本高，
  而且结果不可复现。
- **选择：用脏的真实 home**，弥补确定性套件只在干净 home 上跑的系统性盲区。
- **代价**：分诊必须有人参与；造工具要花时间；C5 依赖一个还没验证的工具链。

## 验收标准

- AC1：C1–C3 各至少完成一次时间盒会话，证据包结构符合共用规则。
- AC2：每个真缺陷都有一张 BUG 卡，带最小复现和权威证据；每条误报都在 `SESSION.md`
  里记明原因。
- AC3：本卡 `## 会话记录` 的每一行都能追溯到证据包和对应的卡。
- AC4：整个过程没有修改 `vendor/dsh/`，没有写 `~/.dsh`，没有绑 3080 端口，没有削弱
  任何既有测试或探针的断言。

## 会话记录

| 日期 | 章程 | 执行者 | 时长 | 发现（卡号）| 误报 | 证据包 | 下一步 |
|---|---|---|---|---|---|---|---|
| 2026-12-02 | C1 投影↔state↔CLI | subagent C1 | ~55min（叫停） | BUG-337、BUG-353、BUG-355；探针缺陷 BUG-354 | 8 条假设已排除 | `runtime/explore/c1-2026-12-02/` | FEEDBACK 生命周期另立 BUG-355；DOM/journey 未跑 |
| 2026-12-02 | C2 路由路径边界 | subagent C2 | ~75min | BUG-339（写侧）、BUG-351；issue `2026-12-02-cockpit-route-run-root-set-contract` | 3 条（curl cookie 坑、假 400） | `runtime/explore/c2-2026-12-02/`（120 请求 0 fail） | `session/enter` 的 bind 包含性未验；逃逸 canary 0 命中 |
| 2026-12-02 | C3 脏/大/坏 home | subagent C3 | ~65min（叫停） | BUG-345、BUG-346、BUG-347、BUG-356 | 5 项设计如此 | `runtime/explore/c3-2026-12-02/` | 坏 home 其余分支已测；桶回退是常态路径（40/40 真实日志无 catalog） |
| 2026-12-02 | C4 启动器/多 home | subagent C4 | ~75min | BUG-338、BUG-340、BUG-348、BUG-349、BUG-350 | 7 条（含 1 条 dedupe） | `runtime/explore/c4-2026-12-02/` | 第二套 home 隔离已对账；旧 3132 dev GUI 未触碰 |
| 2026-12-02 | C5 模型故障注入 | subagent C5 | ~45min（叫停） | 无卡；线索 C5-1（断流耗尽后投影无失败标记，待分诊） | 2 条 + 2 个无效 trial（真模型误拼） | `runtime/explore/c5-2026-12-02/` | `llm-replay` 在已装 profile 不可解析→只能 mock；mid-turn 写入未达成 |
| 2026-12-02 | C6 并发多入口 | subagent C6 | ~41min | BUG-344；issue `2026-12-02-check-command-writes-check-log-without-lock` | 4 条 | `runtime/explore/c6-2026-12-02/` | `publish×2`/`session/enter` 未测；自然幽灵 1/30 |
| 2026-12-02 | C7 门禁领域硬编码 | subagent C7 | ~80min | BUG-341、BUG-342、BUG-343 | 2 条 + 6 项设计如此 | `runtime/explore/c7-2026-12-02/` | `brief` 语言轴未做；CNY/JPY 无成文指引（文档缺口） |
| 2026-12-02 | C8 客户端 UI | subagent C8 | ~50min（叫停） | BUG-352 | 4 条明确误报 | `runtime/explore/c8-2026-12-02/` | 窄屏/切换/CJK 均为负面结论；长历史轮询未测 |
| 2026-12-02 | C9 安装升级迁移 | subagent C9 | ~20min（叫停） | 无（0 候选；6 个单元未执行） | 1 条（子串 grep） | `runtime/explore/c9-2026-12-02/` | 0.5.5 tarball 不含 `client/client.js`；升级链仍无证据 |
| 2026-12-03 | C9 安装升级迁移（R2） | subagent C9-R2 | ~19min | BUG-361（探针）、BUG-362、BUG-363、BUG-364、BUG-365、BUG-366、BUG-367；issue `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`、`2026-12-03-setup-create-spec-vs-test-contradiction` | 9 条假设已排除 | `runtime/explore/c9-r2-2026-12-02/` | 全部 6 单元补齐（含 `0.5.3→0.5.6` / `0.5.5→0.5.6` / `0.5.6→0.5.7` / `c378491b→HEAD`）；无残留进程 |
| 2026-12-03 | C1 投影↔state↔CLI（R2） | subagent C1-R2 | ~25min | **BUG-368（P0 回归）**、BUG-369、BUG-370、BUG-371、BUG-372、BUG-373、BUG-374；探针缺陷 BUG-375 | 6 条假设已排除 | `runtime/explore/c1-r2-2026-12-02/` | 31 案全矩阵 + 真实 Headless Chrome CDP 补齐；BUG-337 半修/BUG-354 仍有盲区；另记 `brief.mjs:46` 读不存在的 `p.run.phase` |
| 2026-12-03 | C5 模型故障注入（R2） | subagent C5-R2 | ~26min | **BUG-368（交叉实证）**、BUG-376、BUG-377、BUG-378 | 7 条假设已排除（含 C5-1 vendor 侧行为） | `runtime/explore/c5-r2-2026-12-02/` | 可控 SSE mock 打通 Lead+4 子代理全阶段 mid-turn 故障注入；DSH v4 `turn/end.data.reason.kind` 影子契约坐实 |
| 2026-12-03 | C2 路由路径边界（R2） | subagent C2-R2 | ~19min | **BUG-368（三线实证）**、BUG-379、BUG-380、BUG-381、BUG-382、BUG-383 | 全部 URL 规范化/头伪造绕过与 canary 泄漏均排除（138 例 0 泄漏） | `runtime/explore/c2-r2-2026-12-02/` | 补齐 `session/enter` 包含性、`POST run-settings` symlink 覆写、`detail=process/studio` 6 产物 G18 与相对路径核验 |
| 2026-12-03 | C6 并发多入口（R2） | subagent C6-R2 | ~18min | BUG-384、**BUG-385（锁 split-brain）**、BUG-386、BUG-387、BUG-388、BUG-389、BUG-390、BUG-391 | BUG-344 持锁核心（0/30）、`publish×6`（1/6）、`rerun×4`（1/4）、活宿主并发读（0/97 错）均通过 | `runtime/explore/c6-r2-2026-12-02/` | 挖出 `withLock` 0-byte claim 双进临界区、`research` 全无锁、`advance` 锁外 `writeCurrent` 与 `archive` 幽灵目录 |
| 2026-12-03 | C3 脏/大/坏 home（R2） | subagent C3-R2 | ~20min | BUG-392、BUG-393、BUG-394、BUG-395、BUG-396、BUG-397 | 7 条假设已排除（N=5000 下 `brief`/`structure`/`doctor`/`list`/`cases` 平稳） | `runtime/explore/c3-r2-2026-12-02/` | 挖出 `sessions/` EACCES/ENOTDIR 打崩 `detail=process` 400、`BSIM_HOME` 脑裂绕过 `bsim session`、4-lane `pev` 8× 重复解压与 `session-link` 热路径解压风暴 |
| 2026-12-03 | C4 启动器/多 home（R2） | subagent C4-R2 | ~18min | BUG-398、BUG-399、BUG-400、BUG-401、BUG-402、BUG-403、BUG-404、BUG-405、BUG-406 | 空格/CJK 路径、双 home 凭据隔离、symlink 去重等均通过 | `runtime/explore/c4-r2-2026-12-02/` | 挖出 `credentials.enabled=false` 无效、只读工作区 `doctor` 误绿、`env.sh` 漏 unset `BSIM_HOME`、多 profile 串读 `bizsim` 与 `gui.sh` 空路径落仓库根 |
| 2026-12-03 | C8 客户端 UI（R2） | subagent C8-R2 | ~35min | BUG-407、BUG-408、BUG-409、BUG-410、BUG-411、**BUG-412（跨案剪贴板串写）**、BUG-413、BUG-414 | 窄屏 320–768px、StrictMode 双挂载、在线 `zh↔en` 切换、已绑定长历史轮询与 30 轮 tab 切换均通过 | `runtime/explore/c8-r2-2026-12-02/` | 补齐长历史/未绑定 2s `POST /bizsim/cases` 风暴、dispose 后异步回填、三面板 HTTP 500 泄漏与跨案剪贴板串写 |
| 2026-12-03 | C7 门禁领域硬编码（R2） | subagent C7-R2 | ~21min | BUG-415、BUG-416、BUG-417、BUG-418、BUG-419、BUG-420、BUG-421、BUG-422、BUG-423、BUG-424；issue `2026-12-03-calc-unit-consistency-and-sign-domain-contract` | 6 非 SaaS 行业、7 币种 FX 缩放闭环、1/2/4/5/7 档情景与 3/5/7 席评审均通过（822 次 CLI 调用） | `runtime/explore/c7-r2-2026-12-02/` | 补齐 `brief`/`pack` 语言轴、多候选 `structure`/`pack` 漏检、`calc` 数组强转与 `scenario` `not_<column>` 反模式 |

### 第一轮复盘（2026-12-02）

- **命中率**：C1（3 真 + 1 探针缺陷）、C2（1 bug + 1 探针缺陷 + 1 issue）、C3（4）、C4（5）、C6（1 + 1 issue）、C7（3）、C8（1）都有真缺陷；C5 只有线索，C9 无结论（时间盒只够前置单元）。
- **共同病因**：① reader 未复刻 writer 的接受条件（337/353/355）；② "报告的事实 ≠ 权威"（338/340/348/349/350）；③ 会话日志读取无界或容错粒度不一致（345/346/347/356）；④ 门禁/解析只对英文与 en 数值格式成立（341/342/343）。
- **工具价值**：`probes/e2e/consistency.mjs` 在本次四例真不一致上全绿（BUG-354），不能作为唯一 oracle；`bsim` CLI + `state.json` + 直接 import 读取器是最可靠的组合。
- **不建议入库**：一次性生成器（脏 home、状态组合、故障注入）先留在 `runtime/explore/`，等修复轮验证价值后再走 change 进 `probes/`。

### 第二轮复盘（2026-12-03，全量 C1–C9）

- **总产出**：9/9 章程全部跑满，单写者串行落卡 **64 张新 BUG 卡（`BUG-361`–`BUG-424`，含 2 张探针/门禁缺陷 `BUG-361`/`BUG-375`）+ 3 张新 Issue 卡**（`local-tarball-upgrade-deleted-tarball-contract`、`setup-create-spec-vs-test-contradiction`、`calc-unit-consistency-and-sign-domain-contract`），全零重复，无源码改动、无残留进程。
- **命中分布**：C9（7 bug + 2 issue）、C1（8 bug，含 P0 回归）、C5（3 新 bug + 交叉证实 BUG-368）、C2（5 bug + 三线证实 BUG-368）、C6（8 bug）、C3（6 bug）、C4（9 bug）、C8（8 bug）、C7（10 bug + 1 issue）——**9/9 章程 100% 命中真缺陷**。
- **六类跨章程系统性根因**：
  1. **测试与真实运行时脱节（影子契约 / 假 `ctx`）**：`BUG-368`（单测用假 JS `ctx` 掩盖真实 Cordis 严格代理上 `connection` 未 `inject`，令 4 条写路由全挂 400）；`BUG-376` / `BUG-378`（3 份单测全手写 DSH v4 永不发出的假事件 `turn/failed` / `turn/aborted`，令 `trace` 门禁对全部 8 类模型崩溃及 4 子代理崩溃完全失明）。
  2. **锁与并发边界缺口**：`BUG-385`（`withLock` 0-byte claim 致 2 OS 进程 split-brain 同进临界区）、`BUG-384`（`bsim research` 全无锁致 `DEC`/`SRC` 重复与跨文件矛盾）、`BUG-386`（`advance` 锁外 `writeCurrent` 56.7% 打红 `structure`）、`BUG-387`（锁外/锁后写者 85% 重建归档幽灵目录挡住 `restore`）、`BUG-388`/`389`/`390`/`391`。
  3. **写侧与读侧/路由侧不对称**：`BUG-369`/`370`/`371`/`373`/`374`（投影与 CLI/门禁在 `stop`/`exhausted-at-candidates`/`pev`/`superseded`/`revise` 失步）；`BUG-379`/`380`/`381`/`382`/`383`（`session/enter` 绑归档/嵌套/legacy、`POST run-settings` 覆写 symlink、6 产物 G18 崩溃）；`BUG-377`（损坏 panel JSON 报 `ok`）。
  4. **跨版本与真实用户安装环境盲区**：`BUG-361`（官方预发布 `upgrade-smoke` 自身已坏）、`BUG-362`（`./bin/bsim` 忽略 `pack_accept` 升级后恒 exit 127）、`BUG-363`/`364`/`365`/`366`/`367`（unversioned 崩溃、0.5.3 schema 10 语言误报、`doctor --data` 缺 `--profile`、泄漏仓内路径）。
  5. **多 home / 多 profile / `BSIM_HOME` 环境分裂**：`BUG-393`（`session-log` 忽略 `BSIM_HOME` 致 `bsim session` 绕过校验）、`BUG-398`（`credentials.enabled=false` 无效）、`BUG-399`/`400`/`401`/`402`/`403`/`404`/`405`/`406`（只读工作区 `doctor` 误绿、`env.sh` 漏 unset `BSIM_HOME`、多 profile 串读 `bizsim`、`gui.sh` 空路径落仓库根）。
  6. **客户端生命周期/数据串写与门禁中英/基数不对称**：`BUG-412`（跨案剪贴板串写并提示已复制）、`BUG-407`（未绑定会话每 2s 全盘扫描 `cases`）、`BUG-408`/`409`/`410`/`411`/`413`/`414`；`BUG-415`（`pack.mjs` 局部遮蔽 `text()` 吞掉全部 panel verdict）、`BUG-416`–`BUG-424`（`calc` 数组强转 `[10,20]->1020`、`scenario` 命中 `not_<column>` 反模式、多候选 `structure` 跳过 `PLAN.md`/`pev/c`、`FINAL` 漏检 CJK 文件名）。
- **工具入库建议（供人裁决）**：
  1. **建议晋级进 `checks/` 或 `probes/`**：① **真实 Cordis 严格代理写路由冒烟**（防 `BUG-368` / `BUG-321` 类假 `ctx` 复发）；② **C5 可编程 keyless `/v1/messages` SSE mock 驱动**（`runtime/explore/c5-r2-2026-12-02/repro/{mock-llm,harness}.mjs`，专打真 DSH v4 事件日志）；③ **修复并纳管 `checks/release/upgrade-smoke.mjs`（BUG-361）** 与 **补盲 `probes/e2e/consistency.mjs`（BUG-375）**。
  2. **继续留在 `runtime/explore/` 或随修复下沉为 `.spec.mjs`/`.e2e.mjs`**：C1/C2/C3/C4/C6/C7/C8 的一次性构造脚本按 RE-03 第 6 章漏斗在修复各卡时下沉到最低层确定性测试，不直接接入 PR 门禁。

## Change map
- change_count: 0
- changes: none
- why_this_many: none: R1+R2 全部 9 章程（C1–C9）已执行完毕，产出的 88 张 BUG 卡（BUG-337–BUG-424）已全部修复归档，5 项契约缺口已各自拆出独立 issue；复盘建议的 Cordis 严格代理测试（BUG-368）、upgrade-smoke（BUG-361）与 consistency 补盲（BUG-375）均已入库，C5 SSE mock 留存 runtime/explore/ 不预建冗余抽象。
- not_split_because: 本卡是探索战役统筹卡，不直接承载产品变更。
- landing_order: none

## 落地关联

- change: none (探索战役已完结；工具入库建议中 3 项已随 BUG-361/368/375 落地，C5 mock 暂留本地按 simple-reliable-control 原则不预建单消费者框架)
- AC1: `_backlog/_archive/issues/2026-12-02-exploratory-bug-hunt-charters.md` (`## 会话记录` R1+R2 全部 C1–C9 覆盖，证据包位于 `runtime/explore/c1..c9-*/`)
- AC2: `_backlog/_archive/bugs/` (`BUG-337`–`BUG-424` 共 88 张全部建卡并已修归档；契约问题已分拆至 `_backlog/issues/2026-12-02-*` 与 `2026-12-03-*`)
- AC3: `_backlog/_archive/issues/2026-12-02-exploratory-bug-hunt-charters.md` (`## 会话记录` 18 行逐一对应 `runtime/explore/` 证据包与归档卡号)
- AC4: `checks/gates/vendor.mjs` (`vendor/dsh` 只读无脏改，隔离 `DSH_HOME`，无削弱断言)
