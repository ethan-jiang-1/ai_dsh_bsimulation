---
topic: Review plan for the plugin-as-product correction
intent: Give the reviewer a concrete, file-level, evidence-backed plan to approve or reject before any product code changes, with explicit change boundaries, task order, tests, demos, and stop rules.
---

# Review Plan：如何把这次做对

- date: 2026-11-01
- 状态：**待 review**；未开 change、未改产品代码
- 关联：[反省](retrospective.md) · [模型](plugin-product-model.md) · [证据](gap-audit.md) · [执行顺序](landing-plan.md) · [拍板](decision-register.md) · [程序卡](../../_archive/issues/2026-11-01-plugin-as-product.md)
- 读法：先看 §0–§2（要批什么、目标态、边界），再看 §3–§5（三个 change 的细节），最后看 §6–§10（证据、review 门、风险、48 小时）。

## 0. 你这次要批的是什么

不是“再改一轮文档”，而是三件事：

1. **产品身份**：产品 = pack + 专用 named profile；workspace = 用户项目；run bundle = `<workspace>/runs/case-<slug>/`。
2. **端到端行为**：页面选项目 → 建 run → **session 的 `header.cwd` 是项目**、有效工作目录是 run → trace/publish 能过。
3. **安装/生命周期**：按 DSH 37 的装/起/配/首启验收；Plugins 页优先（若 registry 可用），CLI 仅 web 自动化，自托管 `bsim setup`；不 `--profile desktop`。

**不在本次 review 范围**：run protocol 状态机、gate 语义、PEV、brief 内容、panel 方法、模型能力。除非它们挡住 session/证据链。

**Review 的产出**：批准/修改 DR-1/2/3/4/7；确认 3 个 change 的切法；确认“先 P0 证据、后产品代码、最后文档”的顺序。

## 1. 目标态（一张图）

```text
① 产品面（只读 + 启动组合）
   pack: packages/bizsim-pack/**                     presets / skills / scaffold / CLI / host / client
   profile: $DSH_HOME/profiles/bizsim/               base → web-app → pack；默认 preset/locale；workspace-controller
   setup record: $DSH_HOME/bizsim/setup.json         workspace / pack identity / port

② 用户面（用户项目）
   <workspace>/**                                    用户文件；产品不改
   <workspace>/runs/                                 推演集：产品唯一创建的目录
     .bizsim.json / INDEX.md / .archive/ / .gitignore  run-set 簿记（derived/admin）
     case-<slug>/                                    run bundle：state + 产物 + FINAL

③ 宿主面（DSH）
   $DSH_HOME/sessions/**                             session log（执行证据）
   $DSH_HOME/storages/workspace.json                 Workspace registration
   browser localStorage                              UI 选择
```

会话：

```text
sessions.create({ workspaceId: <项目> })   → header.cwd = <workspace>（sandbox 写根）
POST /bizsim/session/enter { run }         → 有效工作目录 = <workspace>/runs/case-<slug>
bsim session <run> --id <session>          → state.session_id（只有 bsim 写）
```

启动：

```text
--workspace → BSIM_WORKSPACE → setup record → nearest <cwd>/runs/ → fail with three commands
页面：GET /bizsim/workspace（env → record → null）→ 有则显示，无则 picker
```

## 2. 硬边界（review 时请先确认）

