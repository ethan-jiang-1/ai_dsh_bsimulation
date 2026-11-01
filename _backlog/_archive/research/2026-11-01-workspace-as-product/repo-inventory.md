---
topic: Repository impact inventory for the workspace move
intent: Count and name every place the current case-root model is baked in, so the issue cards can size the work and the change maps can claim a real boundary instead of a guess.
---

# 仓库影响面清点

- date: 2026-11-01
- 方法：`grep -rn "caseRoot\|casesRoot\|BSIM_CASES\|runsRoot"` 限定在 `packages/bizsim-pack/{scripts,src}`、`tests/`、`checks/`、`probes/`（不含 `runtime/` 与已安装副本）；spec 用 `grep "^### Requirement:"` 计数。
- 性质：**时点记录**。数字随实现变动，结论（哪些层必须动）比数字更重要。

## 1. 总表

| 指标 | 数量 | 备注 |
|---|---|---|
| 源码里 case-root 相关引用 | **96 处 / 17 个文件** | 不含 `runtime/` 下的历史副本 |
| OpenSpec requirement 总数 | 140 | 13 个 capability |
| 直接受影响的 requirement | **约 20 条** | deployment 9、run-protocol 6、cockpit 4、host-boundary 1、distribution 1 |
| 测试文件 | 106 | 其中 11 个直接触及 case-root 概念 |
| `docs/` Markdown | 23 | 约 17 篇要改路径或语义，另新增 1 篇 |
| pack 内 Markdown | 50 | 含 run 模板与 reference |
| pack CLI 命令文件 | 16 | 其中 6 个要改解析 |
| run 模板文件 | 40 | 手册与 operations 要改路径 |
| preset / skill | 5 / 10 | persona 与 skill 里的「工作目录就是 case」要改 |
| client bundle | 2215 行 | cases home / new 入口 / 投影来源 |
| `_dist/安装手册.md` | 187 行（生成物） | 模板硬编码在 `checks/release/export-dist.mjs` |

## 2. 代码层

### 2.1 CLI（`packages/bizsim-pack/scripts/bsim/`）

| 文件 | 现状 | 要变成 |
|---|---|---|
| `env.mjs` | `resolveHome`、`defaultCasesRoot`、`setup.json` schema 1/2 | 新增 `resolveWorkspace`；`defaultWorkspace` 取代 `defaultCasesRoot`；记录加可选 `workspace`（不升 schema） |
| `commands/setup.mjs` | `--data` / `BSIM_CASES` / case root 校验 / 写记录 | `--workspace` / `--create`；校验 workspace；写 `workspace {path,id}` |
| `commands/doctor.mjs` | 16 处 root 引用；`--data` 数据卡 | workspace 存在性/可写性/标记/嵌套；数据卡换行 |
| `commands/runs.mjs` | 16 处；list/index 的 root 解析 | workspace 解析 + run set；索引措辞 |
| `commands/archive.mjs` | `<root>/.archive` | `<workspace>/runs/.archive` |
| `commands/export.mjs` / `import` | 兄弟 tar / 指定目录 | import 目标必须是 workspace |
| `commands/clean.mjs` | 删 setup 记录 | 同时清 workspace 指针（不删目录） |
| `commands/migrate.mjs` | case 复制前移 | 保持；新增 `adopt`（case → workspace） |
| `commands/start.mjs` | 不存在 | 新增：解析 workspace → exec `dsh --profile` |
| `cli.mjs` / `args.mjs` | 命令表 | 注册 `start` / `adopt`；`--workspace` 通用旗标 |

### 2.2 纯逻辑（`src/lib/`）

| 文件 | 现状 | 要变成 |
|---|---|---|
| `paths.mjs` | `assertCaseRoot` + `protectedCaseRoots` | `assertWorkspace` + `assertRunPlacement`；workspace 根纳入保护 |
| `init.mjs` | `initRun({runDir,…})` | 接受 workspace，落 `<ws>/runs/case-<slug>`；写 `runs/.bizsim.json` |
| `pack-id.mjs` | `ASSETS_SURFACE = ['workspace']` | 跟随 DR-6（改名 `scaffold` 则同步） |
| `state.mjs` / `navigation.mjs` | 假定 run 目录即 cwd | 不需要改语义；只改解析入口 |

