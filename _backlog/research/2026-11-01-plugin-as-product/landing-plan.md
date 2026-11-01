---
topic: Landing plan for the plugin-as-product correction
intent: Order the correction from a real seam probe to three OpenSpec changes, with explicit requirements, tests, docs, gates, release points, and stop rules, so the next round does not repeat a half-landed data migration.
---

# 落地计划

- date: 2026-11-01
- 输入：[plugin-product-model](plugin-product-model.md)（目标模型）、[gap-audit](gap-audit.md)（证据）、[decision-register](decision-register.md)（拍板项）
- 性质：**执行顺序**，不是新契约。契约由 `openspec/changes/*` 拥有；本页只回答“先做什么、怎么证明、失败退到哪”。

## 0. 一张图

```text
P0 探针（不改产品）
  证：session header.cwd = workspace；working dir = run；页面拿到 workspace；命令与手册一致
  失败 → 停：先修绑定时序/路由，不写文档
       ▼
P1 change 1  workspace-session-identity   cockpit + host-boundary
       ▼
P2 change 2  workspace-path-provenance    deployment + run-gates
       ▼
P3 change 3  plugin-product-surface        deployment + distribution
       含：profile 安装面、README、手册生成器、pack 改名、数据卡、全仓文档、门禁
       ▼
P4 发布 + 真人 L4
```

**顺序理由**：会话身份是产品行为的地基；路径契约是 CLI/路由的地基；文档/安装面必须在地基之后一次写准，否则又会生成一份说谎的手册。

## 1. 阶段表

| 阶段 | 入口条件 | 产出 | 验收（真跑） | 回退点 |
|---|---|---|---|---|
| **P0 探针** | 无 | `probes/e2e/workspace-session.mjs`（或复用/扩展已有探针）；命令/路由探针记录 | 见 §2 的五条断言 | 失败则停；不改产品、不写终稿 |
| **P1 会话身份** | P0 通过；DR-1/DR-2/DR-3 拍板 | change 1 归档；页面/客户端 contract 测试 | `pnpm verify` + `pnpm test` + 页面/路由探针 | 删除 enter 调用与 cases-home 改动，回落旧首页；**不回退 `<workspace>/runs/`** |
| **P2 路径与证据** | P1 归档；DR-1 已定 | change 2 归档；CLI/route/trace 测试 | 上 + `bsim list/index/doctor --workspace` 实跑 + `bsim check --gate trace` 新模型样本 | 移除 legacy 分支；旧 session 报迁移提示；`--workspace` 不回退位置参数 |
| **P3 产品面** | P2 归档；DR-4/DR-5/DR-6/DR-9/DR-10 拍板 | change 3 归档；README/手册/数据卡/包改名/门禁 | 上 + 干净临时 home 安装/启动 + `pnpm export-dist` + 手册逐字跑 | 手册是生成物，回滚模板并重生成；包改名可回退（digest 会变） |
| **P4 发布/L4** | P3 归档 | 版本 + tag；真人走查记录 | 干净 home 的 Quick start；选项目 → 建 run → H0/H1/H2 → FINAL/present/publish | 不 tag；保留 0.2.0 作为回退 |

## 1.5 DSH 约定与生命周期门（FAQ 37）

**四阶段各自要有观察，不能互相代替**：

| 阶段 | 本计划里的门 | 证据 |
|---|---|---|
| ① 装 | `bsim setup` / `dsh plugin` 后读回：package 版本、dependency、`dsh.profile.bundles`、row；CLI 后重启；应用内装若可用则看 `restart-required` | 干净 home 的 roster/dump + 真启动 |
| ② 起 | profile 四件套 + 补丁序；真启动 stderr 无 `did not activate` / `skipping profile bundle`；失败分级（bundle skip / row pending / import warning / 整体失败）写进排障 | `bsim doctor` + 启动日志 |
| ③ 配 | bundle 默认值 → profile 覆盖 → home 覆盖；后层整份替换；home 不供货；`--port` 等 app args 不被字面值锁死 | `--dump-config` + 真启动 |
| ④ 首启 | token URL → 303+cookie → SPA；产品 client 回答首屏；首启可推迟；Desktop 有替代路径 | 页面探针（built client） |

**红线**（与 FAQ 37 的八条判据对齐）：