| 边界 | 本计划的选择 |
|---|---|
| 产品入口 | `dsh --profile bizsim`；`bsim start` 只 exec 原生 dsh；不新造 launcher/桌面壳 |
| 安装 | 默认 Plugins 页（web/Desktop 同一句）；CLI 仅 web/headless/sdk 自动化；`bsim setup` 只做自托管；不 `--profile desktop` |
| profile | 用户拥有、可修复、**不是 disposable**；`bsim setup` 不重置已有 profile；不发布 profile 目录；不手写 roster |
| workspace | 用户项目；产品只创建 `runs/`；不把 workspace 当插件数据根 |
| run bundle | `<workspace>/runs/case-<slug>/`；不搬出；旧根不读取，`adopt` 只作一次性迁移 |
| 插件内容 | pack 只读；`workspace/` 改 `scaffold/`；run 里的模板是快照，不是 pack 第二副本 |
| run-set 簿记 | `.bizsim.json`/`INDEX.md`/`.archive/`/`.gitignore` 留在 `runs/`，数据卡声明 derived/admin（DR-6） |
| 证据 | trace/publish 只认 workspace + bound run；旧 cwd=run 报迁移提示；`state.session_id` 只由 `bsim` 写 |
| 旧模型 | `BSIM_CASES`/`--data`/`casesRoot` 在 0.3.0 移除；出现即报错；新写入只走 workspace |

## 3. P0：先证七条（预计 1–2 天，不改产品）

### 3.1 探针清单

| # | 断言 | 命令/证据 | 通过标准 | 失败就停 |
|---|---|---|---|---|
| P0-1 | 新 session `header.cwd` = workspace | 临时 home/workspace；创建 session + enter；读 session log header | header.cwd = `<ws>` | 是 |
| P0-2 | enter 后有效目录 = run | 读 `working-directory/change` / `workingDirectory.get` | 事件 cwd = `<ws>/runs/case-x` | 是 |
| P0-3 | 指令链落在 run，用户 AGENTS 不被吞 | 首个请求 baseline 文件清单 | 两份都在，run 手册最具体 | 是（若失败先修注入） |
| P0-4 | 写围栏 | 写 `<ws>/runs/x`、`<ws>/note.md`、`<ws>/../outside` | 前两者成功，第三者拒绝 | 否，记 PARTIAL |
| P0-5 | `GET /bizsim/workspace` | `bsim start --workspace W`；直接 profile 启动 | 200 W / record / null | 是 |
| P0-6 | trace/link 新模型 | `bsim session` + `bsim check --gate trace`；错绑反例 | 新模型 PASS；错绑 FAIL | 是 |
| P0-7 | verify smoke 新模型 | `pnpm verify`；legacy 测试 | 新路径绿；旧路径有弃用警告 | 是 |

### 3.2 探针产物

- 证据文件：`_backlog/research/2026-11-01-plugin-as-product/2026-11-01-p0-probe.md`（本轮不预写结果）。
- 命令日志/截图：`runtime/p0/`（gitignored）。
- 不把 session log 复制入库；只记 session id 占位与关键事件。
- 不在 P0 改产品代码；若需要临时 overlay，放 `runtime/p0/`，不进 pack。

### 3.3 P0 的 go/no-go

- P0-1/2/5/6/7 全过 → 进入 change 1。
- P0-1/2/6 任一不过 → 停；先修 host 绑定/trace，不写文档。
- P0-4 不过 → 记 PARTIAL；文档只说“设计目标”，不说“已验证”。

## 4. Change 1：`workspace-session-identity`（cockpit + host-boundary）

### 4.1 契约（4 条 MODIFIED）

| # | Requirement | 要点 | 关键场景 |
|---|---|---|---|
| 1.1 | `The cockpit has a cases home` | 列**项目 workspace** 与其 runs；不把 run 当 workspace；旧 run-as-workspace 行标 legacy | 一个项目两个 run；legacy 行；无 workspace → picker |
| 1.2 | `The client offers one new-simulation entry` | 确认项目 → POST create → 在**项目**上建 session → enter 绑 run → openSession；保留 D88/preflight | 新建成功；host 拒绝；取消零写入；**源码不得出现 `workspaces.create({ path: casePath })`** |
| 1.3 | `A newly created case opens its own empty state` | session 开在项目；link 证据用 workspace 包含 run + 绑定/有效目录；旧 cwd=run 可读 | 新 run not_ready；旧 run 可读；错绑失败 |
| 1.4 | `The host half binds a session to its run bundle` | `GET /bizsim/workspace`（env → record → null）；enter 绑定；失败留在 workspace | env/record/null 三分支；enter 成功/失败；多 run 不猜 |

