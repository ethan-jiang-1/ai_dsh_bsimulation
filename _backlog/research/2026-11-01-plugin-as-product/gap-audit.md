---
topic: Gap audit for the plugin-as-product correction
intent: Name every place where the previous workspace-centered round left the old model alive, with file/line evidence, so the correction is scoped by observed drift instead of a general feeling that the docs are stale.
---

# 差距审计：数据搬了，会话没搬

- date: 2026-11-01
- 方法：静态阅读 + 本轮实跑的三条命令（`bsim list --workspace`、临时 home 的 `bsim setup`、`bsim --help`）；没有跑真实模型/页面。
- 分级：**P0** = 会让用户或 agent 做错事、或对用户说了假话、或权威契约互相矛盾；**P1** = 旧术语/旧归属，足以让下一个实现者写错；**P2** = 兼容/历史/文案，已正确框定或只影响观感。

## 0. 一句话

上一轮把 run bundle 从全局 case root 搬到了 `<workspace>/runs/`，但**页面仍把 run 注册成 DSH workspace，并在 run 上建 session**；启动链也没有把 workspace 交给页面；权威 spec、数据卡、pack README、指南和手册各留一半旧模型。于是“产品能力施加到用户项目”只在地理上成立（文件在项目里），在运行时仍被关在 run 里。

## 1. P0 — 会让产品做错事或说假话

| # | 位置 | 现在是什么 | 为什么是 P0 | 目标 |
|---|---|---|---|---|
| P0-1 | `packages/bizsim-pack/src/client/client.js:1922`、`:1929` | `createNewCase` 在 POST 建 run 之后，`workspaces.create({ path: created.casePath })`，再 `sessions.create({ workspaceId })` | `header.cwd` 变成 run，sandbox 写根只剩 run；产品能力没有覆盖用户项目，和 README “point it at your project folder” 相反 | 用**项目 workspace** 的 `workspaceId` 建 session，再 `POST /bizsim/session/enter { run }` 绑定 run |
| P0-2 | `packages/bizsim-pack/src/client/client.js:1843-1855`、Cases 首页 | `openCase` 用 Cases 行给的 `workspaceId` 建 session；Cases 行来自“DSH registry 里路径像 run 的记录” | 打开一个已有 run 仍然把 session 开在 run 上；旧模型在“打开”路径继续存在 | Cases 首页按**项目 workspace** 分组，行内列 run；打开时先在项目上建 session，再绑定 run |
| P0-3 | `packages/bizsim-pack/src/cockpit/new-case.mjs:39-46`、`:74-85`；`src/cockpit/routes.mjs:139` | 请求没带 `workspace` 时，`resolveCaseRoot` 回退到 `BSIM_CASES` / `setup.json#casesRoot`，仍可在旧 case root 建 run | 违反 `deployment` 的 “new-case route requires a workspace”；旧模型仍有写入口 | 路由**必须**有 workspace；缺失返回 4xx；旧根只读，迁移只走 `bsim adopt` |
| P0-4 | `packages/bizsim-pack/src/cockpit/routes.mjs:141-150`；`src/client/client.js`（无 `/bizsim/workspace` fetch）；`scripts/bsim/commands/start.mjs:33` | `bsim start` 把 workspace 放进 `BSIM_WORKSPACE`，但 Host 没有 `GET /bizsim/workspace`，浏览器读不到 env；直接 `dsh --profile bizsim` 也不读 `setup.json` | “启动时知道 workspace”只在 CLI 进程里成立，页面仍然不知道；README:47 的 “so the page knows” 是假话 | 新增 `GET /bizsim/workspace`（env → setup record → null）；客户端首启先读它，再决定是否 picker |
| P0-5 | `openspec/specs/cockpit/spec.md:244-260` | “A newly created case opens its own empty state” 仍写 “create/open the Lead session on the new case workspace”、“header cwd is that case” | **权威 spec 仍是旧模型**；实现照它做就不会错，错的是契约本身 | 改成：session 开在项目 workspace；`header.cwd` = workspace；run 由绑定/有效目录解析；link 校验 workspace 包含 run |
| P0-6 | `README.md:55`、`_dist/安装手册.md:62` | 文档写 `bsim list --workspace ~/projects/acme`；实跑报 `unknown flag(s): --workspace; allowed: --json` | 用户照 Quick start 做，第二条命令就失败；手册是生成物但生成了假命令 | `list`/`index`/`doctor` 接受 `--workspace`（`deployment` 的 “Run-set discovery” 已这样要求）；或改文档，但 spec 要求前者 |
| P0-7 | `docs/design/80-case-data.md` 全文 + 末尾 `## Default placement` | 前半张表仍以 “case root / configured path / `<root>/.archive`” 为主语，末尾追加一段 “workspace / runs” | 数据卡是“每份事实住哪”的唯一说明；现在它自相矛盾，下一轮还会按旧表实现 | 整篇重写为 §2 的三面/四空间表；旧根只出现在“兼容读”一节 |
| P0-8 | `packages/bizsim-pack/README.md:130-136`；`docs/guides/66-standalone.md:15-16,74-90` | Pack README 仍写 “New setups default the root to `<home>/../BizSim/cases`”、“`--data` and `BSIM_CASES` override it”；Guide 66 仍以 case root 布局和 `BSIM_CASES` 为主 | 用户拿到 pack 先读 pack README；它教的是旧模型，和根 README/手册打架 | 改成 workspace + `<workspace>/runs/`；旧根只作为 `adopt` 的读入路径 |
| P0-9 | `docs/design/40-cockpit.md` “Cases / New simulation entry” 两段 | 明写 Cases 列 “DSH workspace registry rows that are run bundles”、新 case “registers the workspace (`workspaces.create`) and opens a Lead session” | 设计文档把旧模型当现状，和 P0-1/P0-2 完全一致；它会被下一个实现者当依据 | 改成项目 workspace 首页 + 项目上 session + run 绑定 |
| P0-10 | `_dist/安装手册.md` §一/§三；`checks/release/export-dist.mjs` 模板 | 安装只写 `dsh --profile bizsim --from-default-profile web` + `dsh plugin add <tarball>`；没有 Plugins 页、没有 Desktop 限制、没有“CLI 仅 web 自动化”、没有 roster/行/真启动验收 | 更新后的 FAQ 把默认安装放在 Plugins 页；手册把 CLI 当默认，且没有三个成功/重启/home 不能供货/首启 token 门 | 重排为“产品形态 / 安装（Plugins 页优先；当前 tarball 的例外说明；CLI 仅 web）/ profile 校验 / workspace / 首启 / 数据 / 升级 / 排障” |