1. 产品入口只能是 named profile；`bsim start` 只 `exec dsh --profile`，不新造 launcher/桌面壳。
2. 默认安装写应用内 Plugins 页；CLI 只作 web/headless/sdk 自动化；全文不出现 `--profile desktop`。
3. 新增 patch row 必须 `insert:`；裸 `- id` 是 override target，找不到只会 `entry not found`。
4. `--dump-config` 不等于真启动；验收必须加一次启动并读 stderr。
5. home 层能覆盖、不能供货；不要往 home 插未安装的包。
6. 默认值放 bundle patch；用户设置放 profile patch；不造第二设置真值。
7. 首启不依赖 `welcome-notice`（Desktop 不注册）；不阻塞 Host boot。
8. 机制齐不等于产品成立；每个阶段分别记证据，不用单测/字符串替代。

**本计划的三个 change 如何落四阶段**：

- change 1（会话身份）主要落在 ④ 首启 + ② 起的 session/页面；它不解决安装，不声称装成功。
- change 2（路径与证据）落在 ② 起的运行路径 + ③ 配的 resolver；它让 `trace`/`publish` 在新模型下能过。
- change 3（产品面）一次覆盖 ① 装、② 起、③ 配、④ 首启的文档/校验/手册；它是唯一允许改 README/`_dist` 的 change。

## 2. P0 探针：先证七条，再改一行产品代码

| # | 断言 | 判定 | 现状 |
|---|---|---|---|
| 1 | 新 session 的 `header.cwd` = 用户 workspace | 读 session log header / `bsim trace` | 当前客户端流程会得到 run（**预计 FAIL**，正是要修的） |
| 2 | `POST /bizsim/session/enter` 后有效工作目录 = `<workspace>/runs/case-x` | session log 出现 `working-directory/change`，cwd = run | host 单测通过；真实客户端未走 |
| 3 | 首个请求的指令链落在 run 上，且用户 `AGENTS.md` 不被吞 | baseline 含 run `AGENTS.md` / `CURRENT.md`；两份都在 | P0 上一轮 PARTIAL；需复跑 |
| 4 | 写 `<workspace>/runs/**` 与 `<workspace>/note.md` 成功，写 workspace 外被拒 | 三次写 + 拒绝 | 上一轮因本机沙箱后端缺失 PARTIAL；有后端才可声称 |
| 5 | `GET /bizsim/workspace` 在 `bsim start --workspace W` 后返回 W；直接 profile 启动时返回 setup 记录或 null | HTTP 200 JSON；无记录时为 null | **路由不存在（P0-4）** |
| 6 | `bsim session` + `bsim check --gate trace` 接受“header.cwd = workspace + 有效目录 = run”的 session；拒绝绑定到另一个 run 的 session | `state.session_id` 写入；trace PASS；错绑 FAIL | **当前 trace 只认 header.cwd == run（P0-11）** |
| 7 | `pnpm verify` 的 pack-install smoke 不再用 `--data`/位置参数 init；旧旗标被拒绝的测试 | `pnpm verify` 绿；旧旗标报“已移除” | **当前 smoke 强制旧模型（P0-12）** |

**做法**：临时 `DSH_HOME` + 临时 workspace；用今天的 `bsim setup`/`init` 造 run；先手工调 `sessions.create({ workspaceId: W })` + `enter`，证明机制；再修客户端，复跑真实页面路径。**探针不进 pack、不进 git**（`runtime/` 或 `_backlog/research/...` 的证据文件）。

**止损**：若第 1/2/6 条在真实组合里不成立，先停在 P0，回到 host 绑定/trace 解析；不许先写 README/手册。若第 4 条因宿主无后端仍无法证，记录 PARTIAL，文档不得声称写围栏成立。

## 3. Change 1 — `workspace-session-identity`（cockpit + host-boundary）

### 3.1 契约（4 条 requirement）