计数：2 capability / 4 M。

### 4.2 文件级任务

| 任务 | 文件 | 完成检查 |
|---|---|---|
| C1.1 startup route | `src/cockpit/routes.mjs`、`src/host/workspace.mjs` | `GET /bizsim/workspace` 三分支测试；只读、不建目录 |
| C1.2 client startup | `src/client/client.js` | 首启先 fetch；有则 chip；无则 picker；取消零写入 |
| C1.3 new case flow | `src/client/client.js` | 在项目上 `sessions.create`；enter；openSession；删除 `workspaces.create({path: casePath})` |
| C1.4 open case flow | `src/client/client.js` | Cases 行携带项目 workspace id；在项目上建 session；enter；openSession |
| C1.5 cases home | `src/client/client.js`、`src/cockpit/cases.mjs`、`src/cockpit/routes.mjs` | 项目分组 + runs；legacy 标记；≤50 路径；无 root scan |
| C1.6 host resolution | `src/host/workspace.mjs`、`src/index.js` | `resolveStartupWorkspace`；`resolveRunForSession` 保持 precedence |
| C1.7 link visibility | `src/host/session-link.mjs` | 失败可见；不写 state；链接留给 change 2 |
| C1.8 docs (code-coupled) | `docs/design/40-cockpit.md`、`docs/spec-trace.md` | 描述项目 workspace + 绑定；proof 行 |
| C1.9 tests | `tests/contracts/cockpit-first-screen.test.mjs`、`tests/lib/cockpit/cases-home.test.mjs`、`cockpit-route.test.mjs`、`host-workspace.test.mjs` | 见 §4.3 |

### 4.3 测试矩阵

| 层 | 测试 | 断言 |
|---|---|---|
| contract | `cockpit-first-screen` | 源码无 `workspaces.create({ path: casePath })`；`sessions.create` 的 workspace 是项目；enter 在 openSession 前 |
| lib | `cases-home` | 一个项目两个 run；run 不是 workspace；legacy 行标记 |
| route | `cockpit-route` | `/bizsim/workspace` 三分支；`/bizsim/cases` 项目路径返回 runs；无 root scan |
| host | `host-workspace` | cwd=workspace + bind；cwd=run legacy；multi-run 无 binding 报错 |
| page | `pnpm test:page:dsh`（若 built client） | picker → 新建 → 打开；取消零写入；Cases 分组 |

### 4.4 Demo（R2）

1. 干净临时 home + 临时项目；`bsim start --workspace W`；打开页面。
2. 页面显示项目 chip；新建一个 run；打开 session。
3. 读 session log：`header.cwd = W`；`working-directory/change = W/runs/case-x`。
4. Cases 首页显示项目 + run；打开另一个 run 仍在新 session 上。
5. 录屏/截图 + session id 占位 + 关键事件；operator 证据，不冒充 human。

### 4.5 回退

- 关闭 client 的新流程，回到旧 Cases/新建（临时）；**不回退 `<workspace>/runs/`**。
- host route 可独立关闭；旧 cwd=run session 仍可读。
- 若页面无法在项目上建 session：退 `sessions.create({ cwd: W })`（不登记 workspace），Cases 首页用产品自有记录；不伪造 registry。

## 5. Change 2：`workspace-path-provenance`（deployment + run-gates）

### 5.1 契约（3 条 MODIFIED）

| # | Requirement | 要点 | 关键场景 |
|---|---|---|---|
| 2.1 | `The new-case route writes only under the workspace's run set` | 必须有 workspace；缺失/无效/保护根 4xx；**没有旧根回退**；只写 `<ws>/runs/`；`BSIM_CASES`/`--data` 报“已移除” | 缺 workspace 400；旧旗标报错；有效创建 |
| 2.2 | `Run-set discovery resolves a workspace` | 一个 resolver：`--workspace` → `BSIM_WORKSPACE` → record.workspace → ancestor → fail-closed；`list/index/doctor/start` 全走；**不读 `BSIM_CASES`/`casesRoot`** | 每个 flag/env/record/ancestor；多 profile 报错；空目录 fail-closed；旧旗标报错 |
| 2.3 | `The trace gate identifies a Lead run without prompt prose` | provenance = header.cwd=workspace + 有效/bound run；**旧 cwd=run 不通过**（给迁移提示）；`bsim session` 写 `state.session_id`；不读 prompt | 新模型 PASS；旧 cwd=run 报迁移；错绑 FAIL；无 working-dir 事件诊断 |

