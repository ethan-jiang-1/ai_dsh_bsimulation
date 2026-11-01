# Issue: 把 BizSim 从「数据落在 workspace」修正为「插件是产品、workspace 是用户项目」

> 立卡: 2026-11-01 | 状态: 已结 | 类型: Feature

研究：[2026-11-01-plugin-as-product](../research/2026-11-01-plugin-as-product/README.md) · 反省 [retrospective](../research/2026-11-01-plugin-as-product/retrospective.md) · 模型 [plugin-product-model](../research/2026-11-01-plugin-as-product/plugin-product-model.md) · 证据 [gap-audit](../research/2026-11-01-plugin-as-product/gap-audit.md) · 计划 [landing-plan](../research/2026-11-01-plugin-as-product/landing-plan.md) · review [review-plan](../research/2026-11-01-plugin-as-product/review-plan.md) · 拍板 [decision-register](../research/2026-11-01-plugin-as-product/decision-register.md)

上游：[2026-10-29-bizsim-product-journey](2026-10-29-bizsim-product-journey.md)（产品定义与 L4 验收）；数据面 [2026-11-01-workspace-as-product](../research/2026-11-01-workspace-as-product/README.md)（run 落 `<workspace>/runs/` 的结论继续有效）。

## 问题与期望结果

上一轮把 run bundle 搬进了 `<workspace>/runs/`，但把产品框架命名成 “workspace as product”，实现上也只搬了数据：**页面仍把 run 注册成 DSH workspace，并在 run 上建 session**；**`bsim start` 把 workspace 放进环境变量，但没有任何 Host 路由/客户端读它**；**权威 spec、数据卡、pack README、指南和手册仍各留一半旧模型**。结果是：文件在用户项目里，产品能力仍被关在 run 里；README 的“point it at your project folder”在运行时并不成立。

期望结果（可观察）：

- 产品 = **pack + 专用 named profile**（`dsh --profile bizsim`）；`bsim start` 只是薄 bootstrap，`bsim setup` 只是自托管安装器。
- workspace = 用户项目；启动时解析（`--workspace` → `BSIM_WORKSPACE` → setup record → 最近 `runs/`）或在首屏询问；**页面能通过 `GET /bizsim/workspace` 拿到它**。
- 新 session 的 `header.cwd` = workspace（sandbox 写根覆盖整个项目）；有效工作目录 = `<workspace>/runs/case-<slug>`（指令链/相对路径/`./bin/bsim`）。
- 证据门（`bsim check --gate trace` / publish）能接受“workspace header + bound run”，旧 cwd=run session 仍可读。
- 安装面按 DSH 生命周期：Plugins 页优先（若 registry 可用）；CLI 仅 web 自动化；自托管 `bsim setup`；不 `--profile desktop`；三个成功/重启/真启动诊断/首启 token 门都有说明。
- README、`_dist/安装手册.md`、pack README、数据卡、术语、spec、测试与门禁说同一个模型；旧根在 0.3.0 移除，`adopt` 只作一次性迁移。

## 上一轮歪在哪（先认账）

1. **框架错位**：把“workspace 是产品边界”当成产品定义。产品其实是插件 + 它自己的启动 profile；workspace 只是它工作的用户项目。
2. **只搬数据、没搬会话**：`createNewCase` 仍 `workspaces.create({ path: created.casePath })`，`openCase` 仍在 run 的 workspace 上建 session；`header.cwd` = run，sandbox 写根 = run。`workspace-session` 的 host 绑定单测用的是伪造的 `header.cwd = workspace` session，真实客户端从没走过。
3. **启动桥断了**：`bsim start` 设 `BSIM_WORKSPACE`，但没有 `GET /bizsim/workspace`，浏览器读不到；直接 `dsh --profile bizsim` 也不读 setup record。README 的“so the page knows”是假话。
4. **证据门仍是旧模型**：`run-gates` 要求 `session.cwd == run`，`attachSession` 只读 header，`enterSession` 不写 `state.session_id`；新模型 run 永远 link 不上，trace/publish 永远不过。
5. **发现契约有三套**：新 requirement 没有 `BSIM_CASES`；旧 scenario 仍断言它；实际 `list/index` 是第三套（`./runs` + warning，无 `--workspace`、无 ancestor、无 fail-closed）。`pnpm verify` 的 profile-smoke 还用 `--data`/位置参数 init，等于门禁在强制旧模型。
6. **文档/契约半旧**：`docs/CONTEXT.md` 仍说 `runs/` 是 workspace；`10-architecture` 仍画 session cwd = run；`80-case-data` 仍拥有 case root、要求 cwd=case；`cockpit` spec 仍要求 session 开在 case workspace；lead preset/run 手册从没告诉模型它在用户项目里。上一轮的绿色是字符串/单元级绿色，不是组合级。
7. **安装面缺失**：README 第一条 `--from-default-profile` 会重置同名 profile；手册只写 CLI、没有 Plugins 页/Desktop/三个成功/重启/roster 校验；pack `private: true` 未发布，却按“产品 profile 包”讲；`export-dist` 硬编码 profile/port/preset 数/基线/迁移话术，gate 只校验三行。