| Capability | Requirement | 类型 | 要点 |
|---|---|---|---|
| cockpit | `The cockpit has a cases home` | M | 列**项目 workspace**（含 `runs/` 的目录）与其 runs；不再把 registry 里的 run 行当 workspace；旧 run 记录标 legacy/忽略，不删 |
| cockpit | `The client offers one new-simulation entry` | M | 新建：确认项目 workspace → POST create → 在**项目**上建 session → enter 绑 run → openSession；禁止 `workspaces.create({ path: casePath })` |
| cockpit | `A newly created case opens its own empty state` | M | “create/open Lead session on the new case workspace”改成“在项目 workspace 上开 session，绑定到 run”；link 校验 workspace 包含 run，不拿 header cwd 直接比 case |
| host-boundary | `The host half binds a session to its run bundle` | M | enter 是唯一新绑定路径；`resolveRunForSession`：binding → workspace 内单 run → error（**不认旧 cwd=run**）；`GET /bizsim/workspace` 作为首启读回（env → setup record → null） |

计数：2 个 capability / 4 条 M，符合上限。**不改** `run-protocol` 状态机、gate、PEV；只改“session 目录怎么解析”和“页面怎么开 session”。**change 1 不写 `state.session_id`**：链接/证据门的写入属于 change 2，避免 host 绕过 `bsim` 单写者。

### 3.2 代码面

- `packages/bizsim-pack/src/client/client.js`：`createNewCase`、`openCase`、`chooseProject`、Cases 首页 join；`currentCwd` 必须是项目 workspace，不是 run；删除 `workspaces.create({ path: created.casePath })`；`openCase` 需要拿到 run 的**项目** workspace id（Cases 行要携带它）。
- `packages/bizsim-pack/src/cockpit/cases.mjs` / `routes.mjs`：Cases 读项目路径 + 其 `runs/`，返回 `{ workspace, runs }`；或客户端按项目路径 POST，Host 读 `<path>/runs`。保持只读、≤50 路径、无 root scan。
- `packages/bizsim-pack/src/host/workspace.mjs`：`resolveRunForSession` 保持 precedence；`enterSession` 不变；新增 `resolveStartupWorkspace`（env → setup record → null）。
- `packages/bizsim-pack/src/cockpit/routes.mjs`：新增 `GET /bizsim/workspace`；`/bizsim/cases` 的 payload 支持项目路径。
- `packages/bizsim-pack/src/host/session-link.mjs`：link 判据改为“workspace 包含 run + 绑定/有效目录指向 run”；旧 cwd=run 报迁移提示，不当作新模型证据。
- `packages/bizsim-pack/src/index.js`：host 半解析 run 的入口统一走 `resolveRunForSession`。

### 3.3 测试

- `tests/contracts/cockpit-first-screen.test.mjs`：新增“no `workspaces.create({ path: <casePath> })`”；“`sessions.create` 的 workspace 是项目”；“enter 后 openSession”。
- `tests/lib/cockpit/cases-home.test.mjs`：项目 workspace + 两个 runs；run 不是 workspace；legacy run-as-workspace 行被标 legacy。
- `tests/lib/cockpit/cockpit-route.test.mjs`：`GET /bizsim/workspace` 三分支；`POST /bizsim/cases` 项目路径返回 runs；无 root scan。
- `tests/lib/host/host-workspace.test.mjs`：补“session cwd=workspace + bind → run”；“session cwd=run → 报迁移提示”；“multi-run without binding → error”。
- `tests/contracts/spec-trace.test.mjs`：新/改 requirement 各一行 proof。

### 3.4 验收

1. 客户端 `createNewCase` 不再注册 run；`sessions.create` 收到项目 workspace；`enter` 带 run。
2. 打开已有 run 同样先在项目上建 session；Cases 首页按项目分组。
3. `/bizsim/workspace` 返回 env/record/null；首启据此决定是否 picker。
4. 旧 cwd=run session 仍可读；旧 registry run 记录不删。
5. 首启：token 门后产品首屏出现（D88 + workspace chip）；取消零写入；可推迟，不阻塞 Host boot；Desktop 有替代路径（未实测则标 U）。
6. 页面/路由探针（P0 复跑）通过；未跑则不得声称页面验收。

## 4. Change 2 — `workspace-path-provenance`（deployment + run-gates）

### 4.1 契约（3 条 requirement）