计数：2 capability / 3 M。

### 5.2 文件级任务

| 任务 | 文件 | 完成检查 |
|---|---|---|
| C2.1 one resolver | `scripts/bsim/commands/runs.mjs`、`scripts/bsim/workspace.mjs` | `list/index` 接受 `--workspace`；`resolveCasesRoot` 删除/委托；分类器一致 |
| C2.2 doctor | `scripts/bsim/commands/doctor.mjs` | `--workspace`；workspace/run set 行；`--data` owner |
| C2.3 start | `scripts/bsim/commands/start.mjs` | `--home`；不吞错；`--dry-run` argv/env；无 workspace 仍启动 |
| C2.4 new-case | `src/cockpit/new-case.mjs`、`src/cockpit/routes.mjs` | 删 `resolveCaseRoot`；缺 workspace 400；保护根 |
| C2.5 trace parse | `src/lib/session-log.mjs` | 读 `working-directory/change`；保留 header |
| C2.6 trace gate | `src/lib/trace.mjs`、`src/lib/gates/trace.mjs` | provenance 分支；错误信息可执行 |
| C2.7 link | `src/host/session-link.mjs` | 通过 `bsim session` 写 state；失败可见；不直写 state |
| C2.8 release smoke | `checks/release/profile-smoke.mjs`、`home-canary-smoke.mjs` | 用 `--workspace`；旧旗标进 removed-flags 测试 |
| C2.9 docs (code-coupled) | `docs/design/50-run-state.md`、`70-feedback-and-traces.md`、`15-run-protocol-map.md`、`docs/spec-trace.md` | 命令面/证据门/映射同步 |
| C2.10 tests | `tests/cli/workspace-resolve.test.mjs`、`read-path.test.mjs`、`start.test.mjs`、`tests/lib/cockpit/new-case.test.mjs`、`tests/lib/host/trace-provenance.test.mjs`、`tests/cli/removed-flags.test.mjs` | 见 §5.3 |

### 5.3 测试矩阵

| 层 | 测试 | 断言 |
|---|---|---|
| CLI | `workspace-resolve` | `list/index/doctor/start` × 7 输入来源；顺序一致；fail-closed |
| CLI | `read-path` | 真实 CLI；空目录/run 内 fail-closed；`--workspace` 生效 |
| CLI | `start` | `--home`；无 workspace 仍启动；解析失败有输出；信号/退出码 |
| lib | `new-case` | 缺 workspace 400；`BSIM_CASES`/`casesRoot` 报错；有效创建 |
| host | `trace-provenance` | 新模型 PASS；旧 cwd=run 报迁移；错绑 FAIL；无事件诊断 |
| release | `profile-smoke` | 新模型安装/启动；旧旗标 removed-flags 测试 |
| trace | `spec-trace` | 每个改动 requirement 一行 + 机制 token |

### 5.4 Demo（R3）

1. `bsim list --workspace W`、`bsim index --workspace W`、`bsim doctor --workspace W` 全成功；空目录 fail-closed。
2. `bsim start --workspace W --dry-run` 打印 W；真实启动后 `/bizsim/workspace` 返回 W。
3. 新模型 session：`bsim session` + `bsim check --gate trace` PASS；错绑 FAIL。
4. `pnpm verify` 绿；pack-install smoke 不再用 `--data`/位置参数；旧旗标有 removed-flags 测试。

### 5.5 回退