## 当前情况

- 数据面已落地：`<workspace>/runs/case-<slug>/`、`setup.json` schema 2 可选 `workspace`、`bsim init --workspace`、`bsim setup --workspace/--create`、`bsim start`、`doctor --data`、`adopt`；这些保留。
- Host 绑定模块/路由已存在（`enterSession` 8/8、`/bizsim/session/enter`），但没有被真实客户端路径使用；trace/link 仍按 header cwd 判。
- `bsim list/index` 拒绝 `--workspace`（实跑 `unknown flag(s)`）；`bsim doctor` 没有 `--workspace`；`bsim start` 没有 `--home`，解析失败被 `catch` 吞掉。
- README/manual 写 `bsim list --workspace`，命令失败；`README` 声称页面知道 workspace，实际没有路由。
- `docs/CONTEXT.md`、`docs/design/10-architecture.md`、`docs/design/40-cockpit.md`、`docs/design/50-run-state.md`、`docs/design/70-feedback-and-traces.md`、`docs/design/80-case-data.md`、`docs/guides/61/62/65/66/67`、pack README、lead preset、run 手册均有旧模型残留；逐文件见 [gap-audit](../research/2026-11-01-plugin-as-product/gap-audit.md)。
- `openspec/specs` 有 4 个 header/正文不一致、重复的 list/index/`BSIM_CASES` requirement、`workspace` 双关（产品 workspace vs DSH `workspace-documents`）；`docs/decisions.md` D20/D32/D36/D61/D67/D71/D80 被 D89 改写但无 supersession；T-006 仍 active。
- 测试盲区：`cockpit-first-screen` 只断言 `workspaces.create` 存在，不查 path；`read-path` 只调位置参数 resolver，不调 CLI flag；`host-session-link` 用 `header.cwd = caseDir` 证旧模型；`spec-trace` 只查名称子串；`stale-phrases` 没有任何模型词。

## 已授权（2026-11-01）

human: bowhead 授权按 [review-plan](../research/2026-11-01-plugin-as-product/review-plan.md) 执行，并明确“做对最重要，不需要兼容考虑”。决定：

1. **DR-1** `header.cwd` = 用户 workspace；run = 有效工作目录；enter 绑定。
2. **DR-2** Cases 首页按项目 workspace 分组。
3. **DR-3** 首启：选/确认项目 → 建 run → 在项目上建 session → 绑定。
4. **DR-4 B**：当前只做 tarball/自托管，不声称 Plugins 页/Desktop 已可用。
5. **DR-7 C / DR-9 B**：0.3.0 直接移除 `BSIM_CASES`/`--data`/`casesRoot` 回退；`adopt` 只作一次性迁移。
6. 其余 DR-5/6/8/10/11/12/13 按 decision-register 的 approved 值。

## 未决问题

无阻塞项。P0 探针若因环境限制不能跑真实 session/页面，记 `[~]`/PARTIAL，不冒充通过；DR-11 的实现以 P0 证据为准，方向已定（读 `working-directory/change`）。

## 方案与取舍

### 三个 change（N=3，均 ≤2 capability / ≤4 requirement）

| # | change | capability | requirement（工作名） | 类型 |
|---|---|---|---|---|
| 1 | `workspace-session-identity` | cockpit + host-boundary | cases home 按项目 workspace；new entry 在项目上建 session 后绑 run；new case 空态按绑定解析；host 绑定 + `GET /bizsim/workspace` | 4M |
| 2 | `workspace-path-provenance` | deployment + run-gates | new-case 必须有 workspace；单一 resolver（`--workspace`/env/record/ancestor/fail-closed，不读 `BSIM_CASES`/`casesRoot`）；trace 证据按 workspace + bound run | 3M |
| 3 | `plugin-product-surface` | deployment + distribution | profile 是启动组合；doctor 四层读回 + 真启动诊断；`_dist` 手册/README/pack README/数据卡/术语/改名/gate | 1A+2M |

- **顺序**：1 → 2 → 3。先让页面/session 对，再让路径/证据门对，最后一次写准安装面和文档。
- **不拆**：文档/改名/数据卡作为 change 3 的任务组，不另开 contract change；若 review 认为过重，再拆 `skip_specs`（DR-8）。
- **否掉的**：
  - 只改文档不改会话（会“看起来一致”，但 trace/publish 仍旧模型）；
  - 只改会话不改 trace/resolver（新 run 永远 link 不上、命令仍失败）；
  - 把 run 留在 DSH workspace registry 里（产品能力仍只覆盖 run）；
  - 把 workspace 当产品数据根（插件状态/用户项目混在一起）；
  - 在 pack 未发布时声称 Plugins 页可用。

### 关键实现点