## 2. P1 — 旧术语/旧归属，足以让下一个实现者写错

| # | 位置 | 现在是什么 | 目标 |
|---|---|---|---|
| P1-1 | `docs/CONTEXT.md:32` | “`runs/` is the **workspace**” | workspace = 用户项目；`runs/` = 推演集（run set） |
| P1-2 | `docs/design/10-architecture.md:31-47` | 拓扑图写 “session cwd → runs/<slug>/”，正文 “`runs/` is the **workspace**” | 拓扑图分三层：pack/profile → 用户 workspace → `<workspace>/runs/case-<slug>`；session cwd = workspace |
| P1-3 | `CONTEXT-MAP.md:13-18`、`docs/00-index.md` “Product data” | `runs/<slug>/` / “workspace” 混用 | 统一 “run bundle / case”，路径写 `<workspace>/runs/case-<slug>/` |
| P1-4 | `CHARTER.md:20`、`docs/design/50-run-state.md:5` | 不变量/首句仍写 `runs/<slug>/state.json` | 写 run 相对路径，并说明它在 `<workspace>/runs/case-<slug>/` 下 |
| P1-5 | `packages/bizsim-pack/workspace/`、`src/lib/pack-id.mjs` `ASSETS_SURFACE`、`checks/gates/workspace.mjs` | 包内目录叫 `workspace`，和用户 workspace 同名 | 改 `scaffold/`；`assetsDigest` 变化用 `accept-pack` 说明（DR-5） |
| P1-6 | `openspec/specs/deployment/spec.md:3-5`、`:90`、`:351` | Purpose 仍写 “verified case root”；requirement header 仍叫 “The new-case route writes only under the configured case root”、“The case archive lives under the case root” | 改 header/正文为 workspace/run set；旧 root 只留兼容段 |
| P1-7 | `openspec/specs/run-protocol/spec.md:507`、`:526` | “The workspace view uses case language”、“The workspace index is manual and derived” | 改 “run-set view / run-set index”；路径 `<workspace>/runs/` |
| P1-8 | `docs/guides/65-release.md:22-26`、`docs/guides/67-dsh-pack-conformance.md:52` | 发布说明/一致性表仍写 “case root” | 改 workspace/run set；旧根只出现在迁移节 |
| P1-9 | `packages/bizsim-pack/workspace/AGENTS.md`、`NODES.md`、`method-library.md`、`question-patterns.md`；`presets/*/preset.patch.yml` | 若仍以“工作目录就是 case”或 case root 为默认语境，会和绑定后的“workspace + run”冲突 | 明确：项目根是 workspace，当前工作目录是 run；用户 `AGENTS.md` 优先，run 手册是流程权威 |
| P1-10 | `docs/decisions.md` D89 标题 “workspace-as-product change set” | 决策实体（run 在 `<workspace>/runs/`）继续有效，但框架名会把读者带回 workspace 中心 | 不重写历史决策；在新 change 的 design 里写 “D89 的数据面保留，框架修正为 plugin-as-product”，并加一条新 D 行 |