| Capability | Requirement | 类型 | 要点 |
|---|---|---|---|
| deployment | `The new-case route writes only under the configured case root` → RENAMED “under the workspace's run set” | M | 路由**必须**有 workspace；缺失/无效/受保护根 → 4xx；**没有旧根回退**；只写 `<workspace>/runs/`；`BSIM_CASES`/`--data` 出现即报错 |
| deployment | `Run-set discovery resolves a workspace` | M | **一个 resolver**：`--workspace` → `BSIM_WORKSPACE` → record.workspace → 最近 ancestor → fail-closed；`list/index/doctor/start` 全走；**不读 `BSIM_CASES`/`casesRoot`**；`start` 不吞错、补 `--home` |
| run-gates | `The trace gate identifies a Lead run without prompt prose` | M | provenance = `header.cwd` = workspace **且** 有效工作目录/绑定 = run；**不再接受旧 cwd=run**（旧 run 报迁移提示）；`bsim session` 写 `state.session_id`；不读 prompt |

计数：2 capability / 3 条 M，符合上限。**不**在本 change 改 profile 安装面（change 3）；`GET /bizsim/workspace` 在 change 1 的 host-boundary 里。

### 4.2 代码面

- `scripts/bsim/commands/runs.mjs`：`list`/`index` 加 `workspace` flag；`resolveCasesRoot` 删除，统一委托 `src/.../workspace.mjs#resolveTarget`；分类器区分 project/run set/run。
- `scripts/bsim/commands/doctor.mjs`：加 `workspace` flag；解析并报告 workspace/run set；`--data` 行改为项目/runs。
- `scripts/bsim/commands/start.mjs`：复用同一解析；加 `--home`（或明确 `DSH_HOME` 前置）；解析失败要打印，不再 `catch { workspace=null }` 静默；无 workspace 仍启动。
- `src/cockpit/new-case.mjs`：删 `resolveCaseRoot` 旧回退；`createCase` 要求 workspace；`assertWorkspace` 保护根。
- `src/cockpit/routes.mjs`：`/bizsim/cases/new` 缺 workspace → 400。
- `src/lib/trace.mjs`：`attachSession` 接受“header.cwd = workspace + 绑定/有效目录 = run”；`state.session_id` 由 `bsim` 写，host 不直写。
- `src/lib/session-log.mjs`：读 `working-directory/change`（或等价的绑定证据），不只读 `session` header。
- `src/lib/gates/trace.mjs`：按“workspace + run”判 provenance；旧 cwd=run 不再通过，报迁移提示。
- `src/host/session-link.mjs`：链接失败要可见；成功时通过 `bsim session` 写 `state.session_id`。
- `checks/release/profile-smoke.mjs`、`home-canary-smoke.mjs`：改用 `bsim setup --workspace` + `bsim init --workspace`；旧 `--data`/位置参数路径移除，`tests/cli/removed-flags.test.mjs` 断言报错。

### 4.3 测试

- `tests/cli/workspace-resolve.test.mjs`：`--workspace` 表驱动；`list/index/doctor/start` 各自；无匹配/多 profile/受保护根；`resolveCasesRoot` 不再存在（或委托）。
- `tests/cli/read-path.test.mjs`：调用真实 CLI，不只 `resolveCasesRoot`；空目录/从 run 里跑按新规则 fail-closed，不静默 `(no cases)`。
- `tests/lib/cockpit/new-case.test.mjs`：缺 workspace 4xx；`BSIM_CASES`/旧 `casesRoot` 出现即报错；有效 workspace 正常。
- `tests/lib/cockpit/cockpit-route.test.mjs`：`/bizsim/cases/new` 缺 workspace 400。
- `tests/cli/start.test.mjs`：无 workspace 仍启动；`--dry-run` argv/env；`--home`；解析失败有输出。
- `tests/lib/host/trace-provenance.test.mjs`：header.cwd=workspace + 有效目录=run → PASS；header.cwd=run（旧）→ 报迁移提示；绑定到另一个 run → FAIL；无 working-dir 事件 → 诊断。
- `tests/cli/removed-flags.test.mjs`：`--data`/`BSIM_CASES`/位置参数 init 报“已移除/使用 --workspace”；`pnpm verify` 的 smoke 不再走它们。

### 4.4 验收

1. README/手册里的每条 `bsim ... --workspace` 都能跑；`list/index/doctor/start` 都接受。
2. 没有 workspace 的新建请求不能写任何目录。
3. `bsim start --workspace W --dry-run` 打印 W；真实启动后 `/bizsim/workspace` 返回 W；解析失败有可读输出。
4. 新模型 session 能 `bsim session` 链接并通过 `bsim check --gate trace`；旧 cwd=run session 仍可读。
5. `pnpm verify` 绿，且 pack-install smoke 不再使用旧模型；旧旗标有明确的“已移除”测试。