### 2.3 Host 半（`src/`）

| 文件 | 现状 | 要变成 |
|---|---|---|
| `index.js` | `sessionDirectoryOf` = workingDirectory → header fallback | 先解析 workspace → run；保留 legacy（cwd 本身是 run）分支 |
| `host/session-link.mjs` | `caseDirForWorkspace(cwd)` 用 `state.json` 判断 | 用 workspace 绑定解析 run |
| `host/receipts.mjs` | 以 session 目录为 case | 同上 |
| `cockpit/new-case.mjs` | `resolveCaseRoot` = `BSIM_CASES` → 记录 | 必须给 workspace；写 `<ws>/runs/...` |
| `cockpit/cases.mjs` | 读 posted run 路径 | 读 workspace 行 + 其 run 列表 |
| `cockpit/routes.mjs` | `/bizsim/cases`、`/bizsim/cases/new`、`/bizsim/projection`、`/bizsim/final` | 新增 `/bizsim/workspace`（GET/POST）、`/bizsim/session/<id>/enter`；其余保持 |

### 2.4 Client（`src/client/client.js`）

| 区域 | 现状 | 要变成 |
|---|---|---|
| cases home（`CasesTab`） | 列 DSH workspace registry 中「是 run bundle」的行 | 列 BizSim workspace；行内展开 run |
| new 入口（`NewCaseForm` / `createNewCase`） | 表单 → `/bizsim/cases/new` → `workspaces.create({path: casePath})` | 先选/确认 workspace → 建 run → 打开 session |
| 投影 | `session.cwd` 当 run | 显式 run 参数（来自绑定或选择） |
| onboarding | 不存在 | picker + 影响面说明 + 取消态 |
| `locale/{en,zh}.json` | — | 约 20 条新文案 |

## 3. 契约层

| capability | 需求数 | 直接受影响 | 变化类型 |
|---|---|---|---|
| `deployment` | 13 | 9 | 默认目录、discovery、setup 记录 schema、create route、root 校验、doctor 数据卡、archive 位置 |
| `run-protocol` | 47 | 5 | 可迁移入口、DSH-owned 保护、归档语义、两条 workspace 措辞（import/export 以路径为参数，不动） |
| `cockpit` | 17 | 4 | cases home、new 入口、分组、投影来源 |
| `host-boundary` | 5 | 1（+1 新增） | session 目录解析；新增 run 绑定 |
| `distribution` | 6 | 1 | `_dist` 手册内容 |

## 4. 文档层

| 文件 | 为什么动 |
|---|---|
| [README.md](../../../README.md) | 产品叙事整篇：profile → workspace → runs/；quick start；Status；Layout |
| [AGENTS.md](../../../../AGENTS.md) / [CHARTER.md](../../../../CHARTER.md) | layout、规则、不变量 |
| [CONTEXT-MAP.md](../../../../CONTEXT-MAP.md) / [docs/CONTEXT.md](../../../../docs/CONTEXT.md) | 术语让位（workspace vs 推演集） |
| [docs/00-index.md](../../../../docs/00-index.md) | 入口表与文档清单 |
| [docs/design/10-architecture.md](../../../../docs/design/10-architecture.md) | L2 拓扑图与「runs/ 是 workspace」段落 |
| [docs/design/40-cockpit.md](../../../../docs/design/40-cockpit.md) / [45](../../../../docs/design/45-cockpit-copy.md) | 首页与 new 入口语义、文案 |
| [docs/design/50-run-state.md](../../../../docs/design/50-run-state.md) | run 的位置与绑定 |
| [docs/design/80-case-data.md](../../../../docs/design/80-case-data.md) | 数据卡整篇（权威位置 / 归属 / 删除） |
| [docs/guides/60..67](../../../../docs/guides/) | 路径、命令、环境变量、发行 |
| 新增 `docs/guides/68-workspace.md` | 启动—选择—绑定的唯一说明页 |
| [docs/decisions.md](../../../../docs/decisions.md) | 新增 D 行（D89+） |
| [docs/spec-trace.md](../../../../docs/spec-trace.md) | 每条改动 requirement 的 proof 行 |
| [packages/bizsim-pack/README.md](../../../../packages/bizsim-pack/README.md) | 包自述与 Data/Compatibility 段 |
| `workspace/AGENTS.md` + `templates/run/reference/OPERATIONS.md` | run 手册里的路径与「你在 workspace 的 runs/case-x」 |
| `presets/*/preset.patch.yml` | persona 里「工作目录就是一个 case」 |