- 客户端：`createNewCase` 不 `workspaces.create({ path: casePath })`；用项目 workspace 的 id 建 session，`POST /bizsim/session/enter { run }`；Cases 首页按项目分组；`GET /bizsim/workspace` 决定 onboarding。
- Host：`enterSession` 保持；`resolveRunForSession` 保持 binding → legacy → single-run；`GET /bizsim/workspace` 解析 env → setup record → null；`session-link`/trace 改读绑定/`working-directory/change`，`state.session_id` 仍由 `bsim` 写。
- CLI：`list/index/doctor/start` 统一一个 resolver；`--workspace` 全接受；`start` 加 `--home`、不吞错；`setup` 输出 run set；`--create` 进 help。
- 安装：`bsim setup` 读回 roster；`bsim doctor` 四层 + 真启动诊断；README 用 `bsim setup` 主路径；`export-dist` 从事实生成；手册先写 Plugins 页，再写当前 tarball 例外。
- 文档：`docs/CONTEXT.md` 先改；`80-case-data` 整篇重写；`10-architecture` 画三层 + 绑定；`40-cockpit`/`50-run-state`/`70-feedback` 跟着行为改；lead preset/run 手册写清“项目根是 workspace，当前目录是 run，只写 run”；D89 supersession/T-006。

## 验收标准

按 DSH 生命周期四阶段 + 证据门：

1. **① 装**：干净临时 home `bsim setup --workspace W --from-tarball <tgz>` 创建/修复 profile；`dsh.profile.bundles` 含 pack；`--dump-config` 有 row；真启动 stderr 无 `did not activate`；故意移除 roster 中 pack → `bsim doctor` FAIL 并给修复命令。
2. **② 起**：CLI 装/升级后重启提示；`bsim start` 只 exec；真启动打印 token URL；失败分级（bundle skip / row pending / import warning / 整体失败）写进排障。
3. **③ 配**：bundle 默认值 → profile 覆盖；home 覆盖不供货；`--port` 不被字面值锁死；`--dump-config` 与真启动分开写。
4. **④ 首启**：token 门 → 产品首屏（D88 + 选/确认 workspace）；取消零写入；可推迟；Desktop 有替代路径（未实测标 U）。
5. **会话**：新 session `header.cwd` = 项目 workspace；`enter` 后有效目录 = run；`bsim check --gate trace` 通过；旧 cwd=run session 仍可读；错误绑定 4xx/FAIL。
6. **命令**：README/manual 的每条 `bsim ... --workspace` 都能跑；`list/index/doctor/start` 一致；无 workspace 的新建请求零写入；`BSIM_CASES`/`--data`/位置参数 init 报“已移除”，不进入正常路径。
7. **文档/契约**：`docs/CONTEXT.md`、`10-architecture`、`80-case-data`、`40-cockpit`、`50-run-state`、`70-feedback`、guides 61/62/65/66/67、pack README、lead preset、run 手册无旧模型；spec header/正文一致；`spec-trace` proof 带机制 token；terminology gate 绿。
8. **门禁**：`pnpm verify` + `pnpm test` + `pnpm openspec:check` 绿；profile-smoke 不再用旧模型；页面探针/真人 L4 未跑则显式列出，不写成 PASS。

## Change map

- change_count: 3
- changes: `workspace-session-identity`, `workspace-path-provenance`, `plugin-product-surface`
- why_this_many: 三个独立可验收的契约面：页面/session 身份（cockpit + host-boundary）；路径/证据门（deployment + run-gates）；产品安装面/文档（deployment + distribution）。每个都在 2 capability / 4 requirement 上限内，且可独立回退。
- not_split_because: 文档/改名/数据卡没有独立行为契约，作为 change 3 的任务组；拆成第 4 个 contract change 会变成 change factory（DR-8 只在 review 认为过重时才拆 `skip_specs`）。
- landing_order: `workspace-session-identity` → `workspace-path-provenance` → `plugin-product-surface`

## 下一步

0. **先回答最小拍板包**（DR-1/2/3/4/7）；其余按推荐值，DR-11 在 P0 后确认。
1. 跑 [landing-plan §2](../research/2026-11-01-plugin-as-product/landing-plan.md) 的 P0 七条探针；第 1/2/6 条不过就停，不写文档。
2. P0 通过后，按顺序开 change；第一个 `pnpm openspec:new workspace-session-identity --issue 2026-11-01-plugin-as-product --count 3 --this-change 1/3`。
3. 每个 change 归档时更新 `docs/decisions.md`/`docs/spec-trace.md`；最后一个用 `--close` 关闭本卡。
4. 最后跑真人 L4：选项目 → 建 run → H0/H1/H2 → FINAL/present/publish；operator 与 human 证据分开。

## 明确不做

- 不把 run bundle 搬出 `<workspace>/runs/`。
- 不把 workspace 当产品数据根；不把插件状态塞进用户项目（除声明过的 run set 簿记）。
- 不新造第二 runtime/launcher/桌面壳；`bsim start` 只 exec 原生 `dsh`。
- 不把 run 注册成新 DSH workspace；旧记录保留。
- 不为“让文档好看”改 run protocol/gate/PEV 语义。
- 不在 pack 未发布时声称 Plugins 页/Desktop 安装可用。
- 不把静态测试/operator 走查/历史截图说成页面或真人验收。

## 落地关联

- change: `workspace-session-identity` (archived 2026-11-01)
- change: `workspace-path-provenance` (archived 2026-11-01)
- change: `plugin-product-surface` (archived 2026-11-01)