## 3. P2 — 兼容/历史/文案

| # | 位置 | 说明 |
|---|---|---|
| P2-1 | `BSIM_CASES` / `--data` 的弃用提示 | 已有弃用提示；保留到 0.3.0（D89/T-022） |
| P2-2 | `bsim setup` 输出 `cases: (none)` | 旧词残留；改成 `run set` / `runs` |
| P2-3 | `bsim --help` 的 `setup` 行不含 `--create`，但 `setup.mjs` 接受它 | 帮助文本落后；手册写 `--create` 是对的 |
| P2-4 | `_dist/安装手册.md` 验证基线 `dsh-v0.2.1-rc.2` | FAQ 更新基线是 rc.3；是 re-pin 还是一致性说明，见 DR-10 |
| P2-5 | `docs/design/80-case-data.md` 的旧 `### Default placement` 段 | 重写时整段删除，不要保留“追加一段”的结构 |
| P2-6 | `openspec/changes/archive/2026-11-01-workspace-*` 的 Delivery Record | 归档历史不重写；新 change 的 design 记录“哪条旧验收被取代”（见 `STATUS.md` 规则） |

## 3.5 深挖补充：三条 P0 阻断（2026-11-01 二次审计）

上一轮不是“只差文档”，还有三条会直接让新模型跑不通的链：