## 5. `_dist` 层

- 手册是**生成物**：模板硬编码在 [checks/release/export-dist.mjs](../../../../checks/release/export-dist.mjs)（约 188 行模板），`pnpm export-dist` 生成 [_dist/安装手册.md](../../../../_dist/安装手册.md)。
- [checks/gates/release.mjs](../../../../checks/gates/release.mjs) 校验手册的「版本 / 安装包 / 验证基线」三行与 `package.json`、`vendor/MANIFEST.json` 一致；`_dist` 下只允许这一份被跟踪。
- 需要重写的章节：产品形态（新增）、安装（保留）、启动与选择工作区（重写）、数据与兼容（重写）、升级与卸载（重写 + 0.1.x→0.2.0）、排障（新增 6 行）。

## 6. 测试 / 探针 / 门禁

| 组 | 文件 | 处理 |
|---|---|---|
| CLI | `tests/cli/{setup,setup-data,runs,commands-errors,archive,export,lifecycle}.test.mjs` | 改断言 + 新增 workspace 解析用例 |
| lib | `tests/lib/core/{env,isolation}.test.mjs`、`tests/lib/case/portability.test.mjs`、`tests/lib/cockpit/{new-case,cockpit-cases,cockpit}.test.mjs`、`tests/lib/host/{host-directory,host-session-link}.test.mjs` | 改语义 |
| 安装 | `tests/installation/{setup-doctor-boundaries,case-boundaries,home-resolution}.test.mjs` | 改边界 |
| 契约 | `tests/contracts/{doc-contract,doc-structure,stale-phrases}.test.mjs` | 文案/路径断言 |
| 探针 | `probes/e2e/{acceptance-setup,session,dsh-page}.mjs` | 改 setup 参数；新增 `workspace-session.mjs` |
| 门禁 | `checks/gates/{workspace,release,docs-links,hygiene,root}.mjs` | 模板清单、手册校验、路径清单 |

## 7. 命名冲突清单

| 冲突 | 位置 | 处理 |
|---|---|---|
| `workspace` = `runs/` | `docs/CONTEXT.md`、`CONTEXT-MAP.md`、`docs/design/10-architecture.md`、spec 的两条 requirement | 改名「推演集」（DR-2） |
| `packages/bizsim-pack/workspace/` = run 模板 | 包内目录 + `ASSETS_SURFACE` + `checks/gates/workspace.mjs` | 建议改名 `scaffold/`（DR-6） |
| `case-<slug>` vs run bundle | 目录名与文档混用 | 保留目录名前缀；文档统一「run bundle（推演包）/ case（业务词）」 |

## 8. 不动的东西

- `vendor/dsh`（只读 submodule）。
- run 协议状态机、gate、PEV、brief 契约。
- session log 的读取适配器与 present receipt 语义。
- `runs/` 作为仓库开发 workspace 的推演集；`.gitignore` 不变。

## 9. 破坏面与版本

| 面 | 破坏 | 处理 |
|---|---|---|
| 用户数据位置 | case root → workspace | `bsim adopt`（默认 copy）+ 手册升级段 |
| `BSIM_CASES` | 弃用 | 0.2.x 兼容并提示；0.3.0 移除（DR-3） |
| `setup.json` | 不升 schema | 记录新增可选 `workspace` 字段；旧记录照读 |
| 在途 case | presets/模板/src 变动 ⇒ digest 变 | `bsim accept-pack`；`run_schema_version` 不变 |
| 版本 | 0.1.6 → **0.2.0** | 一版本一 tag；`pnpm export-dist` 重生成手册 |