## 5. Change 3 — `plugin-product-surface`（deployment + distribution）

### 5.1 契约（3 条 requirement）

| Requirement | 类型 | 要点 |
|---|---|---|
| `The product profile is the launch composition`（新） | A | `bsim setup` 创建/修复 base + web-app + pack 的有序 profile；记录 roster；**不重置**已有 profile/patch；`bsim start` 是薄 bootstrap；不写 `--profile desktop` |
| `Doctor reports environment readiness` | M | 读回四层：package 版本/dependency、`dsh.profile.bundles`、row 存在/enabled、effective config；加真启动诊断（stderr `did not activate` / `skipping profile bundle`）；不 false green |
| `The repository exposes one generated handoff directory` | M | `_dist/安装手册.md` 由生成器产出；章节覆盖产品形态、安装（Plugins 页优先；tarball 例外；CLI 仅 web；自托管 `bsim setup`）、profile 校验、workspace、首启、数据、升级、排障；`README`/pack README 同口径 |

计数：2 capability / 3 条（1A+2M），符合上限。**文档/改名/数据卡**作为本 change 的任务组，不另开 contract change；若 review 认为任务过重，再把“纯文档/改名”拆成 `skip_specs` change（DR-8）。

### 5.2 任务组

**T3.1 Profile 安装面**
- `bsim setup`：读回 `dsh.profile.bundles` 含 pack；缺则报错；`--from-tarball`/`--link` 一致；已有 profile 不重置；`--profile desktop` 拒绝；`--create` 进 help；输出 `run set` 而非 `cases`；**无 workspace 时不再记 `casesRoot`**，提示 `--workspace`。
- `bsim doctor`：四层读回 + 真启动诊断；`--json` 结构化；失败给可执行修复；`--data` 行覆盖 workspace/run set/setup/session/registration。
- `bsim start`：只 exec；打印真实 argv；不探端口/不建 profile；加 `--home` 或明确 `DSH_HOME` 前置；解析失败不再静默。
- `bsim setup` 默认 spec `file:<pack.root>` 会覆盖 tarball 安装：决定“一个安装器”还是“显式 `--from-tarball`/`--link`”，并写进手册（DR-4/DR-7）。
- 测试：`tests/installation/profile-conformance.test.mjs`、`setup.test.mjs`、`doctor.test.mjs`、`start.test.mjs`。

**T3.2 `_dist` 手册生成器**
- 重写 `checks/release/export-dist.mjs` 模板：产品形态 / 前置与版本 / 安装三通道 / profile 校验 / 首次启动 / 工作区 / 数据与保留 / 升级卸载 / 安全 / 排障 / 已知限制。
- 安装段先写 Plugins 页（web/Desktop 同一句）；若 pack 当前不在 registry，明确写“当前发布形态是 tarball/自托管，Plugins 页路径待发布”（DR-4）；Desktop 明确不支持（`dsh.client.platform=web`）。
- 从事实生成：profile 名/端口/preset 数/`engines` 范围/测试基线/迁移版本，不要在模板里硬编码；加 tarball sha256 与“generated from commit”。
- 版本/包名/基线仍由 `pnpm verify` 校验；新增“必填章节缺失 → 红”的 gate（现在只校验三行）；不得手改 `_dist/安装手册.md`。
- 生成后逐字跑命令；把实际输出记入 change 的 Delivery Record。

**T3.3 README 与 pack README**
- 根 README：产品 = 插件 + 专用 profile；workspace = 用户项目；`<workspace>/runs/`；Quick start 只留一条 canonical path（自托管 `bsim setup` → `bsim start`），另给 GUI 安装一句话；不把 CLI 与 `bsim setup` 写成两步重复安装。
- **删除/降级 `--from-default-profile` 第一步**：它会重置同名 profile 的依赖与用户 patch；只在“全新 profile 或救援”里出现，并加警告。
- 补前置：`DSH_HOME` 是什么、`~/.dsh` 被拒、Node/pnpm/网络/端口/DSH 范围；补验证：`dsh --version` → roster → `--dump-config` → 真启动 → token URL。
- 删“`BSIM_WORKSPACE ... so the page knows`”假话，改成“scopes bsim CLI；页面用 `/bizsim/workspace` 或 picker”（change 1 的行为）。
- Pack README：Data/Install/Compatibility/Upgrade 全改；删 `BizSim/cases` 默认、`--data` 主路径、`workspace/` 旧名；命令表补 `start/adopt/rerun/accept-pack/block/migrate-case`。
- 测试：`doc-contract` 断言命令可解析、章节存在、无 `--profile desktop`、无旧默认根、README 不把 `--from-default-profile` 当第一步。