| # | 位置 | 现在是什么 | 为什么阻断 | 目标 |
|---|---|---|---|---|
| P0-11 | `openspec/specs/run-gates/spec.md:145-162`；`src/lib/trace.mjs:30-40`；`src/lib/gates/trace.mjs:34-40`；`src/lib/session-log.mjs:315-321`；`src/host/session-link.mjs:74-84` | 证据门要求 `session.cwd` 解析到 run 目录；`attachSession` 比较 `summary.cwd === runDir`；`summary.cwd` 只取 `session` header，不读 `working-directory/change`；`enterSession` 只 `set` 工作目录，不写 `state.session_id`；`installSessionLink` 失败后降级为 warning | **新模型 run 永远 link 不上 → trace gate / publish 永远不过。** 文档写得再对，产品在证据层仍是旧模型 | 证据门改为：header.cwd = workspace **且** 有效工作目录/绑定 = run；或 legacy header.cwd = run。`bsim session` 走绑定解析，`state.session_id` 仍只由 `bsim` 写；补“workspace header + working-dir change”测试 |
| P0-12 | `checks/release/install.mjs:12` → `checks/release/profile-smoke.mjs:136,162-163`；`checks/release/home-canary-smoke.mjs:87,108` | `pnpm verify` 的 pack-install smoke 用 `bsim setup --data` 和位置参数 `bsim init <caseDir>` 造 case，并断言 case 在卸载后存活 | **仓库门禁在强制旧模型**；新模型改了，门禁会红；不改门禁，旧模型永远有“合法”路径 | smoke 改 `--workspace` + `init --workspace`；`--data`/位置参数降为 `tests/cli/legacy-path.test.mjs`（弃用警告 + T-022 标记） |
| P0-13 | `openspec/specs/deployment/spec.md:395-424` vs `:146-161` vs `openspec/specs/run-protocol/spec.md:643-646`；`scripts/bsim/commands/runs.mjs:31-70` | 新 requirement 顺序（显式 → env → record → ancestor → 报错）没有 `BSIM_CASES`；旧 scenario 仍断言 `BSIM_CASES`；实际 `list/index` 是第三套（位置参数 → env → `BSIM_CASES` → record.workspace → record.casesRoot → `./runs` + warning，无 ancestor、无 fail-closed） | 三个发现契约并存；`--workspace` 被拒；空目录/从 run 里跑都静默 `(no cases)`；`resolveTarget` 只被 `start` 用 | 一个 resolver 拥有顺序：显式 `--workspace` → `BSIM_WORKSPACE` → `BSIM_CASES`（legacy + warning）→ record.workspace → record.casesRoot（legacy）→ 最近 ancestor → fail-closed；`list/index/doctor/start` 都走它 |
| P0-14 | `packages/bizsim-pack/presets/lead/preset.patch.yml:17`；`packages/bizsim-pack/workspace/AGENTS.md:1-5,15-16` | persona 说“工作目录就是一个 case”；run 手册说“You are in one case… (or a user-provided directory)… there is no project tree” | 模型**从不知道**自己在一个用户项目里；sandbox 根是 workspace 后，它可能顺手改用户文件；同时也把 run 手册的注入位置说错 | persona/手册写清：你在用户的 workspace 里；本次 run 是 `<workspace>/runs/case-<slug>/`，它是你的工作目录；只写 run，不改项目其它文件；`CURRENT.md` 作为 working-directory 指令注入 |
| P0-15 | `README.md:34-48`；`_dist/安装手册.md:24-34`；`packages/bizsim-pack/package.json:3,80-82`；`checks/release/export-dist.mjs:50-163` | README 第一条是 `--from-default-profile`（会重置同名 profile）；`BSIM_WORKSPACE ... so the page knows` 是假话；手册只写 CLI 安装，没有 Plugins 页/Desktop；pack `private: true` 且未发布 npm；手册模板硬编码 profile/port/preset 数/基线/迁移话术 | 用户按 Quick start 第一步可能毁掉现有 profile；第二步页面根本不知道 workspace；安装面与 FAQ 的“Plugins 页默认”不一致；手册是字符串，gate 只校验三行 | README 用 `bsim setup` 主路径，`--from-default-profile` 移到手动/救援并加警告；加 `GET /bizsim/workspace` 或改口“只 scope bsim CLI，页面用 picker”；手册先写 surface 表并标明当前 tarball 例外；`export-dist` 从事实生成 profile/port/preset/基线/迁移，加 sha256 和必填章节 gate |
| P0-16 | `openspec/specs/deployment/spec.md:4-5,90,239,351`；`run-protocol/spec.md:507,526`；`run-protocol/spec.md:118-149`；`deployment/spec.md:168-200` | Purpose 仍写 “verified case root”；4 个 requirement header 的正文已是 workspace/run set，header 仍是 case root/workspace view/workspace index；`run-protocol` 同时有“under the given root”和“run set”两套 list/index；`deployment:168` 的 “workspace” 指 DSH `workspace-documents` | 头/正文不一致，`MODIFIED` 规则要求 header 逐字匹配，作者倾向保留旧 header 而不是 `RENAMED`；这是上一轮“只改正文不改 header”的机制性原因 | 用 `RENAMED` 改 header；合并重复的 list/index/`BSIM_CASES` requirement；把“first-use workspace”改名“first-use documents directory”；`deployment` Purpose 改 workspace/run set |
| P0-17 | `docs/decisions.md:29,41,45,70,76,80,89`；`_backlog/triggers.md:13`（T-006） | D20/D32/D36/D61/D67/D71/D80 被 D89 改写但无 supersession banner；T-006“do not build a project tree before”仍 active；`workspace-placement/proposal.md:85` 仍说 `--data` fails，和 D89 amendment/自身 18-19/51 矛盾 | 决策账本与触发器继续授权旧模型；下一个实现者会引用 D67/D71/T-006 | 加 “Superseded/Amended by D89” 行；T-006 resolve/re-scope；归档 proposal 的 approval condition 不改历史，但在新 change 的 design 里写明 D89 amendment 取代它 |