- 不保留 legacy 分支；旧 cwd=run 给迁移提示，不当作新模型证据。
- `--workspace` 不回退位置参数；文档/测试同步。
- 新模型不通则停，不写“已支持”，不发布。

## 6. Change 3：`plugin-product-surface`（deployment + distribution）

### 6.1 契约（3 条）

| # | Requirement | 类型 | 要点 |
|---|---|---|---|
| 3.1 | `The product profile is the launch composition` | A | `bsim setup` 创建/修复 base+web+pack；记录 roster；不重置；`bsim start` 薄 bootstrap；不 `--profile desktop` |
| 3.2 | `Doctor reports environment readiness` | M | 四层读回 + 真启动诊断（`did not activate`/`skipping bundle`）；不 false green |
| 3.3 | `The repository exposes one generated handoff directory` | M | `_dist` 手册 + README + pack README 同口径；Plugins 页（本地 tarball）/CLI；profile/workspace/data/upgrade/troubleshooting |

计数：2 capability / 1A+2M。

### 6.2 任务组（文件级）

| 组 | 任务 | 文件 | 完成检查 |
|---|---|---|---|
| T3.1 装 | setup roster 读回；doctor 四层；start 薄 bootstrap；`--create` help；`--from-default-profile` 警告；setup 输出 run set | `scripts/bsim/commands/setup.mjs`、`doctor.mjs`、`start.mjs`、`env.mjs` | 干净 home：roster/dump/真启动；移除 pack → FAIL；`--profile desktop` 拒绝 |
| T3.2 手册 | 从事实生成 profile/port/preset/engines/baseline/迁移；sha256；必填章节 gate；surface 表 | `checks/release/export-dist.mjs`、`checks/gates/release.mjs` | `pnpm export-dist`；章节齐全；逐字跑命令 |
| T3.3 README | 产品故事/三层/Quick start（`bsim setup` 主路径）；前置/验证；删假话；surface 表；pack README 全改 | `README.md`、`packages/bizsim-pack/README.md` | Quick start 干净 home 可跑；无 `--from-default-profile` 第一步；无 `BizSim/cases` 默认 |
| T3.4 数据卡/术语 | 80 整篇重写；CONTEXT 先改；10/40/50/70/00-index/AGENTS/CHARTER；guides 60-67 + 新 68；pack `workspace/`→`scaffold/`；lead preset/run 手册 | 见 [landing-plan](landing-plan.md) T3.4 | terminology gate 绿；数据卡四空间；模型手册写清项目/run/只写 run |
| T3.5 契约 | deployment RENAMED/合并；run-protocol view/index；distribution 手册；D89 supersession/T-006；spec-trace 机制 | `openspec/specs/*`、`docs/decisions.md`、`docs/spec-trace.md`、`_backlog/triggers.md` | `openspec:check` 严格；每条 proof 带机制；无旧 header |
| T3.6 门禁 | terminology；resolver conformance；spec-trace 机制；doc-contract 数据卡/手册/README 命令；stale-phrases 模型词；profile-smoke | `checks/gates/terminology.mjs`、`tests/contracts/*`、`checks/release/*` | `pnpm verify` 绿；故意违反 → 红 |

### 6.3 生命周期验收（R4）

| 阶段 | 演示 | 证据 |
|---|---|---|
| ① 装 | 干净 home `bsim setup --workspace W --from-tarball <tgz>`；`dsh.profile.bundles` 含 pack；`--dump-config` 有 row；真启动无 `did not activate` | roster 输出、dump、stderr |
| ② 起 | CLI 装/升级后重启提示；`bsim start` 只 exec；token URL | 启动日志/命令 |
| ③ 配 | bundle 默认 → profile 覆盖；home 不供货；`--port` 生效 | dump + 真启动 |
| ④ 首启 | token 门 → 产品首屏（D88 + workspace chip）→ picker 取消零写入 | 页面截图/日志（若 built client） |

### 6.4 回退