**T3.4 数据卡与术语**
- `docs/design/80-case-data.md` 整篇重写：三面/四空间表；run set 簿记 vs run 状态 vs 交付件 vs session log vs Workspace registration；**旧根移除说明**；删“case root / configured path / `<root>/.archive` / case 是 session cwd”。
- `docs/CONTEXT.md` 先改（术语 owner）：workspace = 用户项目；run set = `<workspace>/runs/`；run bundle = `runs/case-<slug>/`；case = 业务词；`_*` = run-set meta。
- `CONTEXT-MAP.md`、`docs/design/10-architecture.md`（三层拓扑 + header.cwd → working dir）、`docs/design/40-cockpit.md`、`docs/design/50-run-state.md`（命令面）、`docs/design/70-feedback-and-traces.md`（trace 判据）、`docs/00-index.md`、`AGENTS.md`、`CHARTER.md` 统一术语/路径。
- `docs/guides/60-67` 逐篇改受影响段；新增 `docs/guides/68-plugin-product.md` 作为“启动—profile—workspace—run”唯一说明页（可选但推荐，避免规则散落）。
- `packages/bizsim-pack/workspace/` → `scaffold/`；更新 `package.json files`、`ASSETS_SURFACE`、`checks/gates/workspace.mjs`、`initRun` 复制路径、测试、文档。
- `packages/bizsim-pack/scaffold/AGENTS.md`、`presets/*/preset.patch.yml`、`templates/run/reference/OPERATIONS.md`：项目根是 workspace，当前工作目录是 run；只写 run，不改项目其它；用户 `AGENTS.md` 优先；run 手册是流程权威；删 “or a user-provided directory”/“there is no project tree” 的旧口径。
- `docs/decisions.md`：D20/D32/D36/D61/D67/D71/D80 加 “Superseded/Amended by D89”；D89 加一句“数据面保留，框架修正为 plugin-as-product”；新增 D 行（session 身份、安装面、pack 改名）。
- `_backlog/triggers.md` T-006：resolve/re-scope，不能继续 active 地禁止 project tree。
- `docs/guides/65-release.md`：0.1.6 → 0.2.0/当前版本；删“case root sibling”作为当前状态。

**T3.5 契约清理**
- `deployment`：RENAMED 旧 header（configured case root → workspace's run set；case archive → workspace's run set；data roots → workspace；first-use workspace → first-use documents directory）；Purpose 改 workspace/run set；合并重复的 list/index requirement；**移除 `BSIM_CASES`/`casesRoot` 场景**，只留“旧旗标报错”一条。
- `cockpit`：change 1 已改；本 change 只校对所有场景/术语（“new case workspace” → “new run bundle”）。
- `run-protocol`：workspace view/index 改 run-set；合并 “run index is derived data” 与 “workspace index is manual and derived”；路径/术语；**位置参数 init 移除**。
- `run-gates`：change 2 已改 trace；本 change 校对 scenario/术语。
- `distribution`：手册 requirement；README/手册同口径。
- `docs/spec-trace.md`：每条改动的 requirement 恰好一行；proof 要带机制 token（不是名称子串）；按 spec 顺序。
- `openspec/changes/archive/STATUS.md`：如新 change 取代旧验收，按 gate 规则补 banner/successor（不重写历史）。

**T3.6 门禁**
- 新增 `checks/gates/terminology.mjs`（`pnpm verify` 跑）：
  - `openspec/specs/**` 的 `### Requirement:` header 不得含 `case root` / 裸 `workspace`（allowlist 例外）；
  - `~/BizSim/cases` 只允许出现在“removed in 0.3.0”迁移说明/决策历史；
  - `--data`/`BSIM_CASES` 只允许出现在“已移除”错误与迁移说明；
  - 禁止 prose 里的 `runs/<slug>`；失败给 file:line。