**结论**：上一轮的“数据面已落地”是真的；但**证据面、发现面、安装面**仍有三条旧链在跑。只改文档会让仓库“看起来一致”，而 `pnpm verify` 仍在证旧模型。修正顺序必须是：先修 trace/link 与 resolver，再改页面会话，最后写文档/手册。

## 4. 为什么测试是绿的

| 断言 | 它实际证明什么 | 它漏了什么 |
|---|---|---|
| `tests/contracts/cockpit-first-screen.test.mjs` | 源码里有 `workspaces.create`、picker、`currentCwd` 传参、enter 调用 | 没断言 `workspaces.create` 的 **path** 是项目还是 run；没断言 `sessions.create` 的 `workspaceId` 是项目；没断言 enter 之后 header/working dir |
| `tests/lib/cockpit/new-case.test.mjs` | `createCase({ workspace })` 写到 `<ws>/runs/`；竞态/清理 | 没覆盖“路由不带 workspace + 旧记录存在”的旧根回退；没覆盖 route 的 4xx |
| `tests/cli/read-path.test.mjs` | `resolveCasesRoot(['list', ws])` 位置参数解析 | 没调用真实 CLI `bsim list --workspace`，所以 flag 被拒也能绿 |
| `tests/contracts/doc-contract.test.mjs` | gate 列表、advance 矩阵、数据卡关键词、README 预算 | 没断言 README/manual 的命令能被 CLI 解析；没断言 `header.cwd`/session 身份；没断言数据卡不再以 case root 为主语 |
| `tests/contracts/stale-phrases.test.mjs` | 一小列退役短语 | 没把 “runs/ is the workspace”、“case root”、“workspaces.create({ path: casePath })” 纳入 |
| `tests/lib/host/host-session-link.test.mjs` | 用 `header.cwd = caseDir` 造 session，证明旧链接 | 没有“header.cwd = workspace + 有效目录 = run”的新模型样本；这个测试本身在维护旧模型 |
| `checks/release/profile-smoke.mjs` | 真 tarball → profile → 5 rows → boot → uninstall 保 case | 用 `--data` + 位置参数 `init`；旧模型在 `pnpm verify` 里仍是“合法” |
| `tests/contracts/spec-trace.test.mjs` | 一条 requirement 一行 proof（名称 + 文件/测试名子串） | 不校验 proof 是否真的测了该机制；旧 header/旧 proof 可以继续绿 |
| `workspace-entry` 的 Delivery Record | 承认 real-route/page probe 未跑（`[~]`） | 把“未跑”留在归档里，但没有把“客户端仍注册 run workspace”写成风险；验收只到字符串级 |

**结论**：上一轮的绿色是“单元/字符串级”的绿色，不是“组合级”的绿色。`workspace-session` 的 host 绑定单测用了一个**伪造的 `header.cwd = workspace` session**，而真实客户端创建的是 `header.cwd = run` 的 session；两者从未在同一个测试里相遇。

## 5. 上一轮站得住、必须保留的东西

- `<workspace>/runs/case-<slug>/` 的数据位置；`bsim init --workspace`。
- `setup.json` schema 2 加可选 `workspace`；旧记录可读。
- `bsim setup --workspace/--create`、`bsim start`、`bsim doctor --data`、`bsim adopt`。
- host 的 `enterSession` 模块与 `/bizsim/session/enter` 路由（单元测试 8/8）；`resolveRunForSession` 的 binding → legacy cwd → single-run 顺序。
- `run_schema_version` / `agent_pack` / `accept-pack` / `present` receipt / run protocol 状态机。
- “产品只创建 `runs/`”的写入纪律；`adopt` 默认 copy。
- 数据卡里“present 可读 log 才是证据、receipt 只对账”的判断。

修正不是推倒重来；是把**会话身份、启动桥、安装面、术语层**接到已经落地的数据面上。

## See also

- 模型：[plugin-product-model](plugin-product-model.md)
- 计划：[landing-plan](landing-plan.md)
- 拍板：[decision-register](decision-register.md)