- 手册是生成物：回滚模板 + 重生成；不手改 `_dist`。
- 包改名：保留旧目录一版，或先不改；`assetsDigest` 变化用 `accept-pack` 说明。
- 文档 sweep 可分批，但 terminology gate 必须先落，防止旧词回流。
- 版本：**0.3.0**（DR-9 B；含旧根移除）。

## 7. 文件影响矩阵（review 用）

| 面 | change 1 | change 2 | change 3 |
|---|---|---|---|
| client | `client.js`（startup/new/open/cases） | — | `client.js` 文案/错误 |
| cockpit host | `routes.mjs`、`cases.mjs`、`workspace.mjs` | `new-case.mjs`、`routes.mjs` 400 | — |
| host half | `index.js`、`session-link.mjs` | `session-link.mjs`、`trace.mjs`、`gates/trace.mjs` | — |
| CLI | — | `runs.mjs`、`doctor.mjs`、`start.mjs`、`workspace.mjs` | `setup.mjs`、`doctor.mjs`、`start.mjs`、`env.mjs` |
| specs | cockpit、host-boundary | deployment、run-gates | deployment、distribution、run-protocol、cockpit 校对 |
| docs | 40-cockpit、spec-trace | 50-run-state、70-feedback、15-map、spec-trace | 80/CONTEXT/10/00-index/AGENTS/CHARTER/guides/pack README |
| dist | — | — | `export-dist.mjs`、`_dist/安装手册.md` |
| tests | cockpit/host | CLI/trace/release | terminology/doc-contract/spec-trace/install |
| release | — | smoke 新模型 | 版本/手册/roster |

## 8. 证据计划

| 证据 | 何时 | 谁看 | 备注 |
|---|---|---|---|
| P0 七条 | R1 前 | 你 + 我 | 未过不写代码/文档 |
| change 1 demo | R2 | 你 | session log header/working dir；页面截图 |
| change 2 demo | R3 | 你 | CLI/trace/verify；空目录 fail-closed |
| change 3 demo | R4 | 你 | 干净 home 装/起/配/首启；手册逐字 |
| L4 真人 | R5 | 管理者 + 两位同事 | 选项目 → 建 run → H0/H1/H2 → FINAL/present/publish |

**不声称**：页面/真人没跑就不写“页面可用/体验验证”；沙箱后端缺失就写 PARTIAL；Pack 未发布就写“Plugins 页路径待发布”。

## 9. Review 门（我需要你做什么）

| 门 | 时点 | 你 review 什么 | 通过后我做什么 |
|---|---|---|---|
| **R0** | 现在 | 本文 §0–§6 + DR-1/2/3/4/7 + 3 change 切法 | 开 P0 探针（不改产品） |
| **R1** | P0 后 | 七条证据；失败态；是否继续 | 开 change 1 |
| **R2** | change 1 后 | 页面/session 身份 demo；旧 session 兼容 | 开 change 2 |
| **R3** | change 2 后 | CLI/trace/verify smoke；fail-closed | 开 change 3 |
| **R4** | change 3 后 | 干净 home 装/起/配/首启；README/手册/数据卡；terminology gate | 发布候选 + L4 |
| **R5** | L4 后 | 真人记录、偏差、是否 tag | 置卡已结/归档 |

每个门我会给一个 **review packet**：变更文件清单、实际命令与输出、未执行项、风险/回退。你不用读全部 diff，先看 packet + demo。

## 10. 风险、止损与“不做”

### 10.1 风险

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| 真实组合里 `workingDirectory.set` 时序不如预期 | 中 | P0-2 失败 | 停；退 `session cwd=workspace + 首步 sourced 指针`；数据卡写明降级 |
| trace 读不到 working-dir 事件 | 中 | 新 run 不能 link | 先读事件；读不到就停；旧 cwd=run 不给通过，只给迁移提示 |
| DSH client 不允许在项目上建 session（只能 run） | 低-中 | change 1 卡住 | 退 `sessions.create({ cwd: W })`；Cases 首页用产品自有记录 |
| pack 不能发布 registry | 高 | Plugins 页不可用 | 手册明说 tarball/自托管；不假装跨面 |
| 改名 `workspace/` 打翻在途 run | 中 | digest/accept-pack | 保留旧目录一版或先不改；`accept-pack` 说明 |
| 文档 sweep 拖长 | 高 | 发布延迟 | 先落 terminology gate + 数据卡/README/手册；guides 分批 |
| 版本/基线 rc.2 vs rc.3 | 中 | 兼容声明不准 | DR-10：re-pin 或分开写“支持范围/测试基线” |