- 新增 resolver conformance 测试：`list/index/doctor/start` × {`--workspace`, `BSIM_WORKSPACE`, record.workspace, ancestor, nothing}，断言同一顺序与 fail-closed；`BSIM_CASES`/`casesRoot` 必须报“已移除”；断言 `resolveCasesRoot` 已删除。
- 扩展 `spec-trace`：proof 名称 + 机制 token + 顺序；扩展 `doc-contract`：数据卡四空间 token、手册必填章节、README Quick start 命令可解析、无 `--profile desktop`。
- 扩展 `stale-phrases` BANNED：`runs/ is the workspace`、`case root`、`workspaces.create({ path: created.casePath })`、`BSIM_CASES` 作为正常路径。
- 修 `checks/release/profile-smoke.mjs` / `home-canary-smoke.mjs`：新模型路径；旧旗标进 `tests/cli/removed-flags.test.mjs`（报“已移除”）。
- 保留 `pnpm verify` 13 gates；新增 gate 不替代行为测试。

### 5.3 验收

1. **① 装**：干净临时 home：`bsim setup --workspace W --from-tarball <tgz>` 创建/修复 profile；`dsh.profile.bundles` 含 pack；`--dump-config` 有 row；真启动 stderr 无 `did not activate`；故意移除 roster 中 pack → `bsim doctor` FAIL 并给修复命令。
2. **② 起**：CLI 装/升级后重启提示；`bsim start` 只 exec；真启动打印 token URL；失败分级（bundle skip / row pending / import warning / 整体失败）写进排障。
3. **③ 配**：默认值在 bundle patch；profile 覆盖生效；home 覆盖不供货；`--port` 不被字面值锁死；`--dump-config` 与真启动分开写。
4. **④ 首启**：页面 token 门 → 产品首屏（D88 + 选/确认 workspace）；取消零写入；Desktop 有替代路径（未实测则显式写 U）。
5. `pnpm export-dist` 后手册含必填章节；逐字跑安装/启动/workspace/新建命令；README Quick start 在干净 home 上逐字可跑；GUI 安装段不声称未提供的 Plugins 页路径。
6. 数据卡/术语/指南无旧模型残留（terminology + doc-contract 绿）；`docs/spec-trace.md` proof 带机制 token。
7. `pnpm verify` + `pnpm test` + `pnpm openspec:check` 绿；未跑的页面/真人项显式列出。

## 6. 文档改动归属（一页看清）

| 载体 | 归属 | 何时写 |
|---|---|---|
| `openspec/specs/*` delta | change 1/2/3 | 每个 change 开时写，归档时合并 |
| `docs/design/80-case-data.md` | change 3 T3.4 | 最后写一次，避免中间态说谎 |
| `README.md` / `packages/bizsim-pack/README.md` | change 3 T3.3 | P3 一次写准 |
| `_dist/安装手册.md`（生成物） | change 3 T3.2 | P3 由 `pnpm export-dist` 生成 |
| `docs/CONTEXT.md` / `CONTEXT-MAP.md` / `10-architecture` / `50-run-state` | change 3 T3.4 | P3 |
| `docs/guides/60-67` / 新增 68 | change 3 T3.4 | P3 |
| `CHARTER.md` / `AGENTS.md` | change 3 T3.4 | P3，只改布局/不变量路径 |
| `docs/decisions.md` | change 1/2/3 各一条 | 每个 change 落地时 |
| `docs/spec-trace.md` | 每个 change | 与 requirement 同 commit |
| `_backlog` research/card | 本轮 | 现在 |

## 7. 发布与版本

- **0.3.0**：本轮行为变化（session 身份、缺 workspace 拒绝、CLI flag、trace 判据）+ **移除旧根/旧旗标**；按 DR-9 B 执行。不要为了“看起来大”直接 1.0。
- `packages/bizsim-pack/package.json` 仍是 canonical version；root 镜像；tag 同字符串。
- `engines.dsh` 与 `vendor/MANIFEST.json`：FAQ 基线 rc.3，本仓 rc.2；决定 re-pin 或写明差异（DR-10）。不要只改手册基线。
- `packages/bizsim-pack` 当前 `private: true`，未发布 registry：Plugins 页路径不能声称可用；手册写 tarball/自托管例外（DR-4）。若决定发布，先补 registry 元数据/发布流程，再改文案。
- 发布点按生命周期：**装**（roster/dump/真启动）、**起**（重启/失败分级）、**配**（四层/不供货）、**首启**（token/首屏/picker）各有证据后才 tag。
- `_dist` 手册由 `pnpm export-dist` 生成；版本/包名/基线由 `pnpm verify` 校验；发布前 `pnpm release:preflight`、干净 home 安装、真启动、手册逐字跑。

## 8. 证据与“绿”的定义

| 层 | 命令 | 证明 | 不能证明 |
|---|---|---|---|
| L0 | `pnpm verify` | 结构/契约/链接/发布面 | 行为 |
| L1 | `pnpm test` | CLI/lib/host/client 的 keyless 契约 | 真实组合/页面 |
| L2 | 本计划新增 contract/route/CLI/trace 测试 | session 身份、路径、证据门、安装读回 | 真实模型 |
| L3 | `probes/e2e/workspace-session.mjs` | header/working dir/注入/写边界/链接 | 人类体验 |
| L4 | `pnpm test:page:dsh` + 真 Chrome | onboarding、取消、Cases 首页、新建/打开 | 模型判断 |
| L5 | 干净 home + 手册 | 装/起/配/首启与命令一致 | 用户体验 |
| L6 | 真人走查 | 整件事 | 自动化替代 |

**纪律**：每个 change 的 Delivery Record 只写实际跑过的；`[~]` 不跑就留着，不写成 PASS。页面探针需要 built client；本环境若仍 blocked，明确写“未跑”，不拿静态字符串测试替代。

## 9. 止损

| 失败 | 退到哪 |
|---|---|
| P0 第 1/2/6 条不成立（真实组合里 header/working dir/trace 不如预期） | 停；先修 host 绑定/route/trace 解析；不改产品文档。若 `workingDirectory` 服务不可用，退到“session cwd=workspace + 首步 sourced 指针”，并在数据卡写明降级 |
| trace/link 在新模型下仍不通 | 停；这是发布阻断。先让 `bsim session`/trace 接受“workspace + bound run”；旧 cwd=run 不通过，给迁移提示；不许靠 warning 降级 |
| `pnpm verify` 的 profile-smoke 仍用 `--data`/位置参数 | 先改 smoke；否则新模型无法全绿，旧模型仍被门禁授权 |
| 页面无法建 session 到项目（DSH client 限制） | 退到：`sessions.create({ cwd: workspace })`（不登记 workspace）+ enter 绑定；Cases 首页用产品自有记录；不伪造 registry |
| 沙箱写围栏无后端 | 记 PARTIAL；文档只说“设计目标”，不说“已验证” |
| pack 无法发布到 registry | 手册明确“当前 tarball/自托管”；Plugins 页路径标“待发布”，不假装可用 |
| 改名 `workspace/`→`scaffold/` 打翻在途 run | 保留旧目录兼容一个版本，或先不改名；`assetsDigest` 变化用 `accept-pack` 说明 |
| 文档 sweep 拖长 | 先落 change 1/2 + 数据卡/README/手册；guides 可 follow-up，但 terminology gate 要先挡住旧词 |

## 10. 明确不做

- 不把 run bundle 搬出 `<workspace>/runs/`。
- 不把 workspace 当产品数据根；不把插件状态塞进用户项目（除声明过的 run set 簿记）。
- 不新造第二 runtime/launcher/桌面壳；`bsim start` 只 exec 原生 `dsh`。
- 不把 run 注册成新 DSH workspace；旧记录保留。
- 不为了“让文档好看”而改 run protocol/gate/PEV 语义。
- 不在 pack 未发布时声称 Plugins 页安装可用。
- 不把静态测试/operator 走查/历史截图说成页面或真人验收。

## See also

- 反省：[retrospective](retrospective.md)
- 模型：[plugin-product-model](plugin-product-model.md)
- 证据：[gap-audit](gap-audit.md)
- 详细 review：[review-plan](review-plan.md)
- 拍板：[decision-register](decision-register.md)
- 程序卡：[2026-11-01-plugin-as-product](../../_archive/issues/2026-11-01-plugin-as-product.md)