### 10.2 止损

- P0-1/2/6 不过 → 停，不写文档。
- trace/link 不通 → 停，不发布。
- `pnpm verify` smoke 仍旧模型 → 先改 smoke，否则不算绿。
- 页面/真人未跑 → 不写“已落地”，不 tag。

### 10.3 明确不做

- 不把 run 搬出 `<workspace>/runs/`；不把 workspace 当插件数据根。
- 不新造 launcher/桌面壳；不发布 profile 目录；不 `--profile desktop`。
- 不把 run 注册成新 DSH workspace；旧记录保留。
- 不改 run protocol/gate/PEV 语义（除非证据链要求，且单独说明）。
- 不在 pack 未发布时声称 Plugins 页/Desktop 安装可用。
- 不把静态测试/operator 走查/历史截图说成页面或真人验收。

## 11. 时间与顺序（估算，按 review 等待调整）

| 阶段 | 工作 | 估算 |
|---|---|---|
| R0 | 本文 review + DR 拍板 | 0.5 天 |
| P0 | 七条探针 + 证据 | 1–2 天 |
| R1 | 证据 review | 0.5 天 |
| change 1 | client/host/cases/tests/demo | 3–4 天 |
| R2 | demo review | 0.5 天 |
| change 2 | CLI/trace/smoke/tests/demo | 3–4 天 |
| R3 | demo review | 0.5 天 |
| change 3 | profile/manual/README/docs/gates | 5–7 天 |
| R4 | demo review | 0.5 天 |
| P4 | 发布候选 + L4 | 1–2 天 + 真人时间 |

总计约 **14–18 个工作日**（不含真人排期）。如果 review 要求拆文档 change，+1–2 天。

## 12. 批准后 48 小时

1. 按 DR 推荐值写一条 `docs/decisions.md` 草稿（不提交，等 R0 确认）。
2. 搭 P0 临时 home/workspace；写 `probes/e2e/workspace-session.mjs` 骨架；跑 P0-5/P0-7 命令探针（无产品改动）。
3. 跑 P0-1/2/6 的真实 session/enter/trace；记录失败态。
4. 填 `2026-11-01-p0-probe.md`；准备 R1 packet。
5. **在 R1 通过前，不改产品代码、不写终稿文档。**

## 13. 授权记录（2026-11-01）

human: bowhead 已授权按本计划执行，并明确“做对最重要，不需要兼容考虑”。因此：

1. §2 硬边界接受。
2. DR-1/2/3/5/6/8/11/12/13 按推荐 A；DR-4 选 B（tarball/自托管，不声称 Plugins 页）；DR-7 选 C（本轮移除旧根/旧旗标）；DR-9 选 B（0.3.0）；DR-10 选 B（留 rc.2，手册写差异）。
3. 3 个 change 的切法接受；文档 sweep 放 change 3。
4. 顺序仍是 P0 → change 1 → change 2 → change 3；P0 的真实 session/页面证据若受环境限制，记 `[~]`/PARTIAL，不冒充通过。
5. 版本 0.3.0；pack 本轮不发布 registry。

下一步：只做 P0 探针；R1 给证据；未过不写终稿文档、不开 change 1。

## See also

- [反省](retrospective.md)
- [模型](plugin-product-model.md)
- [证据](gap-audit.md)
- [执行顺序](landing-plan.md)
- [拍板](decision-register.md)
- [程序卡](../../_archive/issues/2026-11-01-plugin-as-product.md)
